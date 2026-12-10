import type { MineDef } from '../types.js';

/**
 * Mines are ordered: each next mine contains more valuable ore.
 * To add a new mine just append an entry (and optionally new ores in ores.ts).
 */
export const MINES: MineDef[] = [
  {
    id: 'copper_hollow',
    name: 'Медная Жила',
    description: 'Тёплая штольня с фонарями. Здесь начинается любая династия шахтёров.',
    palette: {
      skyTop: 0x2a1a12, skyBottom: 0x4a2c1a, rock: 0x7a4e30, rockDark: 0x4d2f1c, rockLight: 0xa86f47,
      accent: 0xffb347, light: 0xffc870, fog: 0x3a2214, beam: 0x8a5a2b,
    },
    ores: [
      { ore: 'coal', weight: 65 },
      { ore: 'copper', weight: 32 },
      { ore: 'iron', weight: 3 },
    ],
    unlock: null,
    deepenBaseCost: 25,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'dust',
  },
  {
    id: 'iron_caverns',
    name: 'Железные Пещеры',
    description: 'Холодные сланцевые залы, где эхо кирок разносится на километры.',
    palette: {
      skyTop: 0x141b24, skyBottom: 0x26323f, rock: 0x4f5d6b, rockDark: 0x2e3843, rockLight: 0x7a8a99,
      accent: 0x8fd3ff, light: 0xcfe8ff, fog: 0x1a222c, beam: 0x6b5a48,
    },
    ores: [
      { ore: 'copper', weight: 55 },
      { ore: 'iron', weight: 41 },
      { ore: 'silver', weight: 4 },
    ],
    unlock: { cost: 2_500, requires: { mineId: 'copper_hollow', depth: 10 } },
    deepenBaseCost: 900,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'drips',
  },
  {
    id: 'golden_depths',
    name: 'Золотые Глубины',
    description: 'Песчаниковые своды, в которых блестят самородки размером с кулак.',
    palette: {
      skyTop: 0x2b1f0a, skyBottom: 0x4f3a12, rock: 0xb08a4a, rockDark: 0x7a5c2a, rockLight: 0xd8b878,
      accent: 0xffd84a, light: 0xfff0b0, fog: 0x3d2c0e, beam: 0x7a4f22,
    },
    ores: [
      { ore: 'iron', weight: 45 },
      { ore: 'silver', weight: 44 },
      { ore: 'gold', weight: 8 },
      { ore: 'ruby', weight: 3 },
    ],
    unlock: { cost: 60_000, requires: { mineId: 'iron_caverns', depth: 12 } },
    deepenBaseCost: 18_000,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'sparkles',
  },
  {
    id: 'crystal_grotto',
    name: 'Кристальный Грот',
    description: 'Подземное озеро и бирюзовые кристаллы, светящиеся в темноте.',
    palette: {
      skyTop: 0x06201f, skyBottom: 0x0d3a38, rock: 0x2c6b66, rockDark: 0x184340, rockLight: 0x4fa39b,
      accent: 0x5ff5e0, light: 0xbafff5, fog: 0x082a28, beam: 0x5a4a3a,
    },
    ores: [
      { ore: 'silver', weight: 40 },
      { ore: 'gold', weight: 40 },
      { ore: 'ruby', weight: 17 },
      { ore: 'sapphire', weight: 3 },
    ],
    unlock: { cost: 1_500_000, requires: { mineId: 'golden_depths', depth: 15 } },
    deepenBaseCost: 400_000,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'sparkles',
  },
  {
    id: 'frost_rift',
    name: 'Ледяной Разлом',
    description: 'Вечная мерзлота хранит сапфиры, вмёрзшие в голубой лёд.',
    palette: {
      skyTop: 0x0c1c2e, skyBottom: 0x1d3b5c, rock: 0x7fa8c9, rockDark: 0x4a7096, rockLight: 0xcfe6f7,
      accent: 0xaee6ff, light: 0xf0fbff, fog: 0x10263d, beam: 0x5d6f80,
    },
    ores: [
      { ore: 'gold', weight: 40 },
      { ore: 'ruby', weight: 38 },
      { ore: 'sapphire', weight: 19 },
      { ore: 'emerald', weight: 3 },
    ],
    unlock: { cost: 40_000_000, requires: { mineId: 'crystal_grotto', depth: 18 } },
    deepenBaseCost: 10_000_000,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'snow',
  },
  {
    id: 'magma_core',
    name: 'Магматическое Ядро',
    description: 'Раскалённые жилы у самого сердца планеты. Жарко, опасно, богато.',
    palette: {
      skyTop: 0x1a0805, skyBottom: 0x3d120a, rock: 0x4a2a24, rockDark: 0x2a1512, rockLight: 0x7a4436,
      accent: 0xff6a1a, light: 0xffb070, fog: 0x2a0c06, beam: 0x3a2a24,
    },
    ores: [
      { ore: 'ruby', weight: 40 },
      { ore: 'sapphire', weight: 38 },
      { ore: 'emerald', weight: 18 },
      { ore: 'diamond', weight: 3.5 },
      { ore: 'mythril', weight: 0.5 },
    ],
    unlock: { cost: 1_200_000_000, requires: { mineId: 'frost_rift', depth: 20 } },
    deepenBaseCost: 300_000_000,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'embers',
  },
  {
    id: 'starfall_abyss',
    name: 'Звёздная Бездна',
    description: 'Кратер древнего метеорита. Говорят, его камни помнят свет звёзд.',
    palette: {
      skyTop: 0x050b18, skyBottom: 0x0e1c33, rock: 0x22324a, rockDark: 0x121c2c, rockLight: 0x3e5576,
      accent: 0xffd25a, light: 0xfff2c0, fog: 0x08101f, beam: 0x3a3a46,
    },
    ores: [
      { ore: 'sapphire', weight: 40 },
      { ore: 'emerald', weight: 38 },
      { ore: 'diamond', weight: 18 },
      { ore: 'mythril', weight: 3.5 },
      { ore: 'starstone', weight: 0.5 },
    ],
    unlock: { cost: 40_000_000_000, requires: { mineId: 'magma_core', depth: 22 } },
    deepenBaseCost: 9_000_000_000,
    deepenGrowth: 1.21,
    maxDepth: 100,
    ambient: 'stars',
  },
];

export const MINE_MAP: Record<string, MineDef> = Object.fromEntries(MINES.map((m) => [m.id, m]));
export const START_MINE = MINES[0].id;
