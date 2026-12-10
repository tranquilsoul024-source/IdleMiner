import { randomUUID } from 'node:crypto';
import { AUTOMATION_ITEM, DEFAULT_SKINS, ITEM_MAP, PRODUCT_MAP, type ProductDef } from '@idle-miner/shared';
import type { Queryable } from '../db.js';
import type { BotApi } from '../telegram/botApi.js';
import { addBoost, audit, grantItem, loadPlayerForUpdate, savePlayer, type TgIdentity } from '../game/repo.js';
import { GameError, type GameService } from '../game/service.js';

const SUBSCRIPTION_PERIOD_SEC = 2_592_000; // 30 days, the only period Telegram allows

export interface PreCheckoutQuery {
  id: string;
  from: { id: number };
  currency: string;
  total_amount: number;
  invoice_payload: string;
}

export interface SuccessfulPayment {
  currency: string;
  total_amount: number;
  invoice_payload: string;
  telegram_payment_charge_id: string;
  provider_payment_charge_id?: string;
  subscription_expiration_date?: number;
  is_recurring?: boolean;
  is_first_recurring?: boolean;
}

export interface RefundedPayment {
  currency: string;
  total_amount: number;
  invoice_payload: string;
  telegram_payment_charge_id: string;
}

export class PaymentService {
  constructor(private game: GameService, private bot: BotApi) {}

  private get db() {
    return this.game.db;
  }

  /** Checks whether the product can be bought right now by this player. */
  private assertPurchasable(product: ProductDef, items: Set<string>) {
    if (product.kind === 'item' && items.has(product.itemId!)) throw new GameError('owned', 'Предмет уже куплен');
    if (product.kind === 'automation' && items.has(AUTOMATION_ITEM(product.automation!))) throw new GameError('owned', 'Улучшение уже куплено');
  }

  /** Step 1: client asks for an invoice. We create a pending order and an invoice link. */
  async createInvoice(who: TgIdentity, productId: string): Promise<{ orderId: string; link: string }> {
    const product = PRODUCT_MAP[productId];
    if (!product) throw new GameError('bad_product', 'Товар не найден');
    const orderId = randomUUID();
    await this.db.tx(async (q) => {
      const p = await loadPlayerForUpdate(q, who, this.game.clock());
      this.assertPurchasable(product, p.items);
      // Limit open orders to stop invoice spam.
      const open = await q.query<{ c: string }>(
        `SELECT COUNT(*) AS c FROM orders WHERE player_id = $1 AND status = 'pending' AND created_at > $2`,
        [p.id, new Date(this.game.clock() - 3_600_000)],
      );
      if (Number(open.rows[0].c) >= 20) throw new GameError('too_many_orders', 'Слишком много неоплаченных счетов, попробуйте позже', 429);
      await q.query('INSERT INTO orders (id, player_id, product_id, stars) VALUES ($1,$2,$3,$4)', [orderId, p.id, product.id, product.stars]);
    });
    const params: Record<string, unknown> = {
      title: product.title.slice(0, 32),
      description: product.description.slice(0, 255),
      payload: orderId,
      provider_token: '',
      currency: 'XTR',
      prices: [{ label: product.title.slice(0, 32), amount: product.stars }],
    };
    if (product.subscription) params.subscription_period = SUBSCRIPTION_PERIOD_SEC;
    const link = await this.bot.call<string>('createInvoiceLink', params);
    return { orderId, link };
  }

  /** Step 2: Telegram asks us to confirm the checkout (must answer within 10 s). */
  async handlePreCheckout(pcq: PreCheckoutQuery): Promise<void> {
    let error: string | null = null;
    try {
      const { rows } = await this.db.query<any>('SELECT * FROM orders WHERE id = $1', [pcq.invoice_payload]);
      const order = rows[0];
      const product = order && PRODUCT_MAP[order.product_id];
      if (!order || !product) error = 'Заказ не найден';
      else if (order.status !== 'pending') error = 'Заказ уже обработан';
      else if (String(order.player_id) !== String(pcq.from.id)) error = 'Заказ принадлежит другому игроку';
      else if (pcq.currency !== 'XTR' || pcq.total_amount !== Number(order.stars)) error = 'Неверная сумма';
      else {
        const items = await this.db.query<{ item_id: string }>('SELECT item_id FROM player_items WHERE player_id = $1', [order.player_id]);
        try {
          this.assertPurchasable(product, new Set(items.rows.map((r) => r.item_id)));
        } catch (e) {
          error = (e as Error).message;
        }
      }
    } catch (e) {
      error = 'Временная ошибка, попробуйте ещё раз';
    }
    await this.bot.call('answerPreCheckoutQuery', error ? { pre_checkout_query_id: pcq.id, ok: false, error_message: error } : { pre_checkout_query_id: pcq.id, ok: true });
  }

  /**
   * Step 3: payment completed. Idempotent: the UNIQUE telegram_charge_id guarantees
   * that a retried webhook can never grant the purchase twice.
   */
  async handleSuccessfulPayment(fromId: number | string, sp: SuccessfulPayment): Promise<{ granted: boolean; reason?: string }> {
    return this.db.tx(async (q) => {
      const { rows: orders } = await q.query<any>('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [sp.invoice_payload]);
      const order = orders[0];
      if (!order) {
        await audit(q, String(fromId), 'payment_unknown_order', sp);
        return { granted: false, reason: 'unknown_order' };
      }
      const product = PRODUCT_MAP[order.product_id];
      if (sp.currency !== 'XTR' || sp.total_amount !== Number(order.stars) || String(order.player_id) !== String(fromId)) {
        await audit(q, String(fromId), 'payment_mismatch', { sp, order });
        return { granted: false, reason: 'mismatch' };
      }
      const ins = await q.query<{ id: string }>(
        `INSERT INTO payments (telegram_charge_id, order_id, player_id, product_id, stars, is_recurring, subscription_expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (telegram_charge_id) DO NOTHING RETURNING id`,
        [
          sp.telegram_payment_charge_id, order.id, order.player_id, order.product_id, sp.total_amount,
          !!sp.is_recurring, sp.subscription_expiration_date ? new Date(sp.subscription_expiration_date * 1000) : null,
        ],
      );
      if (ins.rowCount === 0) return { granted: false, reason: 'duplicate' };
      const paymentId = String(ins.rows[0].id);
      await q.query(`UPDATE orders SET status = 'paid', paid_at = COALESCE(paid_at, now()) WHERE id = $1`, [order.id]);
      await this.grant(q, String(order.player_id), product, paymentId, sp);
      await audit(q, String(order.player_id), 'payment_granted', { product: product.id, stars: sp.total_amount, charge: sp.telegram_payment_charge_id });
      return { granted: true };
    });
  }

  private async grant(q: Queryable, playerId: string, product: ProductDef, paymentId: string, sp: SuccessfulPayment) {
    const now = this.game.clock();
    const p = await loadPlayerForUpdate(q, { id: playerId }, now);
    switch (product.kind) {
      case 'premium': {
        const days = product.premiumDays ?? 30;
        const fromTelegram = sp.subscription_expiration_date ? sp.subscription_expiration_date * 1000 : 0;
        const extended = Math.max(now, p.premiumUntil) + days * 86_400_000;
        const until = fromTelegram ? Math.max(fromTelegram, p.premiumUntil) : extended;
        await q.query('UPDATE players SET premium_until = $2 WHERE id = $1', [playerId, new Date(until)]);
        p.premiumUntil = until;
        break;
      }
      case 'boost':
        await addBoost(q, p, product.boost!.multiplier, product.boost!.minutes, `stars:${product.id}`, now, paymentId);
        break;
      case 'item':
        await grantItem(q, p, product.itemId!, 'stars', paymentId);
        break;
      case 'automation':
        await grantItem(q, p, AUTOMATION_ITEM(product.automation!), 'stars', paymentId);
        break;
    }
    // settle with old multipliers is already done by load; persist state.
    await savePlayer(q, p, now);
  }

  /** Revokes what a refunded payment granted. Idempotent. */
  async revoke(chargeId: string, source: string): Promise<{ revoked: boolean; reason?: string }> {
    return this.db.tx(async (q) => {
      const { rows } = await q.query<any>('SELECT * FROM payments WHERE telegram_charge_id = $1 FOR UPDATE', [chargeId]);
      const pay = rows[0];
      if (!pay) return { revoked: false, reason: 'unknown_payment' };
      if (pay.status === 'refunded') return { revoked: false, reason: 'already_refunded' };
      const now = this.game.clock();
      const playerId = String(pay.player_id);
      // Lock the player and settle production up to now before changing multipliers.
      const p = await loadPlayerForUpdate(q, { id: playerId }, now);
      const product = PRODUCT_MAP[pay.product_id];
      await q.query(`UPDATE payments SET status = 'refunded', refunded_at = now() WHERE id = $1`, [pay.id]);
      await q.query(`UPDATE orders SET status = 'refunded' WHERE id = $1`, [pay.order_id]);
      if (product?.kind === 'premium') {
        const days = product.premiumDays ?? 30;
        const until = Math.max(now, p.premiumUntil - days * 86_400_000);
        p.premiumUntil = until <= now ? 0 : until;
        await q.query('UPDATE players SET premium_until = $2 WHERE id = $1', [playerId, p.premiumUntil ? new Date(p.premiumUntil) : null]);
      } else if (product?.kind === 'boost') {
        await q.query('UPDATE boosts SET ends_at = LEAST(ends_at, $2), starts_at = LEAST(starts_at, $2) WHERE payment_id = $1', [pay.id, new Date(now)]);
        p.boosts = p.boosts.filter((b) => b.endsAt <= now);
      } else if (product) {
        const itemId = product.kind === 'item' ? product.itemId! : AUTOMATION_ITEM(product.automation!);
        await q.query('DELETE FROM player_items WHERE player_id = $1 AND item_id = $2 AND payment_id = $3', [playerId, itemId, pay.id]);
        p.items.delete(itemId);
        const item = ITEM_MAP[itemId];
        if (item && item.slot !== 'decoration' && p.state.equipped[item.slot] === itemId) {
          p.state.equipped[item.slot] = DEFAULT_SKINS[item.slot];
        }
      }
      await savePlayer(q, p, now);
      await audit(q, playerId, 'payment_refunded', { charge: chargeId, product: pay.product_id, source });
      return { revoked: true };
    });
  }

  /** Admin-initiated refund: asks Telegram to return Stars, then revokes. */
  async refund(chargeId: string): Promise<{ revoked: boolean; reason?: string }> {
    const { rows } = await this.db.query<any>('SELECT player_id, status FROM payments WHERE telegram_charge_id = $1', [chargeId]);
    if (!rows.length) throw new GameError('unknown_payment', 'Платёж не найден', 404);
    if (rows[0].status === 'refunded') return { revoked: false, reason: 'already_refunded' };
    await this.bot.call('refundStarPayment', { user_id: Number(rows[0].player_id), telegram_payment_charge_id: chargeId });
    return this.revoke(chargeId, 'admin');
  }

  /** Dev helper: simulates the whole Telegram flow for an order. */
  async devPay(orderId: string, fromId: string) {
    const { rows } = await this.db.query<any>('SELECT * FROM orders WHERE id = $1', [orderId]);
    if (!rows.length) throw new GameError('unknown_order', 'Заказ не найден', 404);
    const product = PRODUCT_MAP[rows[0].product_id];
    return this.handleSuccessfulPayment(fromId, {
      currency: 'XTR',
      total_amount: Number(rows[0].stars),
      invoice_payload: orderId,
      telegram_payment_charge_id: `dev_${randomUUID()}`,
      subscription_expiration_date: product.subscription ? Math.floor(this.game.clock() / 1000) + SUBSCRIPTION_PERIOD_SEC : undefined,
      is_recurring: product.subscription ? true : undefined,
      is_first_recurring: product.subscription ? true : undefined,
    });
  }
}
