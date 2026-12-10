import type { ApiError, ApiResponse, LeaderboardResponse, TapResult } from '@idle-miner/shared';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        ready(): void;
        expand(): void;
        setHeaderColor?(c: string): void;
        setBackgroundColor?(c: string): void;
        openInvoice?(url: string, cb?: (status: string) => void): void;
        HapticFeedback?: {
          impactOccurred(style: 'light' | 'medium' | 'heavy'): void;
          notificationOccurred(type: 'error' | 'success' | 'warning'): void;
        };
      };
    };
  }
}

export const tg = () => window.Telegram?.WebApp;

function getAuthHeader(): string {
  const initData = tg()?.initData;
  if (initData) return `tma ${initData}`;
  // Local browser development fallback (requires DEV_AUTH=true on server)
  let devId = localStorage.getItem('idle_miner_dev_id');
  if (!devId) {
    devId = String(100000 + Math.floor(Math.random() * 899999));
    localStorage.setItem('idle_miner_dev_id', devId);
  }
  return `dev ${devId}:${encodeURIComponent('Шахтёр')}`;
}

export function isTelegramEnv(): boolean {
  return Boolean(tg()?.initData);
}

export function haptic(kind: 'light' | 'medium' | 'heavy' | 'success' | 'error') {
  const h = tg()?.HapticFeedback;
  if (!h) return;
  if (kind === 'success' || kind === 'error') h.notificationOccurred(kind);
  else h.impactOccurred(kind);
}

async function req<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: {
      Authorization: getAuthHeader(),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({ ok: false, error: 'bad_json', message: 'Ошибка ответа сервера' }))) as T | ApiError;
  if (!res.ok || (data as ApiError).ok === false) {
    const err = data as ApiError;
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  state: () => req<ApiResponse>('GET', '/api/state'),
  tap: (body: { batchId: string; mineId: string; taps: number; veinTaps: number }) => req<ApiResponse<TapResult>>('POST', '/api/tap', body),
  sell: (oreId?: string) => req<ApiResponse<{ coins: number; units: number }>>('POST', '/api/sell', oreId ? { oreId } : {}),
  upgrade: (equipmentId: string, count: number | 'max') => req<ApiResponse<{ level: number; bought: number; spent: number }>>('POST', '/api/upgrade', { equipmentId, count }),
  deepen: (mineId: string, count: number | 'max') => req<ApiResponse<{ depth: number; bought: number; spent: number }>>('POST', '/api/mine/deepen', { mineId, count }),
  unlockMine: (mineId: string) => req<ApiResponse<{ mineId: string }>>('POST', '/api/mine/unlock', { mineId }),
  selectMine: (mineId: string) => req<ApiResponse>('POST', '/api/mine/select', { mineId }),
  claimDaily: (taskId: string) => req<ApiResponse<{ tokens: number; coins: number }>>('POST', '/api/daily/claim', { taskId }),
  claimDailyBonus: () => req<ApiResponse<{ tokens: number }>>('POST', '/api/daily/bonus', {}),
  claimAchievement: (id: string) => req<ApiResponse<{ tokens: number; item: string | null }>>('POST', '/api/achievements/claim', { id }),
  buyWithTokens: (kind: 'item' | 'boost', id: string) => req<ApiResponse>('POST', '/api/shop/tokens', { kind, id }),
  equip: (itemId: string) => req<ApiResponse>('POST', '/api/equip', { itemId }),
  leaderboard: (type: 'mined' | 'wealth' | 'daily') => req<LeaderboardResponse>('GET', `/api/leaderboard?type=${type}`),
  createInvoice: (productId: string) => req<{ ok: true; orderId: string; link: string }>('POST', '/api/payments/invoice', { productId }),
  devPay: (orderId: string) => req<ApiResponse>('POST', '/api/payments/dev-pay', { orderId }),
};
