import type { SeasonalEventDef } from '../types.js';

/** Seasonal events are calendar based (UTC) and fully server-validated. */
export const SEASONAL_EVENTS: SeasonalEventDef[] = [
  {
    id: 'winter_fest',
    name: 'Зимняя ярмарка',
    description: '+25% к добыче во всех шахтах и праздничный минерал «Снежный кварц».',
    start: { month: 12, day: 1 },
    end: { month: 1, day: 15 },
    productionBonus: 0.25,
    color: 0x9fdcff,
    mineral: {
      id: 'snow_quartz', name: 'Снежный кварц', rarity: 'epic', mineId: '*', color: 0xe6f6ff, light: 0xffffff, weight: 20,
      lore: 'Появляется в шахтах только во время Зимней ярмарки.',
    },
  },
  {
    id: 'spring_bloom',
    name: 'Весенний сплав',
    description: '+20% к добыче и минерал «Цветочный аметрин».',
    start: { month: 3, day: 20 },
    end: { month: 4, day: 10 },
    productionBonus: 0.2,
    color: 0x8fe08a,
    mineral: {
      id: 'bloom_ametrine', name: 'Цветочный аметрин', rarity: 'epic', mineId: '*', color: 0xf0c040, light: 0xfff4c0, weight: 20,
      lore: 'Весенний минерал с медовым отливом.',
    },
  },
  {
    id: 'miners_day',
    name: 'День шахтёра',
    description: '+50% к добыче в честь профессионального праздника.',
    start: { month: 8, day: 25 },
    end: { month: 9, day: 2 },
    productionBonus: 0.5,
    color: 0xffb347,
  },
];

function md(month: number, day: number) {
  return month * 100 + day;
}

export function activeEvent(nowMs: number): SeasonalEventDef | null {
  const d = new Date(nowMs);
  const cur = md(d.getUTCMonth() + 1, d.getUTCDate());
  for (const ev of SEASONAL_EVENTS) {
    const s = md(ev.start.month, ev.start.day);
    const e = md(ev.end.month, ev.end.day);
    const inRange = s <= e ? cur >= s && cur < e : cur >= s || cur < e;
    if (inRange) return ev;
  }
  return null;
}

/** Returns ms timestamp of the end of the currently active event. */
export function eventEndsAt(ev: SeasonalEventDef, nowMs: number): number {
  const d = new Date(nowMs);
  let year = d.getUTCFullYear();
  let end = Date.UTC(year, ev.end.month - 1, ev.end.day);
  if (end <= nowMs) end = Date.UTC(year + 1, ev.end.month - 1, ev.end.day);
  return end;
}
