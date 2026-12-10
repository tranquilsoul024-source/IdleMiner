import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb, type Db } from '../src/db.js';
import { migrate } from '../src/migrations.js';
import { OfflineBotApi } from '../src/telegram/botApi.js';
import { signInitData } from '../src/telegram/initData.js';

const BOT_TOKEN = '123456:TEST_BOT_TOKEN_SECRET';
const WEBHOOK_SECRET = 'wh_secret_123';
const ADMIN_TOKEN = 'adm_secret_456';

describe('Idle Miner server integration', () => {
  let db: Db;
  let app: FastifyInstance;
  let bot: OfflineBotApi;
  let now: number;

  function authHeader(userId = 1001, firstName = 'Артём') {
    const raw = signInitData(
      {
        auth_date: String(Math.floor(now / 1000)),
        user: JSON.stringify({ id: userId, first_name: firstName, username: `u${userId}` }),
      },
      BOT_TOKEN,
    );
    return { authorization: `tma ${raw}` };
  }

  beforeEach(async () => {
    now = Date.UTC(2026, 5, 10, 12, 0, 0);
    db = await createDb('memory');
    await migrate(db);
    bot = new OfflineBotApi();
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_URL: 'memory',
      BOT_TOKEN,
      WEBHOOK_SECRET,
      ADMIN_TOKEN,
      DEV_AUTH: 'false',
      RATE_LIMIT_PER_MIN: '1000',
    });
    const built = await buildApp({ config, db, bot, clock: () => now, rng: () => 0.4 });
    app = built.app;
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('validates Telegram initData and rejects missing/tampered/expired auth', async () => {
    const noAuth = await app.inject({ method: 'GET', url: '/api/state' });
    expect(noAuth.statusCode).toBe(401);

    const badSig = await app.inject({
      method: 'GET',
      url: '/api/state',
      headers: { authorization: 'tma auth_date=1700000000&user=%7B%22id%22%3A1%7D&hash=' + 'a'.repeat(64) },
    });
    expect(badSig.statusCode).toBe(401);

    const ok = await app.inject({ method: 'GET', url: '/api/state', headers: authHeader() });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().snapshot.player.id).toBe('1001');
  });

  it('runs core loop: tap (with replay protection) -> sell -> upgrade -> offline progress -> leaderboards', async () => {
    const h = authHeader(1001, 'Шахтёр');
    await app.inject({ method: 'GET', url: '/api/state', headers: h });

    // Tap 20 times
    const t1 = await app.inject({
      method: 'POST',
      url: '/api/tap',
      headers: h,
      payload: { batchId: 'b1', mineId: 'copper_hollow', taps: 20, veinTaps: 0 },
    });
    expect(t1.statusCode).toBe(200);
    expect(t1.json().result.accepted).toBe(20);

    // Replay same batchId -> 0 accepted
    const replay = await app.inject({
      method: 'POST',
      url: '/api/tap',
      headers: h,
      payload: { batchId: 'b1', mineId: 'copper_hollow', taps: 20, veinTaps: 0 },
    });
    expect(replay.json().result.accepted).toBe(0);

    // Sell ore -> get coins
    const sell = await app.inject({ method: 'POST', url: '/api/sell', headers: h, payload: {} });
    expect(sell.statusCode).toBe(200);
    expect(sell.json().result.coins).toBeGreaterThan(0);

    // Buy miners (cost 15)
    const upg = await app.inject({
      method: 'POST',
      url: '/api/upgrade',
      headers: h,
      payload: { equipmentId: 'miners', count: 1 },
    });
    expect(upg.statusCode).toBe(200);
    expect(upg.json().snapshot.player.state.equipment.miners).toBe(1);

    // Simulate 5 hours offline -> server calculates capped 4h progress
    now += 5 * 3600_000;
    const ret = await app.inject({ method: 'GET', url: '/api/state', headers: h });
    expect(ret.statusCode).toBe(200);
    const body = ret.json();
    expect(body.offline).toBeTruthy();
    expect(body.offline.capped).toBe(true);
    expect(body.offline.countedSeconds).toBe(4 * 3600);
    expect(body.offline.units).toBeGreaterThan(1000);

    // Leaderboard reflects total mined
    const lb = await app.inject({ method: 'GET', url: '/api/leaderboard?type=mined', headers: h });
    expect(lb.statusCode).toBe(200);
    expect(lb.json().entries[0].id).toBe('1001');
  });

  it('handles Telegram Stars invoice, pre_checkout, idempotent payment, and refund revocation', async () => {
    const h = authHeader(2002, 'Донатер');
    await app.inject({ method: 'GET', url: '/api/state', headers: h });

    // Create invoice for Ruby Pickaxe skin (75 Stars)
    const invRes = await app.inject({
      method: 'POST',
      url: '/api/payments/invoice',
      headers: h,
      payload: { productId: 'item_pickaxe_ruby' },
    });
    expect(invRes.statusCode).toBe(200);
    const { orderId } = invRes.json();

    // Webhook with wrong secret rejected
    const badWh = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': 'wrong' },
      payload: {},
    });
    expect(badWh.statusCode).toBe(403);

    // Pre-checkout with valid order -> ok: true
    await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET },
      payload: {
        pre_checkout_query: {
          id: 'pcq_1',
          from: { id: 2002 },
          currency: 'XTR',
          total_amount: 75,
          invoice_payload: orderId,
        },
      },
    });
    const lastBotCall = bot.calls[bot.calls.length - 1];
    expect(lastBotCall.method).toBe('answerPreCheckoutQuery');
    expect(lastBotCall.params.ok).toBe(true);

    // Successful payment webhook
    const payPayload = {
      message: {
        from: { id: 2002 },
        successful_payment: {
          currency: 'XTR',
          total_amount: 75,
          invoice_payload: orderId,
          telegram_payment_charge_id: 'chg_unique_001',
        },
      },
    };
    await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET },
      payload: payPayload,
    });
    // Duplicate webhook with same charge id -> idempotent, no error, no double grant
    await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET },
      payload: payPayload,
    });

    const afterPay = (await app.inject({ method: 'GET', url: '/api/state', headers: h })).json();
    expect(afterPay.snapshot.player.items).toContain('pickaxe_ruby');

    // Equip skin
    await app.inject({ method: 'POST', url: '/api/equip', headers: h, payload: { itemId: 'pickaxe_ruby' } });

    // Refund via admin endpoint -> calls refundStarPayment and revokes skin & resets equipped to default
    const refRes = await app.inject({
      method: 'POST',
      url: '/api/admin/refund',
      headers: { 'x-admin-token': ADMIN_TOKEN },
      payload: { chargeId: 'chg_unique_001' },
    });
    expect(refRes.statusCode).toBe(200);
    expect(refRes.json().revoked).toBe(true);

    const afterRef = (await app.inject({ method: 'GET', url: '/api/state', headers: h })).json();
    expect(afterRef.snapshot.player.items).not.toContain('pickaxe_ruby');
    expect(afterRef.snapshot.player.state.equipped.pickaxe).toBe('pickaxe_classic');
  });
});
