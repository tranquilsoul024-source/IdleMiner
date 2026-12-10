import type { Db } from './db.js';

/** Append-only list of migrations. Never edit an applied migration — add a new one. */
const MIGRATIONS: { id: number; sql: string }[] = [
  {
    id: 1,
    sql: `
CREATE TABLE players (
  id            BIGINT PRIMARY KEY,
  username      TEXT,
  first_name    TEXT NOT NULL DEFAULT '',
  coins         DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (coins >= 0),
  tokens        INTEGER NOT NULL DEFAULT 0 CHECK (tokens >= 0),
  total_mined   DOUBLE PRECISION NOT NULL DEFAULT 0,
  coins_earned  DOUBLE PRECISION NOT NULL DEFAULT 0,
  premium_until TIMESTAMPTZ,
  state         JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX players_total_mined_idx ON players (total_mined DESC);
CREATE INDEX players_coins_idx ON players (coins DESC);

CREATE TABLE orders (
  id          UUID PRIMARY KEY,
  player_id   BIGINT NOT NULL REFERENCES players(id),
  product_id  TEXT NOT NULL,
  stars       INTEGER NOT NULL CHECK (stars > 0),
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','refunded')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at     TIMESTAMPTZ
);
CREATE INDEX orders_player_idx ON orders (player_id, created_at DESC);

CREATE TABLE payments (
  id                      BIGSERIAL PRIMARY KEY,
  telegram_charge_id      TEXT NOT NULL UNIQUE,
  order_id                UUID NOT NULL REFERENCES orders(id),
  player_id               BIGINT NOT NULL REFERENCES players(id),
  product_id              TEXT NOT NULL,
  stars                   INTEGER NOT NULL,
  status                  TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','refunded')),
  is_recurring            BOOLEAN NOT NULL DEFAULT false,
  subscription_expires_at TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  refunded_at             TIMESTAMPTZ
);
CREATE INDEX payments_player_idx ON payments (player_id);

CREATE TABLE player_items (
  player_id   BIGINT NOT NULL REFERENCES players(id),
  item_id     TEXT NOT NULL,
  source      TEXT NOT NULL,
  payment_id  BIGINT REFERENCES payments(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, item_id)
);

CREATE TABLE boosts (
  id          BIGSERIAL PRIMARY KEY,
  player_id   BIGINT NOT NULL REFERENCES players(id),
  multiplier  DOUBLE PRECISION NOT NULL,
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  source      TEXT NOT NULL,
  payment_id  BIGINT REFERENCES payments(id)
);
CREATE INDEX boosts_player_idx ON boosts (player_id, ends_at);

CREATE TABLE daily_stats (
  player_id     BIGINT NOT NULL REFERENCES players(id),
  day           DATE NOT NULL,
  coins_earned  DOUBLE PRECISION NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, day)
);
CREATE INDEX daily_stats_day_idx ON daily_stats (day, coins_earned DESC);

CREATE TABLE competition_rewards (
  player_id  BIGINT NOT NULL REFERENCES players(id),
  day        DATE NOT NULL,
  rank       INTEGER NOT NULL,
  tokens     INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, day)
);

CREATE TABLE audit_log (
  id         BIGSERIAL PRIMARY KEY,
  player_id  BIGINT,
  kind       TEXT NOT NULL,
  data       JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_player_idx ON audit_log (player_id, created_at DESC);
`,
  },
];

export async function migrate(db: Db): Promise<number> {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const { rows } = await db.query<{ id: number }>('SELECT id FROM schema_migrations');
  const done = new Set(rows.map((r) => Number(r.id)));
  let applied = 0;
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await db.tx(async (q) => {
      for (const stmt of m.sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await q.query(stmt);
      await q.query('INSERT INTO schema_migrations (id) VALUES ($1)', [m.id]);
    });
    applied++;
  }
  return applied;
}
