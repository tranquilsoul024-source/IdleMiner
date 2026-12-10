/** Minimal Telegram Bot API client (no external SDK). */
export interface BotApi {
  call<T = any>(method: string, params: Record<string, unknown>): Promise<T>;
}

export class TelegramBotApi implements BotApi {
  constructor(private token: string, private base = 'https://api.telegram.org') {}
  async call<T>(method: string, params: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${this.base}/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!body.ok) throw new Error(`Telegram ${method} failed: ${body.description ?? res.status}`);
    return body.result as T;
  }
}

/** Used when no BOT_TOKEN is configured (local dev). */
export class OfflineBotApi implements BotApi {
  calls: { method: string; params: Record<string, unknown> }[] = [];
  async call<T>(method: string, params: Record<string, unknown>): Promise<T> {
    this.calls.push({ method, params });
    if (method === 'createInvoiceLink') return `https://t.me/$dev-invoice-${params.payload}` as T;
    return true as T;
  }
}
