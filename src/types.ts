export type ScreenMode = 'title' | 'playing' | 'victory' | 'level_editor';

export type EditorTool =
  | 'wall'
  | 'pillar'
  | 'guard'
  | 'laser'
  | 'camera'
  | 'plate'
  | 'door'
  | 'terminal'
  | 'spawn'
  | 'diamond'
  | 'exit'
  | 'erase';

export type GuardPatrolPreset = 'patrol_h' | 'patrol_v' | 'stationary' | 'waypoint';

export interface CustomLevelEntry {
  id: string;
  name: string;
  updatedAt: number;
  level: LevelDef;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface WallDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
}

export interface PillarDef {
  x: number;
  z: number;
}

export interface PlateDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  /** Group ID shared by dual plates; all plates with same groupId must be held simultaneously */
  groupId: string;
  label?: string;
}

export interface LaserDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Disabled when all plates matching this groupId are pressed; empty string means always active */
  controlledByGroup: string;
  /** Optional oscillation displacement vector for moving crossfire lasers */
  moveOffset?: Vec2;
  /** Oscillation angular speed in radians per second */
  moveSpeed?: number;
  /** Initial oscillation phase in radians */
  movePhase?: number;
  /** Optional pulsing cycle period in seconds (e.g., 4.0s) for alternating laser grids */
  pulsePeriod?: number;
  /** Fraction of pulsePeriod the laser is ON (0..1, defaults to 0.5) */
  pulseDuty?: number;
  /** Phase offset in seconds for alternating laser grid timing */
  pulsePhase?: number;
  /** True for moving security energy barriers (holographic barrier wall between moving emitters) */
  isBarrier?: boolean;
}

export interface SecurityCameraDef {
  id: string;
  x: number;
  z: number;
  /** Mount height above floor (defaults to 2.55) */
  y?: number;
  /** Center yaw angle in radians (atan2(dx, dz): 0 = +Z south, PI = -Z north) */
  baseAngle: number;
  /** Half sweep arc in radians */
  sweepArc: number;
  /** Sweep frequency in radians/sec */
  sweepSpeed: number;
  /** Initial sweep phase in radians */
  phase?: number;
  /** Ground sweep detection range */
  range: number;
  /** Beam cone half-angle in radians */
  fovHalfAngle: number;
  /** Optional pressure plate group that powers down the camera while held */
  controlledByGroup?: string;
}

export interface DoorDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  /** Opens when all plates matching this groupId are pressed (or when diamond is grabbed if openOnDiamond) */
  controlledByGroup: string;
  openOnDiamond?: boolean;
}

export interface GuardDef {
  id: string;
  waypoints: Vec2[];
  speed: number;
  visionRange: number;
  visionHalfAngle: number; // radians
  pauseAtWaypoint?: number;
}

export interface TerminalDef {
  id: string;
  x: number;
  z: number;
  /** Interaction range in world units (defaults to 1.65) */
  radius?: number;
  /** Seconds required to hack the terminal (defaults to 1.2) */
  hackDuration?: number;
  /** Seconds linked security stays disabled after agent leaves (defaults to 8.0) */
  disableDuration?: number;
  /** IDs of lasers disabled when this terminal is hacked */
  targetLaserIds?: string[];
  /** IDs of security cameras disabled when this terminal is hacked */
  targetCameraIds?: string[];
  label?: string;
}

export type HeistRank = 'S' | 'A' | 'B';

export interface SectorInfo {
  id: number;
  name: string;
  rangeLabel: string;
  startIdx: number;
  endIdx: number;
  accentHex: number;
  accentCss: string;
}

export interface LevelDef {
  index: number;
  code: string;
  name: string;
  subtitle: string;
  sector?: number;
  difficulty?: number; // 1..5 threat tier
  parLoops: number;
  maxGhosts: number;
  width: number;
  depth: number;
  spawn: Vec2;
  diamond: Vec2;
  exit: Vec2;
  exitRadius: number;
  walls: WallDef[];
  pillars: PillarDef[];
  plates: PlateDef[];
  lasers: LaserDef[];
  doors: DoorDef[];
  guards: GuardDef[];
  cameras: SecurityCameraDef[];
  terminals?: TerminalDef[];
}

export type GadgetId = 'emp_mine' | 'smoke_bomb' | 'glass_cutter' | 'hacker_tool';

export type CloneGadgetId = 'clone_decoy' | 'clone_tripwire';

export type HackerUpgradeId = 'radio_corruptor' | 'patrol_reverser';

export type LaserVaultDifficulty = 'standard' | 'elite' | 'hardcore';

export interface LaserVaultVariantRecord {
  bestLoops: number;
  bestTime: number;
}

export interface TimelineFrame {
  x: number;
  z: number;
  rotY: number;
  speed: number;
  crouching: boolean;
  pinged: boolean;
  holoDeployed?: { x: number; z: number; rotY: number } | null;
  empDeployed?: { x: number; z: number } | null;
  smokeDeployed?: { x: number; z: number } | null;
  cutterUsed?: { x: number; z: number; rotY: number } | null;
  hackerUsed?: { x: number; z: number } | null;
  cloneDecoyUsed?: { x: number; z: number } | null;
  tripwireDeployed?: { x: number; z: number; rotY: number } | null;
}

export interface GhostRecording {
  id: number;
  colorHex: number;
  colorCss: string;
  frames: TimelineFrame[];
  isCoop?: boolean;
  coopName?: string;
}

export type GraphicsQuality = 'ultra' | 'high';

export interface MasterModifiers {
  zeroGadgets: boolean;
  tightLoop: boolean;
  doubleGuardSpeed: boolean;
}

export type MasterPresetId = 'purist' | 'chrono_blitz' | 'apex_patrol' | 'iron_master';

export interface MasterVictoryInfo {
  modifiers: MasterModifiers;
  multiplier: number;
  score: number;
  tierLabel: string;
  activeCount: number;
}

export interface SaveData {
  schemaVersion: number;
  currentLevel: number;
  unlockedLevel: number;
  bestLoops: Record<number, number>;
  bestTimes: Record<number, number>;
  muted: boolean;
  pulseEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  equippedOutfit: string;
  equippedTrail: string;
  equippedGadgets: GadgetId[];
  equippedCloneGadgets: CloneGadgetId[];
  equippedHackerUpgrades: HackerUpgradeId[];
  bestEndlessStreak: number;
  bestVaultDepth: number;
  masterClears: Record<number, number>;
  laserVaultRecords: Partial<Record<LaserVaultDifficulty, LaserVaultVariantRecord>>;
}

export interface GameStateSnapshot {
  screen: ScreenMode;
  levelIndex: number;
  totalLevels: number;
  levelName: string;
  levelCode: string;
  isEndless: boolean;
  isVaultHeist: boolean;
  isCustomLevel: boolean;
  levelEditorOpen: boolean;
  endlessFloor: number;
  endlessStreak: number;
  bestEndlessStreak: number;
  vaultDepth: number;
  vaultStreak: number;
  bestVaultDepth: number;
  equippedOutfit: string;
  equippedTrail: string;
  equippedGadgets: GadgetId[];
  equippedCloneGadgets: CloneGadgetId[];
  equippedHackerUpgrades: HackerUpgradeId[];
  laserVaultDifficulty: LaserVaultDifficulty;
  sRankCount: number;
  loopNumber: number;
  loopDuration: number;
  masterModeActive: boolean;
  masterModifiers: MasterModifiers;
  masterMultiplier: number;
  masterModalOpen: boolean;
  ghostCount: number;
  coopGhostCount: number;
  recordingCoopGhost: boolean;
  recordingCoopName: string;
  cameraCount: number;
  terminalCount: number;
  hackedTerminalCount: number;
  timeRemaining: number;
  diamondGrabbed: boolean;
  agentsInExit: number;
  totalAgents: number;
  score: number;
  lives: number;
  rewindIntensity: number;
  dangerLevel: number;
  hologramCharges: number;
  hologramMaxCharges: number;
  hologramCooldown: number;
  activeHolograms: number;
  empCharges: number;
  empMaxCharges: number;
  empCooldown: number;
  activeEmpMines: number;
  smokeCharges: number;
  smokeMaxCharges: number;
  smokeCooldown: number;
  activeSmokeClouds: number;
  cutterCharges: number;
  cutterMaxCharges: number;
  cutterCooldown: number;
  activeCutterBeams: number;
  hackerCharges: number;
  hackerMaxCharges: number;
  hackerCooldown: number;
  hackedCameraCount: number;
  corruptedGuardCount: number;
  reversedGuardCount: number;
  tripwireCharges: number;
  tripwireMaxCharges: number;
  tripwireCooldown: number;
  activeTripwires: number;
  activeCloneDecoys: number;
  slowedGuardCount: number;
  victoryCinematic: boolean;
  graphicsQuality: GraphicsQuality;
  ghostEditorOpen: boolean;
  activeShockwaves: number;
  activeLaserRefractions: number;
  activeElectricSparks: number;
  activeSynergies: string[];
  coopLobbyOpen: boolean;
  communityHubOpen: boolean;
  staggeredGuardCount: number;
  guardThreat: number;
  securityDetection: number;
  heartbeatBpm: number;
  musicUrgency: number;
  musicBpm: number;
  sirenIntensity: number;
  sirenFreqHz: number;
  player: { x: number; y: number; z: number; crouching: boolean };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startLevel(index?: number): void;
  setLaserVaultDifficulty(difficulty: LaserVaultDifficulty): void;
  startEndless(seed?: number): void;
  startVaultHeist(seed?: number): void;
  openMasterModal(): void;
  openMasterLeaderboard(): void;
  startMasterHeist(modifiers?: Partial<MasterModifiers>, levelIndex?: number): void;
  setMasterModifiers(modifiers: Partial<MasterModifiers>): void;
  openLevelEditor(): void;
  closeLevelEditor(): void;
  testCustomLevel(): void;
  openCoopLobby(): void;
  openCommunityHub(): void;
  playCommunityFloor(floorId: string): boolean;
  triggerLaserVfxAt(x: number, z: number, colorHex?: number): void;
  nextLoop(): void;
  undoGhost(): void;
  deployHologram(): boolean;
  deployEmpMine(): boolean;
  deploySmokeBomb(): boolean;
  useGlassCutter(): boolean;
  useHackerTool(): boolean;
  deployCloneDecoy(): boolean;
  deployCloneTripwire(): boolean;
  toggleGadgetEquip(gadgetId: GadgetId): boolean;
  toggleCloneGadget(gadgetId: CloneGadgetId): boolean;
  toggleHackerUpgrade(upgradeId: HackerUpgradeId): boolean;
  exportGhostCode(ghostIndex?: number): string | null;
  importCoopGhostCode(code: string): boolean;
  startCoopRecording(callsign?: string): boolean;
  removeCoopGhost(ghostId: number): boolean;
  openGhostEditor(ghostIndex?: number): boolean;
  closeGhostEditor(apply?: boolean): void;
  equipOutfit(outfitId: string): boolean;
  equipTrail(trailId: string): boolean;
  setGraphicsQuality(quality: GraphicsQuality): void;
  movePlayerTo(x: number, z: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?: (
          callback: (reason: string) => Record<string, unknown> | unknown | void,
          options?: { intervalMs?: number; key?: string }
        ) => () => void;
      };
      gamepad?: {
        setControls(controls: unknown): void;
      };
    };
  }
}
