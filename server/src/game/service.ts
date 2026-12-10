import {
  ACHIEVEMENT_MAP, DAILY_BONUS, DAILY_TASK_MAP, DEFAULT_SKINS, EQUIPMENT_MAP, ITEM_MAP, MINES, MINE_MAP, MINERAL_CHANCE,
  MIN_OFFLINE_REPORT_SEC, ORE_MAP, PREMIUM, TAP, TOKEN_BOOSTS, VEIN, COMPETITION_REWARDS,
  achievementReady, activeEvent, coinMultAt, computeRates, dayKey, deepenCost, equipmentCost, eventEndsAt, generateDaily,
  hasAutomation, isPremium, isRareOre, mineUnlockStatus, mineralsForMine, productionMultAt, rareBonus, rollMineral, rollOre,
  settle, tapUnits,
  type ApiResponse, type EquipmentId, type OfflineReport, type PlayerModel, type Snapshot, type TapResult,
} from '@idle-miner/shared';
import type { Db, Queryable } from '../db.js';
import { addBoost, audit, grantItem, loadPlayerForUpdate, savePlayer, type LoadedPlayer, type TgIdentity } from './repo.js';

export class GameError extends Error {
  constructor(public code: string, message: string, public status = 400) {
    super(message);
  }
}

export interface GameDeps {
  db: Db;
  clock?: () => number;
  rng?: () => number;
}

type Ctx = { q: Queryable; p: LoadedPlayer; now: number; offline?: OfflineReport; competition?: ApiResponse['competition'] };

const MAX_BULK = 100;

export class GameService {
  readonly db: Db;
  readonly clock: () => number;
  readonly rng: () => number;

  constructor(deps: GameDeps) {
    this.db = deps.db;
    this.clock = deps.clock ?? Date.now;
    this.rng = deps.rng ?? Math.random;
  }

  // -------------------------------------------------------------------------
  // Core transaction wrapper: lock row → settle production → action → save
  // -------------------------------------------------------------------------
  async run<R>(who: TgIdentity, action: (ctx: Ctx) => Promise<R> | R, opts: { bootstrap?: boolean } = {}): Promise<ApiResponse<R>> {
    return this.db.tx(async (q) => {
      const now = this.clock();
      const p = await loadPlayerForUpdate(q, who, now);
      const ctx: Ctx = { q, p, now };
      this.prepare(ctx);
      if (opts.bootstrap) ctx.competition = await this.claimCompetitionReward(ctx);
      const result = await action(ctx);
      await savePlayer(q, p, now);
      const res: ApiResponse<R> = { ok: true, snapshot: this.snapshot(p, now) };
      if (result !== undefined) res.result = result;
      if (ctx.offline) res.offline = ctx.offline;
      if (ctx.competition) res.competition = ctx.competition;
      return res;
    });
  }

  private prepare(ctx: Ctx) {
    const { p, now } = ctx;
    const s = p.state;
    const sum = settle(p, now);

    // Offline extras: rare minerals found by miners & auto-mined veins.
    const minerals: string[] = [];
    let veins = 0;
    if (sum.countedSec >= 60 && s.equipment.miners > 0) {
      const bonus = rareBonus(s.equipment.drill);
      for (const mineId of Object.keys(s.mines)) {
        const lambda = (sum.countedSec / 60) * MINERAL_CHANCE.autoPerMineMinute * bonus;
        const n = poisson(lambda, this.rng);
        for (let i = 0; i < n; i++) {
          const m = rollMineral(mineId, now, this.rng);
          s.minerals[m.id] = (s.minerals[m.id] ?? 0) + 1;
          minerals.push(m.id);
        }
      }
      if (hasAutomation(p, 'autoVein') && sum.countedSec > MIN_OFFLINE_REPORT_SEC) {
        veins = Math.min(60, Math.floor(sum.countedSec / ((VEIN.minGapMs + VEIN.maxGapMs) / 2000)));
        const mineIds = Object.keys(s.mines);
        for (let i = 0; i < veins; i++) {
          const mine = MINE_MAP[mineIds[Math.floor(this.rng() * mineIds.length)]];
          const units = tapUnits(s, mine.id) * VEIN.yieldMult * VEIN.taps;
          const tw = mine.ores.reduce((a, o) => a + o.weight, 0);
          for (const o of mine.ores) {
            const u = (units * o.weight) / tw;
            s.ores[o.ore] = (s.ores[o.ore] ?? 0) + u;
            sum.ores[o.ore] = (sum.ores[o.ore] ?? 0) + u;
            sum.units += u;
            s.stats.totalMined += u;
          }
          s.stats.veins++;
        }
      }
    }
    if (sum.elapsedSec >= MIN_OFFLINE_REPORT_SEC) {
      ctx.offline = {
        seconds: sum.elapsedSec,
        countedSeconds: sum.countedSec,
        capped: sum.capped,
        coins: sum.coins,
        units: sum.units,
        ores: sum.ores,
        minerals,
        veins,
      };
    }

    // Daily tasks rollover
    const today = dayKey(now);
    if (s.daily.day !== today) s.daily = generateDaily(p.id, today, Object.keys(s.mines).length);

    // Rare vein lifecycle (server spawns; client can only tap it)
    if (s.vein && s.vein.expiresAt <= now) s.vein = null;
    if (!s.vein && now >= s.nextVeinAt) {
      const ids = Object.keys(s.mines);
      const preferActive = this.rng() < 0.6;
      const mineId = preferActive ? s.activeMine : ids[Math.floor(this.rng() * ids.length)];
      s.vein = { mineId, expiresAt: now + VEIN.durationMs, tapsLeft: VEIN.taps };
      s.nextVeinAt = now + VEIN.minGapMs + this.rng() * (VEIN.maxGapMs - VEIN.minGapMs);
    }
    // Prune old boosts from the in-memory model (they stay in DB for history)
    p.boosts = p.boosts.filter((b) => b.endsAt > now);
  }

  snapshot(p: LoadedPlayer, now: number): Snapshot {
    const ev = activeEvent(now);
    return {
      serverTime: now,
      player: {
        id: p.id,
        name: p.name,
        coins: p.coins,
        tokens: p.tokens,
        premiumUntil: p.premiumUntil,
        items: [...p.items],
        boosts: p.boosts,
        state: p.state,
      },
      event: ev ? { id: ev.id, name: ev.name, description: ev.description, endsAt: eventEndsAt(ev, now), bonus: ev.productionBonus } : null,
    };
  }

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  state(who: TgIdentity) {
    return this.run(who, () => undefined, { bootstrap: true });
  }

  tap(who: TgIdentity, input: { batchId: string; mineId: string; taps: number; veinTaps: number }) {
    return this.run<TapResult>(who, ({ p, now }) => {
      const s = p.state;
      const result: TapResult = { accepted: 0, ores: {}, rareOres: [], minerals: [], veinTaps: 0, veinDone: false };
      if (s.tapIds.includes(input.batchId)) return result; // replayed batch
      s.tapIds = [...s.tapIds.slice(-15), input.batchId];
      const mine = MINE_MAP[input.mineId];
      if (!mine || !s.mines[mine.id]) throw new GameError('mine_locked', 'Шахта ещё не открыта');

      // Token bucket: max TAP.ratePerSec sustained, TAP.burst instant.
      const b = s.tapBucket;
      b.tokens = Math.min(TAP.burst, b.tokens + (Math.max(0, now - b.at) / 1000) * TAP.ratePerSec);
      b.at = now;
      const requested = clampInt(input.taps, 0, TAP.maxPerRequest) + clampInt(input.veinTaps, 0, TAP.maxPerRequest);
      const allowed = Math.min(Math.floor(b.tokens), requested, TAP.maxPerRequest);
      b.tokens -= allowed;

      const vein = s.vein && s.vein.mineId === mine.id && s.vein.expiresAt > now ? s.vein : null;
      const veinTaps = vein ? Math.min(clampInt(input.veinTaps, 0, TAP.maxPerRequest), vein.tapsLeft, allowed) : 0;
      const normalTaps = Math.min(clampInt(input.taps, 0, TAP.maxPerRequest), allowed - veinTaps);
      const units = tapUnits(s, mine.id) * productionMultAt(p, now);
      const rb = rareBonus(s.equipment.drill);
      const rarest = mine.ores.reduce((a, o) => (o.weight < a.weight ? o : a)).ore;

      const give = (ore: string, u: number) => {
        s.ores[ore] = (s.ores[ore] ?? 0) + u;
        result.ores[ore] = (result.ores[ore] ?? 0) + u;
        s.stats.totalMined += u;
        if (isRareOre(mine, ore)) {
          s.stats.rareOres++;
          bump(s.daily.counters, 'rareOres', 1);
          result.rareOres.push(ore);
        }
      };
      const findMineral = (chance: number) => {
        if (this.rng() < chance * rb) {
          const m = rollMineral(mine.id, now, this.rng);
          s.minerals[m.id] = (s.minerals[m.id] ?? 0) + 1;
          result.minerals.push(m.id);
        }
      };

      for (let i = 0; i < normalTaps; i++) {
        give(rollOre(mine, this.rng), units);
        findMineral(MINERAL_CHANCE.tap);
      }
      for (let i = 0; i < veinTaps; i++) {
        const ore = this.rng() < 0.15 ? rarest : rollOre(mine, this.rng);
        give(ore, units * VEIN.yieldMult);
        findMineral(MINERAL_CHANCE.veinTap);
      }
      if (vein && veinTaps > 0) {
        vein.tapsLeft -= veinTaps;
        bump(s.daily.counters, 'veinTaps', veinTaps);
        if (vein.tapsLeft <= 0) {
          s.vein = null;
          s.stats.veins++;
          result.veinDone = true;
        }
      }
      result.accepted = normalTaps + veinTaps;
      result.veinTaps = veinTaps;
      s.stats.taps += result.accepted;
      bump(s.daily.counters, 'taps', result.accepted);
      return result;
    });
  }

  sell(who: TgIdentity, input: { oreId?: string }) {
    return this.run(who, ({ p, now }) => {
      const s = p.state;
      const mult = coinMultAt(p, now);
      let coins = 0;
      let units = 0;
      const ids = input.oreId ? [input.oreId] : Object.keys(s.ores);
      for (const id of ids) {
        const ore = ORE_MAP[id];
        if (!ore) throw new GameError('bad_ore', 'Неизвестная руда');
        const amount = s.ores[id] ?? 0;
        if (amount <= 0) continue;
        coins += amount * ore.value * mult;
        units += amount;
        s.ores[id] = 0;
      }
      if (units <= 0) throw new GameError('nothing_to_sell', 'Склад пуст');
      p.coins += coins;
      s.stats.coinsEarned += coins;
      s.stats.sold += units;
      bump(s.daily.counters, 'sold', Math.floor(units));
      return { coins, units };
    });
  }

  upgrade(who: TgIdentity, input: { equipmentId: string; count: number | 'max' }) {
    return this.run(who, ({ p }) => {
      const def = EQUIPMENT_MAP[input.equipmentId as EquipmentId];
      if (!def) throw new GameError('bad_equipment', 'Неизвестное оборудование');
      const s = p.state;
      const want = input.count === 'max' ? MAX_BULK : clampInt(input.count, 1, MAX_BULK);
      let bought = 0;
      let spent = 0;
      while (bought < want && s.equipment[def.id] < def.maxLevel) {
        const cost = equipmentCost(def.id, s.equipment[def.id]);
        if (cost > p.coins) break;
        p.coins -= cost;
        spent += cost;
        s.equipment[def.id]++;
        bought++;
      }
      if (bought === 0) {
        if (s.equipment[def.id] >= def.maxLevel) throw new GameError('max_level', 'Достигнут максимальный уровень');
        throw new GameError('not_enough_coins', 'Недостаточно монет');
      }
      p.coins = Math.max(0, p.coins);
      s.stats.upgrades += bought;
      bump(s.daily.counters, 'upgrades', bought);
      return { level: s.equipment[def.id], bought, spent };
    });
  }

  deepen(who: TgIdentity, input: { mineId: string; count: number | 'max' }) {
    return this.run(who, ({ p }) => {
      const mine = MINE_MAP[input.mineId];
      const s = p.state;
      if (!mine || !s.mines[mine.id]) throw new GameError('mine_locked', 'Шахта ещё не открыта');
      const want = input.count === 'max' ? MAX_BULK : clampInt(input.count, 1, MAX_BULK);
      let bought = 0;
      let spent = 0;
      while (bought < want && s.mines[mine.id].depth < mine.maxDepth) {
        const cost = deepenCost(mine, s.mines[mine.id].depth);
        if (cost > p.coins) break;
        p.coins -= cost;
        spent += cost;
        s.mines[mine.id].depth++;
        bought++;
      }
      if (bought === 0) {
        if (s.mines[mine.id].depth >= mine.maxDepth) throw new GameError('max_level', 'Максимальная глубина');
        throw new GameError('not_enough_coins', 'Недостаточно монет');
      }
      p.coins = Math.max(0, p.coins);
      s.stats.deepens += bought;
      bump(s.daily.counters, 'deepens', bought);
      return { depth: s.mines[mine.id].depth, bought, spent };
    });
  }

  unlockMine(who: TgIdentity, input: { mineId: string }) {
    return this.run(who, ({ p }) => {
      const mine = MINE_MAP[input.mineId];
      if (!mine) throw new GameError('bad_mine', 'Неизвестная шахта');
      const st = mineUnlockStatus(p.state, mine);
      if (!st.ok) throw new GameError('unlock_denied', st.reason === 'already' ? 'Шахта уже открыта' : st.reason!);
      const cost = mine.unlock?.cost ?? 0;
      if (cost > p.coins) throw new GameError('not_enough_coins', 'Недостаточно монет');
      p.coins = Math.max(0, p.coins - cost);
      p.state.mines[mine.id] = { depth: 1 };
      p.state.activeMine = mine.id;
      return { mineId: mine.id };
    });
  }

  setActiveMine(who: TgIdentity, input: { mineId: string }) {
    return this.run(who, ({ p }) => {
      if (!p.state.mines[input.mineId]) throw new GameError('mine_locked', 'Шахта ещё не открыта');
      p.state.activeMine = input.mineId;
    });
  }

  claimDaily(who: TgIdentity, input: { taskId: string }) {
    return this.run(who, ({ p, now }) => {
      const d = p.state.daily;
      const task = d.tasks.find((t) => t.id === input.taskId);
      const tpl = DAILY_TASK_MAP[input.taskId];
      if (!task || !tpl) throw new GameError('bad_task', 'Задание не найдено');
      if (d.claimed.includes(task.id)) throw new GameError('already_claimed', 'Награда уже получена');
      if ((d.counters[tpl.counter] ?? 0) < task.target) throw new GameError('not_done', 'Задание ещё не выполнено');
      const coins = Math.max(50, Math.floor(this.incomeForReward(p, now) * tpl.rewardIncomeSeconds));
      d.claimed.push(task.id);
      p.tokens += tpl.rewardTokens;
      p.coins += coins;
      return { tokens: tpl.rewardTokens, coins };
    });
  }

  claimDailyBonus(who: TgIdentity) {
    return this.run(who, async ({ q, p, now }) => {
      const d = p.state.daily;
      if (d.bonusClaimed) throw new GameError('already_claimed', 'Бонус уже получен');
      if (!d.tasks.every((t) => d.claimed.includes(t.id))) throw new GameError('not_done', 'Выполните все задания дня');
      d.bonusClaimed = true;
      const tokens = DAILY_BONUS.tokens + (isPremium(p, now) ? PREMIUM.dailyBonusTokens : 0);
      p.tokens += tokens;
      await addBoost(q, p, DAILY_BONUS.boostMultiplier, DAILY_BONUS.boostMinutes, 'daily_bonus', now);
      return { tokens };
    });
  }

  claimAchievement(who: TgIdentity, input: { id: string }) {
    return this.run(who, async ({ q, p }) => {
      const a = ACHIEVEMENT_MAP[input.id];
      if (!a) throw new GameError('bad_achievement', 'Достижение не найдено');
      if (p.state.achievements.includes(a.id)) throw new GameError('already_claimed', 'Награда уже получена');
      if (!achievementReady(p.state, a)) throw new GameError('not_done', 'Условие ещё не выполнено');
      p.state.achievements.push(a.id);
      p.tokens += a.rewardTokens;
      if (a.rewardItem) await grantItem(q, p, a.rewardItem, `achievement:${a.id}`);
      return { tokens: a.rewardTokens, item: a.rewardItem ?? null };
    });
  }

  buyWithTokens(who: TgIdentity, input: { kind: 'item' | 'boost'; id: string }) {
    return this.run(who, async ({ q, p, now }) => {
      if (input.kind === 'boost') {
        const b = TOKEN_BOOSTS.find((x) => x.id === input.id);
        if (!b) throw new GameError('bad_item', 'Товар не найден');
        if (p.tokens < b.tokens) throw new GameError('not_enough_tokens', 'Недостаточно жетонов');
        p.tokens -= b.tokens;
        await addBoost(q, p, b.multiplier, b.minutes, `tokens:${b.id}`, now);
        await audit(q, p.id, 'token_purchase', { id: b.id, tokens: b.tokens });
        return { id: b.id };
      }
      const item = ITEM_MAP[input.id];
      if (!item || !item.price.tokens) throw new GameError('bad_item', 'Товар нельзя купить за жетоны');
      if (item.price.event && activeEvent(now)?.id !== item.price.event) throw new GameError('event_over', 'Событие уже закончилось');
      if (p.items.has(item.id)) throw new GameError('owned', 'Уже куплено');
      if (p.tokens < item.price.tokens) throw new GameError('not_enough_tokens', 'Недостаточно жетонов');
      p.tokens -= item.price.tokens;
      await grantItem(q, p, item.id, 'tokens');
      await audit(q, p.id, 'token_purchase', { id: item.id, tokens: item.price.tokens });
      return { id: item.id };
    });
  }

  equip(who: TgIdentity, input: { itemId: string }) {
    return this.run(who, ({ p }) => {
      const item = ITEM_MAP[input.itemId];
      if (!item) throw new GameError('bad_item', 'Предмет не найден');
      const isDefault = (Object.values(DEFAULT_SKINS) as string[]).includes(item.id);
      if (!isDefault && !p.items.has(item.id)) throw new GameError('not_owned', 'Предмет не куплен');
      const s = p.state;
      if (item.slot === 'decoration') {
        s.hiddenDecorations = s.hiddenDecorations.includes(item.id)
          ? s.hiddenDecorations.filter((x) => x !== item.id)
          : [...s.hiddenDecorations, item.id];
      } else {
        s.equipped[item.slot] = item.id;
      }
    });
  }

  /** Coin income used to scale rewards: max of automatic income and active tapping estimate. */
  incomeForReward(p: PlayerModel, now: number): number {
    const r = computeRates(p, now);
    const mine = MINE_MAP[p.state.activeMine] ?? MINES[0];
    const avg = mine.ores.reduce((a, o) => a + ORE_MAP[o.ore].value * o.weight, 0) / mine.ores.reduce((a, o) => a + o.weight, 0);
    const tapIncome = tapUnits(p.state, mine.id) * avg * 3; // ~3 taps/sec
    return Math.max(r.potentialPerSec, tapIncome);
  }

  // -------------------------------------------------------------------------
  // Daily competition rewards for the previous (finished) day
  // -------------------------------------------------------------------------
  private async claimCompetitionReward({ q, p, now }: Ctx): Promise<ApiResponse['competition']> {
    const day = dayKey(now - 86_400_000);
    const mine = await q.query<{ coins_earned: number }>('SELECT coins_earned FROM daily_stats WHERE player_id = $1 AND day = $2', [p.id, day]);
    if (!mine.rows.length || !(Number(mine.rows[0].coins_earned) > 0)) return undefined;
    const exists = await q.query('SELECT 1 FROM competition_rewards WHERE player_id = $1 AND day = $2', [p.id, day]);
    if (exists.rows.length) return undefined;
    const { rows } = await q.query<{ c: string }>('SELECT COUNT(*) AS c FROM daily_stats WHERE day = $1 AND coins_earned > $2', [day, mine.rows[0].coins_earned]);
    const rank = Number(rows[0].c) + 1;
    const tokens = COMPETITION_REWARDS.find((r) => rank <= r.maxRank)!.tokens;
    const ins = await q.query(
      'INSERT INTO competition_rewards (player_id, day, rank, tokens) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [p.id, day, rank, tokens],
    );
    if (ins.rowCount === 0) return undefined;
    p.tokens += tokens;
    return { day, rank, tokens };
  }
}

function clampInt(v: unknown, min: number, max: number): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function bump<K extends string>(o: Partial<Record<K, number>>, k: K, v: number) {
  o[k] = (o[k] ?? 0) + v;
}

function poisson(lambda: number, rng: () => number): number {
  if (lambda <= 0) return 0;
  if (lambda > 30) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss(rng)));
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L);
  return k - 1;
}

function gauss(rng: () => number) {
  const u = Math.max(1e-12, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}
