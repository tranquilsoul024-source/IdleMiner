import './styles.css';
import Phaser from 'phaser';
import { MINERALS, ORE_MAP, computeRates, type ApiResponse, type Snapshot } from '@idle-miner/shared';
import { api, haptic, isTelegramEnv, tg } from './api.js';
import { hydrateStaticIcons } from './icons.js';
import { MineScene } from './MineScene.js';
import { GameUI, snapshotToModel } from './ui.js';

hydrateStaticIcons();

const webApp = tg();
webApp?.ready();
webApp?.expand();
webApp?.setHeaderColor?.('#171412');
webApp?.setBackgroundColor?.('#171412');

let snap: Snapshot | null = null;
let syncedAtLocal = Date.now();
let pendingTaps = 0;
let pendingVeinTaps = 0;
let tapTimer: number | null = null;
let flushing = false;
let batchSeq = 0;

const scene = new MineScene();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-canvas',
  backgroundColor: '#171412',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [scene],
});
void game;

const ui = new GameUI({
  onSell: async (oreId) => runAction(() => api.sell(oreId), () => haptic('medium')),
  onUpgrade: async (id, count) => runAction(() => api.upgrade(id, count), () => haptic('light')),
  onDeepen: async (mineId, count) => runAction(() => api.deepen(mineId, count), () => haptic('medium')),
  onUnlockMine: async (mineId) => runAction(() => api.unlockMine(mineId), () => {
    haptic('success');
    ui.toast('Новая шахта открыта!');
  }),
  onSelectMine: async (mineId) => runAction(() => api.selectMine(mineId)),
  onClaimDaily: async (taskId) => runAction(() => api.claimDaily(taskId), () => {
    haptic('success');
    ui.toast('Награда за задание получена!');
  }),
  onClaimDailyBonus: async () => runAction(() => api.claimDailyBonus(), () => {
    haptic('success');
    ui.toast('Бонус дня активирован!');
  }),
  onClaimAchievement: async (id) => runAction(() => api.claimAchievement(id), () => {
    haptic('success');
    ui.toast('Достижение засчитано!');
  }),
  onBuyTokens: async (kind, id) => runAction(() => api.buyWithTokens(kind, id), () => {
    haptic('success');
    ui.toast('Покупка выполнена!');
  }),
  onEquip: async (itemId) => runAction(() => api.equip(itemId), () => haptic('light')),
  onLoadLeaderboard: async (type) => {
    try {
      const res = await api.leaderboard(type);
      ui.setLeaderboard(res);
    } catch (e) {
      ui.toast((e as Error).message, true);
    }
  },
  onBuyStars: async (productId) => {
    try {
      const inv = await api.createInvoice(productId);
      if (isTelegramEnv() && webApp?.openInvoice) {
        webApp.openInvoice(inv.link, async (status) => {
          if (status === 'paid') {
            haptic('success');
            ui.toast('Оплата прошла! Обновляем данные…');
            await refreshState();
          }
        });
      } else {
        // Local dev mode: complete order immediately via dev-pay
        const res = await api.devPay(inv.orderId);
        applyResponse(res);
        ui.toast('Тестовая покупка Stars выполнена!');
      }
    } catch (e) {
      ui.toast((e as Error).message, true);
    }
  },
});

scene.setTapHandler((isVein) => {
  if (!snap) return;
  haptic(isVein ? 'medium' : 'light');
  if (isVein) pendingVeinTaps++;
  else pendingTaps++;
  if (tapTimer === null) {
    tapTimer = window.setTimeout(flushTaps, 260);
  }
});

async function flushTaps() {
  tapTimer = null;
  if (!snap || flushing || (pendingTaps === 0 && pendingVeinTaps === 0)) return;
  flushing = true;
  const taps = pendingTaps;
  const veinTaps = pendingVeinTaps;
  const mineId = snap.player.state.activeMine;
  pendingTaps = 0;
  pendingVeinTaps = 0;
  const batchId = `${Date.now().toString(36)}-${++batchSeq}`;
  try {
    const res = await api.tap({ batchId, mineId, taps, veinTaps });
    applyResponse(res);
    if (res.result?.minerals?.length) {
      for (const mId of res.result.minerals) {
        const m = MINERALS.find((x) => x.id === mId);
        if (m) {
          haptic('success');
          scene.celebrateRare(`Редкий минерал: ${m.name}!`, m.color);
          ui.toast(`Найден минерал: ${m.name}!`);
        }
      }
    } else if (res.result?.rareOres?.length) {
      const ore = ORE_MAP[res.result.rareOres[0]];
      if (ore) scene.celebrateRare(`Редкая руда: ${ore.name}!`, ore.color);
    }
    if (res.result?.veinDone) {
      haptic('success');
      ui.toast('Редкая жила полностью выработана!');
    }
  } catch (e) {
    ui.toast((e as Error).message, true);
  } finally {
    flushing = false;
    if (pendingTaps > 0 || pendingVeinTaps > 0) {
      tapTimer = window.setTimeout(flushTaps, 220);
    }
  }
}

async function runAction<R>(fn: () => Promise<ApiResponse<R>>, onOk?: (r: ApiResponse<R>) => void) {
  try {
    if (pendingTaps > 0 || pendingVeinTaps > 0) await flushTaps();
    const res = await fn();
    applyResponse(res);
    onOk?.(res);
  } catch (e) {
    haptic('error');
    ui.toast((e as Error).message, true);
  }
}

function applyResponse(res: ApiResponse<any>) {
  snap = res.snapshot;
  syncedAtLocal = Date.now();
  scene.sync(snap);
  renderTick();
  ui.renderSheet(snap);
  if (res.offline) ui.showOffline(res.offline);
  else if (res.competition) ui.showCompetition(res.competition);
}

function renderTick() {
  if (!snap) return;
  const dt = Math.max(0, (Date.now() - syncedAtLocal) / 1000);
  const nowEst = snap.serverTime + dt * 1000;
  const rates = computeRates(snapshotToModel(snap), nowEst);
  const displayCoins = snap.player.coins + rates.coinsPerSec * dt;
  const displayOres: Record<string, number> = { ...snap.player.state.ores };
  if (rates.storagePerSec > 0) {
    for (const [id, r] of Object.entries(rates.oreRates)) {
      displayOres[id] = (displayOres[id] ?? 0) + r * (1 - rates.refineFraction) * dt;
    }
  }
  ui.renderHud(snap, nowEst, displayCoins, displayOres);
}

async function refreshState() {
  const res = await api.state();
  applyResponse(res);
}

async function boot() {
  const msg = document.getElementById('boot-msg')!;
  const retry = document.getElementById('boot-retry')!;
  retry.classList.add('hidden');
  msg.textContent = 'Спускаемся в шахту…';
  try {
    await refreshState();
    document.getElementById('boot-screen')!.classList.add('hidden');
  } catch (e) {
    msg.textContent = (e as Error).message || 'Не удалось подключиться к серверу';
    retry.classList.remove('hidden');
  }
}

document.getElementById('boot-retry')!.addEventListener('click', boot);
window.setInterval(renderTick, 250);
window.setInterval(() => {
  if (snap && !document.hidden && !flushing) refreshState().catch(() => {});
}, 25_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && snap) refreshState().catch(() => {});
});

boot();
