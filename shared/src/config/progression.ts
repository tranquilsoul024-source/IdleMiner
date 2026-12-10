import type { AchievementDef, DailyTaskTemplate } from '../types.js';

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'taps_100', name: 'Первые удары', description: 'Сделайте 100 ударов киркой', stat: 'taps', threshold: 100, rewardTokens: 10 },
  { id: 'taps_2k', name: 'Мозоли на ладонях', description: 'Сделайте 2 000 ударов', stat: 'taps', threshold: 2_000, rewardTokens: 25 },
  { id: 'taps_25k', name: 'Железная рука', description: 'Сделайте 25 000 ударов', stat: 'taps', threshold: 25_000, rewardTokens: 60 },
  { id: 'mined_1k', name: 'Первая тонна', description: 'Добудьте 1 000 единиц руды', stat: 'totalMined', threshold: 1_000, rewardTokens: 10 },
  { id: 'mined_100k', name: 'Промышленник', description: 'Добудьте 100 000 единиц руды', stat: 'totalMined', threshold: 100_000, rewardTokens: 30, rewardItem: 'conveyor_wood' },
  { id: 'mined_10m', name: 'Горный магнат', description: 'Добудьте 10 млн единиц руды', stat: 'totalMined', threshold: 10_000_000, rewardTokens: 80 },
  { id: 'mined_1b', name: 'Повелитель недр', description: 'Добудьте 1 млрд единиц руды', stat: 'totalMined', threshold: 1_000_000_000, rewardTokens: 200 },
  { id: 'coins_10k', name: 'Первый капитал', description: 'Заработайте 10 000 монет', stat: 'coinsEarned', threshold: 10_000, rewardTokens: 15 },
  { id: 'coins_10m', name: 'Миллионер', description: 'Заработайте 10 млн монет', stat: 'coinsEarned', threshold: 10_000_000, rewardTokens: 50 },
  { id: 'coins_10b', name: 'Миллиардер', description: 'Заработайте 10 млрд монет', stat: 'coinsEarned', threshold: 10_000_000_000, rewardTokens: 120 },
  { id: 'coins_10t', name: 'Золотой запас', description: 'Заработайте 10 трлн монет', stat: 'coinsEarned', threshold: 10_000_000_000_000, rewardTokens: 250 },
  { id: 'mines_2', name: 'Вглубь', description: 'Откройте вторую шахту', stat: 'minesUnlocked', threshold: 2, rewardTokens: 20 },
  { id: 'mines_4', name: 'Сеть шахт', description: 'Откройте четыре шахты', stat: 'minesUnlocked', threshold: 4, rewardTokens: 60, rewardItem: 'deco_flag' },
  { id: 'mines_7', name: 'До самого дна', description: 'Откройте все семь шахт', stat: 'minesUnlocked', threshold: 7, rewardTokens: 300 },
  { id: 'minerals_3', name: 'Коллекционер', description: 'Найдите 3 разных минерала', stat: 'mineralsDistinct', threshold: 3, rewardTokens: 25 },
  { id: 'minerals_8', name: 'Геолог', description: 'Найдите 8 разных минералов', stat: 'mineralsDistinct', threshold: 8, rewardTokens: 80 },
  { id: 'minerals_14', name: 'Музей минералов', description: 'Соберите все 14 минералов шахт', stat: 'mineralsDistinct', threshold: 14, rewardTokens: 300 },
  { id: 'upgrades_25', name: 'Механик', description: 'Купите 25 улучшений оборудования', stat: 'upgrades', threshold: 25, rewardTokens: 15 },
  { id: 'upgrades_250', name: 'Инженер', description: 'Купите 250 улучшений оборудования', stat: 'upgrades', threshold: 250, rewardTokens: 60 },
  { id: 'deepens_20', name: 'Проходчик', description: 'Углубите шахты 20 раз', stat: 'deepens', threshold: 20, rewardTokens: 20 },
  { id: 'veins_1', name: 'Золотая жила', description: 'Выработайте редкую жилу', stat: 'veins', threshold: 1, rewardTokens: 10 },
  { id: 'veins_30', name: 'Охотник за жилами', description: 'Выработайте 30 редких жил', stat: 'veins', threshold: 30, rewardTokens: 60 },
  { id: 'rare_50', name: 'Глаз алмаз', description: 'Найдите 50 самых редких руд шахт', stat: 'rareOres', threshold: 50, rewardTokens: 30 },
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export const DAILY_TASKS: DailyTaskTemplate[] = [
  { id: 'taps', title: 'Сделайте {n} ударов киркой', counter: 'taps', targets: [150, 300, 500], rewardTokens: 10, rewardIncomeSeconds: 300 },
  { id: 'sold', title: 'Продайте {n} единиц руды', counter: 'sold', targets: [100, 500, 2000], rewardTokens: 10, rewardIncomeSeconds: 300 },
  { id: 'upgrades', title: 'Купите {n} улучшений', counter: 'upgrades', targets: [5, 10, 15], rewardTokens: 12, rewardIncomeSeconds: 420 },
  { id: 'deepens', title: 'Углубите шахту {n} раз', counter: 'deepens', targets: [2, 3, 5], rewardTokens: 12, rewardIncomeSeconds: 420 },
  { id: 'rare', title: 'Найдите {n} редких руд', counter: 'rareOres', targets: [3, 5, 8], rewardTokens: 15, rewardIncomeSeconds: 600 },
  { id: 'veins', title: 'Ударьте по редкой жиле {n} раз', counter: 'veinTaps', targets: [20, 40], rewardTokens: 15, rewardIncomeSeconds: 600 },
];
export const DAILY_TASK_MAP: Record<string, DailyTaskTemplate> = Object.fromEntries(DAILY_TASKS.map((t) => [t.id, t]));
export const DAILY_TASKS_PER_DAY = 4;
export const DAILY_BONUS = { tokens: 25, boostMultiplier: 2, boostMinutes: 30 };

/** Daily competition rewards (tokens) by final rank of the previous day. */
export const COMPETITION_REWARDS: { maxRank: number; tokens: number }[] = [
  { maxRank: 1, tokens: 150 },
  { maxRank: 3, tokens: 100 },
  { maxRank: 10, tokens: 60 },
  { maxRank: 50, tokens: 30 },
  { maxRank: Infinity, tokens: 10 },
];
