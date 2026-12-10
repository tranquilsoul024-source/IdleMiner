import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(8080),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().default('pglite://./.data/pglite'),
  BOT_TOKEN: z.string().default(''),
  /** Public HTTPS URL of this server (used for Mini App button and webhook). */
  PUBLIC_URL: z.string().default(''),
  WEBHOOK_SECRET: z.string().default(''),
  ADMIN_TOKEN: z.string().default(''),
  /** Allows `Authorization: dev <id>:<name>` and fake payments. Never enable in production. */
  DEV_AUTH: bool,
  INIT_DATA_MAX_AGE_SEC: z.coerce.number().default(24 * 3600),
  CORS_ORIGIN: z.string().default(''),
  STATIC_DIR: z.string().default(''),
  RATE_LIMIT_PER_MIN: z.coerce.number().default(240),
});

export type AppConfig = z.infer<typeof schema> & { isProd: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const cfg = schema.parse(env);
  const isProd = cfg.NODE_ENV === 'production';
  if (isProd && cfg.DEV_AUTH) {
    console.warn('[config] DEV_AUTH is ignored in production');
    cfg.DEV_AUTH = false;
  }
  if (isProd && !cfg.BOT_TOKEN) throw new Error('BOT_TOKEN is required in production');
  if (!cfg.PUBLIC_URL && env.RENDER_EXTERNAL_URL) cfg.PUBLIC_URL = env.RENDER_EXTERNAL_URL;
  // Telegram setWebhook secret_token allows only [A-Za-z0-9_-]
  if (cfg.WEBHOOK_SECRET) cfg.WEBHOOK_SECRET = cfg.WEBHOOK_SECRET.replace(/[^A-Za-z0-9_-]/g, '');
  return { ...cfg, isProd };
}
