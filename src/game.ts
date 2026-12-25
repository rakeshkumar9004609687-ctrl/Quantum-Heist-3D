import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  LEVELS,
  GHOST_PALETTE,
  SECTORS,
  getSectorForLevel,
  generateEndlessLevel,
  generateVaultHeistLevel,
  LASER_VAULT_INDEX,
  getLaserVaultLevel,
} from './levels';
import {
  countTotalSRanks,
  getNewlyUnlockedCosmetics,
  getOutfitById,
  getTrailById,
  isOutfitUnlocked,
  isTrailUnlocked,
} from './cosmetics';
import {
  CLONE_GADGETS,
  GADGETS,
  HACKER_UPGRADES,
  countClearedFloors,
  getCloneGadgetById,
  getGadgetById,
  getHackerUpgradeById,
  getNewlyUnlockedCloneGadgets,
  getNewlyUnlockedGadgets,
  getNewlyUnlockedHackerUpgrades,
  isCloneGadgetUnlocked,
  isGadgetUnlocked,
  isHackerUpgradeUnlocked,
} from './gadgets';
import {
  COOP_GHOST_PALETTE,
  MAX_COOP_GHOSTS,
  createTacticalPresetGhost,
  decodeGhostCode,
  encodeGhostCode,
  evaluateLoadoutSynergies,
  sanitizeCallsign,
} from './coopGhosts';
import {
  CommunityUserState,
  decodeCommunityFloorCode,
  encodeCommunityFloorCode,
  estimateFloorDifficulty,
  getAllCommunityFloors,
  inferFloorTags,
  loadCommunityState,
  loadCommunityStateSync,
  persistCommunityState,
} from './communityHub';
import {
  MasterLeaderboardState,
  loadMasterLeaderboard,
  loadMasterLeaderboardSync,
  persistMasterLeaderboard,
  recordMasterHeistRun,
  sanitizeCallsign as sanitizeLeaderboardCallsign,
} from './masterLeaderboard';
import {
  CloneGadgetId,
  CustomLevelEntry,
  DoorDef,
  EditorTool,
  GadgetId,
  GameStateSnapshot,
  GhostRecording,
  GraphicsQuality,
  GuardDef,
  GuardPatrolPreset,
  HackerUpgradeId,
  LaserDef,
  LaserVaultDifficulty,
  LevelDef,
  MasterModifiers,
  MasterPresetId,
  MasterVictoryInfo,
  PlateDef,
  SaveData,
  ScreenMode,
  SecurityCameraDef,
  TerminalDef,
  TimelineFrame,
  Vec2,
} from './types';
import { AudioManager } from './audio';
import {
  animateCharacterRig,
  applyOutfitToRig,
  blendGhostColor,
  CharacterJoints,
  createCharacterRig,
  loadAllModels,
  LoadedModels,
  triggerRigCelebration,
} from './rig';
import {
  GameUI,
  computeHeistRank,
  computeMasterMultiplierFromMods,
  getMasterTierLabelFromMods,
} from './ui';
import { DEFAULT_SAVE, loadSaveData, persistSaveData, registerAutoSave } from './platform';
import { cloneLevelDef, loadCustomLevels, persistCustomLevels } from './customLevels';
import {
  REWARD_ID_GADGET_RECHARGE,
  computeHeistScore,
  flushPlayablesCloudSave,
  getSystemAudioEnabled,
  initPlayablesCloudStore,
  initPlayablesLanguage,
  installGlobalPlayablesHealthHandlers,
  isInPlayablesEnv,
  logPlayablesError,
  maybeShowInterstitialAd,
  noteFloorClearedForAds,
  notifyFirstFrameReady,
  notifyGameReady,
  requestRewardedAd,
  sendPlayablesScore,
  subscribeAudioEnabledChange,
  subscribePlayablesPause,
  subscribePlayablesResume,
} from './ytPlayables';
import { LevelEditorController } from './levelEditor';
import {
  QuantumRewindShader,
  UltraClarityShader,
  createSoftGlowTexture,
  createHoloFlareTexture,
  createHoloDistortionFlareMaterial,
  createVolumetricConeMaterial,
  createVisionFanMaterial,
  createMuseumEnvironment,
  createBrushedMetalMicroMaps,
  createRewindShockwaveMaterial,
  createLaserRefractionRingMaterial,
} from './shaders';

const LOOP_DURATION = 20.0;
const FIXED_DT = 1 / 60;
const PLAYER_SPEED = 6.6;
const SNEAK_SPEED = 3.7;
const PLAYER_RADIUS = 0.44;
const JOYSTICK_MAX_RADIUS = 48;

const HOLO_MAX_CHARGES = 2;
const HOLO_DURATION = 5.5;
const HOLO_COOLDOWN = 6.5;
const HOLO_GUARD_RANGE = 11.0;
const HOLO_CAM_EXTRA_RANGE = 2.8;
const VICTORY_CINEMATIC_DURATION = 2.2;
const VICTORY_SLOWMO_SCALE = 0.35;

const EMP_MAX_CHARGES = 2;
const EMP_COOLDOWN = 2.5;
const EMP_ARM_TIME = 0.6;
const EMP_RADIUS = 5.4;
const EMP_DISABLE_DURATION = 5.5;
const EMP_STUN_DURATION = 5.0;

const SMOKE_MAX_CHARGES = 2;
const SMOKE_COOLDOWN = 2.5;
const SMOKE_RADIUS = 2.65;
const SMOKE_DURATION = 6.0;

const CUTTER_MAX_CHARGES = 2;
const CUTTER_COOLDOWN = 2.5;
const CUTTER_RANGE = 4.2;
const CUTTER_BYPASS_DURATION = 6.5;
const CUTTER_BEAM_DURATION = 0.85;

const HACKER_MAX_CHARGES = 2;
const HACKER_COOLDOWN = 2.5;
const HACKER_RANGE = 7.5;
const HACKER_LOOP_DURATION = 8.0;
const HACKER_BEAM_DURATION = 0.72;
const HACKER_RADIO_RANGE = 8.5;
const HACKER_RADIO_DURATION = 6.0;
const HACKER_RADIO_DETECT_DELAY = 0.65;
const HACKER_REVERSE_RANGE = 9.0;
const HACKER_REVERSE_DURATION = 6.5;

const SHOCKWAVE_MAX_RADIUS = 15.0;
const SHOCKWAVE_DURATION = 0.68;
const GUARD_STAGGER_DURATION = 1.45;

interface ColliderRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  isDoor?: boolean;
  doorId?: string;
}

interface PlateRuntime {
  def: PlateDef;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  innerReticle: THREE.Mesh;
  beamColumn: THREE.Mesh;
  pressed: boolean;
  prevPressed: boolean;
}

interface LaserRuntime {
  def: LaserDef;
  group: THREE.Group;
  beamMeshes: THREE.Mesh[];
  emitterCaps: THREE.Mesh[];
  barrierWall?: THREE.Mesh;
  curX1: number;
  curZ1: number;
  curX2: number;
  curZ2: number;
  active: boolean;
  pulseWarning: boolean;
  sparkTimer: number;
  empDisabledTimer: number;
  cutterDisabledTimer: number;
}

interface SecurityCameraRuntime {
  def: SecurityCameraDef;
  mountY: number;
  headPivot: THREE.Group;
  ledMat: THREE.MeshBasicMaterial;
  volumetricBeam: THREE.Mesh;
  volumetricMat: THREE.ShaderMaterial;
  floorConeMesh: THREE.Mesh;
  floorConeMat: THREE.ShaderMaterial;
  floorEdgeLine: THREE.Line;
  hackedRing: THREE.Mesh;
  hackedLabelSprite: THREE.Sprite;
  currentAngle: number;
  active: boolean;
  lockedHoloId: number | null;
  empDisabledTimer: number;
  hackedTimer: number;
  hackedFrozenAngle: number;
}

interface TerminalTether {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  targetLaserId?: string;
  targetCameraId?: string;
}

interface TerminalRuntime {
  def: TerminalDef;
  group: THREE.Group;
  holoGroup: THREE.Group;
  holoMat: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
  trimMat: THREE.MeshBasicMaterial;
  baseRingMat: THREE.MeshBasicMaterial;
  progressMesh: THREE.Mesh;
  progressMat: THREE.MeshBasicMaterial;
  pointLight: THREE.PointLight;
  tethers: TerminalTether[];
  radius: number;
  hackDuration: number;
  disableDuration: number;
  hackProgress: number;
  hacked: boolean;
  hackedTimer: number;
  lastArcBucket: number;
}

interface DoorRuntime {
  def: DoorDef;
  mesh: THREE.Mesh;
  trimMat: THREE.MeshBasicMaterial;
  openAmount: number;
  isOpen: boolean;
  wasOpen: boolean;
  cutterBypassTimer: number;
}

interface GuardRuntime {
  def: GuardDef;
  rig: CharacterJoints;
  coneMesh: THREE.Mesh;
  coneMat: THREE.ShaderMaterial;
  coneEdgeLine: THREE.Line;
  x: number;
  z: number;
  rotY: number;
  wpIndex: number;
  pauseTimer: number;
  distractTarget: Vec2 | null;
  distractTimer: number;
  investigatingHolo: boolean;
  alertGlow: number;
  knockbackVx: number;
  knockbackVz: number;
  staggerTimer: number;
  staggerMax: number;
  radioCorruptTimer: number;
  patrolReverseTimer: number;
  patrolDir: 1 | -1;
  corruptDetectGrace: number;
  tripwireSlowTimer: number;
}

interface GhostRuntime {
  recording: GhostRecording;
  rig: CharacterJoints;
  x: number;
  z: number;
  rotY: number;
  crouching: boolean;
  hasDiamond: boolean;
  inExit: boolean;
  trailTimer: number;
  coopBeacon?: THREE.Mesh;
  autoDecoyCooldown: number;
  autoTripwireCooldown: number;
}

interface CloneTripwireRuntime {
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  cx: number;
  cz: number;
  age: number;
  maxAge: number;
  triggered: boolean;
  colorHex: number;
}

interface CloneDecoyPulseRuntime {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  age: number;
  maxAge: number;
  colorHex: number;
}

interface HologramDecoyRuntime {
  id: number;
  rig: CharacterJoints;
  x: number;
  z: number;
  rotY: number;
  age: number;
  maxAge: number;
  colorHex: number;
  outerRing: THREE.Mesh;
  beamCone: THREE.Mesh;
  pointLight: THREE.PointLight;
  pulseTimer: number;
}

interface EmpMineRuntime {
  group: THREE.Group;
  ledMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  x: number;
  z: number;
  age: number;
  armTime: number;
  detonated: boolean;
  pulseAge: number;
  pulseMaxAge: number;
  pulseSphere: THREE.Mesh | null;
  pulseRing: THREE.Mesh | null;
  colorHex: number;
}

interface SmokeCloudRuntime {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  puffs: { sprite: THREE.Sprite; ox: number; oy: number; oz: number; phase: number; baseScale: number }[];
  floorRing: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  age: number;
  maxAge: number;
  colorHex: number;
  particleTimer: number;
}

interface GlassCutterBeamRuntime {
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  impactMesh: THREE.Mesh;
  tx: number;
  tz: number;
  age: number;
  maxAge: number;
  sparkTimer: number;
}

interface HackerBeamRuntime {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  age: number;
  maxAge: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface GlowMoteParticle {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface PingRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface HoloScanlineParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  vy: number;
  jitterAmp: number;
  jitterFreq: number;
  phase: number;
  life: number;
  maxLife: number;
  spinSpeed: number;
}

interface HoloRingBurst {
  mesh: THREE.Mesh;
  startY: number;
  endY: number;
  startScale: number;
  endScale: number;
  age: number;
  maxAge: number;
  delay: number;
}

interface HoloDistortionFlare {
  shell: THREE.Mesh;
  shellMat: THREE.ShaderMaterial;
  glint: THREE.Sprite;
  age: number;
  maxAge: number;
}

interface ElectricSparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
}

interface LaserRefractionFlare {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  spinSpeed: number;
}

interface RewindShockwaveRuntime {
  dome: THREE.Mesh;
  domeMat: THREE.ShaderMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
  secondaryRing: THREE.Mesh;
  secondaryRingMat: THREE.MeshBasicMaterial;
  originX: number;
  originZ: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  isAlarm: boolean;
  hitGuardIds: Set<string>;
}

interface EditorWaypointHandle {
  frameIndex: number;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
}

export class QuantumHeistGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private rewindPass: ShaderPass;
  private clarityPass: ShaderPass;
  private envRT: THREE.WebGLRenderTarget;
  private graphicsQuality: GraphicsQuality = 'ultra';
  private timer = new THREE.Timer();
  private dirLight!: THREE.DirectionalLight;

  private models!: LoadedModels;
  private floorTextures!: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
  private wallTextures!: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
  private brushedMetalMaps: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  private softGlowTex: THREE.CanvasTexture;
  private holoFlareTex: THREE.CanvasTexture;

  private levelGroup = new THREE.Group();
  private editorVisualGroup = new THREE.Group();
  private levelEditorGroup = new THREE.Group();
  private dustPoints!: THREE.Points;
  private diamondNode: THREE.Object3D | null = null;
  private diamondLight: THREE.PointLight | null = null;
  private diamondSpotMat: THREE.ShaderMaterial | null = null;
  private diamondInnerSpotMat: THREE.ShaderMaterial | null = null;
  private diamondPrismRing: THREE.Mesh | null = null;
  private diamondRings: THREE.Mesh[] = [];
  private activeFloorMat: THREE.MeshPhysicalMaterial | null = null;
  private activeWallMat: THREE.MeshPhysicalMaterial | null = null;
  private exitRingMesh: THREE.Mesh | null = null;
  private exitInnerRingMesh: THREE.Mesh | null = null;
  private exitCurtainMat: THREE.MeshBasicMaterial | null = null;
  private exitAuraTimer = 0;

  private audio: AudioManager;
  private ui: GameUI;
  private save: SaveData = structuredClone(DEFAULT_SAVE);

  // Game state
  private screen: ScreenMode = 'title';
  private paused = false;
  private systemPaused = false;
  private adInProgress = false;
  private unsubPlayables: (() => void)[] = [];
  private levelIndex = 0;
  private laserVaultDifficulty: LaserVaultDifficulty = 'standard';
  private currentLevel: LevelDef = LEVELS[0];
  private isEndlessMode = false;
  private isVaultHeistMode = false;
  private isCustomLevelMode = false;
  private levelEditor = new LevelEditorController();
  private savedCustomLevels: CustomLevelEntry[] = [];
  private endlessFloor = 1;
  private endlessStreak = 0;
  private endlessRunSeed = 1337;
  private vaultDepth = 1;
  private vaultStreak = 0;
  private vaultRunSeed = 4242;
  private simTime = 0;
  private loopElapsed = 0;
  private tickIndex = 0;
  private accumulator = 0;
  private diamondGrabbed = false;
  private diamondCarrier: 'none' | 'player' | number = 'none';
  private totalLoopsUsed = 1;
  private alarmCooldown = 0;

  // Chromatic aberration rewind shader & shockwave state
  private rewindFxTimer = 0;
  private rewindFxDuration = 0.52;
  private rewindFxMode = 0;
  private shockwaves: RewindShockwaveRuntime[] = [];
  private shockwaveBloomBoost = 0;
  private shockwaveCamShake = 0;

  // Player state
  private playerRig!: CharacterJoints;
  private playerX = 0;
  private playerZ = 0;
  private playerRotY = 0;
  private playerSpeed = 0;
  private playerCrouching = false;
  private playerInExit = false;
  private playerTrailTimer = 0;
  private showcaseTrailTimer = 0;
  private trailPrismIdx = 0;
  private pendingPing = false;
  private pingCooldown = 0;

  // Hologram Decoy Gadget state (per-loop charges + timeline recording)
  private hologramCharges = HOLO_MAX_CHARGES;
  private hologramCooldown = 0;
  private pendingHoloDeploy: { x: number; z: number; rotY: number } | null = null;
  private holograms: HologramDecoyRuntime[] = [];
  private nextHoloId = 1;

  // Quantum Clone Gadgets (replayed & auto-deployed by past ghosts)
  private tripwireCharges = 2;
  private tripwireCooldown = 0;
  private cloneDecoyCooldown = 0;
  private pendingCloneDecoyUse: { x: number; z: number } | null = null;
  private pendingTripwireDeploy: { x: number; z: number; rotY: number } | null = null;
  private cloneTripwires: CloneTripwireRuntime[] = [];
  private cloneDecoyPulses: CloneDecoyPulseRuntime[] = [];

  // High-Tech Thief Gadgets (EMP Sticky Mine, Decoy Smoke Bomb, Glass-Cutter Laser)
  private empCharges = EMP_MAX_CHARGES;
  private empCooldown = 0;
  private pendingEmpDeploy: { x: number; z: number } | null = null;
  private empMines: EmpMineRuntime[] = [];

  private smokeCharges = SMOKE_MAX_CHARGES;
  private smokeCooldown = 0;
  private pendingSmokeDeploy: { x: number; z: number } | null = null;
  private smokeClouds: SmokeCloudRuntime[] = [];

  private cutterCharges = CUTTER_MAX_CHARGES;
  private cutterCooldown = 0;
  private pendingCutterUse: { x: number; z: number; rotY: number } | null = null;
  private cutterBeams: GlassCutterBeamRuntime[] = [];

  private hackerCharges = HACKER_MAX_CHARGES;
  private hackerCooldown = 0;
  private pendingHackerUse: { x: number; z: number } | null = null;
  private hackerBeams: HackerBeamRuntime[] = [];
  private hackedLabelTexture: THREE.CanvasTexture | null = null;

  // Asynchronous Co-Op Ghosts (Local Pass-and-Play & Shareable Codes)
  private recordingCoopGhost = false;
  private recordingCoopName = 'ALLY 1';
  private nextGhostId = 1;

  // Adaptive stealth music danger level (0..1), guard heartbeat threat (0..1), and security detection meter (0..1)
  private currentDangerLevel = 0;
  private currentGuardThreat = 0;
  private securityDetection = 0;

  // Ghost Playback Editor state
  private ghostEditorOpen = false;
  private editorWorkingCopy: GhostRecording[] = [];
  private editorSelectedIdx = 0;
  private editorTime = 0;
  private editorPlaying = false;
  private editorWaypoints: EditorWaypointHandle[] = [];
  private editorDraggingWpIdx: number | null = null;
  private editorDragPointerId: number | null = null;
  private editorRaycaster = new THREE.Raycaster();
  private editorFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Master Heist Challenge Mode state
  private masterModeActive = false;
  private masterModifiers: MasterModifiers = {
    zeroGadgets: false,
    tightLoop: true,
    doubleGuardSpeed: false,
  };

  // Smooth camera pan & slow-motion replay on level completion
  private victoryCinematicActive = false;
  private victoryCinematicTimer = 0;
  private victoryBurstTimer = 0;
  private victoryCelebrateReTriggered = false;
  private victoryCamStartPos = new THREE.Vector3();
  private victoryCamStartLook = new THREE.Vector3();
  private victoryCamFocus = new THREE.Vector3();
  private victoryOrbitStartAngle = -0.35;
  private victoryPendingStats: {
    loopsUsed: number;
    clearTimeSec: number;
    isNewBest: boolean;
    endlessInfo?: { streak: number; bestStreak: number };
    vaultInfo?: { depth: number; streak: number; bestDepth: number };
    unlockedNames?: string[];
    masterInfo?: MasterVictoryInfo;
  } | null = null;
  private lastCamLook = new THREE.Vector3(0, 0.3, -0.5);

  // Recordings & Ghosts
  private currentRecording: TimelineFrame[] = [];
  private ghostRecordings: GhostRecording[] = [];
  private ghosts: GhostRuntime[] = [];

  // Level entities
  private colliders: ColliderRect[] = [];
  private plates: PlateRuntime[] = [];
  private lasers: LaserRuntime[] = [];
  private securityCameras: SecurityCameraRuntime[] = [];
  private terminals: TerminalRuntime[] = [];
  private doors: DoorRuntime[] = [];
  private guards: GuardRuntime[] = [];
  private sparks: SparkParticle[] = [];
  private motes: GlowMoteParticle[] = [];
  private pingRings: PingRing[] = [];
  private scanlines: HoloScanlineParticle[] = [];
  private holoRingBursts: HoloRingBurst[] = [];
  private holoDistortionFlares: HoloDistortionFlare[] = [];
  private electricSparks: ElectricSparkParticle[] = [];
  private laserRefractions: LaserRefractionFlare[] = [];
  private laserVfxCooldowns = new Map<string, number>();
  private communityState: CommunityUserState = loadCommunityStateSync();
  private masterLeaderboardState: MasterLeaderboardState = loadMasterLeaderboardSync();
  private diamondShimmerTimer = 0;
  private sparkGeo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
  private electricSparkGeo = new THREE.BoxGeometry(0.034, 0.034, 0.25);
  private refractionPlaneGeo = new THREE.PlaneGeometry(1.6, 1.6);
  private scanlineGeo = new THREE.BoxGeometry(0.42, 0.028, 0.028);
  private diamondTrailGeo = new THREE.OctahedronGeometry(0.095, 0);
  private sparkMatRed = new THREE.MeshBasicMaterial({ color: 0xff5c7a });
  private sparkMatHot = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
  private electricSparkMats = [
    new THREE.MeshBasicMaterial({
      color: 0x38f8ff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    new THREE.MeshBasicMaterial({
      color: 0xff38b8,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    new THREE.MeshBasicMaterial({
      color: 0xffc83d,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  ];

  // Input state
  private keys = new Set<string>();
  private joyActive = false;
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyVecX = 0;
  private joyVecZ = 0;
  private sneakToggled = false;

  // Title showcase bots (3 ghosts + live thief in sync!)
  private showcaseGhosts: { rig: CharacterJoints; phase: number; radiusX: number; radiusZ: number; offsetX: number; offsetZ: number }[] = [];

  private resizeHandler: () => void;
  private rafId = 0;
  private tickFn: ((now: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    const targetDpr = this.computeTargetDpr('ultra');

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040914);
    this.scene.fog = new THREE.FogExp2(0x040914, 0.012);
    this.scene.add(this.levelGroup);
    this.scene.add(this.editorVisualGroup);
    this.scene.add(this.levelEditorGroup);

    // Custom dark-architectural Museum IBL environment (crisp reflections without white-box glare)
    this.envRT = createMuseumEnvironment(this.renderer);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 1.08;

    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.brushedMetalMaps = createBrushedMetalMicroMaps(maxAniso);
    this.softGlowTex = createSoftGlowTexture();
    this.holoFlareTex = createHoloFlareTexture();

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 140);
    this.camera.position.set(0, 16, 15);
    this.camera.lookAt(0, 0, 0);

    // Unified 4x MSAA HDR post-processing pipeline:
    // Render -> Selective Neon Bloom -> Quantum Rewind Glitch -> Tone-Mapped Output -> CAS Ultra Clarity
    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(w * targetDpr)),
      Math.max(1, Math.floor(h * targetDpr)),
      {
        type: THREE.HalfFloatType,
        samples: 4,
      }
    );
    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(targetDpr);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.26, 1.18);
    this.composer.addPass(this.bloomPass);
    this.rewindPass = new ShaderPass(QuantumRewindShader);
    this.composer.addPass(this.rewindPass);
    this.composer.addPass(new OutputPass());
    this.clarityPass = new ShaderPass(UltraClarityShader);
    this.clarityPass.uniforms.uResolution.value.set(w * targetDpr, h * targetDpr);
    this.composer.addPass(this.clarityPass);

    installGlobalPlayablesHealthHandlers();
    this.audio = new AudioManager(false, true, getSystemAudioEnabled());
    this.ui = new GameUI({
      onStartLevel: (idx) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.masterModeActive = false;
        this.startLevel(idx);
      },
      onSelectLaserVaultDifficulty: (difficulty) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.setLaserVaultDifficulty(difficulty);
      },
      onStartEndless: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.masterModeActive = false;
        this.startEndless();
      },
      onStartVaultHeist: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.masterModeActive = false;
        this.startVaultHeist();
      },
      onOpenMasterModal: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openMasterModal('setup');
      },
      onOpenMasterLeaderboard: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openMasterLeaderboard();
      },
      onUpdateMasterCallsign: (callsign: string) => {
        const clean = sanitizeLeaderboardCallsign(callsign);
        this.masterLeaderboardState.playerCallsign = clean;
        void persistMasterLeaderboard(this.masterLeaderboardState);
        this.ui.renderMasterLeaderboard(this.masterLeaderboardState);
      },
      onToggleMasterModifier: (key) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.setMasterModifiers({ [key]: !this.masterModifiers[key] });
      },
      onApplyMasterPreset: (preset) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.applyMasterPreset(preset);
      },
      onLaunchMasterHeist: (levelIdx) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.startMasterHeist(this.masterModifiers, levelIdx);
      },
      onDisableMasterHeist: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.masterModeActive = false;
        this.ui.updateMasterTitleBadge(this.masterModifiers, false);
        this.ui.showToast('STANDARD HEIST MODE SELECTED', 'info');
      },
      onOpenLevelEditor: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openLevelEditor();
      },
      onReturnToLevelEditor: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openLevelEditor();
      },
      onLevelEditorTool: (tool: EditorTool) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.levelEditor.tool = tool;
        this.levelEditor.laserDragStart = null;
        this.refreshLevelEditorOverlay();
      },
      onLevelEditorRotate: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.levelEditor.rotateTool();
        this.refreshLevelEditorOverlay();
      },
      onLevelEditorToggleLaserMode: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.levelEditor.laserMoving = !this.levelEditor.laserMoving;
        this.refreshLevelEditorOverlay();
      },
      onLevelEditorCycleLinkGroup: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        const order = ['', 'group_a', 'group_b'];
        const nextIdx = (order.indexOf(this.levelEditor.linkGroup) + 1) % order.length;
        this.levelEditor.linkGroup = order[nextIdx];
        this.refreshLevelEditorOverlay();
      },
      onLevelEditorCycleGuardPreset: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        const order: GuardPatrolPreset[] = ['patrol_h', 'patrol_v', 'stationary', 'waypoint'];
        const nextIdx = (order.indexOf(this.levelEditor.guardPreset) + 1) % order.length;
        this.levelEditor.guardPreset = order[nextIdx];
        this.refreshLevelEditorOverlay();
      },
      onLevelEditorCycleGuard: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        if (this.levelEditor.cycleSelectedGuard(1)) {
          this.refreshLevelEditorOverlay();
        }
      },
      onLevelEditorToggleDrawPatrol: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        const active = this.levelEditor.toggleDrawPatrolMode();
        this.refreshLevelEditorOverlay();
        this.ui.showToast(
          active ? 'DRAW PATROL ACTIVE — CLICK GRID TO ADD WAYPOINTS' : 'DRAW PATROL PAUSED',
          active ? 'success' : 'info'
        );
      },
      onLevelEditorMoveWaypoint: (index: number, delta: -1 | 1) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        if (this.levelEditor.moveSelectedGuardWaypoint(index, delta)) {
          this.rebuildLevelEditorScene();
          this.ui.showToast('WAYPOINT REORDERED', 'info');
        }
      },
      onLevelEditorRemoveWaypoint: (index: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        if (this.levelEditor.removeSelectedGuardWaypoint(index)) {
          this.rebuildLevelEditorScene();
          this.ui.showToast('WAYPOINT REMOVED', 'info');
        }
      },
      onLevelEditorReversePatrol: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        if (this.levelEditor.reverseSelectedGuardPatrol()) {
          this.rebuildLevelEditorScene();
          this.ui.showToast('GUARD PATROL ROUTE REVERSED', 'info');
        }
      },
      onLevelEditorClearPatrol: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        if (this.levelEditor.clearSelectedGuardPatrol()) {
          this.rebuildLevelEditorScene();
          this.ui.showToast('CUSTOM PATROL CLEARED (START KEPT)', 'info');
        }
      },
      onLevelEditorNameChange: (name: string) => {
        this.levelEditor.setFloorName(name);
      },
      onLevelEditorSizeChange: (width: number, depth: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.levelEditor.setFloorSize(width, depth);
        this.rebuildLevelEditorScene();
      },
      onLevelEditorClear: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.levelEditor.clearFloor();
        this.rebuildLevelEditorScene();
        this.ui.showToast('FLOOR CLEARED (SPAWN / DIAMOND / EXIT KEPT)', 'info');
      },
      onLevelEditorSave: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.saveCurrentCustomFloor();
      },
      onLevelEditorTest: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.testCustomLevel();
      },
      onLevelEditorExit: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.closeLevelEditor();
      },
      onLevelEditorLoadSaved: (entryId: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        const found = this.savedCustomLevels.find((e) => e.id === entryId);
        if (!found) return;
        this.levelEditor.loadLevel(found.level, found.id);
        this.rebuildLevelEditorScene();
        this.ui.showToast(`LOADED: ${found.name}`, 'info');
      },
      onLevelEditorPlaySaved: (entryId: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        const found = this.savedCustomLevels.find((e) => e.id === entryId);
        if (!found) return;
        this.levelEditor.loadLevel(found.level, found.id);
        this.testCustomLevel();
      },
      onLevelEditorDeleteSaved: (entryId: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.savedCustomLevels = this.savedCustomLevels.filter((e) => e.id !== entryId);
        if (this.levelEditor.activeEntryId === entryId) {
          this.levelEditor.activeEntryId = null;
        }
        void persistCustomLevels(this.savedCustomLevels);
        this.refreshLevelEditorOverlay();
        this.ui.showToast('SAVED FLOOR DELETED', 'info');
      },
      onEquipOutfit: (outfitId) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.equipOutfit(outfitId);
      },
      onEquipTrail: (trailId) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.equipTrail(trailId);
      },
      onToggleGadget: (gadgetId) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.toggleGadgetEquip(gadgetId);
      },
      onToggleCloneGadget: (gadgetId) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.toggleCloneGadget(gadgetId);
      },
      onToggleHackerUpgrade: (upgradeId) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.toggleHackerUpgrade(upgradeId);
      },
      onDeployEmp: () => {
        this.audio.unlock();
        this.deployEmpMine();
      },
      onDeploySmoke: () => {
        this.audio.unlock();
        this.deploySmokeBomb();
      },
      onUseCutter: () => {
        this.audio.unlock();
        this.useGlassCutter();
      },
      onUseHacker: () => {
        this.audio.unlock();
        this.useHackerTool();
      },
      onDeployCloneDecoy: () => {
        this.audio.unlock();
        this.deployCloneDecoy();
      },
      onDeployCloneTripwire: () => {
        this.audio.unlock();
        this.deployCloneTripwire();
      },
      onOpenCoopModal: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openCoopModal();
      },
      onLaunchFromCoopLobby: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.launchFromCoopLobby();
      },
      onLoadTacticalCoopPreset: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.loadTacticalCoopPreset();
      },
      onStartCoopRecording: (callsign) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.startCoopRecording(callsign);
      },
      onImportCoopCode: (code) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.importCoopGhostCode(code);
      },
      onRemoveCoopGhost: (ghostId) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.removeCoopGhost(ghostId);
      },
      onExportGhostCode: (ghostIdx) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        return this.exportGhostCode(ghostIdx);
      },
      onOpenCommunityHub: (openUploadDrawer?: boolean) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openCommunityHub(Boolean(openUploadDrawer));
      },
      onPlayCommunityFloor: (floorId: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.playCommunityFloor(floorId);
      },
      onRemixCommunityFloor: (floorId: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.remixCommunityFloor(floorId);
      },
      onRateCommunityFloor: (floorId: string, stars: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.rateCommunityFloor(floorId, stars);
      },
      onToggleCommunityUpvote: (floorId: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.toggleCommunityUpvote(floorId);
      },
      onPublishEditorFloor: (author: string, description: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        return this.publishEditorFloorToCommunity(author, description);
      },
      onImportCommunityCode: (code: string) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        return this.importCommunityFloorCode(code);
      },
      onNextLoop: () => {
        this.audio.unlock();
        this.commitAndNextLoop(false);
      },
      onUndoGhost: () => {
        this.audio.unlock();
        this.undoLastGhost();
      },
      onDecoyPing: () => {
        this.audio.unlock();
        this.triggerDecoyPing();
      },
      onDeployHolo: () => {
        this.audio.unlock();
        this.deployHologram();
      },
      onToggleSneak: () => {
        this.audio.unlock();
        this.sneakToggled = !this.sneakToggled;
        this.ui.setSneakActive(this.sneakToggled);
      },
      onOpenGhostEditor: (ghostIdx?: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openGhostEditor(ghostIdx);
      },
      onEditorSelectGhost: (ghostIdx: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.selectEditorGhost(ghostIdx);
      },
      onEditorScrub: (timeSec: number) => {
        this.editorPlaying = false;
        this.editorTime = Math.max(0, Math.min(this.getLoopDuration(), timeSec));
        this.applyEditorPreviewAtTime();
      },
      onEditorTogglePlay: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.editorPlaying = !this.editorPlaying;
        this.syncGhostEditorUI();
      },
      onEditorNudge: (dx: number, dz: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.editorNudgeAtCurrentTime(dx, dz);
      },
      onEditorTimeShift: (deltaSec: number) => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.editorShiftTime(deltaSec);
      },
      onEditorToggleAction: (action: 'sneak' | 'ping' | 'holo') => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.editorToggleAction(action);
      },
      onEditorShareGhost: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.shareSelectedEditorGhost();
      },
      onEditorResetGhost: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.editorResetSelectedGhost();
      },
      onEditorApply: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.closeGhostEditor(true);
      },
      onEditorCancel: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.closeGhostEditor(false);
      },
      onToggleMute: () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.ui.setMutedLabel(muted);
        this.save.muted = this.audio.isUserMuted();
        void persistSaveData(this.save);
      },
      onTogglePulse: () => {
        this.audio.unlock();
        const enabled = this.audio.togglePulse();
        this.ui.setPulseLabel(enabled);
        this.save.pulseEnabled = enabled;
        void persistSaveData(this.save);
        this.ui.showToast(enabled ? 'STEALTH SYNTH ON' : 'STEALTH SYNTH OFF', 'info');
      },
      onToggleGraphics: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        const next: GraphicsQuality = this.graphicsQuality === 'ultra' ? 'high' : 'ultra';
        this.applyGraphicsQuality(next, true);
        this.save.graphicsQuality = next;
        void persistSaveData(this.save);
      },
      onOpenMenu: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        this.enterTitleScreen();
      },
      onReplayLevel: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        if (this.isCustomLevelMode) {
          this.testCustomLevel();
        } else if (this.isVaultHeistMode) {
          this.restartCurrentVaultHeistFloor();
        } else if (this.isEndlessMode) {
          this.restartCurrentEndlessFloor();
        } else {
          this.startLevel(this.levelIndex);
        }
      },
      onNextLevel: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        void this.handleNextLevelWithAd();
      },
      onRewardedRecharge: () => {
        this.audio.unlock();
        this.audio.play('ui_click');
        void this.handleRewardedRecharge();
      },
    });

    this.unsubPlayables.push(
      subscribeAudioEnabledChange((enabled) => {
        this.audio.setSystemAudioEnabled(enabled);
        this.ui.setMutedLabel(this.audio.isMuted());
      }),
      subscribePlayablesPause(() => {
        this.handleSystemPause();
      }),
      subscribePlayablesResume(() => {
        this.handleSystemResume();
      })
    );

    this.setupLights();
    this.setupDustParticles();
    this.setupInputListeners();

    this.resizeHandler = () => this.onResize();
    window.addEventListener('resize', this.resizeHandler);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      logPlayablesError();
    });
    this.onResize();
  }

  private clearActiveInputs(): void {
    this.keys.clear();
    this.joyActive = false;
    this.joyPointerId = null;
    this.joyVecX = 0;
    this.joyVecZ = 0;
    this.ui.updateJoystick(false, 0, 0, 0, 0);
  }

  private stopRenderLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private startRenderLoop(): void {
    if (!this.tickFn || this.rafId || this.systemPaused || this.adInProgress) return;
    this.timer.reset();
    this.rafId = requestAnimationFrame(this.tickFn);
  }

  private handleSystemPause(): void {
    this.systemPaused = true;
    this.stopRenderLoop();
    this.audio.setSystemPaused(true);
    this.clearActiveInputs();
    void persistSaveData(this.save, true);
    void flushPlayablesCloudSave();
  }

  private handleSystemResume(): void {
    this.systemPaused = false;
    if (!this.adInProgress) {
      this.audio.setSystemPaused(false);
    }
    this.ui.setMutedLabel(this.audio.isMuted());
    this.clearActiveInputs();
    this.startRenderLoop();
  }

  private async handleNextLevelWithAd(): Promise<void> {
    if (this.adInProgress) return;
    await maybeShowInterstitialAd(
      () => {
        this.adInProgress = true;
        this.stopRenderLoop();
        this.audio.setSystemPaused(true);
        this.clearActiveInputs();
      },
      () => {
        this.adInProgress = false;
        if (!this.systemPaused) {
          this.audio.setSystemPaused(false);
          this.startRenderLoop();
        }
      }
    );
    if (this.isCustomLevelMode) {
      this.enterTitleScreen();
    } else if (this.isVaultHeistMode) {
      this.startNextVaultHeistFloor();
    } else if (this.isEndlessMode) {
      this.startNextEndlessFloor();
    } else if (this.levelIndex < LEVELS.length - 1) {
      this.startLevel(this.levelIndex + 1);
    } else {
      this.enterTitleScreen();
    }
  }

  private async handleRewardedRecharge(): Promise<void> {
    if (
      this.screen !== 'playing' ||
      this.adInProgress ||
      this.victoryCinematicActive ||
      this.isZeroGadgetsActive()
    ) {
      return;
    }
    const earned = await requestRewardedAd(
      REWARD_ID_GADGET_RECHARGE,
      () => {
        this.adInProgress = true;
        this.stopRenderLoop();
        this.audio.setSystemPaused(true);
        this.clearActiveInputs();
      },
      () => {
        this.adInProgress = false;
        if (!this.systemPaused) {
          this.audio.setSystemPaused(false);
          this.startRenderLoop();
        }
      }
    );

    if (earned) {
      const activeSynergies = this.getActiveSynergyIds();
      this.hologramCharges = HOLO_MAX_CHARGES + (activeSynergies.includes('coop_sync') ? 1 : 0);
      this.hologramCooldown = 0;
      this.empCharges = EMP_MAX_CHARGES;
      this.empCooldown = 0;
      this.smokeCharges = SMOKE_MAX_CHARGES;
      this.smokeCooldown = 0;
      this.cutterCharges = CUTTER_MAX_CHARGES;
      this.cutterCooldown = 0;
      this.hackerCharges = HACKER_MAX_CHARGES;
      this.hackerCooldown = 0;
      this.tripwireCharges = 2;
      this.tripwireCooldown = 0;
      this.cloneDecoyCooldown = 0;
      this.ui.showToast('TACTICAL RECHARGE GRANTED!', 'success');
      if (window.game) {
        window.game.state = this.getStateSnapshot();
      }
    } else {
      this.ui.showToast('RECHARGE CANCELLED', 'info');
    }
  }

  public async init(): Promise<void> {
    // Render an initial frame immediately and notify YouTube that first frame is showing
    this.render();
    notifyFirstFrameReady();

    const texLoader = new THREE.TextureLoader();
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    const loadTex = (url: string, isColor: boolean, rx: number, ry: number): Promise<THREE.Texture> =>
      new Promise((resolve) => {
        texLoader.load(url, (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(rx, ry);
          tex.anisotropy = maxAniso;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
          resolve(tex);
        });
      });

    await initPlayablesCloudStore();

    const [
      models,
      floorMap,
      floorNormal,
      floorRough,
      wallMap,
      wallNormal,
      wallRough,
      loadedSave,
      loadedCustomLevels,
      loadedCommunity,
      loadedMasterLb,
    ] = await Promise.all([
      loadAllModels(this.brushedMetalMaps),
      loadTex('assets/textures/floor_albedo.webp', true, 7, 5),
      loadTex('assets/textures/floor_normal.webp', false, 7, 5),
      loadTex('assets/textures/floor_roughness.webp', false, 7, 5),
      loadTex('assets/textures/wall_albedo.webp', true, 2, 1),
      loadTex('assets/textures/wall_normal.webp', false, 2, 1),
      loadTex('assets/textures/wall_roughness.webp', false, 2, 1),
      loadSaveData(LEVELS.length - 1),
      loadCustomLevels(),
      loadCommunityState(),
      loadMasterLeaderboard(),
      initPlayablesLanguage(),
    ]);

    this.models = models;
    this.floorTextures = { map: floorMap, normalMap: floorNormal, roughnessMap: floorRough };
    this.wallTextures = { map: wallMap, normalMap: wallNormal, roughnessMap: wallRough };

    this.save = loadedSave;
    this.savedCustomLevels = loadedCustomLevels;
    this.communityState = loadedCommunity;
    this.masterLeaderboardState = loadedMasterLb;
    this.ui.updateCommunityHubBadge(getAllCommunityFloors(this.communityState).length);
    this.audio.setMuted(this.save.muted);
    this.ui.setMutedLabel(this.audio.isMuted());
    this.audio.setPulseEnabled(this.save.pulseEnabled);
    this.ui.setPulseLabel(this.save.pulseEnabled);
    this.applyGraphicsQuality(this.save.graphicsQuality, false);
    registerAutoSave(() => this.save);

    this.registerWindowHandle();
    this.enterTitleScreen();
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
      loadingOverlay.classList.add('hidden');
    }
    this.render();
    notifyGameReady();

    const initialScore = computeHeistScore(this.save, LEVELS);
    if (initialScore > 0) {
      void sendPlayablesScore(initialScore);
    }

    this.tickFn = (now: number) => {
      if (this.systemPaused || this.adInProgress) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(this.tickFn!);
      this.timer.update(now);
      const dt = Math.min(this.timer.getDelta(), 0.05);
      this.update(dt);
      this.render();
    };
    this.startRenderLoop();
  }

  private computeTargetDpr(quality: GraphicsQuality): number {
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const nativeDpr = window.devicePixelRatio || 1;
    if (quality === 'ultra') {
      // Crisp supersampling up to 2.5x on desktop (minimum 1.5x for razor-sharp edges), capped safely at 2.0x on phones
      return isCoarsePointer
        ? Math.min(nativeDpr, 2.0)
        : Math.min(Math.max(nativeDpr, 1.5), 2.5);
    }
    return Math.min(nativeDpr, 1.5);
  }

  public applyGraphicsQuality(quality: GraphicsQuality, announce = false): void {
    this.graphicsQuality = quality;
    const isUltra = quality === 'ultra';
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;

    // 1. Supersampled DPR & MSAA RenderTarget
    const targetDpr = this.computeTargetDpr(quality);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(w, h, false);
    this.renderer.toneMappingExposure = isUltra ? 1.05 : 1.0;
    this.composer.setPixelRatio(targetDpr);
    this.composer.setSize(w, h);

    // Update MSAA sample count on composer render targets when changed
    const desiredSamples = isUltra ? (isCoarse ? 2 : 4) : 2;
    if (this.composer.renderTarget1.samples !== desiredSamples) {
      this.composer.renderTarget1.samples = desiredSamples;
      this.composer.renderTarget1.dispose();
      this.composer.renderTarget2.samples = desiredSamples;
      this.composer.renderTarget2.dispose();
    }

    // 2. Shadow map resolution (4096x4096 in Ultra if supported, 2048x2048 in High)
    if (this.dirLight) {
      const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
      const desiredShadowRes = isUltra && !isCoarse && maxTex >= 4096 ? 4096 : 2048;
      if (this.dirLight.shadow.mapSize.x !== desiredShadowRes) {
        this.dirLight.shadow.mapSize.set(desiredShadowRes, desiredShadowRes);
        if (this.dirLight.shadow.map) {
          this.dirLight.shadow.map.dispose();
          this.dirLight.shadow.map = null;
        }
        this.dirLight.shadow.needsUpdate = true;
      }
      this.dirLight.shadow.radius = isUltra ? 1.6 : 1.4;
    }

    // 3. Post-processing clarity, filmic micro-contrast & refined selective neon bloom
    this.bloomPass.threshold = isUltra ? 1.18 : 1.24;
    this.bloomPass.strength = isUltra ? 0.24 : 0.16;
    this.bloomPass.radius = isUltra ? 0.26 : 0.22;

    this.clarityPass.uniforms.uResolution.value.set(w * targetDpr, h * targetDpr);
    this.clarityPass.uniforms.uSharpness.value = isUltra ? 0.42 : 0.14;
    this.clarityPass.uniforms.uVignette.value = isUltra ? 0.20 : 0.12;
    this.clarityPass.uniforms.uContrast.value = isUltra ? 1.045 : 1.01;

    this.scene.environmentIntensity = isUltra ? 1.08 : 0.72;

    // 4. Live-update active architectural PBR materials for immediate Ultra/High contrast
    if (this.activeFloorMat) {
      this.activeFloorMat.normalScale.set(isUltra ? 1.65 : 1.25, isUltra ? 1.65 : 1.25);
      this.activeFloorMat.roughness = isUltra ? 0.36 : 0.44;
      this.activeFloorMat.metalness = isUltra ? 0.34 : 0.26;
      this.activeFloorMat.clearcoat = isUltra ? 0.78 : 0.42;
      this.activeFloorMat.clearcoatRoughness = isUltra ? 0.11 : 0.24;
      this.activeFloorMat.envMapIntensity = isUltra ? 1.18 : 0.78;
    }
    if (this.activeWallMat) {
      this.activeWallMat.normalScale.set(isUltra ? 1.55 : 1.25, isUltra ? 1.55 : 1.25);
      this.activeWallMat.roughness = isUltra ? 0.48 : 0.60;
      this.activeWallMat.metalness = isUltra ? 0.56 : 0.44;
      this.activeWallMat.clearcoat = isUltra ? 0.38 : 0.20;
      this.activeWallMat.clearcoatRoughness = isUltra ? 0.22 : 0.36;
      this.activeWallMat.envMapIntensity = isUltra ? 1.08 : 0.72;
    }

    this.ui.setGraphicsLabel(quality);
    if (announce) {
      this.ui.showToast(isUltra ? 'GRAPHICS: 8K ULTRA' : 'GRAPHICS: HIGH', 'info');
    }
  }

  private setupLights(): void {
    // Balanced museum skylight fill so obsidian floors & characters read crisply with rich shadow depth
    const hemi = new THREE.HemisphereLight(0x9be0ff, 0x0e192e, 1.05);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xf0f8ff, 2.15);
    this.dirLight.position.set(11, 25, 11);
    this.dirLight.castShadow = true;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const maxTex = this.renderer.capabilities.maxTextureSize || 2048;
    const shadowRes = !isCoarse && maxTex >= 4096 ? 4096 : 2048;
    this.dirLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 68;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.00018;
    this.dirLight.shadow.normalBias = 0.014;
    this.dirLight.shadow.radius = 1.6;
    this.scene.add(this.dirLight);

    // Cool cyan architectural rim light from north-west for sharp silhouette edge definition
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.12);
    rim.position.set(-14, 14, -15);
    this.scene.add(rim);

    // Indigo-violet back-rim for sculptural depth on characters, guards, and pillars
    const accent = new THREE.DirectionalLight(0x818cf8, 0.65);
    accent.position.set(15, 10, -14);
    this.scene.add(accent);
  }

  private setupDustParticles(): void {
    const count = 340;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cCyan = new THREE.Color(0x7dd3fc);
    const cIce = new THREE.Color(0xe0f2fe);
    const cViolet = new THREE.Color(0xc4b5fd);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 38;
      positions[i * 3 + 1] = 0.35 + Math.random() * 6.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28;
      const pick = Math.random();
      const c = pick < 0.55 ? cCyan : pick < 0.85 ? cIce : cViolet;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      vertexColors: true,
      map: this.softGlowTex,
      size: 0.24,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private setupInputListeners(): void {
    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.screen === 'level_editor') {
        e.preventDefault();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.screen === 'level_editor') {
        const tag = (document.activeElement?.tagName ?? '').toUpperCase();
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.code === 'KeyR') {
          e.preventDefault();
          this.levelEditor.rotateTool();
          this.refreshLevelEditorOverlay();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          if (this.levelEditor.laserDragStart) {
            this.levelEditor.laserDragStart = null;
            this.refreshLevelEditorOverlay();
          } else {
            this.closeLevelEditor();
          }
        }
        return;
      }

      const activeTag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      if (this.screen === 'title' && e.code === 'KeyC' && !this.ui.isAnyModalOpen()) {
        e.preventDefault();
        this.audio.unlock();
        this.audio.play('ui_click');
        this.openCoopModal();
        return;
      }

      if (this.screen !== 'playing' || this.victoryCinematicActive) return;
      if (this.ui.isCoopModalOpen() || this.ui.isCommunityModalOpen()) return;
      this.audio.unlock();
      const code = e.code;

      if (this.ghostEditorOpen) {
        if (code === 'Escape') {
          e.preventDefault();
          this.closeGhostEditor(false);
        } else if (code === 'Space') {
          e.preventDefault();
          this.editorPlaying = !this.editorPlaying;
          this.syncGhostEditorUI();
        } else if (code === 'KeyG') {
          e.preventDefault();
          this.closeGhostEditor(false);
        }
        return;
      }

      this.keys.add(code);

      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }

      if (code === 'KeyR' || code === 'Space') {
        e.preventDefault();
        this.commitAndNextLoop(false);
      } else if (code === 'Digit1') {
        e.preventDefault();
        this.deployEmpMine();
      } else if (code === 'Digit2') {
        e.preventDefault();
        this.deploySmokeBomb();
      } else if (code === 'Digit3') {
        e.preventDefault();
        this.useGlassCutter();
      } else if (code === 'Digit4') {
        e.preventDefault();
        this.useHackerTool();
      } else if (code === 'Digit5') {
        e.preventDefault();
        this.deployCloneDecoy();
      } else if (code === 'Digit6') {
        e.preventDefault();
        this.deployCloneTripwire();
      } else if (code === 'KeyQ' || code === 'KeyF') {
        e.preventDefault();
        this.deployHologram();
      } else if (code === 'KeyE') {
        e.preventDefault();
        this.triggerDecoyPing();
      } else if (code === 'KeyC') {
        e.preventDefault();
        this.openCoopModal();
      } else if (code === 'KeyZ') {
        e.preventDefault();
        this.undoLastGhost();
      } else if (code === 'KeyG') {
        e.preventDefault();
        this.openGhostEditor();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Pointer/touch drag-anywhere virtual thumbstick on canvas (or 3D editing in Level Editor / Ghost Editor)
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen === 'level_editor') {
        this.audio.unlock();
        const pt = this.raycastEditorFloor(e.clientX, e.clientY);
        if (pt) {
          const isRight = e.button === 2;
          const res = this.levelEditor.handlePointerDown(pt.x, pt.z, isRight);
          if (res.changed) {
            this.audio.play('ui_click');
            this.rebuildLevelEditorScene();
          } else {
            this.refreshLevelEditorOverlay();
          }
          if (res.toast) {
            this.ui.showToast(res.toast, 'info');
          }
        }
        return;
      }

      if (this.screen !== 'playing' || this.victoryCinematicActive) return;
      this.audio.unlock();

      if (this.ghostEditorOpen) {
        const hitIdx = this.pickEditorWaypoint(e.clientX, e.clientY);
        if (hitIdx !== null) {
          this.editorDraggingWpIdx = hitIdx;
          this.editorDragPointerId = e.pointerId;
          this.editorPlaying = false;
          const wp = this.editorWaypoints[hitIdx];
          if (wp) {
            this.editorTime = Math.min(this.getLoopDuration(), wp.frameIndex / 60);
            this.applyEditorPreviewAtTime();
          }
        }
        return;
      }

      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyActive = true;
      this.joyOriginX = e.clientX;
      this.joyOriginY = e.clientY;
      this.joyVecX = 0;
      this.joyVecZ = 0;
      this.ui.updateJoystick(true, this.joyOriginX, this.joyOriginY, 0, 0);
    });

    window.addEventListener('pointermove', (e) => {
      if (this.screen === 'level_editor') {
        const pt = this.raycastEditorFloor(e.clientX, e.clientY);
        if (pt) {
          const isRight = (e.buttons & 2) !== 0;
          const res = this.levelEditor.handlePointerMove(pt.x, pt.z, isRight);
          if (res.changed) {
            this.rebuildLevelEditorScene();
          } else {
            this.levelEditor.buildEditorOverlay(this.levelEditorGroup);
          }
        }
        return;
      }

      if (this.ghostEditorOpen && this.editorDraggingWpIdx !== null && e.pointerId === this.editorDragPointerId) {
        const floorPt = this.raycastEditorFloor(e.clientX, e.clientY);
        if (floorPt) {
          this.dragEditorWaypointTo(this.editorDraggingWpIdx, floorPt.x, floorPt.z);
        }
        return;
      }

      if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
      const dx = e.clientX - this.joyOriginX;
      const dy = e.clientY - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
      const angle = Math.atan2(dy, dx);
      const cx = Math.cos(angle) * clamped;
      const cy = Math.sin(angle) * clamped;
      this.joyVecX = dist > 6 ? cx / JOYSTICK_MAX_RADIUS : 0;
      this.joyVecZ = dist > 6 ? cy / JOYSTICK_MAX_RADIUS : 0;
      this.ui.updateJoystick(true, this.joyOriginX, this.joyOriginY, cx, cy);
    });

    const endJoy = (e: PointerEvent) => {
      if (this.screen === 'level_editor' && this.levelEditor.isDragging) {
        const pt = this.raycastEditorFloor(e.clientX, e.clientY);
        const res = this.levelEditor.handlePointerUp(
          pt ? pt.x : this.levelEditor.hoverCell?.x ?? 0,
          pt ? pt.z : this.levelEditor.hoverCell?.z ?? 0
        );
        if (res.changed) {
          this.audio.play('ui_click');
          this.rebuildLevelEditorScene();
        } else {
          this.refreshLevelEditorOverlay();
        }
        if (res.toast) {
          this.ui.showToast(res.toast, 'info');
        }
      }
      if (e.pointerId === this.editorDragPointerId) {
        this.editorDraggingWpIdx = null;
        this.editorDragPointerId = null;
      }
      if (e.pointerId !== this.joyPointerId) return;
      this.joyActive = false;
      this.joyPointerId = null;
      this.joyVecX = 0;
      this.joyVecZ = 0;
      this.ui.updateJoystick(false, 0, 0, 0, 0);
    };
    window.addEventListener('pointerup', endJoy);
    window.addEventListener('pointercancel', endJoy);
  }

  private onResize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const targetDpr = this.computeTargetDpr(this.graphicsQuality);
    this.camera.aspect = w / h;
    // Slightly wider FOV on portrait phones so the museum room stays generously framed
    this.camera.fov = w < h ? 54 : 44;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(targetDpr);
    this.composer.setSize(w, h);
    this.clarityPass.uniforms.uResolution.value.set(w * targetDpr, h * targetDpr);
  }

  private clearLevelGroup(): void {
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.colliders = [];
    this.plates = [];
    this.lasers = [];
    this.securityCameras = [];
    this.terminals = [];
    this.doors = [];
    this.guards = [];
    this.ghosts = [];
    this.holograms = [];
    this.empMines = [];
    this.smokeClouds = [];
    this.cutterBeams = [];
    this.hackerBeams = [];
    this.cloneTripwires = [];
    this.cloneDecoyPulses = [];
    this.sparks = [];
    this.motes = [];
    this.pingRings = [];
    this.scanlines = [];
    this.holoRingBursts = [];
    this.holoDistortionFlares = [];
    this.electricSparks = [];
    this.laserRefractions = [];
    this.laserVfxCooldowns.clear();
    this.shockwaves = [];
    this.shockwaveBloomBoost = 0;
    this.shockwaveCamShake = 0;
    this.clearEditorVisuals();
    this.showcaseGhosts = [];
    this.diamondNode = null;
    this.diamondLight = null;
    this.diamondSpotMat = null;
    this.diamondInnerSpotMat = null;
    this.diamondPrismRing = null;
    this.diamondRings = [];
    this.activeFloorMat = null;
    this.activeWallMat = null;
    this.exitRingMesh = null;
    this.exitInnerRingMesh = null;
    this.exitCurtainMat = null;
  }

  private buildLevelScene(level: LevelDef): void {
    this.clearLevelGroup();
    this.currentLevel = level;

    const hw = level.width / 2;
    const hd = level.depth / 2;
    const sector =
      level.sector !== undefined
        ? SECTORS[level.sector % SECTORS.length]
        : getSectorForLevel(level.index);

    // Fit directional light shadow frustum tightly to the active museum floor for razor-sharp 4K shadows
    const frustumHalf = Math.max(hw, hd) + 2.2;
    this.dirLight.shadow.camera.left = -frustumHalf;
    this.dirLight.shadow.camera.right = frustumHalf;
    this.dirLight.shadow.camera.top = frustumHalf;
    this.dirLight.shadow.camera.bottom = -frustumHalf;
    this.dirLight.shadow.camera.updateProjectionMatrix();

    const isUltra = this.graphicsQuality === 'ultra';

    // 1. Floor with clearcoated 2048px PBR obsidian blueprint marble tiles + micro-relief clearcoat
    this.floorTextures.map.repeat.set(level.width / 3.2, level.depth / 3.2);
    this.floorTextures.normalMap.repeat.set(level.width / 3.2, level.depth / 3.2);
    this.floorTextures.roughnessMap.repeat.set(level.width / 3.2, level.depth / 3.2);

    const floorGeo = new THREE.PlaneGeometry(level.width, level.depth);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: this.floorTextures.map,
      normalMap: this.floorTextures.normalMap,
      normalScale: new THREE.Vector2(isUltra ? 1.65 : 1.25, isUltra ? 1.65 : 1.25),
      roughnessMap: this.floorTextures.roughnessMap,
      roughness: isUltra ? 0.36 : 0.44,
      metalness: isUltra ? 0.34 : 0.26,
      clearcoat: isUltra ? 0.78 : 0.42,
      clearcoatRoughness: isUltra ? 0.11 : 0.24,
      clearcoatNormalMap: this.brushedMetalMaps.normalMap,
      clearcoatNormalScale: new THREE.Vector2(0.16, 0.16),
      reflectivity: 0.95,
      envMapIntensity: isUltra ? 1.18 : 0.78,
    });
    this.activeFloorMat = floorMat;
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    this.levelGroup.add(floorMesh);

    // Subtle glowing blueprint grid overlay on floor tinted with the active museum wing accent
    const gridHelper = new THREE.GridHelper(
      Math.max(level.width, level.depth),
      Math.round(Math.max(level.width, level.depth) / 2),
      sector.accentHex,
      0x0e2f48
    );
    gridHelper.position.y = 0.015;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.32;
    this.levelGroup.add(gridHelper);

    // 2. Perimeter museum walls + internal walls (2048px brushed titanium-obsidian + neon blueprint glass trim)
    const wallMat = new THREE.MeshPhysicalMaterial({
      map: this.wallTextures.map,
      normalMap: this.wallTextures.normalMap,
      normalScale: new THREE.Vector2(isUltra ? 1.55 : 1.25, isUltra ? 1.55 : 1.25),
      roughnessMap: this.wallTextures.roughnessMap,
      roughness: isUltra ? 0.48 : 0.60,
      metalness: isUltra ? 0.56 : 0.44,
      clearcoat: isUltra ? 0.38 : 0.20,
      clearcoatRoughness: isUltra ? 0.22 : 0.36,
      reflectivity: 0.9,
      envMapIntensity: isUltra ? 1.08 : 0.72,
    });
    this.activeWallMat = wallMat;
    const capMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c192d,
      normalMap: this.brushedMetalMaps.normalMap,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: this.brushedMetalMaps.roughnessMap,
      roughness: 0.28,
      metalness: 0.88,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25,
    });
    const edgeLineMat = new THREE.LineBasicMaterial({
      color: sector.accentHex,
      transparent: true,
      opacity: 0.94,
    });
    const baseTrimMat = new THREE.MeshBasicMaterial({
      color: sector.accentHex,
      transparent: true,
      opacity: 0.62,
    });
    const glassBandMat = new THREE.MeshPhysicalMaterial({
      color: sector.accentHex,
      emissive: sector.accentHex,
      emissiveIntensity: 0.42,
      roughness: 0.06,
      metalness: 0.18,
      transparent: true,
      opacity: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const addWall = (x: number, z: number, w: number, d: number, h = 2.6, registerCollider = true, isInternal = false) => {
      const boxGeo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(boxGeo, wallMat);
      mesh.position.set(x, h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);

      // Dark architectural cap + crisp neon blueprint edge outline
      const capGeo = new THREE.BoxGeometry(w + 0.05, 0.08, d + 0.05);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(x, h + 0.04, z);
      this.levelGroup.add(cap);

      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(capGeo, 20), edgeLineMat);
      edges.position.copy(cap.position);
      this.levelGroup.add(edges);

      // Recessed glowing holographic glass band near upper wall on internal partitions
      if (isInternal && h >= 1.8) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.16, d + 0.02), glassBandMat);
        band.position.set(x, h - 0.36, z);
        this.levelGroup.add(band);
      }

      // Subtle glowing baseboard trim
      const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.055, d + 0.03), baseTrimMat);
      baseTrim.position.set(x, 0.028, z);
      this.levelGroup.add(baseTrim);

      if (registerCollider) {
        this.colliders.push({
          minX: x - w / 2,
          maxX: x + w / 2,
          minZ: z - d / 2,
          maxZ: z + d / 2,
        });
      }
    };

    const wallThick = 0.8;
    // North, West, East full height; South low rail so camera sightline is never blocked
    addWall(0, -hd - wallThick / 2, level.width + wallThick * 2, wallThick, 2.8, true, false);
    addWall(-hw - wallThick / 2, 0, wallThick, level.depth, 2.65, true, false);
    addWall(hw + wallThick / 2, 0, wallThick, level.depth, 2.65, true, false);
    addWall(0, hd + wallThick / 2, level.width + wallThick * 2, wallThick, 0.55, true, false);

    for (const w of level.walls) {
      addWall(w.x, w.z, w.w, w.d, w.h ?? 2.35, true, true);
    }

    // 3. Decorative Museum Pillars (.glb)
    for (const p of level.pillars) {
      const pillarClone = this.models.pillar.clone(true);
      pillarClone.position.set(p.x, 0, p.z);
      this.levelGroup.add(pillarClone);
      this.colliders.push({
        minX: p.x - 0.62,
        maxX: p.x + 0.62,
        minZ: p.z - 0.62,
        maxZ: p.z + 0.62,
      });
    }

    // 4. Diamond Pedestal (.glb) + Dual-Layer Volumetric Spotlight + Triple Holographic Containment Rings
    const pedClone = this.models.pedestal.clone(true);
    pedClone.position.set(level.diamond.x, 0, level.diamond.z);
    this.levelGroup.add(pedClone);
    this.diamondNode = pedClone.getObjectByName('diamond_node') ?? null;

    this.diamondLight = new THREE.PointLight(0x38bdf8, 5.2, 11.5, 2);
    this.diamondLight.position.set(level.diamond.x, 2.85, level.diamond.z);
    this.levelGroup.add(this.diamondLight);

    // Outer atmospheric volumetric spotlight cone over diamond with fluted dust shafts
    const spotConeGeo = new THREE.ConeGeometry(2.1, 5.2, 36, 1, true);
    this.diamondSpotMat = createVolumetricConeMaterial(0x38bdf8, 0.16);
    const spotCone = new THREE.Mesh(spotConeGeo, this.diamondSpotMat);
    spotCone.position.set(level.diamond.x, 2.6, level.diamond.z);
    this.levelGroup.add(spotCone);

    // Tighter inner focal light shaft over the diamond crystal
    const innerSpotGeo = new THREE.ConeGeometry(0.86, 4.9, 28, 1, true);
    this.diamondInnerSpotMat = createVolumetricConeMaterial(0xbae6fd, 0.18);
    const innerSpotCone = new THREE.Mesh(innerSpotGeo, this.diamondInnerSpotMat);
    innerSpotCone.position.set(level.diamond.x, 2.45, level.diamond.z);
    this.levelGroup.add(innerSpotCone);

    // Rotating crystalline floor prism ring around pedestal base
    const prismRingGeo = new THREE.RingGeometry(0.95, 1.28, 6).rotateX(-Math.PI / 2);
    const prismRingMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.diamondPrismRing = new THREE.Mesh(prismRingGeo, prismRingMat);
    this.diamondPrismRing.position.set(level.diamond.x, 0.04, level.diamond.z);
    this.levelGroup.add(this.diamondPrismRing);

    // Triple orbiting holographic containment rings around the diamond
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.017, 8, 44), ringMatA);
    ringA.position.set(level.diamond.x, 1.65, level.diamond.z);
    this.levelGroup.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.013, 8, 44), ringMatA);
    ringB.position.set(level.diamond.x, 1.65, level.diamond.z);
    ringB.rotation.x = Math.PI / 3;
    this.levelGroup.add(ringB);

    const ringC = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.012, 8, 36), ringMatB);
    ringC.position.set(level.diamond.x, 1.65, level.diamond.z);
    ringC.rotation.y = Math.PI / 4;
    this.levelGroup.add(ringC);
    this.diamondRings = [ringA, ringB, ringC];

    // 5. Extraction Zone (glowing emerald beacon + counter-rotating holographic rings)
    const exitGroup = new THREE.Group();
    exitGroup.position.set(level.exit.x, 0.03, level.exit.z);
    const exitFill = new THREE.Mesh(
      new THREE.CircleGeometry(level.exitRadius, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    exitGroup.add(exitFill);
    const exitRing = new THREE.Mesh(
      new THREE.RingGeometry(level.exitRadius - 0.14, level.exitRadius, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    exitRing.position.y = 0.02;
    exitGroup.add(exitRing);
    this.exitRingMesh = exitRing;

    const exitInnerRing = new THREE.Mesh(
      new THREE.RingGeometry(level.exitRadius * 0.54, level.exitRadius * 0.62, 6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    exitInnerRing.position.y = 0.025;
    exitGroup.add(exitInnerRing);
    this.exitInnerRingMesh = exitInnerRing;

    // Vertical holographic extraction curtain
    this.exitCurtainMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const curtain = new THREE.Mesh(
      new THREE.CylinderGeometry(level.exitRadius, level.exitRadius, 1.55, 36, 1, true),
      this.exitCurtainMat
    );
    curtain.position.y = 0.77;
    exitGroup.add(curtain);
    this.levelGroup.add(exitGroup);

    // 6. Pressure Plates + Holographic Reticles + Floor Blueprint Circuit Links
    for (const pDef of level.plates) {
      const col = new THREE.Color(pDef.color);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(pDef.radius, pDef.radius * 1.07, 0.1, 32),
        new THREE.MeshPhysicalMaterial({
          color: 0x0f172a,
          emissive: col,
          emissiveIntensity: 0.4,
          roughness: 0.22,
          metalness: 0.78,
          clearcoat: 0.6,
        })
      );
      base.position.set(pDef.x, 0.05, pDef.z);
      this.levelGroup.add(base);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(pDef.radius * 0.76, pDef.radius * 0.98, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
      );
      ring.position.set(pDef.x, 0.11, pDef.z);
      this.levelGroup.add(ring);

      const innerReticle = new THREE.Mesh(
        new THREE.RingGeometry(pDef.radius * 0.36, pDef.radius * 0.48, 6).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
      );
      innerReticle.position.set(pDef.x, 0.115, pDef.z);
      this.levelGroup.add(innerReticle);

      const beamColumn = new THREE.Mesh(
        new THREE.CylinderGeometry(pDef.radius * 0.85, pDef.radius * 0.85, 1.6, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beamColumn.position.set(pDef.x, 0.85, pDef.z);
      this.levelGroup.add(beamColumn);

      this.plates.push({
        def: pDef,
        mesh: base,
        ring,
        innerReticle,
        beamColumn,
        pressed: false,
        prevPressed: false,
      });

      // Draw glowing blueprint circuit trace on floor to linked lasers/doors
      for (const l of level.lasers) {
        if (l.controlledByGroup && l.controlledByGroup === pDef.groupId) {
          this.addCircuitTrace(pDef.x, pDef.z, (l.x1 + l.x2) / 2, (l.z1 + l.z2) / 2, col);
        }
      }
      for (const d of level.doors) {
        if (d.controlledByGroup && d.controlledByGroup === pDef.groupId) {
          this.addCircuitTrace(pDef.x, pDef.z, d.x, d.z, col);
        }
      }
    }

    // 7. Laser Barriers (Static + Moving Crossfire Grids with Dual-Layer Glow Beams)
    for (const lDef of level.lasers) {
      const group = new THREE.Group();
      const dx = lDef.x2 - lDef.x1;
      const dz = lDef.z2 - lDef.z1;
      const len = Math.hypot(dx, dz);
      const midX = (lDef.x1 + lDef.x2) / 2;
      const midZ = (lDef.z1 + lDef.z2) / 2;
      const angle = Math.atan2(dx, dz);

      // Floor rail tracks for moving crossfire lasers so players read the sweep path clearly
      if (lDef.moveOffset) {
        const ox = lDef.moveOffset.x;
        const oz = lDef.moveOffset.z;
        const railMat = new THREE.LineBasicMaterial({
          color: lDef.controlledByGroup ? 0xfb7185 : 0xff2a55,
          transparent: true,
          opacity: 0.42,
        });
        const rail1 = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(lDef.x1 - ox, 0.035, lDef.z1 - oz),
          new THREE.Vector3(lDef.x1 + ox, 0.035, lDef.z1 + oz),
        ]);
        const rail2 = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(lDef.x2 - ox, 0.035, lDef.z2 - oz),
          new THREE.Vector3(lDef.x2 + ox, 0.035, lDef.z2 + oz),
        ]);
        this.levelGroup.add(new THREE.Line(rail1, railMat), new THREE.Line(rail2, railMat));
      }

      const emitterMat = new THREE.MeshPhysicalMaterial({
        color: 0x1e293b,
        normalMap: this.brushedMetalMaps.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: this.brushedMetalMaps.roughnessMap,
        metalness: 0.86,
        roughness: 0.34,
        clearcoat: 0.45,
      });
      const e1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1.92, 14), emitterMat);
      e1.position.set(lDef.x1, 0.96, lDef.z1);
      e1.castShadow = true;
      const e2 = e1.clone();
      e2.position.set(lDef.x2, 0.96, lDef.z2);
      group.add(e1, e2);

      // Glowing status caps on emitter towers
      const capMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
      const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.09, 14), capMat);
      cap1.position.set(lDef.x1, 1.94, lDef.z1);
      const cap2 = cap1.clone();
      cap2.position.set(lDef.x2, 1.94, lDef.z2);
      group.add(cap1, cap2);

      // Dual-layer laser beams: white-hot core + crimson additive outer glow sheath
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd6e0 });
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xff1e4d,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beamMeshes: THREE.Mesh[] = [];
      for (const y of [0.45, 0.96, 1.48]) {
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), coreMat);
        core.rotation.z = Math.PI / 2;
        core.rotation.y = Math.PI / 2 - angle;
        core.position.set(midX, y, midZ);
        group.add(core);
        beamMeshes.push(core);

        const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, len, 8), glowMat);
        glow.rotation.z = Math.PI / 2;
        glow.rotation.y = Math.PI / 2 - angle;
        glow.position.set(midX, y, midZ);
        group.add(glow);
        beamMeshes.push(glow);
      }

      let barrierWall: THREE.Mesh | undefined;
      if (lDef.isBarrier) {
        const wallGeo = new THREE.PlaneGeometry(len, 1.62);
        const wallMat = new THREE.MeshBasicMaterial({
          color: 0xff2a55,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        barrierWall = new THREE.Mesh(wallGeo, wallMat);
        barrierWall.rotation.y = Math.PI / 2 - angle;
        barrierWall.position.set(midX, 0.96, midZ);
        group.add(barrierWall);
      }

      this.levelGroup.add(group);
      this.lasers.push({
        def: lDef,
        group,
        beamMeshes,
        emitterCaps: [cap1, cap2],
        barrierWall,
        curX1: lDef.x1,
        curZ1: lDef.z1,
        curX2: lDef.x2,
        curZ2: lDef.z2,
        active: true,
        pulseWarning: false,
        sparkTimer: 0,
        empDisabledTimer: 0,
        cutterDisabledTimer: 0,
      });
    }

    // 8. Security Doors with Glowing Holographic Lock Trim
    for (const dDef of level.doors) {
      const doorMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a273e,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.42,
        normalMap: this.brushedMetalMaps.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: this.brushedMetalMaps.roughnessMap,
        metalness: 0.86,
        roughness: 0.28,
        clearcoat: 0.65,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(dDef.w, 2.3, dDef.d), doorMat);
      mesh.position.set(dDef.x, 1.15, dDef.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Glowing horizontal security lock bar across the vault door
      const trimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const lockBar = new THREE.Mesh(
        new THREE.BoxGeometry(dDef.w + 0.04, 0.12, dDef.d + 0.04),
        trimMat
      );
      lockBar.position.y = 0.05;
      mesh.add(lockBar);

      this.levelGroup.add(mesh);

      this.doors.push({ def: dDef, mesh, trimMat, openAmount: 0, isOpen: false, wasOpen: false, cutterBypassTimer: 0 });
      this.colliders.push({
        minX: dDef.x - dDef.w / 2,
        maxX: dDef.x + dDef.w / 2,
        minZ: dDef.z - dDef.d / 2,
        maxZ: dDef.z + dDef.d / 2,
        isDoor: true,
        doorId: dDef.id,
      });
    }

    // 9. Swiveling Overhead Security Cameras + Volumetric Spotlight Beams + Floor Projections
    for (const cDef of level.cameras) {
      this.buildSecurityCamera(cDef);
    }

    // 9b. Hackable Security Terminals (glowing amber/cyan holographic pedestals + tethers + radial progress ring)
    for (const tDef of level.terminals ?? []) {
      this.buildSecurityTerminal(tDef);
    }

    // 10. Guards + Patrol Path Traces + Volumetric Vision Cones
    for (const gDef of level.guards) {
      const rig = createCharacterRig(this.models.guard, { isGuard: true });
      const start = gDef.waypoints[0];
      rig.root.position.set(start.x, 0, start.z);
      this.levelGroup.add(rig.root);

      // Draw subtle dashed/glowing patrol path on floor
      if (gDef.waypoints.length >= 2) {
        const pts = gDef.waypoints.map((p) => new THREE.Vector3(p.x, 0.04, p.z));
        if (gDef.waypoints.length > 2) pts.push(pts[0].clone());
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.32,
        });
        this.levelGroup.add(new THREE.Line(lineGeo, lineMat));
      }

      // Volumetric radar ground vision cone (triangle fan updated with wall occlusion)
      const segments = 26;
      const coneGeo = new THREE.BufferGeometry();
      const verts = new Float32Array((segments + 2) * 3);
      const indices: number[] = [];
      for (let i = 1; i <= segments; i++) {
        indices.push(0, i, i + 1);
      }
      coneGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      coneGeo.setIndex(indices);
      const coneMat = createVisionFanMaterial(0xff2a55, gDef.visionRange, 0.42);
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      coneMesh.position.y = 0.05;
      this.levelGroup.add(coneMesh);

      // Crisp outer perimeter outline of the guard's vision cone
      const edgeVerts = new Float32Array((segments + 3) * 3);
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgeVerts, 3));
      const coneEdgeLine = new THREE.Line(
        edgeGeo,
        new THREE.LineBasicMaterial({ color: 0xff5c7a, transparent: true, opacity: 0.68 })
      );
      coneEdgeLine.position.y = 0.06;
      this.levelGroup.add(coneEdgeLine);

      const nextWp = gDef.waypoints[1] ?? start;
      const initRot = Math.atan2(nextWp.x - start.x, nextWp.z - start.z);

      this.guards.push({
        def: gDef,
        rig,
        coneMesh,
        coneMat,
        coneEdgeLine,
        x: start.x,
        z: start.z,
        rotY: initRot,
        wpIndex: 1 % gDef.waypoints.length,
        pauseTimer: 0,
        distractTarget: null,
        distractTimer: 0,
        investigatingHolo: false,
        alertGlow: 0,
        knockbackVx: 0,
        knockbackVz: 0,
        staggerTimer: 0,
        staggerMax: GUARD_STAGGER_DURATION,
        radioCorruptTimer: 0,
        patrolReverseTimer: 0,
        patrolDir: 1,
        corruptDetectGrace: 0,
        tripwireSlowTimer: 0,
      });
    }

    // 11. Live Player Rig
    this.playerRig = createCharacterRig(this.models.thief);
    this.levelGroup.add(this.playerRig.root);
    this.resetPlayerToSpawn();
  }

  private buildSecurityCamera(cDef: SecurityCameraDef): void {
    const mountY = cDef.y ?? 2.55;
    const mountGroup = new THREE.Group();
    mountGroup.position.set(cDef.x, mountY, cDef.z);

    const metalMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.24,
      clearcoat: 0.6,
    });
    const darkLensMat = new THREE.MeshPhysicalMaterial({
      color: 0x050914,
      metalness: 0.92,
      roughness: 0.08,
      clearcoat: 1.0,
    });

    // Base mount plate & swivel arm
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.12, 16), metalMat);
    mountGroup.add(basePlate);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.32, 10), metalMat);
    arm.position.y = -0.18;
    mountGroup.add(arm);

    // Swiveling camera head pivot (rotates around Y)
    const headPivot = new THREE.Group();
    headPivot.position.y = -0.34;
    headPivot.rotation.y = cDef.baseAngle;

    // Camera chassis tilted slightly downward toward the floor
    const chassis = new THREE.Group();
    chassis.rotation.x = 0.36; // Pitch downward

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.52), metalMat);
    body.castShadow = true;
    chassis.add(body);

    // Optical lens barrel pointing along +Z
    const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.16, 16), darkLensMat);
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0, -0.01, 0.28);
    chassis.add(lensBarrel);

    // Glowing camera LED ring & status beacon
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.018, 8, 20), ledMat);
    ledRing.position.set(0, -0.01, 0.355);
    chassis.add(ledRing);

    const topLed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), ledMat);
    topLed.position.set(0, 0.13, 0.18);
    chassis.add(topLed);

    headPivot.add(chassis);

    // Overhead volumetric spotlight cone descending from lens to floor (+Z forward)
    const coneLen = 1.0; // scaled dynamically per frame
    const coneRadius = Math.tan(cDef.fovHalfAngle) * coneLen;
    const volGeo = new THREE.ConeGeometry(coneRadius, coneLen, 24, 1, true);
    // Shift tip to origin and orient along +Z
    volGeo.translate(0, -coneLen / 2, 0);
    volGeo.rotateX(-Math.PI / 2);
    const volumetricMat = createVolumetricConeMaterial(0xff6b2b, 0.28);
    const volumetricBeam = new THREE.Mesh(volGeo, volumetricMat);
    volumetricBeam.position.set(0, -0.02, 0.32);
    headPivot.add(volumetricBeam);

    mountGroup.add(headPivot);

    // Holographic emerald-cyan status ring & floating "LOOPED" badge shown while hacked
    const hackedRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.024, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hackedRing.position.set(0, -0.34, 0);
    hackedRing.rotation.x = Math.PI / 2;
    hackedRing.visible = false;
    mountGroup.add(hackedRing);

    const labelMat = new THREE.SpriteMaterial({
      map: this.getHackedLabelTexture(),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const hackedLabelSprite = new THREE.Sprite(labelMat);
    hackedLabelSprite.position.set(0, 0.42, 0);
    hackedLabelSprite.scale.set(1.38, 0.42, 1);
    hackedLabelSprite.visible = false;
    mountGroup.add(hackedLabelSprite);

    this.levelGroup.add(mountGroup);

    // Wall-occluded floor sweep projection fan with volumetric radar shader
    const segments = 24;
    const floorConeGeo = new THREE.BufferGeometry();
    const verts = new Float32Array((segments + 2) * 3);
    const indices: number[] = [];
    for (let i = 1; i <= segments; i++) {
      indices.push(0, i, i + 1);
    }
    floorConeGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    floorConeGeo.setIndex(indices);
    const floorConeMat = createVisionFanMaterial(0xff6b2b, cDef.range, 0.38);
    const floorConeMesh = new THREE.Mesh(floorConeGeo, floorConeMat);
    floorConeMesh.position.y = 0.06;
    this.levelGroup.add(floorConeMesh);

    // Crisp outer perimeter outline of the floor sweep cone
    const edgeVerts = new Float32Array((segments + 3) * 3);
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgeVerts, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0xff8a4c,
      transparent: true,
      opacity: 0.78,
    });
    const floorEdgeLine = new THREE.Line(edgeGeo, edgeMat);
    floorEdgeLine.position.y = 0.07;
    this.levelGroup.add(floorEdgeLine);

    this.securityCameras.push({
      def: cDef,
      mountY,
      headPivot,
      ledMat,
      volumetricBeam,
      volumetricMat,
      floorConeMesh,
      floorConeMat,
      floorEdgeLine,
      hackedRing,
      hackedLabelSprite,
      currentAngle: cDef.baseAngle,
      active: true,
      lockedHoloId: null,
      empDisabledTimer: 0,
      hackedTimer: 0,
      hackedFrozenAngle: cDef.baseAngle,
    });
  }

  private getHackedLabelTexture(): THREE.CanvasTexture {
    if (this.hackedLabelTexture) return this.hackedLabelTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 80);
    // Blueprint-styled emerald-cyan holographic badge
    ctx.fillStyle = 'rgba(4, 28, 30, 0.88)';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 12, 236, 56, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 30px "Chakra Petch", "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('● LOOPED', 128, 41);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.hackedLabelTexture = tex;
    return tex;
  }

  private buildSecurityTerminal(tDef: TerminalDef): void {
    const radius = tDef.radius ?? 1.65;
    const hackDuration = tDef.hackDuration ?? 1.2;
    const disableDuration = tDef.disableDuration ?? 8.5;

    const group = new THREE.Group();
    group.position.set(tDef.x, 0, tDef.z);

    const chassisMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f1b2e,
      metalness: 0.84,
      roughness: 0.24,
      clearcoat: 0.65,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // Grounded octagonal pedestal column (minY = 0)
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.14, 8), chassisMat);
    basePlinth.position.y = 0.07;
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    group.add(basePlinth);

    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.86, 8), chassisMat);
    column.position.y = 0.54;
    column.castShadow = true;
    column.receiveShadow = true;
    group.add(column);

    // Glowing collar ring around pedestal top
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.024, 8, 24), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.96;
    group.add(collar);

    // Angled console keyboard deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.46), chassisMat);
    deck.position.set(0, 1.02, 0.04);
    deck.rotation.x = 0.38;
    deck.castShadow = true;
    group.add(deck);

    const deckStrip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.08), trimMat);
    deckStrip.position.set(0, 0.05, 0.12);
    deck.add(deckStrip);

    // Floating holographic display panel above the console
    const holoGroup = new THREE.Group();
    holoGroup.position.set(0, 1.54, 0);

    const holoGeo = new THREE.PlaneGeometry(0.84, 0.46);
    const holoMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoScreen = new THREE.Mesh(holoGeo, holoMat);
    holoGroup.add(holoScreen);

    const wireMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
    });
    const holoFrame = new THREE.LineSegments(new THREE.EdgesGeometry(holoGeo), wireMat);
    holoGroup.add(holoFrame);

    // Inner data bar lines on hologram
    const barPts = [
      new THREE.Vector3(-0.30, 0.10, 0.01),
      new THREE.Vector3(0.24, 0.10, 0.01),
      new THREE.Vector3(-0.30, 0.0, 0.01),
      new THREE.Vector3(0.12, 0.0, 0.01),
      new THREE.Vector3(-0.30, -0.10, 0.01),
      new THREE.Vector3(0.28, -0.10, 0.01),
    ];
    const barGeo = new THREE.BufferGeometry().setFromPoints(barPts);
    const dataBars = new THREE.LineSegments(barGeo, wireMat);
    holoGroup.add(dataBars);

    group.add(holoGroup);

    // Floor interaction zone outer ring
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.08, radius, 40).rotateX(-Math.PI / 2),
      baseRingMat
    );
    baseRing.position.y = 0.045;
    group.add(baseRing);

    // Radial progress ring (fills 0..2PI as player/ghost hacks, or drains during bypass countdown)
    const progressMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const progressMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.25, radius - 0.09, 40, 1, 0, 0.01).rotateX(-Math.PI / 2),
      progressMat
    );
    progressMesh.position.y = 0.055;
    progressMesh.visible = false;
    group.add(progressMesh);

    const pointLight = new THREE.PointLight(0xf59e0b, 3.2, 6.5, 2);
    pointLight.position.set(0, 1.55, 0);
    group.add(pointLight);

    this.levelGroup.add(group);

    // Register compact pedestal collider so characters smoothly step around the console
    this.colliders.push({
      minX: tDef.x - 0.42,
      maxX: tDef.x + 0.42,
      minZ: tDef.z - 0.42,
      maxZ: tDef.z + 0.42,
    });

    // Build visual glowing energy tethers to linked lasers & cameras
    const tethers: TerminalTether[] = [];
    for (const laserId of tDef.targetLaserIds ?? []) {
      const targetLaser = this.lasers.find((l) => l.def.id === laserId);
      if (!targetLaser) continue;
      const midX = (targetLaser.curX1 + targetLaser.curX2) / 2;
      const midZ = (targetLaser.curZ1 + targetLaser.curZ2) / 2;
      const pts = [
        new THREE.Vector3(tDef.x, 1.48, tDef.z),
        new THREE.Vector3((tDef.x + midX) / 2, 2.35, (tDef.z + midZ) / 2),
        new THREE.Vector3(midX, 1.48, midZ),
      ];
      const mat = new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.52,
      });
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      this.levelGroup.add(line);
      tethers.push({ line, mat, targetLaserId: laserId });
    }

    for (const camId of tDef.targetCameraIds ?? []) {
      const targetCam = this.securityCameras.find((c) => c.def.id === camId);
      if (!targetCam) continue;
      const pts = [
        new THREE.Vector3(tDef.x, 1.48, tDef.z),
        new THREE.Vector3((tDef.x + targetCam.def.x) / 2, targetCam.mountY + 0.35, (tDef.z + targetCam.def.z) / 2),
        new THREE.Vector3(targetCam.def.x, targetCam.mountY - 0.25, targetCam.def.z),
      ];
      const mat = new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.52,
      });
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      this.levelGroup.add(line);
      tethers.push({ line, mat, targetCameraId: camId });
    }

    this.terminals.push({
      def: tDef,
      group,
      holoGroup,
      holoMat,
      wireMat,
      trimMat,
      baseRingMat,
      progressMesh,
      progressMat,
      pointLight,
      tethers,
      radius,
      hackDuration,
      disableDuration,
      hackProgress: 0,
      hacked: false,
      hackedTimer: 0,
      lastArcBucket: -1,
    });
  }

  private updateTerminalProgressArc(term: TerminalRuntime, frac: number): void {
    const clamped = Math.max(0, Math.min(1, frac));
    if (clamped <= 0.01) {
      term.progressMesh.visible = false;
      term.lastArcBucket = 0;
      return;
    }
    term.progressMesh.visible = true;
    const bucket = Math.round(clamped * 36);
    if (bucket === term.lastArcBucket) return;
    term.lastArcBucket = bucket;

    const theta = Math.max(0.05, (bucket / 36) * Math.PI * 2);
    term.progressMesh.geometry.dispose();
    term.progressMesh.geometry = new THREE.RingGeometry(
      term.radius - 0.25,
      term.radius - 0.09,
      36,
      1,
      0,
      theta
    ).rotateX(-Math.PI / 2);
  }

  private addCircuitTrace(x1: number, z1: number, x2: number, z2: number, color: THREE.Color): void {
    // Clean orthogonal blueprint L-trace on floor
    const pts = [
      new THREE.Vector3(x1, 0.035, z1),
      new THREE.Vector3(x1, 0.035, z2),
      new THREE.Vector3(x2, 0.035, z2),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.48 });
    this.levelGroup.add(new THREE.Line(geo, mat));
  }

  private enterTitleScreen(): void {
    this.clearLevelEditorVisuals();
    this.screen = 'title';
    this.isEndlessMode = false;
    this.isVaultHeistMode = false;
    this.isCustomLevelMode = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.securityDetection = 0;
    this.audio.stopDynamicSiren();
    this.ghostRecordings = [];
    // Showcase the dramatic Floor 05: Crossfire Nexus as the live animated title backdrop
    this.buildLevelScene(LEVELS[4]);

    // Spawn 3 synchronized holographic ghosts + live thief gliding in sync around the vault
    const outfit = getOutfitById(this.save.equippedOutfit);
    for (let i = 0; i < 3; i++) {
      const pal = GHOST_PALETTE[i];
      const tintedHex = blendGhostColor(pal.hex, outfit.ghostTintHex, 0.28);
      const rig = createCharacterRig(this.models.thief, { ghostColor: tintedHex });
      this.levelGroup.add(rig.root);
      this.showcaseGhosts.push({
        rig,
        phase: i * ((Math.PI * 2) / 3),
        radiusX: 6.0 + i * 1.4,
        radiusZ: 3.4 + (i % 2) * 1.5,
        offsetX: (i - 1) * 1.4,
        offsetZ: 0.8,
      });
    }

    this.ui.showTitle(this.save);
    this.ui.updateMasterTitleBadge(this.masterModifiers, this.masterModeActive);
  }

  private clearLevelEditorVisuals(): void {
    while (this.levelEditorGroup.children.length > 0) {
      const c = this.levelEditorGroup.children[0];
      this.levelEditorGroup.remove(c);
      c.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else (m.material as THREE.Material).dispose();
        }
      });
    }
  }

  public openLevelEditor(): void {
    this.screen = 'level_editor';
    this.paused = false;
    this.isEndlessMode = false;
    this.isVaultHeistMode = false;
    this.isCustomLevelMode = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.ghostRecordings = [];
    this.keys.clear();
    this.clearEditorVisuals();

    if (!this.levelEditor.selectedGuardId && this.levelEditor.workingLevel.guards.length > 0) {
      this.levelEditor.selectedGuardId = this.levelEditor.workingLevel.guards[0].id;
    }

    this.ui.showLevelEditor();
    this.rebuildLevelEditorScene();
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public closeLevelEditor(): void {
    this.clearLevelEditorVisuals();
    this.enterTitleScreen();
  }

  private rebuildLevelEditorScene(): void {
    this.buildLevelScene(cloneLevelDef(this.levelEditor.workingLevel));
    this.startFreshLoopRun();
    // Update guard vision cones & camera sweeps immediately so creators see live sightlines in the editor
    for (const g of this.guards) {
      this.updateGuardCone(g);
    }
    for (const cam of this.securityCameras) {
      this.updateSecurityCameraVisual(cam, 0, FIXED_DT);
    }
    this.refreshLevelEditorOverlay();
  }

  private refreshLevelEditorOverlay(): void {
    if (this.screen !== 'level_editor') return;
    this.levelEditor.buildEditorOverlay(this.levelEditorGroup);
    this.ui.renderLevelEditorState(this.levelEditor.getStatus(), this.savedCustomLevels);
  }

  private saveCurrentCustomFloor(): void {
    const levelCopy = cloneLevelDef(this.levelEditor.workingLevel);
    const name = levelCopy.name.trim().toUpperCase() || 'CUSTOM FLOOR';
    levelCopy.name = name;
    const now = Date.now();

    const existingIdx = this.levelEditor.activeEntryId
      ? this.savedCustomLevels.findIndex((e) => e.id === this.levelEditor.activeEntryId)
      : this.savedCustomLevels.findIndex((e) => e.name === name);

    if (existingIdx >= 0) {
      this.savedCustomLevels[existingIdx] = {
        ...this.savedCustomLevels[existingIdx],
        name,
        updatedAt: now,
        level: levelCopy,
      };
      this.levelEditor.activeEntryId = this.savedCustomLevels[existingIdx].id;
    } else {
      const id = `floor_${now.toString(36)}`;
      this.savedCustomLevels.unshift({
        id,
        name,
        updatedAt: now,
        level: levelCopy,
      });
      this.levelEditor.activeEntryId = id;
    }

    void persistCustomLevels(this.savedCustomLevels);
    this.refreshLevelEditorOverlay();
    this.ui.showToast(`SAVED FLOOR: ${name}`, 'success');
  }

  public testCustomLevel(): void {
    this.clearLevelEditorVisuals();
    this.isEndlessMode = false;
    this.isVaultHeistMode = false;
    this.isCustomLevelMode = true;
    this.masterModeActive = false;
    this.screen = 'playing';
    this.paused = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.ghostRecordings = [];
    this.totalLoopsUsed = 1;
    this.sneakToggled = false;
    this.ui.setSneakActive(false);

    const testDef = cloneLevelDef(this.levelEditor.workingLevel);
    this.buildLevelScene(testDef);
    this.startFreshLoopRun();
    this.ui.showPlaying(true);
    this.ui.showToast(`TESTING: ${testDef.name}`, 'success');
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public setLaserVaultDifficulty(difficulty: LaserVaultDifficulty): void {
    this.laserVaultDifficulty = difficulty;
    this.ui.setLaserVaultDifficulty(difficulty);
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  private isHardcoreLaserVaultActive(): boolean {
    return (
      !this.isCustomLevelMode &&
      !this.isEndlessMode &&
      this.levelIndex === LASER_VAULT_INDEX &&
      this.laserVaultDifficulty === 'hardcore'
    );
  }

  public startLevel(index?: number): void {
    const idx = index !== undefined ? Math.max(0, Math.min(LEVELS.length - 1, index)) : this.levelIndex;
    this.clearLevelEditorVisuals();
    this.isEndlessMode = false;
    this.isVaultHeistMode = false;
    this.isCustomLevelMode = false;
    this.levelIndex = idx;
    this.screen = 'playing';
    this.paused = false;
    this.ghostEditorOpen = false;
    this.recordingCoopGhost = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.securityDetection = 0;
    this.ghostRecordings = [];
    this.totalLoopsUsed = 1;
    this.sneakToggled = false;
    this.ui.setSneakActive(false);

    this.save.currentLevel = idx;
    void persistSaveData(this.save);

    const levelToBuild =
      idx === LASER_VAULT_INDEX ? getLaserVaultLevel(this.laserVaultDifficulty) : LEVELS[idx];
    this.buildLevelScene(levelToBuild);
    this.startFreshLoopRun();
    this.ui.showPlaying(false);
    if (this.masterModeActive) {
      const mult = computeMasterMultiplierFromMods(this.masterModifiers);
      this.ui.showToast(`MASTER HEIST (${mult.toFixed(2)}×): ${levelToBuild.name}`, 'alert');
    } else if (idx === LASER_VAULT_INDEX && this.laserVaultDifficulty !== 'standard') {
      this.ui.showToast(`${levelToBuild.code}: ${levelToBuild.name}`, 'alert');
    } else {
      this.ui.showToast(`${levelToBuild.code}: ${levelToBuild.name}`, 'info');
    }
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  private getActiveMasterModifierCount(): number {
    return (
      (this.masterModifiers.zeroGadgets ? 1 : 0) +
      (this.masterModifiers.tightLoop ? 1 : 0) +
      (this.masterModifiers.doubleGuardSpeed ? 1 : 0)
    );
  }

  private getLoopDuration(): number {
    return this.masterModeActive && this.masterModifiers.tightLoop ? 10.0 : LOOP_DURATION;
  }

  private isZeroGadgetsActive(): boolean {
    return this.masterModeActive && this.masterModifiers.zeroGadgets;
  }

  private getGuardSpeedMultiplier(): number {
    return this.masterModeActive && this.masterModifiers.doubleGuardSpeed ? 2.0 : 1.0;
  }

  public openMasterModal(initialTab: 'setup' | 'leaderboard' = 'setup'): void {
    this.ui.openMasterModal(
      this.masterModifiers,
      this.save,
      this.ui.getSelectedLevelIndex(),
      this.masterLeaderboardState,
      initialTab
    );
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public openMasterLeaderboard(): void {
    this.openMasterModal('leaderboard');
  }

  public setMasterModifiers(partial: Partial<MasterModifiers>): void {
    this.masterModifiers = {
      ...this.masterModifiers,
      ...partial,
    };
    this.ui.renderMasterModal(this.masterModifiers, this.save);
    this.ui.updateMasterTitleBadge(this.masterModifiers, this.masterModeActive);
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public applyMasterPreset(preset: MasterPresetId): void {
    if (preset === 'purist') {
      this.masterModifiers = { zeroGadgets: true, tightLoop: false, doubleGuardSpeed: false };
    } else if (preset === 'chrono_blitz') {
      this.masterModifiers = { zeroGadgets: false, tightLoop: true, doubleGuardSpeed: false };
    } else if (preset === 'apex_patrol') {
      this.masterModifiers = { zeroGadgets: false, tightLoop: false, doubleGuardSpeed: true };
    } else {
      this.masterModifiers = { zeroGadgets: true, tightLoop: true, doubleGuardSpeed: true };
    }
    this.ui.renderMasterModal(this.masterModifiers, this.save);
    this.ui.updateMasterTitleBadge(this.masterModifiers, this.masterModeActive);
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public startMasterHeist(modifiers?: Partial<MasterModifiers>, levelIndex?: number): void {
    if (modifiers) {
      this.masterModifiers = {
        ...this.masterModifiers,
        ...modifiers,
      };
    }
    if (this.getActiveMasterModifierCount() === 0) {
      this.masterModifiers.tightLoop = true;
    }
    this.masterModeActive = true;
    this.ui.updateMasterTitleBadge(this.masterModifiers, true);
    const targetIdx = levelIndex !== undefined ? levelIndex : this.ui.getSelectedLevelIndex();
    this.startLevel(targetIdx);
  }

  public startEndless(seed?: number): void {
    this.clearLevelEditorVisuals();
    this.isEndlessMode = true;
    this.isVaultHeistMode = false;
    this.isCustomLevelMode = false;
    this.endlessFloor = 1;
    this.endlessStreak = 0;
    this.endlessRunSeed =
      seed !== undefined ? seed >>> 0 : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    this.loadEndlessFloor(this.endlessFloor);
  }

  private restartCurrentEndlessFloor(): void {
    this.isEndlessMode = true;
    this.isVaultHeistMode = false;
    this.screen = 'playing';
    this.paused = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.ghostRecordings = [];
    this.totalLoopsUsed = 1;
    this.sneakToggled = false;
    this.ui.setSneakActive(false);
    this.buildLevelScene(this.currentLevel);
    this.startFreshLoopRun();
    this.ui.showPlaying();
    this.ui.showToast(`${this.currentLevel.code}: ${this.currentLevel.name}`, 'info');
  }

  private startNextEndlessFloor(): void {
    this.endlessFloor++;
    this.loadEndlessFloor(this.endlessFloor);
  }

  private loadEndlessFloor(floorNum: number): void {
    const proceduralLevel = generateEndlessLevel(floorNum, this.endlessRunSeed);
    this.isEndlessMode = true;
    this.isVaultHeistMode = false;
    this.screen = 'playing';
    this.paused = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.ghostRecordings = [];
    this.totalLoopsUsed = 1;
    this.sneakToggled = false;
    this.ui.setSneakActive(false);

    this.buildLevelScene(proceduralLevel);
    this.startFreshLoopRun();
    this.ui.showPlaying();
    this.ui.showToast(`${proceduralLevel.code}: ${proceduralLevel.name}`, 'success');
  }

  public startVaultHeist(seed?: number): void {
    this.clearLevelEditorVisuals();
    this.isVaultHeistMode = true;
    this.isEndlessMode = false;
    this.isCustomLevelMode = false;
    this.vaultDepth = 1;
    this.vaultStreak = 0;
    this.vaultRunSeed =
      seed !== undefined ? seed >>> 0 : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    this.loadVaultHeistFloor(this.vaultDepth);
  }

  private restartCurrentVaultHeistFloor(): void {
    this.isVaultHeistMode = true;
    this.isEndlessMode = false;
    this.screen = 'playing';
    this.paused = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.ghostRecordings = [];
    this.totalLoopsUsed = 1;
    this.sneakToggled = false;
    this.ui.setSneakActive(false);
    this.buildLevelScene(this.currentLevel);
    this.startFreshLoopRun();
    this.ui.showPlaying();
    this.ui.showToast(`${this.currentLevel.code}: ${this.currentLevel.name}`, 'info');
  }

  private startNextVaultHeistFloor(): void {
    this.vaultDepth++;
    this.loadVaultHeistFloor(this.vaultDepth);
  }

  private loadVaultHeistFloor(depthNum: number): void {
    const proceduralVault = generateVaultHeistLevel(depthNum, this.vaultRunSeed);
    this.isVaultHeistMode = true;
    this.isEndlessMode = false;
    this.screen = 'playing';
    this.paused = false;
    this.ghostEditorOpen = false;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.ghostRecordings = [];
    this.totalLoopsUsed = 1;
    this.sneakToggled = false;
    this.ui.setSneakActive(false);

    this.buildLevelScene(proceduralVault);
    this.startFreshLoopRun();
    this.ui.showPlaying();
    this.ui.showToast(`${proceduralVault.code}: ${proceduralVault.name}`, 'success');
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public equipOutfit(outfitId: string): boolean {
    const outfit = getOutfitById(outfitId);
    if (outfit.id !== outfitId) return false;
    const sRanks = countTotalSRanks(this.save, LEVELS);
    if (!isOutfitUnlocked(outfit, sRanks)) return false;

    this.save.equippedOutfit = outfit.id;
    void persistSaveData(this.save);
    if (this.playerRig) {
      applyOutfitToRig(this.playerRig, outfit);
    }
    if (this.screen === 'title' && this.showcaseGhosts.length > 0) {
      // Refresh showcase ghosts' subtle tint
      for (const sg of this.showcaseGhosts) {
        this.levelGroup.remove(sg.rig.root);
      }
      this.showcaseGhosts = [];
      for (let i = 0; i < 3; i++) {
        const pal = GHOST_PALETTE[i];
        const tintedHex = blendGhostColor(pal.hex, outfit.ghostTintHex, 0.28);
        const rig = createCharacterRig(this.models.thief, { ghostColor: tintedHex });
        this.levelGroup.add(rig.root);
        this.showcaseGhosts.push({
          rig,
          phase: i * ((Math.PI * 2) / 3),
          radiusX: 6.0 + i * 1.4,
          radiusZ: 3.4 + (i % 2) * 1.5,
          offsetX: (i - 1) * 1.4,
          offsetZ: 0.8,
        });
      }
    }
    this.ui.refreshCustomizeModal(this.save);
    this.ui.showToast(`OUTFIT EQUIPPED: ${outfit.name}`, 'success');
    return true;
  }

  public equipTrail(trailId: string): boolean {
    const trail = getTrailById(trailId);
    if (trail.id !== trailId) return false;
    const sRanks = countTotalSRanks(this.save, LEVELS);
    if (!isTrailUnlocked(trail, sRanks)) return false;

    this.save.equippedTrail = trail.id;
    void persistSaveData(this.save);
    this.ui.refreshCustomizeModal(this.save);
    this.ui.showToast(`TRAIL EQUIPPED: ${trail.name}`, 'success');
    return true;
  }

  private resetPlayerToSpawn(): void {
    this.playerX = this.currentLevel.spawn.x;
    this.playerZ = this.currentLevel.spawn.z;
    this.playerRotY = Math.PI; // Facing north into museum
    this.playerSpeed = 0;
    this.playerInExit = false;
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerRotY;
  }

  private rebuildGhostRigs(): void {
    for (const g of this.ghosts) {
      this.levelGroup.remove(g.rig.root);
    }
    const outfit = getOutfitById(this.save.equippedOutfit);
    this.ghosts = this.ghostRecordings.map((rec) => {
      const tintedHex = rec.isCoop
        ? rec.colorHex
        : blendGhostColor(rec.colorHex, outfit.ghostTintHex, 0.28);
      const rig = createCharacterRig(this.models.thief, { ghostColor: tintedHex });
      let coopBeacon: THREE.Mesh | undefined;
      if (rec.isCoop) {
        const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
        const beaconMat = new THREE.MeshBasicMaterial({
          color: rec.colorHex,
          transparent: true,
          opacity: 0.95,
        });
        coopBeacon = new THREE.Mesh(beaconGeo, beaconMat);
        coopBeacon.position.set(0, 2.28, 0);
        rig.root.add(coopBeacon);

        const haloGeo = new THREE.RingGeometry(0.24, 0.31, 24).rotateX(-Math.PI / 2);
        const haloMat = new THREE.MeshBasicMaterial({
          color: rec.colorHex,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.position.set(0, 2.28, 0);
        rig.root.add(halo);
      }
      this.levelGroup.add(rig.root);
      return {
        recording: rec,
        rig,
        x: this.currentLevel.spawn.x,
        z: this.currentLevel.spawn.z,
        rotY: Math.PI,
        crouching: false,
        hasDiamond: false,
        inExit: false,
        trailTimer: 0,
        coopBeacon,
        autoDecoyCooldown: 3.0,
        autoTripwireCooldown: 3.8,
      };
    });
  }

  private clearActiveHolograms(): void {
    for (const h of this.holograms) {
      this.levelGroup.remove(h.rig.root);
      h.outerRing.geometry.dispose();
      (h.outerRing.material as THREE.Material).dispose();
      h.beamCone.geometry.dispose();
      (h.beamCone.material as THREE.Material).dispose();
    }
    this.holograms = [];
  }

  private clearActiveGadgets(): void {
    for (const m of this.empMines) {
      this.levelGroup.remove(m.group);
      if (m.pulseSphere) {
        this.levelGroup.remove(m.pulseSphere);
        m.pulseSphere.geometry.dispose();
        (m.pulseSphere.material as THREE.Material).dispose();
      }
      if (m.pulseRing) {
        this.levelGroup.remove(m.pulseRing);
        m.pulseRing.geometry.dispose();
        (m.pulseRing.material as THREE.Material).dispose();
      }
    }
    this.empMines = [];

    for (const sc of this.smokeClouds) {
      this.levelGroup.remove(sc.group);
      sc.coreMesh.geometry.dispose();
      (sc.coreMesh.material as THREE.Material).dispose();
      sc.floorRing.geometry.dispose();
      (sc.floorRing.material as THREE.Material).dispose();
      for (const p of sc.puffs) {
        p.sprite.material.dispose();
      }
    }
    this.smokeClouds = [];

    for (const cb of this.cutterBeams) {
      this.levelGroup.remove(cb.group);
      cb.beamMesh.geometry.dispose();
      (cb.beamMesh.material as THREE.Material).dispose();
      cb.coreMesh.geometry.dispose();
      (cb.coreMesh.material as THREE.Material).dispose();
      cb.impactMesh.geometry.dispose();
      (cb.impactMesh.material as THREE.Material).dispose();
    }
    this.cutterBeams = [];

    for (const hb of this.hackerBeams) {
      this.levelGroup.remove(hb.line);
      hb.line.geometry.dispose();
      hb.mat.dispose();
    }
    this.hackerBeams = [];

    for (const tw of this.cloneTripwires) {
      this.levelGroup.remove(tw.group);
      tw.beamMesh.geometry.dispose();
      tw.beamMat.dispose();
    }
    this.cloneTripwires = [];

    for (const cd of this.cloneDecoyPulses) {
      this.levelGroup.remove(cd.group);
      cd.ringMesh.geometry.dispose();
      cd.ringMat.dispose();
      cd.coreMesh.geometry.dispose();
      cd.coreMat.dispose();
    }
    this.cloneDecoyPulses = [];
  }

  private startFreshLoopRun(): void {
    this.loopElapsed = 0;
    this.tickIndex = 0;
    this.currentRecording = [];
    this.diamondGrabbed = false;
    this.diamondCarrier = 'none';
    this.pendingPing = false;
    this.pingCooldown = 0;
    const activeSynergies = this.getActiveSynergyIds();
    const zeroGadgets = this.isZeroGadgetsActive();
    this.hologramCharges = zeroGadgets ? 0 : HOLO_MAX_CHARGES + (activeSynergies.includes('coop_sync') ? 1 : 0);
    this.hologramCooldown = 0;
    this.pendingHoloDeploy = null;
    this.empCharges = zeroGadgets ? 0 : EMP_MAX_CHARGES;
    this.empCooldown = 0;
    this.pendingEmpDeploy = null;
    this.smokeCharges = zeroGadgets ? 0 : SMOKE_MAX_CHARGES;
    this.smokeCooldown = 0;
    this.pendingSmokeDeploy = null;
    this.cutterCharges = zeroGadgets ? 0 : CUTTER_MAX_CHARGES;
    this.cutterCooldown = 0;
    this.pendingCutterUse = null;
    this.hackerCharges = zeroGadgets ? 0 : HACKER_MAX_CHARGES;
    this.hackerCooldown = 0;
    this.pendingHackerUse = null;
    this.tripwireCharges = zeroGadgets ? 0 : 2;
    this.tripwireCooldown = 0;
    this.cloneDecoyCooldown = 0;
    this.pendingCloneDecoyUse = null;
    this.pendingTripwireDeploy = null;
    this.ui.setAdRechargeVisible(isInPlayablesEnv() && !zeroGadgets);
    this.currentDangerLevel = 0;
    this.currentGuardThreat = 0;
    this.securityDetection = 0;
    this.victoryCinematicActive = false;
    this.victoryPendingStats = null;
    this.clearActiveHolograms();
    this.clearActiveGadgets();
    if (this.diamondNode) this.diamondNode.visible = true;

    this.resetPlayerToSpawn();
    this.rebuildGhostRigs();

    // Reset guards to exact initial state so every loop is 100% deterministic
    for (const g of this.guards) {
      const start = g.def.waypoints[0];
      const next = g.def.waypoints[1] ?? start;
      g.x = start.x;
      g.z = start.z;
      g.rotY = Math.atan2(next.x - start.x, next.z - start.z);
      g.wpIndex = 1 % g.def.waypoints.length;
      g.pauseTimer = 0;
      g.distractTarget = null;
      g.distractTimer = 0;
      g.investigatingHolo = false;
      g.alertGlow = 0;
      g.knockbackVx = 0;
      g.knockbackVz = 0;
      g.staggerTimer = 0;
      g.staggerMax = GUARD_STAGGER_DURATION;
      g.radioCorruptTimer = 0;
      g.patrolReverseTimer = 0;
      g.patrolDir = 1;
      g.corruptDetectGrace = 0;
      g.tripwireSlowTimer = 0;
      g.rig.root.position.set(g.x, 0, g.z);
      g.rig.root.rotation.y = g.rotY;
    }

    for (const d of this.doors) {
      d.isOpen = false;
      d.wasOpen = false;
      d.openAmount = 0;
      d.cutterBypassTimer = 0;
      d.mesh.position.y = 1.15;
    }

    for (const l of this.lasers) {
      l.empDisabledTimer = 0;
      l.cutterDisabledTimer = 0;
    }

    for (const term of this.terminals) {
      term.hackProgress = 0;
      term.hacked = false;
      term.hackedTimer = 0;
      this.updateTerminalProgressArc(term, 0);
      term.holoMat.color.setHex(0xf59e0b);
      term.wireMat.color.setHex(0xfbbf24);
      term.trimMat.color.setHex(0xf59e0b);
      term.baseRingMat.color.setHex(0xf59e0b);
      term.pointLight.color.setHex(0xf59e0b);
      for (const tether of term.tethers) {
        tether.mat.color.setHex(0xf59e0b);
        tether.mat.opacity = 0.52;
      }
    }

    this.audio.resetPulsePhase();

    // Reset moving lasers and security cameras to loop t=0 phase immediately
    this.updateLasersTransform(0);
    for (const cam of this.securityCameras) {
      cam.lockedHoloId = null;
      cam.empDisabledTimer = 0;
      cam.hackedTimer = 0;
      cam.hackedRing.visible = false;
      cam.hackedLabelSprite.visible = false;
      cam.currentAngle = cam.def.baseAngle + Math.sin(cam.def.phase ?? 0) * cam.def.sweepArc;
      cam.hackedFrozenAngle = cam.currentAngle;
      this.updateSecurityCameraVisual(cam, 0, FIXED_DT);
    }
  }

  private triggerRewindFx(isAlarm: boolean): void {
    this.rewindFxDuration = isAlarm ? 0.44 : 0.58;
    this.rewindFxTimer = this.rewindFxDuration;
    this.rewindFxMode = isAlarm ? 1 : 0;
    this.audio.playRewindGlitch(isAlarm);
    this.audio.playRewindShockwave(isAlarm);
    if (isAlarm) {
      this.ui.flashAlarm();
    } else {
      this.audio.play('rewind');
      this.ui.flashRewind();
    }
  }

  /**
   * Spawns a dynamic 3D expanding neon shockwave dome + dual floor rings + radial particle burst
   * synced with the chromatic aberration rewind transition that physically pushes away nearby guards.
   */
  private spawnRewindShockwave(
    originX: number,
    originZ: number,
    isAlarm: boolean,
    maxRadius = SHOCKWAVE_MAX_RADIUS
  ): void {
    const primaryHex = isAlarm ? 0xff2a55 : 0x22d3ee;
    const secondaryHex = isAlarm ? 0xf97316 : 0x8b5cf6;

    // 1. Expanding 3D Fresnel energy dome
    const domeGeo = new THREE.SphereGeometry(1.0, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const domeMat = createRewindShockwaveMaterial(primaryHex, secondaryHex);
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.set(originX, 0.04, originZ);
    dome.scale.set(0.45, 0.45, 0.45);
    this.levelGroup.add(dome);

    // 2. Primary leading ground-hugging glowing torus shockwave ring
    const ringGeo = new THREE.TorusGeometry(1.0, 0.085, 10, 48);
    ringGeo.rotateX(Math.PI / 2);
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const groundRing = new THREE.Mesh(ringGeo, groundRingMat);
    groundRing.position.set(originX, 0.14, originZ);
    groundRing.scale.set(0.45, 1.0, 0.45);
    this.levelGroup.add(groundRing);

    // 2b. Secondary trailing neon harmonic counter-ring
    const secRingGeo = new THREE.TorusGeometry(1.0, 0.055, 8, 44);
    secRingGeo.rotateX(Math.PI / 2);
    const secondaryRingMat = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const secondaryRing = new THREE.Mesh(secRingGeo, secondaryRingMat);
    secondaryRing.position.set(originX, 0.34, originZ);
    secondaryRing.scale.set(0.32, 1.0, 0.32);
    this.levelGroup.add(secondaryRing);

    // 3. Outward radial neon particle & scanline burst + bloom & camera shake impulse
    this.shockwaveBloomBoost = Math.max(this.shockwaveBloomBoost, isAlarm ? 0.38 : 0.46);
    this.shockwaveCamShake = Math.max(this.shockwaveCamShake, isAlarm ? 0.34 : 0.26);
    const moteCount = maxRadius >= SHOCKWAVE_MAX_RADIUS ? 26 : 14;
    for (let k = 0; k < moteCount; k++) {
      const ang = (k / moteCount) * Math.PI * 2 + Math.random() * 0.14;
      const rad = 0.35 + Math.random() * 0.55;
      const radialSpd = 6.5 + Math.random() * 5.8;
      this.spawnGlowMote(
        originX + Math.cos(ang) * rad,
        0.22 + Math.random() * 1.1,
        originZ + Math.sin(ang) * rad,
        k % 3 === 0 ? 0xffffff : k % 2 === 0 ? primaryHex : secondaryHex,
        0.34 + Math.random() * 0.2,
        0.56 + Math.random() * 0.24,
        {
          vx: Math.cos(ang) * radialSpd,
          vy: 0.65 + Math.random() * 1.35,
          vz: Math.sin(ang) * radialSpd,
        }
      );
    }
    const scanCount = maxRadius >= SHOCKWAVE_MAX_RADIUS ? 16 : 8;
    for (let s = 0; s < scanCount; s++) {
      const ang = (s / scanCount) * Math.PI * 2;
      this.spawnHoloScanlineParticle(
        originX + Math.cos(ang) * 0.9,
        0.28 + Math.random() * 1.25,
        originZ + Math.sin(ang) * 0.9,
        s % 2 === 0 ? primaryHex : secondaryHex,
        0.52,
        false,
        ang
      );
    }

    this.shockwaves.push({
      dome,
      domeMat,
      groundRing,
      groundRingMat,
      secondaryRing,
      secondaryRingMat,
      originX,
      originZ,
      age: 0,
      maxAge: SHOCKWAVE_DURATION,
      maxRadius,
      isAlarm,
      hitGuardIds: new Set<string>(),
    });
  }

  private updateRewindShockwaves(dt: number): void {
    if (this.shockwaveBloomBoost > 0) {
      this.shockwaveBloomBoost = Math.max(0, this.shockwaveBloomBoost - dt * 0.92);
    }
    if (this.shockwaveCamShake > 0) {
      this.shockwaveCamShake = Math.max(0, this.shockwaveCamShake - dt * 0.82);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        this.levelGroup.remove(sw.dome);
        this.levelGroup.remove(sw.groundRing);
        this.levelGroup.remove(sw.secondaryRing);
        sw.dome.geometry.dispose();
        sw.domeMat.dispose();
        sw.groundRing.geometry.dispose();
        sw.groundRingMat.dispose();
        sw.secondaryRing.geometry.dispose();
        sw.secondaryRingMat.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }

      const p = sw.age / sw.maxAge;
      const easeOut = 1 - Math.pow(1 - p, 2.35);
      const radius = 0.45 + easeOut * (sw.maxRadius - 0.45);

      sw.dome.scale.set(radius, Math.max(0.65, radius * 0.44), radius);
      sw.domeMat.uniforms.uProgress.value = p;
      sw.domeMat.uniforms.uTime.value = this.simTime;

      sw.groundRing.scale.set(radius, 1.0, radius);
      sw.groundRingMat.opacity = Math.pow(1 - p, 1.1) * 0.96;

      // Trailing counter-ring lags slightly behind the leading shockfront and rises subtly
      const trailRadius = Math.max(0.32, radius * 0.78);
      sw.secondaryRing.scale.set(trailRadius, 1.0, trailRadius);
      sw.secondaryRing.position.y = 0.28 + easeOut * 0.42;
      sw.secondaryRingMat.opacity = Math.pow(1 - p, 1.25) * 0.86;

      // Physically push away nearby guards as the expanding shockwave front sweeps past them
      for (const g of this.guards) {
        if (sw.hitGuardIds.has(g.def.id)) continue;
        const dx = g.x - sw.originX;
        const dz = g.z - sw.originZ;
        const dist = Math.hypot(dx, dz);
        if (dist <= radius + 0.75 && dist <= sw.maxRadius + 0.6) {
          sw.hitGuardIds.add(g.def.id);
          const nx = dist > 0.05 ? dx / dist : Math.sin(g.rotY + Math.PI);
          const nz = dist > 0.05 ? dz / dist : Math.cos(g.rotY + Math.PI);
          const prox = Math.max(0.38, 1 - dist / (sw.maxRadius + 1.2));
          const impulse = 10.5 + prox * 8.0;
          g.knockbackVx = nx * impulse;
          g.knockbackVz = nz * impulse;
          g.staggerMax = GUARD_STAGGER_DURATION;
          g.staggerTimer = GUARD_STAGGER_DURATION;
          g.distractTarget = null;
          g.distractTimer = 0;

          // Dramatic impact burst on pushed guard
          const impactHex = sw.isAlarm ? 0xff5c7a : 0x38bdf8;
          this.spawnPulseRing(g.x, g.z, impactHex, 0.48);
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2;
            this.spawnGlowMote(
              g.x + (Math.random() - 0.5) * 0.45,
              0.7 + Math.random() * 0.75,
              g.z + (Math.random() - 0.5) * 0.45,
              k % 2 === 0 ? 0xffffff : impactHex,
              0.28,
              0.48,
              {
                vx: nx * 3.2 + Math.cos(ang) * 2.2,
                vy: 1.1 + Math.random() * 1.4,
                vz: nz * 3.2 + Math.sin(ang) * 2.2,
              }
            );
          }
          for (let sp = 0; sp < 4; sp++) {
            this.spawnSpark(g.x, 1.0 + Math.random() * 0.5, g.z);
          }
        }
      }
    }
  }

  // ==================== GHOST PLAYBACK EDITOR ====================

  public openGhostEditor(ghostIndex?: number): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive) return false;
    if (this.ghostRecordings.length === 0) {
      this.ui.showToast('RECORD AT LEAST 1 GHOST LOOP FIRST', 'info');
      return false;
    }

    this.ghostEditorOpen = true;
    this.editorPlaying = false;
    this.editorDraggingWpIdx = null;
    this.editorDragPointerId = null;
    this.keys.clear();

    // Clone current recordings so edits can be previewed live and applied or cancelled cleanly
    this.editorWorkingCopy = this.ghostRecordings.map((rec) => ({
      id: rec.id,
      colorHex: rec.colorHex,
      colorCss: rec.colorCss,
      frames: rec.frames.map((f) => ({
        ...f,
        holoDeployed: f.holoDeployed ? { ...f.holoDeployed } : null,
      })),
    }));

    const targetIdx =
      ghostIndex !== undefined
        ? Math.max(0, Math.min(this.editorWorkingCopy.length - 1, ghostIndex))
        : this.editorWorkingCopy.length - 1;
    this.editorSelectedIdx = targetIdx;
    this.editorTime = 0;

    this.ui.showGhostEditor();
    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
    return true;
  }

  public closeGhostEditor(apply = false): void {
    if (!this.ghostEditorOpen) return;
    this.ghostEditorOpen = false;
    this.editorPlaying = false;
    this.editorDraggingWpIdx = null;
    this.editorDragPointerId = null;
    this.clearEditorVisuals();
    this.ui.hideGhostEditor();

    if (apply && this.editorWorkingCopy.length > 0) {
      for (const rec of this.editorWorkingCopy) {
        this.recomputeRecordingKinematics(rec);
      }
      this.ghostRecordings = this.editorWorkingCopy;
      this.editorWorkingCopy = [];
      this.triggerRewindFx(false);
      this.startFreshLoopRun();
      this.spawnRewindShockwave(this.playerX, this.playerZ, false);
      this.ui.showToast('GHOST TIMELINE UPDATED — STARTING HEIST', 'success');
    } else {
      this.editorWorkingCopy = [];
      // Restore active loop visuals cleanly
      this.rebuildGhostRigs();
      this.ui.showToast('EDITOR CLOSED', 'info');
    }
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  private selectEditorGhost(ghostIdx: number): void {
    if (!this.ghostEditorOpen) return;
    if (ghostIdx < 0 || ghostIdx >= this.editorWorkingCopy.length) return;
    this.editorSelectedIdx = ghostIdx;
    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
  }

  private clearEditorVisuals(): void {
    while (this.editorVisualGroup.children.length > 0) {
      const child = this.editorVisualGroup.children[0];
      this.editorVisualGroup.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else (mesh.material as THREE.Material).dispose();
        }
      });
    }
    this.editorWaypoints = [];
  }

  private rebuildEditorVisuals(): void {
    this.clearEditorVisuals();
    const rec = this.editorWorkingCopy[this.editorSelectedIdx];
    if (!rec || rec.frames.length === 0) return;

    // 1. Glowing 3D path ribbon for the selected ghost (and subtle faint paths for other ghosts)
    this.editorWorkingCopy.forEach((otherRec, idx) => {
      if (otherRec.frames.length < 2) return;
      const isSelected = idx === this.editorSelectedIdx;
      const pts: THREE.Vector3[] = [];
      const stride = isSelected ? 3 : 6;
      for (let i = 0; i < otherRec.frames.length; i += stride) {
        const f = otherRec.frames[i];
        pts.push(new THREE.Vector3(f.x, isSelected ? 0.18 : 0.1, f.z));
      }
      const last = otherRec.frames[otherRec.frames.length - 1];
      pts.push(new THREE.Vector3(last.x, isSelected ? 0.18 : 0.1, last.z));

      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: otherRec.colorHex,
        transparent: true,
        opacity: isSelected ? 0.95 : 0.28,
      });
      this.editorVisualGroup.add(new THREE.Line(lineGeo, lineMat));
    });

    // 2. Action markers along the selected ghost's 3D path (Ping rings & Hologram diamonds)
    for (let i = 0; i < rec.frames.length; i++) {
      const f = rec.frames[i];
      if (f.pinged) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.56, 24).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          })
        );
        ring.position.set(f.x, 0.16, f.z);
        this.editorVisualGroup.add(ring);
      }
      if (f.holoDeployed) {
        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshBasicMaterial({
            color: 0xa78bfa,
            transparent: true,
            opacity: 0.92,
          })
        );
        beacon.position.set(f.holoDeployed.x, 0.72, f.holoDeployed.z);
        this.editorVisualGroup.add(beacon);
      }
    }

    // 3. Draggable 3D Waypoint Handles every ~2.0 seconds along the selected ghost's path
    const stepFrames = 120; // 2.0s at 60Hz
    const maxIdx = rec.frames.length - 1;
    const wpIndices: number[] = [];
    for (let fi = 0; fi <= maxIdx; fi += stepFrames) {
      wpIndices.push(fi);
    }
    if (wpIndices[wpIndices.length - 1] !== maxIdx && maxIdx > 20) {
      wpIndices.push(maxIdx);
    }

    for (const fi of wpIndices) {
      const f = rec.frames[fi];
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 14, 14),
        new THREE.MeshBasicMaterial({
          color: rec.colorHex,
          transparent: true,
          opacity: 0.92,
        })
      );
      sphere.position.set(f.x, 0.34, f.z);
      this.editorVisualGroup.add(sphere);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.48, 24).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
        })
      );
      ring.position.set(f.x, 0.12, f.z);
      this.editorVisualGroup.add(ring);

      this.editorWaypoints.push({ frameIndex: fi, mesh: sphere, ring });
    }
  }

  private applyEditorPreviewAtTime(): void {
    const tick = Math.max(0, Math.round(this.editorTime * 60));

    // Position all ghosts using the working copy at editorTime
    for (let i = 0; i < this.ghosts.length; i++) {
      const rec = this.editorWorkingCopy[i];
      const g = this.ghosts[i];
      if (!rec || rec.frames.length === 0) continue;
      const fIdx = Math.min(tick, rec.frames.length - 1);
      const frame = rec.frames[fIdx];
      g.x = frame.x;
      g.z = frame.z;
      g.rotY = frame.rotY;
      g.crouching = frame.crouching;
      g.rig.root.position.set(g.x, 0, g.z);
      g.rig.root.rotation.y = g.rotY;
      animateCharacterRig(g.rig, this.simTime, frame.speed, frame.crouching, false, false, FIXED_DT, 1.0);
    }

    // Preview moving lasers and swiveling cameras at this exact timestamp
    this.updateLasersTransform(this.editorTime);
    const camMult = this.getGuardSpeedMultiplier();
    for (const cam of this.securityCameras) {
      cam.active = true;
      cam.currentAngle =
        cam.def.baseAngle +
        Math.sin(this.editorTime * cam.def.sweepSpeed * camMult + (cam.def.phase ?? 0)) * cam.def.sweepArc;
      this.updateSecurityCameraVisual(cam, this.editorTime, FIXED_DT);
    }

    // Highlight nearest waypoint handle to cursor
    for (const wp of this.editorWaypoints) {
      const isNear = Math.abs(wp.frameIndex - tick) <= 45;
      const s = isNear ? 1.32 : 1.0;
      wp.mesh.scale.setScalar(s);
      wp.ring.scale.setScalar(s);
    }

    this.syncGhostEditorUI();
  }

  private syncGhostEditorUI(): void {
    if (!this.ghostEditorOpen) return;
    this.ui.renderGhostEditorState(
      this.editorWorkingCopy,
      this.editorSelectedIdx,
      this.editorTime,
      this.editorPlaying,
      this.getLoopDuration(),
      this.isZeroGadgetsActive()
    );
  }

  private getPointerNdc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
  }

  private pickEditorWaypoint(clientX: number, clientY: number): number | null {
    if (this.editorWaypoints.length === 0) return null;
    const ndc = this.getPointerNdc(clientX, clientY);
    this.editorRaycaster.setFromCamera(ndc, this.camera);
    const meshes = this.editorWaypoints.map((w) => w.mesh);
    const hits = this.editorRaycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const idx = this.editorWaypoints.findIndex((w) => w.mesh === hitObj);
      if (idx >= 0) return idx;
    }
    // Generous floor-proximity fallback so touch & mouse grabs feel effortless
    const floorPt = this.raycastEditorFloor(clientX, clientY);
    if (!floorPt) return null;
    let bestIdx: number | null = null;
    let bestDist = 1.15;
    for (let i = 0; i < this.editorWaypoints.length; i++) {
      const m = this.editorWaypoints[i].mesh;
      const d = Math.hypot(m.position.x - floorPt.x, m.position.z - floorPt.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private raycastEditorFloor(clientX: number, clientY: number): THREE.Vector3 | null {
    const ndc = this.getPointerNdc(clientX, clientY);
    this.editorRaycaster.setFromCamera(ndc, this.camera);
    const pt = new THREE.Vector3();
    return this.editorRaycaster.ray.intersectPlane(this.editorFloorPlane, pt);
  }

  private dragEditorWaypointTo(wpIdx: number, targetX: number, targetZ: number): void {
    const rec = this.editorWorkingCopy[this.editorSelectedIdx];
    const wp = this.editorWaypoints[wpIdx];
    if (!rec || !wp || rec.frames.length === 0) return;

    const hw = this.currentLevel.width / 2 - 0.8;
    const hd = this.currentLevel.depth / 2 - 0.8;
    const clampedX = Math.max(-hw, Math.min(hw, targetX));
    const clampedZ = Math.max(-hd, Math.min(hd, targetZ));
    const resolved = this.resolveCircleColliders(clampedX, clampedZ, PLAYER_RADIUS);

    const anchor = rec.frames[wp.frameIndex];
    const dx = resolved.x - anchor.x;
    const dz = resolved.z - anchor.z;
    if (Math.hypot(dx, dz) < 0.005) return;

    this.applySmoothPathDelta(rec, wp.frameIndex, dx, dz, 95);
    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
  }

  private applySmoothPathDelta(
    rec: GhostRecording,
    centerFrame: number,
    dx: number,
    dz: number,
    radiusFrames: number
  ): void {
    const hw = this.currentLevel.width / 2 - 0.8;
    const hd = this.currentLevel.depth / 2 - 0.8;
    const start = Math.max(0, centerFrame - radiusFrames);
    const end = Math.min(rec.frames.length - 1, centerFrame + radiusFrames);
    for (let i = start; i <= end; i++) {
      const dist = Math.abs(i - centerFrame) / Math.max(1, radiusFrames);
      const weight = 0.5 * (1 + Math.cos(dist * Math.PI)); // Smooth C1 cosine falloff
      const f = rec.frames[i];
      const nx = Math.max(-hw, Math.min(hw, f.x + dx * weight));
      const nz = Math.max(-hd, Math.min(hd, f.z + dz * weight));
      const res = this.resolveCircleColliders(nx, nz, PLAYER_RADIUS);
      f.x = res.x;
      f.z = res.z;
    }
    this.recomputeRecordingKinematics(rec);
  }

  private editorNudgeAtCurrentTime(dx: number, dz: number): void {
    const rec = this.editorWorkingCopy[this.editorSelectedIdx];
    if (!rec || rec.frames.length === 0) return;
    const centerFrame = Math.min(rec.frames.length - 1, Math.max(0, Math.round(this.editorTime * 60)));
    this.applySmoothPathDelta(rec, centerFrame, dx, dz, 90);
    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
  }

  private editorShiftTime(deltaSec: number): void {
    const rec = this.editorWorkingCopy[this.editorSelectedIdx];
    if (!rec || rec.frames.length === 0) return;
    const shiftFrames = Math.round(deltaSec * 60);
    if (shiftFrames === 0) return;

    const maxFrames = Math.round(this.getLoopDuration() * 60);
    if (shiftFrames > 0) {
      // Shift later: prepend copies of initial frame (holding at start)
      const first = rec.frames[0];
      const pad: TimelineFrame[] = [];
      for (let i = 0; i < shiftFrames; i++) {
        pad.push({
          x: first.x,
          z: first.z,
          rotY: first.rotY,
          speed: 0,
          crouching: first.crouching,
          pinged: false,
          holoDeployed: null,
        });
      }
      rec.frames = [...pad, ...rec.frames].slice(0, maxFrames);
    } else {
      // Shift earlier: trim leading frames and hold final pose
      const cut = Math.min(rec.frames.length - 1, Math.abs(shiftFrames));
      const trimmed = rec.frames.slice(cut);
      const last = trimmed[trimmed.length - 1];
      while (trimmed.length < rec.frames.length) {
        trimmed.push({
          x: last.x,
          z: last.z,
          rotY: last.rotY,
          speed: 0,
          crouching: last.crouching,
          pinged: false,
          holoDeployed: null,
        });
      }
      rec.frames = trimmed;
    }

    this.recomputeRecordingKinematics(rec);
    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
    this.ui.showToast(`TIMELINE SHIFTED ${deltaSec > 0 ? '+' : ''}${deltaSec.toFixed(1)}s`, 'info');
  }

  private editorToggleAction(action: 'sneak' | 'ping' | 'holo'): void {
    const rec = this.editorWorkingCopy[this.editorSelectedIdx];
    if (!rec || rec.frames.length === 0) return;
    const tick = Math.min(rec.frames.length - 1, Math.max(0, Math.round(this.editorTime * 60)));

    if (action === 'sneak') {
      const targetState = !rec.frames[tick].crouching;
      const halfWindow = 45; // 1.5s sneak segment centered on cursor
      const s = Math.max(0, tick - halfWindow);
      const e = Math.min(rec.frames.length - 1, tick + halfWindow);
      for (let i = s; i <= e; i++) {
        rec.frames[i].crouching = targetState;
      }
      this.ui.showToast(targetState ? 'SNEAK WINDOW ENABLED' : 'SNEAK WINDOW CLEARED', 'info');
    } else if (action === 'ping') {
      // Remove any existing ping within ±22 frames (~0.36s), otherwise insert at cursor
      let removed = false;
      const s = Math.max(0, tick - 22);
      const e = Math.min(rec.frames.length - 1, tick + 22);
      for (let i = s; i <= e; i++) {
        if (rec.frames[i].pinged) {
          rec.frames[i].pinged = false;
          removed = true;
        }
      }
      if (!removed) {
        rec.frames[tick].pinged = true;
        this.ui.showToast(`DECOY PING INSERTED @ ${(tick / 60).toFixed(1)}s`, 'success');
      } else {
        this.ui.showToast('DECOY PING REMOVED', 'info');
      }
    } else if (action === 'holo') {
      if (this.isZeroGadgetsActive()) {
        this.ui.showToast('ZERO GADGETS ACTIVE — HOLOGRAMS LOCKED', 'alert');
        return;
      }
      let removed = false;
      const s = Math.max(0, tick - 22);
      const e = Math.min(rec.frames.length - 1, tick + 22);
      for (let i = s; i <= e; i++) {
        if (rec.frames[i].holoDeployed) {
          rec.frames[i].holoDeployed = null;
          removed = true;
        }
      }
      if (!removed) {
        const f = rec.frames[tick];
        const ahead = this.resolveCircleColliders(
          f.x + Math.sin(f.rotY) * 0.85,
          f.z + Math.cos(f.rotY) * 0.85,
          PLAYER_RADIUS
        );
        f.holoDeployed = { x: ahead.x, z: ahead.z, rotY: f.rotY };
        this.ui.showToast(`HOLOGRAM INSERTED @ ${(tick / 60).toFixed(1)}s`, 'success');
      } else {
        this.ui.showToast('HOLOGRAM REMOVED', 'info');
      }
    }

    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
  }

  private editorResetSelectedGhost(): void {
    const orig = this.ghostRecordings[this.editorSelectedIdx];
    if (!orig) return;
    this.editorWorkingCopy[this.editorSelectedIdx] = {
      id: orig.id,
      colorHex: orig.colorHex,
      colorCss: orig.colorCss,
      frames: orig.frames.map((f) => ({
        ...f,
        holoDeployed: f.holoDeployed ? { ...f.holoDeployed } : null,
      })),
    };
    this.rebuildEditorVisuals();
    this.applyEditorPreviewAtTime();
    this.ui.showToast(`GHOST ${this.editorSelectedIdx + 1} REVERTED`, 'info');
  }

  private recomputeRecordingKinematics(rec: GhostRecording): void {
    const frames = rec.frames;
    for (let i = 0; i < frames.length; i++) {
      const prev = frames[Math.max(0, i - 1)];
      const next = frames[Math.min(frames.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const dtSpan = (Math.min(frames.length - 1, i + 1) - Math.max(0, i - 1)) * FIXED_DT;
      const dist = Math.hypot(dx, dz);
      frames[i].speed = dtSpan > 0 ? dist / dtSpan : 0;
      if (dist > 0.015) {
        frames[i].rotY = Math.atan2(dx, dz);
      }
    }
  }

  public commitAndNextLoop(fromTimer: boolean): void {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return;

    const prevX = this.playerX;
    const prevZ = this.playerZ;
    const prevGhosts = this.ghosts.map((g) => ({ x: g.x, z: g.z, colorHex: g.recording.colorHex }));

    if (this.recordingCoopGhost) {
      if (this.currentRecording.length > 15) {
        const coopCount = this.ghostRecordings.filter((r) => r.isCoop).length;
        const pal = COOP_GHOST_PALETTE[coopCount % COOP_GHOST_PALETTE.length];
        this.ghostRecordings.push({
          id: this.nextGhostId++,
          colorHex: pal.hex,
          colorCss: pal.css,
          frames: this.currentRecording,
          isCoop: true,
          coopName: this.recordingCoopName,
        });
        this.ui.showToast(`★ CO-OP GHOST ${this.recordingCoopName} LOCKED IN! YOUR TURN`, 'success');
      } else {
        this.ui.showToast('CO-OP RECORDING CANCELED (TOO SHORT)', 'info');
      }
      this.recordingCoopGhost = false;
    } else {
      const localCount = this.ghostRecordings.filter((r) => !r.isCoop).length;
      // Only commit recording if player actually played for a brief moment and under maxGhosts
      if (this.currentRecording.length > 15 && localCount < this.currentLevel.maxGhosts) {
        const pal = GHOST_PALETTE[localCount % GHOST_PALETTE.length];
        this.ghostRecordings.push({
          id: this.nextGhostId++,
          colorHex: pal.hex,
          colorCss: pal.css,
          frames: this.currentRecording,
        });
        this.totalLoopsUsed++;
        this.ui.showToast(
          fromTimer
            ? `TIME UP — ${pal.name} RECORDED!`
            : `${pal.name} LOCKED IN • LOOP ${this.totalLoopsUsed}`,
          'info'
        );
      } else if (localCount >= this.currentLevel.maxGhosts) {
        this.ui.showToast('MAX GHOSTS ACTIVE — RETRYING LOOP', 'alert');
      } else {
        this.ui.showToast('LOOP REWOUND', 'info');
      }
    }

    this.triggerRewindFx(false);
    this.startFreshLoopRun();
    this.spawnRewindShockwave(this.playerX, this.playerZ, false, SHOCKWAVE_MAX_RADIUS);
    if (Math.hypot(prevX - this.playerX, prevZ - this.playerZ) > 2.2) {
      this.spawnRewindShockwave(prevX, prevZ, false, 10.5);
    }
    for (const pg of prevGhosts) {
      if (Math.hypot(pg.x - this.playerX, pg.z - this.playerZ) > 2.2) {
        this.spawnPulseRing(pg.x, pg.z, pg.colorHex, 0.58);
      }
    }
  }

  public undoLastGhost(): void {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return;
    if (this.recordingCoopGhost) {
      this.recordingCoopGhost = false;
      this.triggerRewindFx(false);
      this.startFreshLoopRun();
      this.spawnRewindShockwave(this.playerX, this.playerZ, false);
      this.ui.showToast('CO-OP RECORDING CANCELED', 'info');
      return;
    }
    if (this.ghostRecordings.length === 0) {
      this.triggerRewindFx(false);
      this.startFreshLoopRun();
      this.spawnRewindShockwave(this.playerX, this.playerZ, false);
      this.ui.showToast('CURRENT LOOP RESET', 'info');
      return;
    }
    // Prefer removing the latest local (non-co-op) ghost so friend co-op ghosts stay intact
    let removeIdx = -1;
    for (let i = this.ghostRecordings.length - 1; i >= 0; i--) {
      if (!this.ghostRecordings[i].isCoop) {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx === -1) {
      removeIdx = this.ghostRecordings.length - 1;
    }
    const removed = this.ghostRecordings.splice(removeIdx, 1)[0];
    const localCount = this.ghostRecordings.filter((r) => !r.isCoop).length;
    this.totalLoopsUsed = Math.max(1, localCount + 1);
    this.triggerRewindFx(false);
    this.startFreshLoopRun();
    this.spawnRewindShockwave(this.playerX, this.playerZ, false);
    this.ui.showToast(
      removed?.isCoop ? `CO-OP GHOST ${removed.coopName ?? ''} REMOVED` : 'LAST GHOST REMOVED',
      'info'
    );
  }

  // ==================== HIGH-TECH THIEF GADGETS ====================

  public toggleGadgetEquip(gadgetId: GadgetId): boolean {
    const def = getGadgetById(gadgetId);
    if (!isGadgetUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast(`LOCKED: CLEAR 1 FLOOR OR EARN ${def.requiredSRanks} S-RANK`, 'alert');
      return false;
    }
    const idx = this.save.equippedGadgets.indexOf(gadgetId);
    if (idx >= 0) {
      this.save.equippedGadgets.splice(idx, 1);
      this.ui.showToast(`${def.name} UNEQUIPPED`, 'info');
    } else {
      this.save.equippedGadgets.push(gadgetId);
      this.ui.showToast(`${def.name} EQUIPPED [${def.hotkey}]`, 'success');
    }
    void persistSaveData(this.save);
    this.ui.refreshCustomizeModal(this.save);
    if (this.ui.isCoopModalOpen()) {
      const targetLvl =
        this.screen === 'playing'
          ? this.currentLevel
          : LEVELS[this.ui.getSelectedLevelIndex()] ?? LEVELS[0];
      this.ui.renderCoopModal(this.ghostRecordings, targetLvl, this.save, this.screen === 'playing');
    }
    return true;
  }

  public isHackerUpgradeActive(upgradeId: HackerUpgradeId): boolean {
    if (this.isZeroGadgetsActive()) return false;
    if (this.isCustomLevelMode) return true;
    return this.save.equippedHackerUpgrades.includes(upgradeId);
  }

  public toggleHackerUpgrade(upgradeId: HackerUpgradeId): boolean {
    const def = getHackerUpgradeById(upgradeId);
    if (!isHackerUpgradeUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast(
        `LOCKED: CLEAR ${def.requiredFloorsCleared} FLOORS OR EARN ${def.requiredSRanks} S-RANKS`,
        'alert'
      );
      return false;
    }
    const idx = this.save.equippedHackerUpgrades.indexOf(upgradeId);
    if (idx >= 0) {
      this.save.equippedHackerUpgrades.splice(idx, 1);
      this.ui.showToast(`${def.name} DEACTIVATED`, 'info');
    } else {
      this.save.equippedHackerUpgrades.push(upgradeId);
      // Automatically ensure Camera Hacker Tool is equipped when activating an upgrade
      if (!this.save.equippedGadgets.includes('hacker_tool')) {
        this.save.equippedGadgets.push('hacker_tool');
      }
      this.ui.showToast(`${def.name} ACTIVE ON HACK [4]`, 'success');
    }
    void persistSaveData(this.save);
    this.ui.refreshCustomizeModal(this.save);
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
    return true;
  }

  public isCloneGadgetActive(gadgetId: CloneGadgetId): boolean {
    if (this.isZeroGadgetsActive()) return false;
    if (this.isCustomLevelMode) return true;
    return this.save.equippedCloneGadgets.includes(gadgetId);
  }

  public toggleCloneGadget(gadgetId: CloneGadgetId): boolean {
    const def = getCloneGadgetById(gadgetId);
    if (!isCloneGadgetUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast(
        `LOCKED: CLEAR ${def.requiredFloorsCleared} FLOOR${def.requiredFloorsCleared > 1 ? 'S' : ''} OR VAULT DEPTH ${def.requiredFloorsCleared}`,
        'alert'
      );
      return false;
    }
    const idx = this.save.equippedCloneGadgets.indexOf(gadgetId);
    if (idx >= 0) {
      this.save.equippedCloneGadgets.splice(idx, 1);
      this.ui.showToast(`${def.name} DEACTIVATED`, 'info');
    } else {
      this.save.equippedCloneGadgets.push(gadgetId);
      this.ui.showToast(`${def.name} ACTIVE FOR GHOSTS [${def.hotkey}]`, 'success');
    }
    void persistSaveData(this.save);
    this.ui.refreshCustomizeModal(this.save);
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
    return true;
  }

  public deployCloneDecoy(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — CLONE DECOY LOCKED', 'alert');
      return false;
    }
    if (!this.isCloneGadgetActive('clone_decoy')) {
      this.ui.showToast('EQUIP CLONE DECOY EMITTER IN GEAR & TRAILS', 'info');
      return false;
    }
    if (this.cloneDecoyCooldown > 0) {
      this.ui.showToast(`CLONE DECOY RECHARGING (${this.cloneDecoyCooldown.toFixed(1)}s)`, 'info');
      return false;
    }

    this.cloneDecoyCooldown = 3.0;
    this.pendingCloneDecoyUse = { x: this.playerX, z: this.playerZ };
    this.spawnCloneDecoyPulse(this.playerX, this.playerZ, 0xf472b6, false);
    this.audio.play('decoy_ping');
    this.ui.showToast('CLONE DECOY PULSE EMITTED (RECORDED FOR GHOSTS)', 'success');
    return true;
  }

  public deployCloneTripwire(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — TRIPWIRE LOCKED', 'alert');
      return false;
    }
    if (!this.isCloneGadgetActive('clone_tripwire')) {
      this.ui.showToast('EQUIP CLONE TRIPWIRE IN GEAR & TRAILS', 'info');
      return false;
    }
    if (this.tripwireCooldown > 0) {
      this.ui.showToast(`CLONE TRIPWIRE RECHARGING (${this.tripwireCooldown.toFixed(1)}s)`, 'info');
      return false;
    }
    if (this.tripwireCharges <= 0) {
      this.ui.showToast('NO CLONE TRIPWIRE CHARGES LEFT THIS LOOP', 'alert');
      return false;
    }

    this.tripwireCharges--;
    this.tripwireCooldown = 2.5;
    this.pendingTripwireDeploy = { x: this.playerX, z: this.playerZ, rotY: this.playerRotY };
    this.spawnCloneTripwire(this.playerX, this.playerZ, this.playerRotY, 0xfb923c);
    this.audio.play('plate_on');
    this.ui.showToast('NEON CLONE TRIPWIRE SET (RECORDED FOR GHOSTS)', 'success');
    return true;
  }

  private spawnCloneDecoyPulse(x: number, z: number, colorHex: number, fromGhost: boolean): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const ringGeo = new THREE.RingGeometry(0.45, 0.72, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.08;
    group.add(ringMesh);

    const coreGeo = new THREE.OctahedronGeometry(0.28, 0);
    const coreMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      wireframe: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = 1.05;
    group.add(coreMesh);

    this.levelGroup.add(group);
    this.cloneDecoyPulses.push({
      group,
      ringMesh,
      ringMat,
      coreMesh,
      coreMat,
      x,
      z,
      age: 0,
      maxAge: 4.5,
      colorHex,
    });

    this.spawnPulseRing(x, z, colorHex, 0.95);
    for (let i = 0; i < 8; i++) {
      this.spawnGlowMote(
        x + (Math.random() - 0.5) * 0.7,
        0.5 + Math.random() * 0.9,
        z + (Math.random() - 0.5) * 0.7,
        colorHex,
        0.28,
        0.65
      );
    }

    // Lure nearby guards toward the holographic decoy pulse
    let lured = 0;
    for (const g of this.guards) {
      if (g.staggerTimer > 0) continue;
      if (Math.hypot(g.x - x, g.z - z) <= 9.8) {
        g.distractTarget = { x, z };
        g.distractTimer = Math.max(g.distractTimer, 4.5);
        lured++;
      }
    }
    if (fromGhost && lured > 0) {
      this.audio.play('decoy_ping');
    }
  }

  private spawnCloneTripwire(x: number, z: number, rotY: number, colorHex: number): void {
    // Span perpendicular to heading so patrolling guards walk across it cleanly
    const halfLen = 1.3;
    const perpX = Math.cos(rotY);
    const perpZ = -Math.sin(rotY);
    const hw = this.currentLevel.width / 2 - 0.7;
    const hd = this.currentLevel.depth / 2 - 0.7;
    const x1 = Math.max(-hw, Math.min(hw, x - perpX * halfLen));
    const z1 = Math.max(-hd, Math.min(hd, z - perpZ * halfLen));
    const x2 = Math.max(-hw, Math.min(hw, x + perpX * halfLen));
    const z2 = Math.max(-hd, Math.min(hd, z + perpZ * halfLen));
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const length = Math.max(0.6, Math.hypot(x2 - x1, z2 - z1));
    const angle = Math.atan2(x2 - x1, z2 - z1);

    const group = new THREE.Group();

    const pylonGeo = new THREE.CylinderGeometry(0.1, 0.14, 0.55, 8);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: colorHex,
      emissiveIntensity: 1.6,
      roughness: 0.3,
      metalness: 0.7,
    });
    const p1 = new THREE.Mesh(pylonGeo, pylonMat);
    p1.position.set(x1, 0.28, z1);
    const p2 = new THREE.Mesh(pylonGeo, pylonMat);
    p2.position.set(x2, 0.28, z2);
    group.add(p1, p2);

    const beamGeo = new THREE.CylinderGeometry(0.038, 0.038, length, 8);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(cx, 0.42, cz);
    beamMesh.rotation.y = angle;
    group.add(beamMesh);

    this.levelGroup.add(group);
    this.cloneTripwires.push({
      group,
      beamMesh,
      beamMat,
      x1,
      z1,
      x2,
      z2,
      cx,
      cz,
      age: 0,
      maxAge: 9.0,
      triggered: false,
      colorHex,
    });

    this.spawnPulseRing(cx, cz, colorHex, 0.48);
  }

  private updateCloneGadgets(dt: number): void {
    // 1. Update holographic Clone Decoy Pulses
    for (let i = this.cloneDecoyPulses.length - 1; i >= 0; i--) {
      const cd = this.cloneDecoyPulses[i];
      cd.age += dt;
      const frac = Math.min(1, cd.age / cd.maxAge);
      cd.coreMesh.rotation.y += dt * 3.2;
      cd.coreMesh.position.y = 1.05 + Math.sin(this.simTime * 5.0 + i) * 0.14;
      const pulseScale = 1.0 + Math.sin(cd.age * 4.8) * 0.25 + frac * 0.35;
      cd.ringMesh.scale.setScalar(pulseScale);
      const fade = frac > 0.75 ? Math.max(0, 1 - (frac - 0.75) / 0.25) : 1.0;
      cd.ringMat.opacity = 0.75 * fade;
      cd.coreMat.opacity = 0.9 * fade;

      if (cd.age >= cd.maxAge) {
        this.levelGroup.remove(cd.group);
        cd.ringMesh.geometry.dispose();
        cd.ringMat.dispose();
        cd.coreMesh.geometry.dispose();
        cd.coreMat.dispose();
        this.cloneDecoyPulses.splice(i, 1);
      }
    }

    // 2. Update Neon Clone Tripwires & detect patrolling guard crossings
    for (let i = this.cloneTripwires.length - 1; i >= 0; i--) {
      const tw = this.cloneTripwires[i];
      tw.age += dt;

      if (!tw.triggered) {
        tw.beamMat.opacity = 0.78 + 0.22 * Math.sin(this.simTime * 18 + i);
        for (const g of this.guards) {
          if (g.staggerTimer > 0) continue;
          const dist = this.pointToSegmentDist(g.x, g.z, tw.x1, tw.z1, tw.x2, tw.z2);
          if (dist < 0.58) {
            tw.triggered = true;
            tw.age = Math.max(tw.age, tw.maxAge - 0.38);
            g.staggerTimer = Math.max(g.staggerTimer, 2.2);
            g.staggerMax = Math.max(g.staggerMax, 2.2);
            g.tripwireSlowTimer = Math.max(g.tripwireSlowTimer, 4.5);
            this.spawnPulseRing(g.x, g.z, tw.colorHex, 0.95);
            for (let k = 0; k < 12; k++) {
              this.spawnSpark(g.x, 0.55 + Math.random() * 0.8, g.z);
              this.spawnGlowMote(
                g.x + (Math.random() - 0.5) * 0.75,
                0.5 + Math.random() * 0.9,
                g.z + (Math.random() - 0.5) * 0.75,
                k % 2 === 0 ? tw.colorHex : 0x22d3ee,
                0.28,
                0.55
              );
            }
            this.audio.play('plate_on');
            this.ui.showToast('CLONE TRIPWIRE TRIGGERED — GUARD STUNNED & SLOWED!', 'success');
            break;
          }
        }
      } else {
        tw.beamMat.opacity = Math.max(0, tw.beamMat.opacity - dt * 2.8);
      }

      if (tw.age >= tw.maxAge) {
        this.levelGroup.remove(tw.group);
        tw.beamMesh.geometry.dispose();
        tw.beamMat.dispose();
        this.cloneTripwires.splice(i, 1);
      }
    }
  }

  public deployEmpMine(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — EMP LOCKED', 'alert');
      return false;
    }
    const def = getGadgetById('emp_mine');
    if (!this.isCustomLevelMode && !this.save.equippedGadgets.includes('emp_mine')) {
      this.ui.showToast('EQUIP EMP STICKY MINE IN GEAR & TRAILS', 'info');
      return false;
    }
    if (!isGadgetUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast('EMP STICKY MINE LOCKED', 'alert');
      return false;
    }
    if (this.empCooldown > 0) {
      this.ui.showToast(`EMP MINE RECHARGING (${this.empCooldown.toFixed(1)}s)`, 'info');
      return false;
    }
    if (this.empCharges <= 0) {
      this.ui.showToast('NO EMP MINES LEFT THIS LOOP', 'alert');
      return false;
    }

    const aheadX = this.playerX + Math.sin(this.playerRotY) * 0.95;
    const aheadZ = this.playerZ + Math.cos(this.playerRotY) * 0.95;
    const resolved = this.resolveCircleColliders(aheadX, aheadZ, 0.35);

    this.empCharges--;
    this.empCooldown = EMP_COOLDOWN;
    this.pendingEmpDeploy = { x: resolved.x, z: resolved.z };

    this.spawnEmpMine(resolved.x, resolved.z, 0x22d3ee);
    this.audio.playEmpDeploy();
    this.ui.showToast('EMP STICKY MINE ARMED', 'info');
    return true;
  }

  private spawnEmpMine(x: number, z: number, colorHex: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0.08, z);

    // Hexagonal matte-obsidian mine puck
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.12, 6),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.25,
        emissive: colorHex,
        emissiveIntensity: 0.25,
      })
    );
    group.add(body);

    const ledMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 12, 12),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    ledMesh.position.y = 0.09;
    group.add(ledMesh);

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ringMesh.position.y = -0.02;
    group.add(ringMesh);

    this.levelGroup.add(group);
    this.empMines.push({
      group,
      ledMesh,
      ringMesh,
      x,
      z,
      age: 0,
      armTime: EMP_ARM_TIME,
      detonated: false,
      pulseAge: 0,
      pulseMaxAge: 0.65,
      pulseSphere: null,
      pulseRing: null,
      colorHex,
    });
  }

  private detonateEmpMine(m: EmpMineRuntime): void {
    m.detonated = true;
    m.group.visible = false;
    this.audio.playEmpDetonate();

    // Expanding neon cyan EMP dome & floor ring
    const sphereGeo = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.36,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulseSphere = new THREE.Mesh(sphereGeo, sphereMat);
    pulseSphere.position.set(m.x, 0.04, m.z);
    this.levelGroup.add(pulseSphere);
    m.pulseSphere = pulseSphere;

    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 42).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulseRing = new THREE.Mesh(ringGeo, ringMat);
    pulseRing.position.set(m.x, 0.09, m.z);
    this.levelGroup.add(pulseRing);
    m.pulseRing = pulseRing;

    this.spawnPulseRing(m.x, m.z, 0x22d3ee, 0.75);
    for (let k = 0; k < 18; k++) {
      const ang = (k / 18) * Math.PI * 2;
      this.spawnGlowMote(
        m.x + Math.cos(ang) * 0.8,
        0.4 + Math.random() * 1.1,
        m.z + Math.sin(ang) * 0.8,
        k % 3 === 0 ? 0xe0f2fe : 0x22d3ee,
        0.34,
        0.62
      );
    }

    let disabledCams = 0;
    let disabledLasers = 0;
    let stunnedGuards = 0;

    for (const cam of this.securityCameras) {
      if (Math.hypot(cam.def.x - m.x, cam.def.z - m.z) <= EMP_RADIUS) {
        cam.empDisabledTimer = Math.max(cam.empDisabledTimer, EMP_DISABLE_DURATION);
        disabledCams++;
      }
    }

    for (const l of this.lasers) {
      const dist = this.pointToSegmentDist(m.x, m.z, l.curX1, l.curZ1, l.curX2, l.curZ2);
      if (dist <= EMP_RADIUS) {
        l.empDisabledTimer = Math.max(l.empDisabledTimer, EMP_DISABLE_DURATION);
        disabledLasers++;
      }
    }

    for (const g of this.guards) {
      if (Math.hypot(g.x - m.x, g.z - m.z) <= EMP_RADIUS) {
        g.staggerTimer = Math.max(g.staggerTimer, EMP_STUN_DURATION);
        g.staggerMax = EMP_STUN_DURATION;
        g.distractTarget = null;
        g.distractTimer = 0;
        stunnedGuards++;
      }
    }

    const totalHits = disabledCams + disabledLasers + stunnedGuards;
    if (totalHits > 0) {
      const parts: string[] = [];
      if (stunnedGuards > 0) parts.push(`${stunnedGuards} GUARD${stunnedGuards > 1 ? 'S' : ''}`);
      if (disabledCams > 0) parts.push(`${disabledCams} CAM${disabledCams > 1 ? 'S' : ''}`);
      if (disabledLasers > 0) parts.push(`${disabledLasers} LASER${disabledLasers > 1 ? 'S' : ''}`);
      this.ui.showToast(`EMP PULSE: DISABLED ${parts.join(' • ')}`, 'success');
    }
  }

  private updateEmpMines(dt: number): void {
    for (let i = this.empMines.length - 1; i >= 0; i--) {
      const m = this.empMines[i];
      if (!m.detonated) {
        m.age += dt;
        const pulse = 0.5 + 0.5 * Math.sin(m.age * 28);
        m.ringMesh.scale.setScalar(0.9 + pulse * 0.45);
        (m.ledMesh.material as THREE.MeshBasicMaterial).color.setHex(pulse > 0.5 ? 0xe0f2fe : m.colorHex);
        if (m.age >= m.armTime) {
          this.detonateEmpMine(m);
        }
      } else {
        m.pulseAge += dt;
        const p = Math.min(1, m.pulseAge / m.pulseMaxAge);
        const radius = 0.4 + p * EMP_RADIUS;
        if (m.pulseSphere) {
          m.pulseSphere.scale.setScalar(radius);
          (m.pulseSphere.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.42;
        }
        if (m.pulseRing) {
          m.pulseRing.scale.setScalar(radius);
          (m.pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
        }
        if (m.pulseAge >= m.pulseMaxAge) {
          this.levelGroup.remove(m.group);
          if (m.pulseSphere) {
            this.levelGroup.remove(m.pulseSphere);
            m.pulseSphere.geometry.dispose();
            (m.pulseSphere.material as THREE.Material).dispose();
          }
          if (m.pulseRing) {
            this.levelGroup.remove(m.pulseRing);
            m.pulseRing.geometry.dispose();
            (m.pulseRing.material as THREE.Material).dispose();
          }
          this.empMines.splice(i, 1);
        }
      }
    }
  }

  public deploySmokeBomb(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — SMOKE LOCKED', 'alert');
      return false;
    }
    const def = getGadgetById('smoke_bomb');
    if (!this.isCustomLevelMode && !this.save.equippedGadgets.includes('smoke_bomb')) {
      this.ui.showToast('EQUIP DECOY SMOKE BOMB IN GEAR & TRAILS', 'info');
      return false;
    }
    if (!isGadgetUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast('DECOY SMOKE BOMB LOCKED', 'alert');
      return false;
    }
    if (this.smokeCooldown > 0) {
      this.ui.showToast(`SMOKE BOMB RECHARGING (${this.smokeCooldown.toFixed(1)}s)`, 'info');
      return false;
    }
    if (this.smokeCharges <= 0) {
      this.ui.showToast('NO SMOKE BOMBS LEFT THIS LOOP', 'alert');
      return false;
    }

    const aheadX = this.playerX + Math.sin(this.playerRotY) * 1.4;
    const aheadZ = this.playerZ + Math.cos(this.playerRotY) * 1.4;
    const resolved = this.resolveCircleColliders(aheadX, aheadZ, 0.45);

    this.smokeCharges--;
    this.smokeCooldown = SMOKE_COOLDOWN;
    this.pendingSmokeDeploy = { x: resolved.x, z: resolved.z };

    this.spawnSmokeCloud(resolved.x, resolved.z, 0xa78bfa);
    this.audio.playSmokeThrow();
    this.ui.showToast('DECOY SMOKE CLOUD DEPLOYED', 'success');
    return true;
  }

  private spawnSmokeCloud(x: number, z: number, colorHex: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Translucent volumetric vapor core
    const coreGeo = new THREE.IcosahedronGeometry(SMOKE_RADIUS * 0.72, 2);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c66,
      emissive: colorHex,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.34,
      roughness: 0.95,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = 1.15;
    coreMesh.scale.set(1.0, 0.72, 1.0);
    group.add(coreMesh);

    // Perimeter floor containment ring so player clearly sees the stealth-safe radius
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(SMOKE_RADIUS - 0.14, SMOKE_RADIUS, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    floorRing.position.y = 0.06;
    group.add(floorRing);

    // Layered drifting neon-tinted smoke puff billboards
    const puffs: SmokeCloudRuntime['puffs'] = [];
    const puffColors = [0x6366f1, 0x8b5cf6, 0x38bdf8, 0x475569];
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + (i % 3) * 0.35;
      const rad = i < 4 ? 0.35 + i * 0.22 : SMOKE_RADIUS * (0.42 + (i % 4) * 0.14);
      const ox = Math.cos(ang) * rad;
      const oz = Math.sin(ang) * rad;
      const oy = 0.65 + (i % 4) * 0.36;
      const baseScale = 2.0 + (i % 3) * 0.65;
      const mat = new THREE.SpriteMaterial({
        map: this.softGlowTex,
        color: puffColors[i % puffColors.length],
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(ox, oy, oz);
      sprite.scale.set(baseScale, baseScale * 0.88, 1);
      group.add(sprite);
      puffs.push({ sprite, ox, oy, oz, phase: i * 0.9, baseScale });
    }

    this.levelGroup.add(group);
    this.spawnPulseRing(x, z, colorHex, 0.62);

    this.smokeClouds.push({
      group,
      coreMesh,
      puffs,
      floorRing,
      x,
      z,
      radius: SMOKE_RADIUS,
      age: 0,
      maxAge: SMOKE_DURATION,
      colorHex,
      particleTimer: 0,
    });
  }

  private updateSmokeClouds(dt: number): void {
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const sc = this.smokeClouds[i];
      sc.age += dt;
      const remaining = sc.maxAge - sc.age;
      if (remaining <= 0) {
        this.levelGroup.remove(sc.group);
        sc.coreMesh.geometry.dispose();
        (sc.coreMesh.material as THREE.Material).dispose();
        sc.floorRing.geometry.dispose();
        (sc.floorRing.material as THREE.Material).dispose();
        for (const p of sc.puffs) {
          p.sprite.material.dispose();
        }
        this.smokeClouds.splice(i, 1);
        continue;
      }

      const bloomIn = Math.min(1, sc.age / 0.35);
      const fadeOut = remaining < 1.1 ? Math.max(0, remaining / 1.1) : 1.0;
      const vis = bloomIn * fadeOut;

      sc.coreMesh.rotation.y += dt * 0.45;
      sc.coreMesh.scale.set(bloomIn, 0.72 * bloomIn, bloomIn);
      (sc.coreMesh.material as THREE.MeshStandardMaterial).opacity = 0.34 * vis;

      sc.floorRing.scale.setScalar(bloomIn);
      (sc.floorRing.material as THREE.MeshBasicMaterial).opacity = 0.58 * vis;

      for (const p of sc.puffs) {
        const driftX = Math.sin(this.simTime * 1.4 + p.phase) * 0.28;
        const driftZ = Math.cos(this.simTime * 1.2 + p.phase) * 0.28;
        const driftY = Math.sin(this.simTime * 1.8 + p.phase) * 0.16;
        p.sprite.position.set((p.ox + driftX) * bloomIn, p.oy + driftY, (p.oz + driftZ) * bloomIn);
        const s = p.baseScale * (0.85 + 0.18 * Math.sin(this.simTime * 2.1 + p.phase)) * bloomIn;
        p.sprite.scale.set(s, s * 0.88, 1);
        p.sprite.material.opacity = 0.44 * vis;
      }

      sc.particleTimer -= dt;
      if (sc.particleTimer <= 0 && fadeOut > 0.25) {
        sc.particleTimer = 0.16;
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * sc.radius * 0.85;
        this.spawnGlowMote(
          sc.x + Math.cos(ang) * r,
          0.6 + Math.random() * 1.1,
          sc.z + Math.sin(ang) * r,
          Math.random() < 0.5 ? sc.colorHex : 0x38bdf8,
          0.32,
          0.7
        );
      }
    }
  }

  public useGlassCutter(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — GLASS-CUTTER LOCKED', 'alert');
      return false;
    }
    const def = getGadgetById('glass_cutter');
    if (!this.isCustomLevelMode && !this.save.equippedGadgets.includes('glass_cutter')) {
      this.ui.showToast('EQUIP GLASS-CUTTER LASER IN GEAR & TRAILS', 'info');
      return false;
    }
    if (!isGadgetUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast('CLEAR 1 FLOOR OR EARN 1 S-RANK TO UNLOCK GLASS-CUTTER', 'alert');
      return false;
    }
    if (this.cutterCooldown > 0) {
      this.ui.showToast(`GLASS-CUTTER RECHARGING (${this.cutterCooldown.toFixed(1)}s)`, 'info');
      return false;
    }
    if (this.cutterCharges <= 0) {
      this.ui.showToast('NO GLASS-CUTTER CHARGES LEFT THIS LOOP', 'alert');
      return false;
    }

    const hit = this.spawnGlassCutterBeam(this.playerX, this.playerZ, this.playerRotY, 0xfbbf24, true);
    if (!hit) {
      this.ui.showToast('MOVE CLOSER TO A LASER OR LOCKED DOOR TO CUT', 'info');
      return false;
    }

    this.cutterCharges--;
    this.cutterCooldown = CUTTER_COOLDOWN;
    this.pendingCutterUse = { x: this.playerX, z: this.playerZ, rotY: this.playerRotY };
    this.audio.playGlassCutter();
    return true;
  }

  private spawnGlassCutterBeam(
    ox: number,
    oz: number,
    rotY: number,
    colorHex: number,
    showToast = false
  ): boolean {
    // Find nearest laser barrier or locked door within CUTTER_RANGE
    let bestLaser: LaserRuntime | null = null;
    let bestLaserDist = CUTTER_RANGE;
    let bestLaserPt: Vec2 = { x: ox, z: oz };

    for (const l of this.lasers) {
      const dist = this.pointToSegmentDist(ox, oz, l.curX1, l.curZ1, l.curX2, l.curZ2);
      if (dist < bestLaserDist) {
        bestLaserDist = dist;
        bestLaser = l;
        bestLaserPt = { x: (l.curX1 + l.curX2) / 2, z: (l.curZ1 + l.curZ2) / 2 };
      }
    }

    let bestDoor: DoorRuntime | null = null;
    let bestDoorDist = CUTTER_RANGE;
    for (const d of this.doors) {
      const dist = Math.hypot(d.def.x - ox, d.def.z - oz);
      if (dist < bestDoorDist) {
        bestDoorDist = dist;
        bestDoor = d;
      }
    }

    let tx = ox + Math.sin(rotY) * 2.4;
    let tz = oz + Math.cos(rotY) * 2.4;

    if (bestLaser && (!bestDoor || bestLaserDist <= bestDoorDist)) {
      bestLaser.cutterDisabledTimer = Math.max(bestLaser.cutterDisabledTimer, CUTTER_BYPASS_DURATION);
      tx = bestLaserPt.x;
      tz = bestLaserPt.z;
      if (showToast) {
        this.ui.showToast('GLASS-CUTTER: LASER BARRIER SLICED (6.5s)', 'success');
      }
    } else if (bestDoor) {
      bestDoor.cutterBypassTimer = Math.max(bestDoor.cutterBypassTimer, CUTTER_BYPASS_DURATION);
      tx = bestDoor.def.x;
      tz = bestDoor.def.z;
      if (showToast) {
        this.ui.showToast('GLASS-CUTTER: SECURITY DOOR BYPASSED (6.5s)', 'success');
      }
    } else {
      return false;
    }

    const dx = tx - ox;
    const dz = tz - oz;
    const len = Math.max(0.4, Math.hypot(dx, dz));
    const yaw = Math.atan2(dx, dz);

    const group = new THREE.Group();
    group.position.set(ox, 1.05, oz);
    group.rotation.y = yaw;

    // Outer amber/cyan focused plasma sheath
    const beamGeo = new THREE.CylinderGeometry(0.055, 0.055, len, 10).rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.z = len / 2;
    group.add(beamMesh);

    // Bright cyan-white laser core
    const coreGeo = new THREE.CylinderGeometry(0.022, 0.022, len, 8).rotateX(Math.PI / 2);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.98,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.z = len / 2;
    group.add(coreMesh);

    // Molten impact flare at target point
    const impactGeo = new THREE.SphereGeometry(0.24, 12, 12);
    const impactMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const impactMesh = new THREE.Mesh(impactGeo, impactMat);
    impactMesh.position.z = len;
    group.add(impactMesh);

    this.levelGroup.add(group);
    this.spawnPulseRing(tx, tz, 0xfbbf24, 0.55);
    for (let s = 0; s < 14; s++) {
      this.spawnSpark(tx, 0.7 + Math.random() * 0.7, tz);
    }

    this.cutterBeams.push({
      group,
      beamMesh,
      coreMesh,
      impactMesh,
      tx,
      tz,
      age: 0,
      maxAge: CUTTER_BEAM_DURATION,
      sparkTimer: 0,
    });
    return true;
  }

  private updateCutterBeams(dt: number): void {
    for (let i = this.cutterBeams.length - 1; i >= 0; i--) {
      const cb = this.cutterBeams[i];
      cb.age += dt;
      if (cb.age >= cb.maxAge) {
        this.levelGroup.remove(cb.group);
        cb.beamMesh.geometry.dispose();
        (cb.beamMesh.material as THREE.Material).dispose();
        cb.coreMesh.geometry.dispose();
        (cb.coreMesh.material as THREE.Material).dispose();
        cb.impactMesh.geometry.dispose();
        (cb.impactMesh.material as THREE.Material).dispose();
        this.cutterBeams.splice(i, 1);
        continue;
      }
      const p = cb.age / cb.maxAge;
      const fade = 1 - p;
      const flicker = 0.75 + 0.25 * Math.sin(this.simTime * 58);
      (cb.beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.88 * fade * flicker;
      (cb.coreMesh.material as THREE.MeshBasicMaterial).opacity = 0.98 * fade;
      cb.impactMesh.scale.setScalar(0.8 + Math.sin(this.simTime * 42) * 0.3);
      (cb.impactMesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade;

      cb.sparkTimer -= dt;
      if (cb.sparkTimer <= 0) {
        cb.sparkTimer = 0.07;
        this.spawnSpark(cb.tx, 0.8 + Math.random() * 0.55, cb.tz);
      }
    }
  }

  public useHackerTool(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.ghostEditorOpen) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — HACKER TOOL LOCKED', 'alert');
      return false;
    }
    const def = getGadgetById('hacker_tool');
    if (!this.isCustomLevelMode && !this.save.equippedGadgets.includes('hacker_tool')) {
      this.ui.showToast('EQUIP CAMERA HACKER TOOL IN GEAR & TRAILS', 'info');
      return false;
    }
    if (!isGadgetUnlocked(def, this.save, LEVELS, this.isCustomLevelMode)) {
      this.ui.showToast('HACKER TOOL LOCKED', 'alert');
      return false;
    }
    if (this.hackerCooldown > 0) {
      this.ui.showToast(`HACKER TOOL RECHARGING (${this.hackerCooldown.toFixed(1)}s)`, 'info');
      return false;
    }
    if (this.hackerCharges <= 0) {
      this.ui.showToast('NO HACKER TOOL CHARGES LEFT THIS LOOP', 'alert');
      return false;
    }

    const hit = this.deployCameraHack(this.playerX, this.playerZ, 0x10b981, true);
    if (!hit) {
      const hasUpgrade =
        this.isHackerUpgradeActive('radio_corruptor') ||
        this.isHackerUpgradeActive('patrol_reverser');
      this.ui.showToast(
        hasUpgrade
          ? 'MOVE CLOSER TO A CAMERA OR GUARD TO HACK'
          : 'MOVE CLOSER TO A SECURITY CAMERA TO LOOP IT',
        'info'
      );
      return false;
    }

    this.hackerCharges--;
    this.hackerCooldown = HACKER_COOLDOWN;
    this.pendingHackerUse = { x: this.playerX, z: this.playerZ };
    this.audio.playCameraHack();
    return true;
  }

  private deployCameraHack(ox: number, oz: number, colorHex: number, showToast = false): boolean {
    let bestCam: SecurityCameraRuntime | null = null;
    let bestDist = HACKER_RANGE;
    for (const cam of this.securityCameras) {
      const dist = Math.hypot(cam.def.x - ox, cam.def.z - oz);
      if (dist < bestDist) {
        bestDist = dist;
        bestCam = cam;
      }
    }

    const radioActive = this.isHackerUpgradeActive('radio_corruptor');
    const reverseActive = this.isHackerUpgradeActive('patrol_reverser');
    let radioCount = 0;
    let reverseCount = 0;

    // Helper to spawn a wireless cyber-hack tether beam from agent to target
    const spawnHackTether = (tx: number, ty: number, tz: number, beamColor: number) => {
      const midX = (ox + tx) * 0.5;
      const midZ = (oz + tz) * 0.5;
      const pts = [
        new THREE.Vector3(ox, 1.15, oz),
        new THREE.Vector3(midX, Math.max(2.1, ty + 0.55), midZ),
        new THREE.Vector3(tx, ty, tz),
      ];
      const curve = new THREE.QuadraticBezierCurve3(pts[0], pts[1], pts[2]);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(16));
      const mat = new THREE.LineBasicMaterial({
        color: beamColor,
        transparent: true,
        opacity: 0.95,
      });
      const line = new THREE.Line(geo, mat);
      this.levelGroup.add(line);
      this.hackerBeams.push({ line, mat, age: 0, maxAge: HACKER_BEAM_DURATION });
    };

    if (bestCam) {
      bestCam.hackedTimer = Math.max(bestCam.hackedTimer, HACKER_LOOP_DURATION);
      bestCam.hackedFrozenAngle = bestCam.currentAngle;
      spawnHackTether(bestCam.def.x, bestCam.mountY - 0.3, bestCam.def.z, colorHex);
      this.spawnPulseRing(bestCam.def.x, bestCam.def.z, 0x10b981, 0.65);
      for (let i = 0; i < 10; i++) {
        this.spawnGlowMote(
          bestCam.def.x + (Math.random() - 0.5) * 0.65,
          bestCam.mountY - 0.35 + (Math.random() - 0.5) * 0.4,
          bestCam.def.z + (Math.random() - 0.5) * 0.65,
          i % 2 === 0 ? 0x10b981 : 0x22d3ee,
          0.34,
          0.65
        );
      }
    }

    // Apply Camera Hacker Tool upgrades (Radio Corruptor & Patrol Reverser) to nearby guards
    // Works identically when triggered by the live thief OR replayed by recorded ghosts!
    if (radioActive || reverseActive) {
      for (const g of this.guards) {
        const distToAgent = Math.hypot(g.x - ox, g.z - oz);
        const distToCam = bestCam ? Math.hypot(g.x - bestCam.def.x, g.z - bestCam.def.z) : Infinity;

        let affectedByRadio = false;
        let affectedByReverse = false;

        if (radioActive && (distToAgent <= HACKER_RADIO_RANGE || distToCam <= 6.5)) {
          g.radioCorruptTimer = Math.max(g.radioCorruptTimer, HACKER_RADIO_DURATION);
          g.corruptDetectGrace = 0;
          affectedByRadio = true;
          radioCount++;
        }

        if (
          reverseActive &&
          g.def.waypoints.length >= 2 &&
          (distToAgent <= HACKER_REVERSE_RANGE || distToCam <= 6.5)
        ) {
          if (g.patrolReverseTimer <= 0 || g.patrolDir === 1) {
            const len = g.def.waypoints.length;
            g.patrolDir = -1;
            // Turn back toward the waypoint the guard just came from
            g.wpIndex = (g.wpIndex - 1 + len) % len;
            g.pauseTimer = 0;
          }
          g.patrolReverseTimer = Math.max(g.patrolReverseTimer, HACKER_REVERSE_DURATION);
          affectedByReverse = true;
          reverseCount++;
        }

        if (affectedByRadio || affectedByReverse) {
          const vfxColor = affectedByReverse && !affectedByRadio ? 0xc084fc : 0x06b6d4;
          spawnHackTether(g.x, 1.48, g.z, vfxColor);
          this.spawnPulseRing(g.x, g.z, vfxColor, 0.72);
          for (let i = 0; i < 9; i++) {
            this.spawnGlowMote(
              g.x + (Math.random() - 0.5) * 0.75,
              0.7 + Math.random() * 1.15,
              g.z + (Math.random() - 0.5) * 0.75,
              i % 2 === 0 ? 0x22d3ee : affectedByReverse ? 0xc084fc : 0x10b981,
              0.28,
              0.55
            );
          }
        }
      }
    }

    if (!bestCam && radioCount === 0 && reverseCount === 0) {
      return false;
    }

    this.spawnPulseRing(ox, oz, colorHex, 0.55);

    if (showToast) {
      const parts: string[] = [];
      if (bestCam) parts.push(`CAMERA LOOPED (${HACKER_LOOP_DURATION.toFixed(0)}s)`);
      if (radioCount > 0) parts.push(`RADIO CORRUPTED ×${radioCount}`);
      if (reverseCount > 0) parts.push(`PATROL REVERSED ×${reverseCount}`);
      this.ui.showToast(parts.join(' • '), 'success');
    }
    return true;
  }

  private updateHackerBeams(dt: number): void {
    for (let i = this.hackerBeams.length - 1; i >= 0; i--) {
      const hb = this.hackerBeams[i];
      hb.age += dt;
      if (hb.age >= hb.maxAge) {
        this.levelGroup.remove(hb.line);
        hb.line.geometry.dispose();
        hb.mat.dispose();
        this.hackerBeams.splice(i, 1);
        continue;
      }
      const fade = 1 - hb.age / hb.maxAge;
      const flicker = 0.68 + 0.32 * Math.sin(this.simTime * 52 + i);
      hb.mat.opacity = 0.95 * fade * flicker;
    }
  }

  // ==================== ASYNCHRONOUS CO-OP PLANNING LOBBY ====================

  private getLobbyTargetLevel(): LevelDef {
    return this.screen === 'playing'
      ? this.currentLevel
      : LEVELS[this.ui.getSelectedLevelIndex()] ?? LEVELS[this.save.currentLevel] ?? LEVELS[0];
  }

  private getActiveSynergyIds(): string[] {
    return evaluateLoadoutSynergies(
      this.ghostRecordings,
      this.save.equippedGadgets,
      this.currentLevel
    )
      .filter((s) => s.active)
      .map((s) => s.id);
  }

  public openCoopModal(): void {
    const targetLvl = this.getLobbyTargetLevel();
    this.ui.openCoopModal(this.ghostRecordings, targetLvl, this.save, this.screen === 'playing');
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public launchFromCoopLobby(): void {
    if (this.screen === 'playing') {
      this.startFreshLoopRun();
      return;
    }
    const stagedCoop = this.ghostRecordings.filter((r) => r.isCoop);
    const targetIdx = this.ui.getSelectedLevelIndex();
    this.startLevel(targetIdx);
    if (stagedCoop.length > 0) {
      this.ghostRecordings = stagedCoop;
      this.startFreshLoopRun();
      const syns = this.getActiveSynergyIds();
      this.ui.showToast(
        syns.length > 0
          ? `CO-OP SQUAD DEPLOYED • ${syns.length} SYNERG${syns.length === 1 ? 'Y' : 'IES'} ACTIVE`
          : `CO-OP SQUAD DEPLOYED (${stagedCoop.length} ALLY)`,
        'success'
      );
    }
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public loadTacticalCoopPreset(): boolean {
    const coopCount = this.ghostRecordings.filter((r) => r.isCoop).length;
    if (coopCount >= MAX_COOP_GHOSTS) {
      this.ui.showToast(`MAX ${MAX_COOP_GHOSTS} CO-OP GHOSTS ACTIVE — REMOVE ONE FIRST`, 'alert');
      return false;
    }
    const targetLvl = this.getLobbyTargetLevel();
    const preset = createTacticalPresetGhost(targetLvl, coopCount, this.nextGhostId++);
    this.ghostRecordings.push(preset);
    this.ui.renderCoopModal(this.ghostRecordings, targetLvl, this.save, this.screen === 'playing');
    if (this.screen === 'playing') {
      this.startFreshLoopRun();
    }
    this.ui.showToast(`★ STAGED TACTICAL ALLY: ${preset.coopName}`, 'success');
    return true;
  }

  public startCoopRecording(callsign = 'ALLY 1'): boolean {
    const coopCount = this.ghostRecordings.filter((r) => r.isCoop).length;
    if (coopCount >= MAX_COOP_GHOSTS) {
      this.ui.showToast(`MAX ${MAX_COOP_GHOSTS} CO-OP GHOSTS ACTIVE — REMOVE ONE FIRST`, 'alert');
      return false;
    }
    const cleanName = sanitizeCallsign(callsign, `ALLY ${coopCount + 1}`);
    this.ui.closeCoopModal();

    if (this.screen !== 'playing') {
      const stagedCoop = this.ghostRecordings.filter((r) => r.isCoop);
      this.startLevel(this.ui.getSelectedLevelIndex());
      if (stagedCoop.length > 0) {
        this.ghostRecordings = stagedCoop;
      }
    }

    this.recordingCoopGhost = true;
    this.recordingCoopName = cleanName;
    this.triggerRewindFx(false);
    this.startFreshLoopRun();
    this.ui.showToast(`★ CO-OP RECORDING: ${cleanName} — PRESS [R] WHEN DONE`, 'success');
    return true;
  }

  public exportGhostCode(ghostIndex?: number): string | null {
    const idx = ghostIndex ?? this.ghostRecordings.length - 1;
    const rec = this.ghostRecordings[idx];
    if (!rec || rec.frames.length < 2) {
      this.ui.showToast('NO RECORDED GHOST TO EXPORT YET', 'alert');
      return null;
    }
    return encodeGhostCode(rec, this.levelIndex, rec.coopName ?? `AGENT ${idx + 1}`);
  }

  public importCoopGhostCode(code: string): boolean {
    const coopCount = this.ghostRecordings.filter((r) => r.isCoop).length;
    if (coopCount >= MAX_COOP_GHOSTS) {
      this.ui.showToast(`MAX ${MAX_COOP_GHOSTS} CO-OP GHOSTS ACTIVE — REMOVE ONE FIRST`, 'alert');
      return false;
    }
    const targetLvl = this.getLobbyTargetLevel();
    const decoded = decodeGhostCode(code, targetLvl.width, targetLvl.depth);
    if (!decoded) {
      this.ui.showToast('INVALID GHOST CODE — MUST START WITH QH1:', 'alert');
      return false;
    }

    const pal = COOP_GHOST_PALETTE[coopCount % COOP_GHOST_PALETTE.length];
    const rec: GhostRecording = {
      id: this.nextGhostId++,
      colorHex: pal.hex,
      colorCss: pal.css,
      frames: decoded.frames,
      isCoop: true,
      coopName: decoded.name,
    };

    this.ghostRecordings.push(rec);
    this.ui.clearCoopImportInput();
    this.ui.renderCoopModal(this.ghostRecordings, targetLvl, this.save, this.screen === 'playing');
    if (this.screen === 'playing') {
      this.startFreshLoopRun();
    }
    this.ui.showToast(`★ STAGED CO-OP GHOST: ${decoded.name} (${decoded.durationSec}s)`, 'success');
    return true;
  }

  public removeCoopGhost(ghostId: number): boolean {
    const idx = this.ghostRecordings.findIndex((r) => r.id === ghostId && r.isCoop);
    if (idx < 0) return false;
    const removed = this.ghostRecordings.splice(idx, 1)[0];
    this.ui.renderCoopModal(
      this.ghostRecordings,
      this.getLobbyTargetLevel(),
      this.save,
      this.screen === 'playing'
    );
    if (this.screen === 'playing') {
      this.startFreshLoopRun();
    }
    this.ui.showToast(`REMOVED CO-OP GHOST: ${removed.coopName ?? 'ALLY'}`, 'info');
    return true;
  }

  private shareSelectedEditorGhost(): void {
    const rec = this.editorWorkingCopy[this.editorSelectedIdx];
    if (!rec || rec.frames.length < 2) {
      this.ui.showToast('NO GHOST SELECTED TO SHARE', 'alert');
      return;
    }
    const code = encodeGhostCode(rec, this.levelIndex, rec.coopName ?? `GHOST ${this.editorSelectedIdx + 1}`);
    this.ui.openCoopModal(this.ghostRecordings, this.getLobbyTargetLevel(), this.save, this.screen === 'playing');
    this.ui.showExportedCode(code);
    this.ui.showToast(`GHOST CODE READY (${code.length} CHARS)`, 'success');
  }

  // ==================== COMMUNITY LEVEL BROWSER & SHARING HUB ====================

  public openCommunityHub(openUploadDrawer = false): void {
    this.ui.openCommunityModal(
      this.communityState,
      this.levelEditor.workingLevel.name,
      openUploadDrawer
    );
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  public playCommunityFloor(floorId: string): boolean {
    const all = getAllCommunityFloors(this.communityState);
    const found = all.find((f) => f.id === floorId);
    if (!found) return false;

    this.communityState.extraPlays[floorId] = (this.communityState.extraPlays[floorId] ?? 0) + 1;
    void persistCommunityState(this.communityState);

    this.levelEditor.loadLevel(found.level, null);
    this.testCustomLevel();
    this.ui.showToast(`PLAYING COMMUNITY FLOOR: ${found.name} BY ${found.author}`, 'success');
    return true;
  }

  public remixCommunityFloor(floorId: string): boolean {
    const all = getAllCommunityFloors(this.communityState);
    const found = all.find((f) => f.id === floorId);
    if (!found) return false;

    const copy = cloneLevelDef(found.level);
    copy.name = `${found.name.slice(0, 22)} REMIX`;
    this.levelEditor.loadLevel(copy, null);
    this.openLevelEditor();
    this.ui.showToast(`LOADED "${found.name}" INTO LEVEL EDITOR`, 'info');
    return true;
  }

  public rateCommunityFloor(floorId: string, stars: number): void {
    const clamped = Math.max(1, Math.min(5, Math.round(stars)));
    this.communityState.userRatings[floorId] = clamped;
    void persistCommunityState(this.communityState);
    this.ui.renderCommunityModal(this.communityState);
    this.ui.showToast(`RATED ${clamped} ★ — THANK YOU!`, 'success');
  }

  public toggleCommunityUpvote(floorId: string): void {
    const next = !this.communityState.userUpvotes[floorId];
    if (next) {
      this.communityState.userUpvotes[floorId] = true;
    } else {
      delete this.communityState.userUpvotes[floorId];
    }
    void persistCommunityState(this.communityState);
    this.ui.renderCommunityModal(this.communityState);
    this.ui.showToast(next ? 'FLOOR UPVOTED ▲' : 'UPVOTE REMOVED', 'info');
  }

  public publishEditorFloorToCommunity(authorRaw: string, descRaw: string): string | null {
    const levelCopy = cloneLevelDef(this.levelEditor.workingLevel);
    const name = levelCopy.name.trim().slice(0, 32).toUpperCase() || 'CUSTOM FLOOR';
    const author =
      authorRaw
        .toUpperCase()
        .replace(/[^A-Z0-9 _-]/g, '')
        .trim()
        .slice(0, 16) || 'AGENT_01';
    const description =
      descRaw.trim().slice(0, 110) ||
      `Custom ${levelCopy.width}×${levelCopy.depth} museum floor with ${levelCopy.guards.length} guards & ${levelCopy.lasers.length} lasers.`;
    levelCopy.name = name;
    levelCopy.code = 'COMM';
    levelCopy.index = -1;

    const entry = {
      id: `comm_u_${Date.now().toString(36)}`,
      name,
      author,
      description,
      tags: inferFloorTags(levelCopy),
      difficulty: estimateFloorDifficulty(levelCopy),
      createdAt: Date.now(),
      plays: 1,
      ratingSum: 5,
      ratingCount: 1,
      upvotes: 1,
      isBuiltIn: false,
      level: levelCopy,
    };

    this.communityState.uploadedFloors.unshift(entry);
    this.communityState.uploadedFloors = this.communityState.uploadedFloors.slice(0, 24);
    void persistCommunityState(this.communityState);
    this.ui.renderCommunityModal(this.communityState);

    const code = encodeCommunityFloorCode(entry);
    this.ui.showToast(`PUBLISHED "${name}" TO COMMUNITY HUB!`, 'success');
    return code;
  }

  public importCommunityFloorCode(code: string): boolean {
    const decoded = decodeCommunityFloorCode(code);
    if (!decoded) {
      this.ui.showToast('INVALID FLOOR CODE — MUST START WITH QHF1:', 'alert');
      return false;
    }
    this.communityState.uploadedFloors.unshift(decoded);
    this.communityState.uploadedFloors = this.communityState.uploadedFloors.slice(0, 24);
    void persistCommunityState(this.communityState);
    this.ui.renderCommunityModal(this.communityState);
    this.ui.showToast(`IMPORTED FLOOR: ${decoded.name} BY ${decoded.author}`, 'success');
    return true;
  }

  public deployHologram(): boolean {
    if (this.screen !== 'playing' || this.victoryCinematicActive) return false;
    if (this.isZeroGadgetsActive()) {
      this.ui.showToast('ZERO GADGETS MODIFIER ACTIVE — HOLOGRAM LOCKED', 'alert');
      return false;
    }
    if (this.hologramCooldown > 0) {
      this.ui.showToast(`HOLOGRAM RECHARGING (${this.hologramCooldown.toFixed(1)}s)`, 'info');
      return false;
    }
    if (this.hologramCharges <= 0) {
      this.ui.showToast('NO HOLOGRAM CHARGES LEFT THIS LOOP', 'alert');
      return false;
    }

    // Place hologram slightly ahead of the player, resolved against walls/doors
    const aheadX = this.playerX + Math.sin(this.playerRotY) * 0.85;
    const aheadZ = this.playerZ + Math.cos(this.playerRotY) * 0.85;
    const resolved = this.resolveCircleColliders(aheadX, aheadZ, PLAYER_RADIUS);

    this.hologramCharges--;
    this.hologramCooldown = HOLO_COOLDOWN;
    this.pendingHoloDeploy = { x: resolved.x, z: resolved.z, rotY: this.playerRotY };

    this.spawnHologramDecoy(resolved.x, resolved.z, this.playerRotY, 0x00f0ff);
    this.audio.playHoloDeploy();
    this.ui.showToast('HOLOGRAM DECOY DEPLOYED', 'success');
    return true;
  }

  private spawnHologramDecoy(x: number, z: number, rotY: number, colorHex: number): void {
    const rig = createCharacterRig(this.models.thief, {
      ghostColor: colorHex,
      isHoloDecoy: true,
    });
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = rotY;

    // Expanding/pulsing outer holographic ring on floor
    const outerRingGeo = new THREE.RingGeometry(0.82, 0.96, 36).rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.y = 0.055;
    rig.root.add(outerRing);

    // Upward projector light cone from the floor emitter puck
    const beamConeGeo = new THREE.CylinderGeometry(0.68, 0.24, 1.95, 24, 1, true);
    const beamConeMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamCone = new THREE.Mesh(beamConeGeo, beamConeMat);
    beamCone.position.y = 1.02;
    rig.root.add(beamCone);

    const pointLight = new THREE.PointLight(colorHex, 3.6, 6.2, 2);
    pointLight.position.set(0, 1.15, 0);
    rig.root.add(pointLight);

    this.levelGroup.add(rig.root);

    // Deployment burst visual: pulse ring + digital scanline burst + rising holographic grid/ring bursts + distortion flare
    this.spawnPulseRing(x, z, colorHex, 0.72);
    this.spawnHoloDistortionFlare(x, z, colorHex);
    for (let r = 0; r < 3; r++) {
      this.spawnHoloRingBurst(x, z, colorHex, r * 0.085);
    }
    for (let s = 0; s < 16; s++) {
      const ang = (s / 16) * Math.PI * 2 + Math.random() * 0.25;
      const rad = 0.22 + Math.random() * 0.62;
      this.spawnHoloScanlineParticle(
        x + Math.cos(ang) * rad,
        0.12 + Math.random() * 1.45,
        z + Math.sin(ang) * rad,
        s % 4 === 0 ? 0xe0f2fe : colorHex,
        0.48 + Math.random() * 0.36
      );
    }
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2;
      this.spawnGlowMote(
        x + Math.cos(ang) * 0.45,
        0.25 + Math.random() * 1.2,
        z + Math.sin(ang) * 0.45,
        colorHex,
        0.28,
        0.6
      );
    }

    this.holograms.push({
      id: this.nextHoloId++,
      rig,
      x,
      z,
      rotY,
      age: 0,
      maxAge: HOLO_DURATION,
      colorHex,
      outerRing,
      beamCone,
      pointLight,
      pulseTimer: 0.6,
    });
  }

  private updateHolograms(dt: number): void {
    for (let i = this.holograms.length - 1; i >= 0; i--) {
      const h = this.holograms[i];
      h.age += dt;
      const remaining = h.maxAge - h.age;

      if (remaining <= 0) {
        // Fizzle out with glitch scanlines, motes, distortion flash + sound
        this.spawnPulseRing(h.x, h.z, h.colorHex, 0.45);
        for (let s = 0; s < 8; s++) {
          this.spawnHoloScanlineParticle(
            h.x + (Math.random() - 0.5) * 0.85,
            0.2 + Math.random() * 1.5,
            h.z + (Math.random() - 0.5) * 0.85,
            h.colorHex,
            0.35 + Math.random() * 0.25
          );
        }
        for (let k = 0; k < 12; k++) {
          this.spawnGlowMote(
            h.x + (Math.random() - 0.5) * 0.75,
            0.3 + Math.random() * 1.4,
            h.z + (Math.random() - 0.5) * 0.75,
            h.colorHex,
            0.26,
            0.5
          );
        }
        this.audio.playHoloFizzle();
        this.levelGroup.remove(h.rig.root);
        h.outerRing.geometry.dispose();
        (h.outerRing.material as THREE.Material).dispose();
        h.beamCone.geometry.dispose();
        (h.beamCone.material as THREE.Material).dispose();
        this.holograms.splice(i, 1);
        continue;
      }

      // Phase-in over first 0.25s, flicker & dissolve over final 0.75s
      const fadeOut = remaining < 0.75 ? Math.max(0.08, remaining / 0.75) : 1.0;
      const flicker = remaining < 0.9 ? Math.min(1, (0.9 - remaining) / 0.9) : 0.0;
      if (h.rig.holoUniforms?.uFlicker) {
        h.rig.holoUniforms.uFlicker.value = flicker;
      }

      // Subtle animated decoy gesture (looking around & waving arm slightly to draw attention)
      animateCharacterRig(h.rig, this.simTime + h.id * 1.7, 0.4, false, false, false, dt, fadeOut);
      if (h.rig.armR) {
        h.rig.armR.rotation.x = -1.15 + Math.sin(this.simTime * 5.2 + h.id) * 0.28;
        h.rig.armR.rotation.z = -0.35 + Math.cos(this.simTime * 5.2 + h.id) * 0.14;
      }
      if (h.rig.head) {
        h.rig.head.rotation.y = Math.sin(this.simTime * 2.4 + h.id) * 0.35;
      }

      // Pulsing holographic rings & emitter cone
      const ringScale = 1.0 + Math.sin(this.simTime * 5.5 + h.id) * 0.14;
      h.outerRing.scale.set(ringScale, ringScale, 1);
      h.outerRing.rotation.z = this.simTime * 1.4;
      (h.outerRing.material as THREE.MeshBasicMaterial).opacity = (0.58 + 0.18 * Math.sin(this.simTime * 6.0)) * fadeOut;
      (h.beamCone.material as THREE.MeshBasicMaterial).opacity = (0.14 + 0.05 * Math.sin(this.simTime * 8.0)) * fadeOut;
      h.pointLight.intensity = (3.4 + Math.sin(this.simTime * 7.5) * 0.8) * fadeOut;

      // Ambient rising digital scanlines from active emitter
      if (Math.random() < dt * 8.5) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.2 + Math.random() * 0.48;
        this.spawnHoloScanlineParticle(
          h.x + Math.cos(ang) * rad,
          0.14 + Math.random() * 0.7,
          h.z + Math.sin(ang) * rad,
          h.colorHex,
          0.42 + Math.random() * 0.24
        );
      }

      // Periodic holographic sonar pulse ring + rising grid ring
      h.pulseTimer -= dt;
      if (h.pulseTimer <= 0) {
        h.pulseTimer = 1.35;
        this.spawnPulseRing(h.x, h.z, h.colorHex, 0.58);
        this.spawnHoloRingBurst(h.x, h.z, h.colorHex, 0);
      }
    }
  }

  private triggerDecoyPing(): void {
    if (this.screen !== 'playing' || this.victoryCinematicActive || this.pingCooldown > 0) return;
    this.pendingPing = true;
    this.pingCooldown = 2.0;
    this.spawnDecoyPing(this.playerX, this.playerZ, 0x22d3ee);
    this.audio.play('decoy_ping');
    this.ui.showToast('DECOY PING EMITTED', 'info');
  }

  private spawnDecoyPing(x: number, z: number, colorHex: number): void {
    const geo = new THREE.RingGeometry(0.25, 0.42, 32).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.12, z);
    this.levelGroup.add(mesh);
    this.pingRings.push({ mesh, age: 0, maxAge: 0.85 });

    // Attract nearby guards within 9.5 units
    for (const g of this.guards) {
      if (Math.hypot(g.x - x, g.z - z) <= 9.5) {
        g.distractTarget = { x, z };
        g.distractTimer = 3.6;
      }
    }
  }

  private triggerAlarm(reason: string): void {
    if (this.alarmCooldown > 0) return;
    this.alarmCooldown = 0.6;
    const prevX = this.playerX;
    const prevZ = this.playerZ;
    const prevGhosts = this.ghosts.map((g) => ({ x: g.x, z: g.z }));
    this.audio.play('alarm');
    this.audio.playAlarmStinger();
    this.triggerRewindFx(true);
    this.ui.showToast(`ALARM: ${reason} — LOOP RESET!`, 'alert');
    this.startFreshLoopRun();
    this.spawnRewindShockwave(this.playerX, this.playerZ, true, SHOCKWAVE_MAX_RADIUS);
    if (Math.hypot(prevX - this.playerX, prevZ - this.playerZ) > 2.2) {
      this.spawnRewindShockwave(prevX, prevZ, true, 10.5);
    }
    for (const pg of prevGhosts) {
      if (Math.hypot(pg.x - this.playerX, pg.z - this.playerZ) > 2.2) {
        this.spawnPulseRing(pg.x, pg.z, 0xff2a55, 0.58);
      }
    }
  }

  private getMovementInput(): { mx: number; mz: number; crouch: boolean } {
    let mx = 0;
    let mz = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    // Virtual thumbstick
    if (Math.abs(this.joyVecX) > 0.05 || Math.abs(this.joyVecZ) > 0.05) {
      mx += this.joyVecX;
      mz += this.joyVecZ;
    }

    // Hardware gamepad support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      if (Math.abs(pad.axes[0] ?? 0) > 0.18) mx += pad.axes[0];
      if (Math.abs(pad.axes[1] ?? 0) > 0.18) mz += pad.axes[1];
    }

    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const crouch =
      this.sneakToggled ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight');

    return { mx, mz, crouch };
  }

  private isDoorOpenById(doorId?: string): boolean {
    if (!doorId) return false;
    const d = this.doors.find((item) => item.def.id === doorId);
    return d ? d.openAmount > 0.72 : false;
  }

  private resolveCircleColliders(x: number, z: number, radius: number): Vec2 {
    let rx = x;
    let rz = z;
    for (const c of this.colliders) {
      if (c.isDoor && this.isDoorOpenById(c.doorId)) continue;
      const closestX = Math.max(c.minX, Math.min(rx, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(rz, c.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += radius;
        }
      }
    }
    return { x: rx, z: rz };
  }

  private rayHitsWall(ox: number, oz: number, dx: number, dz: number, maxDist: number): number {
    let best = maxDist;
    for (const c of this.colliders) {
      if (c.isDoor && this.isDoorOpenById(c.doorId)) continue;
      // Slab intersection in 2D XZ
      const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
      const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
      let t1 = (c.minX - ox) * invX;
      let t2 = (c.maxX - ox) * invX;
      if (t1 > t2) [t1, t2] = [t2, t1];

      let tz1 = (c.minZ - oz) * invZ;
      let tz2 = (c.maxZ - oz) * invZ;
      if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];

      const tNear = Math.max(t1, tz1);
      const tFar = Math.min(t2, tz2);
      if (tFar >= Math.max(0, tNear) && tNear < best && tNear >= 0) {
        best = tNear;
      }
    }
    return best;
  }

  private isPointInSmoke(px: number, pz: number): boolean {
    for (const sc of this.smokeClouds) {
      if (sc.age > sc.maxAge - 0.35) continue;
      if (Math.hypot(px - sc.x, pz - sc.z) <= sc.radius) {
        return true;
      }
    }
    return false;
  }

  private rayHitsSmoke(ox: number, oz: number, dx: number, dz: number, maxDist: number): number {
    let best = maxDist;
    for (const sc of this.smokeClouds) {
      if (sc.age > sc.maxAge - 0.35) continue;
      const fx = ox - sc.x;
      const fz = oz - sc.z;
      const rSq = sc.radius * sc.radius;
      const c = fx * fx + fz * fz - rSq;
      if (c <= 0) {
        return 0.05; // Origin is inside smoke cloud
      }
      const b = 2 * (fx * dx + fz * dz);
      const disc = b * b - 4 * c;
      if (disc < 0) continue;
      const t = (-b - Math.sqrt(disc)) * 0.5;
      if (t >= 0 && t < best) {
        best = t;
      }
    }
    return best;
  }

  private rayHitsVisionBlocker(ox: number, oz: number, dx: number, dz: number, maxDist: number): number {
    return Math.min(
      this.rayHitsWall(ox, oz, dx, dz, maxDist),
      this.rayHitsSmoke(ox, oz, dx, dz, maxDist)
    );
  }

  private updateLasersTransform(t: number): void {
    for (const l of this.lasers) {
      if (l.def.moveOffset) {
        const speed = l.def.moveSpeed ?? 1.2;
        const phase = l.def.movePhase ?? 0;
        const s = Math.sin(t * speed + phase);
        const ox = l.def.moveOffset.x * s;
        const oz = l.def.moveOffset.z * s;
        l.group.position.set(ox, 0, oz);
        l.curX1 = l.def.x1 + ox;
        l.curZ1 = l.def.z1 + oz;
        l.curX2 = l.def.x2 + ox;
        l.curZ2 = l.def.z2 + oz;
      } else {
        l.group.position.set(0, 0, 0);
        l.curX1 = l.def.x1;
        l.curZ1 = l.def.z1;
        l.curX2 = l.def.x2;
        l.curZ2 = l.def.z2;
      }
    }
  }

  private updateSecurityCameraVisual(cam: SecurityCameraRuntime, t: number, dt = FIXED_DT): void {
    const isHacked = cam.hackedTimer > 0;
    const camSpeedMult = this.screen === 'playing' ? this.getGuardSpeedMultiplier() : 1.0;
    const sweepAngle =
      cam.def.baseAngle + Math.sin(t * cam.def.sweepSpeed * camSpeedMult + (cam.def.phase ?? 0)) * cam.def.sweepArc;

    // Check if any active Hologram Decoy is within range + line of sight to bait/lock this camera
    let targetAngle = sweepAngle;
    let lockedHolo: HologramDecoyRuntime | null = null;
    if (cam.active && !isHacked && this.holograms.length > 0) {
      let bestDist = cam.def.range + HOLO_CAM_EXTRA_RANGE;
      for (const h of this.holograms) {
        const dx = h.x - cam.def.x;
        const dz = h.z - cam.def.z;
        const dist = Math.hypot(dx, dz);
        if (dist > bestDist || dist < 0.35) continue;
        const oxCheck = cam.def.x + (dx / dist) * 0.35;
        const ozCheck = cam.def.z + (dz / dist) * 0.35;
        const wallDist = this.rayHitsWall(oxCheck, ozCheck, dx / dist, dz / dist, dist);
        if (wallDist >= dist - 0.45) {
          bestDist = dist;
          lockedHolo = h;
          targetAngle = Math.atan2(dx, dz);
        }
      }
    }

    if (isHacked) {
      cam.lockedHoloId = null;
      // Freeze camera head on looped feed angle with subtle digital glitch jitter
      const glitch = Math.sin(this.simTime * 38 + cam.def.x) * 0.018;
      cam.currentAngle = cam.hackedFrozenAngle + glitch;
    } else if (lockedHolo) {
      cam.lockedHoloId = lockedHolo.id;
      let diff = targetAngle - cam.currentAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cam.currentAngle += diff * Math.min(1, dt * 6.8);
    } else {
      const wasLocked = cam.lockedHoloId !== null;
      cam.lockedHoloId = null;
      if (wasLocked) {
        let diff = sweepAngle - cam.currentAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cam.currentAngle += diff * Math.min(1, dt * 5.0);
      } else {
        // Smoothly converge to sweepAngle so releasing lock never snaps
        let diff = sweepAngle - cam.currentAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cam.currentAngle += Math.abs(diff) < 0.02 ? diff : diff * Math.min(1, dt * 7.0);
      }
    }

    const angle = cam.currentAngle;
    cam.headPivot.rotation.y = angle;

    // Holographic status ring & "LOOPED" indicator visibility + animation
    cam.hackedRing.visible = isHacked;
    cam.hackedLabelSprite.visible = isHacked;
    if (isHacked) {
      cam.hackedRing.rotation.z = this.simTime * 3.4;
      cam.hackedLabelSprite.position.y = 0.44 + Math.sin(this.simTime * 4.5) * 0.05;
      const rebootWarn = cam.hackedTimer < 1.5 && Math.sin(this.simTime * 28) > 0;
      (cam.hackedRing.material as THREE.MeshBasicMaterial).color.setHex(rebootWarn ? 0xfbbf24 : 0x10b981);
    }

    const showBeam = cam.active || isHacked;
    cam.volumetricBeam.visible = showBeam;
    cam.floorConeMesh.visible = showBeam;
    cam.floorEdgeLine.visible = showBeam;

    if (!showBeam) {
      cam.ledMat.color.setHex(0x334155);
      return;
    }

    // Pulsing amber-crimson LED normally, electric cyan-emerald when hacked/looped, or cyan when locked onto a hologram
    const ledPulse = 0.5 + 0.5 * Math.sin(this.simTime * (isHacked ? 18.0 : lockedHolo ? 14.0 : 8.0));
    if (isHacked) {
      const rebootBlink = cam.hackedTimer < 1.5 && Math.sin(this.simTime * 28) > 0;
      const hackHex = rebootBlink ? 0x38bdf8 : 0x10b981;
      cam.ledMat.color.setHex(rebootBlink ? 0xfbbf24 : ledPulse > 0.5 ? 0x22d3ee : 0x10b981);
      (cam.volumetricMat.uniforms.uColor.value as THREE.Color).setHex(hackHex);
      (cam.floorConeMat.uniforms.uColor.value as THREE.Color).setHex(hackHex);
      (cam.floorEdgeLine.material as THREE.LineBasicMaterial).color.setHex(0x6ee7b7);
    } else if (lockedHolo) {
      cam.ledMat.color.setRGB(0.15 + ledPulse * 0.35, 0.85 + ledPulse * 0.15, 1.0);
      (cam.volumetricMat.uniforms.uColor.value as THREE.Color).setHex(0x38bdf8);
      (cam.floorConeMat.uniforms.uColor.value as THREE.Color).setHex(0x38bdf8);
      (cam.floorEdgeLine.material as THREE.LineBasicMaterial).color.setHex(0x67e8f9);
    } else {
      cam.ledMat.color.setRGB(1.0, 0.16 + ledPulse * 0.25, 0.08);
      (cam.volumetricMat.uniforms.uColor.value as THREE.Color).setHex(0xff6b2b);
      (cam.floorConeMat.uniforms.uColor.value as THREE.Color).setHex(0xff6b2b);
      (cam.floorEdgeLine.material as THREE.LineBasicMaterial).color.setHex(0xff8a4c);
    }
    cam.volumetricMat.uniforms.uTime.value = this.simTime;
    cam.floorConeMat.uniforms.uTime.value = this.simTime;

    // Compute wall-occluded floor sweep fan
    const posAttr = cam.floorConeMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const edgeAttr = cam.floorEdgeLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const segments = posAttr.count - 2;

    // Slight forward offset from wall mount so ray doesn't immediately clip the wall it's mounted on
    const fwdX = Math.sin(angle);
    const fwdZ = Math.cos(angle);
    const ox = cam.def.x + fwdX * 0.35;
    const oz = cam.def.z + fwdZ * 0.35;
    (cam.floorConeMat.uniforms.uOrigin.value as THREE.Vector2).set(ox, oz);

    posAttr.setXYZ(0, ox, 0.06, oz);
    edgeAttr.setXYZ(0, ox, 0.07, oz);

    let centerDist = cam.def.range;
    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const rayAngle = angle - cam.def.fovHalfAngle + frac * cam.def.fovHalfAngle * 2;
      const dx = Math.sin(rayAngle);
      const dz = Math.cos(rayAngle);
      const dist = this.rayHitsVisionBlocker(ox, oz, dx, dz, cam.def.range);
      if (i === Math.floor(segments / 2)) {
        centerDist = dist;
      }
      const px = ox + dx * dist;
      const pz = oz + dz * dist;
      posAttr.setXYZ(i + 1, px, 0.06, pz);
      edgeAttr.setXYZ(i + 1, px, 0.07, pz);
    }
    edgeAttr.setXYZ(segments + 2, ox, 0.07, oz);

    posAttr.needsUpdate = true;
    edgeAttr.needsUpdate = true;

    // Aim and scale the 3D overhead volumetric spotlight cone down to the center of the floor sweep
    const beamHoriz = Math.max(1.2, centerDist * 0.88);
    const beamVert = cam.mountY - 0.36;
    const beamLen = Math.hypot(beamHoriz, beamVert);
    const pitch = Math.atan2(beamVert, beamHoriz);
    cam.volumetricBeam.rotation.x = pitch;
    cam.volumetricBeam.scale.set(beamLen * 0.72, beamLen * 0.72, beamLen);
  }

  private stepSimulation(dt: number): void {
    this.simTime += dt;

    if (this.screen === 'title') {
      this.stepTitleShowcase(dt);
      return;
    }
    if (this.paused || this.ghostEditorOpen) return;

    // During slow-motion victory cinematic (or while on victory overlay), keep celebrating smoothly without alarms/timeout
    if (this.victoryCinematicActive || this.screen === 'victory') {
      this.stepVictoryCelebration(dt);
      return;
    }
    if (this.screen !== 'playing') return;

    if (this.alarmCooldown > 0) this.alarmCooldown -= dt;
    if (this.pingCooldown > 0) this.pingCooldown -= dt;
    if (this.hologramCooldown > 0) this.hologramCooldown = Math.max(0, this.hologramCooldown - dt);
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (this.smokeCooldown > 0) this.smokeCooldown = Math.max(0, this.smokeCooldown - dt);
    if (this.cutterCooldown > 0) this.cutterCooldown = Math.max(0, this.cutterCooldown - dt);
    if (this.hackerCooldown > 0) this.hackerCooldown = Math.max(0, this.hackerCooldown - dt);
    if (this.tripwireCooldown > 0) this.tripwireCooldown = Math.max(0, this.tripwireCooldown - dt);
    if (this.cloneDecoyCooldown > 0) this.cloneDecoyCooldown = Math.max(0, this.cloneDecoyCooldown - dt);

    const loopDuration = this.getLoopDuration();
    this.loopElapsed += dt;
    if (this.loopElapsed >= loopDuration) {
      this.commitAndNextLoop(true);
      return;
    }

    // Update active Hologram Decoys & High-Tech Thief Gadgets (both live player's and replayed ghosts')
    this.updateHolograms(dt);
    this.updateEmpMines(dt);
    this.updateSmokeClouds(dt);
    this.updateCutterBeams(dt);
    this.updateHackerBeams(dt);
    this.updateCloneGadgets(dt);

    // 1. Move Live Player
    const { mx, mz, crouch } = this.getMovementInput();
    this.playerCrouching = crouch;
    const speed = crouch ? SNEAK_SPEED : PLAYER_SPEED;
    const moveMag = Math.hypot(mx, mz);
    if (moveMag > 0.04) {
      const targetX = this.playerX + mx * speed * dt;
      const targetZ = this.playerZ + mz * speed * dt;
      const resolved = this.resolveCircleColliders(targetX, targetZ, PLAYER_RADIUS);
      this.playerSpeed = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ) / dt;
      this.playerX = resolved.x;
      this.playerZ = resolved.z;

      const targetRot = Math.atan2(mx, mz);
      let diff = targetRot - this.playerRotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerRotY += diff * Math.min(1, dt * 14);

      if (!crouch && this.playerSpeed > 1.5) {
        this.audio.play('footstep');
      }

      // Subtle cyan sprint trail motes
      if (!crouch && this.playerSpeed > 3.5) {
        this.playerTrailTimer -= dt;
        if (this.playerTrailTimer <= 0) {
          this.playerTrailTimer = 0.09;
          this.spawnGlowMote(this.playerX, 0.35 + Math.random() * 0.6, this.playerZ, 0x38bdf8, 0.24, 0.42);
        }
      }
    } else {
      this.playerSpeed = 0;
    }

    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerRotY;
    animateCharacterRig(
      this.playerRig,
      this.simTime,
      this.playerSpeed,
      this.playerCrouching,
      this.diamondCarrier === 'player',
      false,
      dt
    );

    // Record frame for this loop (including Hologram & High-Tech Gadget deployments for future ghost timelines!)
    this.currentRecording.push({
      x: this.playerX,
      z: this.playerZ,
      rotY: this.playerRotY,
      speed: this.playerSpeed,
      crouching: this.playerCrouching,
      pinged: this.pendingPing,
      holoDeployed: this.pendingHoloDeploy,
      empDeployed: this.pendingEmpDeploy,
      smokeDeployed: this.pendingSmokeDeploy,
      cutterUsed: this.pendingCutterUse,
      hackerUsed: this.pendingHackerUse,
      cloneDecoyUsed: this.pendingCloneDecoyUse,
      tripwireDeployed: this.pendingTripwireDeploy,
    });
    this.pendingPing = false;
    this.pendingHoloDeploy = null;
    this.pendingEmpDeploy = null;
    this.pendingSmokeDeploy = null;
    this.pendingCutterUse = null;
    this.pendingHackerUse = null;
    this.pendingCloneDecoyUse = null;
    this.pendingTripwireDeploy = null;

    // 2. Replay Recorded Ghosts (with vertical holographic phase-in/out & timeline gadget deployments)
    const allowGhostGadgets = !this.isZeroGadgetsActive();
    const autoCloneDecoy = allowGhostGadgets && this.isCloneGadgetActive('clone_decoy');
    const autoCloneTripwire = allowGhostGadgets && this.isCloneGadgetActive('clone_tripwire');
    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      const frames = g.recording.frames;
      if (frames.length === 0) continue;
      const fIdx = Math.min(this.tickIndex, frames.length - 1);
      const frame = frames[fIdx];
      g.x = frame.x;
      g.z = frame.z;
      g.rotY = frame.rotY;
      g.crouching = frame.crouching;
      g.rig.root.position.set(g.x, 0, g.z);
      g.rig.root.rotation.y = g.rotY;
      if (g.coopBeacon) {
        g.coopBeacon.rotation.y = this.simTime * 2.6;
        g.coopBeacon.position.y = 2.28 + Math.sin(this.simTime * 3.8 + i) * 0.08;
      }
      const ghostSpd = fIdx < frames.length - 1 ? frame.speed : 0;
      const targetPhase = loopDuration - this.loopElapsed < 0.45 ? 0.25 : 1.0;
      animateCharacterRig(
        g.rig,
        this.simTime,
        ghostSpd,
        frame.crouching,
        this.diamondCarrier === i,
        false,
        dt,
        targetPhase
      );

      // Colored holographic trail particles drifting behind active ghosts
      g.trailTimer -= dt;
      if (g.trailTimer <= 0 && ghostSpd > 0.6) {
        g.trailTimer = 0.075;
        this.spawnGlowMote(
          g.x + (Math.random() - 0.5) * 0.25,
          0.35 + Math.random() * 0.95,
          g.z + (Math.random() - 0.5) * 0.25,
          g.recording.colorHex,
          0.28,
          0.55
        );
      }

      if (frame.pinged && this.tickIndex < frames.length) {
        this.spawnDecoyPing(g.x, g.z, g.recording.colorHex);
      }
      if (allowGhostGadgets && frame.holoDeployed && this.tickIndex < frames.length) {
        this.spawnHologramDecoy(
          frame.holoDeployed.x,
          frame.holoDeployed.z,
          frame.holoDeployed.rotY,
          g.recording.colorHex
        );
      }
      if (allowGhostGadgets && frame.empDeployed && this.tickIndex < frames.length) {
        this.spawnEmpMine(frame.empDeployed.x, frame.empDeployed.z, g.recording.colorHex);
      }
      if (allowGhostGadgets && frame.smokeDeployed && this.tickIndex < frames.length) {
        this.spawnSmokeCloud(frame.smokeDeployed.x, frame.smokeDeployed.z, g.recording.colorHex);
      }
      if (allowGhostGadgets && frame.cutterUsed && this.tickIndex < frames.length) {
        this.spawnGlassCutterBeam(
          frame.cutterUsed.x,
          frame.cutterUsed.z,
          frame.cutterUsed.rotY,
          g.recording.colorHex,
          false
        );
      }
      if (allowGhostGadgets && frame.hackerUsed && this.tickIndex < frames.length) {
        this.deployCameraHack(
          frame.hackerUsed.x,
          frame.hackerUsed.z,
          g.recording.colorHex,
          false
        );
      }
      if (allowGhostGadgets && frame.cloneDecoyUsed && this.tickIndex < frames.length) {
        this.spawnCloneDecoyPulse(frame.cloneDecoyUsed.x, frame.cloneDecoyUsed.z, 0xf472b6, true);
        g.autoDecoyCooldown = 6.5;
      }
      if (allowGhostGadgets && frame.tripwireDeployed && this.tickIndex < frames.length) {
        this.spawnCloneTripwire(
          frame.tripwireDeployed.x,
          frame.tripwireDeployed.z,
          frame.tripwireDeployed.rotY,
          0xfb923c
        );
        g.autoTripwireCooldown = 7.0;
      }

      // Automatic Quantum Clone Gadget triggers during ghost 20s replay when equipped
      if (autoCloneDecoy && this.tickIndex < frames.length) {
        g.autoDecoyCooldown -= dt;
        if (g.autoDecoyCooldown <= 0 && ghostSpd > 0.35) {
          const guardNearby = this.guards.some(
            (guard) => guard.staggerTimer <= 0 && Math.hypot(guard.x - g.x, guard.z - g.z) <= 9.5
          );
          if (guardNearby || this.loopElapsed >= 4.0) {
            this.spawnCloneDecoyPulse(g.x, g.z, 0xf472b6, true);
            g.autoDecoyCooldown = 6.8;
          }
        }
      }
      if (autoCloneTripwire && this.tickIndex < frames.length) {
        g.autoTripwireCooldown -= dt;
        if (g.autoTripwireCooldown <= 0 && ghostSpd > 0.55 && this.cloneTripwires.length < 8) {
          this.spawnCloneTripwire(g.x, g.z, g.rotY, 0xfb923c);
          g.autoTripwireCooldown = 7.2;
        }
      }
    }

    this.tickIndex++;

    // Collect all active agents (live thief + ghosts)
    const agents: { id: 'player' | number; label: string; x: number; z: number }[] = [
      { id: 'player', label: this.recordingCoopGhost ? this.recordingCoopName : 'YOU', x: this.playerX, z: this.playerZ },
      ...this.ghosts.map((g, idx) => ({
        id: idx,
        label: g.recording.isCoop ? `★ ${g.recording.coopName ?? 'ALLY'}` : `GHOST #${idx + 1}`,
        x: g.x,
        z: g.z,
      })),
    ];

    // 3. Pressure Plates + Activation Energy Bursts
    const groupStatus = new Map<string, boolean>();
    for (const p of this.plates) {
      p.prevPressed = p.pressed;
      p.pressed = agents.some((a) => Math.hypot(a.x - p.def.x, a.z - p.def.z) <= p.def.radius + 0.35);

      if (p.pressed && !p.prevPressed) {
        this.audio.play('plate_on');
        const pCol = new THREE.Color(p.def.color).getHex();
        this.spawnPulseRing(p.def.x, p.def.z, pCol, 0.52);
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          this.spawnGlowMote(
            p.def.x + Math.cos(ang) * (p.def.radius * 0.65),
            0.2 + Math.random() * 0.35,
            p.def.z + Math.sin(ang) * (p.def.radius * 0.65),
            pCol,
            0.3,
            0.65
          );
        }
      }
      if (!p.pressed && p.prevPressed) this.audio.play('plate_off');

      const mat = p.mesh.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = p.pressed ? 2.2 : 0.4;
      p.mesh.position.y = p.pressed ? 0.02 : 0.05;
      p.ring.scale.setScalar(p.pressed ? 1.1 : 1.0);
      p.innerReticle.rotation.z = this.simTime * (p.pressed ? 2.6 : 0.65);

      const colMat = p.beamColumn.material as THREE.MeshBasicMaterial;
      const targetOp = p.pressed ? 0.28 : 0.0;
      colMat.opacity += (targetOp - colMat.opacity) * Math.min(1, dt * 10);

      const prevGroup = groupStatus.get(p.def.groupId) ?? true;
      groupStatus.set(p.def.groupId, prevGroup && p.pressed);
    }

    // 4. Doors (plate-unlocked, diamond-unlocked, or bypassed by Glass-Cutter Laser)
    for (const d of this.doors) {
      if (d.cutterBypassTimer > 0) d.cutterBypassTimer = Math.max(0, d.cutterBypassTimer - dt);
      d.wasOpen = d.isOpen;
      const unlockedByPlate = d.def.controlledByGroup ? groupStatus.get(d.def.controlledByGroup) === true : false;
      const unlockedByDiamond = Boolean(d.def.openOnDiamond && this.diamondGrabbed);
      const bypassedByCutter = d.cutterBypassTimer > 0;
      d.isOpen = unlockedByPlate || unlockedByDiamond || bypassedByCutter;

      if (d.isOpen && !d.wasOpen) this.audio.play('door_open');
      d.trimMat.color.setHex(bypassedByCutter ? 0xfbbf24 : d.isOpen ? 0x34d399 : 0x38bdf8);
      const target = d.isOpen ? 1 : 0;
      d.openAmount += (target - d.openAmount) * Math.min(1, dt * 8);
      d.mesh.position.y = 1.15 - d.openAmount * 2.15;
    }

    // 4b. Hackable Security Terminals (live thief OR any ghost can hack in ~1.2s)
    const hackedLaserIds = new Set<string>();
    const hackedCameraIds = new Set<string>();
    for (const term of this.terminals) {
      const occupied = agents.some(
        (a) => Math.hypot(a.x - term.def.x, a.z - term.def.z) <= term.radius
      );

      if (term.hacked) {
        if (occupied) {
          term.hackedTimer = term.disableDuration;
        } else {
          term.hackedTimer -= dt;
          if (term.hackedTimer <= 0) {
            term.hacked = false;
            term.hackedTimer = 0;
            term.hackProgress = 0;
          }
        }
      } else if (occupied) {
        term.hackProgress = Math.min(1, term.hackProgress + dt / term.hackDuration);
        this.audio.playTerminalTick(term.hackProgress);
        if (Math.random() < 0.25) {
          this.spawnGlowMote(
            term.def.x + (Math.random() - 0.5) * 0.6,
            1.15 + Math.random() * 0.45,
            term.def.z + (Math.random() - 0.5) * 0.6,
            0x22d3ee,
            0.22,
            0.48
          );
        }
        if (term.hackProgress >= 1) {
          term.hacked = true;
          term.hackedTimer = term.disableDuration;
          this.audio.playTerminalHacked();
          this.spawnPulseRing(term.def.x, term.def.z, 0x22d3ee, 0.65);
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2;
            this.spawnGlowMote(
              term.def.x + Math.cos(ang) * 0.65,
              1.1 + Math.random() * 0.6,
              term.def.z + Math.sin(ang) * 0.65,
              0x22d3ee,
              0.3,
              0.72
            );
          }
          this.ui.showToast(`${term.def.label ?? 'TERMINAL'} HACKED — SECURITY BYPASSED`, 'success');
        }
      } else if (term.hackProgress > 0) {
        term.hackProgress = Math.max(0, term.hackProgress - dt * 0.75);
      }

      if (term.hacked) {
        for (const lid of term.def.targetLaserIds ?? []) hackedLaserIds.add(lid);
        for (const cid of term.def.targetCameraIds ?? []) hackedCameraIds.add(cid);
      }

      // Visual state: shift Amber -> Cyan while hacking / bypassed, update radial arc
      const arcFrac = term.hacked ? term.hackedTimer / term.disableDuration : term.hackProgress;
      this.updateTerminalProgressArc(term, arcFrac);
      term.progressMat.color.setHex(term.hacked ? 0x34d399 : 0x22d3ee);

      const activeHex = term.hacked ? 0x22d3ee : occupied ? 0x38bdf8 : 0xf59e0b;
      const wireHex = term.hacked ? 0x67e8f9 : occupied ? 0x7dd3fc : 0xfbbf24;
      term.holoMat.color.setHex(activeHex);
      term.wireMat.color.setHex(wireHex);
      term.trimMat.color.setHex(activeHex);
      term.baseRingMat.color.setHex(activeHex);
      term.pointLight.color.setHex(activeHex);
      term.pointLight.intensity = term.hacked ? 4.4 : occupied ? 3.8 : 3.0;

      for (const tether of term.tethers) {
        tether.mat.color.setHex(term.hacked ? 0x22d3ee : 0xf59e0b);
        tether.mat.opacity = term.hacked ? 0.28 : 0.56;
      }
    }

    // 5. Laser Barriers (Static + Moving Crossfire Grids) & Trip Detection
    this.updateLasersTransform(this.loopElapsed);
    // Keep moving laser tethers attached smoothly to live laser midpoints
    for (const term of this.terminals) {
      for (const tether of term.tethers) {
        if (!tether.targetLaserId) continue;
        const tl = this.lasers.find((item) => item.def.id === tether.targetLaserId);
        if (!tl) continue;
        const midX = (tl.curX1 + tl.curX2) / 2;
        const midZ = (tl.curZ1 + tl.curZ2) / 2;
        const pos = tether.line.geometry.getAttribute('position') as THREE.BufferAttribute;
        pos.setXYZ(1, (term.def.x + midX) / 2, 2.35, (term.def.z + midZ) / 2);
        pos.setXYZ(2, midX, 1.48, midZ);
        pos.needsUpdate = true;
      }
    }

    // Decay per-(laser,agent) VFX cooldowns
    for (const [key, rem] of this.laserVfxCooldowns.entries()) {
      const next = rem - dt;
      if (next <= 0) this.laserVfxCooldowns.delete(key);
      else this.laserVfxCooldowns.set(key, next);
    }

    for (const l of this.lasers) {
      if (l.empDisabledTimer > 0) l.empDisabledTimer = Math.max(0, l.empDisabledTimer - dt);
      if (l.cutterDisabledTimer > 0) l.cutterDisabledTimer = Math.max(0, l.cutterDisabledTimer - dt);
      const disabledByPlate = l.def.controlledByGroup ? groupStatus.get(l.def.controlledByGroup) === true : false;
      const disabledByTerminal = hackedLaserIds.has(l.def.id);
      const disabledByGadget = l.empDisabledTimer > 0 || l.cutterDisabledTimer > 0;

      // Optional pulsing/alternating laser grid timing (with 0.35s pre-ignition telegraph on emitters)
      let disabledByPulse = false;
      l.pulseWarning = false;
      if (l.def.pulsePeriod && l.def.pulsePeriod > 0) {
        const period = l.def.pulsePeriod;
        const duty = l.def.pulseDuty ?? 0.5;
        const phase = l.def.pulsePhase ?? 0;
        const cyclePos = (((this.loopElapsed + phase) % period) + period) % period;
        const onWindow = period * duty;
        if (cyclePos >= onWindow) {
          disabledByPulse = true;
          if (period - cyclePos <= 0.38) {
            l.pulseWarning = true;
          }
        }
      }

      l.active = !(disabledByPlate || disabledByTerminal || disabledByGadget || disabledByPulse);
      for (const bm of l.beamMeshes) {
        bm.visible = l.active;
      }
      if (l.barrierWall) {
        l.barrierWall.visible = l.active;
        if (l.active) {
          (l.barrierWall.material as THREE.MeshBasicMaterial).opacity =
            0.18 + 0.08 * Math.sin(this.simTime * 7.5 + l.curX1);
        }
      }
      for (const cap of l.emitterCaps) {
        const capHex = l.active
          ? 0xff2a55
          : l.pulseWarning
          ? (Math.sin(this.simTime * 36) > 0 ? 0xfbbf24 : 0xff2a55)
          : l.cutterDisabledTimer > 0
          ? 0xfbbf24
          : 0x22d3ee;
        (cap.material as THREE.MeshBasicMaterial).color.setHex(capHex);
      }

      if (l.active) {
        l.sparkTimer -= dt;
        if (l.sparkTimer <= 0) {
          l.sparkTimer = 0.16 + Math.random() * 0.22;
          const t = Math.random();
          this.spawnSpark(
            l.curX1 + (l.curX2 - l.curX1) * t,
            0.48 + Math.random() * 0.95,
            l.curZ1 + (l.curZ2 - l.curZ1) * t
          );
        }

        const laserTripDist = this.isHardcoreLaserVaultActive() ? 0.48 : 0.42;
        for (const a of agents) {
          const hit = this.closestPointOnSegment(a.x, a.z, l.curX1, l.curZ1, l.curX2, l.curZ2);
          if (hit.dist < laserTripDist) {
            const ix = hit.x;
            const iz = hit.z;
            this.triggerAlarm(`${a.label} TRIPPED LASER`);
            this.spawnLaserGridVfx(ix, 0.98, iz, 'active_trip');
            return;
          } else if (hit.dist < 1.18) {
            const cdKey = `${l.def.id}:${String(a.id)}`;
            if (!this.laserVfxCooldowns.has(cdKey)) {
              this.laserVfxCooldowns.set(cdKey, 0.24);
              this.spawnLaserGridVfx(hit.x, 0.92, hit.z, 'active_clip');
            }
          }
        }
      } else {
        // Recently disabled / cut / plate-deactivated laser grid: crisp residual sparks & prism refraction on pass-through!
        for (const a of agents) {
          const hit = this.closestPointOnSegment(a.x, a.z, l.curX1, l.curZ1, l.curX2, l.curZ2);
          if (hit.dist < 0.65) {
            const cdKey = `${l.def.id}:${String(a.id)}`;
            if (!this.laserVfxCooldowns.has(cdKey)) {
              this.laserVfxCooldowns.set(cdKey, 0.22);
              this.spawnLaserGridVfx(
                hit.x,
                0.92,
                hit.z,
                l.cutterDisabledTimer > 0 ? 'cut_pass' : 'disabled_pass'
              );
            }
          }
        }
      }
    }

    // 6. Swiveling Security Cameras + Overhead Beam Detection (Spots Live Thief OR Any Ghost!)
    const camWallGrace = this.isHardcoreLaserVaultActive() ? 0.18 : 0.25;
    for (const cam of this.securityCameras) {
      if (cam.empDisabledTimer > 0) cam.empDisabledTimer = Math.max(0, cam.empDisabledTimer - dt);
      if (cam.hackedTimer > 0) cam.hackedTimer = Math.max(0, cam.hackedTimer - dt);
      const disabledByPlate = cam.def.controlledByGroup ? groupStatus.get(cam.def.controlledByGroup) === true : false;
      const disabledByTerminal = hackedCameraIds.has(cam.def.id);
      const disabledByHack = cam.hackedTimer > 0;
      cam.active = !(disabledByPlate || disabledByTerminal || cam.empDisabledTimer > 0 || disabledByHack);
      this.updateSecurityCameraVisual(cam, this.loopElapsed, dt);

      if (!cam.active) continue;

      const fwdX = Math.sin(cam.currentAngle);
      const fwdZ = Math.cos(cam.currentAngle);
      const ox = cam.def.x + fwdX * 0.35;
      const oz = cam.def.z + fwdZ * 0.35;

      for (const a of agents) {
        if (this.isPointInSmoke(a.x, a.z)) continue;
        const dx = a.x - ox;
        const dz = a.z - oz;
        const dist = Math.hypot(dx, dz);
        if (dist > cam.def.range || dist < 0.1) continue;
        const angToAgent = Math.atan2(dx, dz);
        let angDiff = angToAgent - cam.currentAngle;
        while (angDiff > Math.PI) angDiff -= Math.PI * 2;
        while (angDiff < -Math.PI) angDiff += Math.PI * 2;
        if (Math.abs(angDiff) <= cam.def.fovHalfAngle) {
          const wallDist = this.rayHitsVisionBlocker(ox, oz, dx / dist, dz / dist, dist);
          if (wallDist >= dist - camWallGrace) {
            this.triggerAlarm(`${a.label} SPOTTED BY CAMERA`);
            return;
          }
        }
      }
    }

    // 7. Diamond Pickup + Celebratory Animation & Prism Burst
    if (!this.diamondGrabbed) {
      for (const a of agents) {
        if (Math.hypot(a.x - this.currentLevel.diamond.x, a.z - this.currentLevel.diamond.z) <= 1.35) {
          this.diamondGrabbed = true;
          this.diamondCarrier = a.id;
          if (this.diamondNode) this.diamondNode.visible = false;
          this.audio.play('diamond_grab');

          // Trigger diamond grab celebration animation on the carrier
          if (a.id === 'player') {
            triggerRigCelebration(this.playerRig);
          } else if (this.ghosts[a.id]) {
            triggerRigCelebration(this.ghosts[a.id].rig);
          }

          // Expanding prism shockwave ring + celebratory shimmer burst
          this.spawnPulseRing(this.currentLevel.diamond.x, this.currentLevel.diamond.z, 0x67e8f9, 0.72);
          for (let k = 0; k < 18; k++) {
            this.spawnGlowMote(
              this.currentLevel.diamond.x + (Math.random() - 0.5) * 1.1,
              1.3 + Math.random() * 1.0,
              this.currentLevel.diamond.z + (Math.random() - 0.5) * 1.1,
              k % 3 === 0 ? 0xffffff : 0x67e8f9,
              0.42,
              0.92
            );
          }
          this.ui.showToast(`DIAMOND SECURED BY ${a.label}! REACH EXIT TOGETHER`, 'success');
          break;
        }
      }
    }

    // 8. Guards Patrol + Shockwave Knockback/Stagger + Hacker Upgrades (Radio Corruptor / Patrol Reverser) + Vision Cones
    const guardWallGrace = this.isHardcoreLaserVaultActive() ? 0.18 : 0.25;
    for (const g of this.guards) {
      let guardSpeed = 0;
      g.investigatingHolo = false;
      let staggerFrac = 0;

      if (g.radioCorruptTimer > 0) {
        g.radioCorruptTimer = Math.max(0, g.radioCorruptTimer - dt);
        if (g.radioCorruptTimer <= 0) {
          g.corruptDetectGrace = 0;
        }
      }
      if (g.patrolReverseTimer > 0) {
        g.patrolReverseTimer = Math.max(0, g.patrolReverseTimer - dt);
        if (g.patrolReverseTimer <= 0 && g.patrolDir === -1) {
          g.patrolDir = 1;
          if (g.def.waypoints.length >= 2) {
            g.wpIndex = (g.wpIndex + 1) % g.def.waypoints.length;
          }
        }
      }
      if (g.tripwireSlowTimer > 0) {
        g.tripwireSlowTimer = Math.max(0, g.tripwireSlowTimer - dt);
      }

      if (g.staggerTimer > 0) {
        g.staggerTimer = Math.max(0, g.staggerTimer - dt);
        staggerFrac = Math.min(1, g.staggerTimer / Math.max(0.2, g.staggerMax));

        // Apply physical knockback displacement resolved against walls/pillars/doors
        const hw = this.currentLevel.width / 2 - 0.65;
        const hd = this.currentLevel.depth / 2 - 0.65;
        const nx = Math.max(-hw, Math.min(hw, g.x + g.knockbackVx * dt));
        const nz = Math.max(-hd, Math.min(hd, g.z + g.knockbackVz * dt));
        const resolved = this.resolveCircleColliders(nx, nz, PLAYER_RADIUS);
        g.x = resolved.x;
        g.z = resolved.z;

        const damp = Math.exp(-5.4 * dt);
        g.knockbackVx *= damp;
        g.knockbackVz *= damp;
      } else {
        // Check if an active Hologram Decoy is within distraction range
        let nearestHolo: HologramDecoyRuntime | null = null;
        let nearestHoloDist = HOLO_GUARD_RANGE;
        for (const h of this.holograms) {
          const d = Math.hypot(h.x - g.x, h.z - g.z);
          if (d < nearestHoloDist) {
            nearestHoloDist = d;
            nearestHolo = h;
          }
        }

        const slowMult = g.tripwireSlowTimer > 0 ? 0.45 : 1.0;
        const guardSpeedMult = this.getGuardSpeedMultiplier() * slowMult;
        if (nearestHolo) {
          g.investigatingHolo = true;
          const dx = nearestHolo.x - g.x;
          const dz = nearestHolo.z - g.z;
          const dist = Math.hypot(dx, dz);
          const targetRot = Math.atan2(dx, dz);
          let diff = targetRot - g.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          g.rotY += diff * Math.min(1, dt * 7.5 * guardSpeedMult);

          // Move toward the hologram decoy until within inspection distance (~1.45 units)
          if (dist > 1.45) {
            const moveSpd = g.def.speed * 0.86 * guardSpeedMult;
            const step = Math.min(dist - 1.4, moveSpd * dt);
            const nx = g.x + (dx / dist) * step;
            const nz = g.z + (dz / dist) * step;
            const resolved = this.resolveCircleColliders(nx, nz, PLAYER_RADIUS);
            guardSpeed = Math.hypot(resolved.x - g.x, resolved.z - g.z) / Math.max(0.001, dt);
            g.x = resolved.x;
            g.z = resolved.z;
          }
        } else if (g.distractTimer > 0 && g.distractTarget) {
          g.distractTimer -= dt;
          const targetRot = Math.atan2(g.distractTarget.x - g.x, g.distractTarget.z - g.z);
          let diff = targetRot - g.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          g.rotY += diff * Math.min(1, dt * 6 * guardSpeedMult);
          if (g.distractTimer <= 0) g.distractTarget = null;
        } else if (g.def.waypoints.length >= 2) {
          if (g.pauseTimer > 0) {
            g.pauseTimer -= dt;
          } else {
            const wp = g.def.waypoints[g.wpIndex];
            const dx = wp.x - g.x;
            const dz = wp.z - g.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.16) {
              const len = g.def.waypoints.length;
              g.wpIndex = (g.wpIndex + g.patrolDir + len) % len;
              g.pauseTimer = (g.def.pauseAtWaypoint ?? 0.6) / guardSpeedMult;
            } else {
              const step = Math.min(dist, g.def.speed * guardSpeedMult * dt);
              const resolved = this.resolveCircleColliders(
                g.x + (dx / dist) * step,
                g.z + (dz / dist) * step,
                PLAYER_RADIUS
              );
              guardSpeed = Math.hypot(resolved.x - g.x, resolved.z - g.z) / Math.max(0.001, dt);
              g.x = resolved.x;
              g.z = resolved.z;
              const targetRot = Math.atan2(dx, dz);
              let diff = targetRot - g.rotY;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              g.rotY += diff * Math.min(1, dt * 8 * guardSpeedMult);
            }
          }
        }
      }

      // Shift guard vision cone & floor ring: cyan-white flicker while staggered, glitch-cyan/violet while hacked, amber when distracted, crimson when patrolling
      const distracted = g.investigatingHolo || g.distractTimer > 0;
      const radioCorrupted = g.radioCorruptTimer > 0;
      const patrolReversed = g.patrolReverseTimer > 0;
      if (staggerFrac > 0) {
        (g.coneMat.uniforms.uColor.value as THREE.Color).setHex(0x38bdf8);
        g.coneMat.uniforms.uOpacity.value = 0.14 + 0.14 * Math.abs(Math.sin(this.simTime * 28));
        (g.coneEdgeLine.material as THREE.LineBasicMaterial).color.setHex(0x67e8f9);
        if (g.rig.floorRing) {
          const rMat = g.rig.floorRing.material as THREE.MeshBasicMaterial;
          rMat.color.setHex(Math.sin(this.simTime * 28) > 0 ? 0xe0f2fe : 0x22d3ee);
        }
        if (Math.random() < dt * 11) {
          this.spawnGlowMote(
            g.x + (Math.random() - 0.5) * 0.65,
            0.6 + Math.random() * 1.1,
            g.z + (Math.random() - 0.5) * 0.65,
            0x67e8f9,
            0.22,
            0.34
          );
        }
      } else if (radioCorrupted || patrolReversed) {
        const glitchColor = radioCorrupted ? 0x06b6d4 : 0xc084fc;
        const edgeColor = patrolReversed && !radioCorrupted ? 0xe879f9 : 0x67e8f9;
        const flicker = Math.sin(this.simTime * 34 + g.x) > -0.35;
        (g.coneMat.uniforms.uColor.value as THREE.Color).setHex(glitchColor);
        g.coneMat.uniforms.uOpacity.value = flicker ? 0.28 : 0.12;
        (g.coneEdgeLine.material as THREE.LineBasicMaterial).color.setHex(edgeColor);
        if (g.rig.floorRing) {
          const rMat = g.rig.floorRing.material as THREE.MeshBasicMaterial;
          rMat.color.setHex(flicker ? edgeColor : 0x10b981);
        }
        if (Math.random() < dt * 9) {
          this.spawnGlowMote(
            g.x + (Math.random() - 0.5) * 0.65,
            0.95 + Math.random() * 0.85,
            g.z + (Math.random() - 0.5) * 0.65,
            patrolReversed && Math.random() < 0.5 ? 0xc084fc : 0x22d3ee,
            0.2,
            0.32
          );
        }
      } else {
        (g.coneMat.uniforms.uColor.value as THREE.Color).setHex(distracted ? 0xff9f1c : 0xff2a55);
        g.coneMat.uniforms.uOpacity.value = 0.42;
        (g.coneEdgeLine.material as THREE.LineBasicMaterial).color.setHex(distracted ? 0xfbbf24 : 0xff5c7a);
        if (g.rig.floorRing) {
          const rMat = g.rig.floorRing.material as THREE.MeshBasicMaterial;
          rMat.color.setHex(distracted ? 0xfbbf24 : 0xf43f5e);
        }
      }

      g.rig.root.position.set(g.x, 0, g.z);
      g.rig.root.rotation.y = g.rotY;
      animateCharacterRig(g.rig, this.simTime, guardSpeed, false, false, true, dt, 1.0, staggerFrac);
      this.updateGuardCone(g);

      // Skip vision detection while guard is staggered/EMP-stunned
      if (staggerFrac > 0) continue;

      // Effective vision cone (narrowed & shortened when Radio Corruptor is active)
      const effVisionRange = radioCorrupted ? g.def.visionRange * 0.7 : g.def.visionRange;
      const effVisionHalfAngle = radioCorrupted ? g.def.visionHalfAngle * 0.55 : g.def.visionHalfAngle;

      // Vision detection against all versions of you (blocked by walls AND smoke clouds!)
      let spottedLabel: string | null = null;
      for (const a of agents) {
        if (this.isPointInSmoke(a.x, a.z)) continue;
        const dx = a.x - g.x;
        const dz = a.z - g.z;
        const dist = Math.hypot(dx, dz);
        if (dist > effVisionRange || dist < 0.05) continue;
        const angToAgent = Math.atan2(dx, dz);
        let angDiff = angToAgent - g.rotY;
        while (angDiff > Math.PI) angDiff -= Math.PI * 2;
        while (angDiff < -Math.PI) angDiff += Math.PI * 2;
        if (Math.abs(angDiff) <= effVisionHalfAngle) {
          const wallDist = this.rayHitsVisionBlocker(g.x, g.z, dx / dist, dz / dist, dist);
          if (wallDist >= dist - guardWallGrace) {
            spottedLabel = a.label;
            break;
          }
        }
      }

      if (spottedLabel) {
        if (radioCorrupted) {
          // Radio Corruptor delays detection before alarm triggers
          g.corruptDetectGrace += dt;
          if (g.corruptDetectGrace >= HACKER_RADIO_DETECT_DELAY) {
            this.triggerAlarm(`${spottedLabel} SPOTTED BY GUARD`);
            return;
          }
        } else {
          this.triggerAlarm(`${spottedLabel} SPOTTED BY GUARD`);
          return;
        }
      } else if (g.corruptDetectGrace > 0) {
        g.corruptDetectGrace = Math.max(0, g.corruptDetectGrace - dt * 1.5);
      }
    }

    // 8b. Update real-time danger level for Adaptive Stealth Music & Guard Heartbeat
    this.currentDangerLevel = this.computeDangerLevel();

    // 9. Check Extraction Zone (All active ghosts + live thief together with Diamond)
    let inExitCount = 0;
    this.playerInExit =
      Math.hypot(this.playerX - this.currentLevel.exit.x, this.playerZ - this.currentLevel.exit.z) <=
      this.currentLevel.exitRadius;
    if (this.playerInExit) inExitCount++;

    for (const g of this.ghosts) {
      g.inExit =
        Math.hypot(g.x - this.currentLevel.exit.x, g.z - this.currentLevel.exit.z) <=
        this.currentLevel.exitRadius;
      if (g.inExit) inExitCount++;
    }

    if (this.diamondGrabbed && inExitCount === agents.length) {
      this.startVictoryCinematic();
    }
  }

  private computeDangerLevel(): number {
    if (this.screen !== 'playing' || this.victoryCinematicActive) {
      this.currentGuardThreat = 0;
      this.securityDetection = 0;
      return 0;
    }

    // Evaluate proximity & sightline tension for both the live thief and all active ghosts
    const trackedAgents: { x: number; z: number; weight: number }[] = [
      { x: this.playerX, z: this.playerZ, weight: 1.0 },
      ...this.ghosts.map((ghost) => ({ x: ghost.x, z: ghost.z, weight: 0.86 })),
    ];

    let maxGuardThreat = 0;
    let rawDetection = 0;
    for (const g of this.guards) {
      if (g.staggerTimer > 0) continue;
      for (const a of trackedAgents) {
        if (this.isPointInSmoke(a.x, a.z)) continue;
        const dx = a.x - g.x;
        const dz = a.z - g.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 11.5) {
          let threat = Math.pow(Math.max(0, 1 - dist / 11.5), 1.2) * 0.84 * a.weight;
          // Extra tension if thief or ghost is inside/near the guard's sightline cone
          if (dist > 0.1) {
            const angToAgent = Math.atan2(dx, dz);
            let angDiff = angToAgent - g.rotY;
            while (angDiff > Math.PI) angDiff -= Math.PI * 2;
            while (angDiff < -Math.PI) angDiff += Math.PI * 2;
            const inWideCone = Math.abs(angDiff) < g.def.visionHalfAngle * 1.75;
            if (inWideCone) {
              threat += 0.2 * a.weight;
              const sightProx = Math.max(0, 1 - dist / (g.def.visionRange + 2.4));
              const detBoost = (0.35 + sightProx * 0.65) * a.weight;
              if (detBoost > rawDetection) rawDetection = detBoost;
            }
          }
          // Alerted / investigating boost
          if (g.distractTimer > 0 || g.investigatingHolo) {
            threat += 0.18 * a.weight;
            rawDetection = Math.max(rawDetection, Math.min(1, threat * 0.85));
          }
          if (threat > maxGuardThreat) maxGuardThreat = threat;
        }
      }
    }
    this.currentGuardThreat = Math.min(1, maxGuardThreat);

    let maxLaserThreat = 0;
    for (const l of this.lasers) {
      if (!l.active) continue;
      const dist = this.pointToSegmentDist(this.playerX, this.playerZ, l.curX1, l.curZ1, l.curX2, l.curZ2);
      const isMoving = Boolean(l.def.moveOffset);
      const range = isMoving ? 8.5 : 5.5;
      if (dist < range) {
        const threat = Math.pow(1 - dist / range, 1.15) * (isMoving ? 0.72 : 0.5);
        if (threat > maxLaserThreat) maxLaserThreat = threat;
      }
    }

    let maxCamThreat = 0;
    for (const cam of this.securityCameras) {
      if (!cam.active || cam.lockedHoloId !== null || cam.hackedTimer > 0) continue;
      for (const a of trackedAgents) {
        if (this.isPointInSmoke(a.x, a.z)) continue;
        const dx = a.x - cam.def.x;
        const dz = a.z - cam.def.z;
        const dist = Math.hypot(dx, dz);
        const range = cam.def.range + 2.2;
        if (dist < range) {
          const threat = (1 - dist / range) * 0.42 * a.weight;
          if (threat > maxCamThreat) maxCamThreat = threat;
          if (dist > 0.1) {
            const angToAgent = Math.atan2(dx, dz);
            let angDiff = angToAgent - cam.currentAngle;
            while (angDiff > Math.PI) angDiff -= Math.PI * 2;
            while (angDiff < -Math.PI) angDiff += Math.PI * 2;
            if (Math.abs(angDiff) < cam.def.fovHalfAngle * 1.85) {
              const camDet = Math.max(0, 1 - dist / range) * 0.78 * a.weight;
              if (camDet > rawDetection) rawDetection = camDet;
            }
          }
        }
      }
    }

    // Smooth real-time security detection meter (rises rapidly under threat, relaxes smoothly when safe)
    const targetDetection = Math.min(1, Math.max(rawDetection, maxGuardThreat * 0.75, maxCamThreat * 0.65));
    const detLerp = targetDetection > this.securityDetection ? 0.14 : 0.055;
    this.securityDetection += (targetDetection - this.securityDetection) * detLerp;
    if (this.securityDetection < 0.005) this.securityDetection = 0;

    const threats = [maxGuardThreat, maxLaserThreat, maxCamThreat].sort((a, b) => b - a);
    return Math.min(1, threats[0] + threats[1] * 0.25);
  }

  private stepVictoryCelebration(dt: number): void {
    // Animate celebrating thief & synchronized ghosts in slow-motion inside the Extraction Zone
    animateCharacterRig(
      this.playerRig,
      this.simTime,
      0,
      false,
      this.diamondCarrier === 'player',
      false,
      dt
    );
    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      animateCharacterRig(
        g.rig,
        this.simTime,
        0,
        false,
        this.diamondCarrier === i,
        false,
        dt,
        1.0
      );
    }

    // Keep lasers, cameras, holograms, and guards gliding smoothly in slow-motion backdrop
    this.updateHolograms(dt);
    this.updateLasersTransform(this.loopElapsed + this.victoryCinematicTimer * VICTORY_SLOWMO_SCALE);
    for (const cam of this.securityCameras) {
      if (cam.active) {
        this.updateSecurityCameraVisual(
          cam,
          this.loopElapsed + this.victoryCinematicTimer * VICTORY_SLOWMO_SCALE,
          dt
        );
      }
    }
    for (const g of this.guards) {
      animateCharacterRig(g.rig, this.simTime, 0, false, false, true, dt);
      this.updateGuardCone(g);
    }
  }

  private stepTitleShowcase(dt: number): void {
    // Animate the live preview moment: 3 glowing ghosts + live thief + sweeping cameras + crossfire lasers!
    const t = this.simTime;
    const px = Math.cos(t * 0.55) * 6.4;
    const pz = Math.sin(t * 0.55) * 4.2 + 1.2;
    const pRot = Math.atan2(-Math.sin(t * 0.55) * 6.4, Math.cos(t * 0.55) * 4.2);
    this.playerRig.root.position.set(px, 0, pz);
    this.playerRig.root.rotation.y = pRot;
    animateCharacterRig(this.playerRig, t, 5.2, false, false, false, dt);

    for (const sg of this.showcaseGhosts) {
      const a = t * 0.55 + sg.phase;
      const gx = sg.offsetX + Math.cos(a) * sg.radiusX;
      const gz = sg.offsetZ + Math.sin(a) * sg.radiusZ;
      const gRot = Math.atan2(-Math.sin(a) * sg.radiusX, Math.cos(a) * sg.radiusZ);
      sg.rig.root.position.set(gx, 0, gz);
      sg.rig.root.rotation.y = gRot;
      animateCharacterRig(sg.rig, t, 5.0, false, false, false, dt);
    }

    // Animate moving crossfire lasers & swiveling cameras on the title backdrop
    this.updateLasersTransform(t);
    for (const cam of this.securityCameras) {
      cam.active = true;
      this.updateSecurityCameraVisual(cam, t);
    }

    for (const g of this.guards) {
      if (g.def.waypoints.length >= 2) {
        const wp = g.def.waypoints[g.wpIndex];
        const dx = wp.x - g.x;
        const dz = wp.z - g.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.2) {
          g.wpIndex = (g.wpIndex + 1) % g.def.waypoints.length;
        } else {
          g.x += (dx / dist) * g.def.speed * dt;
          g.z += (dz / dist) * g.def.speed * dt;
          g.rotY = Math.atan2(dx, dz);
        }
        g.rig.root.position.set(g.x, 0, g.z);
        g.rig.root.rotation.y = g.rotY;
        animateCharacterRig(g.rig, t, g.def.speed, false, false, true, dt);
        this.updateGuardCone(g);
      }
    }
  }

  private updateGuardCone(g: GuardRuntime): void {
    const posAttr = g.coneMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const edgeAttr = g.coneEdgeLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const segments = posAttr.count - 2;

    g.coneMat.uniforms.uTime.value = this.simTime;
    (g.coneMat.uniforms.uOrigin.value as THREE.Vector2).set(g.x, g.z);

    posAttr.setXYZ(0, g.x, 0.05, g.z);
    edgeAttr.setXYZ(0, g.x, 0.06, g.z);

    const radioCorrupted = g.radioCorruptTimer > 0;
    const effHalfAngle = radioCorrupted ? g.def.visionHalfAngle * 0.55 : g.def.visionHalfAngle;
    const effRange = radioCorrupted ? g.def.visionRange * 0.7 : g.def.visionRange;

    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const angle = g.rotY - effHalfAngle + frac * effHalfAngle * 2;
      const dx = Math.sin(angle);
      const dz = Math.cos(angle);
      const dist = this.rayHitsVisionBlocker(g.x, g.z, dx, dz, effRange);
      const px = g.x + dx * dist;
      const pz = g.z + dz * dist;
      posAttr.setXYZ(i + 1, px, 0.05, pz);
      edgeAttr.setXYZ(i + 1, px, 0.06, pz);
    }
    edgeAttr.setXYZ(segments + 2, g.x, 0.06, g.z);
    posAttr.needsUpdate = true;
    edgeAttr.needsUpdate = true;
  }

  private spawnPulseRing(x: number, z: number, colorHex: number, maxAge = 0.65): void {
    const geo = new THREE.RingGeometry(0.28, 0.44, 36).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.14, z);
    this.levelGroup.add(mesh);
    this.pingRings.push({ mesh, age: 0, maxAge });
  }

  private spawnSpark(x: number, y: number, z: number): void {
    if (this.sparks.length > 56) return;
    const mat = Math.random() < 0.45 ? this.sparkMatHot : this.sparkMatRed;
    const mesh = new THREE.Mesh(this.sparkGeo, mat);
    mesh.position.set(x, y, z);
    this.levelGroup.add(mesh);
    this.sparks.push({
      mesh,
      vx: (Math.random() - 0.5) * 3.8,
      vy: 1.2 + Math.random() * 2.6,
      vz: (Math.random() - 0.5) * 3.8,
      life: 0,
      maxLife: 0.32 + Math.random() * 0.24,
      gravity: 9.0,
    });
  }

  private closestPointOnSegment(
    px: number,
    pz: number,
    x1: number,
    z1: number,
    x2: number,
    z2: number
  ): { x: number; z: number; dist: number } {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq)) : 0;
    const cx = x1 + t * dx;
    const cz = z1 + t * dz;
    return { x: cx, z: cz, dist: Math.hypot(px - cx, pz - cz) };
  }

  /**
   * Spawns custom 3D electric spark bursts (bright cyan/magenta/amber elongated additive streaks
   * with velocity, gravity, and floor bounce) + a crisp chromatic prism refraction ring
   * at the laser-grid intersection point.
   */
  public spawnLaserGridVfx(
    x: number,
    y: number,
    z: number,
    mode: 'active_clip' | 'active_trip' | 'disabled_pass' | 'cut_pass' = 'active_clip',
    overridePrimaryHex?: number
  ): void {
    const count = mode === 'active_trip' ? 18 : mode === 'cut_pass' ? 14 : 11;
    const speedScale = mode === 'active_trip' ? 5.8 : 4.2;

    for (let i = 0; i < count; i++) {
      if (this.electricSparks.length >= 96) break;
      const matIdx =
        mode === 'cut_pass'
          ? i % 3 === 0
            ? 2
            : i % 3 === 1
            ? 0
            : 2
          : mode === 'active_trip'
          ? i % 3 === 0
            ? 1
            : i % 3 === 1
            ? 2
            : 0
          : i % 3;
      const mesh = new THREE.Mesh(this.electricSparkGeo, this.electricSparkMats[matIdx]);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.16,
        y + (Math.random() - 0.5) * 0.28,
        z + (Math.random() - 0.5) * 0.16
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.45 + Math.random() * 0.85) * speedScale;
      const vx = Math.cos(ang) * spd;
      const vy = 1.6 + Math.random() * 3.4;
      const vz = Math.sin(ang) * spd;
      const baseScale = 0.75 + Math.random() * 0.65;
      mesh.scale.setScalar(baseScale);
      this.levelGroup.add(mesh);
      this.electricSparks.push({
        mesh,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.24,
        gravity: 11.2,
        baseScale,
      });
    }

    // Crisp chromatic prism refraction / distortion ring at intersection point
    if (this.laserRefractions.length < 14) {
      const primaryHex =
        overridePrimaryHex ??
        (mode === 'cut_pass' ? 0xfbbf24 : mode === 'active_trip' ? 0xff38b8 : 0x22d3ee);
      const secondaryHex = mode === 'disabled_pass' ? 0xc084fc : 0xff38b8;
      const tertiaryHex = 0xffc83d;

      const mat = createLaserRefractionRingMaterial(primaryHex, secondaryHex, tertiaryHex);
      const mesh = new THREE.Mesh(this.refractionPlaneGeo, mat);
      mesh.position.set(x, y, z);
      mesh.quaternion.copy(this.camera.quaternion);
      this.levelGroup.add(mesh);

      this.laserRefractions.push({
        mesh,
        mat,
        age: 0,
        maxAge: mode === 'active_trip' ? 0.56 : 0.44,
        startScale: 0.42,
        endScale: mode === 'active_trip' ? 1.85 : 1.32,
        spinSpeed: (Math.random() < 0.5 ? -1 : 1) * 2.4,
      });
    }

    // Subtle additive glow flash mote at exact intersection point
    this.spawnGlowMote(
      x,
      y,
      z,
      overridePrimaryHex ?? (mode === 'cut_pass' ? 0xfbbf24 : 0x38f8ff),
      mode === 'active_trip' ? 1.15 : 0.72,
      0.24,
      { vx: 0, vy: 0.25, vz: 0 }
    );
  }

  private spawnGlowMote(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    scale: number,
    maxLife: number,
    customVel?: { vx: number; vy: number; vz: number }
  ): void {
    if (this.motes.length > 140) return;
    const mat = new THREE.SpriteMaterial({
      map: this.softGlowTex,
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    this.levelGroup.add(sprite);
    this.motes.push({
      sprite,
      vx: customVel ? customVel.vx : (Math.random() - 0.5) * 0.55,
      vy: customVel ? customVel.vy : 0.45 + Math.random() * 0.85,
      vz: customVel ? customVel.vz : (Math.random() - 0.5) * 0.55,
      life: 0,
      maxLife,
      baseScale: scale,
    });
  }

  private spawnHoloScanlineParticle(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    maxLife = 0.55,
    useDiamond = false,
    yaw?: number
  ): void {
    if (this.scanlines.length > 90) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(useDiamond ? this.diamondTrailGeo : this.scanlineGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw !== undefined ? yaw : Math.random() * Math.PI * 2;
    if (!useDiamond) {
      const lenScale = 0.65 + Math.random() * 0.95;
      mesh.scale.set(lenScale, 1, 1);
    }
    this.levelGroup.add(mesh);
    this.scanlines.push({
      mesh,
      baseX: x,
      baseZ: z,
      vy: useDiamond ? 0.65 + Math.random() * 0.55 : 0.95 + Math.random() * 1.15,
      jitterAmp: useDiamond ? 0.03 : 0.065 + Math.random() * 0.075,
      jitterFreq: 22 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      life: 0,
      maxLife,
      spinSpeed: useDiamond ? 4.2 : 0.45,
    });
  }

  private spawnHoloRingBurst(x: number, z: number, colorHex: number, delay = 0): void {
    if (this.holoRingBursts.length > 24) return;
    // Crisp hexagonal holographic grid ring that sweeps vertically up the decoy projection
    const geo = new THREE.RingGeometry(0.46, 0.58, 6).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.08, z);
    mesh.visible = delay <= 0;
    this.levelGroup.add(mesh);
    this.holoRingBursts.push({
      mesh,
      startY: 0.08,
      endY: 2.18,
      startScale: 0.72,
      endScale: 1.55,
      age: 0,
      maxAge: 0.58,
      delay,
    });
  }

  private spawnHoloDistortionFlare(x: number, z: number, colorHex: number): void {
    if (this.holoDistortionFlares.length > 10) return;
    const shellGeo = new THREE.CylinderGeometry(0.76, 0.54, 2.1, 24, 6, true);
    const shellMat = createHoloDistortionFlareMaterial(colorHex);
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.set(x, 1.08, z);
    this.levelGroup.add(shell);

    const glintMat = new THREE.SpriteMaterial({
      map: this.holoFlareTex,
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glint = new THREE.Sprite(glintMat);
    glint.position.set(x, 1.05, z);
    glint.scale.set(2.4, 1.35, 1);
    this.levelGroup.add(glint);

    this.holoDistortionFlares.push({
      shell,
      shellMat,
      glint,
      age: 0,
      maxAge: 0.48,
    });
  }

  private emitPlayerNeonTrail(x: number, z: number, rotY: number): void {
    const trail = getTrailById(this.save.equippedTrail);
    const backX = x - Math.sin(rotY) * 0.22;
    const backZ = z - Math.cos(rotY) * 0.22;

    if (trail.style === 'cyan_pulse') {
      this.spawnGlowMote(backX, 0.35 + Math.random() * 0.55, backZ, trail.primaryHex, 0.26, 0.44);
    } else if (trail.style === 'violet_glitch') {
      this.spawnHoloScanlineParticle(
        backX + (Math.random() - 0.5) * 0.25,
        0.3 + Math.random() * 0.85,
        backZ + (Math.random() - 0.5) * 0.25,
        Math.random() < 0.65 ? trail.primaryHex : trail.secondaryHex,
        0.42,
        false,
        rotY + Math.PI / 2
      );
      this.spawnGlowMote(backX, 0.42, backZ, trail.secondaryHex, 0.22, 0.36);
    } else if (trail.style === 'emerald_circuit') {
      this.spawnHoloScanlineParticle(
        backX + (Math.random() - 0.5) * 0.24,
        0.26 + Math.random() * 0.55,
        backZ + (Math.random() - 0.5) * 0.24,
        trail.primaryHex,
        0.48,
        true
      );
      this.spawnGlowMote(backX, 0.32, backZ, trail.secondaryHex, 0.24, 0.42);
    } else if (trail.style === 'solar_flare') {
      this.spawnGlowMote(
        backX + (Math.random() - 0.5) * 0.2,
        0.3 + Math.random() * 0.65,
        backZ + (Math.random() - 0.5) * 0.2,
        Math.random() < 0.6 ? trail.primaryHex : trail.secondaryHex,
        0.32,
        0.48
      );
      if (Math.random() < 0.45) {
        this.spawnSpark(backX, 0.45, backZ);
      }
    } else if (trail.style === 'crimson_ribbon') {
      const sideX = Math.cos(rotY) * 0.22;
      const sideZ = -Math.sin(rotY) * 0.22;
      this.spawnHoloScanlineParticle(backX + sideX, 0.45, backZ + sideZ, trail.primaryHex, 0.36, false, rotY);
      this.spawnHoloScanlineParticle(backX - sideX, 0.45, backZ - sideZ, trail.secondaryHex, 0.36, false, rotY);
      this.spawnGlowMote(backX, 0.38, backZ, trail.primaryHex, 0.28, 0.38);
    } else {
      // prismatic_quantum
      const spectrum = [0x22d3ee, 0xa78bfa, 0x34d399, 0xfbbf24, 0xf472b6];
      const col = spectrum[this.trailPrismIdx % spectrum.length];
      this.trailPrismIdx++;
      this.spawnGlowMote(backX, 0.36 + Math.random() * 0.6, backZ, col, 0.30, 0.52);
      this.spawnHoloScanlineParticle(
        backX + (Math.random() - 0.5) * 0.24,
        0.32 + Math.random() * 0.6,
        backZ + (Math.random() - 0.5) * 0.24,
        col,
        0.46,
        this.trailPrismIdx % 2 === 0
      );
    }
  }

  private startVictoryCinematic(): void {
    if (this.victoryCinematicActive) return;
    this.victoryCinematicActive = true;
    this.victoryCinematicTimer = 0;
    this.victoryBurstTimer = 0;
    this.victoryCelebrateReTriggered = false;
    this.currentDangerLevel = 0;
    this.securityDetection = 0;
    this.audio.stopDynamicSiren();

    this.audio.play('level_win');
    this.audio.playVictorySwell();

    // Persist progress immediately so it is never lost (skip campaign records for custom creator floors)
    const loopsUsed = this.ghostRecordings.length + 1;
    const clearTimeSec = Math.max(0.1, Math.round(this.loopElapsed * 10) / 10);

    let masterInfo: MasterVictoryInfo | undefined;
    if (this.masterModeActive) {
      const activeCount = this.getActiveMasterModifierCount();
      if (activeCount > 0) {
        const multiplier = computeMasterMultiplierFromMods(this.masterModifiers);
        const rank = computeHeistRank(loopsUsed, this.currentLevel.parLoops);
        const rankBase = rank === 'S' ? 2000 : rank === 'A' ? 1400 : 1000;
        const speedBonus = Math.max(0, Math.round((this.getLoopDuration() - clearTimeSec) * 45));
        const score = Math.round((rankBase + speedBonus) * multiplier);
        masterInfo = {
          modifiers: { ...this.masterModifiers },
          multiplier,
          score,
          tierLabel: getMasterTierLabelFromMods(this.masterModifiers),
          activeCount,
        };
      }
    }

    if (this.isCustomLevelMode) {
      this.victoryPendingStats = { loopsUsed, clearTimeSec, isNewBest: false, masterInfo };
    } else if (this.isVaultHeistMode) {
      const prevSRanks = countTotalSRanks(this.save, LEVELS);
      const prevCleared = countClearedFloors(this.save);
      this.vaultStreak++;
      const isNewBest = this.vaultDepth > this.save.bestVaultDepth;
      if (isNewBest) {
        this.save.bestVaultDepth = this.vaultDepth;
      }
      const newSRanks = countTotalSRanks(this.save, LEVELS);
      const newCleared = countClearedFloors(this.save);
      const unlockedNames: string[] = [];

      for (const gDef of getNewlyUnlockedGadgets(prevSRanks, newSRanks, prevCleared, newCleared)) {
        if (!this.save.equippedGadgets.includes(gDef.id)) {
          this.save.equippedGadgets.push(gDef.id);
        }
        unlockedNames.push(gDef.name);
      }
      for (const cgDef of getNewlyUnlockedCloneGadgets(prevSRanks, newSRanks, prevCleared, newCleared)) {
        if (!this.save.equippedCloneGadgets.includes(cgDef.id)) {
          this.save.equippedCloneGadgets.push(cgDef.id);
        }
        unlockedNames.push(`CLONE GADGET: ${cgDef.name}`);
      }
      for (const uDef of getNewlyUnlockedHackerUpgrades(prevSRanks, newSRanks, prevCleared, newCleared)) {
        if (!this.save.equippedHackerUpgrades.includes(uDef.id)) {
          this.save.equippedHackerUpgrades.push(uDef.id);
        }
        unlockedNames.push(`HACK UPGRADE: ${uDef.name}`);
      }

      void persistSaveData(this.save);
      this.victoryPendingStats = {
        loopsUsed,
        clearTimeSec,
        isNewBest,
        vaultInfo: {
          depth: this.vaultDepth,
          streak: this.vaultStreak,
          bestDepth: this.save.bestVaultDepth,
        },
        unlockedNames: unlockedNames.length > 0 ? unlockedNames : undefined,
        masterInfo,
      };
    } else if (this.isEndlessMode) {
      const prevSRanks = countTotalSRanks(this.save, LEVELS);
      const prevCleared = countClearedFloors(this.save);
      this.endlessStreak++;
      const isNewBest = this.endlessStreak > this.save.bestEndlessStreak;
      if (isNewBest) {
        this.save.bestEndlessStreak = this.endlessStreak;
      }
      const newSRanks = countTotalSRanks(this.save, LEVELS);
      const newCleared = countClearedFloors(this.save);
      const unlockedNames: string[] = [];
      for (const cgDef of getNewlyUnlockedCloneGadgets(prevSRanks, newSRanks, prevCleared, newCleared)) {
        if (!this.save.equippedCloneGadgets.includes(cgDef.id)) {
          this.save.equippedCloneGadgets.push(cgDef.id);
        }
        unlockedNames.push(`CLONE GADGET: ${cgDef.name}`);
      }
      void persistSaveData(this.save);
      this.victoryPendingStats = {
        loopsUsed,
        clearTimeSec,
        isNewBest,
        endlessInfo: {
          streak: this.endlessStreak,
          bestStreak: this.save.bestEndlessStreak,
        },
        unlockedNames: unlockedNames.length > 0 ? unlockedNames : undefined,
        masterInfo,
      };
    } else {
      const prevSRanks = countTotalSRanks(this.save, LEVELS);
      const prevCleared = countClearedFloors(this.save);
      const prevBestLoops = this.save.bestLoops[this.levelIndex];
      const prevBestTime = this.save.bestTimes[this.levelIndex];
      let isNewBest = false;

      if (prevBestLoops === undefined || loopsUsed < prevBestLoops) {
        this.save.bestLoops[this.levelIndex] = loopsUsed;
        isNewBest = true;
      }
      if (prevBestTime === undefined || clearTimeSec < prevBestTime) {
        this.save.bestTimes[this.levelIndex] = clearTimeSec;
        isNewBest = true;
      }

      // Track per-difficulty best loops & times for Floor 56: Laser Vault (Standard / Elite / Hardcore)
      if (!this.isEndlessMode && this.levelIndex === LASER_VAULT_INDEX) {
        if (!this.save.laserVaultRecords) this.save.laserVaultRecords = {};
        const prevVar = this.save.laserVaultRecords[this.laserVaultDifficulty];
        if (!prevVar) {
          this.save.laserVaultRecords[this.laserVaultDifficulty] = {
            bestLoops: loopsUsed,
            bestTime: clearTimeSec,
          };
          isNewBest = true;
        } else {
          if (loopsUsed < prevVar.bestLoops) {
            prevVar.bestLoops = loopsUsed;
            isNewBest = true;
          }
          if (clearTimeSec < prevVar.bestTime) {
            prevVar.bestTime = clearTimeSec;
            isNewBest = true;
          }
        }
      }

      if (masterInfo) {
        const prevMasterMods = this.save.masterClears[this.levelIndex] ?? 0;
        if (masterInfo.activeCount > prevMasterMods) {
          this.save.masterClears[this.levelIndex] = masterInfo.activeCount;
          isNewBest = true;
        }
        const { isNewPersonalBest } = recordMasterHeistRun(this.masterLeaderboardState, {
          levelIndex: this.levelIndex,
          levelCode: this.currentLevel.code,
          levelName: this.currentLevel.name,
          loopsUsed,
          clearTimeSec,
          modifiers: masterInfo.modifiers,
          multiplier: masterInfo.multiplier,
          score: masterInfo.score,
          tierLabel: masterInfo.tierLabel,
        });
        if (isNewPersonalBest) {
          isNewBest = true;
        }
        void persistMasterLeaderboard(this.masterLeaderboardState);
      }

      const newSRanks = countTotalSRanks(this.save, LEVELS);
      const newCleared = countClearedFloors(this.save);
      const unlockedNames: string[] = [];

      const newGadgets = getNewlyUnlockedGadgets(prevSRanks, newSRanks, prevCleared, newCleared);
      for (const gDef of newGadgets) {
        if (!this.save.equippedGadgets.includes(gDef.id)) {
          this.save.equippedGadgets.push(gDef.id);
        }
        unlockedNames.push(gDef.name);
      }
      const newCloneGadgets = getNewlyUnlockedCloneGadgets(
        prevSRanks,
        newSRanks,
        prevCleared,
        newCleared
      );
      for (const cgDef of newCloneGadgets) {
        if (!this.save.equippedCloneGadgets.includes(cgDef.id)) {
          this.save.equippedCloneGadgets.push(cgDef.id);
        }
        unlockedNames.push(`CLONE GADGET: ${cgDef.name}`);
      }
      const newHackerUpgrades = getNewlyUnlockedHackerUpgrades(
        prevSRanks,
        newSRanks,
        prevCleared,
        newCleared
      );
      for (const uDef of newHackerUpgrades) {
        if (!this.save.equippedHackerUpgrades.includes(uDef.id)) {
          this.save.equippedHackerUpgrades.push(uDef.id);
        }
        unlockedNames.push(`HACK UPGRADE: ${uDef.name}`);
      }
      unlockedNames.push(...getNewlyUnlockedCosmetics(prevSRanks, newSRanks));

      this.save.unlockedLevel = Math.max(
        this.save.unlockedLevel,
        Math.min(LEVELS.length - 1, this.levelIndex + 1)
      );
      this.save.currentLevel = this.save.unlockedLevel;
      void persistSaveData(this.save);
      this.victoryPendingStats = {
        loopsUsed,
        clearTimeSec,
        isNewBest,
        unlockedNames: unlockedNames.length > 0 ? unlockedNames : undefined,
        masterInfo,
      };
    }

    // Capture current camera pose for seamless pan/orbit into the Extraction Zone
    this.victoryCamStartPos.copy(this.camera.position);
    this.victoryCamStartLook.copy(this.lastCamLook);

    // Compute centroid of Extraction Zone + celebrating thief & ghosts
    let cx = this.currentLevel.exit.x + this.playerX;
    let cz = this.currentLevel.exit.z + this.playerZ;
    let count = 2;
    for (const g of this.ghosts) {
      cx += g.x;
      cz += g.z;
      count++;
    }
    this.victoryCamFocus.set(cx / count, 1.05, cz / count);
    this.victoryOrbitStartAngle = Math.atan2(
      this.victoryCamStartPos.x - this.victoryCamFocus.x,
      this.victoryCamStartPos.z - this.victoryCamFocus.z
    );

    // Trigger synchronized celebration animations on live thief + all ghosts!
    triggerRigCelebration(this.playerRig);
    for (const g of this.ghosts) {
      triggerRigCelebration(g.rig);
    }

    // Celebratory neon / diamond / emerald particle burst around Extraction Zone
    this.spawnVictoryBurst(this.victoryCamFocus.x, this.victoryCamFocus.z, 26);
    this.spawnPulseRing(this.currentLevel.exit.x, this.currentLevel.exit.z, 0x34d399, 0.95);
    this.spawnPulseRing(this.playerX, this.playerZ, 0x67e8f9, 0.78);
    for (const g of this.ghosts) {
      this.spawnPulseRing(g.x, g.z, g.recording.colorHex, 0.82);
    }

    this.ui.showToast('EXTRACTION SYNCHRONIZED!', 'success');

    if (!this.isCustomLevelMode) {
      noteFloorClearedForAds();
      void sendPlayablesScore(computeHeistScore(this.save, LEVELS));
      void flushPlayablesCloudSave();
    }
  }

  private spawnVictoryBurst(cx: number, cz: number, count: number): void {
    const palette = [0x67e8f9, 0x34d399, 0xfbbf24, 0xa78bfa, 0xffffff];
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + Math.random() * 0.4;
      const rad = 0.25 + Math.random() * (this.currentLevel.exitRadius * 0.85);
      const col = palette[k % palette.length];
      this.spawnGlowMote(
        cx + Math.cos(ang) * rad,
        0.4 + Math.random() * 1.4,
        cz + Math.sin(ang) * rad,
        col,
        0.34 + Math.random() * 0.22,
        1.15 + Math.random() * 0.45
      );
    }
  }

  private advanceVictoryCinematic(realDt: number): void {
    if (!this.victoryCinematicActive) return;
    this.victoryCinematicTimer += realDt;

    // Re-trigger synchronized celebration jump midway through slow-motion replay
    if (!this.victoryCelebrateReTriggered && this.victoryCinematicTimer >= 1.05) {
      this.victoryCelebrateReTriggered = true;
      triggerRigCelebration(this.playerRig);
      for (const g of this.ghosts) {
        triggerRigCelebration(g.rig);
      }
      this.spawnPulseRing(this.victoryCamFocus.x, this.victoryCamFocus.z, 0x67e8f9, 0.85);
    }

    // Continuous celebratory neon & diamond particle bursts during slow-mo pan
    this.victoryBurstTimer -= realDt;
    if (this.victoryBurstTimer <= 0) {
      this.victoryBurstTimer = 0.24;
      this.spawnVictoryBurst(this.victoryCamFocus.x, this.victoryCamFocus.z, 8);
    }

    if (this.victoryCinematicTimer >= VICTORY_CINEMATIC_DURATION) {
      this.finishVictoryCinematic();
    }
  }

  private finishVictoryCinematic(): void {
    this.victoryCinematicActive = false;
    this.screen = 'victory';
    const stats = this.victoryPendingStats ?? {
      loopsUsed: this.ghostRecordings.length + 1,
      clearTimeSec: Math.max(0.1, Math.round(this.loopElapsed * 10) / 10),
      isNewBest: false,
    };
    this.ui.showVictory(
      this.currentLevel,
      stats.loopsUsed,
      stats.clearTimeSec,
      stats.isNewBest,
      this.save,
      stats.endlessInfo,
      stats.unlockedNames,
      this.isCustomLevelMode,
      stats.masterInfo,
      this.laserVaultDifficulty,
      stats.vaultInfo
    );
  }

  private pointToSegmentDist(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
    return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
  }

  private update(dt: number): void {
    const isSlowMo = this.victoryCinematicActive || this.screen === 'victory';
    const simDt = isSlowMo ? dt * VICTORY_SLOWMO_SCALE : dt;

    // Advance real-time victory cinematic timer when active
    if (this.victoryCinematicActive) {
      this.advanceVictoryCinematic(dt);
    }

    // Fixed 60Hz deterministic simulation step (scaled to 0.35x during slow-motion victory replay)
    this.accumulator += simDt;
    while (this.accumulator >= FIXED_DT) {
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const activeLoopDuration = this.getLoopDuration();

    // Update Ghost Playback Editor preview scrubber when active
    if (this.ghostEditorOpen) {
      if (this.editorPlaying) {
        this.editorTime += dt;
        if (this.editorTime > activeLoopDuration) {
          this.editorTime = 0;
        }
        this.applyEditorPreviewAtTime();
      }
    }

    // Update dynamic 3D rewind shockwaves & guard pushback
    this.updateRewindShockwaves(simDt);

    const activeStealthPlaying =
      this.screen === 'playing' && !this.paused && !this.ghostEditorOpen && !this.victoryCinematicActive;
    const loopRemaining = Math.max(0, activeLoopDuration - this.loopElapsed);

    // Adaptive stealth synth pulse/bassline (responds to guard proximity, active lasers, and final 5s)
    this.audio.updateStealthPulse(
      dt,
      activeStealthPlaying,
      loopRemaining,
      this.currentDangerLevel
    );

    // Dynamic stealth heartbeat cue (accelerates & rises in pitch/volume as guards approach or detection rises)
    this.audio.updateStealthHeartbeat(
      dt,
      activeStealthPlaying,
      this.currentGuardThreat,
      this.securityDetection
    );

    // Dynamic alarm & police siren audio layer (escalates in frequency, pulse rate & reverb as alert peaks / final seconds)
    this.audio.updateDynamicSiren(
      dt,
      activeStealthPlaying,
      this.securityDetection,
      loopRemaining,
      activeLoopDuration
    );
    const heartbeatDrive = Math.max(this.currentGuardThreat, this.securityDetection);
    this.ui.setHeartbeatVignette(
      activeStealthPlaying && heartbeatDrive >= 0.06
        ? this.audio.getHeartbeatPulse() * (0.28 + heartbeatDrive * 0.52)
        : 0
    );

    // Gentle holographic bobbing on Security Terminals
    for (let i = 0; i < this.terminals.length; i++) {
      const term = this.terminals[i];
      term.holoGroup.position.y = 1.54 + Math.sin(this.simTime * 2.8 + i * 1.4) * 0.055;
      term.holoGroup.rotation.y = Math.sin(this.simTime * 0.9 + i) * 0.16;
    }

    // Update chromatic aberration rewind shader pass & synced shockwave bloom pulse
    if (this.rewindFxTimer > 0) {
      this.rewindFxTimer = Math.max(0, this.rewindFxTimer - dt);
      const frac = this.rewindFxTimer / Math.max(0.01, this.rewindFxDuration);
      this.rewindPass.uniforms.uIntensity.value = Math.pow(frac, 0.72);
      this.rewindPass.uniforms.uTime.value = this.simTime;
      this.rewindPass.uniforms.uMode.value = this.rewindFxMode;
    } else {
      this.rewindPass.uniforms.uIntensity.value = 0.0;
    }
    const baseBloom = this.graphicsQuality === 'ultra' ? 0.24 : 0.16;
    this.bloomPass.strength = baseBloom + this.shockwaveBloomBoost;

    // Visual-only animations (diamond levitation, containment rings, volumetric beams, exit aura)
    if (this.diamondNode && this.diamondNode.visible) {
      this.diamondNode.rotation.y = this.simTime * 2.1;
      this.diamondNode.position.y = 1.68 + Math.sin(this.simTime * 3.4) * 0.13;
    }
    if (this.diamondSpotMat) {
      this.diamondSpotMat.uniforms.uTime.value = this.simTime;
      this.diamondSpotMat.uniforms.uOpacity.value = this.diamondGrabbed ? 0.05 : 0.16;
    }
    if (this.diamondInnerSpotMat) {
      this.diamondInnerSpotMat.uniforms.uTime.value = this.simTime * 1.15;
      this.diamondInnerSpotMat.uniforms.uOpacity.value = this.diamondGrabbed ? 0.04 : 0.18;
    }
    if (this.diamondPrismRing) {
      this.diamondPrismRing.visible = !this.diamondGrabbed;
      this.diamondPrismRing.rotation.z = this.simTime * 0.85;
      const ps = 1 + Math.sin(this.simTime * 3.0) * 0.07;
      this.diamondPrismRing.scale.set(ps, ps, 1);
    }
    if (this.diamondRings.length >= 2) {
      for (const r of this.diamondRings) {
        r.visible = !this.diamondGrabbed;
      }
      if (!this.diamondGrabbed) {
        this.diamondRings[0].rotation.x = Math.PI / 2 + Math.sin(this.simTime * 1.4) * 0.35;
        this.diamondRings[0].rotation.y = this.simTime * 1.6;
        this.diamondRings[1].rotation.x = Math.PI / 3 + Math.cos(this.simTime * 1.1) * 0.35;
        this.diamondRings[1].rotation.z = -this.simTime * 1.3;
        if (this.diamondRings[2]) {
          this.diamondRings[2].rotation.y = -this.simTime * 2.1;
          this.diamondRings[2].rotation.x = Math.PI / 4 + Math.sin(this.simTime * 1.9) * 0.4;
        }
      }
    }
    if (this.diamondLight) {
      this.diamondLight.intensity = this.diamondGrabbed ? 2.5 : 9.8 + Math.sin(this.simTime * 4.5) * 1.9;
    }
    if (this.exitRingMesh) {
      const s = 1 + Math.sin(this.simTime * 3.5) * 0.048;
      this.exitRingMesh.scale.set(s, s, 1);
    }
    if (this.exitInnerRingMesh) {
      this.exitInnerRingMesh.rotation.z = -this.simTime * (this.diamondGrabbed ? 1.8 : 0.75);
    }
    if (this.exitCurtainMat) {
      const baseOp = this.diamondGrabbed ? 0.24 : 0.13;
      this.exitCurtainMat.opacity = baseOp + Math.sin(this.simTime * 4.2) * 0.04;
    }

    // Rising emerald extraction zone aura particles
    this.exitAuraTimer -= simDt;
    if (this.exitAuraTimer <= 0) {
      this.exitAuraTimer = this.diamondGrabbed ? 0.11 : 0.24;
      const ang = Math.random() * Math.PI * 2;
      const r = this.currentLevel.exitRadius * (0.45 + Math.random() * 0.52);
      this.spawnGlowMote(
        this.currentLevel.exit.x + Math.cos(ang) * r,
        0.15 + Math.random() * 0.3,
        this.currentLevel.exit.z + Math.sin(ang) * r,
        0x34d399,
        this.diamondGrabbed ? 0.32 : 0.22,
        0.9
      );
    }

    // Continuous diamond shimmer particles around pedestal or carrier
    this.diamondShimmerTimer -= simDt;
    if (this.diamondShimmerTimer <= 0) {
      this.diamondShimmerTimer = 0.11;
      let sx = this.currentLevel.diamond.x;
      let sy = 1.55;
      let sz = this.currentLevel.diamond.z;
      if (this.diamondGrabbed) {
        if (this.diamondCarrier === 'player') {
          sx = this.playerX;
          sy = 2.15;
          sz = this.playerZ;
        } else if (typeof this.diamondCarrier === 'number' && this.ghosts[this.diamondCarrier]) {
          sx = this.ghosts[this.diamondCarrier].x;
          sy = 2.15;
          sz = this.ghosts[this.diamondCarrier].z;
        }
      }
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.22 + Math.random() * 0.45;
      this.spawnGlowMote(
        sx + Math.cos(ang) * rad,
        sy + (Math.random() - 0.5) * 0.4,
        sz + Math.sin(ang) * rad,
        0x99f6ff,
        0.22 + Math.random() * 0.14,
        0.72
      );
    }

    // Floating dust drift
    if (this.dustPoints) {
      this.dustPoints.rotation.y = this.simTime * 0.018;
      this.dustPoints.position.y = Math.sin(this.simTime * 0.45) * 0.14;
    }

    // Update laser sparks with bounce (in slow-mo during victory cinematic)
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += simDt;
      if (s.life >= s.maxLife) {
        this.levelGroup.remove(s.mesh);
        this.sparks.splice(i, 1);
      } else {
        s.vy -= s.gravity * simDt;
        s.mesh.position.x += s.vx * simDt;
        s.mesh.position.y += s.vy * simDt;
        if (s.mesh.position.y < 0.05) {
          s.mesh.position.y = 0.05;
          s.vy = Math.abs(s.vy) * 0.42;
        }
        s.mesh.position.z += s.vz * simDt;
        s.mesh.scale.setScalar(1 - s.life / s.maxLife);
      }
    }

    // Update custom 3D electric spark bursts (cyan/magenta/amber elongated streaks with velocity, gravity & floor bounce)
    for (let i = this.electricSparks.length - 1; i >= 0; i--) {
      const es = this.electricSparks[i];
      es.life += simDt;
      if (es.life >= es.maxLife) {
        this.levelGroup.remove(es.mesh);
        this.electricSparks.splice(i, 1);
      } else {
        es.vy -= es.gravity * simDt;
        es.mesh.position.x += es.vx * simDt;
        es.mesh.position.y += es.vy * simDt;
        es.mesh.position.z += es.vz * simDt;
        if (es.mesh.position.y < 0.04) {
          es.mesh.position.y = 0.04;
          es.vy = Math.abs(es.vy) * 0.45;
          es.vx *= 0.82;
          es.vz *= 0.82;
        }
        // Align elongated spark streak along its velocity vector
        es.mesh.lookAt(
          es.mesh.position.x + es.vx,
          es.mesh.position.y + es.vy,
          es.mesh.position.z + es.vz
        );
        const fade = Math.max(0.01, 1 - es.life / es.maxLife);
        es.mesh.scale.set(
          es.baseScale * fade,
          es.baseScale * fade,
          es.baseScale * (0.55 + fade * 0.9)
        );
      }
    }

    // Update crisp laser-grid optical refraction & prism distortion rings
    for (let i = this.laserRefractions.length - 1; i >= 0; i--) {
      const lr = this.laserRefractions[i];
      lr.age += simDt;
      if (lr.age >= lr.maxAge) {
        this.levelGroup.remove(lr.mesh);
        lr.mat.dispose();
        this.laserRefractions.splice(i, 1);
      } else {
        const p = lr.age / lr.maxAge;
        lr.mat.uniforms.uProgress.value = p;
        lr.mat.uniforms.uTime.value = this.simTime;
        const sc = lr.startScale + (lr.endScale - lr.startScale) * (1 - Math.pow(1 - p, 2));
        lr.mesh.scale.setScalar(sc);
        lr.mesh.quaternion.copy(this.camera.quaternion);
        lr.mesh.rotateZ(lr.age * lr.spinSpeed);
      }
    }

    // Update soft glow motes (diamond shimmer + ghost trails + exit aura + plate & victory bursts)
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life += simDt;
      if (m.life >= m.maxLife) {
        this.levelGroup.remove(m.sprite);
        m.sprite.material.dispose();
        this.motes.splice(i, 1);
      } else {
        const p = m.life / m.maxLife;
        m.sprite.position.x += m.vx * simDt;
        m.sprite.position.y += m.vy * simDt;
        m.sprite.position.z += m.vz * simDt;
        m.sprite.material.opacity = (1 - p) * 0.84;
        m.sprite.scale.setScalar(m.baseScale * (1 - p * 0.55));
      }
    }

    // Update decoy sonar & pulse rings
    for (let i = this.pingRings.length - 1; i >= 0; i--) {
      const r = this.pingRings[i];
      r.age += simDt;
      if (r.age >= r.maxAge) {
        this.levelGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.pingRings.splice(i, 1);
      } else {
        const p = r.age / r.maxAge;
        r.mesh.scale.setScalar(1 + p * 14);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      }
    }

    // Update digital scanline particles (hologram deploys & custom neon trails)
    for (let i = this.scanlines.length - 1; i >= 0; i--) {
      const s = this.scanlines[i];
      s.life += simDt;
      if (s.life >= s.maxLife) {
        this.levelGroup.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.scanlines.splice(i, 1);
      } else {
        const p = s.life / s.maxLife;
        s.mesh.position.y += s.vy * simDt;
        const j = Math.sin(this.simTime * s.jitterFreq + s.phase) * s.jitterAmp * (1 - p);
        s.mesh.position.x = s.baseX + j;
        s.mesh.position.z = s.baseZ - j * 0.6;
        s.mesh.rotation.y += s.spinSpeed * simDt;
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.92;
      }
    }

    // Update rising holographic grid / ring bursts
    for (let i = this.holoRingBursts.length - 1; i >= 0; i--) {
      const rb = this.holoRingBursts[i];
      if (rb.delay > 0) {
        rb.delay -= simDt;
        if (rb.delay <= 0) rb.mesh.visible = true;
        continue;
      }
      rb.age += simDt;
      if (rb.age >= rb.maxAge) {
        this.levelGroup.remove(rb.mesh);
        rb.mesh.geometry.dispose();
        (rb.mesh.material as THREE.Material).dispose();
        this.holoRingBursts.splice(i, 1);
      } else {
        const p = rb.age / rb.maxAge;
        const ease = 1 - Math.pow(1 - p, 2);
        rb.mesh.position.y = rb.startY + (rb.endY - rb.startY) * ease;
        const sc = rb.startScale + (rb.endScale - rb.startScale) * ease;
        rb.mesh.scale.set(sc, sc, 1);
        rb.mesh.rotation.z = p * Math.PI * 0.85;
        const fade = Math.sin(p * Math.PI);
        (rb.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.88;
      }
    }

    // Update brief holographic distortion flares around decoy spawn points
    for (let i = this.holoDistortionFlares.length - 1; i >= 0; i--) {
      const df = this.holoDistortionFlares[i];
      df.age += simDt;
      if (df.age >= df.maxAge) {
        this.levelGroup.remove(df.shell);
        this.levelGroup.remove(df.glint);
        df.shell.geometry.dispose();
        df.shellMat.dispose();
        df.glint.material.dispose();
        this.holoDistortionFlares.splice(i, 1);
      } else {
        const p = df.age / df.maxAge;
        df.shellMat.uniforms.uProgress.value = p;
        df.shellMat.uniforms.uTime.value = this.simTime;
        const radialScale = 0.72 + p * 1.15;
        df.shell.scale.set(radialScale, 0.88 + p * 0.25, radialScale);
        df.shell.rotation.y += simDt * 3.2;

        // Sharp optical cross-flare flash peaking early then fading cleanly
        const glintFade = Math.pow(1 - p, 1.8);
        df.glint.material.opacity = glintFade * 0.96;
        df.glint.scale.set(2.2 + p * 1.9, 1.35 * (1 - p * 0.45), 1);
      }
    }

    // Smooth cinematic camera framing (title orbit, victory slow-mo pan/orbit/zoom, ghost editor overview, or active heist tracking)
    if (this.screen === 'title') {
      const angle = this.simTime * 0.16;
      this.camera.position.set(Math.sin(angle) * 18, 16.0, Math.cos(angle) * 18 + 2);
      this.lastCamLook.set(0, 0.5, -1.2);
      this.camera.lookAt(this.lastCamLook);
    } else if (this.victoryCinematicActive || this.screen === 'victory') {
      const u = Math.min(1, this.victoryCinematicTimer / VICTORY_CINEMATIC_DURATION);
      const ease = u * u * (3 - 2 * u); // Smooth cubic ease-in-out
      const orbitDir = this.victoryCamFocus.x >= 0 ? -1 : 1; // Sweep toward room interior so walls never occlude
      const extraOrbit = this.screen === 'victory' ? this.simTime * 0.28 * orbitDir : 0;
      const orbitAngle = this.victoryOrbitStartAngle + ease * 0.72 * orbitDir + extraOrbit;
      const orbitRadius = 7.4;
      const orbitHeight = 6.0;

      const heroPos = new THREE.Vector3(
        this.victoryCamFocus.x + Math.sin(orbitAngle) * orbitRadius,
        orbitHeight,
        this.victoryCamFocus.z + Math.cos(orbitAngle) * orbitRadius
      );

      this.camera.position.lerpVectors(this.victoryCamStartPos, heroPos, ease);
      this.lastCamLook.lerpVectors(this.victoryCamStartLook, this.victoryCamFocus, ease);
      this.camera.lookAt(this.lastCamLook);
    } else if (this.screen === 'level_editor') {
      // Crisp elevated angled blueprint overview framed cleanly to the custom floor dimensions
      const roomSpan = Math.max(this.currentLevel.width, this.currentLevel.depth * 1.32);
      const desiredY = 21.5 + Math.max(0, (roomSpan - 24) * 0.56);
      const desiredZ = 9.5 + Math.max(0, (roomSpan - 24) * 0.25);
      this.camera.position.x += (0 - this.camera.position.x) * Math.min(1, dt * 8);
      this.camera.position.y += (desiredY - this.camera.position.y) * Math.min(1, dt * 8);
      this.camera.position.z += (desiredZ - this.camera.position.z) * Math.min(1, dt * 8);
      this.lastCamLook.set(0, 0.2, 0.5);
      this.camera.lookAt(this.lastCamLook);
    } else if (this.ghostEditorOpen) {
      // Clear elevated tactical blueprint overview for Ghost Playback Editor
      const roomSpan = Math.max(this.currentLevel.width, this.currentLevel.depth * 1.25);
      const desiredY = 20.5 + Math.max(0, (roomSpan - 24) * 0.42);
      const desiredZ = 10.5 + Math.max(0, (roomSpan - 24) * 0.22);
      this.camera.position.x += (0 - this.camera.position.x) * Math.min(1, dt * 6);
      this.camera.position.y += (desiredY - this.camera.position.y) * Math.min(1, dt * 6);
      this.camera.position.z += (desiredZ - this.camera.position.z) * Math.min(1, dt * 6);
      this.lastCamLook.set(0, 0.2, 0.8);
      this.camera.lookAt(this.lastCamLook);
    } else {
      const roomScale = Math.max(0, (this.currentLevel.width - 26) * 0.24);
      const camTargetX = this.playerX * 0.56;
      const camTargetZ = this.playerZ * 0.54;
      const shakeX = this.shockwaveCamShake > 0 ? Math.sin(this.simTime * 54) * this.shockwaveCamShake : 0;
      const shakeZ = this.shockwaveCamShake > 0 ? Math.cos(this.simTime * 48) * this.shockwaveCamShake : 0;
      const desiredX = camTargetX + shakeX;
      const desiredY = 15.6 + roomScale;
      const desiredZ = camTargetZ + 13.0 + roomScale * 0.85 + shakeZ;
      this.camera.position.x += (desiredX - this.camera.position.x) * Math.min(1, dt * 6);
      this.camera.position.y += (desiredY - this.camera.position.y) * Math.min(1, dt * 6);
      this.camera.position.z += (desiredZ - this.camera.position.z) * Math.min(1, dt * 6);
      this.lastCamLook.set(camTargetX * 0.85, 0.3, camTargetZ * 0.85 - 0.5);
      this.camera.lookAt(this.lastCamLook);
    }

    // Update HUD & window.game snapshot
    const snapshot = this.getStateSnapshot();
    if (window.game) {
      window.game.state = snapshot;
    }
    if (this.screen === 'playing' && !this.ghostEditorOpen) {
      this.ui.updateHud(snapshot, this.currentLevel.parLoops, this.ghostRecordings);
    }
  }

  private render(): void {
    this.composer.render();
  }

  public getStateSnapshot(): GameStateSnapshot {
    const ghostsInExit = this.ghosts.filter((g) => g.inExit).length;
    const totalAgents = this.ghosts.length + 1;
    const agentsInExit = ghostsInExit + (this.playerInExit ? 1 : 0);
    const hackedTerminalCount = this.terminals.filter((t) => t.hacked).length;
    const staggeredGuardCount = this.guards.filter((g) => g.staggerTimer > 0).length;
    const coopGhostCount = this.ghostRecordings.filter((r) => r.isCoop).length;

    return {
      screen: this.screen,
      levelIndex: this.levelIndex,
      totalLevels: LEVELS.length,
      levelName: this.currentLevel.name,
      levelCode: this.currentLevel.code,
      isEndless: this.isEndlessMode,
      isVaultHeist: this.isVaultHeistMode,
      isCustomLevel: this.isCustomLevelMode,
      levelEditorOpen: this.screen === 'level_editor',
      endlessFloor: this.endlessFloor,
      endlessStreak: this.endlessStreak,
      bestEndlessStreak: this.save.bestEndlessStreak,
      vaultDepth: this.vaultDepth,
      vaultStreak: this.vaultStreak,
      bestVaultDepth: this.save.bestVaultDepth,
      equippedOutfit: this.save.equippedOutfit,
      equippedTrail: this.save.equippedTrail,
      equippedGadgets: [...this.save.equippedGadgets],
      equippedCloneGadgets: [...this.save.equippedCloneGadgets],
      equippedHackerUpgrades: [...this.save.equippedHackerUpgrades],
      laserVaultDifficulty: this.laserVaultDifficulty,
      sRankCount: countTotalSRanks(this.save, LEVELS),
      loopNumber: this.ghostRecordings.filter((r) => !r.isCoop).length + 1,
      loopDuration: this.getLoopDuration(),
      masterModeActive: this.masterModeActive,
      masterModifiers: { ...this.masterModifiers },
      masterMultiplier: this.masterModeActive ? computeMasterMultiplierFromMods(this.masterModifiers) : 1.0,
      masterModalOpen: this.ui.isMasterModalOpen(),
      ghostCount: this.ghosts.length,
      coopGhostCount,
      recordingCoopGhost: this.recordingCoopGhost,
      recordingCoopName: this.recordingCoopName,
      cameraCount: this.securityCameras.length,
      terminalCount: this.terminals.length,
      hackedTerminalCount,
      timeRemaining: Math.max(0, this.getLoopDuration() - this.loopElapsed),
      diamondGrabbed: this.diamondGrabbed,
      agentsInExit,
      totalAgents,
      score: Object.values(this.save.bestLoops).reduce((a, b) => a + b, 0),
      lives: Math.max(1, this.currentLevel.maxGhosts - this.ghostRecordings.filter((r) => !r.isCoop).length),
      rewindIntensity: Math.round((this.rewindPass.uniforms.uIntensity.value as number) * 100) / 100,
      dangerLevel: Math.round(this.currentDangerLevel * 100) / 100,
      hologramCharges: this.hologramCharges,
      hologramMaxCharges: HOLO_MAX_CHARGES,
      hologramCooldown: Math.round(this.hologramCooldown * 10) / 10,
      activeHolograms: this.holograms.length,
      empCharges: this.empCharges,
      empMaxCharges: EMP_MAX_CHARGES,
      empCooldown: Math.round(this.empCooldown * 10) / 10,
      activeEmpMines: this.empMines.length,
      smokeCharges: this.smokeCharges,
      smokeMaxCharges: SMOKE_MAX_CHARGES,
      smokeCooldown: Math.round(this.smokeCooldown * 10) / 10,
      activeSmokeClouds: this.smokeClouds.length,
      cutterCharges: this.cutterCharges,
      cutterMaxCharges: CUTTER_MAX_CHARGES,
      cutterCooldown: Math.round(this.cutterCooldown * 10) / 10,
      activeCutterBeams: this.cutterBeams.length,
      hackerCharges: this.hackerCharges,
      hackerMaxCharges: HACKER_MAX_CHARGES,
      hackerCooldown: Math.round(this.hackerCooldown * 10) / 10,
      hackedCameraCount: this.securityCameras.filter((c) => c.hackedTimer > 0).length,
      corruptedGuardCount: this.guards.filter((g) => g.radioCorruptTimer > 0).length,
      reversedGuardCount: this.guards.filter((g) => g.patrolReverseTimer > 0).length,
      tripwireCharges: this.tripwireCharges,
      tripwireMaxCharges: 2,
      tripwireCooldown: Math.round(this.tripwireCooldown * 10) / 10,
      activeTripwires: this.cloneTripwires.filter((tw) => !tw.triggered).length,
      activeCloneDecoys: this.cloneDecoyPulses.length,
      slowedGuardCount: this.guards.filter((g) => g.tripwireSlowTimer > 0).length,
      victoryCinematic: this.victoryCinematicActive,
      graphicsQuality: this.graphicsQuality,
      ghostEditorOpen: this.ghostEditorOpen,
      activeShockwaves: this.shockwaves.length,
      activeLaserRefractions: this.laserRefractions.length,
      activeElectricSparks: this.electricSparks.length,
      activeSynergies: this.getActiveSynergyIds(),
      coopLobbyOpen: this.ui.isCoopModalOpen(),
      communityHubOpen: this.ui.isCommunityModalOpen(),
      staggeredGuardCount,
      guardThreat: Math.round(this.currentGuardThreat * 100) / 100,
      securityDetection: Math.round(this.securityDetection * 100) / 100,
      heartbeatBpm: this.audio.getHeartbeatBpm(),
      musicUrgency: this.audio.getMusicUrgency(),
      musicBpm: this.audio.getMusicBpm(),
      sirenIntensity: this.audio.getSirenIntensity(),
      sirenFreqHz: this.audio.getSirenFreqHz(),
      player: {
        x: Math.round(this.playerX * 100) / 100,
        y: 0,
        z: Math.round(this.playerZ * 100) / 100,
        crouching: this.playerCrouching,
      },
    };
  }

  private registerWindowHandle(): void {
    window.game = {
      state: this.getStateSnapshot(),
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds / FIXED_DT));
        for (let i = 0; i < steps; i++) {
          if (this.victoryCinematicActive) {
            this.advanceVictoryCinematic(FIXED_DT);
            this.stepSimulation(FIXED_DT * VICTORY_SLOWMO_SCALE);
          } else {
            this.stepSimulation(FIXED_DT);
          }
          this.updateRewindShockwaves(FIXED_DT);
          const isStealthActive =
            this.screen === 'playing' && !this.paused && !this.ghostEditorOpen && !this.victoryCinematicActive;
          const loopDur = this.getLoopDuration();
          const loopRem = Math.max(0, loopDur - this.loopElapsed);
          this.audio.updateStealthPulse(
            FIXED_DT,
            isStealthActive,
            loopRem,
            this.currentDangerLevel
          );
          this.audio.updateStealthHeartbeat(
            FIXED_DT,
            isStealthActive,
            this.currentGuardThreat,
            this.securityDetection
          );
          this.audio.updateDynamicSiren(
            FIXED_DT,
            isStealthActive,
            this.securityDetection,
            loopRem,
            loopDur
          );
        }
        if (window.game) {
          window.game.state = this.getStateSnapshot();
        }
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      startLevel: (idx?: number) => {
        this.masterModeActive = false;
        this.startLevel(idx);
      },
      setLaserVaultDifficulty: (difficulty: LaserVaultDifficulty) => {
        this.setLaserVaultDifficulty(difficulty);
      },
      startEndless: (seed?: number) => {
        this.masterModeActive = false;
        this.startEndless(seed);
      },
      startVaultHeist: (seed?: number) => {
        this.masterModeActive = false;
        this.startVaultHeist(seed);
      },
      openMasterModal: () => {
        this.openMasterModal('setup');
      },
      openMasterLeaderboard: () => {
        this.openMasterLeaderboard();
      },
      startMasterHeist: (modifiers?: Partial<MasterModifiers>, levelIndex?: number) => {
        this.startMasterHeist(modifiers, levelIndex);
      },
      setMasterModifiers: (modifiers: Partial<MasterModifiers>) => {
        this.setMasterModifiers(modifiers);
      },
      openLevelEditor: () => {
        this.openLevelEditor();
      },
      closeLevelEditor: () => {
        this.closeLevelEditor();
      },
      testCustomLevel: () => {
        this.testCustomLevel();
      },
      openCoopLobby: () => {
        this.openCoopModal();
      },
      openCommunityHub: () => {
        this.openCommunityHub(false);
      },
      playCommunityFloor: (floorId: string) => {
        return this.playCommunityFloor(floorId);
      },
      triggerLaserVfxAt: (x: number, z: number, colorHex?: number) => {
        this.spawnLaserGridVfx(x, 0.95, z, 'active_clip', colorHex);
        if (window.game) {
          window.game.state = this.getStateSnapshot();
        }
      },
      nextLoop: () => {
        this.commitAndNextLoop(false);
      },
      undoGhost: () => {
        this.undoLastGhost();
      },
      deployHologram: () => {
        return this.deployHologram();
      },
      deployEmpMine: () => {
        return this.deployEmpMine();
      },
      deploySmokeBomb: () => {
        return this.deploySmokeBomb();
      },
      useGlassCutter: () => {
        return this.useGlassCutter();
      },
      useHackerTool: () => {
        return this.useHackerTool();
      },
      deployCloneDecoy: () => {
        return this.deployCloneDecoy();
      },
      deployCloneTripwire: () => {
        return this.deployCloneTripwire();
      },
      toggleGadgetEquip: (gadgetId: GadgetId) => {
        return this.toggleGadgetEquip(gadgetId);
      },
      toggleCloneGadget: (gadgetId: CloneGadgetId) => {
        return this.toggleCloneGadget(gadgetId);
      },
      toggleHackerUpgrade: (upgradeId: HackerUpgradeId) => {
        return this.toggleHackerUpgrade(upgradeId);
      },
      exportGhostCode: (ghostIndex?: number) => {
        return this.exportGhostCode(ghostIndex);
      },
      importCoopGhostCode: (code: string) => {
        return this.importCoopGhostCode(code);
      },
      startCoopRecording: (callsign?: string) => {
        return this.startCoopRecording(callsign);
      },
      removeCoopGhost: (ghostId: number) => {
        return this.removeCoopGhost(ghostId);
      },
      openGhostEditor: (ghostIndex?: number) => {
        return this.openGhostEditor(ghostIndex);
      },
      closeGhostEditor: (apply = false) => {
        this.closeGhostEditor(apply);
      },
      equipOutfit: (outfitId: string) => {
        return this.equipOutfit(outfitId);
      },
      equipTrail: (trailId: string) => {
        return this.equipTrail(trailId);
      },
      setGraphicsQuality: (quality: GraphicsQuality) => {
        this.applyGraphicsQuality(quality, false);
        this.save.graphicsQuality = quality;
        void persistSaveData(this.save);
        if (window.game) {
          window.game.state = this.getStateSnapshot();
        }
      },
      movePlayerTo: (x: number, z: number) => {
        this.playerX = x;
        this.playerZ = z;
        this.playerRig.root.position.set(x, 0, z);
      },
    };
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
    this.unsubPlayables.forEach((unsub) => unsub());
    this.unsubPlayables = [];
    this.envRT.dispose();
    this.brushedMetalMaps.normalMap.dispose();
    this.brushedMetalMaps.roughnessMap.dispose();
  }
}
