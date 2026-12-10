import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { migrate } from './migrations.js';

async function main() {
  const config = loadConfig();
  const db = await createDb(config.DATABASE_URL);
  const applied = await migrate(db);
  console.log(`[migrate] done, applied: ${applied}`);
  await db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
