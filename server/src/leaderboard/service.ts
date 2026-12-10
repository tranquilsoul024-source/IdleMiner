import { dayKey, type LeaderboardEntry, type LeaderboardResponse } from '@idle-miner/shared';
import type { Db } from '../db.js';
import { displayName } from '../game/repo.js';

export type BoardType = 'mined' | 'wealth' | 'daily';

export class LeaderboardService {
  constructor(private db: Db, private clock: () => number = Date.now) {}

  async get(type: BoardType, playerId: string, limit = 50): Promise<LeaderboardResponse> {
    const now = this.clock();
    const lim = Math.max(1, Math.min(100, limit));

    if (type === 'daily') {
      const today = dayKey(now);
      const nextDay = new Date(`${today}T00:00:00.000Z`).getTime() + 86_400_000;
      const top = await this.db.query<any>(
        `SELECT p.id, p.first_name, p.username, p.premium_until, d.coins_earned AS val
         FROM daily_stats d
         JOIN players p ON p.id = d.player_id
         WHERE d.day = $1 AND d.coins_earned > 0
         ORDER BY d.coins_earned DESC, p.id ASC
         LIMIT $2`,
        [today, lim],
      );
      const entries = top.rows.map((r, i) => toEntry(r, i + 1, now));
      let me: LeaderboardEntry | null = entries.find((e) => e.id === playerId) ?? null;
      if (!me) {
        const my = await this.db.query<any>(
          `SELECT p.id, p.first_name, p.username, p.premium_until, COALESCE(d.coins_earned, 0) AS val
           FROM players p
           LEFT JOIN daily_stats d ON d.player_id = p.id AND d.day = $2
           WHERE p.id = $1`,
          [playerId, today],
        );
        if (my.rows.length && Number(my.rows[0].val) > 0) {
          const val = Number(my.rows[0].val);
          const above = await this.db.query<{ c: string }>(
            'SELECT COUNT(*) AS c FROM daily_stats WHERE day = $1 AND coins_earned > $2',
            [today, val],
          );
          me = toEntry(my.rows[0], Number(above.rows[0].c) + 1, now);
        }
      }
      return { ok: true, type, entries, me, resetsAt: nextDay };
    }

    const col = type === 'mined' ? 'total_mined' : 'coins';
    const top = await this.db.query<any>(
      `SELECT id, first_name, username, premium_until, ${col} AS val
       FROM players
       WHERE ${col} > 0
       ORDER BY ${col} DESC, id ASC
       LIMIT $1`,
      [lim],
    );
    const entries = top.rows.map((r, i) => toEntry(r, i + 1, now));
    let me: LeaderboardEntry | null = entries.find((e) => e.id === playerId) ?? null;
    if (!me) {
      const my = await this.db.query<any>(
        `SELECT id, first_name, username, premium_until, ${col} AS val FROM players WHERE id = $1`,
        [playerId],
      );
      if (my.rows.length) {
        const val = Number(my.rows[0].val);
        const above = await this.db.query<{ c: string }>(
          `SELECT COUNT(*) AS c FROM players WHERE ${col} > $1`,
          [val],
        );
        me = toEntry(my.rows[0], Number(above.rows[0].c) + 1, now);
      }
    }
    return { ok: true, type, entries, me };
  }
}

function toEntry(r: any, rank: number, now: number): LeaderboardEntry {
  return {
    rank,
    id: String(r.id),
    name: displayName(r.first_name, r.username),
    value: Number(r.val),
    premium: r.premium_until ? new Date(r.premium_until).getTime() > now : false,
  };
}
