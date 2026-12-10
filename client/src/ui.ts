import {
  ACHIEVEMENTS, AUTOMATION_ITEM, DAILY_BONUS, DAILY_TASK_MAP, DEFAULT_SKINS, EQUIPMENT, ITEMS, MINES, MINERALS, MINE_MAP,
  ORES, ORE_MAP, PRODUCTS, RARITY_INFO, TOKEN_BOOSTS,
  achievementReady, collectionBonus, computeRates, deepenCost, equipmentCostBulk, equipmentStat, equipmentTier, fmt,
  fmtDuration, hasAutomation, isDefaultItem, isPremium, mineMult, mineUnlockStatus, refineryMult, statValue,
  type EquipmentId, type LeaderboardResponse, type OfflineReport, type PlayerModel, type Snapshot,
} from '@idle-miner/shared';
import { ICONS, mineralSvg, oreSvg } from './icons.js';

export type TabId = 'storage' | 'equipment' | 'mines' | 'quests' | 'ranks' | 'shop';

export interface UiHandlers {
  onSell(oreId?: string): void;
  onUpgrade(id: EquipmentId, count: number | 'max'): void;
  onDeepen(mineId: string, count: number | 'max'): void;
  onUnlockMine(mineId: string): void;
  onSelectMine(mineId: string): void;
  onClaimDaily(taskId: string): void;
  onClaimDailyBonus(): void;
  onClaimAchievement(id: string): void;
  onBuyTokens(kind: 'item' | 'boost', id: string): void;
  onBuyStars(productId: string): void;
  onEquip(itemId: string): void;
  onLoadLeaderboard(type: 'mined' | 'wealth' | 'daily'): void;
}

export function snapshotToModel(snap: Snapshot): PlayerModel {
  return {
    coins: snap.player.coins,
    tokens: snap.player.tokens,
    premiumUntil: snap.player.premiumUntil,
    state: snap.player.state,
    items: new Set(snap.player.items),
    boosts: snap.player.boosts,
  };
}

export class GameUI {
  private openTab: TabId | null = null;
  private buyCount: 1 | 10 | 'max' = 1;
  private questSub: 'daily' | 'collection' | 'achievements' = 'daily';
  private rankSub: 'mined' | 'wealth' | 'daily' = 'mined';
  private shopSub: 'stars' | 'tokens' | 'wardrobe' = 'stars';
  private board: LeaderboardResponse | null = null;

  private sheet = document.getElementById('sheet')!;
  private sheetTitle = document.getElementById('sheet-title')!;
  private sheetSub = document.getElementById('sheet-sub')!;
  private sheetBody = document.getElementById('sheet-body')!;
  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalCard = document.getElementById('modal-card')!;
  private toastStack = document.getElementById('toast-stack')!;

  private lastSnap: Snapshot | null = null;

  constructor(private h: UiHandlers) {
    document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as TabId;
        if (this.openTab === tab) this.closeSheet();
        else this.setTab(tab);
      });
    });
    document.getElementById('sheet-close')!.addEventListener('click', () => this.closeSheet());
    document.getElementById('btn-mine-pill')!.addEventListener('click', () => this.setTab('mines'));
    document.getElementById('btn-quick-sell')!.addEventListener('click', () => this.h.onSell());
    document.getElementById('btn-quick-deepen')!.addEventListener('click', () => {
      if (this.lastSnap) this.h.onDeepen(this.lastSnap.player.state.activeMine, 1);
    });
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.hideModal();
    });
  }

  setTab(tab: TabId) {
    this.openTab = tab;
    this.sheet.classList.remove('closed');
    this.sheet.setAttribute('aria-hidden', 'false');
    document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'ranks') this.h.onLoadLeaderboard(this.rankSub);
    this.renderSheet();
  }

  closeSheet() {
    this.openTab = null;
    this.sheet.classList.add('closed');
    this.sheet.setAttribute('aria-hidden', 'true');
    document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((b) => b.classList.remove('active'));
  }

  setLeaderboard(data: LeaderboardResponse) {
    this.board = data;
    if (this.openTab === 'ranks') this.renderSheet();
  }

  toast(msg: string, isError = false) {
    const el = document.createElement('div');
    el.className = `toast${isError ? ' toast-err' : ''}`;
    el.textContent = msg;
    this.toastStack.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  showOffline(rep: OfflineReport) {
    const oresList = Object.entries(rep.ores)
      .filter(([, n]) => n >= 1)
      .map(([id, n]) => `${ORE_MAP[id]?.name ?? id}: +${fmt(n)}`)
      .join(', ');
    this.showModal(`
      <h3>С возвращением!</h3>
      <p>Вас не было <b>${fmtDuration(rep.seconds)}</b>${rep.capped ? ` (учтено ${fmtDuration(rep.countedSeconds)} по лимиту)` : ''}.</p>
      <div class="card card-col">
        <div class="row-between"><span>Заработано монет</span><strong style="color:var(--gold)">+${fmt(rep.coins)}</strong></div>
        <div class="row-between"><span>Добыто руды</span><strong>+${fmt(rep.units)}</strong></div>
        ${rep.veins > 0 ? `<div class="row-between"><span>Выработано редких жил</span><strong>${rep.veins}</strong></div>` : ''}
        ${rep.minerals.length > 0 ? `<div class="row-between"><span>Найдено минералов</span><strong style="color:#7ef0b0">+${rep.minerals.length}</strong></div>` : ''}
      </div>
      ${oresList ? `<p>${oresList}</p>` : ''}
      <button class="btn btn-gold" id="modal-ok" type="button">Забрать</button>
    `);
  }

  showCompetition(comp: { day: string; rank: number; tokens: number }) {
    this.showModal(`
      <h3>Итоги соревнования (${comp.day})</h3>
      <p>Вы заняли <b>#${comp.rank} место</b> в ежедневном соревновании!</p>
      <div class="card row-between">
        <span>Награда зачислена</span>
        <strong style="color:#9fd8ff">+${comp.tokens} жетонов</strong>
      </div>
      <button class="btn btn-gold" id="modal-ok" type="button">Отлично</button>
    `);
  }

  private showModal(html: string) {
    this.modalCard.innerHTML = html;
    this.modalBackdrop.classList.remove('hidden');
    this.modalCard.querySelector('#modal-ok')?.addEventListener('click', () => this.hideModal());
  }

  private hideModal() {
    this.modalBackdrop.classList.add('hidden');
  }

  /** Fast HUD tick (called every ~250ms with locally extrapolated numbers). */
  renderHud(snap: Snapshot, now: number, displayCoins: number, displayOres: Record<string, number>) {
    this.lastSnap = snap;
    const model = snapshotToModel(snap);
    const rates = computeRates(model, now);
    const s = snap.player.state;
    const mine = MINE_MAP[s.activeMine] ?? MINES[0];

    document.getElementById('hud-coins')!.textContent = fmt(displayCoins);
    document.getElementById('hud-rate')!.textContent = `+${fmt(rates.coinsPerSec)}/с`;
    document.getElementById('hud-tokens')!.textContent = fmt(snap.player.tokens, 0);
    document.getElementById('hud-premium')!.classList.toggle('hidden', !isPremium(model, now));
    document.getElementById('hud-mine-name')!.textContent = mine.name;
    document.getElementById('hud-mine-depth')!.textContent = `Ур. ${s.mines[mine.id]?.depth ?? 1}`;

    // Status chips (boosts, event, bottleneck)
    const chips: string[] = [];
    const activeBoost = snap.player.boosts.find((b) => b.startsAt <= now && b.endsAt > now);
    if (activeBoost) {
      chips.push(`<span class="chip chip-boost">×${activeBoost.multiplier} · ${fmtDuration((activeBoost.endsAt - now) / 1000)}</span>`);
    }
    if (snap.event) {
      chips.push(`<span class="chip chip-event">${snap.event.name} +${Math.round(snap.event.bonus * 100)}%</span>`);
    }
    if (rates.mines.some((m) => m.bottleneck)) {
      chips.push(`<span class="chip chip-warn">Конвейер перегружен</span>`);
    }
    document.getElementById('hud-status-chips')!.innerHTML = chips.join('');

    // Quick sell button
    let storageVal = 0;
    for (const [id, amt] of Object.entries(displayOres)) {
      if (amt > 0 && ORE_MAP[id]) storageVal += amt * ORE_MAP[id].value * rates.coinMult;
    }
    const sellBtn = document.getElementById('btn-quick-sell')!;
    sellBtn.classList.toggle('hidden', storageVal < 1);
    document.getElementById('quick-sell-val')!.textContent = `Продать +${fmt(storageVal)}`;

    // Quick deepen button
    const depth = s.mines[mine.id]?.depth ?? 1;
    const dCost = deepenCost(mine, depth);
    const deepBtn = document.getElementById('btn-quick-deepen') as HTMLButtonElement;
    deepBtn.disabled = depth >= mine.maxDepth || displayCoins < dCost;
    document.getElementById('quick-deepen-val')!.textContent =
      depth >= mine.maxDepth ? 'Макс. глубина' : `Углубить (${fmt(dCost)})`;

    // Notification dot on Quests tab
    const dailyReady = s.daily.tasks.some((t) => {
      const tpl = DAILY_TASK_MAP[t.id];
      return tpl && !s.daily.claimed.includes(t.id) && (s.daily.counters[tpl.counter] ?? 0) >= t.target;
    }) || (!s.daily.bonusClaimed && s.daily.tasks.length > 0 && s.daily.tasks.every((t) => s.daily.claimed.includes(t.id)));
    const achReady = ACHIEVEMENTS.some((a) => !s.achievements.includes(a.id) && achievementReady(s, a));
    document.getElementById('dot-quests')!.classList.toggle('hidden', !(dailyReady || achReady));
  }

  renderSheet(snap: Snapshot | null = this.lastSnap) {
    if (!this.openTab || !snap) return;
    this.lastSnap = snap;
    const now = snap.serverTime;
    const model = snapshotToModel(snap);
    const rates = computeRates(model, now);

    if (this.openTab === 'storage') {
      this.renderStorage(snap, rates);
    } else if (this.openTab === 'equipment') {
      this.renderEquipment(snap, rates);
    } else if (this.openTab === 'mines') {
      this.renderMines(snap, rates);
    } else if (this.openTab === 'quests') {
      this.renderQuests(snap);
    } else if (this.openTab === 'ranks') {
      this.renderRanks(snap);
    } else if (this.openTab === 'shop') {
      this.renderShop(snap, now);
    }
  }

  private renderStorage(snap: Snapshot, rates: ReturnType<typeof computeRates>) {
    const s = snap.player.state;
    this.sheetTitle.textContent = 'Склад руды';
    this.sheetSub.textContent = `Множитель цены: ×${rates.coinMult.toFixed(2)} · Переработка: ${Math.round(rates.refineFraction * 100)}% (×${rates.refineMult.toFixed(2)})`;

    let totalVal = 0;
    const rows: string[] = [];
    for (const ore of ORES) {
      const amt = s.ores[ore.id] ?? 0;
      const rate = rates.oreRates[ore.id] ?? 0;
      if (amt < 0.01 && rate <= 0) continue;
      const val = amt * ore.value * rates.coinMult;
      totalVal += val;
      rows.push(`
        <div class="card">
          <div class="card-icon">${oreSvg(ore.id)}</div>
          <div class="card-main">
            <div class="card-title">${ore.name} <span class="tag">${fmt(ore.value * rates.coinMult)} монет/шт</span></div>
            <div class="card-stat">На складе: ${fmt(amt)}${rate > 0 ? ` · +${fmt(rate)}/с` : ''}</div>
          </div>
          <button class="btn btn-green" data-sell="${ore.id}" ${amt < 0.01 ? 'disabled' : ''}>+${fmt(val)}</button>
        </div>
      `);
    }

    this.sheetBody.innerHTML = `
      <div class="card row-between">
        <div>
          <div class="card-title">Общая стоимость склада</div>
          <div class="card-desc">Добыча всего: ${fmt(rates.totalUnits)} руды/с · Склад: +${fmt(rates.storagePerSec)}/с</div>
        </div>
        <button class="btn btn-green" id="btn-sell-all" ${totalVal < 0.01 ? 'disabled' : ''}>Продать всё (+${fmt(totalVal)})</button>
      </div>
      ${rows.length ? rows.join('') : '<div class="card"><div class="card-desc">Склад пока пуст. Тапайте по залежи в шахте или наймите шахтёров!</div></div>'}
    `;
    this.sheetBody.querySelector('#btn-sell-all')?.addEventListener('click', () => this.h.onSell());
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => {
      b.addEventListener('click', () => this.h.onSell(b.dataset.sell));
    });
  }

  private renderEquipment(snap: Snapshot, rates: ReturnType<typeof computeRates>) {
    const s = snap.player.state;
    this.sheetTitle.textContent = 'Оборудование';
    this.sheetSub.textContent = `Монет: ${fmt(snap.player.coins)} · Доход: +${fmt(rates.coinsPerSec)}/с`;

    const segHtml = `
      <div class="seg">
        <button data-cnt="1" class="${this.buyCount === 1 ? 'active' : ''}">×1</button>
        <button data-cnt="10" class="${this.buyCount === 10 ? 'active' : ''}">×10</button>
        <button data-cnt="max" class="${this.buyCount === 'max' ? 'active' : ''}">MAX</button>
      </div>
    `;

    const cards = EQUIPMENT.map((eq) => {
      const lvl = s.equipment[eq.id];
      const maxed = lvl >= eq.maxLevel;
      const tier = equipmentTier(eq.id, lvl);
      const stat = equipmentStat(eq.id, lvl);
      const nextStat = maxed ? stat : equipmentStat(eq.id, lvl + 1);
      const want = this.buyCount === 'max' ? Math.max(1, this.maxAffordable(eq.id, lvl, eq.maxLevel, snap.player.coins)) : Math.min(this.buyCount, eq.maxLevel - lvl);
      const cost = maxed ? 0 : equipmentCostBulk(eq.id, lvl, Math.max(1, want));
      const canBuy = !maxed && snap.player.coins >= cost;
      const statText = eq.id === 'drill'
        ? `×${stat.toFixed(2)} → ×${nextStat.toFixed(2)} ${eq.statLabel}`
        : eq.id === 'refinery'
          ? `${fmt(stat)} → ${fmt(nextStat)} ${eq.statLabel} (цена ×${refineryMult(lvl).toFixed(2)})`
          : `${fmt(stat)} → ${fmt(nextStat)} ${eq.statLabel}`;

      return `
        <div class="card">
          <div class="card-icon">${ICONS[eq.id] ?? ICONS.pickaxe}</div>
          <div class="card-main">
            <div class="card-title">${eq.name} <span class="tag tag-gold">Ур. ${lvl}</span> <span class="tag">${tier}</span></div>
            <div class="card-desc">${eq.description}</div>
            <div class="card-stat">${statText}</div>
          </div>
          <button class="btn btn-gold" data-upg="${eq.id}" ${!canBuy ? 'disabled' : ''}>
            ${maxed ? 'МАКС' : `+${want}<br>${fmt(cost)}`}
          </button>
        </div>
      `;
    }).join('');

    this.sheetBody.innerHTML = segHtml + cards;
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-cnt]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset.cnt!;
        this.buyCount = v === 'max' ? 'max' : (Number(v) as 1 | 10);
        this.renderSheet();
      });
    });
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach((b) => {
      b.addEventListener('click', () => this.h.onUpgrade(b.dataset.upg as EquipmentId, this.buyCount));
    });
  }

  private maxAffordable(id: EquipmentId, lvl: number, maxLvl: number, coins: number): number {
    let n = 0;
    let spent = 0;
    while (lvl + n < maxLvl && n < 100) {
      const c = equipmentCostBulk(id, lvl + n, 1);
      if (spent + c > coins) break;
      spent += c;
      n++;
    }
    return n;
  }

  private renderMines(snap: Snapshot, rates: ReturnType<typeof computeRates>) {
    const s = snap.player.state;
    this.sheetTitle.textContent = 'Шахты';
    this.sheetSub.textContent = `Открыто ${Object.keys(s.mines).length} из ${MINES.length}`;

    const html = MINES.map((m) => {
      const owned = s.mines[m.id];
      const active = s.activeMine === m.id;
      const rate = rates.mines.find((r) => r.mineId === m.id);
      const oresStr = m.ores.map((o) => ORE_MAP[o.ore]?.name ?? o.ore).join(', ');
      if (owned) {
        const cost = deepenCost(m, owned.depth);
        const maxed = owned.depth >= m.maxDepth;
        return `
          <div class="card card-col ${active ? 'card-active' : ''}">
            <div class="row-between">
              <div class="card-title">
                <span class="swatch" style="background:#${m.palette.accent.toString(16).padStart(6, '0')}"></span>
                ${m.name}
                <span class="tag tag-gold">Глубина ${owned.depth}</span>
                ${active ? '<span class="tag tag-green">Активна</span>' : ''}
              </div>
              <span class="tag">×${mineMult(owned.depth).toFixed(1)}</span>
            </div>
            <div class="card-desc">${m.description}</div>
            <div class="card-stat">Руды: ${oresStr}${rate ? ` · ${fmt(rate.effective)}/с` : ''}${rate?.bottleneck ? ' (узкий конвейер!)' : ''}</div>
            <div class="row-between" style="margin-top:6px">
              <button class="btn btn-ghost" data-sel="${m.id}" ${active ? 'disabled' : ''}>${active ? 'Вы здесь' : 'Перейти'}</button>
              <button class="btn btn-gold" data-deep="${m.id}" ${maxed || snap.player.coins < cost ? 'disabled' : ''}>
                ${maxed ? 'Макс. глубина' : `Углубить (${fmt(cost)})`}
              </button>
            </div>
          </div>
        `;
      }
      const st = mineUnlockStatus(s, m);
      const cost = m.unlock?.cost ?? 0;
      return `
        <div class="card card-col card-locked">
          <div class="row-between">
            <div class="card-title">
              <span class="swatch" style="background:#${m.palette.accent.toString(16).padStart(6, '0')}"></span>
              ${m.name}
            </div>
            <span class="tag">Закрыта</span>
          </div>
          <div class="card-desc">${m.description}</div>
          <div class="card-desc">Руды: ${oresStr}</div>
          <div class="row-between" style="margin-top:6px">
            <span class="card-desc">${st.ok ? 'Условия выполнены' : st.reason}</span>
            <button class="btn btn-gold" data-unlock="${m.id}" ${!st.ok || snap.player.coins < cost ? 'disabled' : ''}>
              Открыть (${fmt(cost)})
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.sheetBody.innerHTML = html;
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-sel]').forEach((b) => b.addEventListener('click', () => this.h.onSelectMine(b.dataset.sel!)));
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-deep]').forEach((b) => b.addEventListener('click', () => this.h.onDeepen(b.dataset.deep!, 1)));
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-unlock]').forEach((b) => b.addEventListener('click', () => this.h.onUnlockMine(b.dataset.unlock!)));
  }

  private renderQuests(snap: Snapshot) {
    const s = snap.player.state;
    this.sheetTitle.textContent = 'Задания и коллекция';
    this.sheetSub.textContent = `Бонус коллекции: +${Math.round(collectionBonus(s.minerals) * 100)}% к доходу`;

    const seg = `
      <div class="seg">
        <button data-qsub="daily" class="${this.questSub === 'daily' ? 'active' : ''}">Задания дня</button>
        <button data-qsub="collection" class="${this.questSub === 'collection' ? 'active' : ''}">Минералы</button>
        <button data-qsub="achievements" class="${this.questSub === 'achievements' ? 'active' : ''}">Достижения</button>
      </div>
    `;

    let body = '';
    if (this.questSub === 'daily') {
      const d = s.daily;
      const allClaimed = d.tasks.length > 0 && d.tasks.every((t) => d.claimed.includes(t.id));
      body = `
        <div class="card row-between">
          <div>
            <div class="card-title">Бонус за все задания дня</div>
            <div class="card-desc">+${DAILY_BONUS.tokens} жетонов и ускоритель ×${DAILY_BONUS.boostMultiplier} на ${DAILY_BONUS.boostMinutes} мин</div>
          </div>
          <button class="btn btn-gold" id="btn-daily-bonus" ${d.bonusClaimed || !allClaimed ? 'disabled' : ''}>
            ${d.bonusClaimed ? 'Получено' : 'Забрать'}
          </button>
        </div>
      ` + d.tasks.map((t) => {
        const tpl = DAILY_TASK_MAP[t.id];
        if (!tpl) return '';
        const cur = Math.min(t.target, Math.floor(d.counters[tpl.counter] ?? 0));
        const pct = Math.min(100, (cur / t.target) * 100);
        const claimed = d.claimed.includes(t.id);
        const ready = !claimed && cur >= t.target;
        return `
          <div class="card">
            <div class="card-main">
              <div class="card-title">${tpl.title.replace('{n}', fmt(t.target, 0))}</div>
              <div class="card-desc">${cur} / ${t.target} · Награда: +${tpl.rewardTokens} жетонов + монеты</div>
              <div class="progress"><i style="width:${pct}%"></i></div>
            </div>
            <button class="btn ${ready ? 'btn-green' : 'btn-ghost'}" data-dclaim="${t.id}" ${!ready ? 'disabled' : ''}>
              ${claimed ? 'Готово' : 'Забрать'}
            </button>
          </div>
        `;
      }).join('');
    } else if (this.questSub === 'collection') {
      body = `<div class="grid-2">` + MINERALS.map((m) => {
        const count = s.minerals[m.id] ?? 0;
        const rar = RARITY_INFO[m.rarity];
        return `
          <div class="card card-col ${count === 0 ? 'card-locked' : ''}">
            <div class="row-between">
              <div class="card-icon">${mineralSvg(m.color, m.light)}</div>
              <span class="tag" style="color:#${rar.color.toString(16).padStart(6, '0')}">${rar.name}</span>
            </div>
            <div class="card-title">${count > 0 ? m.name : '???'}</div>
            <div class="card-desc">${count > 0 ? `${m.lore} (×${count})` : `Добывается в: ${MINE_MAP[m.mineId]?.name ?? 'Событие'}`}</div>
          </div>
        `;
      }).join('') + `</div>`;
    } else {
      body = ACHIEVEMENTS.map((a) => {
        const cur = statValue(s, a.stat);
        const pct = Math.min(100, (cur / a.threshold) * 100);
        const claimed = s.achievements.includes(a.id);
        const ready = !claimed && achievementReady(s, a);
        return `
          <div class="card">
            <div class="card-main">
              <div class="card-title">${a.name} <span class="tag tag-sky">+${a.rewardTokens} ж.</span></div>
              <div class="card-desc">${a.description} (${fmt(Math.min(cur, a.threshold))} / ${fmt(a.threshold)})</div>
              <div class="progress"><i style="width:${pct}%"></i></div>
            </div>
            <button class="btn ${ready ? 'btn-green' : 'btn-ghost'}" data-aclaim="${a.id}" ${!ready ? 'disabled' : ''}>
              ${claimed ? 'Получено' : 'Забрать'}
            </button>
          </div>
        `;
      }).join('');
    }

    this.sheetBody.innerHTML = seg + body;
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-qsub]').forEach((b) => {
      b.addEventListener('click', () => {
        this.questSub = b.dataset.qsub as any;
        this.renderSheet();
      });
    });
    this.sheetBody.querySelector('#btn-daily-bonus')?.addEventListener('click', () => this.h.onClaimDailyBonus());
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-dclaim]').forEach((b) => b.addEventListener('click', () => this.h.onClaimDaily(b.dataset.dclaim!)));
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-aclaim]').forEach((b) => b.addEventListener('click', () => this.h.onClaimAchievement(b.dataset.aclaim!)));
  }

  private renderRanks(snap: Snapshot) {
    this.sheetTitle.textContent = 'Рейтинги';
    const resets = this.board?.resetsAt ? ` · Сброс через ${fmtDuration((this.board.resetsAt - snap.serverTime) / 1000)}` : '';
    this.sheetSub.textContent = this.rankSub === 'daily'
      ? `Ежедневное соревнование (приз до 150 жетонов)${resets}`
      : 'Глобальная таблица лидеров';

    const seg = `
      <div class="seg">
        <button data-rsub="mined" class="${this.rankSub === 'mined' ? 'active' : ''}">Добыча</button>
        <button data-rsub="wealth" class="${this.rankSub === 'wealth' ? 'active' : ''}">Богатство</button>
        <button data-rsub="daily" class="${this.rankSub === 'daily' ? 'active' : ''}">Турнир дня</button>
      </div>
    `;

    const rows = this.board && this.board.type === this.rankSub
      ? this.board.entries.map((e) => `
          <div class="card row-between ${e.id === snap.player.id ? 'card-active' : ''}">
            <div class="card-title"><span class="tag tag-gold">#${e.rank}</span> ${escapeHtml(e.name)} ${e.premium ? '<span class="tag tag-gold">PRO</span>' : ''}</div>
            <strong>${fmt(e.value)}</strong>
          </div>
        `).join('') || '<div class="card"><div class="card-desc">Пока нет участников. Станьте первым!</div></div>'
      : '<div class="card"><div class="card-desc">Загрузка рейтинга…</div></div>';

    const me = this.board?.me && this.board.type === this.rankSub
      ? `<div class="section-h">Ваша позиция</div>
         <div class="card card-active row-between">
           <div class="card-title"><span class="tag tag-gold">#${this.board.me.rank}</span> ${escapeHtml(this.board.me.name)}</div>
           <strong>${fmt(this.board.me.value)}</strong>
         </div>`
      : '';

    this.sheetBody.innerHTML = seg + me + '<div class="section-h">Лидеры</div>' + rows;
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-rsub]').forEach((b) => {
      b.addEventListener('click', () => {
        this.rankSub = b.dataset.rsub as any;
        this.h.onLoadLeaderboard(this.rankSub);
        this.renderSheet();
      });
    });
  }

  private renderShop(snap: Snapshot, now: number) {
    this.sheetTitle.textContent = 'Магазин и гардероб';
    this.sheetSub.textContent = `Жетоны: ${fmt(snap.player.tokens, 0)} · Все шахты и руды доступны бесплатно`;
    const owned = new Set(snap.player.items);
    const s = snap.player.state;

    const seg = `
      <div class="seg">
        <button data-ssub="stars" class="${this.shopSub === 'stars' ? 'active' : ''}">Telegram Stars</button>
        <button data-ssub="tokens" class="${this.shopSub === 'tokens' ? 'active' : ''}">За жетоны</button>
        <button data-ssub="wardrobe" class="${this.shopSub === 'wardrobe' ? 'active' : ''}">Скины</button>
      </div>
    `;

    let body = '';
    if (this.shopSub === 'stars') {
      body = PRODUCTS.map((p) => {
        const isOwned = (p.kind === 'item' && owned.has(p.itemId!)) || (p.kind === 'automation' && owned.has(AUTOMATION_ITEM(p.automation!)));
        const premActive = p.kind === 'premium' && snap.player.premiumUntil > now;
        return `
          <div class="card">
            <div class="card-icon">${ICONS.star}</div>
            <div class="card-main">
              <div class="card-title">${p.title}${premActive ? ' <span class="tag tag-green">Активен</span>' : ''}</div>
              <div class="card-desc">${p.description}</div>
            </div>
            <button class="btn btn-gold" data-stars="${p.id}" ${isOwned ? 'disabled' : ''}>
              ${isOwned ? 'Куплено' : `${p.stars} ★`}
            </button>
          </div>
        `;
      }).join('');
    } else if (this.shopSub === 'tokens') {
      const boosts = TOKEN_BOOSTS.map((b) => `
        <div class="card">
          <div class="card-icon">${ICONS.token}</div>
          <div class="card-main">
            <div class="card-title">${b.title}</div>
            <div class="card-desc">Ускоряет добычу во всех шахтах.</div>
          </div>
          <button class="btn btn-sky" data-tbuy="boost:${b.id}" ${snap.player.tokens < b.tokens ? 'disabled' : ''}>${b.tokens} ж.</button>
        </div>
      `).join('');

      const items = ITEMS.filter((i) => i.price.tokens).map((i) => {
        const has = owned.has(i.id);
        const eventBlocked = Boolean(i.price.event && snap.event?.id !== i.price.event);
        return `
          <div class="card">
            <div class="card-icon"><span class="swatch" style="width:24px;height:24px;background:#${i.colors[0].toString(16).padStart(6, '0')}"></span></div>
            <div class="card-main">
              <div class="card-title">${i.name} ${i.price.event ? '<span class="tag tag-sky">Сезон</span>' : ''}</div>
              <div class="card-desc">${i.description}</div>
            </div>
            <button class="btn btn-sky" data-tbuy="item:${i.id}" ${has || eventBlocked || snap.player.tokens < i.price.tokens! ? 'disabled' : ''}>
              ${has ? 'Куплено' : eventBlocked ? 'Вне сезона' : `${i.price.tokens} ж.`}
            </button>
          </div>
        `;
      }).join('');

      body = '<div class="section-h">Ускорители</div>' + boosts + '<div class="section-h">Скины и украшения</div>' + items;
    } else {
      body = ITEMS.filter((i) => isDefaultItem(i.id) || owned.has(i.id)).map((i) => {
        const isDeco = i.slot === 'decoration';
        const active = i.slot === 'decoration'
          ? !s.hiddenDecorations.includes(i.id)
          : (s.equipped[i.slot] ?? DEFAULT_SKINS[i.slot]) === i.id;
        return `
          <div class="card ${active ? 'card-active' : ''}">
            <div class="card-icon"><span class="swatch" style="width:24px;height:24px;background:#${i.colors[0].toString(16).padStart(6, '0')}"></span></div>
            <div class="card-main">
              <div class="card-title">${i.name}</div>
              <div class="card-desc">${i.description}</div>
            </div>
            <button class="btn ${active ? 'btn-green' : 'btn-ghost'}" data-equip="${i.id}">
              ${isDeco ? (active ? 'Показано' : 'Скрыто') : (active ? 'Надето' : 'Надеть')}
            </button>
          </div>
        `;
      }).join('');
    }

    this.sheetBody.innerHTML = seg + body;
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-ssub]').forEach((b) => {
      b.addEventListener('click', () => {
        this.shopSub = b.dataset.ssub as any;
        this.renderSheet();
      });
    });
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-stars]').forEach((b) => b.addEventListener('click', () => this.h.onBuyStars(b.dataset.stars!)));
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-tbuy]').forEach((b) => {
      b.addEventListener('click', () => {
        const [kind, id] = b.dataset.tbuy!.split(':') as ['item' | 'boost', string];
        this.h.onBuyTokens(kind, id);
      });
    });
    this.sheetBody.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach((b) => b.addEventListener('click', () => this.h.onEquip(b.dataset.equip!)));
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
