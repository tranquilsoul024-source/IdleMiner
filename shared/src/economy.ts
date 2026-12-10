import { EQUIPMENT_MAP } from './config/equipment.js';
import { MINES, MINE_MAP } from './config/mines.js';
import { ORE_MAP } from './config/ores.js';
import { MINERALS } from './config/minerals.js';
import { activeEvent, eventEndsAt } from './config/events.js';
import { AUTOMATION_ITEM, BASE_OFFLINE_HOURS, OFFLINE_EXT_HOURS, PREMIUM } from './config/products.js';
import type { EquipmentId, GameState, MineDef, MineralDef, OreId, PlayerModel } from './types.js';

// ---------------------------------------------------------------------------
// Tunable constants
// ---------------------------------------------------------------------------
export const TAP = { ratePerSec: 12, burst: 40, maxPerRequest: 120 };
export const VEIN = { durationMs: 75_000, taps: 30, yieldMult: 8, minGapMs: 3 * 60_000, maxGapMs: 7 * 60_000 };
export const MINERAL_CHANCE = { tap: 0.0008, veinTap: 0.01, autoPerMineMinute: 0.003 };
export const MIN_OFFLINE_REPORT_SEC = 120;

// ---------------------------------------------------------------------------
// Equipment formulas
// ---------------------------------------------------------------------------
const milestone = (lvl: number, every: number) => Math.pow(2, Math.floor(lvl / every));

export function pickaxePower(lvl: number): number {
  return Math.pow(1.15, Math.max(0, lvl - 1)) * milestone(lvl, 25);
}
export function drillMult(lvl: number): number {
  return Math.pow(1.1, lvl) * milestone(lvl, 25);
}
export function minersRate(lvl: number): number {
  return lvl * 0.5 * milestone(lvl, 10);
}
export function conveyorCap(lvl: number): number {
  return 3 * Math.pow(1.22, Math.max(0, lvl - 1)) * milestone(lvl, 25);
}
export function refineryCap(lvl: number): number {
  return lvl <= 0 ? 0 : 4 * Math.pow(1.25, lvl - 1) * milestone(lvl, 25);
}
export function refineryMult(lvl: number): number {
  return lvl <= 0 ? 1 : Math.min(4, 1.3 + 0.02 * lvl);
}
export function rareBonus(drillLvl: number): number {
  return 1 + drillLvl * 0.02;
}
export function mineMult(depth: number): number {
  return (1 + 0.2 * (depth - 1)) * milestone(depth, 10);
}

export function equipmentCost(id: EquipmentId, level: number): number {
  const def = EQUIPMENT_MAP[id];
  const steps = level - Math.max(0, def.startLevel);
  return Math.ceil(def.baseCost * Math.pow(def.costGrowth, Math.max(0, steps)));
}

/** Cost of buying `count` levels starting at `level` (geometric series). */
export function equipmentCostBulk(id: EquipmentId, level: number, count: number): number {
  let total = 0;
  for (let i = 0; i < count; i++) total += equipmentCost(id, level + i);
  return total;
}

export function equipmentTier(id: EquipmentId, level: number): string {
  const def = EQUIPMENT_MAP[id];
  const idx = Math.min(def.tiers.length - 1, Math.floor(level / def.tierEvery));
  return def.tiers[idx];
}

/** Human-readable main stat of equipment at given level. */
export function equipmentStat(id: EquipmentId, level: number): number {
  switch (id) {
    case 'pickaxe': return pickaxePower(level);
    case 'drill': return drillMult(level);
    case 'miners': return minersRate(level);
    case 'conveyor': return conveyorCap(level);
    case 'refinery': return refineryCap(level);
  }
}

export function deepenCost(mine: MineDef, depth: number): number {
  return Math.ceil(mine.deepenBaseCost * Math.pow(mine.deepenGrowth, depth - 1));
}

// ---------------------------------------------------------------------------
// Collections & multipliers
// ---------------------------------------------------------------------------
export function mineralsForMine(mineId: string, nowMs: number): MineralDef[] {
  const list = MINERALS.filter((m) => m.mineId === mineId);
  const ev = activeEvent(nowMs);
  if (ev?.mineral) list.push(ev.mineral);
  return list;
}

export function collectionBonus(minerals: Record<string, number>): number {
  const owned = (id: string) => (minerals[id] ?? 0) > 0;
  const distinct = Object.keys(minerals).filter(owned).length;
  let sets = 0;
  for (const mine of MINES) {
    const set = MINERALS.filter((m) => m.mineId === mine.id);
    if (set.length && set.every((m) => owned(m.id))) sets++;
  }
  return 0.02 * distinct + 0.1 * sets;
}

export function isPremium(p: PlayerModel, t: number): boolean {
  return p.premiumUntil > t;
}

export function hasAutomation(p: PlayerModel, flag: string): boolean {
  return p.items.has(AUTOMATION_ITEM(flag));
}

export function boostMultAt(p: PlayerModel, t: number): number {
  let m = 1;
  for (const b of p.boosts) if (b.startsAt <= t && t < b.endsAt) m = Math.max(m, b.multiplier);
  return m;
}

export function coinMultAt(p: PlayerModel, t: number): number {
  return (1 + collectionBonus(p.state.minerals)) * (isPremium(p, t) ? 1 + PREMIUM.incomeBonus : 1);
}

export function productionMultAt(p: PlayerModel, t: number): number {
  const ev = activeEvent(t);
  return boostMultAt(p, t) * (1 + (ev?.productionBonus ?? 0));
}

export function offlineCapSec(p: PlayerModel, t: number): number {
  let h = isPremium(p, t) ? PREMIUM.offlineHours : BASE_OFFLINE_HOURS;
  if (hasAutomation(p, 'offlineExt')) h += OFFLINE_EXT_HOURS;
  return h * 3600;
}

export function mineWeightTotal(mine: MineDef): number {
  return mine.ores.reduce((s, o) => s + o.weight, 0);
}

export function isRareOre(mine: MineDef, ore: OreId): boolean {
  const w = mine.ores.find((o) => o.ore === ore)?.weight ?? 0;
  return w / mineWeightTotal(mine) <= 0.05;
}

export function mineAvgValue(mine: MineDef): number {
  const tw = mineWeightTotal(mine);
  return mine.ores.reduce((s, o) => s + (ORE_MAP[o.ore].value * o.weight) / tw, 0);
}

// ---------------------------------------------------------------------------
// Production rates
// ---------------------------------------------------------------------------
export interface MineRate {
  mineId: string;
  raw: number; // ore units / sec before conveyor
  cap: number;
  effective: number; // after conveyor & multipliers
  bottleneck: boolean;
}

export interface Rates {
  mines: MineRate[];
  totalUnits: number;
  oreRates: Record<OreId, number>;
  refineFraction: number;
  refineCap: number;
  refineMult: number;
  coinMult: number;
  productionMult: number;
  /** Coins/sec flowing automatically into balance (refinery + auto sell). */
  coinsPerSec: number;
  /** Ore units/sec accumulating in storage. */
  storagePerSec: number;
  /** Coins/sec if everything were sold at base price (for reward scaling). */
  potentialPerSec: number;
}

export function computeRates(p: PlayerModel, t: number): Rates {
  const s = p.state;
  const eq = s.equipment;
  const prodMult = productionMultAt(p, t);
  const coinMult = coinMultAt(p, t);
  const auto = minersRate(eq.miners) * drillMult(eq.drill);
  const cap = conveyorCap(eq.conveyor);
  const mines: MineRate[] = [];
  const oreRates: Record<OreId, number> = {};
  let totalUnits = 0;

  for (const def of MINES) {
    const m = s.mines[def.id];
    if (!m) continue;
    const raw = auto * mineMult(m.depth);
    const effective = Math.min(raw, cap) * prodMult;
    mines.push({ mineId: def.id, raw: raw * prodMult, cap: cap * prodMult, effective, bottleneck: raw > cap });
    totalUnits += effective;
    const tw = mineWeightTotal(def);
    for (const o of def.ores) oreRates[o.ore] = (oreRates[o.ore] ?? 0) + (effective * o.weight) / tw;
  }

  const refCap = refineryCap(eq.refinery) * prodMult;
  const refMult = refineryMult(eq.refinery);
  const refineFraction = totalUnits > 0 ? Math.min(1, refCap / totalUnits) : 0;
  let baseValue = 0;
  for (const [ore, r] of Object.entries(oreRates)) baseValue += r * ORE_MAP[ore].value;
  const autoSell = hasAutomation(p, 'autoSell');
  const refinedCoins = baseValue * refineFraction * refMult * coinMult;
  const soldCoins = autoSell ? baseValue * (1 - refineFraction) * coinMult : 0;

  return {
    mines,
    totalUnits,
    oreRates,
    refineFraction,
    refineCap: refCap,
    refineMult: refMult,
    coinMult,
    productionMult: prodMult,
    coinsPerSec: refinedCoins + soldCoins,
    storagePerSec: autoSell ? 0 : totalUnits * (1 - refineFraction),
    potentialPerSec: Math.max(baseValue * coinMult * Math.max(1, refineFraction * refMult), 0),
  };
}

// ---------------------------------------------------------------------------
// Settlement (server authoritative; pure & deterministic)
// ---------------------------------------------------------------------------
export interface SettleSummary {
  elapsedSec: number;
  countedSec: number;
  coins: number;
  units: number;
  ores: Record<OreId, number>;
  capped: boolean;
}

/**
 * Advances production from state.lastSettledAt to `now`.
 * Rates are piecewise constant; segments are split at boost/premium/event edges.
 * Offline time beyond the cap is discarded.
 */
export function settle(p: PlayerModel, now: number): SettleSummary {
  const s = p.state;
  const from = s.lastSettledAt;
  const summary: SettleSummary = { elapsedSec: 0, countedSec: 0, coins: 0, units: 0, ores: {}, capped: false };
  if (!(now > from)) {
    s.lastSettledAt = Math.max(from, now);
    return summary;
  }
  const elapsed = (now - from) / 1000;
  const capSec = offlineCapSec(p, from);
  const counted = Math.min(elapsed, capSec);
  const to = from + counted * 1000;
  summary.elapsedSec = elapsed;
  summary.countedSec = counted;
  summary.capped = elapsed > capSec;

  const edges = new Set<number>([from, to]);
  for (const b of p.boosts) {
    if (b.startsAt > from && b.startsAt < to) edges.add(b.startsAt);
    if (b.endsAt > from && b.endsAt < to) edges.add(b.endsAt);
  }
  if (p.premiumUntil > from && p.premiumUntil < to) edges.add(p.premiumUntil);
  const ev = activeEvent(from);
  if (ev) {
    const end = eventEndsAt(ev, from);
    if (end > from && end < to) edges.add(end);
  }
  const points = [...edges].sort((a, b) => a - b);

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dt = (b - a) / 1000;
    if (dt <= 0) continue;
    const r = computeRates(p, a);
    summary.coins += r.coinsPerSec * dt;
    for (const [ore, rate] of Object.entries(r.oreRates)) {
      const units = rate * dt;
      summary.units += units;
      summary.ores[ore] = (summary.ores[ore] ?? 0) + units;
      if (r.storagePerSec > 0) s.ores[ore] = (s.ores[ore] ?? 0) + units * (1 - r.refineFraction);
    }
  }

  p.coins += summary.coins;
  s.stats.totalMined += summary.units;
  s.stats.coinsEarned += summary.coins;
  s.lastSettledAt = now;
  return summary;
}

// ---------------------------------------------------------------------------
// Random rolls
// ---------------------------------------------------------------------------
export type Rng = () => number;

export function rollOre(mine: MineDef, rng: Rng): OreId {
  const tw = mineWeightTotal(mine);
  let x = rng() * tw;
  for (const o of mine.ores) {
    x -= o.weight;
    if (x < 0) return o.ore;
  }
  return mine.ores[mine.ores.length - 1].ore;
}

export function rollMineral(mineId: string, nowMs: number, rng: Rng): MineralDef {
  const list = mineralsForMine(mineId, nowMs);
  const tw = list.reduce((s, m) => s + m.weight, 0);
  let x = rng() * tw;
  for (const m of list) {
    x -= m.weight;
    if (x < 0) return m;
  }
  return list[list.length - 1];
}

/** Units of ore produced by one pickaxe tap in the given mine. */
export function tapUnits(state: GameState, mineId: string): number {
  const depth = state.mines[mineId]?.depth ?? 1;
  return pickaxePower(state.equipment.pickaxe) * mineMult(depth);
}

export function mineUnlockStatus(state: GameState, mine: MineDef): { ok: boolean; reason?: string } {
  if (state.mines[mine.id]) return { ok: false, reason: 'already' };
  if (!mine.unlock) return { ok: true };
  const req = mine.unlock.requires;
  if (req) {
    const prev = state.mines[req.mineId];
    if (!prev) return { ok: false, reason: `Сначала откройте «${MINE_MAP[req.mineId].name}»` };
    if (prev.depth < req.depth) return { ok: false, reason: `Нужна глубина ${req.depth} в «${MINE_MAP[req.mineId].name}»` };
  }
  return { ok: true };
}
