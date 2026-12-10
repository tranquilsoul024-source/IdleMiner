import { createInitialState, migrateState, type Boost, type PlayerModel } from '@idle-miner/shared';
import type { Queryable } from '../db.js';

export interface LoadedPlayer extends PlayerModel {
  id: string;
  name: string;
  /** Values at load time, used to compute deltas when saving. */
  initial: { coinsEarned: number };
}

export interface TgIdentity {
  id: number | string;
  first_name?: string;
  username?: string;
}

const toMs = (v: unknown): number => (v ? new Date(v as string).getTime() : 0);

export function displayName(first: string | null, username: string | null): string {
  const n = (first || username || 'Шахтёр').replace(/[\u0000-\u001f]/g, '').trim();
  return n.slice(0, 32) || 'Шахтёр';
}

/** Creates the player if needed and loads it with a row lock (SELECT ... FOR UPDATE). */
export async function loadPlayerForUpdate(q: Queryable, who: TgIdentity, now: number): Promise<LoadedPlayer> {
  const id = String(who.id);
  await q.query(
    `INSERT INTO players (id, username, first_name, state) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [id, who.username ?? null, (who.first_name ?? '').slice(0, 64), JSON.stringify(createInitialState(now))],
  );
  const { rows } = await q.query<any>('SELECT * FROM players WHERE id = $1 FOR UPDATE', [id]);
  const row = rows[0];
  if (who.first_name !== undefined && (row.first_name !== who.first_name || row.username !== (who.username ?? null))) {
    await q.query('UPDATE players SET first_name = $2, username = $3 WHERE id = $1', [id, who.first_name.slice(0, 64), who.username ?? null]);
    row.first_name = who.first_name;
    row.username = who.username ?? null;
  }
  const rawState = typeof row.state === 'string' ? JSON.parse(row.state) : row.state;
  const state = migrateState(rawState, now);

  const items = await q.query<{ item_id: string }>('SELECT item_id FROM player_items WHERE player_id = $1', [id]);
  const boosts = await q.query<any>(
    'SELECT id, multiplier, starts_at, ends_at, source FROM boosts WHERE player_id = $1 AND ends_at > $2 ORDER BY starts_at',
    [id, new Date(Math.min(state.lastSettledAt, now))],
  );

  return {
    id,
    name: displayName(row.first_name, row.username),
    coins: Number(row.coins),
    tokens: Number(row.tokens),
    premiumUntil: toMs(row.premium_until),
    state,
    items: new Set(items.rows.map((r) => r.item_id)),
    boosts: boosts.rows.map<Boost>((b) => ({
      id: String(b.id),
      multiplier: Number(b.multiplier),
      startsAt: toMs(b.starts_at),
      endsAt: toMs(b.ends_at),
      source: b.source,
    })),
    initial: { coinsEarned: state.stats.coinsEarned },
  };
}

export async function savePlayer(q: Queryable, p: LoadedPlayer, now: number): Promise<void> {
  const s = p.state;
  if (!(p.coins >= 0) || !Number.isFinite(p.coins)) throw new Error('invariant: invalid coin balance');
  if (!(p.tokens >= 0) || !Number.isInteger(p.tokens)) throw new Error('invariant: invalid token balance');
  await q.query(
    `UPDATE players SET coins = $2, tokens = $3, total_mined = $4, coins_earned = $5, state = $6, updated_at = $7 WHERE id = $1`,
    [p.id, p.coins, p.tokens, s.stats.totalMined, s.stats.coinsEarned, JSON.stringify(s), new Date(now)],
  );
  const earned = s.stats.coinsEarned - p.initial.coinsEarned;
  if (earned > 0) {
    await q.query(
      `INSERT INTO daily_stats (player_id, day, coins_earned) VALUES ($1, $2, $3)
       ON CONFLICT (player_id, day) DO UPDATE SET coins_earned = daily_stats.coins_earned + EXCLUDED.coins_earned`,
      [p.id, new Date(now).toISOString().slice(0, 10), earned],
    );
  }
  p.initial.coinsEarned = s.stats.coinsEarned;
}

export async function addBoost(
  q: Queryable,
  p: PlayerModel & { id: string },
  multiplier: number,
  minutes: number,
  source: string,
  now: number,
  paymentId: string | null = null,
): Promise<Boost> {
  // Boosts with the same multiplier queue up instead of overlapping.
  const lastEnd = p.boosts.filter((b) => b.multiplier === multiplier && b.endsAt > now).reduce((m, b) => Math.max(m, b.endsAt), now);
  const startsAt = lastEnd;
  const endsAt = startsAt + minutes * 60_000;
  const { rows } = await q.query<{ id: string }>(
    `INSERT INTO boosts (player_id, multiplier, starts_at, ends_at, source, payment_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [p.id, multiplier, new Date(startsAt), new Date(endsAt), source, paymentId],
  );
  const boost: Boost = { id: String(rows[0].id), multiplier, startsAt, endsAt, source };
  p.boosts.push(boost);
  return boost;
}

export async function grantItem(q: Queryable, p: PlayerModel & { id: string }, itemId: string, source: string, paymentId: string | null = null) {
  const r = await q.query(
    `INSERT INTO player_items (player_id, item_id, source, payment_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
    [p.id, itemId, source, paymentId],
  );
  p.items.add(itemId);
  return r.rowCount > 0;
}

export async function audit(q: Queryable, playerId: string | null, kind: string, data: unknown) {
  await q.query('INSERT INTO audit_log (player_id, kind, data) VALUES ($1,$2,$3)', [playerId, kind, JSON.stringify(data)]);
}
