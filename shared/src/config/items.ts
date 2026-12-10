import type { ItemDef } from '../types.js';

/**
 * Cosmetic items. They never change balance — only visuals.
 * Price can be in Stars, in free tokens, granted by achievement or event-only.
 */
export const ITEMS: ItemDef[] = [
  // Pickaxe skins
  { id: 'pickaxe_classic', name: 'Классическая кирка', slot: 'pickaxe', description: 'Надёжная кирка с деревянной рукоятью.', rarity: 'common', price: {}, colors: [0x9aa6b2, 0x8a5a2b] },
  { id: 'pickaxe_gold', name: 'Золотая кирка', slot: 'pickaxe', description: 'Сияет на весь забой.', rarity: 'rare', price: { tokens: 250 }, colors: [0xf4c430, 0x5a3a1a] },
  { id: 'pickaxe_frost', name: 'Ледяная кирка', slot: 'pickaxe', description: 'Сезонная награда Зимней ярмарки.', rarity: 'epic', price: { tokens: 150, event: 'winter_fest' }, colors: [0xaee6ff, 0x3d6f96] },
  { id: 'pickaxe_ruby', name: 'Рубиновая кирка', slot: 'pickaxe', description: 'Остриё из цельного рубина.', rarity: 'epic', price: { stars: 75 }, colors: [0xe0284a, 0x2a1a14] },
  { id: 'pickaxe_obsidian', name: 'Обсидиановая кирка', slot: 'pickaxe', description: 'Чёрное стекло с огненными прожилками.', rarity: 'legendary', price: { stars: 150 }, colors: [0x2a2a30, 0xff6a1a] },
  // Drill skins
  { id: 'drill_classic', name: 'Стандартный бур', slot: 'drill', description: 'Рабочая лошадка шахты.', rarity: 'common', price: {}, colors: [0xe8a33a, 0x5a6570] },
  { id: 'drill_steampunk', name: 'Стимпанк-бур', slot: 'drill', description: 'Медь, клёпки и манометры.', rarity: 'rare', price: { tokens: 300 }, colors: [0xc86a2a, 0x7a4a1a] },
  { id: 'drill_chrome', name: 'Хромированный бур', slot: 'drill', description: 'Зеркальный корпус и синие огни.', rarity: 'epic', price: { stars: 99 }, colors: [0xdfe8f0, 0x2f8fe0] },
  // Conveyor skins
  { id: 'conveyor_classic', name: 'Резиновая лента', slot: 'conveyor', description: 'Обычная лента на роликах.', rarity: 'common', price: {}, colors: [0x2a2a2e, 0x8a8f99] },
  { id: 'conveyor_wood', name: 'Дубовый конвейер', slot: 'conveyor', description: 'Старая добрая классика из дуба.', rarity: 'rare', price: { achievement: 'mined_100k' }, colors: [0x7a4a22, 0xc89a5a] },
  { id: 'conveyor_gold', name: 'Золотой конвейер', slot: 'conveyor', description: 'Каждый слиток едет как король.', rarity: 'legendary', price: { stars: 120 }, colors: [0x3a2a10, 0xf4c430] },
  // Helmets (miner outfit)
  { id: 'helmet_classic', name: 'Жёлтая каска', slot: 'helmet', description: 'Стандарт безопасности.', rarity: 'common', price: {}, colors: [0xf2c12e, 0xfff3a0] },
  { id: 'helmet_red', name: 'Каска бригадира', slot: 'helmet', description: 'Её носят лучшие.', rarity: 'rare', price: { tokens: 200 }, colors: [0xd8402a, 0xffd0a0] },
  { id: 'helmet_winter', name: 'Зимняя ушанка', slot: 'helmet', description: 'Тепло даже в Ледяном Разломе.', rarity: 'epic', price: { tokens: 120, event: 'winter_fest' }, colors: [0x6a4a3a, 0xf0f0f0] },
  { id: 'helmet_royal', name: 'Королевская каска', slot: 'helmet', description: 'С золотым гербом шахтёрской гильдии.', rarity: 'legendary', price: { stars: 90 }, colors: [0x1e3a6a, 0xf4c430] },
  // Decorations
  { id: 'deco_lanterns', name: 'Гирлянда фонарей', slot: 'decoration', description: 'Тёплый свет вдоль свода.', rarity: 'common', price: { tokens: 80 }, colors: [0xffc870, 0x5a3a1a] },
  { id: 'deco_crystals', name: 'Друза кристаллов', slot: 'decoration', description: 'Светящаяся друза у входа.', rarity: 'rare', price: { tokens: 160 }, colors: [0x5ff5e0, 0x2f8f88] },
  { id: 'deco_flag', name: 'Флаг гильдии', slot: 'decoration', description: 'Выдаётся за открытие четырёх шахт.', rarity: 'epic', price: { achievement: 'mines_4' }, colors: [0x2f6fe0, 0xf4c430] },
  { id: 'deco_tree', name: 'Шахтёрская ёлка', slot: 'decoration', description: 'Ёлка из кристаллов — символ Зимней ярмарки.', rarity: 'epic', price: { tokens: 100, event: 'winter_fest' }, colors: [0x1f9e6a, 0xffd25a] },
  { id: 'deco_gnome', name: 'Статуя гнома', slot: 'decoration', description: 'Покровитель шахтёров приглядывает за забоем.', rarity: 'epic', price: { stars: 50 }, colors: [0xd8402a, 0xf0e0c8] },
  { id: 'deco_fireflies', name: 'Пещерные светлячки', slot: 'decoration', description: 'Рой мягко светящихся огоньков.', rarity: 'epic', price: { stars: 60 }, colors: [0xd8ff7a, 0x8fe04a] },
  { id: 'deco_goldcart', name: 'Золотая вагонетка', slot: 'decoration', description: 'Вагонетка, доверху полная золота.', rarity: 'legendary', price: { stars: 150 }, colors: [0xf4c430, 0x5a3a1a] },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** Free default skin per slot. */
export const DEFAULT_SKINS = {
  pickaxe: 'pickaxe_classic',
  drill: 'drill_classic',
  conveyor: 'conveyor_classic',
  helmet: 'helmet_classic',
} as const;

export function isDefaultItem(id: string): boolean {
  return (Object.values(DEFAULT_SKINS) as string[]).includes(id);
}
