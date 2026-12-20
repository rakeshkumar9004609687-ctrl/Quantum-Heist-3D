import { CloneGadgetId, GadgetId, HackerUpgradeId, LaserVaultDifficulty, LaserVaultVariantRecord, SaveData } from './types';
import { DEFAULT_EQUIPPED_GADGETS } from './gadgets';
import { getPlayablesCloudSlot, isInPlayablesEnv, setPlayablesCloudSlot } from './ytPlayables';

const SAVE_KEY = 'quantum_heist_save_v1';

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 1,
  currentLevel: 0,
  unlockedLevel: 0,
  bestLoops: {},
  bestTimes: {},
  muted: false,
  pulseEnabled: true,
  graphicsQuality: 'ultra',
  equippedOutfit: 'neon_agent',
  equippedTrail: 'cyan_pulse',
  equippedGadgets: [...DEFAULT_EQUIPPED_GADGETS],
  equippedCloneGadgets: [],
  equippedHackerUpgrades: [],
  bestEndlessStreak: 0,
  bestVaultDepth: 0,
  masterClears: {},
  laserVaultRecords: {},
};

const VALID_GADGETS = new Set<GadgetId>(['emp_mine', 'smoke_bomb', 'glass_cutter', 'hacker_tool']);
const VALID_CLONE_GADGETS = new Set<CloneGadgetId>(['clone_decoy', 'clone_tripwire']);
const VALID_HACKER_UPGRADES = new Set<HackerUpgradeId>(['radio_corruptor', 'patrol_reverser']);
const VALID_LV_DIFFS: LaserVaultDifficulty[] = ['standard', 'elite', 'hardcore'];

const memoryFallback = new Map<string, string>();

function readLocalFallback(): unknown | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    const mem = memoryFallback.get(SAVE_KEY);
    if (mem) {
      try {
        return JSON.parse(mem);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function writeLocalFallback(data: SaveData): void {
  const serialized = JSON.stringify(data);
  memoryFallback.set(SAVE_KEY, serialized);
  try {
    window.localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // Sandboxed iframe — in-memory fallback already updated.
  }
}

function sanitizeSave(raw: unknown, maxLevelIndex: number): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE);
  }
  const obj = raw as Record<string, unknown>;
  const currentLevel =
    typeof obj.currentLevel === 'number' && Number.isFinite(obj.currentLevel)
      ? Math.max(0, Math.min(maxLevelIndex, Math.floor(obj.currentLevel)))
      : DEFAULT_SAVE.currentLevel;
  const unlockedLevel =
    typeof obj.unlockedLevel === 'number' && Number.isFinite(obj.unlockedLevel)
      ? Math.max(currentLevel, Math.min(maxLevelIndex, Math.floor(obj.unlockedLevel)))
      : currentLevel;

  const bestLoops: Record<number, number> = {};
  if (obj.bestLoops && typeof obj.bestLoops === 'object') {
    for (const [k, v] of Object.entries(obj.bestLoops as Record<string, unknown>)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx <= maxLevelIndex && typeof v === 'number' && Number.isFinite(v) && v >= 1) {
        bestLoops[idx] = Math.floor(v);
      }
    }
  }

  const bestTimes: Record<number, number> = {};
  if (obj.bestTimes && typeof obj.bestTimes === 'object') {
    for (const [k, v] of Object.entries(obj.bestTimes as Record<string, unknown>)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx <= maxLevelIndex && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        bestTimes[idx] = Math.round(v * 10) / 10;
      }
    }
  }

  const equippedOutfit =
    typeof obj.equippedOutfit === 'string' && obj.equippedOutfit.length > 0
      ? obj.equippedOutfit
      : DEFAULT_SAVE.equippedOutfit;
  const equippedTrail =
    typeof obj.equippedTrail === 'string' && obj.equippedTrail.length > 0
      ? obj.equippedTrail
      : DEFAULT_SAVE.equippedTrail;
  const bestEndlessStreak =
    typeof obj.bestEndlessStreak === 'number' && Number.isFinite(obj.bestEndlessStreak)
      ? Math.max(0, Math.floor(obj.bestEndlessStreak))
      : 0;
  const bestVaultDepth =
    typeof obj.bestVaultDepth === 'number' && Number.isFinite(obj.bestVaultDepth)
      ? Math.max(0, Math.floor(obj.bestVaultDepth))
      : 0;

  let equippedGadgets: GadgetId[] = [...DEFAULT_EQUIPPED_GADGETS];
  if (Array.isArray(obj.equippedGadgets)) {
    const filtered = obj.equippedGadgets.filter(
      (g): g is GadgetId => typeof g === 'string' && VALID_GADGETS.has(g as GadgetId)
    );
    equippedGadgets = Array.from(new Set(filtered));
  }

  let equippedCloneGadgets: CloneGadgetId[] = [];
  if (Array.isArray(obj.equippedCloneGadgets)) {
    const filtered = obj.equippedCloneGadgets.filter(
      (g): g is CloneGadgetId => typeof g === 'string' && VALID_CLONE_GADGETS.has(g as CloneGadgetId)
    );
    equippedCloneGadgets = Array.from(new Set(filtered));
  }

  let equippedHackerUpgrades: HackerUpgradeId[] = [];
  if (Array.isArray(obj.equippedHackerUpgrades)) {
    const filtered = obj.equippedHackerUpgrades.filter(
      (u): u is HackerUpgradeId => typeof u === 'string' && VALID_HACKER_UPGRADES.has(u as HackerUpgradeId)
    );
    equippedHackerUpgrades = Array.from(new Set(filtered));
  }

  const masterClears: Record<number, number> = {};
  if (obj.masterClears && typeof obj.masterClears === 'object') {
    for (const [k, v] of Object.entries(obj.masterClears as Record<string, unknown>)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx <= maxLevelIndex && typeof v === 'number' && Number.isFinite(v) && v >= 1) {
        masterClears[idx] = Math.max(1, Math.min(3, Math.floor(v)));
      }
    }
  }

  const laserVaultRecords: Partial<Record<LaserVaultDifficulty, LaserVaultVariantRecord>> = {};
  if (obj.laserVaultRecords && typeof obj.laserVaultRecords === 'object') {
    const recObj = obj.laserVaultRecords as Record<string, unknown>;
    for (const diff of VALID_LV_DIFFS) {
      const entry = recObj[diff];
      if (entry && typeof entry === 'object') {
        const e = entry as Record<string, unknown>;
        if (
          typeof e.bestLoops === 'number' &&
          Number.isFinite(e.bestLoops) &&
          e.bestLoops >= 1 &&
          typeof e.bestTime === 'number' &&
          Number.isFinite(e.bestTime) &&
          e.bestTime > 0
        ) {
          laserVaultRecords[diff] = {
            bestLoops: Math.floor(e.bestLoops),
            bestTime: Math.round(e.bestTime * 10) / 10,
          };
        }
      }
    }
  }

  return {
    schemaVersion: 1,
    currentLevel,
    unlockedLevel,
    bestLoops,
    bestTimes,
    muted: typeof obj.muted === 'boolean' ? obj.muted : false,
    pulseEnabled: typeof obj.pulseEnabled === 'boolean' ? obj.pulseEnabled : true,
    graphicsQuality: obj.graphicsQuality === 'high' ? 'high' : 'ultra',
    equippedOutfit,
    equippedTrail,
    equippedGadgets,
    equippedCloneGadgets,
    equippedHackerUpgrades,
    bestEndlessStreak,
    bestVaultDepth,
    masterClears,
    laserVaultRecords,
  };
}

export async function loadSaveData(maxLevelIndex: number): Promise<SaveData> {
  if (isInPlayablesEnv()) {
    const cloudSave = await getPlayablesCloudSlot('save');
    if (cloudSave !== undefined && cloudSave !== null) {
      return sanitizeSave(cloudSave, maxLevelIndex);
    }
    return sanitizeSave(null, maxLevelIndex);
  }
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 600));
      const raw = await Promise.race([storage.get(SAVE_KEY, null), timeout]);
      if (raw !== null) {
        return sanitizeSave(raw, maxLevelIndex);
      }
    } catch {
      // Fall through to local fallback
    }
  }
  return sanitizeSave(readLocalFallback(), maxLevelIndex);
}

export async function persistSaveData(data: SaveData, immediate = false): Promise<void> {
  if (isInPlayablesEnv()) {
    setPlayablesCloudSlot('save', data, immediate);
    return;
  }
  writeLocalFallback(data);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(SAVE_KEY, data);
    } catch {
      // Local fallback already written
    }
  }
}

export function registerAutoSave(getData: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({ [SAVE_KEY]: getData() }),
      { intervalMs: 10000 }
    );
  }
  return () => {};
}
