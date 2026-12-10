import { EQUIPMENT } from './config/equipment.js';
import { START_MINE } from './config/mines.js';
import { ACHIEVEMENTS, DAILY_TASKS, DAILY_TASKS_PER_DAY } from './config/progression.js';
import { DEFAULT_SKINS } from './config/items.js';
import type { AchievementDef, DailyState, EquipmentId, GameState, StatKey } from './types.js';

export const STATE_VERSION = 1;

export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function createInitialState(now: number): GameState {
  const equipment = Object.fromEntries(EQUIPMENT.map((e) => [e.id, e.startLevel])) as Record<EquipmentId, number>;
  return {
    v: STATE_VERSION,
    equipment,
    mines: { [START_MINE]: { depth: 1 } },
    activeMine: START_MINE,
    ores: {},
    minerals: {},
    stats: { taps: 0, totalMined: 0, coinsEarned: 0, upgrades: 0, veins: 0, rareOres: 0, sold: 0, deepens: 0 },
    daily: { day: '', tasks: [], counters: {}, claimed: [], bonusClaimed: false },
    achievements: [],
    tapBucket: { tokens: 40, at: now },
    tapIds: [],
    vein: null,
    nextVeinAt: now + 60_000,
    lastSettledAt: now,
    equipped: { ...DEFAULT_SKINS },
    hiddenDecorations: [],
  };
}

/** Fills in fields added in later versions so old saves keep working. */
export function migrateState(raw: Partial<GameState>, now: number): GameState {
  const base = createInitialState(now);
  const s = { ...base, ...raw } as GameState;
  s.equipment = { ...base.equipment, ...(raw.equipment ?? {}) };
  s.stats = { ...base.stats, ...(raw.stats ?? {}) };
  s.equipped = { ...base.equipped, ...(raw.equipped ?? {}) };
  s.daily = { ...base.daily, ...(raw.daily ?? {}) };
  s.v = STATE_VERSION;
  return s;
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic daily task set for a player and day. */
export function generateDaily(playerId: string, day: string, minesUnlocked: number): DailyState {
  const pool = [...DAILY_TASKS];
  let seed = hash(`${playerId}:${day}`);
  const next = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0;
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909) >>> 0;
    return (seed ^= seed >>> 16) / 4294967296;
  };
  const tasks: DailyState['tasks'] = [];
  while (tasks.length < DAILY_TASKS_PER_DAY && pool.length) {
    const t = pool.splice(Math.floor(next() * pool.length), 1)[0];
    const tierIdx = Math.min(t.targets.length - 1, Math.floor(minesUnlocked / 2) + (next() < 0.3 ? 1 : 0));
    tasks.push({ id: t.id, target: t.targets[Math.max(0, tierIdx)] });
  }
  return { day, tasks, counters: {}, claimed: [], bonusClaimed: false };
}

export function statValue(state: GameState, stat: StatKey): number {
  switch (stat) {
    case 'minesUnlocked': return Object.keys(state.mines).length;
    case 'mineralsDistinct': return Object.values(state.minerals).filter((n) => n > 0).length;
    default: return state.stats[stat];
  }
}

export function achievementReady(state: GameState, a: AchievementDef): boolean {
  return statValue(state, a.stat) >= a.threshold;
}

export function claimableAchievements(state: GameState): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !state.achievements.includes(a.id) && achievementReady(state, a));
}

// ---------------------------------------------------------------------------
// Formatting (shared by client UI and bot messages)
// ---------------------------------------------------------------------------
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function fmt(n: number, digits = 1): string {
  if (!isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n, digits);
  if (n < 1000) return n < 10 && n % 1 !== 0 ? n.toFixed(digits) : Math.floor(n).toString();
  const tier = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(n) / 3));
  const scaled = n / Math.pow(1000, tier);
  const d = scaled >= 100 ? 0 : digits;
  return scaled.toFixed(d).replace(/\.0+$/, '') + SUFFIXES[tier];
}

export function fmtDuration(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h} ч ${m.toString().padStart(2, '0')} мин`;
  if (m > 0) return `${m} мин ${s.toString().padStart(2, '0')} с`;
  return `${s} с`;
}
