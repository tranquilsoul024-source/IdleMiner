import type { OreDef } from '../types.js';

export const ORES: OreDef[] = [
  { id: 'coal', name: 'Уголь', value: 1, color: 0x3a3d45, light: 0x6b7080, dark: 0x1c1e23, shape: 'lump' },
  { id: 'copper', name: 'Медь', value: 3, color: 0xd9793a, light: 0xf5ae74, dark: 0x8f4a1d, shape: 'nugget' },
  { id: 'iron', name: 'Железо', value: 8, color: 0x9aa6b2, light: 0xd8e0e8, dark: 0x5a6570, shape: 'nugget' },
  { id: 'silver', name: 'Серебро', value: 20, color: 0xc9d6e3, light: 0xffffff, dark: 0x7d8da0, shape: 'nugget' },
  { id: 'gold', name: 'Золото', value: 55, color: 0xf4c430, light: 0xfff0a0, dark: 0xb07f10, shape: 'nugget' },
  { id: 'ruby', name: 'Рубин', value: 150, color: 0xe0284a, light: 0xff8fa3, dark: 0x8a0f26, shape: 'gem' },
  { id: 'sapphire', name: 'Сапфир', value: 400, color: 0x2f6fe0, light: 0x9cc2ff, dark: 0x173f8f, shape: 'gem' },
  { id: 'emerald', name: 'Изумруд', value: 1100, color: 0x1fbf6a, light: 0x9cf5c4, dark: 0x0d7040, shape: 'gem' },
  { id: 'diamond', name: 'Алмаз', value: 3000, color: 0xbff4ff, light: 0xffffff, dark: 0x6cc4d8, shape: 'crystal' },
  { id: 'mythril', name: 'Мифрил', value: 8500, color: 0x4fe0d0, light: 0xc8fff8, dark: 0x1b8a80, shape: 'crystal' },
  { id: 'starstone', name: 'Звёздный камень', value: 25000, color: 0xffd25a, light: 0xfffbe0, dark: 0xc77d00, shape: 'star' },
];

export const ORE_MAP: Record<string, OreDef> = Object.fromEntries(ORES.map((o) => [o.id, o]));
