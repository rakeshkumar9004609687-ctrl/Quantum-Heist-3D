import { MasterModifiers } from './types';
import { getPlayablesCloudSlot, isInPlayablesEnv, setPlayablesCloudSlot } from './ytPlayables';

const LEADERBOARD_STORAGE_KEY = 'quantum_heist_master_lb_v1';

export interface MasterLeaderboardEntry {
  id: string;
  callsign: string;
  levelIndex: number;
  levelCode: string;
  levelName: string;
  ghostsUsed: number; // loopsUsed - 1 (0 = solo phantom clear!)
  loopsUsed: number;
  clearTimeSec: number;
  modifiers: MasterModifiers;
  multiplier: number;
  score: number;
  tierLabel: string;
  timestamp: number;
  isPlayer?: boolean;
}

export interface MasterLeaderboardState {
  playerCallsign: string;
  playerRuns: MasterLeaderboardEntry[];
}

export type MasterLeaderboardSort = 'efficiency_time' | 'fastest_time' | 'top_score';

const DEFAULT_STATE: MasterLeaderboardState = {
  playerCallsign: 'PHANTOM_01',
  playerRuns: [],
};

let memoryLeaderboardJson: string | null = null;

/**
 * Curated original arcade rival entries for Master Heist Challenge runs.
 * Strictly fictional thief callsigns (no real-person names or PII).
 */
export const SEEDED_MASTER_RIVALS: MasterLeaderboardEntry[] = [
  {
    id: 'rival_f01_1',
    callsign: 'SPECTRE_09',
    levelIndex: 0,
    levelCode: 'F-01',
    levelName: 'THE FOYER VAULT',
    ghostsUsed: 0,
    loopsUsed: 1,
    clearTimeSec: 7.4,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 3.0,
    score: 6351,
    tierLabel: 'IRON MASTER',
    timestamp: Date.now() - 86400_000 * 5,
  },
  {
    id: 'rival_f01_2',
    callsign: 'NYX_ZERO',
    levelIndex: 0,
    levelCode: 'F-01',
    levelName: 'THE FOYER VAULT',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 8.2,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 3.0,
    score: 6243,
    tierLabel: 'IRON MASTER',
    timestamp: Date.now() - 86400_000 * 4,
  },
  {
    id: 'rival_f01_3',
    callsign: 'VECTOR_9',
    levelIndex: 0,
    levelCode: 'F-01',
    levelName: 'THE FOYER VAULT',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 11.6,
    modifiers: { zeroGadgets: false, tightLoop: false, doubleGuardSpeed: true },
    multiplier: 1.5,
    score: 3567,
    tierLabel: 'EXPERT',
    timestamp: Date.now() - 86400_000 * 3,
  },
  {
    id: 'rival_f02_1',
    callsign: 'CHRONO_K',
    levelIndex: 1,
    levelCode: 'F-02',
    levelName: 'DUAL PRESSURE',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 8.6,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 3.0,
    score: 6189,
    tierLabel: 'IRON MASTER',
    timestamp: Date.now() - 86400_000 * 6,
  },
  {
    id: 'rival_f02_2',
    callsign: 'KESTREL_X',
    levelIndex: 1,
    levelCode: 'F-02',
    levelName: 'DUAL PRESSURE',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 12.1,
    modifiers: { zeroGadgets: true, tightLoop: false, doubleGuardSpeed: true },
    multiplier: 1.85,
    score: 4358,
    tierLabel: 'GRANDMASTER',
    timestamp: Date.now() - 86400_000 * 4,
  },
  {
    id: 'rival_f03_1',
    callsign: 'MIRAGE_7',
    levelIndex: 2,
    levelCode: 'F-03',
    levelName: 'LASER CORRIDOR',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 9.1,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 3.0,
    score: 6122,
    tierLabel: 'IRON MASTER',
    timestamp: Date.now() - 86400_000 * 5,
  },
  {
    id: 'rival_f03_2',
    callsign: 'CIPHER_8',
    levelIndex: 2,
    levelCode: 'F-03',
    levelName: 'LASER CORRIDOR',
    ghostsUsed: 2,
    loopsUsed: 3,
    clearTimeSec: 13.4,
    modifiers: { zeroGadgets: true, tightLoop: false, doubleGuardSpeed: false },
    multiplier: 1.35,
    score: 2291,
    tierLabel: 'EXPERT',
    timestamp: Date.now() - 86400_000 * 2,
  },
  {
    id: 'rival_f04_1',
    callsign: 'VALKYRIE_3',
    levelIndex: 3,
    levelCode: 'F-04',
    levelName: 'GUARD CROSSROADS',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 9.4,
    modifiers: { zeroGadgets: false, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 2.0,
    score: 4054,
    tierLabel: 'GRANDMASTER',
    timestamp: Date.now() - 86400_000 * 3,
  },
  {
    id: 'rival_f05_1',
    callsign: 'ECHO_PRIME',
    levelIndex: 4,
    levelCode: 'F-05',
    levelName: 'TWIN LOCKDOWN',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 8.9,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 3.0,
    score: 6149,
    tierLabel: 'IRON MASTER',
    timestamp: Date.now() - 86400_000 * 7,
  },
  {
    id: 'rival_f05_2',
    callsign: 'ORION_42',
    levelIndex: 4,
    levelCode: 'F-05',
    levelName: 'TWIN LOCKDOWN',
    ghostsUsed: 2,
    loopsUsed: 3,
    clearTimeSec: 14.2,
    modifiers: { zeroGadgets: false, tightLoop: false, doubleGuardSpeed: true },
    multiplier: 1.5,
    score: 3392,
    tierLabel: 'EXPERT',
    timestamp: Date.now() - 86400_000 * 2,
  },
  {
    id: 'rival_f07_1',
    callsign: 'UMBRA_11',
    levelIndex: 6,
    levelCode: 'F-07',
    levelName: 'PRISM GALLERY',
    ghostsUsed: 1,
    loopsUsed: 2,
    clearTimeSec: 9.6,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: false },
    multiplier: 1.85,
    score: 3733,
    tierLabel: 'GRANDMASTER',
    timestamp: Date.now() - 86400_000 * 4,
  },
  {
    id: 'rival_f10_1',
    callsign: 'VORTEX_6',
    levelIndex: 9,
    levelCode: 'F-10',
    levelName: 'CROWN ROTUNDA',
    ghostsUsed: 2,
    loopsUsed: 3,
    clearTimeSec: 9.7,
    modifiers: { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true },
    multiplier: 3.0,
    score: 6041,
    tierLabel: 'IRON MASTER',
    timestamp: Date.now() - 86400_000 * 8,
  },
  {
    id: 'rival_f12_1',
    callsign: 'SILK_01',
    levelIndex: 11,
    levelCode: 'F-12',
    levelName: 'SECURITY NEXUS',
    ghostsUsed: 2,
    loopsUsed: 3,
    clearTimeSec: 15.1,
    modifiers: { zeroGadgets: true, tightLoop: false, doubleGuardSpeed: true },
    multiplier: 1.85,
    score: 4108,
    tierLabel: 'GRANDMASTER',
    timestamp: Date.now() - 86400_000 * 1,
  },
];

export function sanitizeCallsign(raw: string): string {
  const clean = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 14);
  return clean || 'PHANTOM_01';
}

function sanitizeModifiers(raw: unknown): MasterModifiers {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    zeroGadgets: Boolean(o.zeroGadgets),
    tightLoop: Boolean(o.tightLoop),
    doubleGuardSpeed: Boolean(o.doubleGuardSpeed),
  };
}

function sanitizeEntry(raw: unknown): MasterLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const levelIndex = typeof o.levelIndex === 'number' && Number.isFinite(o.levelIndex) ? Math.max(0, Math.floor(o.levelIndex)) : 0;
  const loopsUsed = typeof o.loopsUsed === 'number' && Number.isFinite(o.loopsUsed) ? Math.max(1, Math.floor(o.loopsUsed)) : 1;
  const ghostsUsed =
    typeof o.ghostsUsed === 'number' && Number.isFinite(o.ghostsUsed)
      ? Math.max(0, Math.floor(o.ghostsUsed))
      : Math.max(0, loopsUsed - 1);
  const clearTimeSec =
    typeof o.clearTimeSec === 'number' && Number.isFinite(o.clearTimeSec) && o.clearTimeSec > 0
      ? Math.round(o.clearTimeSec * 10) / 10
      : 10.0;
  const multiplier =
    typeof o.multiplier === 'number' && Number.isFinite(o.multiplier) && o.multiplier >= 1
      ? Math.round(o.multiplier * 100) / 100
      : 1.35;
  const score = typeof o.score === 'number' && Number.isFinite(o.score) ? Math.max(0, Math.round(o.score)) : 1500;

  return {
    id: typeof o.id === 'string' && o.id ? o.id : `mrun_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    callsign: sanitizeCallsign(typeof o.callsign === 'string' ? o.callsign : 'PHANTOM_01'),
    levelIndex,
    levelCode: typeof o.levelCode === 'string' && o.levelCode ? o.levelCode.slice(0, 8) : `F-${String(levelIndex + 1).padStart(2, '0')}`,
    levelName: typeof o.levelName === 'string' && o.levelName ? o.levelName.slice(0, 32) : 'MUSEUM FLOOR',
    ghostsUsed,
    loopsUsed,
    clearTimeSec,
    modifiers: sanitizeModifiers(o.modifiers),
    multiplier,
    score,
    tierLabel: typeof o.tierLabel === 'string' && o.tierLabel ? o.tierLabel.slice(0, 18) : 'EXPERT',
    timestamp: typeof o.timestamp === 'number' && Number.isFinite(o.timestamp) ? o.timestamp : Date.now(),
    isPlayer: true,
  };
}

function sanitizeState(raw: unknown): MasterLeaderboardState {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_STATE);
  const o = raw as Record<string, unknown>;
  const playerCallsign = sanitizeCallsign(typeof o.playerCallsign === 'string' ? o.playerCallsign : DEFAULT_STATE.playerCallsign);
  const playerRuns: MasterLeaderboardEntry[] = [];
  if (Array.isArray(o.playerRuns)) {
    for (const item of o.playerRuns) {
      const clean = sanitizeEntry(item);
      if (clean) playerRuns.push(clean);
    }
  }
  return {
    playerCallsign,
    playerRuns: playerRuns.slice(0, 60),
  };
}

export function loadMasterLeaderboardSync(): MasterLeaderboardState {
  try {
    const raw = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (raw) {
      memoryLeaderboardJson = raw;
      return sanitizeState(JSON.parse(raw));
    }
  } catch {
    // Sandboxed iframe fallback
  }
  if (memoryLeaderboardJson) {
    try {
      return sanitizeState(JSON.parse(memoryLeaderboardJson));
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }
  return structuredClone(DEFAULT_STATE);
}

export async function loadMasterLeaderboard(): Promise<MasterLeaderboardState> {
  if (isInPlayablesEnv()) {
    const cloud = await getPlayablesCloudSlot('masterLeaderboard');
    if (cloud && typeof cloud === 'object') {
      const sanitized = sanitizeState(cloud);
      memoryLeaderboardJson = JSON.stringify(sanitized);
      return sanitized;
    }
    return structuredClone(DEFAULT_STATE);
  }
  const local = loadMasterLeaderboardSync();
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 500));
      const remote = await Promise.race([storage.get<unknown>(LEADERBOARD_STORAGE_KEY, null), timeout]);
      if (remote && typeof remote === 'object') {
        const sanitized = sanitizeState(remote);
        const serialized = JSON.stringify(sanitized);
        memoryLeaderboardJson = serialized;
        try {
          window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, serialized);
        } catch {
          // Ignore sandbox error
        }
        return sanitized;
      }
    } catch {
      // Fallback to local
    }
  }
  return local;
}

export async function persistMasterLeaderboard(state: MasterLeaderboardState): Promise<void> {
  const clean = sanitizeState(state);
  const serialized = JSON.stringify(clean);
  memoryLeaderboardJson = serialized;
  if (isInPlayablesEnv()) {
    setPlayablesCloudSlot('masterLeaderboard', clean);
    return;
  }
  try {
    window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, serialized);
  } catch {
    // Sandboxed iframe fallback
  }
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(LEADERBOARD_STORAGE_KEY, clean);
    } catch {
      // Already stored locally
    }
  }
}

/**
 * Primary ranking:
 * - 'efficiency_time' (default): fewest ghosts/loops used -> fastest completion time -> highest multiplier -> highest score
 * - 'fastest_time': fastest completion time -> fewest ghosts used -> highest multiplier
 * - 'top_score': highest score -> fewest ghosts used -> fastest completion time
 */
export function sortMasterLeaderboard(
  entries: MasterLeaderboardEntry[],
  sortBy: MasterLeaderboardSort = 'efficiency_time'
): MasterLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (sortBy === 'fastest_time') {
      if (a.clearTimeSec !== b.clearTimeSec) return a.clearTimeSec - b.clearTimeSec;
      if (a.ghostsUsed !== b.ghostsUsed) return a.ghostsUsed - b.ghostsUsed;
      if (b.multiplier !== a.multiplier) return b.multiplier - a.multiplier;
      return b.score - a.score;
    }
    if (sortBy === 'top_score') {
      if (b.score !== a.score) return b.score - a.score;
      if (a.ghostsUsed !== b.ghostsUsed) return a.ghostsUsed - b.ghostsUsed;
      return a.clearTimeSec - b.clearTimeSec;
    }
    // Default: Ghost Efficiency (fewest ghosts/loops) then Completion Time (fastest)
    if (a.ghostsUsed !== b.ghostsUsed) return a.ghostsUsed - b.ghostsUsed;
    if (a.clearTimeSec !== b.clearTimeSec) return a.clearTimeSec - b.clearTimeSec;
    if (b.multiplier !== a.multiplier) return b.multiplier - a.multiplier;
    return b.score - a.score;
  });
}

export function getMergedMasterLeaderboard(
  state: MasterLeaderboardState,
  levelFilter: number | 'all' = 'all',
  sortBy: MasterLeaderboardSort = 'efficiency_time'
): MasterLeaderboardEntry[] {
  const playerStamped = state.playerRuns.map((r) => ({
    ...r,
    callsign: state.playerCallsign,
    isPlayer: true,
  }));
  const combined = [...SEEDED_MASTER_RIVALS, ...playerStamped];
  const filtered =
    levelFilter === 'all'
      ? combined
      : combined.filter((e) => e.levelIndex === levelFilter);
  return sortMasterLeaderboard(filtered, sortBy);
}

/**
 * Records a player's Master Heist clear. Keeps the best run per floor + modifier signature
 * (and up to 60 total runs) so the leaderboard stays clean and highlights personal bests.
 */
export function recordMasterHeistRun(
  state: MasterLeaderboardState,
  params: {
    levelIndex: number;
    levelCode: string;
    levelName: string;
    loopsUsed: number;
    clearTimeSec: number;
    modifiers: MasterModifiers;
    multiplier: number;
    score: number;
    tierLabel: string;
  }
): { entry: MasterLeaderboardEntry; isNewPersonalBest: boolean } {
  const ghostsUsed = Math.max(0, params.loopsUsed - 1);
  const roundedTime = Math.max(0.1, Math.round(params.clearTimeSec * 10) / 10);
  const entry: MasterLeaderboardEntry = {
    id: `mrun_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    callsign: sanitizeCallsign(state.playerCallsign),
    levelIndex: params.levelIndex,
    levelCode: params.levelCode,
    levelName: params.levelName,
    ghostsUsed,
    loopsUsed: params.loopsUsed,
    clearTimeSec: roundedTime,
    modifiers: { ...params.modifiers },
    multiplier: params.multiplier,
    score: params.score,
    tierLabel: params.tierLabel,
    timestamp: Date.now(),
    isPlayer: true,
  };

  // Check if this beats any existing player run on the same floor by ghost efficiency + time
  const prevOnFloor = state.playerRuns.filter((r) => r.levelIndex === params.levelIndex);
  const bestPrev = prevOnFloor.length > 0 ? sortMasterLeaderboard(prevOnFloor, 'efficiency_time')[0] : null;
  const isNewPersonalBest =
    !bestPrev ||
    entry.ghostsUsed < bestPrev.ghostsUsed ||
    (entry.ghostsUsed === bestPrev.ghostsUsed && entry.clearTimeSec < bestPrev.clearTimeSec) ||
    (entry.ghostsUsed === bestPrev.ghostsUsed &&
      entry.clearTimeSec === bestPrev.clearTimeSec &&
      entry.multiplier > bestPrev.multiplier);

  // Deduplicate identical floor+modifier signature if the new run is better, else keep up to 2 best per floor
  const modSig = (m: MasterModifiers) => `${m.zeroGadgets ? 1 : 0}${m.tightLoop ? 1 : 0}${m.doubleGuardSpeed ? 1 : 0}`;
  const sameSlotIdx = state.playerRuns.findIndex(
    (r) => r.levelIndex === entry.levelIndex && modSig(r.modifiers) === modSig(entry.modifiers)
  );
  if (sameSlotIdx >= 0) {
    const existing = state.playerRuns[sameSlotIdx];
    const better =
      entry.ghostsUsed < existing.ghostsUsed ||
      (entry.ghostsUsed === existing.ghostsUsed && entry.clearTimeSec < existing.clearTimeSec) ||
      (entry.ghostsUsed === existing.ghostsUsed && entry.clearTimeSec === existing.clearTimeSec && entry.score > existing.score);
    if (better) {
      state.playerRuns[sameSlotIdx] = entry;
    }
  } else {
    state.playerRuns.unshift(entry);
  }

  state.playerRuns = sortMasterLeaderboard(state.playerRuns, 'efficiency_time').slice(0, 60);
  return { entry, isNewPersonalBest };
}

export function formatModifierTags(mods: MasterModifiers): string[] {
  const tags: string[] = [];
  if (mods.zeroGadgets) tags.push('NO GADGETS');
  if (mods.tightLoop) tags.push('10s LOOP');
  if (mods.doubleGuardSpeed) tags.push('2× GUARDS');
  return tags;
}
