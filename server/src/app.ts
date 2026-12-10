import fs from 'node:fs';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { z } from 'zod';
import type { AppConfig } from './config.js';
import type { Db } from './db.js';
import { GameError, GameService } from './game/service.js';
import type { TgIdentity } from './game/repo.js';
import { LeaderboardService, type BoardType } from './leaderboard/service.js';
import { PaymentService } from './payments/service.js';
import { InitDataError, validateInitData } from './telegram/initData.js';
import type { BotApi } from './telegram/botApi.js';

declare module 'fastify' {
  interface FastifyRequest {
    tgUser?: TgIdentity;
  }
}

export interface BuildAppOptions {
  config: AppConfig;
  db: Db;
  bot: BotApi;
  clock?: () => number;
  rng?: () => number;
  logger?: boolean;
}

const tapSchema = z.object({
  batchId: z.string().min(1).max(64),
  mineId: z.string().min(1).max(64),
  taps: z.number().int().min(0).max(200),
  veinTaps: z.number().int().min(0).max(200).default(0),
});

const sellSchema = z.object({ oreId: z.string().min(1).max(64).optional() });
const countSchema = z.union([z.number().int().min(1).max(100), z.literal('max')]).default(1);
const upgradeSchema = z.object({ equipmentId: z.string().min(1).max(32), count: countSchema });
const deepenSchema = z.object({ mineId: z.string().min(1).max(64), count: countSchema });
const mineSchema = z.object({ mineId: z.string().min(1).max(64) });
const taskSchema = z.object({ taskId: z.string().min(1).max(64) });
const idSchema = z.object({ id: z.string().min(1).max(64) });
const tokenBuySchema = z.object({ kind: z.enum(['item', 'boost']), id: z.string().min(1).max(64) });
const equipSchema = z.object({ itemId: z.string().min(1).max(64) });
const invoiceSchema = z.object({ productId: z.string().min(1).max(64) });

export async function buildApp(opts: BuildAppOptions): Promise<{
  app: FastifyInstance;
  game: GameService;
  payments: PaymentService;
  leaderboard: LeaderboardService;
}> {
  const { config, db, bot } = opts;
  const game = new GameService({ db, clock: opts.clock, rng: opts.rng });
  const payments = new PaymentService(game, bot);
  const leaderboard = new LeaderboardService(db, opts.clock);

  const app = Fastify({ logger: opts.logger ?? false, trustProxy: true });

  await app.register(cors, {
    origin: config.CORS_ORIGIN ? config.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
    credentials: true,
  });

  await app.register(rateLimit, {
    max: config.RATE_LIMIT_PER_MIN,
    timeWindow: '1 minute',
    keyGenerator: (req) => (req.headers.authorization ? req.headers.authorization.slice(0, 64) : req.ip),
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof GameError) {
      return reply.status(err.status).send({ ok: false, error: err.code, message: err.message });
    }
    if (err instanceof z.ZodError) {
      return reply.status(400).send({ ok: false, error: 'validation_error', message: 'Некорректные параметры запроса' });
    }
    const status = (err as any).statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    return reply.status(status).send({
      ok: false,
      error: status === 429 ? 'rate_limit' : 'internal_error',
      message: status === 429 ? 'Слишком много запросов, подождите немного' : 'Внутренняя ошибка сервера',
    });
  });

  // Healthcheck
  app.get('/api/health', async () => {
    await db.query('SELECT 1');
    return { ok: true, time: game.clock() };
  });

  // Auth helper
  async function requireAuth(req: FastifyRequest) {
    const auth = req.headers.authorization ?? '';
    if (auth.startsWith('tma ')) {
      const raw = auth.slice(4).trim();
      try {
        const parsed = validateInitData(raw, config.BOT_TOKEN, config.INIT_DATA_MAX_AGE_SEC, game.clock());
        req.tgUser = { id: parsed.user.id, first_name: parsed.user.first_name, username: parsed.user.username };
        return;
      } catch (e) {
        throw new GameError('unauthorized', e instanceof InitDataError ? `Ошибка авторизации: ${e.message}` : 'Ошибка авторизации', 401);
      }
    }
    if (config.DEV_AUTH && auth.startsWith('dev ')) {
      const rest = auth.slice(4).trim();
      const [idStr, ...nameParts] = rest.split(':');
      const id = Number(idStr);
      if (!Number.isSafeInteger(id) || id <= 0) throw new GameError('unauthorized', 'Неверный dev id', 401);
      let name = `Игрок ${id}`;
      if (nameParts.length) {
        try { name = decodeURIComponent(nameParts.join(':')); } catch { name = nameParts.join(':'); }
      }
      req.tgUser = { id, first_name: name, username: `dev_${id}` };
      return;
    }
    throw new GameError('unauthorized', 'Откройте игру через Telegram', 401);
  }

  // Protected game & shop API
  app.register(async (api) => {
    api.addHook('preHandler', requireAuth);

    api.get('/state', (req) => game.state(req.tgUser!));
    api.post('/tap', (req) => game.tap(req.tgUser!, tapSchema.parse(req.body)));
    api.post('/sell', (req) => game.sell(req.tgUser!, sellSchema.parse(req.body ?? {})));
    api.post('/upgrade', (req) => game.upgrade(req.tgUser!, upgradeSchema.parse(req.body)));
    api.post('/mine/deepen', (req) => game.deepen(req.tgUser!, deepenSchema.parse(req.body)));
    api.post('/mine/unlock', (req) => game.unlockMine(req.tgUser!, mineSchema.parse(req.body)));
    api.post('/mine/select', (req) => game.setActiveMine(req.tgUser!, mineSchema.parse(req.body)));
    api.post('/daily/claim', (req) => game.claimDaily(req.tgUser!, taskSchema.parse(req.body)));
    api.post('/daily/bonus', (req) => game.claimDailyBonus(req.tgUser!));
    api.post('/achievements/claim', (req) => game.claimAchievement(req.tgUser!, idSchema.parse(req.body)));
    api.post('/shop/tokens', (req) => game.buyWithTokens(req.tgUser!, tokenBuySchema.parse(req.body)));
    api.post('/equip', (req) => game.equip(req.tgUser!, equipSchema.parse(req.body)));

    api.get('/leaderboard', (req) => {
      const q = req.query as { type?: string };
      const type: BoardType = q.type === 'wealth' || q.type === 'daily' ? q.type : 'mined';
      return leaderboard.get(type, String(req.tgUser!.id));
    });

    api.post('/payments/invoice', async (req) => {
      const { productId } = invoiceSchema.parse(req.body);
      const data = await payments.createInvoice(req.tgUser!, productId);
      return { ok: true, ...data };
    });

    if (config.DEV_AUTH) {
      api.post('/payments/dev-pay', async (req) => {
        const { orderId } = z.object({ orderId: z.string().uuid() }).parse(req.body);
        const res = await payments.devPay(orderId, String(req.tgUser!.id));
        const st = await game.state(req.tgUser!);
        return { ...st, payment: res };
      });
    }
  }, { prefix: '/api' });

  // Telegram Bot Webhook (pre_checkout_query, successful_payment, refunded_payment, /start)
  app.post('/api/telegram/webhook', async (req, reply) => {
    if (config.WEBHOOK_SECRET) {
      const got = String(req.headers['x-telegram-bot-api-secret-token'] ?? '');
      if (!safeEqual(got, config.WEBHOOK_SECRET)) {
        return reply.status(403).send({ ok: false, error: 'forbidden' });
      }
    }
    const update = req.body as any;
    if (!update || typeof update !== 'object') return { ok: true };

    if (update.pre_checkout_query) {
      await payments.handlePreCheckout(update.pre_checkout_query);
      return { ok: true };
    }
    const msg = update.message;
    if (msg?.successful_payment && msg.from?.id) {
      await payments.handleSuccessfulPayment(msg.from.id, msg.successful_payment);
      return { ok: true };
    }
    if (msg?.refunded_payment) {
      await payments.revoke(msg.refunded_payment.telegram_payment_charge_id, 'telegram_webhook');
      return { ok: true };
    }
    if (msg?.text && String(msg.text).startsWith('/start') && msg.chat?.id) {
      const params: Record<string, unknown> = {
        chat_id: msg.chat.id,
        text: 'Добро пожаловать в Idle Miner! Открывай шахты, улучшай оборудование и собирай редкие минералы.',
      };
      if (config.PUBLIC_URL) {
        params.reply_markup = {
          inline_keyboard: [[{ text: 'Открыть шахту', web_app: { url: config.PUBLIC_URL } }]],
        };
      }
      await bot.call('sendMessage', params).catch(() => {});
    }
    return { ok: true };
  });

  // Admin refund endpoint
  app.post('/api/admin/refund', async (req, reply) => {
    if (!config.ADMIN_TOKEN) return reply.status(404).send({ ok: false, error: 'disabled' });
    const got = String(req.headers['x-admin-token'] ?? '');
    if (!safeEqual(got, config.ADMIN_TOKEN)) return reply.status(403).send({ ok: false, error: 'forbidden' });
    const { chargeId } = z.object({ chargeId: z.string().min(1) }).parse(req.body);
    const res = await payments.refund(chargeId);
    return { ok: true, ...res };
  });

  // Serve built client static files if present
  const candidates = [
    config.STATIC_DIR,
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
  ].filter(Boolean);
  const staticDir = candidates.find((d) => fs.existsSync(path.join(d, 'index.html')));
  if (staticDir) {
    await app.register(fastifyStatic, { root: staticDir, prefix: '/' });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.status(404).send({ ok: false, error: 'not_found', message: 'Маршрут не найден' });
      return reply.sendFile('index.html');
    });
  }

  return { app, game, payments, leaderboard };
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
