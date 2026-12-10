import { loadConfig } from './config.js';
import { createDb } from './db.js';
import { migrate } from './migrations.js';
import { OfflineBotApi, TelegramBotApi } from './telegram/botApi.js';
import { buildApp } from './app.js';

async function main() {
  const config = loadConfig();
  const db = await createDb(config.DATABASE_URL);
  const applied = await migrate(db);
  if (applied > 0) console.log(`[db] applied ${applied} migration(s)`);

  const bot = config.BOT_TOKEN ? new TelegramBotApi(config.BOT_TOKEN) : new OfflineBotApi();
  const { app } = await buildApp({ config, db, bot, logger: true });

  const close = async () => {
    await app.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);

  await app.listen({ port: config.PORT, host: config.HOST });
  console.log(`[server] listening on http://${config.HOST}:${config.PORT} (devAuth=${config.DEV_AUTH})`);

  // Auto-configure Telegram webhook & Mini App menu button in production
  if (config.isProd && config.BOT_TOKEN && config.PUBLIC_URL) {
    const base = config.PUBLIC_URL.replace(/\/+$/, '');
    bot
      .call('setWebhook', {
        url: `${base}/api/telegram/webhook`,
        ...(config.WEBHOOK_SECRET ? { secret_token: config.WEBHOOK_SECRET } : {}),
      })
      .then(() => console.log(`[telegram] webhook set -> ${base}/api/telegram/webhook`))
      .catch((e) => console.warn('[telegram] setWebhook warning:', e.message));

    bot
      .call('setChatMenuButton', {
        menu_button: { type: 'web_app', text: 'Играть', web_app: { url: base } },
      })
      .then(() => console.log(`[telegram] menu button set -> ${base}`))
      .catch((e) => console.warn('[telegram] setChatMenuButton warning:', e.message));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
