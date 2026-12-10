import { describe, expect, it } from 'vitest';
import {
  AUTOMATION_ITEM, BASE_OFFLINE_HOURS, MINERALS, PREMIUM,
  collectionBonus, computeRates, createInitialState, generateDaily, offlineCapSec, settle,
  type PlayerModel,
} from '@idle-miner/shared';

function makePlayer(now: number): PlayerModel {
  return {
    coins: 0,
    tokens: 0,
    premiumUntil: 0,
    state: createInitialState(now),
    items: new Set(),
    boosts: [],
  };
}

describe('shared economy', () => {
  it('applies conveyor bottleneck and refinery multiplier accurately', () => {
    const t = Date.UTC(2026, 5, 1, 12, 0, 0); // outside seasonal events
    const p = makePlayer(t);
    p.state.equipment.miners = 20; // high raw output
    p.state.equipment.conveyor = 1; // cap = 3/sec
    const r1 = computeRates(p, t);
    expect(r1.mines[0].bottleneck).toBe(true);
    expect(r1.totalUnits).toBeCloseTo(3, 5);
    expect(r1.coinsPerSec).toBe(0); // no refinery, no autoSell

    p.state.equipment.conveyor = 20;
    p.state.equipment.refinery = 5;
    const r2 = computeRates(p, t);
    expect(r2.mines[0].bottleneck).toBe(false);
    expect(r2.coinsPerSec).toBeGreaterThan(0);
    expect(r2.refineFraction).toBeGreaterThan(0);
  });

  it('settles piecewise across boost expiry and respects offline cap', () => {
    const t0 = Date.UTC(2026, 5, 1, 12, 0, 0);
    const p = makePlayer(t0);
    p.state.equipment.miners = 5;
    p.state.equipment.conveyor = 10;
    p.state.equipment.refinery = 10;
    const baseCoinsPerSec = computeRates(p, t0).coinsPerSec;

    // 1-hour x2 boost starting at t0
    p.boosts.push({ id: '1', multiplier: 2, startsAt: t0, endsAt: t0 + 3600_000, source: 'test' });

    // Advance 6 hours (base offline cap is 4 hours)
    const sum = settle(p, t0 + 6 * 3600_000);
    expect(sum.capped).toBe(true);
    expect(sum.countedSec).toBe(BASE_OFFLINE_HOURS * 3600);
    // 1h at 2x + 3h at 1x = 5h worth of base income
    expect(sum.coins).toBeCloseTo(baseCoinsPerSec * 5 * 3600, 1);
    expect(p.coins).toBeCloseTo(sum.coins, 1);
  });

  it('increases offline cap with premium and offlineExt automation', () => {
    const t = Date.UTC(2026, 5, 1, 12, 0, 0);
    const p = makePlayer(t);
    expect(offlineCapSec(p, t)).toBe(BASE_OFFLINE_HOURS * 3600);
    p.premiumUntil = t + 86_400_000;
    expect(offlineCapSec(p, t)).toBe(PREMIUM.offlineHours * 3600);
    p.items.add(AUTOMATION_ITEM('offlineExt'));
    expect(offlineCapSec(p, t)).toBe((PREMIUM.offlineHours + 4) * 3600);
  });

  it('grants collection bonus for individual minerals and full mine sets', () => {
    const copperMinerals = MINERALS.filter((m) => m.mineId === 'copper_hollow');
    expect(copperMinerals.length).toBe(2);
    expect(collectionBonus({ [copperMinerals[0].id]: 1 })).toBeCloseTo(0.02, 5);
    expect(collectionBonus({ [copperMinerals[0].id]: 1, [copperMinerals[1].id]: 3 })).toBeCloseTo(0.14, 5);
  });

  it('generates deterministic daily tasks per player and day', () => {
    const a = generateDaily('123', '2026-06-01', 1);
    const b = generateDaily('123', '2026-06-01', 1);
    expect(a.tasks).toEqual(b.tasks);
    expect(a.tasks.length).toBe(4);
  });
});
