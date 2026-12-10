import type { Boost, GameState, OreId } from './types.js';

/** Data the client receives after any request. */
export interface Snapshot {
  serverTime: number;
  player: {
    id: string;
    name: string;
    coins: number;
    tokens: number;
    premiumUntil: number;
    items: string[];
    boosts: Boost[];
    state: GameState;
  };
  event: { id: string; name: string; description: string; endsAt: number; bonus: number } | null;
}

export interface OfflineReport {
  seconds: number;
  countedSeconds: number;
  capped: boolean;
  coins: number;
  units: number;
  ores: Record<OreId, number>;
  minerals: string[];
  veins: number;
}

export interface TapResult {
  accepted: number;
  ores: Record<OreId, number>;
  rareOres: OreId[];
  minerals: string[];
  veinTaps: number;
  veinDone: boolean;
}

export interface ApiResponse<R = unknown> {
  ok: true;
  snapshot: Snapshot;
  result?: R;
  offline?: OfflineReport;
  competition?: { day: string; rank: number; tokens: number };
}

export interface ApiError {
  ok: false;
  error: string;
  message: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  value: number;
  premium: boolean;
}

export interface LeaderboardResponse {
  ok: true;
  type: 'mined' | 'wealth' | 'daily';
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  resetsAt?: number;
}
