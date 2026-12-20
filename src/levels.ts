import { LevelDef } from './types';
import { generateProgressiveLevels, generateEndlessLevel, generateVaultHeistLevel, SECTORS, getSectorForLevel } from './levelGenerator';

export { SECTORS, getSectorForLevel, generateEndlessLevel, generateVaultHeistLevel };

export const GHOST_PALETTE: { hex: number; css: string; name: string }[] = [
  { hex: 0x22d3ee, css: '#22d3ee', name: 'GHOST #1' },
  { hex: 0xa78bfa, css: '#a78bfa', name: 'GHOST #2' },
  { hex: 0x34d399, css: '#34d399', name: 'GHOST #3' },
  { hex: 0xfbbf24, css: '#fbbf24', name: 'GHOST #4' },
  { hex: 0xf472b6, css: '#f472b6', name: 'GHOST #5' },
  { hex: 0xfb923c, css: '#fb923c', name: 'GHOST #6' },
];

const HANDCRAFTED_LEVELS: LevelDef[] = [
  // LEVEL 1: THE FOYER VAULT (Intro — 1 plate, 1 laser, 1 patrolling guard, 1 overhead camera)
  {
    index: 0,
    code: 'FLOOR 01',
    name: 'THE FOYER VAULT',
    subtitle: 'Hold the cyan plate in Loop 1, dodge the camera sweep, and slip into the vault in Loop 2.',
    parLoops: 2,
    maxGhosts: 4,
    width: 24,
    depth: 18,
    spawn: { x: -8.5, z: 5.5 },
    diamond: { x: 7.5, z: -4.5 },
    exit: { x: 8.5, z: 5.5 },
    exitRadius: 2.3,
    walls: [
      // Vault chamber around the diamond (top-right)
      { x: 2.5, z: -6.5, w: 0.7, d: 5.0 },
      { x: 7.5, z: -1.5, w: 7.0, d: 0.7 },
      // Central gallery divider for stealth cover
      { x: -3.2, z: 0.2, w: 4.6, d: 0.7 },
    ],
    pillars: [
      { x: -5.5, z: -4.5 },
      { x: 0.5, z: 4.2 },
    ],
    plates: [
      {
        id: 'p1_vault',
        x: -7.5,
        z: -4.8,
        radius: 1.25,
        color: '#22d3ee',
        groupId: 'vault_a',
        label: 'LASER LOCK',
      },
    ],
    lasers: [
      {
        id: 'l1_vault',
        x1: 2.5,
        z1: -3.9,
        x2: 2.5,
        z2: -1.5,
        controlledByGroup: 'vault_a',
      },
      {
        id: 'l1_vault_b',
        x1: 2.8,
        z1: -1.5,
        x2: 4.1,
        z2: -1.5,
        controlledByGroup: 'vault_a',
      },
    ],
    doors: [],
    guards: [
      {
        id: 'g1_main',
        waypoints: [
          { x: -1.5, z: -5.2 },
          { x: -1.5, z: 3.0 },
          { x: 3.8, z: 3.0 },
          { x: -1.5, z: 3.0 },
        ],
        speed: 2.5,
        visionRange: 6.2,
        visionHalfAngle: 0.44,
        pauseAtWaypoint: 0.7,
      },
    ],
    cameras: [
      {
        id: 'c1_north',
        x: 0.0,
        z: -8.65,
        baseAngle: 0,
        sweepArc: 0.56,
        sweepSpeed: 0.9,
        phase: 0.4,
        range: 6.2,
        fovHalfAngle: 0.26,
      },
    ],
  },

  // LEVEL 2: DUAL-LOCK CORRIDOR (Dual pressure plates + security door + laser + guard + 2 cameras)
  {
    index: 1,
    code: 'FLOOR 02',
    name: 'DUAL-LOCK CORRIDOR',
    subtitle: 'Both violet plates must be held simultaneously while timing the wing cameras.',
    parLoops: 3,
    maxGhosts: 4,
    width: 26,
    depth: 18,
    spawn: { x: -9.5, z: 5.5 },
    diamond: { x: 0.0, z: -5.6 },
    exit: { x: 9.5, z: 5.5 },
    exitRadius: 2.3,
    walls: [
      // Central vault enclosure at top
      { x: -4.2, z: -5.5, w: 0.7, d: 6.6 },
      { x: 4.2, z: -5.5, w: 0.7, d: 6.6 },
      { x: -2.8, z: -2.2, w: 2.8, d: 0.7 },
      { x: 2.8, z: -2.2, w: 2.8, d: 0.7 },
      // Side wing baffles
      { x: -7.5, z: 0.5, w: 4.2, d: 0.7 },
      { x: 7.5, z: 0.5, w: 4.2, d: 0.7 },
    ],
    pillars: [
      { x: -3.2, z: 3.8 },
      { x: 3.2, z: 3.8 },
    ],
    plates: [
      {
        id: 'p2_left',
        x: -9.2,
        z: -4.8,
        radius: 1.25,
        color: '#a78bfa',
        groupId: 'dual_vault',
        label: 'DUAL A',
      },
      {
        id: 'p2_right',
        x: 9.2,
        z: -4.8,
        radius: 1.25,
        color: '#a78bfa',
        groupId: 'dual_vault',
        label: 'DUAL B',
      },
    ],
    lasers: [
      {
        id: 'l2_vault',
        x1: -1.4,
        z1: -2.2,
        x2: 1.4,
        z2: -2.2,
        controlledByGroup: 'dual_vault',
      },
    ],
    doors: [
      {
        id: 'd2_vault',
        x: 0.0,
        z: -2.85,
        w: 2.8,
        d: 0.45,
        controlledByGroup: 'dual_vault',
        openOnDiamond: true,
      },
    ],
    guards: [
      {
        id: 'g2_patrol',
        waypoints: [
          { x: -5.5, z: 1.8 },
          { x: 5.5, z: 1.8 },
        ],
        speed: 2.8,
        visionRange: 6.0,
        visionHalfAngle: 0.42,
        pauseAtWaypoint: 0.8,
      },
    ],
    cameras: [
      {
        id: 'c2_west',
        x: -12.65,
        z: -1.8,
        baseAngle: Math.PI / 2,
        sweepArc: 0.54,
        sweepSpeed: 1.0,
        phase: 0,
        range: 6.5,
        fovHalfAngle: 0.26,
      },
      {
        id: 'c2_east',
        x: 12.65,
        z: -1.8,
        baseAngle: -Math.PI / 2,
        sweepArc: 0.54,
        sweepSpeed: 1.0,
        phase: Math.PI,
        range: 6.5,
        fovHalfAngle: 0.26,
      },
    ],
  },

  // LEVEL 3: THE SENTINEL GALLERY (2 guards, decoy distraction, 2 laser gates, 2 cameras)
  {
    index: 2,
    code: 'FLOOR 03',
    name: 'THE SENTINEL GALLERY',
    subtitle: 'Coordinate plates, slip past overhead cameras, and use Decoy Ping [E] on guards.',
    parLoops: 3,
    maxGhosts: 4,
    width: 28,
    depth: 20,
    spawn: { x: -10.5, z: 6.8 },
    diamond: { x: 9.8, z: -6.2 },
    exit: { x: -10.5, z: -6.5 },
    exitRadius: 2.4,
    walls: [
      // Right vault room
      { x: 5.5, z: -6.8, w: 0.7, d: 6.0 },
      { x: 9.8, z: -2.2, w: 8.0, d: 0.7 },
      // Central gallery walls
      { x: -2.5, z: -3.0, w: 0.7, d: 6.8 },
      { x: -2.5, z: 5.0, w: 0.7, d: 4.5 },
      { x: 3.5, z: 3.5, w: 5.2, d: 0.7 },
    ],
    pillars: [
      { x: -7.2, z: 1.0 },
      { x: 1.8, z: -4.2 },
      { x: 8.8, z: 3.5 },
    ],
    plates: [
      {
        id: 'p3_outer',
        x: 9.5,
        z: 6.5,
        radius: 1.25,
        color: '#22d3ee',
        groupId: 'gate_outer',
        label: 'GATE A',
      },
      {
        id: 'p3_inner',
        x: -6.5,
        z: -5.8,
        radius: 1.25,
        color: '#34d399',
        groupId: 'gate_inner',
        label: 'VAULT B',
      },
    ],
    lasers: [
      {
        id: 'l3_mid',
        x1: -2.5,
        z1: 0.4,
        x2: -2.5,
        z2: 2.7,
        controlledByGroup: 'gate_outer',
      },
      {
        id: 'l3_vault',
        x1: 5.5,
        z1: -3.8,
        x2: 5.5,
        z2: -2.2,
        controlledByGroup: 'gate_inner',
      },
    ],
    doors: [
      {
        id: 'd3_vault',
        x: 5.85,
        z: -3.0,
        w: 0.45,
        d: 1.8,
        controlledByGroup: 'gate_inner',
        openOnDiamond: true,
      },
    ],
    guards: [
      {
        id: 'g3_west',
        waypoints: [
          { x: -5.8, z: 4.2 },
          { x: -5.8, z: -2.5 },
        ],
        speed: 2.6,
        visionRange: 5.8,
        visionHalfAngle: 0.42,
        pauseAtWaypoint: 0.9,
      },
      {
        id: 'g3_east',
        waypoints: [
          { x: 1.6, z: 0.5 },
          { x: 6.5, z: 0.5 },
          { x: 6.5, z: 6.2 },
          { x: 1.6, z: 6.2 },
        ],
        speed: 2.7,
        visionRange: 6.0,
        visionHalfAngle: 0.40,
        pauseAtWaypoint: 0.7,
      },
    ],
    cameras: [
      {
        id: 'c3_north',
        x: 1.2,
        z: -9.65,
        baseAngle: 0,
        sweepArc: 0.62,
        sweepSpeed: 1.1,
        phase: 0.2,
        range: 6.8,
        fovHalfAngle: 0.27,
      },
      {
        id: 'c3_east',
        x: 13.65,
        z: 2.2,
        baseAngle: -Math.PI / 2,
        sweepArc: 0.58,
        sweepSpeed: 1.05,
        phase: 1.4,
        range: 6.6,
        fovHalfAngle: 0.27,
      },
    ],
    terminals: [
      {
        id: 't3_cams',
        x: -6.8,
        z: 5.8,
        radius: 1.65,
        hackDuration: 1.2,
        disableDuration: 8.5,
        targetCameraIds: ['c3_north', 'c3_east'],
        label: 'CAM OVERRIDE',
      },
    ],
  },

  // LEVEL 4: GRAND QUANTUM VAULT (Dual Vault Plates + Outer Plate + 3 Guards + 2 Cameras)
  {
    index: 3,
    code: 'FLOOR 04',
    name: 'GRAND QUANTUM VAULT',
    subtitle: 'Synchronize 3+ timelines through dual locks, patrol sweeps, and security cameras.',
    parLoops: 4,
    maxGhosts: 4,
    width: 30,
    depth: 22,
    spawn: { x: 0.0, z: 8.2 },
    diamond: { x: 0.0, z: -7.0 },
    exit: { x: 0.0, z: 8.2 },
    exitRadius: 2.6,
    walls: [
      // Grand central diamond shrine
      { x: -4.5, z: -7.0, w: 0.7, d: 6.8 },
      { x: 4.5, z: -7.0, w: 0.7, d: 6.8 },
      { x: -3.0, z: -3.6, w: 3.0, d: 0.7 },
      { x: 3.0, z: -3.6, w: 3.0, d: 0.7 },
      // East & West wing partitions
      { x: -8.5, z: 1.2, w: 6.0, d: 0.7 },
      { x: 8.5, z: 1.2, w: 6.0, d: 0.7 },
      { x: -6.2, z: 5.2, w: 0.7, d: 4.0 },
      { x: 6.2, z: 5.2, w: 0.7, d: 4.0 },
    ],
    pillars: [
      { x: -3.6, z: 2.0 },
      { x: 3.6, z: 2.0 },
      { x: -10.5, z: -4.5 },
      { x: 10.5, z: -4.5 },
    ],
    plates: [
      {
        id: 'p4_west',
        x: -11.5,
        z: -7.5,
        radius: 1.25,
        color: '#a78bfa',
        groupId: 'grand_dual',
        label: 'SHRINE A',
      },
      {
        id: 'p4_east',
        x: 11.5,
        z: -7.5,
        radius: 1.25,
        color: '#a78bfa',
        groupId: 'grand_dual',
        label: 'SHRINE B',
      },
      {
        id: 'p4_shield',
        x: -10.8,
        z: 6.5,
        radius: 1.25,
        color: '#22d3ee',
        groupId: 'outer_laser',
        label: 'SHIELD',
      },
    ],
    lasers: [
      {
        id: 'l4_outer',
        x1: -3.4,
        z1: 2.0,
        x2: 3.4,
        z2: 2.0,
        controlledByGroup: 'outer_laser',
      },
      {
        id: 'l4_shrine',
        x1: -1.5,
        z1: -3.6,
        x2: 1.5,
        z2: -3.6,
        controlledByGroup: 'grand_dual',
      },
    ],
    doors: [
      {
        id: 'd4_shrine',
        x: 0.0,
        z: -4.2,
        w: 3.0,
        d: 0.45,
        controlledByGroup: 'grand_dual',
        openOnDiamond: true,
      },
    ],
    guards: [
      {
        id: 'g4_center',
        waypoints: [
          { x: -6.5, z: -1.2 },
          { x: 6.5, z: -1.2 },
        ],
        speed: 3.0,
        visionRange: 6.2,
        visionHalfAngle: 0.42,
        pauseAtWaypoint: 0.7,
      },
      {
        id: 'g4_west',
        waypoints: [
          { x: -8.0, z: -2.2 },
          { x: -8.0, z: -8.2 },
        ],
        speed: 2.5,
        visionRange: 5.6,
        visionHalfAngle: 0.40,
        pauseAtWaypoint: 0.8,
      },
      {
        id: 'g4_east',
        waypoints: [
          { x: 8.0, z: -8.2 },
          { x: 8.0, z: -2.2 },
        ],
        speed: 2.5,
        visionRange: 5.6,
        visionHalfAngle: 0.40,
        pauseAtWaypoint: 0.8,
      },
    ],
    cameras: [
      {
        id: 'c4_west',
        x: -14.65,
        z: -3.4,
        baseAngle: Math.PI / 2,
        sweepArc: 0.54,
        sweepSpeed: 1.05,
        phase: 0.3,
        range: 7.0,
        fovHalfAngle: 0.26,
      },
      {
        id: 'c4_east',
        x: 14.65,
        z: -3.4,
        baseAngle: -Math.PI / 2,
        sweepArc: 0.54,
        sweepSpeed: 1.05,
        phase: Math.PI + 0.3,
        range: 7.0,
        fovHalfAngle: 0.26,
      },
    ],
  },

  // LEVEL 5: CROSSFIRE NEXUS (Moving Crossfire Laser Grids + Interlocking Vault + 3 Cameras + 2 Guards)
  {
    index: 4,
    code: 'FLOOR 05',
    name: 'CROSSFIRE NEXUS',
    subtitle: 'Master moving crossfire laser grids, interlocking vault barriers, and triple camera sweeps.',
    parLoops: 4,
    maxGhosts: 5,
    width: 32,
    depth: 22,
    spawn: { x: -13.0, z: 7.8 },
    diamond: { x: 0.0, z: -7.8 },
    exit: { x: 13.0, z: 7.8 },
    exitRadius: 2.4,
    walls: [
      // Central fortified diamond vault
      { x: -4.2, z: -7.6, w: 0.7, d: 6.6 },
      { x: 4.2, z: -7.6, w: 0.7, d: 6.6 },
      { x: -2.8, z: -4.3, w: 2.8, d: 0.7 },
      { x: 2.8, z: -4.3, w: 2.8, d: 0.7 },
      // Tight west approach & east escape corridor baffles
      { x: -9.8, z: 2.6, w: 0.7, d: 7.6 },
      { x: 9.8, z: 2.6, w: 0.7, d: 7.6 },
      // Upper wing dividers creating tight security chokepoints
      { x: -11.5, z: -3.2, w: 5.5, d: 0.7 },
      { x: 11.5, z: -3.2, w: 5.5, d: 0.7 },
    ],
    pillars: [
      { x: -5.8, z: 5.2 },
      { x: 5.8, z: 5.2 },
      { x: -6.2, z: -1.8 },
      { x: 6.2, z: -1.8 },
    ],
    plates: [
      {
        id: 'p5_cross',
        x: 0.0,
        z: 7.6,
        radius: 1.28,
        color: '#34d399',
        groupId: 'cross_grid',
        label: 'GRID OFF',
      },
      {
        id: 'p5_west',
        x: -13.2,
        z: -7.6,
        radius: 1.25,
        color: '#22d3ee',
        groupId: 'vault_alpha',
        label: 'LOCK A',
      },
      {
        id: 'p5_east',
        x: 13.2,
        z: -7.6,
        radius: 1.25,
        color: '#a78bfa',
        groupId: 'vault_beta',
        label: 'LOCK B',
      },
    ],
    lasers: [
      // Oscillating horizontal crossfire beam A (sweeps north-south across central atrium)
      {
        id: 'l5_cross_h1',
        x1: -5.4,
        z1: 1.2,
        x2: 5.4,
        z2: 1.2,
        controlledByGroup: 'cross_grid',
        moveOffset: { x: 0, z: 2.9 },
        moveSpeed: 1.45,
        movePhase: 0,
      },
      // Oscillating horizontal crossfire beam B (counter-phase)
      {
        id: 'l5_cross_h2',
        x1: -5.4,
        z1: 1.2,
        x2: 5.4,
        z2: 1.2,
        controlledByGroup: 'cross_grid',
        moveOffset: { x: 0, z: -2.9 },
        moveSpeed: 1.45,
        movePhase: Math.PI / 2,
      },
      // Always-active perpendicular vertical crossfire laser sweeping east-west
      {
        id: 'l5_cross_v1',
        x1: 0.0,
        z1: -2.1,
        x2: 0.0,
        z2: 4.3,
        controlledByGroup: '',
        moveOffset: { x: 4.8, z: 0 },
        moveSpeed: 1.15,
        movePhase: 0,
      },
      // Moving laser guarding the tight east escape corridor (disabled by LOCK A)
      {
        id: 'l5_escape',
        x1: 10.3,
        z1: 2.0,
        x2: 15.5,
        z2: 2.0,
        controlledByGroup: 'vault_alpha',
        moveOffset: { x: 0, z: 2.4 },
        moveSpeed: 1.35,
        movePhase: 0.8,
      },
      // Interlocking Vault Outer Barrier (disabled by LOCK A)
      {
        id: 'l5_vault_outer',
        x1: -1.4,
        z1: -4.3,
        x2: 1.4,
        z2: -4.3,
        controlledByGroup: 'vault_alpha',
      },
      // Interlocking Vault Inner Barrier (disabled by LOCK B)
      {
        id: 'l5_vault_inner',
        x1: -1.4,
        z1: -5.4,
        x2: 1.4,
        z2: -5.4,
        controlledByGroup: 'vault_beta',
      },
    ],
    doors: [
      {
        id: 'd5_vault',
        x: 0.0,
        z: -4.85,
        w: 2.8,
        d: 0.42,
        controlledByGroup: 'vault_beta',
        openOnDiamond: true,
      },
    ],
    guards: [
      {
        id: 'g5_west',
        waypoints: [
          { x: -7.5, z: 5.0 },
          { x: -7.5, z: -5.5 },
        ],
        speed: 2.7,
        visionRange: 5.8,
        visionHalfAngle: 0.40,
        pauseAtWaypoint: 0.75,
      },
      {
        id: 'g5_east',
        waypoints: [
          { x: 7.5, z: -5.5 },
          { x: 7.5, z: 5.0 },
        ],
        speed: 2.7,
        visionRange: 5.8,
        visionHalfAngle: 0.40,
        pauseAtWaypoint: 0.75,
      },
    ],
    cameras: [
      {
        id: 'c5_west_wing',
        x: -15.65,
        z: -5.6,
        baseAngle: Math.PI / 2,
        sweepArc: 0.56,
        sweepSpeed: 1.15,
        phase: 0.2,
        range: 6.8,
        fovHalfAngle: 0.27,
      },
      {
        id: 'c5_east_wing',
        x: 15.65,
        z: -5.6,
        baseAngle: -Math.PI / 2,
        sweepArc: 0.56,
        sweepSpeed: 1.15,
        phase: Math.PI + 0.2,
        range: 6.8,
        fovHalfAngle: 0.27,
      },
      {
        id: 'c5_vault_front',
        x: 0.0,
        z: -3.88,
        baseAngle: 0,
        sweepArc: 0.68,
        sweepSpeed: 0.95,
        phase: 0.6,
        range: 6.2,
        fovHalfAngle: 0.27,
      },
    ],
    terminals: [
      {
        id: 't5_nexus',
        x: -12.6,
        z: 1.2,
        radius: 1.65,
        hackDuration: 1.2,
        disableDuration: 8.5,
        targetLaserIds: ['l5_cross_v1'],
        targetCameraIds: ['c5_vault_front'],
        label: 'CROSSFIRE HACK',
      },
    ],
  },
];

export const LASER_VAULT_LEVEL: LevelDef = {
  index: 55,
  code: 'FLOOR 56',
  name: 'LASER VAULT',
  subtitle: 'Thread alternating laser grids, moving security barriers, and hackable cameras with synchronized ghosts.',
  sector: 5,
  difficulty: 5,
  parLoops: 4,
  maxGhosts: 5,
  width: 34,
  depth: 24,
  spawn: { x: -13.5, z: 8.5 },
  diamond: { x: 0.0, z: -8.2 },
  exit: { x: 13.5, z: 8.5 },
  exitRadius: 2.5,
  walls: [
    // Fortified northern diamond vault sanctum
    { x: -4.6, z: -8.0, w: 0.7, d: 6.8 },
    { x: 4.6, z: -8.0, w: 0.7, d: 6.8 },
    { x: -3.1, z: -4.6, w: 3.0, d: 0.7 },
    { x: 3.1, z: -4.6, w: 3.0, d: 0.7 },
    // West approach & east escape gallery partitions
    { x: -9.8, z: 2.2, w: 0.7, d: 7.4 },
    { x: 9.8, z: 2.2, w: 0.7, d: 7.4 },
    // Upper wing security dividers
    { x: -12.0, z: -3.5, w: 5.2, d: 0.7 },
    { x: 12.0, z: -3.5, w: 5.2, d: 0.7 },
  ],
  pillars: [
    { x: -6.2, z: 5.8 },
    { x: 6.2, z: 5.8 },
    { x: -6.2, z: -1.6 },
    { x: 6.2, z: -1.6 },
    { x: 0.0, z: 4.6 },
  ],
  plates: [
    {
      id: 'p56_grid',
      x: 0.0,
      z: 8.4,
      radius: 1.3,
      color: '#34d399',
      groupId: 'laser_matrix',
      label: 'GRID SYNC',
    },
    {
      id: 'p56_west',
      x: -13.6,
      z: -8.0,
      radius: 1.25,
      color: '#22d3ee',
      groupId: 'vault_seal_a',
      label: 'VAULT A',
    },
    {
      id: 'p56_east',
      x: 13.6,
      z: -8.0,
      radius: 1.25,
      color: '#a78bfa',
      groupId: 'vault_seal_b',
      label: 'VAULT B',
    },
  ],
  lasers: [
    // Intricate alternating pulsing laser grid in the central vault atrium (disabled by GRID SYNC plate)
    {
      id: 'lv_pulse_a1',
      x1: -5.4,
      z1: 2.2,
      x2: 5.4,
      z2: 2.2,
      controlledByGroup: 'laser_matrix',
      pulsePeriod: 4.0,
      pulseDuty: 0.5,
      pulsePhase: 0.0,
    },
    {
      id: 'lv_pulse_b1',
      x1: -5.4,
      z1: -0.4,
      x2: 5.4,
      z2: -0.4,
      controlledByGroup: 'laser_matrix',
      pulsePeriod: 4.0,
      pulseDuty: 0.5,
      pulsePhase: 2.0,
    },
    {
      id: 'lv_pulse_a2',
      x1: -2.4,
      z1: -2.8,
      x2: -2.4,
      z2: 3.8,
      controlledByGroup: 'laser_matrix',
      pulsePeriod: 4.0,
      pulseDuty: 0.5,
      pulsePhase: 0.0,
    },
    {
      id: 'lv_pulse_b2',
      x1: 2.4,
      z1: -2.8,
      x2: 2.4,
      z2: 3.8,
      controlledByGroup: 'laser_matrix',
      pulsePeriod: 4.0,
      pulseDuty: 0.5,
      pulsePhase: 2.0,
    },
    // Moving Security Energy Barriers (sliding/oscillating holographic barriers)
    {
      id: 'lv_barrier_center',
      x1: 0.0,
      z1: -3.2,
      x2: 0.0,
      z2: 3.6,
      controlledByGroup: '',
      moveOffset: { x: 4.6, z: 0 },
      moveSpeed: 1.05,
      movePhase: 0,
      isBarrier: true,
    },
    {
      id: 'lv_barrier_west',
      x1: -15.8,
      z1: 2.0,
      x2: -10.3,
      z2: 2.0,
      controlledByGroup: '',
      moveOffset: { x: 0, z: 2.8 },
      moveSpeed: 1.25,
      movePhase: 0.5,
      isBarrier: true,
    },
    {
      id: 'lv_barrier_east',
      x1: 10.3,
      z1: 2.0,
      x2: 15.8,
      z2: 2.0,
      controlledByGroup: 'vault_seal_a',
      moveOffset: { x: 0, z: 2.8 },
      moveSpeed: 1.25,
      movePhase: Math.PI + 0.5,
      isBarrier: true,
    },
    // Interlocking Vault Entrance Energy Barrier & Inner Laser Lock
    {
      id: 'lv_vault_outer',
      x1: -1.5,
      z1: -4.6,
      x2: 1.5,
      z2: -4.6,
      controlledByGroup: 'vault_seal_a',
      isBarrier: true,
    },
    {
      id: 'lv_vault_inner',
      x1: -1.5,
      z1: -5.8,
      x2: 1.5,
      z2: -5.8,
      controlledByGroup: 'vault_seal_b',
    },
  ],
  doors: [
    {
      id: 'd56_vault',
      x: 0.0,
      z: -5.2,
      w: 3.0,
      d: 0.44,
      controlledByGroup: 'vault_seal_b',
      openOnDiamond: true,
    },
  ],
  guards: [
    {
      id: 'g56_west',
      waypoints: [
        { x: -7.6, z: 5.2 },
        { x: -7.6, z: -5.8 },
      ],
      speed: 2.75,
      visionRange: 6.0,
      visionHalfAngle: 0.41,
      pauseAtWaypoint: 0.75,
    },
    {
      id: 'g56_east',
      waypoints: [
        { x: 7.6, z: -5.8 },
        { x: 7.6, z: 5.2 },
      ],
      speed: 2.75,
      visionRange: 6.0,
      visionHalfAngle: 0.41,
      pauseAtWaypoint: 0.75,
    },
  ],
  cameras: [
    {
      id: 'c56_vault',
      x: 0.0,
      z: -4.15,
      baseAngle: 0,
      sweepArc: 0.66,
      sweepSpeed: 1.0,
      phase: 0.4,
      range: 6.6,
      fovHalfAngle: 0.27,
    },
    {
      id: 'c56_west',
      x: -16.6,
      z: -6.0,
      baseAngle: Math.PI / 2,
      sweepArc: 0.56,
      sweepSpeed: 1.15,
      phase: 0.1,
      range: 7.0,
      fovHalfAngle: 0.27,
    },
    {
      id: 'c56_east',
      x: 16.6,
      z: -6.0,
      baseAngle: -Math.PI / 2,
      sweepArc: 0.56,
      sweepSpeed: 1.15,
      phase: Math.PI + 0.1,
      range: 7.0,
      fovHalfAngle: 0.27,
    },
  ],
  terminals: [
    {
      id: 't56_barrier',
      x: -12.6,
      z: -0.6,
      radius: 1.65,
      hackDuration: 1.2,
      disableDuration: 9.0,
      targetLaserIds: ['lv_barrier_center'],
      targetCameraIds: ['c56_vault'],
      label: 'BARRIER OVERRIDE',
    },
  ],
};

export const LASER_VAULT_INDEX = 55;

export interface LaserVaultDifficultyMeta {
  id: 'standard' | 'elite' | 'hardcore';
  label: string;
  shortLabel: string;
  accentCss: string;
  summary: string;
}

export const LASER_VAULT_DIFFICULTIES: LaserVaultDifficultyMeta[] = [
  {
    id: 'standard',
    label: 'STANDARD',
    shortLabel: 'STD',
    accentCss: '#22d3ee',
    summary: 'Baseline alternating laser grid, barriers & patrols.',
  },
  {
    id: 'elite',
    label: 'ELITE',
    shortLabel: 'ELITE',
    accentCss: '#f59e0b',
    summary: 'Tighter patrol timings, dual-layer faster laser grid & high-speed barriers.',
  },
  {
    id: 'hardcore',
    label: 'HARDCORE',
    shortLabel: 'HARDCORE',
    accentCss: '#f43f5e',
    summary: 'Relentless patrols + 3rd sentinel, overlapping security grids, rapid cameras & strict detection.',
  },
];

export function getLaserVaultLevel(difficulty: 'standard' | 'elite' | 'hardcore'): LevelDef {
  if (difficulty === 'standard') {
    return LASER_VAULT_LEVEL;
  }

  const base: LevelDef = structuredClone(LASER_VAULT_LEVEL);

  if (difficulty === 'elite') {
    base.name = 'LASER VAULT [ELITE]';
    base.subtitle =
      'ELITE: Faster patrols with tighter waypoint pauses, dual-layered cycling laser grids, and accelerated barriers.';
    base.parLoops = 4;

    // Tighter guard patrol timings & sharper awareness
    for (const g of base.guards) {
      g.speed = Math.round(g.speed * 1.29 * 100) / 100; // 2.75 -> 3.55
      g.pauseAtWaypoint = 0.36;
      g.visionRange = 6.45;
      g.visionHalfAngle = 0.43;
    }

    // Faster-cycling base pulsing grid & faster moving barriers
    for (const l of base.lasers) {
      if (l.pulsePeriod) {
        const phaseFrac = (l.pulsePhase ?? 0) / l.pulsePeriod;
        l.pulsePeriod = 2.8;
        l.pulseDuty = 0.56;
        l.pulsePhase = Math.round(phaseFrac * l.pulsePeriod * 100) / 100;
      }
      if (l.moveSpeed) {
        l.moveSpeed = Math.round(l.moveSpeed * 1.38 * 100) / 100;
      }
    }

    // Multi-layered second pulsing security grid in the central atrium
    base.lasers.push(
      {
        id: 'lv_elite_layer_h',
        x1: -5.4,
        z1: 0.9,
        x2: 5.4,
        z2: 0.9,
        controlledByGroup: 'laser_matrix',
        pulsePeriod: 2.8,
        pulseDuty: 0.52,
        pulsePhase: 0.7,
      },
      {
        id: 'lv_elite_layer_v',
        x1: 0.0,
        z1: -2.8,
        x2: 0.0,
        z2: 3.8,
        controlledByGroup: 'laser_matrix',
        pulsePeriod: 2.8,
        pulseDuty: 0.52,
        pulsePhase: 2.1,
      }
    );

    // Faster camera sweeps
    for (const c of base.cameras) {
      c.sweepSpeed = Math.round(c.sweepSpeed * 1.24 * 100) / 100;
      c.range = Math.round((c.range + 0.25) * 100) / 100;
    }

    return base;
  }

  // HARDCORE variant
  base.name = 'LASER VAULT [HARDCORE]';
  base.subtitle =
    'HARDCORE: Relentless patrols + apex sentinel, overlapping multi-layered laser grids, rapid cameras & strict detection.';
  base.parLoops = 5;

  for (const g of base.guards) {
    g.speed = Math.round(g.speed * 1.52 * 100) / 100; // 2.75 -> 4.18
    g.pauseAtWaypoint = 0.16;
    g.visionRange = 6.9;
    g.visionHalfAngle = 0.46;
  }

  // Add a 3rd high-alert sentinel patrolling across the north vault approach
  base.guards.push({
    id: 'g56_hardcore_north',
    waypoints: [
      { x: -5.4, z: -2.6 },
      { x: 5.4, z: -2.6 },
    ],
    speed: 3.7,
    visionRange: 6.5,
    visionHalfAngle: 0.45,
    pauseAtWaypoint: 0.2,
  });

  // Rapid cycling primary grid + high-speed barriers
  for (const l of base.lasers) {
    if (l.pulsePeriod) {
      const phaseFrac = (l.pulsePhase ?? 0) / l.pulsePeriod;
      l.pulsePeriod = 2.2;
      l.pulseDuty = 0.62;
      l.pulsePhase = Math.round(phaseFrac * l.pulsePeriod * 100) / 100;
    }
    if (l.moveSpeed) {
      l.moveSpeed = Math.round(l.moveSpeed * 1.65 * 100) / 100;
    }
  }

  // Overlapping multi-layered security grids (atrium cross-layer + flank wing pulse gates)
  base.lasers.push(
    {
      id: 'lv_hc_layer_h',
      x1: -5.4,
      z1: 0.9,
      x2: 5.4,
      z2: 0.9,
      controlledByGroup: 'laser_matrix',
      pulsePeriod: 2.2,
      pulseDuty: 0.58,
      pulsePhase: 0.55,
    },
    {
      id: 'lv_hc_layer_v',
      x1: 0.0,
      z1: -2.8,
      x2: 0.0,
      z2: 3.8,
      controlledByGroup: 'laser_matrix',
      pulsePeriod: 2.2,
      pulseDuty: 0.58,
      pulsePhase: 1.65,
    },
    {
      id: 'lv_hc_west_flank',
      x1: -15.8,
      z1: -5.6,
      x2: -10.2,
      z2: -5.6,
      controlledByGroup: 'vault_seal_a',
      pulsePeriod: 2.6,
      pulseDuty: 0.55,
      pulsePhase: 0.4,
    },
    {
      id: 'lv_hc_east_flank',
      x1: 10.2,
      z1: -5.6,
      x2: 15.8,
      z2: -5.6,
      controlledByGroup: 'vault_seal_b',
      pulsePeriod: 2.6,
      pulseDuty: 0.55,
      pulsePhase: 1.7,
    }
  );

  // Rapid camera sweeps & wider detection cones
  for (const c of base.cameras) {
    c.sweepSpeed = Math.round(c.sweepSpeed * 1.48 * 100) / 100;
    c.range = Math.round((c.range + 0.5) * 100) / 100;
    c.fovHalfAngle = 0.30;
  }

  return base;
}

export const LEVELS: LevelDef[] = [
  ...HANDCRAFTED_LEVELS.map((lvl) => ({
    ...lvl,
    sector: 0,
    difficulty: 1,
  })),
  ...generateProgressiveLevels(),
  LASER_VAULT_LEVEL,
];

