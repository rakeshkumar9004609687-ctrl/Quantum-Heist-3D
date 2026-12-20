import { CustomLevelEntry, LevelDef } from './types';
import { getPlayablesCloudSlot, isInPlayablesEnv, setPlayablesCloudSlot } from './ytPlayables';

const CUSTOM_LEVELS_KEY = 'quantum_heist_custom_floors_v1';

let memoryStore: string | null = null;

export function createDefaultCustomLevel(width = 24, depth = 18, name = 'CUSTOM FLOOR'): LevelDef {
  const hw = width / 2;
  const hd = depth / 2;
  const spawnX = Math.round(-(hw - 4));
  const spawnZ = Math.round(hd - 3);
  const diamondX = Math.round(hw - 4);
  const diamondZ = Math.round(-(hd - 4));
  const exitX = Math.round(hw - 4);
  const exitZ = Math.round(hd - 3);

  return {
    index: -1,
    code: 'CUSTOM',
    name: name.trim().toUpperCase() || 'CUSTOM FLOOR',
    subtitle: 'Creator-designed museum floor.',
    sector: 0,
    difficulty: 2,
    parLoops: 2,
    maxGhosts: 4,
    width,
    depth,
    spawn: { x: spawnX, z: spawnZ },
    diamond: { x: diamondX, z: diamondZ },
    exit: { x: exitX, z: exitZ },
    exitRadius: 2.3,
    walls: [
      { x: 0, z: -2, w: 1, d: 1, h: 2.35 },
      { x: 0, z: -1, w: 1, d: 1, h: 2.35 },
      { x: 0, z: 0, w: 1, d: 1, h: 2.35 },
      { x: 0, z: 1, w: 1, d: 1, h: 2.35 },
    ],
    pillars: [{ x: -4, z: -3 }],
    plates: [],
    lasers: [],
    doors: [],
    guards: [
      {
        id: 'cg_1',
        waypoints: [
          { x: -3, z: 2 },
          { x: 3, z: 2 },
        ],
        speed: 2.5,
        visionRange: 6.0,
        visionHalfAngle: 0.42,
        pauseAtWaypoint: 0.7,
      },
    ],
    cameras: [],
    terminals: [],
  };
}

export function cloneLevelDef(level: LevelDef): LevelDef {
  return {
    ...level,
    spawn: { ...level.spawn },
    diamond: { ...level.diamond },
    exit: { ...level.exit },
    walls: level.walls.map((w) => ({ ...w })),
    pillars: level.pillars.map((p) => ({ ...p })),
    plates: level.plates.map((p) => ({ ...p })),
    lasers: level.lasers.map((l) => ({
      ...l,
      moveOffset: l.moveOffset ? { ...l.moveOffset } : undefined,
    })),
    doors: level.doors.map((d) => ({ ...d })),
    guards: level.guards.map((g) => ({
      ...g,
      waypoints: g.waypoints.map((wp) => ({ ...wp })),
    })),
    cameras: level.cameras.map((c) => ({ ...c })),
    terminals: (level.terminals ?? []).map((t) => ({
      ...t,
      targetLaserIds: t.targetLaserIds ? [...t.targetLaserIds] : undefined,
      targetCameraIds: t.targetCameraIds ? [...t.targetCameraIds] : undefined,
    })),
  };
}

function sanitizeLevelDef(raw: unknown): LevelDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const width = typeof o.width === 'number' && Number.isFinite(o.width) ? Math.max(16, Math.min(36, o.width)) : 24;
  const depth = typeof o.depth === 'number' && Number.isFinite(o.depth) ? Math.max(14, Math.min(26, o.depth)) : 18;
  const fallback = createDefaultCustomLevel(width, depth);

  const readVec = (v: unknown, def: { x: number; z: number }) => {
    if (!v || typeof v !== 'object') return { ...def };
    const vo = v as Record<string, unknown>;
    return {
      x: typeof vo.x === 'number' && Number.isFinite(vo.x) ? vo.x : def.x,
      z: typeof vo.z === 'number' && Number.isFinite(vo.z) ? vo.z : def.z,
    };
  };

  return {
    index: -1,
    code: 'CUSTOM',
    name: typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 32).toUpperCase() : 'CUSTOM FLOOR',
    subtitle: typeof o.subtitle === 'string' ? o.subtitle : 'Creator-designed museum floor.',
    sector: typeof o.sector === 'number' && Number.isFinite(o.sector) ? Math.max(0, Math.floor(o.sector)) : 0,
    difficulty: typeof o.difficulty === 'number' && Number.isFinite(o.difficulty) ? o.difficulty : 2,
    parLoops: typeof o.parLoops === 'number' && Number.isFinite(o.parLoops) ? Math.max(1, Math.min(6, Math.floor(o.parLoops))) : 2,
    maxGhosts: typeof o.maxGhosts === 'number' && Number.isFinite(o.maxGhosts) ? Math.max(2, Math.min(6, Math.floor(o.maxGhosts))) : 4,
    width,
    depth,
    spawn: readVec(o.spawn, fallback.spawn),
    diamond: readVec(o.diamond, fallback.diamond),
    exit: readVec(o.exit, fallback.exit),
    exitRadius: typeof o.exitRadius === 'number' && Number.isFinite(o.exitRadius) ? o.exitRadius : 2.3,
    walls: Array.isArray(o.walls) ? o.walls : [],
    pillars: Array.isArray(o.pillars) ? o.pillars : [],
    plates: Array.isArray(o.plates) ? o.plates : [],
    lasers: Array.isArray(o.lasers) ? o.lasers : [],
    doors: Array.isArray(o.doors) ? o.doors : [],
    guards: Array.isArray(o.guards)
      ? o.guards.filter((g) => g && typeof g === 'object' && Array.isArray((g as { waypoints?: unknown }).waypoints) && ((g as { waypoints: unknown[] }).waypoints.length > 0))
      : [],
    cameras: Array.isArray(o.cameras) ? o.cameras : [],
    terminals: Array.isArray(o.terminals) ? o.terminals : [],
  };
}

function sanitizeList(raw: unknown): CustomLevelEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomLevelEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const level = sanitizeLevelDef(obj.level);
    if (!level) continue;
    const id = typeof obj.id === 'string' && obj.id ? obj.id : `floor_${Date.now()}_${out.length}`;
    const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().toUpperCase() : level.name;
    level.name = name;
    out.push({
      id,
      name,
      updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
      level,
    });
  }
  return out.slice(0, 24);
}

export function loadCustomLevelsSync(): CustomLevelEntry[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_LEVELS_KEY);
    if (raw) {
      memoryStore = raw;
      return sanitizeList(JSON.parse(raw));
    }
  } catch {
    // Sandboxed iframe fallback
  }
  if (memoryStore) {
    try {
      return sanitizeList(JSON.parse(memoryStore));
    } catch {
      return [];
    }
  }
  return [];
}

export async function loadCustomLevels(): Promise<CustomLevelEntry[]> {
  if (isInPlayablesEnv()) {
    const cloudLevels = await getPlayablesCloudSlot('customLevels');
    if (Array.isArray(cloudLevels) && cloudLevels.length > 0) {
      const sanitized = sanitizeList(cloudLevels);
      memoryStore = JSON.stringify(sanitized);
      return sanitized;
    }
    return [];
  }
  const local = loadCustomLevelsSync();
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 500));
      const remote: unknown = await Promise.race([storage.get<unknown>(CUSTOM_LEVELS_KEY, null), timeout]);
      if (Array.isArray(remote) && remote.length > 0) {
        const sanitized = sanitizeList(remote);
        const serialized = JSON.stringify(sanitized);
        memoryStore = serialized;
        try {
          window.localStorage.setItem(CUSTOM_LEVELS_KEY, serialized);
        } catch {
          // Ignore localStorage error in sandbox
        }
        return sanitized;
      }
    } catch {
      // Fall back to local
    }
  }
  return local;
}

export async function persistCustomLevels(entries: CustomLevelEntry[]): Promise<void> {
  const sanitized = entries.slice(0, 24);
  const serialized = JSON.stringify(sanitized);
  memoryStore = serialized;
  if (isInPlayablesEnv()) {
    setPlayablesCloudSlot('customLevels', sanitized);
    return;
  }
  try {
    window.localStorage.setItem(CUSTOM_LEVELS_KEY, serialized);
  } catch {
    // Sandboxed iframe — in-memory + pillowfort storage handles it
  }
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(CUSTOM_LEVELS_KEY, sanitized);
    } catch {
      // Already written locally
    }
  }
}
