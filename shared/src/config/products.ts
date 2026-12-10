import type { ProductDef } from '../types.js';
import { ITEMS } from './items.js';

/** Telegram Stars products. Everything here is cosmetic or convenience. */
export const PRODUCTS: ProductDef[] = [
  {
    id: 'premium_30d',
    title: 'Премиум-пропуск',
    description: '30 дней: +25% к доходу, offline-добыча до 12 ч, +10 жетонов в день к бонусу.',
    stars: 199,
    kind: 'premium',
    premiumDays: 30,
    subscription: true,
  },
  { id: 'boost_x2_1h', title: 'Ускоритель x2 на 1 час', description: 'Удваивает всю добычу на 1 час.', stars: 25, kind: 'boost', boost: { multiplier: 2, minutes: 60 } },
  { id: 'boost_x3_4h', title: 'Ускоритель x3 на 4 часа', description: 'Утраивает всю добычу на 4 часа.', stars: 120, kind: 'boost', boost: { multiplier: 3, minutes: 240 } },
  { id: 'auto_offline', title: 'Ночная смена', description: 'Навсегда +4 часа к лимиту offline-добычи.', stars: 150, kind: 'automation', automation: 'offlineExt' },
  { id: 'auto_vein', title: 'Сборщик жил', description: 'Шахтёры сами вырабатывают редкие жилы, пока вас нет.', stars: 120, kind: 'automation', automation: 'autoVein' },
  { id: 'auto_sell', title: 'Автопродажа склада', description: 'Руда, которую не успела переработать фабрика, продаётся автоматически.', stars: 90, kind: 'automation', automation: 'autoSell' },
  ...ITEMS.filter((i) => i.price.stars).map<ProductDef>((i) => ({
    id: `item_${i.id}`,
    title: i.name,
    description: i.description,
    stars: i.price.stars!,
    kind: 'item',
    itemId: i.id,
  })),
];

export const PRODUCT_MAP: Record<string, ProductDef> = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

/** Things purchasable with free tokens. */
export const TOKEN_BOOSTS = [
  { id: 'tboost_x2_30m', title: 'Ускоритель x2 на 30 минут', tokens: 40, multiplier: 2, minutes: 30 },
  { id: 'tboost_x2_2h', title: 'Ускоритель x2 на 2 часа', tokens: 130, multiplier: 2, minutes: 120 },
];

export const AUTOMATION_ITEM = (flag: string) => `automation:${flag}`;

export const PREMIUM = {
  incomeBonus: 0.25,
  offlineHours: 12,
  dailyBonusTokens: 10,
};
export const BASE_OFFLINE_HOURS = 4;
export const OFFLINE_EXT_HOURS = 4;
