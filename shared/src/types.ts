// Core shared types. Everything game-related is data driven: add entries to
// the config arrays and both server and client pick them up automatically.

export type OreId = string;
export type MineId = string;
export type EquipmentId = 'pickaxe' | 'drill' | 'miners' | 'conveyor' | 'refinery';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface OreDef {
  id: OreId;
  name: string;
  /** Base sell price for one unit, in coins. */
  value: number;
  /** Visual: main color, light highlight, dark shade (hex numbers). */
  color: number;
  light: number;
  dark: number;
  /** Icon shape used by the renderer. */
  shape: 'lump' | 'nugget' | 'gem' | 'crystal' | 'star';
}

export interface MinePalette {
  skyTop: number;
  skyBottom: number;
  rock: number;
  rockDark: number;
  rockLight: number;
  accent: number;
  light: number;
  fog: number;
  beam: number;
}

export interface MineUnlock {
  cost: number;
  /** Previous mine must reach this depth level. */
  requires?: { mineId: MineId; depth: number };
}

export interface MineDef {
  id: MineId;
  name: string;
  description: string;
  palette: MinePalette;
  /** Ore drop weights. Weights are relative, not percentages. */
  ores: { ore: OreId; weight: number }[];
  unlock: MineUnlock | null; // null = starting mine
  deepenBaseCost: number;
  deepenGrowth: number;
  maxDepth: number;
  /** Ambient particle type for atmosphere. */
  ambient: 'dust' | 'embers' | 'sparkles' | 'snow' | 'stars' | 'drips';
}

export interface EquipmentDef {
  id: EquipmentId;
  name: string;
  description: string;
  /** Starting level for new players. */
  startLevel: number;
  maxLevel: number;
  baseCost: number;
  costGrowth: number;
  /** Tier names unlocked every `tierEvery` levels. */
  tiers: string[];
  tierEvery: number;
  statLabel: string;
}

export interface MineralDef {
  id: string;
  name: string;
  rarity: Rarity;
  mineId: MineId;
  color: number;
  light: number;
  /** Relative weight within its mine drop table. */
  weight: number;
  lore: string;
}

export type ItemSlot = 'pickaxe' | 'drill' | 'conveyor' | 'helmet' | 'decoration';

export interface ItemPrice {
  stars?: number;
  tokens?: number;
  /** Item is granted by an achievement only. */
  achievement?: string;
  /** Purchasable only during this seasonal event. */
  event?: string;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: ItemSlot;
  description: string;
  rarity: Rarity;
  price: ItemPrice;
  /** Visual tint parameters consumed by the renderer. */
  colors: number[];
}

export type StatKey =
  | 'taps'
  | 'totalMined'
  | 'coinsEarned'
  | 'upgrades'
  | 'veins'
  | 'rareOres'
  | 'sold'
  | 'minesUnlocked'
  | 'mineralsDistinct'
  | 'deepens';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  stat: StatKey;
  threshold: number;
  rewardTokens: number;
  rewardItem?: string;
}

export interface ProductDef {
  id: string;
  title: string;
  description: string;
  stars: number;
  kind: 'premium' | 'boost' | 'item' | 'automation';
  /** premium: days, boost: multiplier+minutes, item: item id, automation: flag */
  premiumDays?: number;
  boost?: { multiplier: number; minutes: number };
  itemId?: string;
  automation?: AutomationFlag;
  /** Telegram Stars subscription (premium only). */
  subscription?: boolean;
}

export type AutomationFlag = 'offlineExt' | 'autoVein' | 'autoSell';

export interface SeasonalEventDef {
  id: string;
  name: string;
  description: string;
  /** Month/day ranges (UTC), inclusive start, exclusive end; wraps year. */
  start: { month: number; day: number };
  end: { month: number; day: number };
  productionBonus: number;
  /** Event-only mineral that can drop in any mine. */
  mineral?: MineralDef;
  color: number;
}

export interface Boost {
  id: string;
  multiplier: number;
  startsAt: number; // ms
  endsAt: number; // ms
  source: string;
}

export interface DailyTaskTemplate {
  id: string;
  title: string;
  counter: DailyCounter;
  targets: number[];
  rewardTokens: number;
  /** Coin reward expressed in seconds of current income. */
  rewardIncomeSeconds: number;
}

export type DailyCounter = 'taps' | 'sold' | 'upgrades' | 'deepens' | 'rareOres' | 'veinTaps' | 'coinsEarned';

export interface PlayerStats {
  taps: number;
  totalMined: number;
  coinsEarned: number;
  upgrades: number;
  veins: number;
  rareOres: number;
  sold: number;
  deepens: number;
}

export interface DailyState {
  day: string; // YYYY-MM-DD (UTC)
  tasks: { id: string; target: number }[];
  counters: Partial<Record<DailyCounter, number>>;
  claimed: string[];
  bonusClaimed: boolean;
}

export interface VeinState {
  mineId: MineId;
  expiresAt: number;
  tapsLeft: number;
}

/** Persistent game state stored in JSONB (players.state). */
export interface GameState {
  v: number;
  equipment: Record<EquipmentId, number>;
  mines: Record<MineId, { depth: number }>;
  activeMine: MineId;
  ores: Record<OreId, number>;
  minerals: Record<string, number>;
  stats: PlayerStats;
  daily: DailyState;
  achievements: string[];
  tapBucket: { tokens: number; at: number };
  /** Recently processed tap batch ids (replay protection for client retries). */
  tapIds: string[];
  vein: VeinState | null;
  nextVeinAt: number;
  lastSettledAt: number;
  equipped: Partial<Record<Exclude<ItemSlot, 'decoration'>, string>>;
  hiddenDecorations: string[];
}

/** Player data passed into the economy functions. */
export interface PlayerModel {
  coins: number;
  tokens: number;
  premiumUntil: number; // ms, 0 = none
  state: GameState;
  items: Set<string>;
  boosts: Boost[];
}
