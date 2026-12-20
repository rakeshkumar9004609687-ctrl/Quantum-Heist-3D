import {
  DoorDef,
  GuardDef,
  LaserDef,
  LevelDef,
  PillarDef,
  PlateDef,
  SectorInfo,
  SecurityCameraDef,
  TerminalDef,
  Vec2,
  WallDef,
} from './types';

export const SECTORS: SectorInfo[] = [
  {
    id: 0,
    name: 'ATRIUM WING',
    rangeLabel: '01–10',
    startIdx: 0,
    endIdx: 9,
    accentHex: 0x22d3ee,
    accentCss: '#22d3ee',
  },
  {
    id: 1,
    name: 'OPTIC GALLERY',
    rangeLabel: '11–20',
    startIdx: 10,
    endIdx: 19,
    accentHex: 0x38bdf8,
    accentCss: '#38bdf8',
  },
  {
    id: 2,
    name: 'CHRONO NEXUS',
    rangeLabel: '21–30',
    startIdx: 20,
    endIdx: 29,
    accentHex: 0xa78bfa,
    accentCss: '#a78bfa',
  },
  {
    id: 3,
    name: 'OBSIDIAN LABYRINTH',
    rangeLabel: '31–40',
    startIdx: 30,
    endIdx: 39,
    accentHex: 0x34d399,
    accentCss: '#34d399',
  },
  {
    id: 4,
    name: 'PHANTOM CITADEL',
    rangeLabel: '41–50',
    startIdx: 40,
    endIdx: 49,
    accentHex: 0xfbbf24,
    accentCss: '#fbbf24',
  },
  {
    id: 5,
    name: 'APEX SANCTUM',
    rangeLabel: '51–56',
    startIdx: 50,
    endIdx: 55,
    accentHex: 0xf472b6,
    accentCss: '#f472b6',
  },
];

export function getSectorForLevel(levelIndex: number): SectorInfo {
  for (const s of SECTORS) {
    if (levelIndex >= s.startIdx && levelIndex <= s.endIdx) return s;
  }
  return SECTORS[0];
}

// Deterministic Mulberry32 PRNG
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADJECTIVES = [
  'PRISM', 'VECTOR', 'SPECTRAL', 'NEON', 'OBSIDIAN', 'QUANTUM', 'PHANTOM',
  'KINETIC', 'COBALT', 'ECLIPSE', 'CIPHER', 'MIRAGE', 'AETHER', 'ZENITH',
  'VORTEX', 'CRYSTAL', 'CHRONO', 'AURORA', 'NEXUS', 'APEX', 'PULSE',
  'SOLAR', 'VERTEX', 'RADIANT', 'SILENT', 'FROST', 'OMEGA', 'HYPER',
];

const NOUNS = [
  'ROTUNDA', 'GALLERY', 'VAULT', 'CORRIDOR', 'ATRIUM', 'SANCTUM', 'CHAMBER',
  'CITADEL', 'ARCHIVE', 'PAVILION', 'CONCOURSE', 'LABYRINTH', 'HALL', 'WING',
  'SPIRE', 'OBSERVATORY', 'CLOISTER', 'TREASURY', 'NEXUS', 'ROTATION',
];

const SUBTITLE_TEMPLATES = [
  'Time the sweeping security beams and coordinate ghosts across the vault locks.',
  'Use Decoy Ping [E] to lure patrolling sentinels while a past self holds the plate.',
  'Synchronize dual pressure plates and slip through the oscillating laser grid.',
  'Thread the crossfire laser sweeps and extract all timelines together.',
  'Break line-of-sight behind museum pillars while unlocking the inner sanctum.',
  'High-security wing: chain multiple timeline ghosts to breach every barrier.',
];

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pointNearWall(x: number, z: number, walls: WallDef[], margin: number): boolean {
  for (const w of walls) {
    if (
      x >= w.x - w.w / 2 - margin &&
      x <= w.x + w.w / 2 + margin &&
      z >= w.z - w.d / 2 - margin &&
      z <= w.z + w.d / 2 + margin
    ) {
      return true;
    }
  }
  return false;
}

function sanitizePillars(
  pillars: PillarDef[],
  walls: WallDef[],
  protectedPts: Vec2[],
  width: number,
  depth: number
): PillarDef[] {
  const hw = width / 2 - 1.5;
  const hd = depth / 2 - 1.5;
  const result: PillarDef[] = [];
  for (const p of pillars) {
    if (Math.abs(p.x) > hw || Math.abs(p.z) > hd) continue;
    if (pointNearWall(p.x, p.z, walls, 1.35)) continue;
    if (protectedPts.some((pt) => Math.hypot(pt.x - p.x, pt.z - p.z) < 2.2)) continue;
    if (result.some((other) => Math.hypot(other.x - p.x, other.z - p.z) < 2.6)) continue;
    result.push({ x: round1(p.x), z: round1(p.z) });
  }
  return result;
}

/**
 * Generates Floors 06 through 55 (indices 5..54) deterministically with smooth
 * level-by-level difficulty scaling and guaranteed solvable geometry.
 */
export function generateProgressiveLevels(): LevelDef[] {
  const levels: LevelDef[] = [];

  for (let idx = 5; idx < 55; idx++) {
    const floorNum = idx + 1; // 6..55
    const t = (floorNum - 6) / 49; // 0.0 -> 1.0
    const rng = createRng(floorNum * 7919 + 1337);
    const sector = getSectorForLevel(idx);
    const mirror = rng() < 0.5 ? 1 : -1;
    const archetype = (idx - 5) % 5; // 5 distinct architectural layouts cycled & evolved

    // Room dimensions grow gently to give breathing room for extra guards/lasers
    const width = floorNum <= 12 ? 26 : floorNum <= 24 ? 28 : floorNum <= 38 ? 30 : floorNum <= 49 ? 32 : 34;
    const depth = floorNum <= 14 ? 18 : floorNum <= 32 ? 20 : floorNum <= 48 ? 22 : 24;
    const hw = width / 2;
    const hd = depth / 2;

    // Difficulty parameters scaling smoothly with floor number
    const guardCount =
      floorNum <= 9 ? 1 : floorNum <= 20 ? 2 : floorNum <= 34 ? 3 : floorNum <= 47 ? 4 : 5;
    const cameraCount =
      floorNum <= 8 ? 1 : floorNum <= 18 ? 2 : floorNum <= 32 ? 3 : floorNum <= 45 ? 4 : 5;
    const movingLaserCount =
      floorNum <= 10 ? (floorNum % 2 === 0 ? 1 : 0) : floorNum <= 22 ? 1 : floorNum <= 36 ? 2 : floorNum <= 48 ? 3 : 4;

    const guardSpeed = round1(2.55 + t * 1.25);
    const guardRange = round1(5.8 + t * 1.65);
    const guardHalfAngle = Math.round((0.40 + t * 0.095) * 100) / 100;
    const guardPause = Math.round((0.84 - t * 0.38) * 100) / 100;

    const camSweepSpeed = Math.round((0.96 + t * 0.58) * 100) / 100;
    const camRange = round1(6.2 + t * 1.45);
    const camFov = Math.round((0.26 + t * 0.035) * 100) / 100;
    const laserSpeed = Math.round((1.12 + t * 0.78) * 100) / 100;

    const useThreePlates = floorNum >= 26;
    const useTwoPlates = floorNum >= 11 && !useThreePlates;

    const parLoops = floorNum <= 10 ? 2 : floorNum <= 25 ? 3 : floorNum <= 42 ? 4 : 5;
    const maxGhosts = floorNum <= 18 ? 4 : floorNum <= 40 ? 5 : 6;
    const difficulty = Math.min(5, Math.floor(idx / 10) + 1);

    const walls: WallDef[] = [];
    const candidatePillars: PillarDef[] = [];
    const plates: PlateDef[] = [];
    const lasers: LaserDef[] = [];
    const doors: DoorDef[] = [];
    const guards: GuardDef[] = [];
    const cameras: SecurityCameraDef[] = [];

    let spawn: Vec2;
    let diamond: Vec2;
    let exit: Vec2;

    const prefix = `f${floorNum}`;

    if (archetype === 0) {
      // ARCHETYPE A: CENTRAL SHRINE VAULT
      spawn = { x: round1(-mirror * (hw - 3.2)), z: round1(hd - 2.6) };
      exit = { x: round1(mirror * (hw - 3.2)), z: round1(hd - 2.6) };
      diamond = { x: 0, z: round1(-hd + 3.2) };

      const vZ = round1(-hd + 6.4);
      const vHalfW = 4.2;
      walls.push(
        { x: -vHalfW, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: vHalfW, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: -2.8, z: vZ, w: 2.8, d: 0.7 },
        { x: 2.8, z: vZ, w: 2.8, d: 0.7 },
        // Side wing baffles
        { x: round1(-hw + 4.8), z: 0.8, w: round1(Math.min(5.4, hw * 0.36)), d: 0.7 },
        { x: round1(hw - 4.8), z: 0.8, w: round1(Math.min(5.4, hw * 0.36)), d: 0.7 }
      );

      if (useThreePlates) {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'VAULT A' },
          { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'VAULT B' },
          { id: `${prefix}_p3`, x: 0, z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'outer_shield', label: 'SHIELD' }
        );
        lasers.push(
          { id: `${prefix}_l_vault`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' },
          { id: `${prefix}_l_outer`, x1: -3.2, z1: 2.2, x2: 3.2, z2: 2.2, controlledByGroup: 'outer_shield' }
        );
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'vault_dual', openOnDiamond: true });
      } else if (useTwoPlates) {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.4), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'LOCK A' },
          { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.4), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'LOCK B' }
        );
        lasers.push({ id: `${prefix}_l_vault`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' });
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'vault_dual', openOnDiamond: true });
      } else {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.2)), z: round1(-hd + 3.4), radius: 1.25, color: '#22d3ee', groupId: 'vault_lock', label: 'VAULT' }
        );
        lasers.push({ id: `${prefix}_l_vault`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_lock' });
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'vault_lock', openOnDiamond: true });
      }

      candidatePillars.push(
        { x: -3.4, z: 4.2 },
        { x: 3.4, z: 4.2 },
        { x: round1(-hw + 6.5), z: -3.2 },
        { x: round1(hw - 6.5), z: -3.2 }
      );
    } else if (archetype === 1) {
      // ARCHETYPE B: CORNER CITADEL VAULT (Mirrored Left or Right)
      spawn = { x: round1(-mirror * (hw - 3.0)), z: round1(hd - 2.6) };
      diamond = { x: round1(mirror * (hw - 3.6)), z: round1(-hd + 3.4) };
      exit = { x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.0) };

      const vWallX = round1(mirror * (hw - 7.8));
      const vWallZ = round1(-hd + 6.8);
      walls.push(
        // Vault walls with doorway gap along the vertical wall
        { x: vWallX, z: round1(-hd + 2.2), w: 0.7, d: 4.4 },
        { x: round1(mirror * (hw - 3.9)), z: vWallZ, w: 7.8, d: 0.7 },
        // Central gallery dividers
        { x: round1(-mirror * 2.4), z: -2.2, w: 0.7, d: round1(depth * 0.34) },
        { x: round1(-mirror * 2.4), z: round1(hd - 3.6), w: 0.7, d: 4.2 },
        { x: round1(mirror * 3.8), z: 2.8, w: 5.0, d: 0.7 }
      );

      const gateZ1 = round1(-hd + 4.4);
      const gateZ2 = vWallZ;

      if (useThreePlates) {
        plates.push(
          { id: `${prefix}_p1`, x: round1(mirror * (hw - 3.2)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'outer_gate', label: 'GATE A' },
          { id: `${prefix}_p2`, x: round1(-mirror * (hw - 6.6)), z: round1(-hd + 3.2), radius: 1.25, color: '#34d399', groupId: 'vault_lock', label: 'VAULT A' },
          { id: `${prefix}_p3`, x: round1(-mirror * (hw - 3.2)), z: 0.6, radius: 1.25, color: '#34d399', groupId: 'vault_lock', label: 'VAULT B' }
        );
        lasers.push(
          { id: `${prefix}_l_mid`, x1: round1(-mirror * 2.4), z1: 0.8, x2: round1(-mirror * 2.4), z2: round1(hd - 5.7), controlledByGroup: 'outer_gate' },
          { id: `${prefix}_l_vault`, x1: vWallX, z1: gateZ1, x2: vWallX, z2: gateZ2, controlledByGroup: 'vault_lock' }
        );
      } else if (useTwoPlates) {
        plates.push(
          { id: `${prefix}_p1`, x: round1(mirror * (hw - 3.2)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'outer_gate', label: 'GATE A' },
          { id: `${prefix}_p2`, x: round1(-mirror * (hw - 6.8)), z: round1(-hd + 3.2), radius: 1.25, color: '#34d399', groupId: 'vault_lock', label: 'VAULT B' }
        );
        lasers.push(
          { id: `${prefix}_l_mid`, x1: round1(-mirror * 2.4), z1: 0.8, x2: round1(-mirror * 2.4), z2: round1(hd - 5.7), controlledByGroup: 'outer_gate' },
          { id: `${prefix}_l_vault`, x1: vWallX, z1: gateZ1, x2: vWallX, z2: gateZ2, controlledByGroup: 'vault_lock' }
        );
      } else {
        plates.push(
          { id: `${prefix}_p1`, x: round1(mirror * (hw - 3.4)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'vault_lock', label: 'VAULT' }
        );
        lasers.push({ id: `${prefix}_l_vault`, x1: vWallX, z1: gateZ1, x2: vWallX, z2: gateZ2, controlledByGroup: 'vault_lock' });
      }
      doors.push({
        id: `${prefix}_d_vault`,
        x: round1(vWallX + mirror * 0.45),
        z: round1((gateZ1 + gateZ2) / 2),
        w: 0.45,
        d: round1(Math.abs(gateZ2 - gateZ1)),
        controlledByGroup: 'vault_lock',
        openOnDiamond: true,
      });

      candidatePillars.push(
        { x: round1(-mirror * (hw - 6.2)), z: 1.4 },
        { x: round1(mirror * 1.6), z: -3.6 },
        { x: round1(mirror * (hw - 4.4)), z: 3.0 }
      );
    } else if (archetype === 2) {
      // ARCHETYPE C: CROSSFIRE ATRIUM (Fortified North Vault + Wing Corridors)
      spawn = { x: round1(-mirror * (hw - 2.8)), z: round1(hd - 2.6) };
      exit = { x: round1(mirror * (hw - 2.8)), z: round1(hd - 2.6) };
      diamond = { x: 0, z: round1(-hd + 3.0) };

      const vZ = round1(-hd + 6.4);
      walls.push(
        { x: -4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: 4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: -2.8, z: vZ, w: 2.8, d: 0.7 },
        { x: 2.8, z: vZ, w: 2.8, d: 0.7 },
        // Wing corridor baffles
        { x: round1(-hw + 6.0), z: 2.4, w: 0.7, d: 6.4 },
        { x: round1(hw - 6.0), z: 2.4, w: 0.7, d: 6.4 },
        { x: round1(-hw + 3.2), z: -2.6, w: 4.8, d: 0.7 },
        { x: round1(hw - 3.2), z: -2.6, w: 4.8, d: 0.7 }
      );

      if (useThreePlates) {
        plates.push(
          { id: `${prefix}_p1`, x: 0, z: round1(hd - 2.6), radius: 1.28, color: '#34d399', groupId: 'cross_grid', label: 'GRID OFF' },
          { id: `${prefix}_p2`, x: round1(-hw + 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_alpha', label: 'LOCK A' },
          { id: `${prefix}_p3`, x: round1(hw - 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#a78bfa', groupId: 'vault_beta', label: 'LOCK B' }
        );
        lasers.push(
          { id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_alpha' },
          { id: `${prefix}_l_vb`, x1: -1.4, z1: round1(vZ - 1.0), x2: 1.4, z2: round1(vZ - 1.0), controlledByGroup: 'vault_beta' }
        );
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.5), w: 2.8, d: 0.42, controlledByGroup: 'vault_beta', openOnDiamond: true });
      } else {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-hw + 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING A' },
          { id: `${prefix}_p2`, x: round1(hw - 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING B' }
        );
        lasers.push({ id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' });
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.6), w: 2.8, d: 0.42, controlledByGroup: 'vault_dual', openOnDiamond: true });
      }

      candidatePillars.push(
        { x: -5.4, z: 4.8 },
        { x: 5.4, z: 4.8 },
        { x: -6.4, z: -1.8 },
        { x: 6.4, z: -1.8 }
      );
    } else if (archetype === 3) {
      // ARCHETYPE D: LABYRINTH GALLERY (Staggered Stealth Baffles + North-Center Sanctum)
      spawn = { x: 0, z: round1(hd - 2.5) };
      exit = { x: 0, z: round1(hd - 2.5) };
      diamond = { x: 0, z: round1(-hd + 3.0) };

      const vZ = round1(-hd + 6.2);
      walls.push(
        { x: -4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: 4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: -3.0, z: vZ, w: 2.8, d: 0.7 },
        { x: 3.0, z: vZ, w: 2.8, d: 0.7 },
        // Staggered labyrinth baffles
        { x: round1(-hw * 0.48), z: 2.6, w: round1(hw * 0.52), d: 0.7 },
        { x: round1(hw * 0.48), z: 2.6, w: round1(hw * 0.52), d: 0.7 },
        { x: 0, z: -0.6, w: round1(hw * 0.45), d: 0.7 },
        { x: round1(-hw * 0.46), z: round1(hd - 4.4), w: 0.7, d: 3.8 },
        { x: round1(hw * 0.46), z: round1(hd - 4.4), w: 0.7, d: 3.8 }
      );

      if (useThreePlates) {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL A' },
          { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL B' },
          { id: `${prefix}_p3`, x: round1(-mirror * (hw - 3.2)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'center_laser', label: 'BYPASS' }
        );
        lasers.push(
          { id: `${prefix}_l_sanc`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'sanctum_dual' },
          { id: `${prefix}_l_mid`, x1: -2.8, z1: 2.6, x2: 2.8, z2: 2.6, controlledByGroup: 'center_laser' }
        );
      } else {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-hw + 3.2), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL A' },
          { id: `${prefix}_p2`, x: round1(hw - 3.2), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL B' }
        );
        lasers.push({ id: `${prefix}_l_sanc`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'sanctum_dual' });
      }
      doors.push({ id: `${prefix}_d_sanc`, x: 0, z: round1(vZ - 0.65), w: 3.0, d: 0.45, controlledByGroup: 'sanctum_dual', openOnDiamond: true });

      candidatePillars.push(
        { x: -3.5, z: 5.2 },
        { x: 3.5, z: 5.2 },
        { x: round1(-hw + 5.2), z: -3.2 },
        { x: round1(hw - 5.2), z: -3.2 }
      );
    } else {
      // ARCHETYPE E: APEX DOUBLE-WING CITADEL
      spawn = { x: round1(-mirror * (hw - 3.2)), z: round1(hd - 2.6) };
      exit = { x: round1(mirror * (hw - 3.2)), z: round1(-hd + 3.2) };
      diamond = { x: 0, z: round1(-hd + 3.2) };

      const vZ = round1(-hd + 6.4);
      walls.push(
        { x: -4.0, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: 4.0, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
        { x: -2.7, z: vZ, w: 2.6, d: 0.7 },
        { x: 2.7, z: vZ, w: 2.6, d: 0.7 },
        // Inner gallery colonnade walls
        { x: -7.2, z: 0.2, w: 0.7, d: 6.2 },
        { x: 7.2, z: 0.2, w: 0.7, d: 6.2 }
      );

      if (useThreePlates) {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.2), radius: 1.25, color: '#22d3ee', groupId: 'apex_a', label: 'CORE A' },
          { id: `${prefix}_p2`, x: round1(mirror * (hw - 3.0)), z: round1(hd - 2.8), radius: 1.25, color: '#a78bfa', groupId: 'apex_b', label: 'CORE B' },
          { id: `${prefix}_p3`, x: 0, z: round1(hd - 2.8), radius: 1.25, color: '#34d399', groupId: 'apex_grid', label: 'SHIELD' }
        );
        lasers.push(
          { id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'apex_a' },
          { id: `${prefix}_l_vb`, x1: -1.4, z1: round1(vZ - 1.0), x2: 1.4, z2: round1(vZ - 1.0), controlledByGroup: 'apex_b' }
        );
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.5), w: 2.8, d: 0.45, controlledByGroup: 'apex_b', openOnDiamond: true });
      } else {
        plates.push(
          { id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.2), radius: 1.25, color: '#22d3ee', groupId: 'apex_dual', label: 'CORE A' },
          { id: `${prefix}_p2`, x: round1(mirror * (hw - 3.0)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'apex_dual', label: 'CORE B' }
        );
        lasers.push({ id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'apex_dual' });
        doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'apex_dual', openOnDiamond: true });
      }

      candidatePillars.push(
        { x: -3.2, z: 3.4 },
        { x: 3.2, z: 3.4 },
        { x: -3.2, z: -1.4 },
        { x: 3.2, z: -1.4 }
      );
    }

    // Add oscillating crossfire lasers in open central/corridor zones (guaranteed timed gaps)
    const crossGroup = plates.find((p) => p.groupId === 'cross_grid' || p.groupId === 'apex_grid')?.groupId ?? '';
    for (let m = 0; m < movingLaserCount; m++) {
      if (m === 0) {
        lasers.push({
          id: `${prefix}_ml_${m}`,
          x1: -4.4,
          z1: 1.4,
          x2: 4.4,
          z2: 1.4,
          controlledByGroup: crossGroup,
          moveOffset: { x: 0, z: 2.4 },
          moveSpeed: laserSpeed,
          movePhase: round1(rng() * Math.PI * 2),
        });
      } else if (m === 1) {
        lasers.push({
          id: `${prefix}_ml_${m}`,
          x1: 0,
          z1: -1.6,
          x2: 0,
          z2: 4.4,
          controlledByGroup: '',
          moveOffset: { x: 4.2, z: 0 },
          moveSpeed: round1(laserSpeed * 0.88),
          movePhase: round1(rng() * Math.PI * 2),
        });
      } else if (m === 2) {
        lasers.push({
          id: `${prefix}_ml_${m}`,
          x1: -4.4,
          z1: 1.4,
          x2: 4.4,
          z2: 1.4,
          controlledByGroup: crossGroup,
          moveOffset: { x: 0, z: -2.4 },
          moveSpeed: round1(laserSpeed * 1.06),
          movePhase: Math.PI / 2,
        });
      } else {
        // Wing corridor sweeper
        const side = m % 2 === 0 ? -1 : 1;
        lasers.push({
          id: `${prefix}_ml_${m}`,
          x1: round1(side * (hw - 5.4)),
          z1: -0.6,
          x2: round1(side * (hw - 0.8)),
          z2: -0.6,
          controlledByGroup: plates[0]?.groupId ?? '',
          moveOffset: { x: 0, z: 2.2 },
          moveSpeed: round1(laserSpeed * 0.95),
          movePhase: round1(rng() * Math.PI),
        });
      }
    }

    // Build safe guard patrol lanes tailored to room size & avoiding spawn/walls
    const patrolTemplates: Vec2[][] = [
      // Lane 0: Central east-west patrol in front of vault
      [
        { x: round1(-hw * 0.44), z: round1(-hd + 8.0) },
        { x: round1(hw * 0.44), z: round1(-hd + 8.0) },
      ],
      // Lane 1: West wing north-south patrol
      [
        { x: round1(-hw + 5.2), z: round1(-hd + 4.4) },
        { x: round1(-hw + 5.2), z: round1(hd - 5.2) },
      ],
      // Lane 2: East wing north-south patrol
      [
        { x: round1(hw - 5.2), z: round1(hd - 5.2) },
        { x: round1(hw - 5.2), z: round1(-hd + 4.4) },
      ],
      // Lane 3: Lower gallery horizontal sweep (stays north of spawn row)
      [
        { x: round1(-hw * 0.40), z: round1(hd - 5.6) },
        { x: round1(hw * 0.40), z: round1(hd - 5.6) },
      ],
      // Lane 4: Outer perimeter box patrol in upper mid-gallery
      [
        { x: round1(-hw * 0.28), z: 0.4 },
        { x: round1(hw * 0.28), z: 0.4 },
        { x: round1(hw * 0.28), z: 3.6 },
        { x: round1(-hw * 0.28), z: 3.6 },
      ],
    ];

    const usedGuardPts: Vec2[] = [];
    for (let g = 0; g < guardCount; g++) {
      const rawLane = patrolTemplates[g % patrolTemplates.length];
      // Nudge any waypoint that gets too close to a wall or spawn
      const cleanLane = rawLane.map((pt) => {
        let px = pt.x;
        let pz = pt.z;
        if (Math.hypot(px - spawn.x, pz - spawn.z) < 3.8) {
          pz -= 2.2;
        }
        if (pointNearWall(px, pz, walls, 0.85)) {
          pz += pz < 0 ? 1.5 : -1.5;
          if (pointNearWall(px, pz, walls, 0.85)) {
            px += px < 0 ? 1.5 : -1.5;
          }
        }
        px = Math.max(-hw + 1.5, Math.min(hw - 1.5, px));
        pz = Math.max(-hd + 1.5, Math.min(hd - 1.5, pz));
        return { x: round1(px), z: round1(pz) };
      });
      usedGuardPts.push(...cleanLane);

      guards.push({
        id: `${prefix}_g${g + 1}`,
        waypoints: cleanLane,
        speed: round1(guardSpeed * (0.94 + (g % 2) * 0.1)),
        visionRange: guardRange,
        visionHalfAngle: guardHalfAngle,
        pauseAtWaypoint: guardPause,
      });
    }

    // Build wall-mounted swiveling security cameras
    const cameraSlots: Omit<SecurityCameraDef, 'id'>[] = [
      // West perimeter wall facing east
      {
        x: round1(-hw + 0.35),
        z: round1(-hd * 0.32),
        baseAngle: Math.PI / 2,
        sweepArc: 0.56,
        sweepSpeed: camSweepSpeed,
        phase: round1(rng() * Math.PI),
        range: camRange,
        fovHalfAngle: camFov,
      },
      // East perimeter wall facing west
      {
        x: round1(hw - 0.35),
        z: round1(-hd * 0.32),
        baseAngle: -Math.PI / 2,
        sweepArc: 0.56,
        sweepSpeed: camSweepSpeed,
        phase: round1(Math.PI + rng() * 0.8),
        range: camRange,
        fovHalfAngle: camFov,
      },
      // Vault front wall facing south
      {
        x: 0,
        z: round1(-hd + 6.9),
        baseAngle: 0,
        sweepArc: 0.66,
        sweepSpeed: round1(camSweepSpeed * 0.92),
        phase: round1(0.5 + rng() * 1.2),
        range: round1(camRange * 0.95),
        fovHalfAngle: camFov,
      },
      // West lower wall facing east-north
      {
        x: round1(-hw + 0.35),
        z: round1(hd * 0.25),
        baseAngle: Math.PI / 2 + 0.18,
        sweepArc: 0.48,
        sweepSpeed: round1(camSweepSpeed * 1.08),
        phase: round1(1.2 + rng() * 1.5),
        range: round1(camRange * 0.92),
        fovHalfAngle: camFov,
      },
      // East lower wall facing west-north
      {
        x: round1(hw - 0.35),
        z: round1(hd * 0.25),
        baseAngle: -Math.PI / 2 - 0.18,
        sweepArc: 0.48,
        sweepSpeed: round1(camSweepSpeed * 1.08),
        phase: round1(2.6 + rng() * 1.5),
        range: round1(camRange * 0.92),
        fovHalfAngle: camFov,
      },
    ];

    for (let c = 0; c < cameraCount; c++) {
      const slot = cameraSlots[c % cameraSlots.length];
      // Avoid placing a camera right on top of spawn
      if (Math.hypot(slot.x - spawn.x, slot.z - spawn.z) < 4.5) continue;
      cameras.push({
        id: `${prefix}_c${c + 1}`,
        ...slot,
      });
    }

    // Build Hackable Security Terminals on select mid-to-late floors
    const terminals: TerminalDef[] = [];
    const desiredTerminals =
      floorNum < 8
        ? 0
        : floorNum <= 16
        ? floorNum % 2 === 0
          ? 1
          : 0
        : floorNum <= 34
        ? 1
        : 2;

    if (desiredTerminals > 0 && (cameras.length > 0 || lasers.length > 0)) {
      const candidateTermSpots: Vec2[] = [
        { x: round1(-mirror * (hw - 3.6)), z: round1(hd * 0.22) },
        { x: round1(mirror * (hw - 3.6)), z: round1(hd * 0.22) },
        { x: round1(-mirror * (hw - 4.2)), z: round1(-hd * 0.12) },
        { x: round1(mirror * (hw - 4.2)), z: round1(-hd * 0.12) },
        { x: round1(-mirror * 5.2), z: round1(hd - 3.2) },
        { x: round1(mirror * 5.2), z: round1(hd - 3.2) },
      ];

      const occupiedPts: Vec2[] = [
        spawn,
        diamond,
        exit,
        ...plates.map((p) => ({ x: p.x, z: p.z })),
        ...doors.map((d) => ({ x: d.x, z: d.z })),
      ];

      const movingLasers = lasers.filter((l) => Boolean(l.moveOffset));
      const fallbackLasers = lasers.filter((l) => !l.controlledByGroup);

      for (let ti = 0; ti < desiredTerminals; ti++) {
        let chosen: Vec2 | null = null;
        for (const spot of candidateTermSpots) {
          if (Math.abs(spot.x) > hw - 1.8 || Math.abs(spot.z) > hd - 1.8) continue;
          if (pointNearWall(spot.x, spot.z, walls, 1.25)) continue;
          if (occupiedPts.some((pt) => Math.hypot(pt.x - spot.x, pt.z - spot.z) < 2.6)) continue;
          chosen = spot;
          break;
        }
        if (!chosen) continue;

        occupiedPts.push(chosen);
        const targetCameraIds: string[] = [];
        const targetLaserIds: string[] = [];

        if (ti === 0) {
          // Primary terminal disables 1–2 cameras (plus an always-on laser if present on mid+ floors)
          if (cameras.length > 0) {
            targetCameraIds.push(cameras[0].id);
            if (cameras.length > 2) targetCameraIds.push(cameras[2].id);
          }
          if (movingLasers.length > 0 && (cameras.length === 0 || floorNum >= 14)) {
            targetLaserIds.push(movingLasers[0].id);
          } else if (targetCameraIds.length === 0 && lasers.length > 0) {
            targetLaserIds.push(lasers[0].id);
          }
        } else {
          // Secondary late-floor terminal disables additional moving crossfire lasers & cameras
          if (movingLasers.length > 1) {
            targetLaserIds.push(movingLasers[1].id);
          } else if (fallbackLasers.length > 0) {
            targetLaserIds.push(fallbackLasers[0].id);
          } else if (lasers.length > 1) {
            targetLaserIds.push(lasers[lasers.length - 1].id);
          }
          if (cameras.length > 1) {
            targetCameraIds.push(cameras[1].id);
            if (cameras.length > 3) targetCameraIds.push(cameras[3].id);
          }
        }

        if (targetCameraIds.length === 0 && targetLaserIds.length === 0) continue;

        terminals.push({
          id: `${prefix}_t${ti + 1}`,
          x: chosen.x,
          z: chosen.z,
          radius: 1.65,
          hackDuration: 1.2,
          disableDuration: 8.5,
          targetCameraIds: targetCameraIds.length > 0 ? targetCameraIds : undefined,
          targetLaserIds: targetLaserIds.length > 0 ? targetLaserIds : undefined,
          label: targetLaserIds.length > 0 && targetCameraIds.length > 0
            ? 'SEC OVERRIDE'
            : targetLaserIds.length > 0
            ? 'GRID HACK'
            : 'CAM HACK',
        });
      }
    }

    // Sanitize pillars so none block spawn, diamond, exit, plates, doors, terminals, or guard lanes
    const protectedPts: Vec2[] = [
      spawn,
      diamond,
      exit,
      ...plates.map((p) => ({ x: p.x, z: p.z })),
      ...doors.map((d) => ({ x: d.x, z: d.z })),
      ...terminals.map((term) => ({ x: term.x, z: term.z })),
      ...usedGuardPts,
    ];
    const pillars = sanitizePillars(candidatePillars, walls, protectedPts, width, depth);

    const adj = ADJECTIVES[(idx * 7 + Math.floor(rng() * 5)) % ADJECTIVES.length];
    const noun = NOUNS[(idx * 3 + archetype * 4) % NOUNS.length];
    const code = `FLOOR ${String(floorNum).padStart(2, '0')}`;
    const name = `${adj} ${noun}`;
    const subtitle =
      terminals.length > 0
        ? 'Hack security terminals to disable linked lasers and cameras while coordinating your ghosts.'
        : SUBTITLE_TEMPLATES[(idx + archetype) % SUBTITLE_TEMPLATES.length];

    levels.push({
      index: idx,
      code,
      name,
      subtitle,
      sector: sector.id,
      difficulty,
      parLoops,
      maxGhosts,
      width,
      depth,
      spawn,
      diamond,
      exit,
      exitRadius: 2.4,
      walls,
      pillars,
      plates,
      lasers,
      doors,
      guards,
      cameras,
      terminals,
    });
  }

  return levels;
}

/**
 * Verifies via 2D grid BFS that all required target points (plates, terminals, diamond, exit)
 * are reachable from spawn around solid walls and pillars.
 */
function verifyFloorReachability(
  width: number,
  depth: number,
  walls: WallDef[],
  pillars: PillarDef[],
  spawn: Vec2,
  targets: Vec2[]
): boolean {
  const cellSize = 0.85;
  const cols = Math.max(8, Math.floor((width - 1.2) / cellSize));
  const rows = Math.max(8, Math.floor((depth - 1.2) / cellSize));
  const originX = -(cols * cellSize) / 2;
  const originZ = -(rows * cellSize) / 2;

  const toGrid = (pt: Vec2): [number, number] => [
    Math.max(0, Math.min(cols - 1, Math.floor((pt.x - originX) / cellSize))),
    Math.max(0, Math.min(rows - 1, Math.floor((pt.z - originZ) / cellSize))),
  ];

  const blocked = new Uint8Array(cols * rows);
  const agentMargin = 0.42;

  for (let r = 0; r < rows; r++) {
    const cz = originZ + (r + 0.5) * cellSize;
    for (let c = 0; c < cols; c++) {
      const cx = originX + (c + 0.5) * cellSize;
      if (pointNearWall(cx, cz, walls, agentMargin)) {
        blocked[r * cols + c] = 1;
        continue;
      }
      for (const p of pillars) {
        if (Math.hypot(cx - p.x, cz - p.z) < 0.92) {
          blocked[r * cols + c] = 1;
          break;
        }
      }
    }
  }

  const [sc, sr] = toGrid(spawn);
  // Ensure spawn cell is traversable
  blocked[sr * cols + sc] = 0;

  const visited = new Uint8Array(cols * rows);
  const queue = new Int32Array(cols * rows);
  let head = 0;
  let tail = 0;
  const startIdx = sr * cols + sc;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (head < tail) {
    const cur = queue[head++];
    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = nr * cols + nc;
      if (visited[nIdx] || blocked[nIdx]) continue;
      visited[nIdx] = 1;
      queue[tail++] = nIdx;
    }
  }

  // Check each target (accepting target cell or any immediate 3x3 neighbor cell)
  for (const t of targets) {
    const [tc, tr] = toGrid(t);
    let ok = false;
    for (let dr = -1; dr <= 1 && !ok; dr++) {
      for (let dc = -1; dc <= 1 && !ok; dc++) {
        const nc = tc + dc;
        const nr = tr + dr;
        if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && visited[nr * cols + nc]) {
          ok = true;
        }
      }
    }
    if (!ok) return false;
  }
  return true;
}

/**
 * Generates a procedurally laid out, verified-solvable museum floor for Endless Heist mode.
 * Difficulty scales continuously with endlessFloor (1, 2, 3, ...), mixing randomized room layouts,
 * guard patrols, oscillating/static laser grids, swiveling cameras, pressure plates, and terminals.
 */
export function generateEndlessLevel(endlessFloor: number, runSeed: number): LevelDef {
  const floorNum = Math.max(1, Math.floor(endlessFloor));
  const seed = ((runSeed * 2654435761) ^ (floorNum * 2246822519)) >>> 0;
  const rng = createRng(seed);

  // Smooth asymptotic difficulty curve t in [0, 1) that keeps escalating across endless streaks
  const t = 1 - Math.exp(-(floorNum - 1) / 14);
  const mirror = rng() < 0.5 ? 1 : -1;
  const archetype = Math.floor(rng() * 5);

  // Procedural room dimensions grow with streak
  const width = floorNum <= 2 ? 26 : floorNum <= 5 ? 28 : floorNum <= 10 ? 30 : floorNum <= 16 ? 32 : 34;
  const depth = floorNum <= 3 ? 18 : floorNum <= 8 ? 20 : floorNum <= 14 ? 22 : 24;
  const hw = width / 2;
  const hd = depth / 2;

  // Scaling threat parameters
  const guardCount = Math.min(6, 1 + Math.floor(floorNum / 3) + (floorNum >= 2 && rng() < 0.35 ? 1 : 0));
  const cameraCount = Math.min(5, 1 + Math.floor((floorNum + 1) / 3));
  const movingLaserCount = Math.min(4, floorNum === 1 ? (rng() < 0.5 ? 1 : 0) : 1 + Math.floor(floorNum / 4));

  const guardSpeed = round1(2.55 + t * 1.45);
  const guardRange = round1(5.8 + t * 1.75);
  const guardHalfAngle = Math.round((0.40 + t * 0.10) * 100) / 100;
  const guardPause = Math.round((0.82 - t * 0.40) * 100) / 100;

  const camSweepSpeed = Math.round((0.96 + t * 0.65) * 100) / 100;
  const camRange = round1(6.2 + t * 1.55);
  const camFov = Math.round((0.26 + t * 0.04) * 100) / 100;
  const laserSpeed = Math.round((1.15 + t * 0.85) * 100) / 100;

  const useThreePlates = floorNum >= 7 || (floorNum >= 5 && rng() < 0.4);
  const useTwoPlates = !useThreePlates && (floorNum >= 2 || rng() < 0.5);

  const parLoops = floorNum <= 2 ? 2 : floorNum <= 6 ? 3 : floorNum <= 12 ? 4 : 5;
  const maxGhosts = floorNum <= 4 ? 4 : floorNum <= 10 ? 5 : 6;
  const difficulty = Math.min(5, 1 + Math.floor((floorNum - 1) / 3));
  const sectorId = (floorNum - 1) % SECTORS.length;

  const walls: WallDef[] = [];
  const candidatePillars: PillarDef[] = [];
  const plates: PlateDef[] = [];
  const lasers: LaserDef[] = [];
  const doors: DoorDef[] = [];
  const guards: GuardDef[] = [];
  const cameras: SecurityCameraDef[] = [];
  const terminals: TerminalDef[] = [];

  const prefix = `endless_${floorNum}`;
  const baffleJitterX = round1((rng() - 0.5) * 1.8);
  const baffleJitterZ = round1((rng() - 0.5) * 1.4);

  let spawn: Vec2;
  let diamond: Vec2;
  let exit: Vec2;

  if (archetype === 0) {
    // Central Shrine Vault with randomized wing baffles
    spawn = { x: round1(-mirror * (hw - 3.1)), z: round1(hd - 2.6) };
    exit = { x: round1(mirror * (hw - 3.1)), z: round1(hd - 2.6) };
    diamond = { x: 0, z: round1(-hd + 3.2) };

    const vZ = round1(-hd + 6.4);
    walls.push(
      { x: -4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -2.8, z: vZ, w: 2.8, d: 0.7 },
      { x: 2.8, z: vZ, w: 2.8, d: 0.7 },
      { x: round1(-hw + 4.8 + baffleJitterX * 0.4), z: round1(0.8 + baffleJitterZ), w: round1(Math.min(5.2, hw * 0.34)), d: 0.7 },
      { x: round1(hw - 4.8 - baffleJitterX * 0.4), z: round1(0.8 - baffleJitterZ), w: round1(Math.min(5.2, hw * 0.34)), d: 0.7 }
    );

    if (useThreePlates) {
      plates.push(
        { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'VAULT A' },
        { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'VAULT B' },
        { id: `${prefix}_p3`, x: 0, z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'outer_shield', label: 'SHIELD' }
      );
      lasers.push(
        { id: `${prefix}_l_vault`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' },
        { id: `${prefix}_l_outer`, x1: -3.2, z1: 2.4, x2: 3.2, z2: 2.4, controlledByGroup: 'outer_shield' }
      );
    } else if (useTwoPlates) {
      plates.push(
        { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.4), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'LOCK A' },
        { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.4), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'LOCK B' }
      );
      lasers.push({ id: `${prefix}_l_vault`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' });
    } else {
      plates.push({ id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.2)), z: round1(-hd + 3.4), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'VAULT' });
      lasers.push({ id: `${prefix}_l_vault`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' });
    }
    doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'vault_dual', openOnDiamond: true });
  } else if (archetype === 1) {
    // Corner Citadel Vault
    spawn = { x: round1(-mirror * (hw - 3.0)), z: round1(hd - 2.6) };
    diamond = { x: round1(mirror * (hw - 3.6)), z: round1(-hd + 3.4) };
    exit = { x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.0) };

    const vWallX = round1(mirror * (hw - 7.8));
    const vWallZ = round1(-hd + 6.8);
    walls.push(
      { x: vWallX, z: round1(-hd + 2.2), w: 0.7, d: 4.4 },
      { x: round1(mirror * (hw - 3.9)), z: vWallZ, w: 7.8, d: 0.7 },
      { x: round1(-mirror * (2.4 + baffleJitterX * 0.3)), z: -2.0, w: 0.7, d: round1(depth * 0.32) },
      { x: round1(mirror * 3.6), z: round1(2.8 + baffleJitterZ * 0.5), w: 4.8, d: 0.7 }
    );
    const gateZ1 = round1(-hd + 4.4);
    const gateZ2 = vWallZ;

    if (useTwoPlates || useThreePlates) {
      plates.push(
        { id: `${prefix}_p1`, x: round1(mirror * (hw - 3.2)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'vault_lock', label: 'LOCK A' },
        { id: `${prefix}_p2`, x: round1(-mirror * (hw - 6.6)), z: round1(-hd + 3.2), radius: 1.25, color: '#34d399', groupId: 'vault_lock', label: 'LOCK B' }
      );
    } else {
      plates.push({ id: `${prefix}_p1`, x: round1(mirror * (hw - 3.4)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'vault_lock', label: 'VAULT' });
    }
    lasers.push({ id: `${prefix}_l_vault`, x1: vWallX, z1: gateZ1, x2: vWallX, z2: gateZ2, controlledByGroup: 'vault_lock' });
    doors.push({
      id: `${prefix}_d_vault`,
      x: round1(vWallX + mirror * 0.45),
      z: round1((gateZ1 + gateZ2) / 2),
      w: 0.45,
      d: round1(Math.abs(gateZ2 - gateZ1)),
      controlledByGroup: 'vault_lock',
      openOnDiamond: true,
    });
  } else if (archetype === 2) {
    // Crossfire Atrium
    spawn = { x: round1(-mirror * (hw - 2.8)), z: round1(hd - 2.6) };
    exit = { x: round1(mirror * (hw - 2.8)), z: round1(hd - 2.6) };
    diamond = { x: 0, z: round1(-hd + 3.0) };

    const vZ = round1(-hd + 6.4);
    walls.push(
      { x: -4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -2.8, z: vZ, w: 2.8, d: 0.7 },
      { x: 2.8, z: vZ, w: 2.8, d: 0.7 },
      { x: round1(-hw + 6.2), z: round1(2.4 + baffleJitterZ * 0.4), w: 0.7, d: 5.8 },
      { x: round1(hw - 6.2), z: round1(2.4 - baffleJitterZ * 0.4), w: 0.7, d: 5.8 }
    );

    if (useThreePlates) {
      plates.push(
        { id: `${prefix}_p1`, x: 0, z: round1(hd - 2.6), radius: 1.28, color: '#34d399', groupId: 'cross_grid', label: 'GRID OFF' },
        { id: `${prefix}_p2`, x: round1(-hw + 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING A' },
        { id: `${prefix}_p3`, x: round1(hw - 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'WING B' }
      );
    } else {
      plates.push(
        { id: `${prefix}_p1`, x: round1(-hw + 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING A' },
        { id: `${prefix}_p2`, x: round1(hw - 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING B' }
      );
    }
    lasers.push({ id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual' });
    doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.6), w: 2.8, d: 0.42, controlledByGroup: 'vault_dual', openOnDiamond: true });
  } else if (archetype === 3) {
    // Labyrinth Gallery
    spawn = { x: 0, z: round1(hd - 2.5) };
    exit = { x: 0, z: round1(hd - 2.5) };
    diamond = { x: 0, z: round1(-hd + 3.0) };

    const vZ = round1(-hd + 6.2);
    walls.push(
      { x: -4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -3.0, z: vZ, w: 2.8, d: 0.7 },
      { x: 3.0, z: vZ, w: 2.8, d: 0.7 },
      { x: round1(-hw * 0.46), z: round1(2.4 + baffleJitterZ * 0.4), w: round1(hw * 0.46), d: 0.7 },
      { x: round1(hw * 0.46), z: round1(2.4 - baffleJitterZ * 0.4), w: round1(hw * 0.46), d: 0.7 },
      { x: round1(baffleJitterX * 0.5), z: -0.6, w: round1(hw * 0.40), d: 0.7 }
    );

    plates.push(
      { id: `${prefix}_p1`, x: round1(-hw + 3.1), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL A' },
      { id: `${prefix}_p2`, x: round1(hw - 3.1), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL B' }
    );
    lasers.push({ id: `${prefix}_l_sanc`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'sanctum_dual' });
    doors.push({ id: `${prefix}_d_sanc`, x: 0, z: round1(vZ - 0.65), w: 3.0, d: 0.45, controlledByGroup: 'sanctum_dual', openOnDiamond: true });
  } else {
    // Double-Wing Citadel
    spawn = { x: round1(-mirror * (hw - 3.2)), z: round1(hd - 2.6) };
    exit = { x: round1(mirror * (hw - 3.2)), z: round1(-hd + 3.2) };
    diamond = { x: 0, z: round1(-hd + 3.2) };

    const vZ = round1(-hd + 6.4);
    walls.push(
      { x: -4.0, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.0, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -2.7, z: vZ, w: 2.6, d: 0.7 },
      { x: 2.7, z: vZ, w: 2.6, d: 0.7 },
      { x: round1(-7.0 + baffleJitterX * 0.3), z: 0.2, w: 0.7, d: 5.6 },
      { x: round1(7.0 - baffleJitterX * 0.3), z: 0.2, w: 0.7, d: 5.6 }
    );

    plates.push(
      { id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.2), radius: 1.25, color: '#22d3ee', groupId: 'apex_dual', label: 'CORE A' },
      { id: `${prefix}_p2`, x: round1(mirror * (hw - 3.0)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'apex_dual', label: 'CORE B' }
    );
    lasers.push({ id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'apex_dual' });
    doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'apex_dual', openOnDiamond: true });
  }

  // Oscillating procedural laser grids
  const crossGroup = plates.find((p) => p.groupId === 'cross_grid')?.groupId ?? '';
  for (let m = 0; m < movingLaserCount; m++) {
    if (m === 0) {
      lasers.push({
        id: `${prefix}_ml_${m}`,
        x1: -4.4,
        z1: round1(1.2 + (rng() - 0.5) * 1.2),
        x2: 4.4,
        z2: round1(1.2 + (rng() - 0.5) * 1.2),
        controlledByGroup: crossGroup,
        moveOffset: { x: 0, z: round1(2.1 + rng() * 0.8) },
        moveSpeed: laserSpeed,
        movePhase: round1(rng() * Math.PI * 2),
      });
    } else if (m === 1) {
      lasers.push({
        id: `${prefix}_ml_${m}`,
        x1: 0,
        z1: -1.6,
        x2: 0,
        z2: 4.2,
        controlledByGroup: '',
        moveOffset: { x: round1(3.8 + rng() * 1.0), z: 0 },
        moveSpeed: round1(laserSpeed * 0.9),
        movePhase: round1(rng() * Math.PI * 2),
      });
    } else {
      const side = m % 2 === 0 ? -1 : 1;
      lasers.push({
        id: `${prefix}_ml_${m}`,
        x1: round1(side * (hw - 5.2)),
        z1: -0.4,
        x2: round1(side * (hw - 0.9)),
        z2: -0.4,
        controlledByGroup: plates[0]?.groupId ?? '',
        moveOffset: { x: 0, z: 2.2 },
        moveSpeed: round1(laserSpeed * 0.98),
        movePhase: round1(rng() * Math.PI * 2),
      });
    }
  }

  // Randomized guard patrol routes (shuffled template pool + slight jitter)
  const patrolTemplates: Vec2[][] = [
    [
      { x: round1(-hw * 0.44), z: round1(-hd + 8.0) },
      { x: round1(hw * 0.44), z: round1(-hd + 8.0) },
    ],
    [
      { x: round1(-hw + 5.2), z: round1(-hd + 4.4) },
      { x: round1(-hw + 5.2), z: round1(hd - 5.2) },
    ],
    [
      { x: round1(hw - 5.2), z: round1(hd - 5.2) },
      { x: round1(hw - 5.2), z: round1(-hd + 4.4) },
    ],
    [
      { x: round1(-hw * 0.38), z: round1(hd - 5.4) },
      { x: round1(hw * 0.38), z: round1(hd - 5.4) },
    ],
    [
      { x: round1(-hw * 0.26), z: 0.4 },
      { x: round1(hw * 0.26), z: 0.4 },
      { x: round1(hw * 0.26), z: 3.6 },
      { x: round1(-hw * 0.26), z: 3.6 },
    ],
  ];

  // Shuffle patrol order using RNG so every Endless floor has distinct guard patterns
  for (let i = patrolTemplates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [patrolTemplates[i], patrolTemplates[j]] = [patrolTemplates[j], patrolTemplates[i]];
  }

  const usedGuardPts: Vec2[] = [];
  for (let g = 0; g < guardCount; g++) {
    const rawLane = patrolTemplates[g % patrolTemplates.length];
    const reverse = rng() < 0.5;
    const orderedLane = reverse ? [...rawLane].reverse() : rawLane;
    const cleanLane = orderedLane.map((pt) => {
      let px = pt.x + (rng() - 0.5) * 0.7;
      let pz = pt.z + (rng() - 0.5) * 0.7;
      if (Math.hypot(px - spawn.x, pz - spawn.z) < 4.2) {
        pz -= 2.4;
      }
      if (pointNearWall(px, pz, walls, 0.9)) {
        pz += pz < 0 ? 1.6 : -1.6;
        if (pointNearWall(px, pz, walls, 0.9)) {
          px += px < 0 ? 1.6 : -1.6;
        }
      }
      px = Math.max(-hw + 1.5, Math.min(hw - 1.5, px));
      pz = Math.max(-hd + 1.5, Math.min(hd - 1.5, pz));
      return { x: round1(px), z: round1(pz) };
    });
    usedGuardPts.push(...cleanLane);
    guards.push({
      id: `${prefix}_g${g + 1}`,
      waypoints: cleanLane,
      speed: round1(guardSpeed * (0.92 + rng() * 0.16)),
      visionRange: guardRange,
      visionHalfAngle: guardHalfAngle,
      pauseAtWaypoint: guardPause,
    });
  }

  // Swiveling Security Cameras
  const cameraSlots: Omit<SecurityCameraDef, 'id'>[] = [
    { x: round1(-hw + 0.35), z: round1(-hd * 0.30), baseAngle: Math.PI / 2, sweepArc: 0.56, sweepSpeed: camSweepSpeed, phase: round1(rng() * Math.PI * 2), range: camRange, fovHalfAngle: camFov },
    { x: round1(hw - 0.35), z: round1(-hd * 0.30), baseAngle: -Math.PI / 2, sweepArc: 0.56, sweepSpeed: camSweepSpeed, phase: round1(rng() * Math.PI * 2), range: camRange, fovHalfAngle: camFov },
    { x: 0, z: round1(-hd + 6.9), baseAngle: 0, sweepArc: 0.66, sweepSpeed: round1(camSweepSpeed * 0.92), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.95), fovHalfAngle: camFov },
    { x: round1(-hw + 0.35), z: round1(hd * 0.24), baseAngle: Math.PI / 2 + 0.16, sweepArc: 0.48, sweepSpeed: round1(camSweepSpeed * 1.06), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.92), fovHalfAngle: camFov },
    { x: round1(hw - 0.35), z: round1(hd * 0.24), baseAngle: -Math.PI / 2 - 0.16, sweepArc: 0.48, sweepSpeed: round1(camSweepSpeed * 1.06), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.92), fovHalfAngle: camFov },
  ];
  for (let i = cameraSlots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cameraSlots[i], cameraSlots[j]] = [cameraSlots[j], cameraSlots[i]];
  }
  for (let c = 0; c < cameraCount; c++) {
    const slot = cameraSlots[c % cameraSlots.length];
    if (Math.hypot(slot.x - spawn.x, slot.z - spawn.z) < 4.5) continue;
    cameras.push({ id: `${prefix}_c${c + 1}`, ...slot });
  }

  // Hackable Security Terminals (1 on early floors, up to 2 on deeper endless streaks)
  const desiredTerminals = floorNum >= 4 ? 2 : 1;
  const candidateTermSpots: Vec2[] = [
    { x: round1(-mirror * (hw - 3.6)), z: round1(hd * 0.22) },
    { x: round1(mirror * (hw - 3.6)), z: round1(hd * 0.22) },
    { x: round1(-mirror * (hw - 4.2)), z: round1(-hd * 0.14) },
    { x: round1(mirror * (hw - 4.2)), z: round1(-hd * 0.14) },
    { x: round1(-mirror * 5.2), z: round1(hd - 3.2) },
    { x: round1(mirror * 5.2), z: round1(hd - 3.2) },
  ];
  const occupiedPts: Vec2[] = [
    spawn,
    diamond,
    exit,
    ...plates.map((p) => ({ x: p.x, z: p.z })),
    ...doors.map((d) => ({ x: d.x, z: d.z })),
  ];
  const movingLasers = lasers.filter((l) => Boolean(l.moveOffset));

  for (let ti = 0; ti < desiredTerminals; ti++) {
    let chosen: Vec2 | null = null;
    for (const spot of candidateTermSpots) {
      if (Math.abs(spot.x) > hw - 1.8 || Math.abs(spot.z) > hd - 1.8) continue;
      if (pointNearWall(spot.x, spot.z, walls, 1.25)) continue;
      if (occupiedPts.some((pt) => Math.hypot(pt.x - spot.x, pt.z - spot.z) < 2.6)) continue;
      chosen = spot;
      break;
    }
    if (!chosen) continue;
    occupiedPts.push(chosen);

    const targetCameraIds: string[] = [];
    const targetLaserIds: string[] = [];
    if (ti === 0) {
      if (cameras[0]) targetCameraIds.push(cameras[0].id);
      if (cameras[2]) targetCameraIds.push(cameras[2].id);
      if (movingLasers[0]) targetLaserIds.push(movingLasers[0].id);
    } else {
      if (cameras[1]) targetCameraIds.push(cameras[1].id);
      if (movingLasers[1]) targetLaserIds.push(movingLasers[1].id);
      else if (lasers.length > 1) targetLaserIds.push(lasers[lasers.length - 1].id);
    }
    if (targetCameraIds.length === 0 && targetLaserIds.length === 0) continue;

    terminals.push({
      id: `${prefix}_t${ti + 1}`,
      x: chosen.x,
      z: chosen.z,
      radius: 1.65,
      hackDuration: 1.2,
      disableDuration: 8.5,
      targetCameraIds: targetCameraIds.length > 0 ? targetCameraIds : undefined,
      targetLaserIds: targetLaserIds.length > 0 ? targetLaserIds : undefined,
      label: targetLaserIds.length > 0 && targetCameraIds.length > 0 ? 'SEC OVERRIDE' : targetLaserIds.length > 0 ? 'GRID HACK' : 'CAM HACK',
    });
  }

  // Procedural stealth pillars
  const pillarCount = 4 + Math.floor(rng() * 3);
  for (let p = 0; p < pillarCount; p++) {
    candidatePillars.push({
      x: round1((rng() - 0.5) * (width - 6.0)),
      z: round1((rng() - 0.5) * (depth - 5.5)),
    });
  }

  const protectedPts: Vec2[] = [
    spawn,
    diamond,
    exit,
    ...plates.map((p) => ({ x: p.x, z: p.z })),
    ...doors.map((d) => ({ x: d.x, z: d.z })),
    ...terminals.map((term) => ({ x: term.x, z: term.z })),
    ...usedGuardPts,
  ];
  let pillars = sanitizePillars(candidatePillars, walls, protectedPts, width, depth);

  // Run BFS reachability check; if any procedural baffle/pillar blocks a key objective, prune safely
  const mustReach: Vec2[] = [
    diamond,
    exit,
    ...plates.map((p) => ({ x: p.x, z: p.z })),
    ...terminals.map((term) => ({ x: term.x, z: term.z })),
  ];
  if (!verifyFloorReachability(width, depth, walls, pillars, spawn, mustReach)) {
    pillars = [];
    while (walls.length > 4 && !verifyFloorReachability(width, depth, walls, pillars, spawn, mustReach)) {
      walls.pop();
    }
  }

  const adj = ADJECTIVES[Math.floor(rng() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(rng() * NOUNS.length)];

  return {
    index: -floorNum,
    code: `ENDLESS ${String(floorNum).padStart(2, '0')}`,
    name: `${adj} ${noun}`,
    subtitle: 'Procedural museum floor: coordinate timelines, hack terminals, and extend your Endless streak.',
    sector: sectorId,
    difficulty,
    parLoops,
    maxGhosts,
    width,
    depth,
    spawn,
    diamond,
    exit,
    exitRadius: 2.4,
    walls,
    pillars,
    plates,
    lasers,
    doors,
    guards,
    cameras,
    terminals,
  };
}

const VAULT_ADJECTIVES = [
  'SUB-ZERO', 'OBSIDIAN', 'TITANIUM', 'PHANTOM', 'PRISM', 'CHRONO', 'HYPER',
  'KINETIC', 'APEX', 'ECLIPSE', 'QUANTUM', 'CRYO', 'COBALT', 'ZENITH', 'OMEGA',
];

const VAULT_NOUNS = [
  'BULLION VAULT', 'LASER SANCTUM', 'CIPHER CHAMBER', 'TREASURY CORE',
  'GRID ROTUNDA', 'SECURITY ANNEX', 'RELIC VAULT', 'CITADEL LOCK',
  'OPTIC GALLERY', 'MIRROR VAULT',
];

/**
 * Generates an infinitely scaling procedural Vault Heist (Endless) museum layout
 * for a given Vault Depth (1, 2, 3, ...), featuring escalating security grids,
 * randomized laser puzzles (oscillating crossfire lasers, pulsing alternating grids,
 * pressure-plate-linked energy barriers), hackable terminals, swiveling cameras,
 * and guard patrols. Every layout is BFS-verified to guarantee solvability.
 */
export function generateVaultHeistLevel(vaultDepth: number, runSeed: number): LevelDef {
  const depthNum = Math.max(1, Math.floor(vaultDepth));
  const seed = ((runSeed * 2246822519) ^ (depthNum * 3266489917) ^ 0x9e3779b9) >>> 0;
  const rng = createRng(seed);

  // Smooth asymptotic escalation curve t in [0, 1) across infinite depths
  const t = 1 - Math.exp(-(depthNum - 1) / 10);
  const mirror = rng() < 0.5 ? 1 : -1;
  const archetype = (depthNum - 1 + Math.floor(rng() * 3)) % 6;

  // Room dimensions expand as Vault Depth increases
  const width = depthNum <= 2 ? 28 : depthNum <= 5 ? 30 : depthNum <= 9 ? 32 : depthNum <= 14 ? 34 : 36;
  const depth = depthNum <= 2 ? 20 : depthNum <= 6 ? 22 : depthNum <= 11 ? 24 : 26;
  const hw = width / 2;
  const hd = depth / 2;

  // Escalating security counts and speeds
  const guardCount = Math.min(6, 1 + Math.floor((depthNum + 1) / 2));
  const cameraCount = Math.min(6, 2 + Math.floor(depthNum / 2));
  const crossfireCount = Math.min(5, 1 + Math.floor((depthNum + 1) / 2));
  const pulsePairCount = depthNum >= 2 ? Math.min(3, 1 + Math.floor((depthNum - 2) / 3)) : 0;

  const guardSpeed = round1(2.65 + t * 1.55);
  const guardRange = round1(6.0 + t * 1.85);
  const guardHalfAngle = Math.round((0.41 + t * 0.11) * 100) / 100;
  const guardPause = Math.round((0.78 - t * 0.42) * 100) / 100;

  const camSweepSpeed = Math.round((1.02 + t * 0.72) * 100) / 100;
  const camRange = round1(6.4 + t * 1.65);
  const camFov = Math.round((0.27 + t * 0.045) * 100) / 100;
  const laserSpeed = Math.round((1.22 + t * 0.92) * 100) / 100;

  const useThreePlates = depthNum >= 5 || (depthNum >= 4 && rng() < 0.45);
  const useTwoPlates = !useThreePlates && (depthNum >= 2 || rng() < 0.65);

  const parLoops = depthNum <= 2 ? 2 : depthNum <= 5 ? 3 : depthNum <= 10 ? 4 : 5;
  const maxGhosts = depthNum <= 3 ? 4 : depthNum <= 8 ? 5 : 6;
  const difficulty = Math.min(5, 1 + Math.floor((depthNum - 1) / 2));
  const sectorId = (depthNum + 2) % SECTORS.length;

  const walls: WallDef[] = [];
  const candidatePillars: PillarDef[] = [];
  const plates: PlateDef[] = [];
  const lasers: LaserDef[] = [];
  const doors: DoorDef[] = [];
  const guards: GuardDef[] = [];
  const cameras: SecurityCameraDef[] = [];
  const terminals: TerminalDef[] = [];

  const prefix = `vault_d${depthNum}`;
  const jx = round1((rng() - 0.5) * 1.8);
  const jz = round1((rng() - 0.5) * 1.4);

  let spawn: Vec2;
  let diamond: Vec2;
  let exit: Vec2;

  if (archetype === 0) {
    // 0: CENTRAL VAULT ROTUNDA (North Vault + Pressure-Linked Energy Barrier + Wing Baffles)
    spawn = { x: round1(-mirror * (hw - 3.2)), z: round1(hd - 2.6) };
    exit = { x: round1(mirror * (hw - 3.2)), z: round1(hd - 2.6) };
    diamond = { x: 0, z: round1(-hd + 3.2) };

    const vZ = round1(-hd + 6.4);
    walls.push(
      { x: -4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -3.0, z: vZ, w: 2.8, d: 0.7 },
      { x: 3.0, z: vZ, w: 2.8, d: 0.7 },
      { x: round1(-hw + 5.2 + jx * 0.4), z: round1(1.0 + jz), w: round1(Math.min(5.6, hw * 0.36)), d: 0.7 },
      { x: round1(hw - 5.2 - jx * 0.4), z: round1(1.0 - jz), w: round1(Math.min(5.6, hw * 0.36)), d: 0.7 }
    );

    if (useThreePlates) {
      plates.push(
        { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'VAULT A' },
        { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'VAULT B' },
        { id: `${prefix}_p3`, x: 0, z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'outer_barrier', label: 'GRID OFF' }
      );
      lasers.push(
        { id: `${prefix}_l_vault`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'vault_dual', isBarrier: true },
        { id: `${prefix}_l_outer`, x1: -3.8, z1: 2.4, x2: 3.8, z2: 2.4, controlledByGroup: 'outer_barrier', isBarrier: true }
      );
    } else if (useTwoPlates) {
      plates.push(
        { id: `${prefix}_p1`, x: round1(-hw + 3.0), z: round1(-hd + 3.4), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'LOCK A' },
        { id: `${prefix}_p2`, x: round1(hw - 3.0), z: round1(-hd + 3.4), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'LOCK B' }
      );
      lasers.push({ id: `${prefix}_l_vault`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'vault_dual', isBarrier: true });
    } else {
      plates.push({ id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.2)), z: round1(-hd + 3.4), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'VAULT' });
      lasers.push({ id: `${prefix}_l_vault`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'vault_dual', isBarrier: true });
    }
    doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 3.0, d: 0.45, controlledByGroup: 'vault_dual', openOnDiamond: true });
  } else if (archetype === 1) {
    // 1: CORNER CITADEL VAULT (Asymmetric Corner Sanctum + Laser Gate)
    spawn = { x: round1(-mirror * (hw - 3.0)), z: round1(hd - 2.6) };
    diamond = { x: round1(mirror * (hw - 3.6)), z: round1(-hd + 3.4) };
    exit = { x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.0) };

    const vWallX = round1(mirror * (hw - 8.0));
    const vWallZ = round1(-hd + 7.0);
    walls.push(
      { x: vWallX, z: round1(-hd + 2.2), w: 0.7, d: 4.4 },
      { x: round1(mirror * (hw - 4.0)), z: vWallZ, w: 8.0, d: 0.7 },
      { x: round1(-mirror * (2.6 + jx * 0.3)), z: -2.0, w: 0.7, d: round1(depth * 0.32) },
      { x: round1(mirror * 3.8), z: round1(2.8 + jz * 0.5), w: 5.2, d: 0.7 }
    );
    const gateZ1 = round1(-hd + 4.4);
    const gateZ2 = vWallZ;

    if (useTwoPlates || useThreePlates) {
      plates.push(
        { id: `${prefix}_p1`, x: round1(mirror * (hw - 3.2)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'vault_lock', label: 'SEAL A' },
        { id: `${prefix}_p2`, x: round1(-mirror * (hw - 6.6)), z: round1(-hd + 3.2), radius: 1.25, color: '#34d399', groupId: 'vault_lock', label: 'SEAL B' }
      );
    } else {
      plates.push({ id: `${prefix}_p1`, x: round1(mirror * (hw - 3.4)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'vault_lock', label: 'VAULT' });
    }
    lasers.push({ id: `${prefix}_l_vault`, x1: vWallX, z1: gateZ1, x2: vWallX, z2: gateZ2, controlledByGroup: 'vault_lock', isBarrier: true });
    doors.push({
      id: `${prefix}_d_vault`,
      x: round1(vWallX + mirror * 0.45),
      z: round1((gateZ1 + gateZ2) / 2),
      w: 0.45,
      d: round1(Math.abs(gateZ2 - gateZ1)),
      controlledByGroup: 'vault_lock',
      openOnDiamond: true,
    });
  } else if (archetype === 2) {
    // 2: CROSSFIRE LASER ATRIUM (Dual-Wing Chambers + Central Laser Conduit)
    spawn = { x: round1(-mirror * (hw - 2.8)), z: round1(hd - 2.6) };
    exit = { x: round1(mirror * (hw - 2.8)), z: round1(hd - 2.6) };
    diamond = { x: 0, z: round1(-hd + 3.0) };

    const vZ = round1(-hd + 6.4);
    walls.push(
      { x: -4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.2, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -2.8, z: vZ, w: 2.8, d: 0.7 },
      { x: 2.8, z: vZ, w: 2.8, d: 0.7 },
      { x: round1(-hw + 6.2), z: round1(2.4 + jz * 0.4), w: 0.7, d: 6.0 },
      { x: round1(hw - 6.2), z: round1(2.4 - jz * 0.4), w: 0.7, d: 6.0 }
    );

    if (useThreePlates) {
      plates.push(
        { id: `${prefix}_p1`, x: 0, z: round1(hd - 2.6), radius: 1.28, color: '#34d399', groupId: 'cross_grid', label: 'GRID OFF' },
        { id: `${prefix}_p2`, x: round1(-hw + 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING A' },
        { id: `${prefix}_p3`, x: round1(hw - 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#a78bfa', groupId: 'vault_dual', label: 'WING B' }
      );
    } else {
      plates.push(
        { id: `${prefix}_p1`, x: round1(-hw + 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING A' },
        { id: `${prefix}_p2`, x: round1(hw - 2.8), z: round1(-hd + 3.0), radius: 1.25, color: '#22d3ee', groupId: 'vault_dual', label: 'WING B' }
      );
    }
    lasers.push({ id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'vault_dual', isBarrier: true });
    doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.6), w: 2.8, d: 0.42, controlledByGroup: 'vault_dual', openOnDiamond: true });
  } else if (archetype === 3) {
    // 3: OBSIDIAN LABYRINTH (Staggered Stealth Baffles + Double-Seal Sanctum)
    spawn = { x: 0, z: round1(hd - 2.5) };
    exit = { x: 0, z: round1(hd - 2.5) };
    diamond = { x: 0, z: round1(-hd + 3.0) };

    const vZ = round1(-hd + 6.2);
    walls.push(
      { x: -4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.4, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -3.0, z: vZ, w: 2.8, d: 0.7 },
      { x: 3.0, z: vZ, w: 2.8, d: 0.7 },
      { x: round1(-hw * 0.46), z: round1(2.4 + jz * 0.4), w: round1(hw * 0.46), d: 0.7 },
      { x: round1(hw * 0.46), z: round1(2.4 - jz * 0.4), w: round1(hw * 0.46), d: 0.7 },
      { x: round1(jx * 0.5), z: -0.6, w: round1(hw * 0.40), d: 0.7 }
    );

    plates.push(
      { id: `${prefix}_p1`, x: round1(-hw + 3.1), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL A' },
      { id: `${prefix}_p2`, x: round1(hw - 3.1), z: round1(-hd + 3.2), radius: 1.25, color: '#a78bfa', groupId: 'sanctum_dual', label: 'SEAL B' }
    );
    lasers.push({ id: `${prefix}_l_sanc`, x1: -1.6, z1: vZ, x2: 1.6, z2: vZ, controlledByGroup: 'sanctum_dual', isBarrier: true });
    doors.push({ id: `${prefix}_d_sanc`, x: 0, z: round1(vZ - 0.65), w: 3.0, d: 0.45, controlledByGroup: 'sanctum_dual', openOnDiamond: true });
  } else if (archetype === 4) {
    // 4: TWIN-WING TREASURY (South-to-North Diagonal Extraction + Colonnade)
    spawn = { x: round1(-mirror * (hw - 3.2)), z: round1(hd - 2.6) };
    exit = { x: round1(mirror * (hw - 3.2)), z: round1(-hd + 3.2) };
    diamond = { x: 0, z: round1(-hd + 3.2) };

    const vZ = round1(-hd + 6.4);
    walls.push(
      { x: -4.0, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: 4.0, z: round1((-hd + vZ) / 2), w: 0.7, d: round1(vZ - -hd) },
      { x: -2.7, z: vZ, w: 2.6, d: 0.7 },
      { x: 2.7, z: vZ, w: 2.6, d: 0.7 },
      { x: round1(-7.0 + jx * 0.3), z: 0.2, w: 0.7, d: 5.8 },
      { x: round1(7.0 - jx * 0.3), z: 0.2, w: 0.7, d: 5.8 }
    );

    plates.push(
      { id: `${prefix}_p1`, x: round1(-mirror * (hw - 3.0)), z: round1(-hd + 3.2), radius: 1.25, color: '#22d3ee', groupId: 'apex_dual', label: 'CORE A' },
      { id: `${prefix}_p2`, x: round1(mirror * (hw - 3.0)), z: round1(hd - 2.8), radius: 1.25, color: '#22d3ee', groupId: 'apex_dual', label: 'CORE B' }
    );
    lasers.push({ id: `${prefix}_l_va`, x1: -1.4, z1: vZ, x2: 1.4, z2: vZ, controlledByGroup: 'apex_dual', isBarrier: true });
    doors.push({ id: `${prefix}_d_vault`, x: 0, z: round1(vZ - 0.65), w: 2.8, d: 0.45, controlledByGroup: 'apex_dual', openOnDiamond: true });
  } else {
    // 5: SECURITY RING VAULT (Central Diamond Core with Perimeter Patrol Ring & Dual Gates)
    spawn = { x: round1(-mirror * (hw - 3.0)), z: round1(hd - 2.5) };
    exit = { x: round1(mirror * (hw - 3.0)), z: round1(-hd + 2.8) };
    diamond = { x: 0, z: 0 };

    const coreHalf = 3.6;
    walls.push(
      // North & South walls of central diamond core with 2.8u central doorway gaps
      { x: -2.5, z: -coreHalf, w: 2.2, d: 0.7 },
      { x: 2.5, z: -coreHalf, w: 2.2, d: 0.7 },
      { x: -2.5, z: coreHalf, w: 2.2, d: 0.7 },
      { x: 2.5, z: coreHalf, w: 2.2, d: 0.7 },
      // West & East solid sides of central core
      { x: -coreHalf, z: 0, w: 0.7, d: coreHalf * 2 },
      { x: coreHalf, z: 0, w: 0.7, d: coreHalf * 2 }
    );

    plates.push(
      { id: `${prefix}_p1`, x: round1(-hw + 3.2), z: round1(-hd + 3.2), radius: 1.25, color: '#f472b6', groupId: 'ring_vault', label: 'RING A' },
      { id: `${prefix}_p2`, x: round1(hw - 3.2), z: round1(hd - 3.2), radius: 1.25, color: '#f472b6', groupId: 'ring_vault', label: 'RING B' }
    );
    lasers.push(
      { id: `${prefix}_l_north`, x1: -1.4, z1: -coreHalf, x2: 1.4, z2: -coreHalf, controlledByGroup: 'ring_vault', isBarrier: true },
      { id: `${prefix}_l_south`, x1: -1.4, z1: coreHalf, x2: 1.4, z2: coreHalf, controlledByGroup: 'ring_vault', isBarrier: true }
    );
    doors.push(
      { id: `${prefix}_d_north`, x: 0, z: round1(-coreHalf + 0.55), w: 2.8, d: 0.4, controlledByGroup: 'ring_vault', openOnDiamond: true },
      { id: `${prefix}_d_south`, x: 0, z: round1(coreHalf - 0.55), w: 2.8, d: 0.4, controlledByGroup: 'ring_vault', openOnDiamond: true }
    );
  }

  // Randomized Escalating Laser Puzzles: Oscillating Crossfire Sweepers
  const crossGroup = plates.find((p) => p.groupId === 'cross_grid' || p.groupId === 'outer_barrier')?.groupId ?? '';
  for (let m = 0; m < crossfireCount; m++) {
    if (m === 0) {
      lasers.push({
        id: `${prefix}_cf_${m}`,
        x1: -4.6,
        z1: round1(archetype === 5 ? -hd + 3.8 : 1.2 + (rng() - 0.5) * 1.2),
        x2: 4.6,
        z2: round1(archetype === 5 ? -hd + 3.8 : 1.2 + (rng() - 0.5) * 1.2),
        controlledByGroup: crossGroup,
        moveOffset: { x: 0, z: round1(2.0 + rng() * 0.9) },
        moveSpeed: laserSpeed,
        movePhase: round1(rng() * Math.PI * 2),
      });
    } else if (m === 1) {
      lasers.push({
        id: `${prefix}_cf_${m}`,
        x1: round1(archetype === 5 ? -hw + 5.2 : 0),
        z1: -1.8,
        x2: round1(archetype === 5 ? -hw + 5.2 : 0),
        z2: 4.2,
        controlledByGroup: '',
        moveOffset: { x: round1(archetype === 5 ? 2.2 : 4.0 + rng() * 1.0), z: 0 },
        moveSpeed: round1(laserSpeed * 0.92),
        movePhase: round1(rng() * Math.PI * 2),
      });
    } else if (m === 2) {
      lasers.push({
        id: `${prefix}_cf_${m}`,
        x1: -4.4,
        z1: round1(archetype === 5 ? hd - 4.0 : 1.4),
        x2: 4.4,
        z2: round1(archetype === 5 ? hd - 4.0 : 1.4),
        controlledByGroup: crossGroup,
        moveOffset: { x: 0, z: -2.2 },
        moveSpeed: round1(laserSpeed * 1.08),
        movePhase: Math.PI / 2,
      });
    } else {
      const side = m % 2 === 0 ? -1 : 1;
      lasers.push({
        id: `${prefix}_cf_${m}`,
        x1: round1(side * (hw - 5.4)),
        z1: -0.4,
        x2: round1(side * (hw - 0.9)),
        z2: -0.4,
        controlledByGroup: plates[0]?.groupId ?? '',
        moveOffset: { x: 0, z: 2.3 },
        moveSpeed: round1(laserSpeed * (0.96 + (m - 3) * 0.08)),
        movePhase: round1(rng() * Math.PI * 2),
      });
    }
  }

  // Alternating Pulsing Laser Grid Pairs (rhythm-timed corridors on Depth 2+)
  const pulsePeriod = round1(Math.max(2.3, 3.6 - t * 1.1));
  for (let pp = 0; pp < pulsePairCount; pp++) {
    const side = pp % 2 === 0 ? -1 : 1;
    const pz = round1(-2.4 + pp * 2.6);
    const xStart = round1(side * (hw - 6.8));
    const xEnd = round1(side * (hw - 1.2));
    if (Math.hypot(xStart - spawn.x, pz - spawn.z) < 3.4) continue;
    lasers.push({
      id: `${prefix}_pulse_${pp}`,
      x1: xStart,
      z1: pz,
      x2: xEnd,
      z2: pz,
      controlledByGroup: '',
      pulsePeriod,
      pulseDuty: 0.46,
      pulsePhase: round1((pp % 2) * (pulsePeriod * 0.5)),
    });
  }

  // Guard Patrol Templates
  const patrolTemplates: Vec2[][] = [
    [
      { x: round1(-hw * 0.44), z: round1(-hd + 7.8) },
      { x: round1(hw * 0.44), z: round1(-hd + 7.8) },
    ],
    [
      { x: round1(-hw + 5.0), z: round1(-hd + 4.4) },
      { x: round1(-hw + 5.0), z: round1(hd - 5.2) },
    ],
    [
      { x: round1(hw - 5.0), z: round1(hd - 5.2) },
      { x: round1(hw - 5.0), z: round1(-hd + 4.4) },
    ],
    [
      { x: round1(-hw * 0.40), z: round1(hd - 5.4) },
      { x: round1(hw * 0.40), z: round1(hd - 5.4) },
    ],
    [
      { x: round1(-hw * 0.28), z: round1(archetype === 5 ? -5.2 : 0.4) },
      { x: round1(hw * 0.28), z: round1(archetype === 5 ? -5.2 : 0.4) },
      { x: round1(hw * 0.28), z: round1(archetype === 5 ? 5.2 : 3.8) },
      { x: round1(-hw * 0.28), z: round1(archetype === 5 ? 5.2 : 3.8) },
    ],
  ];

  for (let i = patrolTemplates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [patrolTemplates[i], patrolTemplates[j]] = [patrolTemplates[j], patrolTemplates[i]];
  }

  const usedGuardPts: Vec2[] = [];
  for (let g = 0; g < guardCount; g++) {
    const rawLane = patrolTemplates[g % patrolTemplates.length];
    const orderedLane = rng() < 0.5 ? [...rawLane].reverse() : rawLane;
    const cleanLane = orderedLane.map((pt) => {
      let px = pt.x + (rng() - 0.5) * 0.7;
      let pz = pt.z + (rng() - 0.5) * 0.7;
      if (Math.hypot(px - spawn.x, pz - spawn.z) < 4.4) {
        pz -= 2.5;
      }
      if (pointNearWall(px, pz, walls, 0.95)) {
        pz += pz < 0 ? 1.7 : -1.7;
        if (pointNearWall(px, pz, walls, 0.95)) {
          px += px < 0 ? 1.7 : -1.7;
        }
      }
      px = Math.max(-hw + 1.5, Math.min(hw - 1.5, px));
      pz = Math.max(-hd + 1.5, Math.min(hd - 1.5, pz));
      return { x: round1(px), z: round1(pz) };
    });
    usedGuardPts.push(...cleanLane);
    guards.push({
      id: `${prefix}_g${g + 1}`,
      waypoints: cleanLane,
      speed: round1(guardSpeed * (0.93 + rng() * 0.16)),
      visionRange: guardRange,
      visionHalfAngle: guardHalfAngle,
      pauseAtWaypoint: guardPause,
    });
  }

  // Swiveling Security Cameras
  const cameraSlots: Omit<SecurityCameraDef, 'id'>[] = [
    { x: round1(-hw + 0.35), z: round1(-hd * 0.30), baseAngle: Math.PI / 2, sweepArc: 0.58, sweepSpeed: camSweepSpeed, phase: round1(rng() * Math.PI * 2), range: camRange, fovHalfAngle: camFov },
    { x: round1(hw - 0.35), z: round1(-hd * 0.30), baseAngle: -Math.PI / 2, sweepArc: 0.58, sweepSpeed: camSweepSpeed, phase: round1(rng() * Math.PI * 2), range: camRange, fovHalfAngle: camFov },
    { x: 0, z: round1(-hd + 6.9), baseAngle: 0, sweepArc: 0.68, sweepSpeed: round1(camSweepSpeed * 0.94), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.96), fovHalfAngle: camFov },
    { x: round1(-hw + 0.35), z: round1(hd * 0.24), baseAngle: Math.PI / 2 + 0.16, sweepArc: 0.50, sweepSpeed: round1(camSweepSpeed * 1.08), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.92), fovHalfAngle: camFov },
    { x: round1(hw - 0.35), z: round1(hd * 0.24), baseAngle: -Math.PI / 2 - 0.16, sweepArc: 0.50, sweepSpeed: round1(camSweepSpeed * 1.08), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.92), fovHalfAngle: camFov },
    { x: 0, z: round1(hd - 0.35), baseAngle: Math.PI, sweepArc: 0.60, sweepSpeed: round1(camSweepSpeed * 1.02), phase: round1(rng() * Math.PI * 2), range: round1(camRange * 0.90), fovHalfAngle: camFov },
  ];
  for (let i = cameraSlots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cameraSlots[i], cameraSlots[j]] = [cameraSlots[j], cameraSlots[i]];
  }
  for (let c = 0; c < cameraCount; c++) {
    const slot = cameraSlots[c % cameraSlots.length];
    if (Math.hypot(slot.x - spawn.x, slot.z - spawn.z) < 4.6) continue;
    cameras.push({ id: `${prefix}_c${c + 1}`, ...slot });
  }

  // Hackable Security Terminals (1 on Depth 1, 2 on Depth 2..4, 3 on Depth 5+)
  const desiredTerminals = depthNum >= 5 ? 3 : depthNum >= 2 ? 2 : 1;
  const candidateTermSpots: Vec2[] = [
    { x: round1(-mirror * (hw - 3.6)), z: round1(hd * 0.22) },
    { x: round1(mirror * (hw - 3.6)), z: round1(hd * 0.22) },
    { x: round1(-mirror * (hw - 4.2)), z: round1(-hd * 0.14) },
    { x: round1(mirror * (hw - 4.2)), z: round1(-hd * 0.14) },
    { x: round1(-mirror * 5.4), z: round1(hd - 3.2) },
    { x: round1(mirror * 5.4), z: round1(hd - 3.2) },
  ];
  const occupiedPts: Vec2[] = [
    spawn,
    diamond,
    exit,
    ...plates.map((p) => ({ x: p.x, z: p.z })),
    ...doors.map((d) => ({ x: d.x, z: d.z })),
  ];
  const movingLasers = lasers.filter((l) => Boolean(l.moveOffset || l.pulsePeriod));

  for (let ti = 0; ti < desiredTerminals; ti++) {
    let chosen: Vec2 | null = null;
    for (const spot of candidateTermSpots) {
      if (Math.abs(spot.x) > hw - 1.8 || Math.abs(spot.z) > hd - 1.8) continue;
      if (pointNearWall(spot.x, spot.z, walls, 1.25)) continue;
      if (occupiedPts.some((pt) => Math.hypot(pt.x - spot.x, pt.z - spot.z) < 2.6)) continue;
      chosen = spot;
      break;
    }
    if (!chosen) continue;
    occupiedPts.push(chosen);

    const targetCameraIds: string[] = [];
    const targetLaserIds: string[] = [];
    if (cameras[ti]) targetCameraIds.push(cameras[ti].id);
    if (cameras[ti + desiredTerminals]) targetCameraIds.push(cameras[ti + desiredTerminals].id);
    if (movingLasers[ti]) targetLaserIds.push(movingLasers[ti].id);
    if (movingLasers[ti + desiredTerminals]) targetLaserIds.push(movingLasers[ti + desiredTerminals].id);
    if (targetCameraIds.length === 0 && targetLaserIds.length === 0 && lasers[0]) {
      targetLaserIds.push(lasers[0].id);
    }

    terminals.push({
      id: `${prefix}_t${ti + 1}`,
      x: chosen.x,
      z: chosen.z,
      radius: 1.65,
      hackDuration: 1.15,
      disableDuration: 8.5,
      targetCameraIds: targetCameraIds.length > 0 ? targetCameraIds : undefined,
      targetLaserIds: targetLaserIds.length > 0 ? targetLaserIds : undefined,
      label:
        targetLaserIds.length > 0 && targetCameraIds.length > 0
          ? 'VAULT OVERRIDE'
          : targetLaserIds.length > 0
          ? 'GRID HACK'
          : 'CAM HACK',
    });
  }

  // Procedural stealth pillars
  const pillarCount = 5 + Math.floor(rng() * 3);
  for (let p = 0; p < pillarCount; p++) {
    candidatePillars.push({
      x: round1((rng() - 0.5) * (width - 6.2)),
      z: round1((rng() - 0.5) * (depth - 5.6)),
    });
  }

  const protectedPts: Vec2[] = [
    spawn,
    diamond,
    exit,
    ...plates.map((p) => ({ x: p.x, z: p.z })),
    ...doors.map((d) => ({ x: d.x, z: d.z })),
    ...terminals.map((term) => ({ x: term.x, z: term.z })),
    ...usedGuardPts,
  ];
  let pillars = sanitizePillars(candidatePillars, walls, protectedPts, width, depth);

  // Guaranteed solvability via 2D grid BFS reachability check
  const mustReach: Vec2[] = [
    diamond,
    exit,
    ...plates.map((p) => ({ x: p.x, z: p.z })),
    ...terminals.map((term) => ({ x: term.x, z: term.z })),
  ];
  if (!verifyFloorReachability(width, depth, walls, pillars, spawn, mustReach)) {
    pillars = [];
    while (walls.length > 4 && !verifyFloorReachability(width, depth, walls, pillars, spawn, mustReach)) {
      walls.pop();
    }
  }

  const adj = VAULT_ADJECTIVES[Math.floor(rng() * VAULT_ADJECTIVES.length)];
  const noun = VAULT_NOUNS[Math.floor(rng() * VAULT_NOUNS.length)];

  return {
    index: -(10000 + depthNum),
    code: `VAULT DEPTH ${String(depthNum).padStart(2, '0')}`,
    name: `${adj} ${noun}`,
    subtitle: `Procedural Vault Depth ${depthNum}: breach escalating laser grids, hack terminals & extract all timelines.`,
    sector: sectorId,
    difficulty,
    parLoops,
    maxGhosts,
    width,
    depth,
    spawn,
    diamond,
    exit,
    exitRadius: 2.4,
    walls,
    pillars,
    plates,
    lasers,
    doors,
    guards,
    cameras,
    terminals,
  };
}

