import pg from 'pg';

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

export interface Queryable {
  query<T = any>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
}

export interface Db extends Queryable {
  /** Runs fn inside a single transaction (BEGIN/COMMIT, ROLLBACK on error). */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// pg returns BIGINT/NUMERIC as strings by default; we keep BIGINT ids as strings
// but parse doubles normally (default behaviour for float8).

class PgDb implements Db {
  constructor(private pool: pg.Pool) {}
  async query<T>(sql: string, params: unknown[] = []) {
    const r = await this.pool.query(sql, params as any[]);
    return { rows: r.rows as T[], rowCount: r.rowCount ?? 0 };
  }
  async tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const q: Queryable = {
        query: async <R>(sql: string, params: unknown[] = []) => {
          const r = await client.query(sql, params as any[]);
          return { rows: r.rows as R[], rowCount: r.rowCount ?? 0 };
        },
      };
      const res = await fn(q);
      await client.query('COMMIT');
      return res;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }
  close() {
    return this.pool.end();
  }
}

/**
 * Embedded PostgreSQL (PGlite / WASM) for local development and tests.
 * Single connection, so transactions are serialized with a mutex.
 */
class PgliteDb implements Db {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private db: any) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => {});
    return run;
  }
  query<T>(sql: string, params: unknown[] = []) {
    return this.lock(async () => {
      const r = await this.db.query(sql, params);
      return { rows: r.rows as T[], rowCount: r.affectedRows ?? r.rows.length };
    });
  }
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
    return this.lock(() =>
      this.db.transaction(async (t: any) => {
        const q: Queryable = {
          query: async <R>(sql: string, params: unknown[] = []) => {
            const r = await t.query(sql, params);
            return { rows: r.rows as R[], rowCount: r.affectedRows ?? r.rows.length };
          },
        };
        return fn(q);
      }),
    );
  }
  close() {
    return this.db.close();
  }
}

export async function createDb(url: string): Promise<Db> {
  if (url.startsWith('pglite:') || url === 'memory') {
    const { PGlite } = await import('@electric-sql/pglite');
    const path = url === 'memory' || url === 'pglite://memory' ? undefined : url.replace(/^pglite:\/\//, '');
    if (path) {
      const fs = await import('node:fs');
      fs.mkdirSync(path, { recursive: true });
    }
    const db = new PGlite(path);
    await db.waitReady;
    return new PgliteDb(db);
  }
  // Parse BIGINT (int8) as string ids, keep float8 as numbers.
  pg.types.setTypeParser(20, (v) => v);
  const pool = new pg.Pool({ connectionString: url, max: 20 });
  return new PgDb(pool);
}
