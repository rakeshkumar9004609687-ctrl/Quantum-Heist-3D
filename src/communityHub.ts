import { LevelDef } from './types';
import { cloneLevelDef } from './customLevels';
import { getPlayablesCloudSlot, isInPlayablesEnv, setPlayablesCloudSlot } from './ytPlayables';

const COMMUNITY_STORAGE_KEY = 'quantum_heist_community_hub_v1';
const FLOOR_CODE_PREFIX = 'QHF1:';

export type CommunityTag = 'STEALTH' | 'LASER MAZE' | 'CO-OP' | 'HACKER' | 'SPEEDRUN';

export const COMMUNITY_TAGS: CommunityTag[] = [
  'STEALTH',
  'LASER MAZE',
  'CO-OP',
  'HACKER',
  'SPEEDRUN',
];

export interface CommunityFloorEntry {
  id: string;
  name: string;
  author: string;
  description: string;
  tags: CommunityTag[];
  difficulty: number;
  createdAt: number;
  plays: number;
  ratingSum: number;
  ratingCount: number;
  upvotes: number;
  isBuiltIn?: boolean;
  level: LevelDef;
}

export interface CommunityUserState {
  uploadedFloors: CommunityFloorEntry[];
  userRatings: Record<string, number>;
  userUpvotes: Record<string, boolean>;
  extraPlays: Record<string, number>;
}

const DEFAULT_USER_STATE: CommunityUserState = {
  uploadedFloors: [],
  userRatings: {},
  userUpvotes: {},
  extraPlays: {},
};

let memoryCommunityJson: string | null = null;

function createWallRun(x1: number, z1: number, x2: number, z2: number): { x: number; z: number; w: number; d: number; h: number }[] {
  const walls: { x: number; z: number; w: number; d: number; h: number }[] = [];
  const dx = Math.sign(x2 - x1);
  const dz = Math.sign(z2 - z1);
  let x = x1;
  let z = z1;
  let guard = 0;
  while (guard < 40) {
    walls.push({ x, z, w: 1, d: 1, h: 2.35 });
    if (x === x2 && z === z2) break;
    if (x !== x2) x += dx;
    if (z !== z2) z += dz;
    guard++;
  }
  return walls;
}

export const BUILTIN_COMMUNITY_FLOORS: CommunityFloorEntry[] = [
  {
    id: 'comm_prism_crossfire',
    name: 'PRISM CROSSFIRE',
    author: 'VECTOR_9',
    description: 'Twin oscillating laser curtains guard the central vault. Hack the west terminal or slice through with the Glass-Cutter.',
    tags: ['LASER MAZE', 'HACKER'],
    difficulty: 3,
    createdAt: Date.now() - 86400_000 * 6,
    plays: 142,
    ratingSum: 138,
    ratingCount: 29,
    upvotes: 64,
    isBuiltIn: true,
    level: {
      index: -1,
      code: 'COMM',
      name: 'PRISM CROSSFIRE',
      subtitle: 'Community Floor by VECTOR_9',
      sector: 1,
      difficulty: 3,
      parLoops: 2,
      maxGhosts: 4,
      width: 24,
      depth: 18,
      spawn: { x: -8, z: 6 },
      diamond: { x: 8, z: -5 },
      exit: { x: 8, z: 6 },
      exitRadius: 2.3,
      walls: [
        ...createWallRun(-3, -6, -3, -2),
        ...createWallRun(3, 1, 3, 5),
      ],
      pillars: [{ x: -6, z: -2 }, { x: 0, z: 0 }, { x: 6, z: 1 }],
      plates: [],
      lasers: [
        {
          id: 'cm_l1',
          x1: -2,
          z1: -4,
          x2: 4,
          z2: -4,
          controlledByGroup: '',
          moveOffset: { x: 0, z: 2.4 },
          moveSpeed: 1.35,
          movePhase: 0,
        },
        {
          id: 'cm_l2',
          x1: 2,
          z1: -7,
          x2: 2,
          z2: -1,
          controlledByGroup: '',
          moveOffset: { x: 2.2, z: 0 },
          moveSpeed: 1.2,
          movePhase: 1.4,
        },
      ],
      doors: [],
      guards: [
        {
          id: 'cm_g1',
          waypoints: [{ x: -5, z: 2 }, { x: 1, z: 2 }],
          speed: 2.5,
          visionRange: 5.8,
          visionHalfAngle: 0.42,
          pauseAtWaypoint: 0.7,
        },
      ],
      cameras: [
        {
          id: 'cm_c1',
          x: 9,
          z: -1,
          baseAngle: -Math.PI / 2,
          sweepArc: 0.55,
          sweepSpeed: 1.0,
          phase: 0.3,
          range: 6.4,
          fovHalfAngle: 0.25,
        },
      ],
      terminals: [
        {
          id: 'cm_t1',
          x: -7,
          z: -5,
          radius: 1.65,
          hackDuration: 1.1,
          disableDuration: 9.0,
          targetLaserIds: ['cm_l1', 'cm_l2'],
          targetCameraIds: ['cm_c1'],
          label: 'GRID OVERRIDE',
        },
      ],
    },
  },
  {
    id: 'comm_twin_vault',
    name: 'TWIN VAULT PROTOCOL',
    author: 'NYX_ZERO',
    description: 'Built for synchronized Co-Op Ghosts: hold Lock A in the west wing to drop the vault laser and slide open the inner gate.',
    tags: ['CO-OP', 'STEALTH'],
    difficulty: 2,
    createdAt: Date.now() - 86400_000 * 4,
    plays: 198,
    ratingSum: 206,
    ratingCount: 42,
    upvotes: 89,
    isBuiltIn: true,
    level: {
      index: -1,
      code: 'COMM',
      name: 'TWIN VAULT PROTOCOL',
      subtitle: 'Community Floor by NYX_ZERO',
      sector: 0,
      difficulty: 2,
      parLoops: 2,
      maxGhosts: 4,
      width: 24,
      depth: 18,
      spawn: { x: -8, z: 6 },
      diamond: { x: 7, z: -5 },
      exit: { x: 8, z: 6 },
      exitRadius: 2.4,
      walls: [
        ...createWallRun(2, -7, 2, -3),
        ...createWallRun(2, 0, 2, 3),
        ...createWallRun(-4, -2, -4, 3),
      ],
      pillars: [{ x: -1, z: -4 }, { x: -1, z: 4 }],
      plates: [
        {
          id: 'cm_p1',
          x: -8,
          z: -5,
          radius: 1.3,
          color: '#22d3ee',
          groupId: 'group_a',
          label: 'LOCK A',
        },
      ],
      lasers: [
        {
          id: 'cm_l3',
          x1: 2,
          z1: -2.6,
          x2: 2,
          z2: -0.4,
          controlledByGroup: 'group_a',
        },
      ],
      doors: [
        {
          id: 'cm_d1',
          x: 5,
          z: 2,
          w: 2.6,
          d: 0.45,
          controlledByGroup: 'group_a',
          openOnDiamond: true,
        },
      ],
      guards: [
        {
          id: 'cm_g2',
          waypoints: [{ x: -1, z: -6 }, { x: -1, z: 2 }],
          speed: 2.4,
          visionRange: 5.8,
          visionHalfAngle: 0.4,
          pauseAtWaypoint: 0.8,
        },
      ],
      cameras: [],
      terminals: [],
    },
  },
  {
    id: 'comm_glass_labyrinth',
    name: 'GLASS LABYRINTH',
    author: 'CHRONO_K',
    description: 'Sleek museum partitions with tight camera sightlines. Use smoke bombs or crouch-dash through the alcoves for a sub-10s clear.',
    tags: ['STEALTH', 'SPEEDRUN'],
    difficulty: 3,
    createdAt: Date.now() - 86400_000 * 3,
    plays: 115,
    ratingSum: 109,
    ratingCount: 24,
    upvotes: 51,
    isBuiltIn: true,
    level: {
      index: -1,
      code: 'COMM',
      name: 'GLASS LABYRINTH',
      subtitle: 'Community Floor by CHRONO_K',
      sector: 2,
      difficulty: 3,
      parLoops: 2,
      maxGhosts: 4,
      width: 28,
      depth: 20,
      spawn: { x: -10, z: 7 },
      diamond: { x: 10, z: -6 },
      exit: { x: 10, z: 7 },
      exitRadius: 2.3,
      walls: [
        ...createWallRun(-5, -7, -5, 1),
        ...createWallRun(0, -1, 0, 7),
        ...createWallRun(5, -7, 5, 1),
      ],
      pillars: [{ x: -8, z: -2 }, { x: 3, z: -4 }, { x: 8, z: 1 }],
      plates: [],
      lasers: [
        {
          id: 'cm_l4',
          x1: 0.6,
          z1: -5,
          x2: 4.4,
          z2: -5,
          controlledByGroup: '',
          moveOffset: { x: 0, z: 2.0 },
          moveSpeed: 1.4,
          movePhase: 0.6,
        },
      ],
      doors: [],
      guards: [
        {
          id: 'cm_g3',
          waypoints: [{ x: -2, z: -5 }, { x: -2, z: 4 }],
          speed: 2.6,
          visionRange: 6.0,
          visionHalfAngle: 0.42,
          pauseAtWaypoint: 0.6,
        },
        {
          id: 'cm_g4',
          waypoints: [{ x: 3, z: 5 }, { x: 9, z: 5 }],
          speed: 2.5,
          visionRange: 5.8,
          visionHalfAngle: 0.4,
          pauseAtWaypoint: 0.7,
        },
      ],
      cameras: [
        {
          id: 'cm_c2',
          x: -5,
          z: 5,
          baseAngle: Math.PI / 2,
          sweepArc: 0.55,
          sweepSpeed: 1.1,
          phase: 0,
          range: 6.5,
          fovHalfAngle: 0.25,
        },
        {
          id: 'cm_c3',
          x: 5,
          z: 2,
          baseAngle: Math.PI / 2,
          sweepArc: 0.52,
          sweepSpeed: 1.05,
          phase: 1.5,
          range: 6.2,
          fovHalfAngle: 0.25,
        },
      ],
      terminals: [],
    },
  },
  {
    id: 'comm_blackout_archive',
    name: 'BLACKOUT ARCHIVE',
    author: 'CIPHER_X',
    description: 'High-security data wing protected by dual terminals and an interlocked crimson grid. Chain hacks with a ghost partner.',
    tags: ['HACKER', 'LASER MAZE'],
    difficulty: 4,
    createdAt: Date.now() - 86400_000 * 2,
    plays: 87,
    ratingSum: 92,
    ratingCount: 19,
    upvotes: 47,
    isBuiltIn: true,
    level: {
      index: -1,
      code: 'COMM',
      name: 'BLACKOUT ARCHIVE',
      subtitle: 'Community Floor by CIPHER_X',
      sector: 3,
      difficulty: 4,
      parLoops: 3,
      maxGhosts: 4,
      width: 28,
      depth: 20,
      spawn: { x: -10, z: 7 },
      diamond: { x: 0, z: -7 },
      exit: { x: 10, z: 7 },
      exitRadius: 2.3,
      walls: [
        ...createWallRun(-4, -8, -4, -3),
        ...createWallRun(4, -8, 4, -3),
        ...createWallRun(-7, 2, -2, 2),
        ...createWallRun(2, 2, 7, 2),
      ],
      pillars: [{ x: -9, z: -3 }, { x: 9, z: -3 }, { x: 0, z: 4 }],
      plates: [],
      lasers: [
        {
          id: 'cm_l5',
          x1: -3.4,
          z1: -3,
          x2: 3.4,
          z2: -3,
          controlledByGroup: '',
        },
        {
          id: 'cm_l6',
          x1: -3.4,
          z1: -5.5,
          x2: 3.4,
          z2: -5.5,
          controlledByGroup: '',
        },
      ],
      doors: [],
      guards: [
        {
          id: 'cm_g5',
          waypoints: [{ x: -7, z: -1 }, { x: 7, z: -1 }],
          speed: 2.8,
          visionRange: 6.2,
          visionHalfAngle: 0.42,
          pauseAtWaypoint: 0.6,
        },
      ],
      cameras: [
        {
          id: 'cm_c4',
          x: -9,
          z: -7,
          baseAngle: 0,
          sweepArc: 0.5,
          sweepSpeed: 1.0,
          phase: 0.4,
          range: 6.2,
          fovHalfAngle: 0.26,
        },
        {
          id: 'cm_c5',
          x: 9,
          z: -7,
          baseAngle: 0,
          sweepArc: 0.5,
          sweepSpeed: 1.0,
          phase: 2.0,
          range: 6.2,
          fovHalfAngle: 0.26,
        },
      ],
      terminals: [
        {
          id: 'cm_t2',
          x: -9,
          z: 0,
          radius: 1.65,
          hackDuration: 1.1,
          disableDuration: 9.0,
          targetLaserIds: ['cm_l5'],
          targetCameraIds: ['cm_c4'],
          label: 'WEST NODE',
        },
        {
          id: 'cm_t3',
          x: 9,
          z: 0,
          radius: 1.65,
          hackDuration: 1.1,
          disableDuration: 9.0,
          targetLaserIds: ['cm_l6'],
          targetCameraIds: ['cm_c5'],
          label: 'EAST NODE',
        },
      ],
    },
  },
  {
    id: 'comm_royal_rotunda',
    name: 'ROYAL ROTUNDA',
    author: 'AURA_7',
    description: 'Open marble exhibition ring with four pillars and synchronized patrol lanes. Pure movement & hologram bait paradise.',
    tags: ['SPEEDRUN', 'STEALTH'],
    difficulty: 2,
    createdAt: Date.now() - 86400_000 * 1.5,
    plays: 164,
    ratingSum: 151,
    ratingCount: 33,
    upvotes: 72,
    isBuiltIn: true,
    level: {
      index: -1,
      code: 'COMM',
      name: 'ROYAL ROTUNDA',
      subtitle: 'Community Floor by AURA_7',
      sector: 0,
      difficulty: 2,
      parLoops: 1,
      maxGhosts: 3,
      width: 24,
      depth: 18,
      spawn: { x: -8, z: 6 },
      diamond: { x: 0, z: 0 },
      exit: { x: 8, z: -6 },
      exitRadius: 2.4,
      walls: [],
      pillars: [
        { x: -4, z: -3 },
        { x: 4, z: -3 },
        { x: -4, z: 3 },
        { x: 4, z: 3 },
      ],
      plates: [],
      lasers: [],
      doors: [],
      guards: [
        {
          id: 'cm_g6',
          waypoints: [{ x: -6, z: -5 }, { x: 6, z: -5 }],
          speed: 2.6,
          visionRange: 5.8,
          visionHalfAngle: 0.4,
          pauseAtWaypoint: 0.5,
        },
        {
          id: 'cm_g7',
          waypoints: [{ x: 6, z: 5 }, { x: -6, z: 5 }],
          speed: 2.6,
          visionRange: 5.8,
          visionHalfAngle: 0.4,
          pauseAtWaypoint: 0.5,
        },
      ],
      cameras: [],
      terminals: [],
    },
  },
  {
    id: 'comm_omega_gauntlet',
    name: 'OMEGA GAUNTLET',
    author: 'SPECTRE',
    description: 'Master-tier 32x22 co-op fortress with dual pressure plates, sweeping lasers, cameras, and a vault security terminal.',
    tags: ['CO-OP', 'LASER MAZE', 'HACKER'],
    difficulty: 5,
    createdAt: Date.now() - 86400_000 * 0.5,
    plays: 73,
    ratingSum: 78,
    ratingCount: 16,
    upvotes: 39,
    isBuiltIn: true,
    level: {
      index: -1,
      code: 'COMM',
      name: 'OMEGA GAUNTLET',
      subtitle: 'Community Floor by SPECTRE',
      sector: 4,
      difficulty: 5,
      parLoops: 3,
      maxGhosts: 4,
      width: 32,
      depth: 22,
      spawn: { x: -12, z: 8 },
      diamond: { x: 12, z: -7 },
      exit: { x: 12, z: 8 },
      exitRadius: 2.4,
      walls: [
        ...createWallRun(-5, -9, -5, -1),
        ...createWallRun(5, -9, 5, -2),
        ...createWallRun(5, 2, 5, 9),
      ],
      pillars: [{ x: -9, z: 0 }, { x: 0, z: -4 }, { x: 0, z: 4 }, { x: 9, z: 0 }],
      plates: [
        {
          id: 'cm_p2',
          x: -11,
          z: -7,
          radius: 1.3,
          color: '#22d3ee',
          groupId: 'group_a',
          label: 'LOCK A',
        },
        {
          id: 'cm_p3',
          x: 0,
          z: 7,
          radius: 1.3,
          color: '#22d3ee',
          groupId: 'group_a',
          label: 'LOCK A',
        },
      ],
      lasers: [
        {
          id: 'cm_l7',
          x1: 5,
          z1: -1.4,
          x2: 5,
          z2: 1.4,
          controlledByGroup: 'group_a',
        },
        {
          id: 'cm_l8',
          x1: -4,
          z1: 2,
          x2: 4,
          z2: 2,
          controlledByGroup: '',
          moveOffset: { x: 0, z: 2.2 },
          moveSpeed: 1.45,
          movePhase: 0.2,
        },
      ],
      doors: [
        {
          id: 'cm_d2',
          x: 10,
          z: 2,
          w: 2.6,
          d: 0.45,
          controlledByGroup: 'group_a',
          openOnDiamond: true,
        },
      ],
      guards: [
        {
          id: 'cm_g8',
          waypoints: [{ x: -2, z: -6 }, { x: 3, z: -6 }],
          speed: 2.8,
          visionRange: 6.4,
          visionHalfAngle: 0.42,
          pauseAtWaypoint: 0.5,
        },
        {
          id: 'cm_g9',
          waypoints: [{ x: 8, z: -5 }, { x: 8, z: 5 }],
          speed: 2.7,
          visionRange: 6.0,
          visionHalfAngle: 0.42,
          pauseAtWaypoint: 0.6,
        },
      ],
      cameras: [
        {
          id: 'cm_c6',
          x: -5,
          z: 5,
          baseAngle: Math.PI / 2,
          sweepArc: 0.55,
          sweepSpeed: 1.1,
          phase: 0.5,
          range: 6.6,
          fovHalfAngle: 0.25,
        },
      ],
      terminals: [
        {
          id: 'cm_t4',
          x: 0,
          z: -8,
          radius: 1.65,
          hackDuration: 1.2,
          disableDuration: 9.0,
          targetLaserIds: ['cm_l8'],
          targetCameraIds: ['cm_c6'],
          label: 'OMEGA NODE',
        },
      ],
    },
  },
];

function sanitizeCommunityState(raw: unknown): CommunityUserState {
  if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_USER_STATE);
  const o = raw as Record<string, unknown>;
  const uploadedFloors: CommunityFloorEntry[] = Array.isArray(o.uploadedFloors)
    ? (o.uploadedFloors.filter((e) => e && typeof e === 'object' && (e as CommunityFloorEntry).level) as CommunityFloorEntry[]).slice(0, 32)
    : [];
  const userRatings: Record<string, number> = {};
  if (o.userRatings && typeof o.userRatings === 'object') {
    for (const [k, v] of Object.entries(o.userRatings as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 5) {
        userRatings[k] = Math.round(v);
      }
    }
  }
  const userUpvotes: Record<string, boolean> = {};
  if (o.userUpvotes && typeof o.userUpvotes === 'object') {
    for (const [k, v] of Object.entries(o.userUpvotes as Record<string, unknown>)) {
      if (v === true) userUpvotes[k] = true;
    }
  }
  const extraPlays: Record<string, number> = {};
  if (o.extraPlays && typeof o.extraPlays === 'object') {
    for (const [k, v] of Object.entries(o.extraPlays as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        extraPlays[k] = Math.floor(v);
      }
    }
  }
  return { uploadedFloors, userRatings, userUpvotes, extraPlays };
}

export function loadCommunityStateSync(): CommunityUserState {
  try {
    const raw = window.localStorage.getItem(COMMUNITY_STORAGE_KEY);
    if (raw) {
      memoryCommunityJson = raw;
      return sanitizeCommunityState(JSON.parse(raw));
    }
  } catch {
    // Sandboxed iframe fallback
  }
  if (memoryCommunityJson) {
    try {
      return sanitizeCommunityState(JSON.parse(memoryCommunityJson));
    } catch {
      return structuredClone(DEFAULT_USER_STATE);
    }
  }
  return structuredClone(DEFAULT_USER_STATE);
}

export async function loadCommunityState(): Promise<CommunityUserState> {
  if (isInPlayablesEnv()) {
    const cloud = await getPlayablesCloudSlot('community');
    if (cloud && typeof cloud === 'object') {
      const sanitized = sanitizeCommunityState(cloud);
      memoryCommunityJson = JSON.stringify(sanitized);
      return sanitized;
    }
    return structuredClone(DEFAULT_USER_STATE);
  }
  const local = loadCommunityStateSync();
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 500));
      const remote = await Promise.race([storage.get<unknown>(COMMUNITY_STORAGE_KEY, null), timeout]);
      if (remote && typeof remote === 'object') {
        const sanitized = sanitizeCommunityState(remote);
        const serialized = JSON.stringify(sanitized);
        memoryCommunityJson = serialized;
        try {
          window.localStorage.setItem(COMMUNITY_STORAGE_KEY, serialized);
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

export async function persistCommunityState(state: CommunityUserState): Promise<void> {
  const serialized = JSON.stringify(state);
  memoryCommunityJson = serialized;
  if (isInPlayablesEnv()) {
    setPlayablesCloudSlot('community', state);
    return;
  }
  try {
    window.localStorage.setItem(COMMUNITY_STORAGE_KEY, serialized);
  } catch {
    // Sandboxed iframe fallback
  }
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(COMMUNITY_STORAGE_KEY, state);
    } catch {
      // Already written locally
    }
  }
}

export function getAllCommunityFloors(state: CommunityUserState): CommunityFloorEntry[] {
  const merged: CommunityFloorEntry[] = [
    ...state.uploadedFloors.map((f) => ({ ...f, level: cloneLevelDef(f.level) })),
    ...BUILTIN_COMMUNITY_FLOORS.map((f) => ({ ...f, level: cloneLevelDef(f.level) })),
  ];

  return merged.map((entry) => {
    const userStar = state.userRatings[entry.id];
    const userUp = state.userUpvotes[entry.id] ? 1 : 0;
    const extraP = state.extraPlays[entry.id] ?? 0;
    return {
      ...entry,
      plays: entry.plays + extraP,
      upvotes: entry.upvotes + userUp,
      ratingSum: entry.ratingSum + (userStar ?? 0),
      ratingCount: entry.ratingCount + (userStar ? 1 : 0),
    };
  });
}

export function computeFloorAvgRating(entry: CommunityFloorEntry): number {
  if (entry.ratingCount <= 0) return 0;
  return Math.round((entry.ratingSum / entry.ratingCount) * 10) / 10;
}

export function estimateFloorDifficulty(level: LevelDef): number {
  const score =
    level.guards.length * 1.1 +
    level.lasers.length * 0.9 +
    level.cameras.length * 0.8 +
    level.doors.length * 0.5 +
    (level.terminals?.length ?? 0) * 0.4;
  return Math.max(1, Math.min(5, Math.round(score / 1.5)));
}

export function inferFloorTags(level: LevelDef): CommunityTag[] {
  const tags: CommunityTag[] = [];
  if (level.lasers.length >= 2) tags.push('LASER MAZE');
  if ((level.terminals?.length ?? 0) >= 1) tags.push('HACKER');
  if (level.plates.length >= 1) tags.push('CO-OP');
  if (level.guards.length >= 1 || level.cameras.length >= 1) tags.push('STEALTH');
  if (tags.length === 0) tags.push('SPEEDRUN');
  return tags.slice(0, 3);
}

function strToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToStr(b64: string): string | null {
  try {
    let norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4 !== 0) norm += '=';
    const bin = atob(norm);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeCommunityFloorCode(entry: {
  name: string;
  author: string;
  description: string;
  tags: CommunityTag[];
  level: LevelDef;
}): string {
  const payload = {
    v: 1,
    n: entry.name.slice(0, 32),
    a: entry.author.slice(0, 16),
    d: entry.description.slice(0, 120),
    t: entry.tags.slice(0, 3),
    l: cloneLevelDef(entry.level),
  };
  return FLOOR_CODE_PREFIX + strToBase64Url(JSON.stringify(payload));
}

export function decodeCommunityFloorCode(rawCode: string): CommunityFloorEntry | null {
  const trimmed = rawCode.trim().replace(/\s+/g, '');
  if (!trimmed.startsWith(FLOOR_CODE_PREFIX)) return null;
  const json = base64UrlToStr(trimmed.slice(FLOOR_CODE_PREFIX.length));
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as {
      v?: number;
      n?: string;
      a?: string;
      d?: string;
      t?: string[];
      l?: LevelDef;
    };
    if (parsed.v !== 1 || !parsed.l || typeof parsed.l !== 'object') return null;
    const lvl = cloneLevelDef(parsed.l);
    const name = (parsed.n || lvl.name || 'SHARED FLOOR').trim().slice(0, 32).toUpperCase();
    const author = (parsed.a || 'GUEST').trim().slice(0, 16).toUpperCase();
    lvl.name = name;
    lvl.code = 'COMM';
    lvl.index = -1;
    const validTags = (Array.isArray(parsed.t) ? parsed.t : []).filter((tag): tag is CommunityTag =>
      COMMUNITY_TAGS.includes(tag as CommunityTag)
    );
    return {
      id: `comm_imp_${Date.now().toString(36)}`,
      name,
      author,
      description: (parsed.d || 'Imported community museum floor.').trim().slice(0, 120),
      tags: validTags.length > 0 ? validTags : inferFloorTags(lvl),
      difficulty: estimateFloorDifficulty(lvl),
      createdAt: Date.now(),
      plays: 1,
      ratingSum: 0,
      ratingCount: 0,
      upvotes: 0,
      isBuiltIn: false,
      level: lvl,
    };
  } catch {
    return null;
  }
}

/**
 * Generates a crisp inline neon-blueprint SVG minimap preview for a LevelDef.
 */
export function buildFloorBlueprintSvg(level: LevelDef): string {
  const pad = 1.2;
  const vw = level.width + pad * 2;
  const vh = level.depth + pad * 2;
  const vx = -level.width / 2 - pad;
  const vz = -level.depth / 2 - pad;

  const parts: string[] = [];
  // Outer museum frame
  parts.push(
    `<rect x="${-level.width / 2}" y="${-level.depth / 2}" width="${level.width}" height="${level.depth}" fill="rgba(5,16,34,0.92)" stroke="rgba(56,189,248,0.48)" stroke-width="0.28"/>`
  );

  // Walls
  for (const w of level.walls) {
    parts.push(
      `<rect x="${(w.x - w.w / 2).toFixed(2)}" y="${(w.z - w.d / 2).toFixed(2)}" width="${w.w.toFixed(2)}" height="${w.d.toFixed(2)}" fill="#1e3a5f" stroke="#38bdf8" stroke-width="0.1"/>`
    );
  }
  // Pillars
  for (const p of level.pillars) {
    parts.push(`<circle cx="${p.x.toFixed(2)}" cy="${p.z.toFixed(2)}" r="0.45" fill="#334155" stroke="#67e8f9" stroke-width="0.12"/>`);
  }
  // Pressure Plates
  for (const p of level.plates) {
    parts.push(`<circle cx="${p.x.toFixed(2)}" cy="${p.z.toFixed(2)}" r="${Math.min(1.1, p.radius).toFixed(2)}" fill="rgba(34,211,238,0.22)" stroke="${p.color || '#22d3ee'}" stroke-width="0.18"/>`);
  }
  // Doors
  for (const d of level.doors) {
    parts.push(
      `<rect x="${(d.x - d.w / 2).toFixed(2)}" y="${(d.z - d.d / 2).toFixed(2)}" width="${d.w.toFixed(2)}" height="${d.d.toFixed(2)}" fill="#0ea5e9"/>`
    );
  }
  // Lasers
  for (const l of level.lasers) {
    parts.push(
      `<line x1="${l.x1.toFixed(2)}" y1="${l.z1.toFixed(2)}" x2="${l.x2.toFixed(2)}" y2="${l.z2.toFixed(2)}" stroke="#ff2a55" stroke-width="0.34" stroke-linecap="round"/>`
    );
  }
  // Terminals
  for (const t of level.terminals ?? []) {
    parts.push(`<rect x="${(t.x - 0.45).toFixed(2)}" y="${(t.z - 0.45).toFixed(2)}" width="0.9" height="0.9" fill="#f59e0b"/>`);
  }
  // Cameras
  for (const c of level.cameras) {
    parts.push(`<circle cx="${c.x.toFixed(2)}" cy="${c.z.toFixed(2)}" r="0.48" fill="#fbbf24"/>`);
  }
  // Guards
  for (const g of level.guards) {
    const wp0 = g.waypoints[0];
    if (!wp0) continue;
    if (g.waypoints.length > 1) {
      const pts = g.waypoints.map((wp) => `${wp.x.toFixed(1)},${wp.z.toFixed(1)}`).join(' ');
      parts.push(`<polyline points="${pts}" fill="none" stroke="rgba(251,113,133,0.45)" stroke-width="0.2" stroke-dasharray="0.4,0.4"/>`);
    }
    parts.push(`<circle cx="${wp0.x.toFixed(2)}" cy="${wp0.z.toFixed(2)}" r="0.56" fill="#fb7185"/>`);
  }
  // Exit, Spawn, Diamond
  parts.push(`<circle cx="${level.exit.x.toFixed(2)}" cy="${level.exit.z.toFixed(2)}" r="1.1" fill="rgba(52,211,153,0.22)" stroke="#34d399" stroke-width="0.24"/>`);
  parts.push(`<circle cx="${level.spawn.x.toFixed(2)}" cy="${level.spawn.z.toFixed(2)}" r="0.62" fill="#22d3ee"/>`);
  parts.push(
    `<polygon points="${level.diamond.x.toFixed(2)},${(level.diamond.z - 0.85).toFixed(2)} ${(level.diamond.x + 0.72).toFixed(2)},${level.diamond.z.toFixed(2)} ${level.diamond.x.toFixed(2)},${(level.diamond.z + 0.85).toFixed(2)} ${(level.diamond.x - 0.72).toFixed(2)},${level.diamond.z.toFixed(2)}" fill="#a5f3fc" stroke="#ffffff" stroke-width="0.12"/>`
  );

  return `<svg viewBox="${vx.toFixed(2)} ${vz.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}" class="comm-minimap-svg" aria-hidden="true">${parts.join('')}</svg>`;
}
