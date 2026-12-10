import type { MineralDef } from '../types.js';

/** Collectible rare minerals. Each mine has its own set; full sets give income bonuses. */
export const MINERALS: MineralDef[] = [
  { id: 'amber_fossil', name: 'Янтарь с древним жуком', rarity: 'rare', mineId: 'copper_hollow', color: 0xf0a020, light: 0xffe08a, weight: 70, lore: 'Жук застыл в смоле миллионы лет назад.' },
  { id: 'malachite_rose', name: 'Малахитовая роза', rarity: 'epic', mineId: 'copper_hollow', color: 0x1f9e6a, light: 0x8ff0c0, weight: 30, lore: 'Узор на срезе похож на распустившийся цветок.' },
  { id: 'pyrite_cube', name: 'Кубик пирита', rarity: 'rare', mineId: 'iron_caverns', color: 0xd4b04a, light: 0xfff0a8, weight: 70, lore: 'Идеальный куб, сделанный самой природой.' },
  { id: 'hematite_heart', name: 'Сердце гематита', rarity: 'epic', mineId: 'iron_caverns', color: 0x7a2a2a, light: 0xd07070, weight: 30, lore: 'Тяжёлое и холодное, как сама пещера.' },
  { id: 'sun_nugget', name: 'Солнечный самородок', rarity: 'rare', mineId: 'golden_depths', color: 0xffc21a, light: 0xfff4b0, weight: 70, lore: 'Говорят, он тёплый даже в темноте.' },
  { id: 'tiger_eye', name: 'Тигровый глаз', rarity: 'epic', mineId: 'golden_depths', color: 0xb8721a, light: 0xffd080, weight: 30, lore: 'Полосы переливаются при каждом повороте.' },
  { id: 'aqua_geode', name: 'Аквамариновая жеода', rarity: 'rare', mineId: 'crystal_grotto', color: 0x3fd8d0, light: 0xc8fffa, weight: 70, lore: 'Внутри — крошечный кристальный грот.' },
  { id: 'moon_pearl', name: 'Лунная жемчужина', rarity: 'legendary', mineId: 'crystal_grotto', color: 0xe8f0ff, light: 0xffffff, weight: 30, lore: 'Найдена на дне подземного озера.' },
  { id: 'frost_shard', name: 'Осколок вечного льда', rarity: 'rare', mineId: 'frost_rift', color: 0x9fdcff, light: 0xf0fbff, weight: 70, lore: 'Не тает даже в ладони.' },
  { id: 'aurora_opal', name: 'Опал северного сияния', rarity: 'legendary', mineId: 'frost_rift', color: 0x5fe0b0, light: 0xd0fff0, weight: 30, lore: 'Внутри мерцают зелёные всполохи.' },
  { id: 'obsidian_eye', name: 'Обсидиановое око', rarity: 'epic', mineId: 'magma_core', color: 0x2a2a30, light: 0xff7a3a, weight: 70, lore: 'Застывшая лава с огненной искрой внутри.' },
  { id: 'phoenix_ember', name: 'Уголь феникса', rarity: 'legendary', mineId: 'magma_core', color: 0xff5a1a, light: 0xffd080, weight: 30, lore: 'Вечно тлеющий камень, не дающий дыма.' },
  { id: 'meteor_iron', name: 'Метеоритное железо', rarity: 'epic', mineId: 'starfall_abyss', color: 0x6a7a90, light: 0xd0e0f0, weight: 70, lore: 'Узор Видманштеттена не спутать ни с чем.' },
  { id: 'star_heart', name: 'Сердце звезды', rarity: 'legendary', mineId: 'starfall_abyss', color: 0xffd25a, light: 0xffffff, weight: 30, lore: 'Самая редкая находка в истории шахтёрского дела.' },
];

export const RARITY_INFO = {
  common: { name: 'Обычный', color: 0xb8c0c8 },
  rare: { name: 'Редкий', color: 0x4fb3ff },
  epic: { name: 'Эпический', color: 0xffa83a },
  legendary: { name: 'Легендарный', color: 0xffd84a },
} as const;
