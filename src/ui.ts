import {
  LEVELS,
  GHOST_PALETTE,
  SECTORS,
  getSectorForLevel,
  LASER_VAULT_INDEX,
  LASER_VAULT_DIFFICULTIES,
  getLaserVaultLevel,
} from './levels';
import {
  OUTFITS,
  TRAILS,
  countTotalSRanks,
  isOutfitUnlocked,
  isTrailUnlocked,
} from './cosmetics';
import {
  CLONE_GADGETS,
  GADGETS,
  HACKER_UPGRADES,
  isCloneGadgetUnlocked,
  isGadgetUnlocked,
  isHackerUpgradeUnlocked,
} from './gadgets';
import {
  MAX_COOP_GHOSTS,
  analyzeGhostRun,
  computeProjectedSuccessRate,
  countRecordingActions,
  evaluateLoadoutSynergies,
} from './coopGhosts';
import {
  COMMUNITY_TAGS,
  CommunityFloorEntry,
  CommunityTag,
  CommunityUserState,
  buildFloorBlueprintSvg,
  computeFloorAvgRating,
  encodeCommunityFloorCode,
  getAllCommunityFloors,
} from './communityHub';
import {
  CloneGadgetId,
  CustomLevelEntry,
  EditorTool,
  GadgetId,
  GameStateSnapshot,
  GhostRecording,
  GraphicsQuality,
  HackerUpgradeId,
  HeistRank,
  LaserVaultDifficulty,
  LevelDef,
  MasterModifiers,
  MasterPresetId,
  MasterVictoryInfo,
  SaveData,
} from './types';
import type { LevelEditorStatus } from './levelEditor';
import {
  MasterLeaderboardSort,
  MasterLeaderboardState,
  formatModifierTags,
  getMergedMasterLeaderboard,
} from './masterLeaderboard';
import { computeHeistScore } from './ytPlayables';

export function computeHeistRank(loopsUsed: number, parLoops: number): HeistRank {
  if (loopsUsed <= parLoops) return 'S';
  if (loopsUsed === parLoops + 1) return 'A';
  return 'B';
}

export function computeMasterMultiplierFromMods(mods: MasterModifiers): number {
  const count =
    (mods.zeroGadgets ? 1 : 0) +
    (mods.tightLoop ? 1 : 0) +
    (mods.doubleGuardSpeed ? 1 : 0);
  if (count === 0) return 1.0;
  if (count === 3) return 3.0;
  let m = 1.0;
  if (mods.zeroGadgets) m += 0.35;
  if (mods.tightLoop) m += 0.5;
  if (mods.doubleGuardSpeed) m += 0.5;
  return Math.round(m * 100) / 100;
}

export function getMasterTierLabelFromMods(mods: MasterModifiers): string {
  const count =
    (mods.zeroGadgets ? 1 : 0) +
    (mods.tightLoop ? 1 : 0) +
    (mods.doubleGuardSpeed ? 1 : 0);
  if (count === 0) return 'STANDARD';
  if (count === 3) return 'IRON MASTER';
  if (count === 2) return 'GRANDMASTER';
  return 'EXPERT';
}

export interface UIHandlers {
  onStartLevel: (levelIdx: number) => void;
  onSelectLaserVaultDifficulty: (difficulty: LaserVaultDifficulty) => void;
  onStartEndless: () => void;
  onStartVaultHeist: () => void;
  onOpenMasterModal: () => void;
  onOpenMasterLeaderboard: () => void;
  onUpdateMasterCallsign: (callsign: string) => void;
  onToggleMasterModifier: (key: keyof MasterModifiers) => void;
  onApplyMasterPreset: (preset: MasterPresetId) => void;
  onLaunchMasterHeist: (levelIdx: number) => void;
  onDisableMasterHeist: () => void;
  onOpenLevelEditor: () => void;
  onReturnToLevelEditor: () => void;
  onLevelEditorTool: (tool: EditorTool) => void;
  onLevelEditorRotate: () => void;
  onLevelEditorToggleLaserMode: () => void;
  onLevelEditorCycleLinkGroup: () => void;
  onLevelEditorCycleGuardPreset: () => void;
  onLevelEditorCycleGuard: () => void;
  onLevelEditorToggleDrawPatrol: () => void;
  onLevelEditorMoveWaypoint: (index: number, delta: -1 | 1) => void;
  onLevelEditorRemoveWaypoint: (index: number) => void;
  onLevelEditorReversePatrol: () => void;
  onLevelEditorClearPatrol: () => void;
  onLevelEditorNameChange: (name: string) => void;
  onLevelEditorSizeChange: (width: number, depth: number) => void;
  onLevelEditorClear: () => void;
  onLevelEditorSave: () => void;
  onLevelEditorTest: () => void;
  onLevelEditorExit: () => void;
  onLevelEditorLoadSaved: (entryId: string) => void;
  onLevelEditorPlaySaved: (entryId: string) => void;
  onLevelEditorDeleteSaved: (entryId: string) => void;
  onEquipOutfit: (outfitId: string) => void;
  onEquipTrail: (trailId: string) => void;
  onToggleGadget: (gadgetId: GadgetId) => void;
  onToggleCloneGadget: (gadgetId: CloneGadgetId) => void;
  onToggleHackerUpgrade: (upgradeId: HackerUpgradeId) => void;
  onDeployEmp: () => void;
  onDeploySmoke: () => void;
  onUseCutter: () => void;
  onUseHacker: () => void;
  onDeployCloneDecoy: () => void;
  onDeployCloneTripwire: () => void;
  onOpenCoopModal: () => void;
  onLaunchFromCoopLobby: () => void;
  onLoadTacticalCoopPreset: () => void;
  onStartCoopRecording: (callsign: string) => void;
  onImportCoopCode: (code: string) => void;
  onRemoveCoopGhost: (ghostId: number) => void;
  onExportGhostCode: (ghostIndex: number) => string | null;
  onOpenCommunityHub: (openUploadDrawer?: boolean) => void;
  onPlayCommunityFloor: (floorId: string) => void;
  onRemixCommunityFloor: (floorId: string) => void;
  onRateCommunityFloor: (floorId: string, stars: number) => void;
  onToggleCommunityUpvote: (floorId: string) => void;
  onPublishEditorFloor: (author: string, description: string) => string | null;
  onImportCommunityCode: (code: string) => boolean;
  onNextLoop: () => void;
  onUndoGhost: () => void;
  onDecoyPing: () => void;
  onDeployHolo: () => void;
  onToggleSneak: () => void;
  onOpenGhostEditor: (ghostIndex?: number) => void;
  onEditorSelectGhost: (ghostIndex: number) => void;
  onEditorScrub: (timeSec: number) => void;
  onEditorTogglePlay: () => void;
  onEditorNudge: (dx: number, dz: number) => void;
  onEditorTimeShift: (deltaSec: number) => void;
  onEditorToggleAction: (action: 'sneak' | 'ping' | 'holo') => void;
  onEditorShareGhost: () => void;
  onEditorResetGhost: () => void;
  onEditorApply: () => void;
  onEditorCancel: () => void;
  onToggleMute: () => void;
  onTogglePulse: () => void;
  onToggleGraphics: () => void;
  onOpenMenu: () => void;
  onReplayLevel: () => void;
  onNextLevel: () => void;
  onRewardedRecharge: () => void;
}

export class GameUI {
  private hudLayer = document.getElementById('hud-layer')!;
  private ghostEditorOverlay = document.getElementById('ghost-editor-overlay')!;
  private levelEditorOverlay = document.getElementById('level-editor-overlay')!;
  private titleOverlay = document.getElementById('title-overlay')!;
  private recordsOverlay = document.getElementById('records-overlay')!;
  private customizeOverlay = document.getElementById('customize-overlay')!;
  private coopOverlay = document.getElementById('coop-overlay')!;
  private communityOverlay = document.getElementById('community-overlay')!;
  private masterOverlay = document.getElementById('master-overlay')!;
  private victoryOverlay = document.getElementById('victory-overlay')!;
  private vfxRewind = document.getElementById('vfx-rewind')!;
  private vfxAlarm = document.getElementById('vfx-alarm')!;
  private vfxHeartbeat = document.getElementById('vfx-heartbeat');

  private hudLevelTag = document.getElementById('hud-level-tag')!;
  private hudLevelName = document.getElementById('hud-level-name')!;
  private objDiamond = document.getElementById('obj-diamond')!;
  private objExit = document.getElementById('obj-exit')!;
  private objTerminals = document.getElementById('obj-terminals')!;
  private hudMasterStrip = document.getElementById('hud-master-strip')!;
  private hudLoopNum = document.getElementById('hud-loop-num')!;
  private hudTimer = document.getElementById('hud-timer')!;
  private hudTimerBar = document.getElementById('hud-timer-bar')!;
  private hudGhostRoster = document.getElementById('hud-ghost-roster')!;
  private coopRecordingBanner = document.getElementById('coop-recording-banner')!;
  private hudToast = document.getElementById('hud-toast')!;

  private btnStart = document.getElementById('btn-start')!;
  private btnVaultHeist = document.getElementById('btn-vault-heist')!;
  private btnMasterHeist = document.getElementById('btn-master-heist')!;
  private btnEndless = document.getElementById('btn-endless')!;
  private btnLevelEditor = document.getElementById('btn-level-editor')!;
  private btnBackEditor = document.getElementById('btn-back-editor')!;
  private btnCustomize = document.getElementById('btn-customize')!;
  private btnTitleCoop = document.getElementById('btn-title-coop')!;
  private btnCommunityHub = document.getElementById('btn-community-hub')!;
  private btnCustomizeClose = document.getElementById('btn-customize-close')!;
  private btnCoopClose = document.getElementById('btn-coop-close')!;
  private btnMasterClose = document.getElementById('btn-master-close')!;
  private btnMasterStandard = document.getElementById('btn-master-standard')!;
  private btnMasterLaunch = document.getElementById('btn-master-launch')!;
  private masterPresetPurist = document.getElementById('master-preset-purist')!;
  private masterPresetChrono = document.getElementById('master-preset-chrono')!;
  private masterPresetApex = document.getElementById('master-preset-apex')!;
  private masterPresetIron = document.getElementById('master-preset-iron')!;
  private masterModZeroGadgets = document.getElementById('master-mod-zero-gadgets')!;
  private masterModTightLoop = document.getElementById('master-mod-tight-loop')!;
  private masterModDoubleGuard = document.getElementById('master-mod-double-guard')!;
  private masterStateZeroGadgets = document.getElementById('master-state-zero-gadgets')!;
  private masterStateTightLoop = document.getElementById('master-state-tight-loop')!;
  private masterStateDoubleGuard = document.getElementById('master-state-double-guard')!;
  private masterMultVal = document.getElementById('master-mult-val')!;
  private masterTierVal = document.getElementById('master-tier-val')!;
  private masterFloorSelect = document.getElementById('master-floor-select') as HTMLSelectElement;
  private masterClearsVal = document.getElementById('master-clears-val')!;
  private masterTabBtnSetup = document.getElementById('master-tab-btn-setup')!;
  private masterTabBtnLb = document.getElementById('master-tab-btn-lb')!;
  private masterTabSetup = document.getElementById('master-tab-setup')!;
  private masterTabLeaderboard = document.getElementById('master-tab-leaderboard')!;
  private mlbFloorFilter = document.getElementById('mlb-floor-filter') as HTMLSelectElement;
  private mlbSortSelect = document.getElementById('mlb-sort-select') as HTMLSelectElement;
  private mlbCallsignInput = document.getElementById('mlb-callsign-input') as HTMLInputElement;
  private mlbPlayerBestPill = document.getElementById('mlb-player-best-pill')!;
  private mlbList = document.getElementById('mlb-list')!;
  private btnMlbBackSetup = document.getElementById('btn-mlb-back-setup')!;
  private btnMlbQuickLaunch = document.getElementById('btn-mlb-quick-launch')!;
  private btnRecords = document.getElementById('btn-records')!;
  private btnRecordsMasterLb = document.getElementById('btn-records-master-lb')!;
  private btnRecordsClose = document.getElementById('btn-records-close')!;
  private btnGfx = document.getElementById('btn-gfx')!;
  private btnPulse = document.getElementById('btn-pulse')!;
  private btnMute = document.getElementById('btn-mute')!;
  private btnMenu = document.getElementById('btn-menu')!;
  private btnEmp = document.getElementById('btn-emp')!;
  private btnSmoke = document.getElementById('btn-smoke')!;
  private btnCutter = document.getElementById('btn-cutter')!;
  private btnHacker = document.getElementById('btn-hacker')!;
  private btnCloneDecoy = document.getElementById('btn-clone-decoy')!;
  private btnTripwire = document.getElementById('btn-tripwire')!;
  private btnHolo = document.getElementById('btn-holo')!;
  private btnDecoy = document.getElementById('btn-decoy')!;
  private btnSneak = document.getElementById('btn-sneak')!;
  private btnCoop = document.getElementById('btn-coop')!;
  private btnGhostEditor = document.getElementById('btn-ghost-editor')!;
  private btnAdRecharge = document.getElementById('btn-ad-recharge')!;
  private btnUndo = document.getElementById('btn-undo')!;
  private btnNextLoop = document.getElementById('btn-next-loop')!;
  private btnVicReplay = document.getElementById('btn-vic-replay')!;
  private btnVicEditor = document.getElementById('btn-vic-editor')!;
  private btnVicHub = document.getElementById('btn-vic-hub')!;
  private btnVicCustomize = document.getElementById('btn-vic-customize')!;
  private btnVicNext = document.getElementById('btn-vic-next')!;

  // Custom Level Editor controls
  private leFloorName = document.getElementById('le-floor-name') as HTMLInputElement;
  private leFloorSize = document.getElementById('le-floor-size') as HTMLSelectElement;
  private leBtnPublish = document.getElementById('le-btn-publish')!;
  private leBtnHub = document.getElementById('le-btn-hub')!;
  private leBtnSaved = document.getElementById('le-btn-saved')!;
  private leSavedDrawer = document.getElementById('le-saved-drawer')!;
  private leBtnCloseSaved = document.getElementById('le-btn-close-saved')!;
  private leSavedList = document.getElementById('le-saved-list')!;
  private leBtnClear = document.getElementById('le-btn-clear')!;
  private leBtnSave = document.getElementById('le-btn-save')!;
  private leBtnTest = document.getElementById('le-btn-test')!;
  private leBtnExit = document.getElementById('le-btn-exit')!;
  private lePalette = document.getElementById('le-palette')!;
  private lePatrolBar = document.getElementById('le-patrol-bar')!;
  private lePatrolLabel = document.getElementById('le-patrol-label')!;
  private lePatrolNextGuard = document.getElementById('le-patrol-next-guard')!;
  private lePatrolDraw = document.getElementById('le-patrol-draw')!;
  private leWpList = document.getElementById('le-wp-list')!;
  private lePatrolReverse = document.getElementById('le-patrol-reverse')!;
  private lePatrolClear = document.getElementById('le-patrol-clear')!;
  private leOptRotate = document.getElementById('le-opt-rotate')!;
  private leOptLaserMode = document.getElementById('le-opt-laser-mode')!;
  private leOptLink = document.getElementById('le-opt-link')!;
  private leOptGuardPatrol = document.getElementById('le-opt-guard-patrol')!;
  private leHint = document.getElementById('le-hint')!;

  // Ghost Playback Editor controls
  private geGhostTabs = document.getElementById('ge-ghost-tabs')!;
  private geBtnPlay = document.getElementById('ge-btn-play')!;
  private geScrubber = document.getElementById('ge-scrubber') as HTMLInputElement;
  private geMarkers = document.getElementById('ge-markers')!;
  private geTimeReadout = document.getElementById('ge-time-readout')!;
  private geNudgeW = document.getElementById('ge-nudge-w')!;
  private geNudgeN = document.getElementById('ge-nudge-n')!;
  private geNudgeS = document.getElementById('ge-nudge-s')!;
  private geNudgeE = document.getElementById('ge-nudge-e')!;
  private geShiftBack = document.getElementById('ge-shift-back')!;
  private geShiftFwd = document.getElementById('ge-shift-fwd')!;
  private geActSneak = document.getElementById('ge-act-sneak')!;
  private geActPing = document.getElementById('ge-act-ping')!;
  private geActHolo = document.getElementById('ge-act-holo')!;
  private geBtnShare = document.getElementById('ge-btn-share')!;
  private geBtnReset = document.getElementById('ge-btn-reset')!;
  private geBtnCancel = document.getElementById('ge-btn-cancel')!;
  private geBtnApply = document.getElementById('ge-btn-apply')!;

  // Co-Op Heist Planning Lobby controls
  private lobbyTargetFloor = document.getElementById('lobby-target-floor')!;
  private lobbySuccessPct = document.getElementById('lobby-success-pct')!;
  private lobbySuccessTier = document.getElementById('lobby-success-tier')!;
  private lobbySuccessBar = document.getElementById('lobby-success-bar')!;
  private lobbySuccessBreakdown = document.getElementById('lobby-success-breakdown')!;
  private lobbyKpiDistance = document.getElementById('lobby-kpi-distance')!;
  private lobbyKpiGadgets = document.getElementById('lobby-kpi-gadgets')!;
  private lobbyKpiGadgetsSub = document.getElementById('lobby-kpi-gadgets-sub')!;
  private lobbyKpiStealth = document.getElementById('lobby-kpi-stealth')!;
  private lobbyKpiStealthSub = document.getElementById('lobby-kpi-stealth-sub')!;
  private lobbyKpiEfficiency = document.getElementById('lobby-kpi-efficiency')!;
  private lobbyTimelinesList = document.getElementById('lobby-timelines-list')!;
  private lobbyLiveGadgets = document.getElementById('lobby-live-gadgets')!;
  private coopSlotCount = document.getElementById('coop-slot-count')!;
  private coopActiveList = document.getElementById('coop-active-list')!;
  private btnCoopLoadPreset = document.getElementById('btn-coop-load-preset')!;
  private lobbySynergyCount = document.getElementById('lobby-synergy-count')!;
  private lobbySynergyList = document.getElementById('lobby-synergy-list')!;
  private lobbyFooterSummary = document.getElementById('lobby-footer-summary')!;
  private btnLobbyLaunch = document.getElementById('btn-lobby-launch')!;
  private coopCallsignInput = document.getElementById('coop-callsign-input') as HTMLInputElement;
  private btnCoopRecord = document.getElementById('btn-coop-record')!;
  private coopImportInput = document.getElementById('coop-import-input') as HTMLTextAreaElement;
  private btnCoopImport = document.getElementById('btn-coop-import')!;
  private coopExportList = document.getElementById('coop-export-list')!;
  private coopExportOutput = document.getElementById('coop-export-output') as HTMLTextAreaElement;

  // Community Hub controls
  private btnCommClose = document.getElementById('btn-comm-close')!;
  private btnCommToggleUpload = document.getElementById('btn-comm-toggle-upload')!;
  private btnCommOpenEditor = document.getElementById('btn-comm-open-editor')!;
  private btnCommToggleImport = document.getElementById('btn-comm-toggle-import')!;
  private commStatFloors = document.getElementById('comm-stat-floors')!;
  private commStatPlays = document.getElementById('comm-stat-plays')!;
  private commStatUploads = document.getElementById('comm-stat-uploads')!;
  private commUploadDrawer = document.getElementById('comm-upload-drawer')!;
  private commUploadPreviewName = document.getElementById('comm-upload-preview-name')!;
  private commUploadAuthor = document.getElementById('comm-upload-author') as HTMLInputElement;
  private commUploadDesc = document.getElementById('comm-upload-desc') as HTMLInputElement;
  private btnCommPublishConfirm = document.getElementById('btn-comm-publish-confirm')!;
  private commImportDrawer = document.getElementById('comm-import-drawer')!;
  private btnCommCloseImport = document.getElementById('btn-comm-close-import')!;
  private commCodeTextarea = document.getElementById('comm-code-textarea') as HTMLTextAreaElement;
  private btnCommImportConfirm = document.getElementById('btn-comm-import-confirm')!;
  private commSearchInput = document.getElementById('comm-search-input') as HTMLInputElement;
  private commDiffSelect = document.getElementById('comm-diff-select') as HTMLSelectElement;
  private commSortSelect = document.getElementById('comm-sort-select') as HTMLSelectElement;
  private commCountLabel = document.getElementById('comm-count-label')!;
  private commTagBar = document.getElementById('comm-tag-bar')!;
  private commGrid = document.getElementById('comm-grid')!;

  private titleSectorTabs = document.getElementById('title-sector-tabs')!;
  private sectorLabel = document.getElementById('sector-label')!;
  private sectorProgress = document.getElementById('sector-progress')!;
  private titleLevelGrid = document.getElementById('title-level-grid')!;
  private laserVaultDiffBar = document.getElementById('laser-vault-diff-bar')!;
  private laserVaultDiffDesc = document.getElementById('laser-vault-diff-desc')!;
  private laserVaultDiffPills = document.getElementById('laser-vault-diff-pills')!;
  private recScore = document.getElementById('rec-score');
  private recUnlocked = document.getElementById('rec-unlocked')!;
  private recTotal = document.getElementById('rec-total')!;
  private recVaultDepth = document.getElementById('rec-vault-depth')!;
  private recEndless = document.getElementById('rec-endless')!;

  private recSumCleared = document.getElementById('rec-sum-cleared')!;
  private recSumLoops = document.getElementById('rec-sum-loops')!;
  private recSumSRanks = document.getElementById('rec-sum-sranks')!;
  private recSumTime = document.getElementById('rec-sum-time')!;
  private recSumEndless = document.getElementById('rec-sum-endless')!;
  private recSumVaultDepth = document.getElementById('rec-sum-vault-depth')!;
  private recordsSectorTabs = document.getElementById('records-sector-tabs')!;
  private recordsList = document.getElementById('records-list')!;

  private custSRankPill = document.getElementById('cust-srank-pill')!;
  private gadgetGrid = document.getElementById('gadget-grid')!;
  private cloneGadgetGrid = document.getElementById('clone-gadget-grid')!;
  private hackerUpgradeGrid = document.getElementById('hacker-upgrade-grid')!;
  private outfitGrid = document.getElementById('outfit-grid')!;
  private trailGrid = document.getElementById('trail-grid')!;

  private vicEyebrow = document.getElementById('vic-eyebrow')!;
  private vicTitle = document.getElementById('vic-title')!;
  private vicNewBest = document.getElementById('vic-new-best')!;
  private vicMasterBanner = document.getElementById('vic-master-banner')!;
  private vicMasterTitle = document.getElementById('vic-master-title')!;
  private vicMasterMods = document.getElementById('vic-master-mods')!;
  private vicLoops = document.getElementById('vic-loops')!;
  private vicPar = document.getElementById('vic-par')!;
  private vicTime = document.getElementById('vic-time')!;
  private vicRankLabel = document.getElementById('vic-rank-label')!;
  private vicRank = document.getElementById('vic-rank')!;
  private vicMsg = document.getElementById('vic-msg')!;

  private joystickBase = document.getElementById('joystick-base')!;
  private joystickKnob = document.getElementById('joystick-knob')!;

  private toastTimer: number | null = null;
  private selectedLevelIndex = 0;
  private selectedLaserVaultDifficulty: LaserVaultDifficulty = 'standard';
  private activeSectorId = 0;
  private recordsFilterSector: number | 'all' = 'all';
  private lastSaveRef: SaveData | null = null;
  private lastRosterKey = '';
  private lastMasterStripKey = '';
  private lastCommunityState: CommunityUserState | null = null;
  private lastMasterLbState: MasterLeaderboardState | null = null;
  private masterActiveTab: 'setup' | 'leaderboard' = 'setup';
  private mlbFloorFilterVal: number | 'all' = 'all';
  private mlbSortByVal: MasterLeaderboardSort = 'efficiency_time';
  private commFilterTag: CommunityTag | 'ALL' | 'MINE' = 'ALL';
  private commDiffFilter: 'all' | 'easy' | 'medium' | 'hard' = 'all';
  private commSearchQuery = '';
  private commSortBy: 'rating' | 'upvotes' | 'plays' | 'newest' | 'difficulty' = 'rating';

  constructor(private handlers: UIHandlers) {
    this.btnStart.addEventListener('click', () => this.handlers.onStartLevel(this.selectedLevelIndex));
    this.btnVaultHeist.addEventListener('click', () => this.handlers.onStartVaultHeist());
    this.btnMasterHeist.addEventListener('click', () => this.handlers.onOpenMasterModal());
    this.btnEndless.addEventListener('click', () => this.handlers.onStartEndless());
    this.btnLevelEditor.addEventListener('click', () => this.handlers.onOpenLevelEditor());
    this.btnBackEditor.addEventListener('click', () => this.handlers.onReturnToLevelEditor());
    this.btnVicEditor.addEventListener('click', () => this.handlers.onReturnToLevelEditor());
    this.btnVicHub.addEventListener('click', () => {
      this.victoryOverlay.classList.add('hidden');
      this.handlers.onOpenCommunityHub(false);
    });
    this.btnCustomize.addEventListener('click', () => this.openCustomizeModal());
    this.btnVicCustomize.addEventListener('click', () => this.openCustomizeModal());
    this.btnCustomizeClose.addEventListener('click', () => this.closeCustomizeModal());
    this.customizeOverlay.addEventListener('click', (e) => {
      if (e.target === this.customizeOverlay) this.closeCustomizeModal();
    });
    this.btnTitleCoop.addEventListener('click', () => this.handlers.onOpenCoopModal());
    this.btnCoop.addEventListener('click', () => this.handlers.onOpenCoopModal());
    this.btnCoopClose.addEventListener('click', () => this.closeCoopModal());
    this.coopOverlay.addEventListener('click', (e) => {
      if (e.target === this.coopOverlay) this.closeCoopModal();
    });
    this.btnLobbyLaunch.addEventListener('click', () => {
      this.closeCoopModal();
      this.handlers.onLaunchFromCoopLobby();
    });
    this.btnCoopLoadPreset.addEventListener('click', () => {
      this.handlers.onLoadTacticalCoopPreset();
    });
    this.btnCoopRecord.addEventListener('click', () => {
      this.handlers.onStartCoopRecording(this.coopCallsignInput.value);
    });
    this.btnCoopImport.addEventListener('click', () => {
      const code = this.coopImportInput.value.trim();
      if (!code) {
        this.showToast('PASTE A QH1:... GHOST CODE FIRST', 'alert');
        return;
      }
      this.handlers.onImportCoopCode(code);
    });

    // Master Heist Challenge Mode & Global Leaderboard bindings
    this.btnMasterClose.addEventListener('click', () => this.closeMasterModal());
    this.masterOverlay.addEventListener('click', (e) => {
      if (e.target === this.masterOverlay) this.closeMasterModal();
    });
    this.masterTabBtnSetup.addEventListener('click', () => this.setMasterModalTab('setup'));
    this.masterTabBtnLb.addEventListener('click', () => this.setMasterModalTab('leaderboard'));
    this.btnMlbBackSetup.addEventListener('click', () => this.setMasterModalTab('setup'));
    this.btnMlbQuickLaunch.addEventListener('click', () => {
      const idx = parseInt(this.masterFloorSelect.value, 10);
      const targetIdx = Number.isFinite(idx) ? idx : this.selectedLevelIndex;
      this.closeMasterModal();
      this.handlers.onLaunchMasterHeist(targetIdx);
    });
    this.btnRecordsMasterLb.addEventListener('click', () => {
      this.closeRecordsModal();
      this.handlers.onOpenMasterLeaderboard();
    });
    this.mlbFloorFilter.addEventListener('change', () => {
      const v = this.mlbFloorFilter.value;
      this.mlbFloorFilterVal = v === 'all' ? 'all' : Math.max(0, parseInt(v, 10) || 0);
      if (this.lastMasterLbState) {
        this.renderMasterLeaderboard(this.lastMasterLbState);
      }
    });
    this.mlbSortSelect.addEventListener('change', () => {
      const v = this.mlbSortSelect.value as MasterLeaderboardSort;
      this.mlbSortByVal = v === 'fastest_time' || v === 'top_score' ? v : 'efficiency_time';
      if (this.lastMasterLbState) {
        this.renderMasterLeaderboard(this.lastMasterLbState);
      }
    });
    this.mlbCallsignInput.addEventListener('change', () => {
      this.handlers.onUpdateMasterCallsign(this.mlbCallsignInput.value);
    });
    this.mlbCallsignInput.addEventListener('blur', () => {
      this.handlers.onUpdateMasterCallsign(this.mlbCallsignInput.value);
    });
    this.masterPresetPurist.addEventListener('click', () => this.handlers.onApplyMasterPreset('purist'));
    this.masterPresetChrono.addEventListener('click', () => this.handlers.onApplyMasterPreset('chrono_blitz'));
    this.masterPresetApex.addEventListener('click', () => this.handlers.onApplyMasterPreset('apex_patrol'));
    this.masterPresetIron.addEventListener('click', () => this.handlers.onApplyMasterPreset('iron_master'));
    this.masterModZeroGadgets.addEventListener('click', () => this.handlers.onToggleMasterModifier('zeroGadgets'));
    this.masterModTightLoop.addEventListener('click', () => this.handlers.onToggleMasterModifier('tightLoop'));
    this.masterModDoubleGuard.addEventListener('click', () => this.handlers.onToggleMasterModifier('doubleGuardSpeed'));
    this.btnMasterStandard.addEventListener('click', () => {
      this.closeMasterModal();
      this.handlers.onDisableMasterHeist();
    });
    this.btnMasterLaunch.addEventListener('click', () => {
      const idx = parseInt(this.masterFloorSelect.value, 10);
      const targetIdx = Number.isFinite(idx) ? idx : this.selectedLevelIndex;
      this.closeMasterModal();
      this.handlers.onLaunchMasterHeist(targetIdx);
    });

    // Community Hub bindings
    this.btnCommunityHub.addEventListener('click', () => this.handlers.onOpenCommunityHub(false));
    this.leBtnHub.addEventListener('click', () => this.handlers.onOpenCommunityHub(false));
    this.leBtnPublish.addEventListener('click', () => this.handlers.onOpenCommunityHub(true));
    this.btnCommClose.addEventListener('click', () => this.closeCommunityModal());
    this.communityOverlay.addEventListener('click', (e) => {
      if (e.target === this.communityOverlay) this.closeCommunityModal();
    });
    this.btnCommToggleUpload.addEventListener('click', () => {
      this.commUploadDrawer.classList.toggle('hidden');
      this.commImportDrawer.classList.add('hidden');
    });
    this.btnCommOpenEditor.addEventListener('click', () => {
      this.closeCommunityModal();
      this.handlers.onOpenLevelEditor();
    });
    this.btnCommToggleImport.addEventListener('click', () => {
      this.commImportDrawer.classList.toggle('hidden');
      this.commUploadDrawer.classList.add('hidden');
    });
    this.btnCommCloseImport.addEventListener('click', () => {
      this.commImportDrawer.classList.add('hidden');
    });
    this.btnCommPublishConfirm.addEventListener('click', () => {
      const code = this.handlers.onPublishEditorFloor(
        this.commUploadAuthor.value,
        this.commUploadDesc.value
      );
      if (code) {
        this.commUploadDrawer.classList.add('hidden');
        this.commImportDrawer.classList.remove('hidden');
        this.commCodeTextarea.value = code;
        this.commCodeTextarea.focus();
        this.commCodeTextarea.select();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).catch(() => {});
        }
      }
    });
    this.btnCommImportConfirm.addEventListener('click', () => {
      const code = this.commCodeTextarea.value.trim();
      if (!code) {
        this.showToast('PASTE A QHF1:... FLOOR CODE FIRST', 'alert');
        return;
      }
      if (this.handlers.onImportCommunityCode(code)) {
        this.commCodeTextarea.value = '';
        this.commImportDrawer.classList.add('hidden');
      }
    });
    this.commSearchInput.addEventListener('input', () => {
      this.commSearchQuery = this.commSearchInput.value.trim().toLowerCase();
      if (this.lastCommunityState) this.renderCommunityModal(this.lastCommunityState);
    });
    this.commDiffSelect.addEventListener('change', () => {
      this.commDiffFilter = this.commDiffSelect.value as typeof this.commDiffFilter;
      if (this.lastCommunityState) this.renderCommunityModal(this.lastCommunityState);
    });
    this.commSortSelect.addEventListener('change', () => {
      this.commSortBy = this.commSortSelect.value as typeof this.commSortBy;
      if (this.lastCommunityState) this.renderCommunityModal(this.lastCommunityState);
    });

    this.btnRecords.addEventListener('click', () => this.openRecordsModal());
    this.btnRecordsClose.addEventListener('click', () => this.closeRecordsModal());
    this.recordsOverlay.addEventListener('click', (e) => {
      if (e.target === this.recordsOverlay) this.closeRecordsModal();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (!this.recordsOverlay.classList.contains('hidden')) {
          this.closeRecordsModal();
        }
        if (!this.customizeOverlay.classList.contains('hidden')) {
          this.closeCustomizeModal();
        }
        if (!this.coopOverlay.classList.contains('hidden')) {
          this.closeCoopModal();
        }
        if (!this.communityOverlay.classList.contains('hidden')) {
          this.closeCommunityModal();
        }
        if (!this.masterOverlay.classList.contains('hidden')) {
          this.closeMasterModal();
        }
      }
    });
    this.btnNextLoop.addEventListener('click', () => this.handlers.onNextLoop());
    this.btnUndo.addEventListener('click', () => this.handlers.onUndoGhost());
    this.btnEmp.addEventListener('click', () => this.handlers.onDeployEmp());
    this.btnSmoke.addEventListener('click', () => this.handlers.onDeploySmoke());
    this.btnCutter.addEventListener('click', () => this.handlers.onUseCutter());
    this.btnHacker.addEventListener('click', () => this.handlers.onUseHacker());
    this.btnCloneDecoy.addEventListener('click', () => this.handlers.onDeployCloneDecoy());
    this.btnTripwire.addEventListener('click', () => this.handlers.onDeployCloneTripwire());
    this.btnHolo.addEventListener('click', () => this.handlers.onDeployHolo());
    this.btnDecoy.addEventListener('click', () => this.handlers.onDecoyPing());
    this.btnSneak.addEventListener('click', () => this.handlers.onToggleSneak());
    this.btnGhostEditor.addEventListener('click', () => this.handlers.onOpenGhostEditor());
    this.btnAdRecharge.addEventListener('click', () => this.handlers.onRewardedRecharge());
    this.btnGfx.addEventListener('click', () => this.handlers.onToggleGraphics());
    this.btnPulse.addEventListener('click', () => this.handlers.onTogglePulse());
    this.btnMute.addEventListener('click', () => this.handlers.onToggleMute());
    this.btnMenu.addEventListener('click', () => this.handlers.onOpenMenu());
    this.btnVicReplay.addEventListener('click', () => this.handlers.onReplayLevel());
    this.btnVicNext.addEventListener('click', () => this.handlers.onNextLevel());

    // Custom Level Editor bindings
    this.leFloorName.addEventListener('input', () => {
      this.handlers.onLevelEditorNameChange(this.leFloorName.value);
    });
    this.leFloorSize.addEventListener('change', () => {
      const [wStr, dStr] = this.leFloorSize.value.split('x');
      const w = parseInt(wStr, 10) || 24;
      const d = parseInt(dStr, 10) || 18;
      this.handlers.onLevelEditorSizeChange(w, d);
    });
    this.leBtnSaved.addEventListener('click', () => {
      this.leSavedDrawer.classList.toggle('hidden');
    });
    this.leBtnCloseSaved.addEventListener('click', () => {
      this.leSavedDrawer.classList.add('hidden');
    });
    this.leBtnClear.addEventListener('click', () => this.handlers.onLevelEditorClear());
    this.leBtnSave.addEventListener('click', () => this.handlers.onLevelEditorSave());
    this.leBtnTest.addEventListener('click', () => this.handlers.onLevelEditorTest());
    this.leBtnExit.addEventListener('click', () => this.handlers.onLevelEditorExit());
    this.leOptRotate.addEventListener('click', () => this.handlers.onLevelEditorRotate());
    this.leOptLaserMode.addEventListener('click', () => this.handlers.onLevelEditorToggleLaserMode());
    this.leOptLink.addEventListener('click', () => this.handlers.onLevelEditorCycleLinkGroup());
    this.leOptGuardPatrol.addEventListener('click', () => this.handlers.onLevelEditorCycleGuardPreset());
    this.lePatrolNextGuard.addEventListener('click', () => this.handlers.onLevelEditorCycleGuard());
    this.lePatrolDraw.addEventListener('click', () => this.handlers.onLevelEditorToggleDrawPatrol());
    this.lePatrolReverse.addEventListener('click', () => this.handlers.onLevelEditorReversePatrol());
    this.lePatrolClear.addEventListener('click', () => this.handlers.onLevelEditorClearPatrol());

    this.lePalette.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool as EditorTool | undefined;
        if (tool) this.handlers.onLevelEditorTool(tool);
      });
    });

    // Ghost Playback Editor bindings
    this.geBtnPlay.addEventListener('click', () => this.handlers.onEditorTogglePlay());
    this.geScrubber.addEventListener('input', () => {
      this.handlers.onEditorScrub(parseFloat(this.geScrubber.value) || 0);
    });
    this.geNudgeW.addEventListener('click', () => this.handlers.onEditorNudge(-0.65, 0));
    this.geNudgeE.addEventListener('click', () => this.handlers.onEditorNudge(0.65, 0));
    this.geNudgeN.addEventListener('click', () => this.handlers.onEditorNudge(0, -0.65));
    this.geNudgeS.addEventListener('click', () => this.handlers.onEditorNudge(0, 0.65));
    this.geShiftBack.addEventListener('click', () => this.handlers.onEditorTimeShift(-0.5));
    this.geShiftFwd.addEventListener('click', () => this.handlers.onEditorTimeShift(0.5));
    this.geActSneak.addEventListener('click', () => this.handlers.onEditorToggleAction('sneak'));
    this.geActPing.addEventListener('click', () => this.handlers.onEditorToggleAction('ping'));
    this.geActHolo.addEventListener('click', () => this.handlers.onEditorToggleAction('holo'));
    this.geBtnShare.addEventListener('click', () => this.handlers.onEditorShareGhost());
    this.geBtnReset.addEventListener('click', () => this.handlers.onEditorResetGhost());
    this.geBtnCancel.addEventListener('click', () => this.handlers.onEditorCancel());
    this.geBtnApply.addEventListener('click', () => this.handlers.onEditorApply());
  }

  public setMutedLabel(muted: boolean): void {
    this.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
  }

  public setPulseLabel(enabled: boolean): void {
    this.btnPulse.textContent = enabled ? 'SYNTH ON' : 'SYNTH OFF';
    this.btnPulse.classList.toggle('active-toggle', enabled);
  }

  public setGraphicsLabel(quality: GraphicsQuality): void {
    const isUltra = quality === 'ultra';
    this.btnGfx.textContent = isUltra ? '8K ULTRA' : 'HIGH';
    this.btnGfx.classList.toggle('ultra-toggle', isUltra);
    this.btnGfx.classList.toggle('active-toggle', isUltra);
  }

  public setSneakActive(active: boolean): void {
    this.btnSneak.classList.toggle('active-toggle', active);
  }

  public setAdRechargeVisible(visible: boolean): void {
    this.btnAdRecharge.classList.toggle('hidden', !visible);
  }

  public showTitle(save: SaveData): void {
    this.lastSaveRef = save;
    this.selectedLevelIndex = Math.max(0, Math.min(save.currentLevel, LEVELS.length - 1));
    this.activeSectorId = getSectorForLevel(this.selectedLevelIndex).id;
    this.hudLayer.style.display = 'none';
    this.ghostEditorOverlay.classList.add('hidden');
    this.levelEditorOverlay.classList.add('hidden');
    this.leSavedDrawer.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.recordsOverlay.classList.add('hidden');
    this.customizeOverlay.classList.add('hidden');
    this.coopOverlay.classList.add('hidden');
    this.communityOverlay.classList.add('hidden');
    this.masterOverlay.classList.add('hidden');
    this.titleOverlay.classList.remove('hidden');
    this.renderLevelCards(save);
  }

  public isCoopModalOpen(): boolean {
    return !this.coopOverlay.classList.contains('hidden');
  }

  public isCommunityModalOpen(): boolean {
    return !this.communityOverlay.classList.contains('hidden');
  }

  public isMasterModalOpen(): boolean {
    return !this.masterOverlay.classList.contains('hidden');
  }

  public isAnyModalOpen(): boolean {
    return (
      this.isCoopModalOpen() ||
      this.isCommunityModalOpen() ||
      this.isMasterModalOpen() ||
      !this.recordsOverlay.classList.contains('hidden') ||
      !this.customizeOverlay.classList.contains('hidden')
    );
  }

  public updateCommunityHubBadge(totalFloors: number): void {
    this.btnCommunityHub.textContent = `COMMUNITY HUB • ${totalFloors}`;
  }

  public updateMasterTitleBadge(mods: MasterModifiers, masterActive: boolean): void {
    const count =
      (mods.zeroGadgets ? 1 : 0) +
      (mods.tightLoop ? 1 : 0) +
      (mods.doubleGuardSpeed ? 1 : 0);
    if (masterActive && count > 0) {
      const mult = computeMasterMultiplierFromMods(mods);
      this.btnMasterHeist.textContent = `MASTER HEIST • ${mult.toFixed(2)}×`;
      this.btnMasterHeist.classList.add('armed');
    } else {
      this.btnMasterHeist.textContent = 'MASTER HEIST';
      this.btnMasterHeist.classList.remove('armed');
    }
  }

  public openMasterModal(
    mods: MasterModifiers,
    save: SaveData,
    defaultLevelIdx?: number,
    leaderboardState?: MasterLeaderboardState,
    initialTab: 'setup' | 'leaderboard' = 'setup'
  ): void {
    this.lastSaveRef = save;
    if (leaderboardState) {
      this.lastMasterLbState = leaderboardState;
    }
    // Populate floor selector once or keep in sync
    if (this.masterFloorSelect.options.length !== LEVELS.length) {
      this.masterFloorSelect.innerHTML = '';
      for (const lvl of LEVELS) {
        const opt = document.createElement('option');
        opt.value = `${lvl.index}`;
        opt.textContent = `${lvl.code}: ${lvl.name}`;
        this.masterFloorSelect.appendChild(opt);
      }
    }
    // Populate leaderboard floor filter once
    if (this.mlbFloorFilter.options.length <= 1) {
      this.mlbFloorFilter.innerHTML = '<option value="all">ALL FLOORS</option>';
      for (const lvl of LEVELS) {
        const opt = document.createElement('option');
        opt.value = `${lvl.index}`;
        opt.textContent = `${lvl.code}: ${lvl.name}`;
        this.mlbFloorFilter.appendChild(opt);
      }
    }
    const targetIdx = Math.max(
      0,
      Math.min(LEVELS.length - 1, defaultLevelIdx ?? this.selectedLevelIndex)
    );
    this.masterFloorSelect.value = `${targetIdx}`;
    this.renderMasterModal(mods, save);
    if (this.lastMasterLbState) {
      this.renderMasterLeaderboard(this.lastMasterLbState);
    }
    this.setMasterModalTab(initialTab);
    this.masterOverlay.classList.remove('hidden');
  }

  public setMasterModalTab(tab: 'setup' | 'leaderboard'): void {
    this.masterActiveTab = tab;
    const isLb = tab === 'leaderboard';
    this.masterTabBtnSetup.classList.toggle('active', !isLb);
    this.masterTabBtnLb.classList.toggle('active', isLb);
    this.masterTabSetup.classList.toggle('hidden', isLb);
    this.masterTabLeaderboard.classList.toggle('hidden', !isLb);
    if (isLb && this.lastMasterLbState) {
      this.renderMasterLeaderboard(this.lastMasterLbState);
    }
  }

  public renderMasterLeaderboard(state: MasterLeaderboardState): void {
    this.lastMasterLbState = state;
    if (document.activeElement !== this.mlbCallsignInput) {
      this.mlbCallsignInput.value = state.playerCallsign;
    }

    const rows = getMergedMasterLeaderboard(state, this.mlbFloorFilterVal, this.mlbSortByVal);

    // Find the player's best rank in this view
    const firstPlayerRankIdx = rows.findIndex((r) => r.isPlayer);
    const bestPlayerId = firstPlayerRankIdx >= 0 ? rows[firstPlayerRankIdx].id : null;
    if (firstPlayerRankIdx >= 0) {
      const best = rows[firstPlayerRankIdx];
      const ghostTxt = best.ghostsUsed === 0 ? '0 GHOSTS (SOLO)' : `${best.ghostsUsed}G (${best.loopsUsed}L)`;
      this.mlbPlayerBestPill.textContent = `YOUR BEST: #${firstPlayerRankIdx + 1} • ${best.levelCode} • ${ghostTxt} • ${best.clearTimeSec.toFixed(1)}s (${best.multiplier.toFixed(2)}×)`;
    } else if (state.playerRuns.length > 0) {
      this.mlbPlayerBestPill.textContent = `YOUR BEST: NO CLEAR ON SELECTED FLOOR YET (${state.playerRuns.length} TOTAL MASTER CLEARS)`;
    } else {
      this.mlbPlayerBestPill.textContent = 'YOUR BEST: NO MASTER CLEARS YET — COMPLETE A MASTER HEIST TO RANK!';
    }

    this.mlbList.innerHTML = '';
    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'le-saved-sub';
      empty.style.padding = '14px 8px';
      empty.style.textAlign = 'center';
      empty.textContent = 'No Master Heist records on this floor yet. Launch a Master Heist to claim #1!';
      this.mlbList.appendChild(empty);
      return;
    }

    rows.forEach((entry, idx) => {
      const rank = idx + 1;
      const isPlayerBest = entry.isPlayer && entry.id === bestPlayerId;
      const row = document.createElement('div');
      row.className =
        'mlb-row' +
        (isPlayerBest
          ? ' is-player-best'
          : entry.isPlayer
          ? ' is-player'
          : rank <= 3
          ? ' top-rank'
          : '');

      const rankClass = rank === 1 ? 'r1' : rank === 2 ? 'r2' : rank === 3 ? 'r3' : '';
      const ghostLabel = entry.ghostsUsed === 0 ? '0G SOLO' : `${entry.ghostsUsed}G / ${entry.loopsUsed}L`;
      const modTags = formatModifierTags(entry.modifiers);
      const modsHtml = modTags.map((t) => `<span class="mlb-mod-chip">${t}</span>`).join('');
      const playerBadges = entry.isPlayer
        ? `<span class="mlb-you-tag">YOU</span>${isPlayerBest ? '<span class="mlb-best-tag">BEST</span>' : ''}`
        : '';

      row.innerHTML = `
        <span class="mlb-rank ${rankClass}">#${rank}</span>
        <span class="mlb-agent"><span>${entry.callsign}</span>${playerBadges}</span>
        <span class="mlb-mono mlb-col-floor" title="${entry.levelName}">${entry.levelCode}</span>
        <span class="mlb-eff" title="Ghost Efficiency: ${entry.ghostsUsed} ghost(s), ${entry.loopsUsed} loop(s)">${ghostLabel}</span>
        <span class="mlb-time">${entry.clearTimeSec.toFixed(1)}s</span>
        <span class="mlb-mods mlb-col-mods">${modsHtml}</span>
        <span class="mlb-mult" title="${entry.tierLabel} • ${entry.score.toLocaleString()} PTS">${entry.multiplier.toFixed(2)}×</span>
      `;
      this.mlbList.appendChild(row);
    });
  }

  public closeMasterModal(): void {
    this.masterOverlay.classList.add('hidden');
  }

  public renderMasterModal(mods: MasterModifiers, save: SaveData): void {
    const mult = computeMasterMultiplierFromMods(mods);
    const tier = getMasterTierLabelFromMods(mods);
    const activeCount =
      (mods.zeroGadgets ? 1 : 0) +
      (mods.tightLoop ? 1 : 0) +
      (mods.doubleGuardSpeed ? 1 : 0);

    this.masterModZeroGadgets.classList.toggle('active', mods.zeroGadgets);
    this.masterStateZeroGadgets.textContent = mods.zeroGadgets ? 'ACTIVE • GADGETS LOCKED' : 'OFF';

    this.masterModTightLoop.classList.toggle('active', mods.tightLoop);
    this.masterStateTightLoop.textContent = mods.tightLoop ? 'ACTIVE • 10.0s CLOCK' : 'OFF';

    this.masterModDoubleGuard.classList.toggle('active', mods.doubleGuardSpeed);
    this.masterStateDoubleGuard.textContent = mods.doubleGuardSpeed ? 'ACTIVE • 2× SPEED' : 'OFF';

    this.masterPresetPurist.classList.toggle(
      'active',
      mods.zeroGadgets && !mods.tightLoop && !mods.doubleGuardSpeed
    );
    this.masterPresetChrono.classList.toggle(
      'active',
      !mods.zeroGadgets && mods.tightLoop && !mods.doubleGuardSpeed
    );
    this.masterPresetApex.classList.toggle(
      'active',
      !mods.zeroGadgets && !mods.tightLoop && mods.doubleGuardSpeed
    );
    this.masterPresetIron.classList.toggle(
      'active',
      mods.zeroGadgets && mods.tightLoop && mods.doubleGuardSpeed
    );

    this.masterMultVal.textContent = `${mult.toFixed(2)}×`;
    this.masterTierVal.textContent = tier;
    this.masterTierVal.style.color =
      activeCount === 3 ? '#fbbf24' : activeCount === 2 ? '#fb7185' : activeCount === 1 ? '#38bdf8' : '#94a3b8';

    const masterClearedCount = Object.keys(save.masterClears ?? {}).length;
    this.masterClearsVal.textContent = `${masterClearedCount}/${LEVELS.length}`;

    const launchLabel =
      activeCount > 0 ? `LAUNCH MASTER HEIST (${mult.toFixed(2)}×)` : 'LAUNCH (SELECT A MODIFIER)';
    this.btnMasterLaunch.textContent = launchLabel;
    (this.btnMasterLaunch as HTMLButtonElement).disabled = activeCount === 0;
    this.btnMasterLaunch.style.opacity = activeCount > 0 ? '1' : '0.45';

    this.btnMlbQuickLaunch.textContent =
      activeCount > 0 ? `LAUNCH MASTER (${mult.toFixed(2)}×)` : 'CONFIGURE & LAUNCH';
    (this.btnMlbQuickLaunch as HTMLButtonElement).disabled = activeCount === 0;
    this.btnMlbQuickLaunch.style.opacity = activeCount > 0 ? '1' : '0.45';
  }

  public openCoopModal(
    recordings: GhostRecording[],
    level?: LevelDef | null,
    save?: SaveData | null,
    isPlaying = false
  ): void {
    this.coopExportOutput.classList.add('hidden');
    this.coopExportOutput.value = '';
    this.renderCoopModal(recordings, level, save, isPlaying);
    this.coopOverlay.classList.remove('hidden');
  }

  public closeCoopModal(): void {
    this.coopOverlay.classList.add('hidden');
  }

  public clearCoopImportInput(): void {
    this.coopImportInput.value = '';
  }

  public showExportedCode(code: string): void {
    this.coopExportOutput.value = code;
    this.coopExportOutput.classList.remove('hidden');
    this.coopExportOutput.focus();
    this.coopExportOutput.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {
        // Fallback: text is already selected in the output textarea
      });
    }
  }

  public renderCoopModal(
    recordings: GhostRecording[],
    level?: LevelDef | null,
    save?: SaveData | null,
    isPlaying = false
  ): void {
    const activeSave = save ?? this.lastSaveRef;
    const activeLevel = level ?? LEVELS[this.selectedLevelIndex] ?? LEVELS[0];
    const equippedGadgets: GadgetId[] = activeSave?.equippedGadgets ?? ['emp_mine', 'smoke_bomb'];

    this.lobbyTargetFloor.textContent = `${activeLevel.code} // ${activeLevel.name}`;
    this.btnLobbyLaunch.textContent = isPlaying ? 'RESUME CO-OP HEIST' : 'LAUNCH CO-OP HEIST';

    const statsList = recordings.map((rec) => analyzeGhostRun(rec, activeLevel));
    const synergies = evaluateLoadoutSynergies(recordings, equippedGadgets, activeLevel);
    const activeSynergyCount = synergies.filter((s) => s.active).length;
    const hasQuantumSquad = synergies.some((s) => s.id === 'coop_sync' && s.active);

    // 0. Projected Heist Success Rate Meter
    const success = computeProjectedSuccessRate(recordings, equippedGadgets, synergies, activeLevel);
    this.lobbySuccessPct.textContent = `${success.ratePct}%`;
    this.lobbySuccessPct.style.color = success.tierColor;
    this.lobbySuccessTier.textContent = success.tierLabel;
    this.lobbySuccessTier.style.color = success.tierColor;
    this.lobbySuccessBar.style.width = `${success.ratePct}%`;
    this.lobbySuccessBar.style.background = `linear-gradient(90deg, #06b6d4, ${success.tierColor})`;
    this.lobbySuccessBar.style.boxShadow = `0 0 12px ${success.tierColor}`;
    this.lobbySuccessBreakdown.textContent = success.breakdown;

    // 0b. Shared Ghost Run Stats Summary KPI Strip
    if (statsList.length === 0) {
      this.lobbyKpiDistance.textContent = '0.0m';
      this.lobbyKpiGadgets.textContent = '0';
      this.lobbyKpiGadgetsSub.textContent = 'STAGE AN ALLY';
      this.lobbyKpiStealth.textContent = '--';
      this.lobbyKpiStealthSub.textContent = 'NO GHOSTS YET';
      this.lobbyKpiEfficiency.textContent = '--';
    } else {
      const totalDist = statsList.reduce((sum, s) => sum + s.distanceMeters, 0);
      const totalGadgets = statsList.reduce((sum, s) => sum + s.totalGadgetsUsed, 0);
      const avgStealth = Math.round(
        statsList.reduce((sum, s) => sum + s.stealthRating, 0) / statsList.length
      );
      const avgEff = Math.round(
        statsList.reduce((sum, s) => sum + s.loopEfficiency, 0) / statsList.length
      );
      const avgGrade = avgStealth >= 88 ? 'S' : avgStealth >= 74 ? 'A' : avgStealth >= 58 ? 'B' : 'C';

      this.lobbyKpiDistance.textContent = `${totalDist.toFixed(1)}m`;
      this.lobbyKpiGadgets.textContent = `${totalGadgets}`;
      this.lobbyKpiGadgetsSub.textContent = `${statsList.length} GHOST${statsList.length === 1 ? '' : 'S'} ACTIVE`;
      this.lobbyKpiStealth.textContent = `${avgStealth}%`;
      this.lobbyKpiStealthSub.textContent = `GRADE ${avgGrade} STEALTH`;
      this.lobbyKpiEfficiency.textContent = `${avgEff}%`;
    }

    // 0c. Team Ghost Timelines (Visual 20-second loop sync bars)
    this.lobbyTimelinesList.innerHTML = '';
    const liveRow = document.createElement('div');
    liveRow.className = 'timeline-row';
    liveRow.innerHTML = `
      <span class="timeline-agent-label" style="color:#f8fafc;">▶ YOU (LIVE)</span>
      <div class="timeline-track" title="Live Thief — full 20.0s active control window">
        <div class="timeline-active-bar" style="width:100%;background:linear-gradient(90deg, rgba(34,211,238,0.45), rgba(129,140,248,0.45));color:#22d3ee;"></div>
      </div>
      <span class="timeline-dur-val" style="color:#67e8f9;">20.0s</span>
    `;
    this.lobbyTimelinesList.appendChild(liveRow);

    if (recordings.length === 0) {
      const hintRow = document.createElement('div');
      hintRow.className = 'coop-empty';
      hintRow.style.fontSize = '11px';
      hintRow.style.padding = '2px 0';
      hintRow.textContent =
        'No ally timelines staged yet — click "+ LOAD TACTICAL ALLY" below or import a QH1: code to visualize 20s gadget sync.';
      this.lobbyTimelinesList.appendChild(hintRow);
    } else {
      recordings.forEach((rec, recIdx) => {
        const stats = statsList[recIdx];
        const label = rec.isCoop ? `★ ${rec.coopName ?? 'ALLY'}` : `GHOST ${recIdx + 1}`;
        const widthPct = Math.max(4, Math.min(100, (stats.durationSec / 20) * 100));

        const row = document.createElement('div');
        row.className = 'timeline-row';

        const sneakHtml = stats.sneakSpans
          .map((sp) => {
            const left = Math.max(0, Math.min(100, (sp.startSec / 20) * 100));
            const w = Math.max(1.2, Math.min(100 - left, ((sp.endSec - sp.startSec) / 20) * 100));
            return `<div class="timeline-sneak-bar" style="left:${left.toFixed(1)}%;width:${w.toFixed(1)}%;" title="Sneak window ${sp.startSec.toFixed(1)}s–${sp.endSec.toFixed(1)}s"></div>`;
          })
          .join('');

        const pinsHtml = stats.timelineEvents
          .map((ev) => {
            const left = Math.max(2, Math.min(98, (ev.timeSec / 20) * 100));
            const shortTag =
              ev.kind === 'cutter' ? 'CUT' : ev.kind === 'smoke' ? 'SMK' : ev.label;
            return `<div class="timeline-pin" data-tag="${shortTag}" style="left:${left.toFixed(1)}%;background:${ev.colorCss};color:${ev.colorCss};" title="${ev.label} deployed @ ${ev.timeSec.toFixed(1)}s"></div>`;
          })
          .join('');

        row.innerHTML = `
          <span class="timeline-agent-label" style="color:${rec.colorCss};" title="${label} (${stats.roleTag})">${label}</span>
          <div class="timeline-track">
            <div class="timeline-active-bar" style="width:${widthPct.toFixed(1)}%;background:${rec.colorCss};color:${rec.colorCss};"></div>
            ${sneakHtml}
            ${pinsHtml}
          </div>
          <span class="timeline-dur-val">${stats.durationSec.toFixed(1)}s</span>
        `;
        this.lobbyTimelinesList.appendChild(row);
      });
    }

    // 1. Equipped Gadgets (EMP, Smoke, Glass-Cutter + Core Hologram Decoy)
    this.lobbyLiveGadgets.innerHTML = '';
    for (const g of GADGETS) {
      const unlocked = activeSave ? isGadgetUnlocked(g, activeSave, LEVELS, false) : true;
      const equipped = equippedGadgets.includes(g.id);
      const pill = document.createElement('button');
      pill.className = 'lobby-pill' + (equipped ? ' active' : '');
      pill.style.cursor = unlocked ? 'pointer' : 'not-allowed';
      pill.style.opacity = unlocked ? '1' : '0.45';
      if (equipped) {
        pill.style.borderColor = g.accentCss;
        pill.style.color = g.accentCss;
      }
      pill.textContent = `${equipped ? '✓ ' : '+ '}${g.name} [${g.hotkey}]`;
      pill.title = unlocked ? `Toggle ${g.name} — ${g.detail}` : `Clear 1 floor or earn 1 S-Rank to unlock ${g.name}`;
      pill.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`UNLOCK ${g.name} BY CLEARING 1 FLOOR`, 'alert');
          return;
        }
        this.handlers.onToggleGadget(g.id);
      });
      this.lobbyLiveGadgets.appendChild(pill);
    }

    // Core Hologram Decoy [Q] chip (always equipped, boosted by Quantum Squad synergy)
    const holoPill = document.createElement('span');
    holoPill.className = 'lobby-pill core';
    holoPill.textContent = hasQuantumSquad
      ? '✓ HOLOGRAM DECOY [Q] • 3 CHG'
      : '✓ HOLOGRAM DECOY [Q] • CORE';
    holoPill.title =
      'Core Thief Gadget: Deploys a holographic decoy that lures guards and pairs with Smoke Bomb for Phantom Veil synergy.';
    this.lobbyLiveGadgets.appendChild(holoPill);

    // 2. Staged Ghost Runs & Shared Telemetry Inspection Cards
    const coopList = recordings.filter((r) => r.isCoop);
    this.coopSlotCount.textContent = `${coopList.length} / ${MAX_COOP_GHOSTS} CO-OP • ${recordings.length} TOTAL`;
    this.btnCoopLoadPreset.style.display = coopList.length >= MAX_COOP_GHOSTS ? 'none' : '';

    this.coopActiveList.innerHTML = '';
    if (recordings.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'coop-empty';
      empty.textContent =
        'No ghost runs staged yet. Click "+ LOAD TACTICAL ALLY" to preview a floor-aware co-op ghost, record a local friend run, or paste a friend\'s QH1:... code.';
      this.coopActiveList.appendChild(empty);
    } else {
      recordings.forEach((rec, recIdx) => {
        const stats = statsList[recIdx];
        const card = document.createElement('div');
        card.className = 'lobby-ghost-card';
        card.style.borderLeftColor = rec.colorCss;
        const label = rec.isCoop ? `★ ${rec.coopName ?? 'ALLY'}` : `GHOST ${recIdx + 1}`;

        const gadgetParts: string[] = [];
        if (stats.gadgetsUsed.emp > 0) gadgetParts.push(`EMP×${stats.gadgetsUsed.emp}`);
        if (stats.gadgetsUsed.smoke > 0) gadgetParts.push(`SMOKE×${stats.gadgetsUsed.smoke}`);
        if (stats.gadgetsUsed.cutter > 0) gadgetParts.push(`CUT×${stats.gadgetsUsed.cutter}`);
        if (stats.gadgetsUsed.holo > 0) gadgetParts.push(`HOLO×${stats.gadgetsUsed.holo}`);
        if (stats.gadgetsUsed.ping > 0) gadgetParts.push(`PING×${stats.gadgetsUsed.ping}`);
        const gadgetSummary = gadgetParts.length > 0 ? gadgetParts.join(' • ') : 'PURE STEALTH';

        card.innerHTML = `
          <div class="lobby-ghost-head">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="ghost-chip ${rec.isCoop ? 'coop-chip' : ''}" style="color:${rec.colorCss};">${label}</span>
              <span class="role-badge" style="color:${stats.roleColor};">${stats.roleTag}</span>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
              <button class="ge-mini-btn" data-act="copy">COPY CODE</button>
              ${rec.isCoop ? '<button class="ge-mini-btn" data-act="remove" style="border-color:rgba(251,113,133,0.65);color:#fecdd3;">REMOVE</button>' : ''}
            </div>
          </div>
          <div class="lobby-stats-strip">
            <div class="lobby-stat-cell">
              <span class="lobby-stat-k">DISTANCE</span>
              <span class="lobby-stat-v">${stats.distanceMeters.toFixed(1)}m</span>
            </div>
            <div class="lobby-stat-cell">
              <span class="lobby-stat-k">GADGETS</span>
              <span class="lobby-stat-v">${stats.totalGadgetsUsed} ACT</span>
            </div>
            <div class="lobby-stat-cell">
              <span class="lobby-stat-k">STEALTH</span>
              <span class="lobby-stat-v">${stats.stealthRating}% (${stats.stealthGrade})</span>
            </div>
            <div class="lobby-stat-cell">
              <span class="lobby-stat-k">EFFICIENCY</span>
              <span class="lobby-stat-v">${stats.loopEfficiency}%</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:10.5px;color:#94a3b8;">
            <span>${stats.roleSummary} (${stats.platesTriggered}P / ${stats.terminalsHacked}T)</span>
            <span style="font-family:'SpaceMono',monospace;color:#7dd3fc;">${gadgetSummary}</span>
          </div>
        `;
        card.querySelector('[data-act="copy"]')?.addEventListener('click', () => {
          const code = this.handlers.onExportGhostCode(recIdx);
          if (code) {
            this.showExportedCode(code);
            this.showToast(`GHOST CODE COPIED (${code.length} CHARS)`, 'success');
          }
        });
        card.querySelector('[data-act="remove"]')?.addEventListener('click', () => {
          this.handlers.onRemoveCoopGhost(rec.id);
        });
        this.coopActiveList.appendChild(card);
      });
    }

    // 3. Loadout Synergies Evaluation
    this.lobbySynergyCount.textContent = `${activeSynergyCount} / ${synergies.length} ACTIVE`;
    this.lobbySynergyList.innerHTML = '';
    for (const syn of synergies) {
      const item = document.createElement('div');
      item.className = 'synergy-item' + (syn.active ? ' active' : '');
      item.style.setProperty('--syn-color', syn.accentCss);
      item.innerHTML = `
        <div style="min-width:0;">
          <div class="synergy-title">
            <span>${syn.name}</span>
            <span class="synergy-tag">${syn.badge}</span>
          </div>
          <div class="synergy-desc">${syn.active ? syn.bonusText : syn.requirement}</div>
        </div>
        <span class="synergy-state">${syn.active ? `+${syn.contributionPct}% ACTIVE` : 'STANDBY'}</span>
      `;
      this.lobbySynergyList.appendChild(item);
    }

    this.lobbyFooterSummary.textContent =
      activeSynergyCount > 0
        ? `${activeSynergyCount} Loadout Synerg${activeSynergyCount === 1 ? 'y' : 'ies'} armed • Projected Success ${success.ratePct}% (${success.tierLabel}) on ${activeLevel.name}.`
        : `Projected Success ${success.ratePct}% (${success.tierLabel}) — stage a Co-Op Ghost or pair gadgets to unlock Loadout Synergies.`;

    // 4. Compact Exportable recordings list
    this.coopExportList.innerHTML = '';
    if (recordings.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'coop-empty';
      empty.style.fontSize = '11px';
      empty.textContent = 'Record a loop (R) or load a tactical ally to generate a shareable QH1: code.';
      this.coopExportList.appendChild(empty);
    } else {
      recordings.forEach((rec, idx) => {
        const dur = (rec.frames.length / 60).toFixed(1);
        const acts = countRecordingActions(rec);
        const label = rec.isCoop ? `★ ${rec.coopName ?? 'ALLY'}` : `GHOST ${idx + 1}`;
        const row = document.createElement('div');
        row.className = 'coop-slot-row';
        row.style.borderColor = 'rgba(56, 189, 248, 0.32)';
        row.style.padding = '5px 8px';
        row.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span class="ghost-chip" style="color:${rec.colorCss};">${label}</span>
            <span style="font-family:'SpaceMono',monospace;font-size:10.5px;color:#cbd5e1;">${dur}s • ${acts} ACT</span>
          </div>
          <button class="ge-mini-btn active" data-act="export">EXPORT</button>
        `;
        row.querySelector('[data-act="export"]')?.addEventListener('click', () => {
          const code = this.handlers.onExportGhostCode(idx);
          if (code) {
            this.showExportedCode(code);
            this.showToast(`GHOST CODE COPIED (${code.length} CHARS)`, 'success');
          }
        });
        this.coopExportList.appendChild(row);
      });
    }
  }

  public openCommunityModal(
    state: CommunityUserState,
    editorFloorName: string,
    openUploadDrawer = false
  ): void {
    this.lastCommunityState = state;
    this.commUploadPreviewName.textContent = editorFloorName.toUpperCase();
    this.commUploadDrawer.classList.toggle('hidden', !openUploadDrawer);
    this.commImportDrawer.classList.add('hidden');
    this.renderCommunityModal(state);
    this.communityOverlay.classList.remove('hidden');
  }

  public closeCommunityModal(): void {
    this.communityOverlay.classList.add('hidden');
  }

  public renderCommunityModal(state: CommunityUserState): void {
    this.lastCommunityState = state;
    const allFloors = getAllCommunityFloors(state);
    const totalPlays = allFloors.reduce((acc, f) => acc + f.plays, 0);

    this.commStatFloors.textContent = `${allFloors.length}`;
    this.commStatPlays.textContent = `${totalPlays}`;
    this.commStatUploads.textContent = `${state.uploadedFloors.length}`;
    this.updateCommunityHubBadge(allFloors.length);

    // Tag filter bar
    this.commTagBar.innerHTML = '';
    const filterChoices: { key: CommunityTag | 'ALL' | 'MINE'; label: string }[] = [
      { key: 'ALL', label: 'ALL FLOORS' },
      ...COMMUNITY_TAGS.map((t) => ({ key: t, label: t })),
      { key: 'MINE', label: `MY UPLOADS (${state.uploadedFloors.length})` },
    ];
    for (const choice of filterChoices) {
      const tab = document.createElement('button');
      tab.className = 'sector-tab' + (this.commFilterTag === choice.key ? ' active' : '');
      tab.textContent = choice.label;
      tab.addEventListener('click', () => {
        this.commFilterTag = choice.key;
        this.renderCommunityModal(state);
      });
      this.commTagBar.appendChild(tab);
    }

    // Filter + difficulty + search + sort
    let filtered = allFloors.filter((entry) => {
      if (this.commFilterTag === 'MINE' && entry.isBuiltIn) return false;
      if (
        this.commFilterTag !== 'ALL' &&
        this.commFilterTag !== 'MINE' &&
        !entry.tags.includes(this.commFilterTag)
      ) {
        return false;
      }
      if (this.commDiffFilter === 'easy' && entry.difficulty > 2) return false;
      if (this.commDiffFilter === 'medium' && entry.difficulty !== 3) return false;
      if (this.commDiffFilter === 'hard' && entry.difficulty < 4) return false;
      if (this.commSearchQuery) {
        const hay = `${entry.name} ${entry.author} ${entry.description} ${entry.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(this.commSearchQuery)) return false;
      }
      return true;
    });

    filtered = [...filtered].sort((a, b) => {
      if (this.commSortBy === 'rating') {
        return computeFloorAvgRating(b) - computeFloorAvgRating(a) || b.upvotes - a.upvotes;
      }
      if (this.commSortBy === 'upvotes') return b.upvotes - a.upvotes;
      if (this.commSortBy === 'plays') return b.plays - a.plays;
      if (this.commSortBy === 'newest') return b.createdAt - a.createdAt;
      return b.difficulty - a.difficulty;
    });

    this.commCountLabel.textContent = `${filtered.length} / ${allFloors.length} FLOOR${allFloors.length === 1 ? '' : 'S'}`;
    this.commGrid.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'coop-empty';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = 'No community floors match this filter. Try another tag or upload your own design from the Level Editor!';
      this.commGrid.appendChild(empty);
      return;
    }

    for (const entry of filtered) {
      const avg = computeFloorAvgRating(entry);
      const userRating = state.userRatings[entry.id] ?? 0;
      const isUpvoted = Boolean(state.userUpvotes[entry.id]);
      const pips = '▲'.repeat(Math.max(1, Math.min(5, entry.difficulty)));
      const lvl = entry.level;

      const card = document.createElement('div');
      card.className = 'comm-card';
      card.innerHTML = `
        <div class="comm-card-top">
          <div class="comm-minimap-box">${buildFloorBlueprintSvg(lvl)}</div>
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span class="comm-card-title">${entry.name}</span>
              <span class="threat-pips" title="Difficulty ${entry.difficulty}/5">${pips}</span>
            </div>
            <div class="comm-card-author">BY ${entry.author} • ${lvl.width}×${lvl.depth} • ${lvl.guards.length}G ${lvl.lasers.length}L ${lvl.cameras.length}C</div>
            <div class="comm-card-desc">${entry.description}</div>
            <div class="comm-tags-row">
              ${entry.tags.map((t) => `<span class="comm-tag-chip">${t}</span>`).join('')}
              ${!entry.isBuiltIn ? '<span class="comm-tag-chip" style="border-color:#34d399;color:#6ee7b7;">UPLOADED</span>' : ''}
            </div>
          </div>
        </div>
        <div class="comm-card-foot">
          <div class="comm-rating-row">
            <div class="star-bar" data-role="stars" title="Rate this floor (1-5 stars)">
              ${[1, 2, 3, 4, 5]
                .map(
                  (s) =>
                    `<button class="star-btn ${(userRating > 0 ? s <= userRating : s <= Math.round(avg)) ? 'filled' : ''}" data-star="${s}" aria-label="Rate ${s} stars">★</button>`
                )
                .join('')}
            </div>
            <span style="font-family:'SpaceMono',monospace;font-size:10.5px;color:#fde68a;">${avg > 0 ? avg.toFixed(1) : 'NEW'} (${entry.ratingCount})</span>
            ${userRating > 0 ? `<span class="user-rated-badge">YOURS: ${userRating}★</span>` : ''}
            <button class="upvote-btn ${isUpvoted ? 'upvoted' : ''}" data-act="upvote" title="Upvote floor">▲ ${entry.upvotes}</button>
            <span style="font-family:'SpaceMono',monospace;font-size:10px;color:#94a3b8;">${entry.plays} PLAYS</span>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="ge-mini-btn" data-act="share" title="Copy shareable QHF1 floor code">SHARE</button>
            <button class="ge-mini-btn" data-act="remix" title="Load into Level Editor to customize">REMIX</button>
            <button class="ge-mini-btn active" data-act="play" style="border-color:#22d3ee;color:#a5f3fc;">▶ PLAY</button>
          </div>
        </div>
      `;

      card.querySelectorAll<HTMLButtonElement>('[data-star]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const stars = parseInt(btn.dataset.star || '5', 10);
          this.handlers.onRateCommunityFloor(entry.id, stars);
        });
      });
      card.querySelector('[data-act="upvote"]')?.addEventListener('click', () => {
        this.handlers.onToggleCommunityUpvote(entry.id);
      });
      card.querySelector('[data-act="play"]')?.addEventListener('click', () => {
        this.closeCommunityModal();
        this.handlers.onPlayCommunityFloor(entry.id);
      });
      card.querySelector('[data-act="remix"]')?.addEventListener('click', () => {
        this.closeCommunityModal();
        this.handlers.onRemixCommunityFloor(entry.id);
      });
      card.querySelector('[data-act="share"]')?.addEventListener('click', () => {
        const code = encodeCommunityFloorCode(entry);
        this.commUploadDrawer.classList.add('hidden');
        this.commImportDrawer.classList.remove('hidden');
        this.commCodeTextarea.value = code;
        this.commCodeTextarea.focus();
        this.commCodeTextarea.select();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).catch(() => {});
        }
        this.showToast(`FLOOR CODE COPIED (${code.length} CHARS)`, 'success');
      });

      this.commGrid.appendChild(card);
    }
  }

  public openRecordsModal(): void {
    if (!this.lastSaveRef) return;
    this.renderRecordsModal(this.lastSaveRef);
    this.recordsOverlay.classList.remove('hidden');
  }

  public closeRecordsModal(): void {
    this.recordsOverlay.classList.add('hidden');
  }

  public openCustomizeModal(saveOverride?: SaveData): void {
    if (saveOverride) this.lastSaveRef = saveOverride;
    if (!this.lastSaveRef) return;
    this.renderCustomizeModal(this.lastSaveRef);
    this.customizeOverlay.classList.remove('hidden');
  }

  public closeCustomizeModal(): void {
    this.customizeOverlay.classList.add('hidden');
  }

  public refreshCustomizeModal(save: SaveData): void {
    this.lastSaveRef = save;
    if (!this.customizeOverlay.classList.contains('hidden')) {
      this.renderCustomizeModal(save);
    }
  }

  private renderCustomizeModal(save: SaveData): void {
    const sRanks = countTotalSRanks(save, LEVELS);
    this.custSRankPill.textContent = `S-RANKS EARNED: ${sRanks} / ${LEVELS.length}`;

    this.gadgetGrid.innerHTML = '';
    for (const gadget of GADGETS) {
      const unlocked = isGadgetUnlocked(gadget, save, LEVELS, false);
      const equipped = save.equippedGadgets.includes(gadget.id);
      const card = document.createElement('button');
      card.className =
        'cosmetic-card' +
        (equipped ? ' equipped' : '') +
        (!unlocked ? ' locked' : '');
      const statusText = equipped
        ? `EQUIPPED [${gadget.hotkey}]`
        : unlocked
        ? 'EQUIP'
        : `CLEAR 1 FLOOR / ${gadget.requiredSRanks} S`;
      card.innerHTML = `
        <div class="cosmetic-top">
          <span class="cosmetic-swatches">
            <span class="swatch-dot" style="background:${gadget.swatchPrimary};"></span>
            <span class="swatch-dot" style="background:${gadget.swatchAccent};box-shadow:0 0 8px ${gadget.swatchAccent};"></span>
          </span>
          <span class="cosmetic-status">${statusText}</span>
        </div>
        <div class="cosmetic-name">${gadget.name}</div>
        <div class="cosmetic-desc">${gadget.detail}</div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`CLEAR 1 FLOOR OR EARN ${gadget.requiredSRanks} S-RANK TO UNLOCK ${gadget.name}`, 'alert');
          return;
        }
        this.handlers.onToggleGadget(gadget.id);
      });
      this.gadgetGrid.appendChild(card);
    }

    this.cloneGadgetGrid.innerHTML = '';
    for (const cg of CLONE_GADGETS) {
      const unlocked = isCloneGadgetUnlocked(cg, save, LEVELS, false);
      const equipped = save.equippedCloneGadgets.includes(cg.id);
      const card = document.createElement('button');
      card.className =
        'cosmetic-card' +
        (equipped ? ' equipped' : '') +
        (!unlocked ? ' locked' : '');
      const statusText = equipped
        ? `ACTIVE [${cg.hotkey}]`
        : unlocked
        ? 'EQUIP'
        : `CLEAR ${cg.requiredFloorsCleared} / ${cg.requiredSRanks} S`;
      card.innerHTML = `
        <div class="cosmetic-top">
          <span class="cosmetic-swatches">
            <span class="swatch-dot" style="background:${cg.swatchPrimary};"></span>
            <span class="swatch-dot" style="background:${cg.swatchAccent};box-shadow:0 0 8px ${cg.swatchAccent};"></span>
          </span>
          <span class="cosmetic-status">${statusText}</span>
        </div>
        <div class="cosmetic-name">${cg.name}</div>
        <div class="cosmetic-desc">${cg.detail}</div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(
            `CLEAR ${cg.requiredFloorsCleared} FLOOR${cg.requiredFloorsCleared > 1 ? 'S' : ''} (OR VAULT DEPTH ${cg.requiredFloorsCleared}) TO UNLOCK ${cg.name}`,
            'alert'
          );
          return;
        }
        this.handlers.onToggleCloneGadget(cg.id);
      });
      this.cloneGadgetGrid.appendChild(card);
    }

    this.hackerUpgradeGrid.innerHTML = '';
    for (const upg of HACKER_UPGRADES) {
      const unlocked = isHackerUpgradeUnlocked(upg, save, LEVELS, false);
      const equipped = save.equippedHackerUpgrades.includes(upg.id);
      const card = document.createElement('button');
      card.className =
        'cosmetic-card' +
        (equipped ? ' equipped' : '') +
        (!unlocked ? ' locked' : '');
      const statusText = equipped
        ? 'ACTIVE'
        : unlocked
        ? 'EQUIP'
        : `CLEAR ${upg.requiredFloorsCleared} / ${upg.requiredSRanks} S`;
      card.innerHTML = `
        <div class="cosmetic-top">
          <span class="cosmetic-swatches">
            <span class="swatch-dot" style="background:${upg.swatchPrimary};"></span>
            <span class="swatch-dot" style="background:${upg.swatchAccent};box-shadow:0 0 8px ${upg.swatchAccent};"></span>
          </span>
          <span class="cosmetic-status">${statusText}</span>
        </div>
        <div class="cosmetic-name">${upg.name}</div>
        <div class="cosmetic-desc">${upg.detail}</div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(
            `CLEAR ${upg.requiredFloorsCleared} FLOORS OR EARN ${upg.requiredSRanks} S-RANKS TO UNLOCK ${upg.name}`,
            'alert'
          );
          return;
        }
        this.handlers.onToggleHackerUpgrade(upg.id);
      });
      this.hackerUpgradeGrid.appendChild(card);
    }

    this.outfitGrid.innerHTML = '';
    for (const outfit of OUTFITS) {
      const unlocked = isOutfitUnlocked(outfit, sRanks);
      const equipped = save.equippedOutfit === outfit.id;
      const card = document.createElement('button');
      card.className =
        'cosmetic-card' +
        (equipped ? ' equipped' : '') +
        (!unlocked ? ' locked' : '');
      const statusText = equipped
        ? 'EQUIPPED'
        : unlocked
        ? 'EQUIP'
        : `${outfit.requiredSRanks} S-RANKS`;
      card.innerHTML = `
        <div class="cosmetic-top">
          <span class="cosmetic-swatches">
            <span class="swatch-dot" style="background:${outfit.swatchPrimary};"></span>
            <span class="swatch-dot" style="background:${outfit.swatchAccent};box-shadow:0 0 8px ${outfit.swatchAccent};"></span>
          </span>
          <span class="cosmetic-status">${statusText}</span>
        </div>
        <div class="cosmetic-name">${outfit.name}</div>
        <div class="cosmetic-desc">${outfit.tagline}</div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`EARN ${outfit.requiredSRanks} S-RANKS TO UNLOCK ${outfit.name}`, 'alert');
          return;
        }
        this.handlers.onEquipOutfit(outfit.id);
      });
      this.outfitGrid.appendChild(card);
    }

    this.trailGrid.innerHTML = '';
    for (const trail of TRAILS) {
      const unlocked = isTrailUnlocked(trail, sRanks);
      const equipped = save.equippedTrail === trail.id;
      const card = document.createElement('button');
      card.className =
        'cosmetic-card' +
        (equipped ? ' equipped' : '') +
        (!unlocked ? ' locked' : '');
      const statusText = equipped
        ? 'EQUIPPED'
        : unlocked
        ? 'EQUIP'
        : `${trail.requiredSRanks} S-RANKS`;
      card.innerHTML = `
        <div class="cosmetic-top">
          <span class="cosmetic-swatches">
            <span class="swatch-dot" style="background:${trail.swatchPrimary};box-shadow:0 0 8px ${trail.swatchPrimary};"></span>
            <span class="swatch-dot" style="background:${trail.swatchSecondary};box-shadow:0 0 8px ${trail.swatchSecondary};"></span>
          </span>
          <span class="cosmetic-status">${statusText}</span>
        </div>
        <div class="cosmetic-name">${trail.name}</div>
        <div class="cosmetic-desc">${trail.tagline}</div>
      `;
      card.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`EARN ${trail.requiredSRanks} S-RANKS TO UNLOCK ${trail.name}`, 'alert');
          return;
        }
        this.handlers.onEquipTrail(trail.id);
      });
      this.trailGrid.appendChild(card);
    }
  }

  private renderRecordsModal(save: SaveData): void {
    let clearedCount = 0;
    let totalLoops = 0;
    let sRankCount = 0;
    let timeSum = 0;
    let timeCount = 0;

    for (let i = 0; i < LEVELS.length; i++) {
      const bLoops = save.bestLoops[i];
      if (bLoops !== undefined) {
        clearedCount++;
        totalLoops += bLoops;
        if (computeHeistRank(bLoops, LEVELS[i].parLoops) === 'S') {
          sRankCount++;
        }
      }
      const bTime = save.bestTimes[i];
      if (bTime !== undefined && bTime > 0) {
        timeSum += bTime;
        timeCount++;
      }
    }

    this.recSumCleared.textContent = `${clearedCount}/${LEVELS.length}`;
    this.recSumLoops.textContent = clearedCount > 0 ? `${totalLoops}` : '--';
    this.recSumSRanks.textContent = `${sRankCount}`;
    this.recSumTime.textContent = timeCount > 0 ? `${(timeSum / timeCount).toFixed(1)}s` : '--';
    this.recSumEndless.textContent = `${save.bestEndlessStreak}`;
    this.recSumVaultDepth.textContent = `DEPTH ${save.bestVaultDepth ?? 0}`;

    // Sector filter tabs
    this.recordsSectorTabs.innerHTML = '';
    const allTab = document.createElement('button');
    allTab.className = 'sector-tab' + (this.recordsFilterSector === 'all' ? ' active' : '');
    allTab.textContent = `ALL ${LEVELS.length}`;
    allTab.addEventListener('click', () => {
      this.recordsFilterSector = 'all';
      this.renderRecordsModal(save);
    });
    this.recordsSectorTabs.appendChild(allTab);

    for (const sec of SECTORS) {
      const tab = document.createElement('button');
      tab.className = 'sector-tab' + (this.recordsFilterSector === sec.id ? ' active' : '');
      tab.style.setProperty('--tab-accent', sec.accentCss);
      tab.textContent = sec.rangeLabel;
      tab.title = sec.name;
      tab.addEventListener('click', () => {
        this.recordsFilterSector = sec.id;
        this.renderRecordsModal(save);
      });
      this.recordsSectorTabs.appendChild(tab);
    }

    // Per-floor rows
    this.recordsList.innerHTML = '';
    const startIdx = this.recordsFilterSector === 'all' ? 0 : SECTORS[this.recordsFilterSector].startIdx;
    const endIdx = this.recordsFilterSector === 'all' ? LEVELS.length - 1 : SECTORS[this.recordsFilterSector].endIdx;

    for (let idx = startIdx; idx <= endIdx; idx++) {
      const lvl = LEVELS[idx];
      const sec = getSectorForLevel(idx);
      const bestLoops = save.bestLoops[idx];
      const bestTime = save.bestTimes[idx];
      const isCleared = bestLoops !== undefined;
      const rank: HeistRank | null = isCleared ? computeHeistRank(bestLoops, lvl.parLoops) : null;

      const row = document.createElement('button');
      row.className = 'record-row' + (isCleared ? ' cleared' : '');
      row.innerHTML = `
        <span class="record-row-code" style="color:${sec.accentCss};">${lvl.code}</span>
        <span class="record-row-name">${lvl.name}</span>
        <span style="text-align:center;">
          <span class="rank-badge ${rank ? `rank-${rank}` : 'rank-none'}">${rank ?? '--'}</span>
        </span>
        <span class="record-row-mono">${isCleared ? `${bestLoops}L / PAR ${lvl.parLoops}` : `PAR ${lvl.parLoops}`}</span>
        <span class="record-row-mono">${bestTime !== undefined ? `${bestTime.toFixed(1)}s` : '--'}</span>
      `;
      row.addEventListener('click', () => {
        this.closeRecordsModal();
        this.handlers.onStartLevel(idx);
      });
      this.recordsList.appendChild(row);
    }
  }

  public setLaserVaultDifficulty(difficulty: LaserVaultDifficulty): void {
    this.selectedLaserVaultDifficulty = difficulty;
    if (this.lastSaveRef) {
      this.renderLevelCards(this.lastSaveRef);
    }
  }

  public renderLevelCards(save: SaveData): void {
    this.lastSaveRef = save;
    const selectedLvl = LEVELS[this.selectedLevelIndex] ?? LEVELS[0];
    const isLvSelected = this.selectedLevelIndex === LASER_VAULT_INDEX;
    const diffSuffix =
      isLvSelected && this.selectedLaserVaultDifficulty !== 'standard'
        ? ` [${this.selectedLaserVaultDifficulty.toUpperCase()}]`
        : '';
    this.btnStart.textContent = `START HEIST • ${selectedLvl.code}${diffSuffix}`;

    // Render 6 Sector Tabs (Floors 01–10 .. 51–56)
    this.titleSectorTabs.innerHTML = '';
    for (const sec of SECTORS) {
      const tab = document.createElement('button');
      tab.className = 'sector-tab' + (sec.id === this.activeSectorId ? ' active' : '');
      tab.style.setProperty('--tab-accent', sec.accentCss);
      tab.textContent = sec.rangeLabel;
      tab.title = sec.name;
      tab.addEventListener('click', () => {
        this.activeSectorId = sec.id;
        if (this.selectedLevelIndex < sec.startIdx || this.selectedLevelIndex > sec.endIdx) {
          this.selectedLevelIndex = sec.startIdx;
        }
        this.renderLevelCards(save);
      });
      this.titleSectorTabs.appendChild(tab);
    }

    const activeSector = SECTORS[this.activeSectorId] ?? SECTORS[0];
    let sectorCleared = 0;
    const sectorTotal = activeSector.endIdx - activeSector.startIdx + 1;

    this.titleLevelGrid.innerHTML = '';
    for (let idx = activeSector.startIdx; idx <= activeSector.endIdx; idx++) {
      const lvl = LEVELS[idx];
      if (!lvl) continue;
      const best = save.bestLoops[idx];
      const bestTime = save.bestTimes[idx];
      if (best !== undefined) sectorCleared++;

      const isSelected = idx === this.selectedLevelIndex;
      const isCleared = best !== undefined;
      const rank = isCleared ? computeHeistRank(best, lvl.parLoops) : null;
      const threatCount = Math.max(1, Math.min(5, lvl.difficulty ?? 1));
      const pips = '▲'.repeat(threatCount);
      const isLaserVault = idx === LASER_VAULT_INDEX;

      const card = document.createElement('button');
      card.className =
        'level-card' +
        (isSelected ? ' selected' : '') +
        (isCleared ? ' cleared' : '');
      card.innerHTML = `
        <div class="level-card-num">
          <span style="color:${activeSector.accentCss};">${lvl.code}</span>
          ${rank ? `<span class="rank-badge rank-${rank}">${rank}</span>` : `<span>PAR ${lvl.parLoops}</span>`}
        </div>
        <div class="level-card-name">${lvl.name}${isLaserVault ? ' • 3 TIERS' : ''}</div>
        <div class="level-card-meta">
          <span class="level-card-best">${isCleared ? `${best}L${bestTime !== undefined ? ` • ${bestTime.toFixed(1)}s` : ''}` : idx <= save.unlockedLevel ? 'READY' : 'OPEN'}</span>
          <span class="threat-pips" title="Threat Tier ${threatCount}/5">${pips}</span>
        </div>
      `;
      card.addEventListener('click', () => {
        if (this.selectedLevelIndex === idx) {
          this.handlers.onStartLevel(idx);
        } else {
          this.selectedLevelIndex = idx;
          this.renderLevelCards(save);
        }
      });
      this.titleLevelGrid.appendChild(card);
    }

    // Laser Vault Difficulty Variant selector bar (shown whenever Floor 56 is selected)
    if (isLvSelected) {
      this.laserVaultDiffBar.classList.remove('hidden');
      const activeMeta =
        LASER_VAULT_DIFFICULTIES.find((d) => d.id === this.selectedLaserVaultDifficulty) ??
        LASER_VAULT_DIFFICULTIES[0];
      this.laserVaultDiffDesc.textContent = activeMeta.summary;
      this.laserVaultDiffPills.innerHTML = '';

      for (const meta of LASER_VAULT_DIFFICULTIES) {
        const variantLvl = getLaserVaultLevel(meta.id);
        const rec = save.laserVaultRecords?.[meta.id];
        const vRank = rec ? computeHeistRank(rec.bestLoops, variantLvl.parLoops) : null;
        const btn = document.createElement('button');
        btn.className =
          'lv-diff-pill' + (this.selectedLaserVaultDifficulty === meta.id ? ' active' : '');
        btn.style.setProperty('--lv-accent', meta.accentCss);
        btn.innerHTML = `
          <div class="lv-diff-pill-top">
            <span>${meta.label}</span>
            ${vRank ? `<span class="rank-badge rank-${vRank}">${vRank}</span>` : `<span>PAR ${variantLvl.parLoops}</span>`}
          </div>
          <div class="lv-diff-pill-meta">${rec ? `${rec.bestLoops}L • ${rec.bestTime.toFixed(1)}s` : 'NOT CLEARED'}</div>
        `;
        btn.addEventListener('click', () => {
          this.selectedLaserVaultDifficulty = meta.id;
          this.handlers.onSelectLaserVaultDifficulty(meta.id);
          this.renderLevelCards(save);
        });
        this.laserVaultDiffPills.appendChild(btn);
      }
    } else {
      this.laserVaultDiffBar.classList.add('hidden');
    }

    this.sectorLabel.innerHTML = `SECTOR 0${activeSector.id + 1} // <b style="color:${activeSector.accentCss};">${activeSector.name}</b>`;
    this.sectorProgress.textContent = `${sectorCleared}/${sectorTotal} CLEARED`;

    // Global totals across all 56 floors
    let completedCount = 0;
    let totalLoops = 0;
    for (let i = 0; i < LEVELS.length; i++) {
      const b = save.bestLoops[i];
      if (b !== undefined) {
        completedCount++;
        totalLoops += b;
      }
    }

    if (this.recScore) {
      this.recScore.textContent = computeHeistScore(save, LEVELS).toLocaleString();
    }
    this.recUnlocked.textContent = `${completedCount}/${LEVELS.length}`;
    this.recTotal.textContent = completedCount > 0 ? `${totalLoops} LOOPS` : '--';
    this.recVaultDepth.textContent = `DEPTH ${save.bestVaultDepth ?? 0}`;
    this.recEndless.textContent = `${save.bestEndlessStreak} FLOORS`;
  }

  public getSelectedLevelIndex(): number {
    return this.selectedLevelIndex;
  }

  public showPlaying(isCustom = false): void {
    this.titleOverlay.classList.add('hidden');
    this.recordsOverlay.classList.add('hidden');
    this.customizeOverlay.classList.add('hidden');
    this.communityOverlay.classList.add('hidden');
    this.masterOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.ghostEditorOverlay.classList.add('hidden');
    this.levelEditorOverlay.classList.add('hidden');
    this.leSavedDrawer.classList.add('hidden');
    this.btnBackEditor.classList.toggle('hidden', !isCustom);
    this.hudLayer.style.display = 'flex';
  }

  public showLevelEditor(): void {
    this.titleOverlay.classList.add('hidden');
    this.recordsOverlay.classList.add('hidden');
    this.customizeOverlay.classList.add('hidden');
    this.communityOverlay.classList.add('hidden');
    this.masterOverlay.classList.add('hidden');
    this.coopOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.ghostEditorOverlay.classList.add('hidden');
    this.hudLayer.style.display = 'none';
    this.levelEditorOverlay.classList.remove('hidden');
  }

  public renderLevelEditorState(status: LevelEditorStatus, savedFloors: CustomLevelEntry[]): void {
    if (document.activeElement !== this.leFloorName) {
      this.leFloorName.value = status.floorName;
    }
    this.leFloorSize.value = `${status.width}x${status.depth}`;
    this.leBtnSaved.textContent = `SAVED FLOORS (${savedFloors.length})`;

    this.lePalette.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === status.tool);
    });

    const rotLabels = ['S', 'E', 'N', 'W'];
    this.leOptRotate.textContent = `ROTATE [R]: ${rotLabels[status.rotationSteps % 4]}`;
    this.leOptLaserMode.textContent = status.laserMoving ? 'LASER: MOVING' : 'LASER: STATIC';
    this.leOptLaserMode.classList.toggle('active', status.laserMoving);

    const linkLabel =
      status.linkGroup === 'group_a' ? 'GROUP A' : status.linkGroup === 'group_b' ? 'GROUP B' : 'NONE';
    this.leOptLink.textContent = `LINK: ${linkLabel}`;
    this.leOptLink.classList.toggle('active', status.linkGroup !== '');

    const guardLabels: Record<string, string> = {
      patrol_h: 'PATROL H',
      patrol_v: 'PATROL V',
      stationary: 'STATIONARY',
      waypoint: 'DRAW PATROL',
    };
    this.leOptGuardPatrol.textContent = `GUARD: ${guardLabels[status.guardPreset] ?? 'PATROL H'}`;
    this.leOptGuardPatrol.classList.toggle('active', status.guardPreset === 'waypoint');

    // Render Guard Patrol Route Inspector whenever a guard is placed & selected
    const showPatrolBar = status.counts.guards > 0 && status.selectedGuardIndex >= 0;
    this.lePatrolBar.classList.toggle('hidden', !showPatrolBar);
    if (showPatrolBar) {
      const wps = status.selectedGuardWaypoints;
      const isDrawingPatrol = status.tool === 'guard' && status.guardPreset === 'waypoint';
      this.lePatrolLabel.textContent = `GUARD #${status.selectedGuardIndex + 1} (${wps.length}/8 WP)`;
      this.lePatrolNextGuard.classList.toggle('hidden', status.counts.guards <= 1);
      this.lePatrolDraw.textContent = isDrawingPatrol ? '● DRAWING PATROL (CLICK GRID)' : '+ DRAW PATROL';
      this.lePatrolDraw.classList.toggle('patrol-draw-active', isDrawingPatrol);
      (this.lePatrolReverse as HTMLButtonElement).disabled = wps.length < 2;
      (this.lePatrolClear as HTMLButtonElement).disabled = wps.length <= 1;

      this.leWpList.innerHTML = '';
      wps.forEach((wp, idx) => {
        const chip = document.createElement('span');
        chip.className = 'le-wp-chip' + (idx === 0 ? ' start-wp' : '');
        const tag = idx === 0 ? `#1 START (${wp.x},${wp.z})` : `#${idx + 1} (${wp.x},${wp.z})`;
        chip.innerHTML = `<span>${tag}</span>`;

        if (idx > 0) {
          const btnUp = document.createElement('button');
          btnUp.className = 'le-wp-mini';
          btnUp.textContent = '◀';
          btnUp.title = 'Move waypoint earlier in patrol';
          btnUp.addEventListener('click', () => this.handlers.onLevelEditorMoveWaypoint(idx, -1));
          chip.appendChild(btnUp);
        }
        if (idx < wps.length - 1) {
          const btnDn = document.createElement('button');
          btnDn.className = 'le-wp-mini';
          btnDn.textContent = '▶';
          btnDn.title = 'Move waypoint later in patrol';
          btnDn.addEventListener('click', () => this.handlers.onLevelEditorMoveWaypoint(idx, 1));
          chip.appendChild(btnDn);
        }
        if (wps.length > 1) {
          const btnDel = document.createElement('button');
          btnDel.className = 'le-wp-mini del';
          btnDel.textContent = '×';
          btnDel.title = 'Remove waypoint';
          btnDel.addEventListener('click', () => this.handlers.onLevelEditorRemoveWaypoint(idx));
          chip.appendChild(btnDel);
        }
        this.leWpList.appendChild(chip);
      });
    }

    const hintMap: Record<EditorTool, string> = {
      wall: '<b>Click / Drag</b> Paint museum walls &nbsp;•&nbsp; <b>Right-Click</b> Erase',
      pillar: '<b>Click</b> Place architectural pillar &nbsp;•&nbsp; <b>Right-Click</b> Erase',
      guard:
        status.guardPreset === 'waypoint'
          ? '<b>DRAW PATROL:</b> Click any grid tile to append waypoint (max 8) &nbsp;•&nbsp; Use <b>◀ ▶ ×</b> to reorder/remove &nbsp;•&nbsp; <b>Right-Click</b> Erase'
          : '<b>Click</b> Place patrolling guard (click existing guard to select &amp; draw patrol) &nbsp;•&nbsp; <b>Right-Click</b> Erase',
      laser: '<b>Click</b> 3m laser OR <b>Click &amp; Drag</b> custom laser span &nbsp;•&nbsp; Toggle Static/Moving',
      camera: '<b>Click</b> Place overhead security camera &nbsp;•&nbsp; <b>R</b> Rotate direction',
      plate: '<b>Click</b> Place pressure plate linked to active Group A/B',
      door: '<b>Click</b> Place security door linked to Group A/B &nbsp;•&nbsp; <b>R</b> Rotate',
      terminal: '<b>Click</b> Place hackable security terminal (auto-links nearby cameras &amp; lasers)',
      spawn: '<b>Click</b> Move Player Spawn point (cyan beacon)',
      diamond: '<b>Click</b> Move Diamond Pedestal location',
      exit: '<b>Click</b> Move Extraction Zone location',
      erase: '<b>Click / Drag</b> Remove walls, guards, waypoints, lasers, cameras, or props',
    };
    this.leHint.innerHTML = hintMap[status.tool];

    // Render Saved Floors Drawer
    this.leSavedList.innerHTML = '';
    if (savedFloors.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'le-saved-sub';
      empty.style.padding = '8px 4px';
      empty.textContent = 'No saved floors yet. Design a museum floor and click SAVE FLOOR.';
      this.leSavedList.appendChild(empty);
    } else {
      for (const entry of savedFloors) {
        const row = document.createElement('div');
        row.className = 'le-saved-row';
        const lvl = entry.level;
        row.innerHTML = `
          <div class="le-saved-meta">
            <span class="le-saved-name">${entry.name}</span>
            <span class="le-saved-sub">${lvl.width}×${lvl.depth} • ${lvl.guards.length}G ${lvl.lasers.length}L ${lvl.cameras.length}C • ${lvl.walls.length}W</span>
          </div>
          <div class="le-saved-btns">
            <button class="ge-mini-btn" data-act="load">EDIT</button>
            <button class="ge-mini-btn active" data-act="play">PLAY</button>
            <button class="ge-mini-btn" data-act="del" style="border-color:rgba(251,113,133,0.65);color:#fecdd3;">DEL</button>
          </div>
        `;
        row.querySelector('[data-act="load"]')?.addEventListener('click', () => {
          this.leSavedDrawer.classList.add('hidden');
          this.handlers.onLevelEditorLoadSaved(entry.id);
        });
        row.querySelector('[data-act="play"]')?.addEventListener('click', () => {
          this.leSavedDrawer.classList.add('hidden');
          this.handlers.onLevelEditorPlaySaved(entry.id);
        });
        row.querySelector('[data-act="del"]')?.addEventListener('click', () => {
          this.handlers.onLevelEditorDeleteSaved(entry.id);
        });
        this.leSavedList.appendChild(row);
      }
    }
  }

  public showGhostEditor(): void {
    this.hudLayer.style.display = 'none';
    this.ghostEditorOverlay.classList.remove('hidden');
  }

  public hideGhostEditor(): void {
    this.ghostEditorOverlay.classList.add('hidden');
    this.hudLayer.style.display = 'flex';
  }

  public renderGhostEditorState(
    recordings: GhostRecording[],
    selectedIdx: number,
    currentTimeSec: number,
    isPlaying: boolean,
    loopDuration = 20,
    zeroGadgetsLocked = false
  ): void {
    // 1. Ghost selector tabs
    this.geGhostTabs.innerHTML = '';
    recordings.forEach((rec, idx) => {
      const btn = document.createElement('button');
      btn.className = 'ge-ghost-tab' + (idx === selectedIdx ? ' active' : '');
      btn.style.color = rec.colorCss;
      btn.textContent = rec.isCoop ? `★ ${rec.coopName ?? 'ALLY'}` : `GHOST ${idx + 1}`;
      btn.addEventListener('click', () => this.handlers.onEditorSelectGhost(idx));
      this.geGhostTabs.appendChild(btn);
    });

    // 2. Scrubber, play/pause button, and timestamp readout
    const dur = Math.max(1, loopDuration);
    const clampedT = Math.max(0, Math.min(dur, currentTimeSec));
    this.geScrubber.max = dur.toFixed(1);
    this.geScrubber.value = clampedT.toFixed(2);
    this.geTimeReadout.textContent = `${clampedT.toFixed(1).padStart(4, '0')}s / ${dur.toFixed(1)}s`;
    this.geBtnPlay.textContent = isPlaying ? '❚❚ PAUSE' : '▶ PLAY';
    this.geBtnPlay.classList.toggle('active', isPlaying);

    // 3. Action markers on timeline + active action button highlights at cursor
    this.geMarkers.innerHTML = '';
    const rec = recordings[selectedIdx];
    if (!rec || rec.frames.length === 0) return;

    const totalTicks = Math.round(dur * 60);
    const cursorTick = Math.min(rec.frames.length - 1, Math.max(0, Math.round(clampedT * 60)));

    // Render sneak spans + ping/holo/gadget ticks
    let sneakStart = -1;
    let hasPingNear = false;
    let hasHoloNear = false;

    for (let i = 0; i < rec.frames.length; i++) {
      const f = rec.frames[i];
      if (f.crouching && sneakStart === -1) {
        sneakStart = i;
      } else if ((!f.crouching || i === rec.frames.length - 1) && sneakStart !== -1) {
        const endIdx = f.crouching ? i : i - 1;
        const leftPct = (sneakStart / totalTicks) * 100;
        const widthPct = Math.max(0.6, ((endIdx - sneakStart + 1) / totalTicks) * 100);
        const span = document.createElement('div');
        span.className = 'ge-marker-sneak';
        span.style.left = `${leftPct}%`;
        span.style.width = `${widthPct}%`;
        this.geMarkers.appendChild(span);
        sneakStart = -1;
      }

      if (f.pinged) {
        const tick = document.createElement('div');
        tick.className = 'ge-marker-tick ping';
        tick.style.left = `${(i / totalTicks) * 100}%`;
        tick.title = `Decoy Ping @ ${(i / 60).toFixed(1)}s`;
        this.geMarkers.appendChild(tick);
        if (Math.abs(i - cursorTick) <= 22) hasPingNear = true;
      }

      if (f.holoDeployed) {
        const tick = document.createElement('div');
        tick.className = 'ge-marker-tick holo';
        tick.style.left = `${(i / totalTicks) * 100}%`;
        tick.title = `Hologram Decoy @ ${(i / 60).toFixed(1)}s`;
        this.geMarkers.appendChild(tick);
        if (Math.abs(i - cursorTick) <= 22) hasHoloNear = true;
      }

      if (f.empDeployed) {
        const tick = document.createElement('div');
        tick.className = 'ge-marker-tick emp';
        tick.style.left = `${(i / totalTicks) * 100}%`;
        tick.title = `EMP Sticky Mine @ ${(i / 60).toFixed(1)}s`;
        this.geMarkers.appendChild(tick);
      }

      if (f.smokeDeployed) {
        const tick = document.createElement('div');
        tick.className = 'ge-marker-tick smoke';
        tick.style.left = `${(i / totalTicks) * 100}%`;
        tick.title = `Decoy Smoke Bomb @ ${(i / 60).toFixed(1)}s`;
        this.geMarkers.appendChild(tick);
      }

      if (f.cutterUsed) {
        const tick = document.createElement('div');
        tick.className = 'ge-marker-tick cutter';
        tick.style.left = `${(i / totalTicks) * 100}%`;
        tick.title = `Glass-Cutter Laser @ ${(i / 60).toFixed(1)}s`;
        this.geMarkers.appendChild(tick);
      }

      if (f.hackerUsed) {
        const tick = document.createElement('div');
        tick.className = 'ge-marker-tick hacker';
        tick.style.left = `${(i / totalTicks) * 100}%`;
        tick.title = `Camera Hacker Tool @ ${(i / 60).toFixed(1)}s`;
        this.geMarkers.appendChild(tick);
      }
    }

    const curFrame = rec.frames[cursorTick];
    this.geActSneak.classList.toggle('sneak-on', Boolean(curFrame?.crouching));
    this.geActSneak.textContent = curFrame?.crouching ? 'SNEAK: ON' : 'SNEAK: OFF';
    this.geActPing.classList.toggle('active', hasPingNear);
    this.geActPing.textContent = hasPingNear ? 'PING: REMOVE' : '+ PING';
    if (zeroGadgetsLocked) {
      this.geActHolo.classList.remove('holo-on');
      this.geActHolo.textContent = 'HOLO: LOCKED';
      this.geActHolo.style.opacity = '0.45';
    } else {
      this.geActHolo.classList.toggle('holo-on', hasHoloNear);
      this.geActHolo.textContent = hasHoloNear ? 'HOLO: REMOVE' : '+ HOLO';
      this.geActHolo.style.opacity = '1';
    }
  }

  public showVictory(
    level: LevelDef,
    loopsUsed: number,
    clearTimeSec: number,
    isNewBest: boolean,
    save: SaveData,
    endlessInfo?: { streak: number; bestStreak: number },
    unlockedNames?: string[],
    isCustomFloor = false,
    masterInfo?: MasterVictoryInfo,
    laserVaultDifficulty: LaserVaultDifficulty = 'standard',
    vaultInfo?: { depth: number; streak: number; bestDepth: number }
  ): void {
    this.lastSaveRef = save;
    this.hudLayer.style.display = 'none';
    this.ghostEditorOverlay.classList.add('hidden');
    this.levelEditorOverlay.classList.add('hidden');
    this.titleOverlay.classList.add('hidden');
    this.recordsOverlay.classList.add('hidden');
    this.customizeOverlay.classList.add('hidden');
    this.coopOverlay.classList.add('hidden');
    this.communityOverlay.classList.add('hidden');
    this.masterOverlay.classList.add('hidden');
    this.victoryOverlay.classList.remove('hidden');

    const isVaultHeist = Boolean(vaultInfo);
    const isEndless = Boolean(endlessInfo);
    const isMaster = Boolean(masterInfo && masterInfo.activeCount > 0);
    const isCommunity = isCustomFloor && level.code === 'COMM';
    const isLvVariant =
      !isCustomFloor && !isEndless && !isVaultHeist && level.index === LASER_VAULT_INDEX && laserVaultDifficulty !== 'standard';
    const lvTag = laserVaultDifficulty.toUpperCase();

    this.vicEyebrow.textContent = isMaster
      ? `MASTER HEIST CLEARED • ${masterInfo!.tierLabel} (${masterInfo!.multiplier.toFixed(2)}×)`
      : isLvVariant
      ? `LASER VAULT • ${lvTag} VARIANT CLEARED`
      : isCommunity
      ? 'COMMUNITY FLOOR CLEARED'
      : isCustomFloor
      ? 'CUSTOM FLOOR VERIFIED'
      : isVaultHeist
      ? `VAULT HEIST • DEPTH ${vaultInfo!.depth} BREACHED (STREAK ${vaultInfo!.streak} • BEST DEPTH ${vaultInfo!.bestDepth})`
      : isEndless
      ? `ENDLESS HEIST • STREAK ${endlessInfo!.streak} (BEST ${endlessInfo!.bestStreak})`
      : 'EXTRACTION COMPLETE';
    this.vicTitle.textContent = `${level.code}: ${level.name}`;
    this.vicLoops.textContent = `${loopsUsed}`;
    this.vicPar.textContent = `${level.parLoops}`;
    this.vicTime.textContent = `${clearTimeSec.toFixed(1)}s`;

    if (isMaster && masterInfo) {
      this.vicMasterBanner.classList.remove('hidden');
      this.vicMasterTitle.textContent = `${masterInfo.tierLabel} • ${masterInfo.multiplier.toFixed(2)}× MULTIPLIER • ${masterInfo.score.toLocaleString()} PTS`;
      const badges: string[] = [];
      if (masterInfo.modifiers.zeroGadgets) badges.push('<span class="master-hud-pill">ZERO GADGETS</span>');
      if (masterInfo.modifiers.tightLoop) badges.push('<span class="master-hud-pill">TIGHT 10s LOOP</span>');
      if (masterInfo.modifiers.doubleGuardSpeed) badges.push('<span class="master-hud-pill">2× GUARD SPEED</span>');
      this.vicMasterMods.innerHTML = badges.join('');
    } else if (isLvVariant) {
      this.vicMasterBanner.classList.remove('hidden');
      this.vicMasterTitle.textContent = `LASER VAULT • ${lvTag} VARIANT`;
      this.vicMasterMods.innerHTML = `<span class="lv-variant-pill ${laserVaultDifficulty}">${lvTag} DIFFICULTY</span>`;
    } else {
      this.vicMasterBanner.classList.add('hidden');
      this.vicMasterMods.innerHTML = '';
    }

    const hasUnlock = unlockedNames && unlockedNames.length > 0;
    if (hasUnlock) {
      this.vicNewBest.textContent = `NEW UNLOCK: ${unlockedNames![0]}`;
      this.vicNewBest.classList.remove('hidden');
    } else if (isNewBest && !isCustomFloor) {
      this.vicNewBest.textContent = isVaultHeist
        ? `NEW BEST VAULT DEPTH: DEPTH ${vaultInfo!.bestDepth}`
        : isEndless
        ? 'NEW BEST ENDLESS STREAK'
        : isLvVariant
        ? `NEW ${lvTag} PERSONAL BEST`
        : 'NEW PERSONAL BEST';
      this.vicNewBest.classList.remove('hidden');
    } else {
      this.vicNewBest.classList.add('hidden');
    }

    const rank = computeHeistRank(loopsUsed, level.parLoops);
    let msg = isCustomFloor
      ? 'Custom museum floor cleared! Jump back into the Level Editor or Community Hub.'
      : isVaultHeist
      ? `Vault Depth ${vaultInfo!.depth} breached! Descend to Depth ${vaultInfo!.depth + 1} for denser security grids.`
      : isEndless
      ? `Procedural vault breached! Push deeper to extend your Endless streak (${endlessInfo!.streak}).`
      : 'Heist succeeded. Try fewer loops for a Quantum Legend S-Rank.';
    let rankColor = '#a78bfa';
    if (rank === 'S') {
      msg = isMaster
        ? `Master-tier S-Rank synchronization! Earned ${masterInfo!.score.toLocaleString()} pts at ${masterInfo!.multiplier.toFixed(2)}×.`
        : isCustomFloor
        ? 'Flawless S-Rank clear on this custom museum floor!'
        : isVaultHeist
        ? `Flawless Vault sync! Ready to breach Vault Depth ${vaultInfo!.depth + 1}.`
        : isEndless
        ? `Flawless procedural sync! Ready for Endless Floor ${endlessInfo!.streak + 1}.`
        : 'Flawless synchronization across all timelines!';
      rankColor = '#fbbf24';
    } else if (rank === 'A') {
      msg = isMaster
        ? `Sharp Master Heist clear! Earned ${masterInfo!.score.toLocaleString()} pts (${masterInfo!.multiplier.toFixed(2)}×).`
        : isCustomFloor
        ? 'Clean custom floor extraction! Return to the Editor or Community Hub.'
        : isVaultHeist
        ? `Sharp vault extraction! Depth ${vaultInfo!.depth} cleared (Best: Depth ${vaultInfo!.bestDepth}).`
        : isEndless
        ? `Sharp execution! Endless Streak: ${endlessInfo!.streak} (Best: ${endlessInfo!.bestStreak}).`
        : 'Sharp execution with minimal temporal footprint.';
      rankColor = '#22d3ee';
    } else if (isMaster && masterInfo) {
      msg = `Master Heist survived! Earned ${masterInfo.score.toLocaleString()} pts (${masterInfo.multiplier.toFixed(2)}×).`;
    }

    if (isMaster && masterInfo) {
      this.vicRankLabel.textContent = 'MASTER RANK';
      this.vicRank.textContent = masterInfo.activeCount === 3 && rank === 'S' ? 'M-S+' : `M-${rank}`;
      this.vicRank.style.color = masterInfo.activeCount === 3 && rank === 'S' ? '#fb7185' : rankColor;
    } else {
      this.vicRankLabel.textContent = 'RANK';
      this.vicRank.textContent = rank;
      this.vicRank.style.color = rankColor;
    }
    this.vicMsg.textContent = msg;

    this.btnVicEditor.classList.toggle('hidden', !isCustomFloor);
    this.btnVicHub.classList.toggle('hidden', !isCommunity);
    if (isCustomFloor) {
      this.btnVicNext.textContent = 'MAIN MENU';
    } else if (isVaultHeist) {
      this.btnVicNext.textContent = `NEXT VAULT (DEPTH ${vaultInfo!.depth + 1})`;
    } else if (isEndless) {
      this.btnVicNext.textContent = 'NEXT ENDLESS FLOOR';
    } else {
      const hasNext = level.index < LEVELS.length - 1;
      this.btnVicNext.textContent = hasNext ? 'NEXT FLOOR' : 'ALL FLOORS';
    }
  }

  public updateHud(state: GameStateSnapshot, parLoops: number, recordings: GhostRecording[] = []): void {
    const isLvVariant =
      !state.isCustomLevel &&
      !state.isEndless &&
      !state.isVaultHeist &&
      state.levelIndex === LASER_VAULT_INDEX &&
      state.laserVaultDifficulty !== 'standard';
    if (state.isCustomLevel) {
      this.hudLevelTag.textContent = `CUSTOM FLOOR // PAR ${parLoops} LOOPS`;
    } else if (state.isVaultHeist) {
      this.hudLevelTag.textContent = `${state.levelCode} // STREAK ${state.vaultStreak} • BEST DEPTH ${state.bestVaultDepth}`;
    } else if (state.isEndless) {
      this.hudLevelTag.textContent = `${state.levelCode} // STREAK ${state.endlessStreak} • BEST ${state.bestEndlessStreak}`;
    } else if (state.masterModeActive) {
      this.hudLevelTag.textContent = `MASTER ${state.levelCode}/${LEVELS.length} // ${state.masterMultiplier.toFixed(2)}×`;
    } else if (isLvVariant) {
      this.hudLevelTag.textContent = `${state.levelCode}/${LEVELS.length} // ${state.laserVaultDifficulty.toUpperCase()} • PAR ${parLoops} LOOPS`;
    } else {
      this.hudLevelTag.textContent = `${state.levelCode}/${LEVELS.length} // PAR ${parLoops} LOOPS`;
    }
    this.hudLevelName.textContent = state.levelName;

    this.objDiamond.textContent = state.diamondGrabbed ? 'DIAMOND: SECURED' : 'DIAMOND: VAULT';
    this.objDiamond.classList.toggle('done', state.diamondGrabbed);

    this.objExit.textContent = `EXIT: ${state.agentsInExit}/${state.totalAgents}`;
    this.objExit.classList.toggle('done', state.agentsInExit === state.totalAgents && state.diamondGrabbed);

    if (state.terminalCount > 0) {
      this.objTerminals.style.display = '';
      this.objTerminals.textContent = `TERMS: ${state.hackedTerminalCount}/${state.terminalCount}`;
      this.objTerminals.classList.toggle('done', state.hackedTerminalCount === state.terminalCount);
    } else {
      this.objTerminals.style.display = 'none';
    }

    // Active Master Heist & Laser Vault difficulty variant badges in HUD
    const masterKey =
      (state.masterModeActive
        ? `1:${state.masterModifiers.zeroGadgets ? 1 : 0}:${state.masterModifiers.tightLoop ? 1 : 0}:${state.masterModifiers.doubleGuardSpeed ? 1 : 0}:${state.masterMultiplier.toFixed(2)}`
        : '0') + `|lv:${isLvVariant ? state.laserVaultDifficulty : 'std'}`;
    if (masterKey !== this.lastMasterStripKey) {
      this.lastMasterStripKey = masterKey;
      const pills: string[] = [];
      if (isLvVariant) {
        pills.push(
          `<span class="lv-variant-pill ${state.laserVaultDifficulty}">${state.laserVaultDifficulty.toUpperCase()} VARIANT</span>`
        );
      }
      if (state.masterModeActive) {
        pills.push(`<span class="master-hud-pill tier">MASTER ${state.masterMultiplier.toFixed(2)}×</span>`);
        if (state.masterModifiers.zeroGadgets) pills.push('<span class="master-hud-pill">NO GADGETS</span>');
        if (state.masterModifiers.tightLoop) pills.push('<span class="master-hud-pill">10s LOOP</span>');
        if (state.masterModifiers.doubleGuardSpeed) pills.push('<span class="master-hud-pill">2× GUARDS</span>');
      }
      if (pills.length > 0) {
        this.hudMasterStrip.innerHTML = pills.join('');
        this.hudMasterStrip.classList.remove('hidden');
      } else {
        this.hudMasterStrip.innerHTML = '';
        this.hudMasterStrip.classList.add('hidden');
      }
    }

    this.hudLoopNum.textContent = state.recordingCoopGhost
      ? `CO-OP REC`
      : `LOOP ${state.loopNumber}`;
    this.hudTimer.textContent = `${Math.max(0, state.timeRemaining).toFixed(1)}s`;
    const urgentThreshold = state.loopDuration <= 10.5 ? 3.5 : 5.0;
    this.hudTimer.classList.toggle('urgent', state.timeRemaining <= urgentThreshold);

    const loopDur = Math.max(1, state.loopDuration || 20);
    const pct = Math.max(0, Math.min(100, (state.timeRemaining / loopDur) * 100));
    this.hudTimerBar.style.width = `${pct}%`;

    // Co-Op Recording Banner
    if (state.recordingCoopGhost) {
      this.coopRecordingBanner.textContent = `★ RECORDING CO-OP GHOST: ${state.recordingCoopName} — PRESS [R] TO LOCK IN`;
      this.coopRecordingBanner.classList.remove('hidden');
    } else {
      this.coopRecordingBanner.classList.add('hidden');
    }

    // Update ghost chips when roster signature changes (clickable to jump straight into Ghost Editor)
    const rosterKey =
      recordings.map((r, i) => `${i}:${r.id}:${r.isCoop ? r.coopName : 'L'}:${r.colorCss}`).join('|') +
      `|${state.recordingCoopGhost ? state.recordingCoopName : 'YOU'}`;
    if (rosterKey !== this.lastRosterKey) {
      this.lastRosterKey = rosterKey;
      this.hudGhostRoster.innerHTML = '';
      recordings.forEach((rec, i) => {
        const pal = GHOST_PALETTE[i % GHOST_PALETTE.length];
        const chip = document.createElement('span');
        chip.className = 'ghost-chip editable' + (rec.isCoop ? ' coop-chip' : '');
        chip.style.color = rec.colorCss || pal.css;
        chip.textContent = rec.isCoop ? `★ ${rec.coopName ?? 'ALLY'}` : `G${i + 1}`;
        chip.title = rec.isCoop
          ? `Co-Op Ally (${rec.coopName ?? 'ALLY'}) — Click to inspect in Ghost Editor`
          : `Click to edit Ghost ${i + 1} path & actions`;
        const ghostIdx = i;
        chip.addEventListener('click', () => this.handlers.onOpenGhostEditor(ghostIdx));
        this.hudGhostRoster.appendChild(chip);
      });
      const liveChip = document.createElement('span');
      liveChip.className = 'ghost-chip';
      liveChip.style.color = state.recordingCoopGhost ? '#fbbf24' : '#f8fafc';
      liveChip.textContent = state.recordingCoopGhost ? `REC:${state.recordingCoopName}` : 'YOU';
      this.hudGhostRoster.appendChild(liveChip);
    }

    this.btnUndo.style.opacity = state.ghostCount > 0 ? '1' : '0.45';
    this.btnGhostEditor.style.opacity = state.ghostCount > 0 ? '1' : '0.45';
    this.btnGhostEditor.classList.toggle('active-toggle', state.ghostEditorOpen);
    this.btnCoop.textContent =
      state.coopGhostCount > 0 ? `CO-OP [C] • ${state.coopGhostCount}` : 'CO-OP [C]';

    const zeroGadgets = state.masterModeActive && state.masterModifiers.zeroGadgets;

    // High-Tech Thief Gadget buttons (show equipped gadgets, or all 3 in Custom Floor test mode)
    const showEmp = state.isCustomLevel || state.equippedGadgets.includes('emp_mine');
    const showSmoke = state.isCustomLevel || state.equippedGadgets.includes('smoke_bomb');
    const showCutter = state.isCustomLevel || state.equippedGadgets.includes('glass_cutter');
    const showHacker = state.isCustomLevel || state.equippedGadgets.includes('hacker_tool');

    this.btnEmp.classList.toggle('hidden', !showEmp);
    if (showEmp) {
      this.btnEmp.classList.toggle('locked-gadget', zeroGadgets);
      if (zeroGadgets) {
        this.btnEmp.textContent = 'EMP • LOCKED';
        this.btnEmp.classList.remove('cooldown', 'depleted');
      } else {
        const cd = state.empCooldown > 0.05;
        const dep = state.empCharges <= 0 && !cd;
        this.btnEmp.textContent = cd
          ? `EMP [1] • ${state.empCooldown.toFixed(1)}s`
          : `EMP [1] • ${state.empCharges}/${state.empMaxCharges}`;
        this.btnEmp.classList.toggle('cooldown', cd);
        this.btnEmp.classList.toggle('depleted', dep);
      }
    }

    this.btnSmoke.classList.toggle('hidden', !showSmoke);
    if (showSmoke) {
      this.btnSmoke.classList.toggle('locked-gadget', zeroGadgets);
      if (zeroGadgets) {
        this.btnSmoke.textContent = 'SMOKE • LOCKED';
        this.btnSmoke.classList.remove('cooldown', 'depleted');
      } else {
        const cd = state.smokeCooldown > 0.05;
        const dep = state.smokeCharges <= 0 && !cd;
        this.btnSmoke.textContent = cd
          ? `SMOKE [2] • ${state.smokeCooldown.toFixed(1)}s`
          : `SMOKE [2] • ${state.smokeCharges}/${state.smokeMaxCharges}`;
        this.btnSmoke.classList.toggle('cooldown', cd);
        this.btnSmoke.classList.toggle('depleted', dep);
      }
    }

    this.btnCutter.classList.toggle('hidden', !showCutter);
    if (showCutter) {
      this.btnCutter.classList.toggle('locked-gadget', zeroGadgets);
      if (zeroGadgets) {
        this.btnCutter.textContent = 'CUT • LOCKED';
        this.btnCutter.classList.remove('cooldown', 'depleted');
      } else {
        const cd = state.cutterCooldown > 0.05;
        const dep = state.cutterCharges <= 0 && !cd;
        this.btnCutter.textContent = cd
          ? `CUT [3] • ${state.cutterCooldown.toFixed(1)}s`
          : `CUT [3] • ${state.cutterCharges}/${state.cutterMaxCharges}`;
        this.btnCutter.classList.toggle('cooldown', cd);
        this.btnCutter.classList.toggle('depleted', dep);
      }
    }

    this.btnHacker.classList.toggle('hidden', !showHacker);
    if (showHacker) {
      this.btnHacker.classList.toggle('locked-gadget', zeroGadgets);
      if (zeroGadgets) {
        this.btnHacker.textContent = 'HACK • LOCKED';
        this.btnHacker.classList.remove('cooldown', 'depleted');
      } else {
        const cd = state.hackerCooldown > 0.05;
        const dep = state.hackerCharges <= 0 && !cd;
        this.btnHacker.textContent = cd
          ? `HACK [4] • ${state.hackerCooldown.toFixed(1)}s`
          : `HACK [4] • ${state.hackerCharges}/${state.hackerMaxCharges}`;
        this.btnHacker.classList.toggle('cooldown', cd);
        this.btnHacker.classList.toggle('depleted', dep);
      }
    }

    const showCloneDecoy = state.isCustomLevel || state.equippedCloneGadgets.includes('clone_decoy');
    const showTripwire = state.isCustomLevel || state.equippedCloneGadgets.includes('clone_tripwire');

    this.btnCloneDecoy.classList.toggle('hidden', !showCloneDecoy);
    if (showCloneDecoy) {
      this.btnCloneDecoy.classList.toggle('locked-gadget', zeroGadgets);
      this.btnCloneDecoy.textContent = zeroGadgets ? 'DECOY • LOCKED' : 'DECOY [5]';
    }

    this.btnTripwire.classList.toggle('hidden', !showTripwire);
    if (showTripwire) {
      this.btnTripwire.classList.toggle('locked-gadget', zeroGadgets);
      if (zeroGadgets) {
        this.btnTripwire.textContent = 'WIRE • LOCKED';
        this.btnTripwire.classList.remove('cooldown', 'depleted');
      } else {
        const cd = state.tripwireCooldown > 0.05;
        const dep = state.tripwireCharges <= 0 && !cd;
        this.btnTripwire.textContent = cd
          ? `WIRE [6] • ${state.tripwireCooldown.toFixed(1)}s`
          : `WIRE [6] • ${state.tripwireCharges}/${state.tripwireMaxCharges}`;
        this.btnTripwire.classList.toggle('cooldown', cd);
        this.btnTripwire.classList.toggle('depleted', dep);
      }
    }

    // Hologram Decoy charge / cooldown readout
    this.btnHolo.classList.toggle('locked-gadget', zeroGadgets);
    if (zeroGadgets) {
      this.btnHolo.textContent = 'HOLO • LOCKED';
      this.btnHolo.classList.remove('cooldown', 'depleted');
    } else {
      const isDepleted = state.hologramCharges <= 0 && state.hologramCooldown <= 0;
      const onCooldown = state.hologramCooldown > 0.05;
      if (onCooldown) {
        this.btnHolo.textContent = `HOLO [Q] • ${state.hologramCooldown.toFixed(1)}s`;
      } else {
        this.btnHolo.textContent = `HOLO [Q] • ${state.hologramCharges}/${state.hologramMaxCharges}`;
      }
      this.btnHolo.classList.toggle('cooldown', onCooldown);
      this.btnHolo.classList.toggle('depleted', isDepleted);
    }

    // Adaptive stealth synth visual tension glow when guards/lasers are close
    const synthActive = this.btnPulse.classList.contains('active-toggle');
    this.btnPulse.classList.toggle('danger-high', synthActive && state.dangerLevel >= 0.45);
  }

  public showToast(message: string, kind: 'info' | 'alert' | 'success' = 'info'): void {
    this.hudToast.textContent = message;
    this.hudToast.classList.remove('alert', 'success');
    if (kind === 'alert') this.hudToast.classList.add('alert');
    if (kind === 'success') this.hudToast.classList.add('success');
    this.hudToast.classList.add('show');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.hudToast.classList.remove('show');
    }, 1800);
  }

  public flashRewind(): void {
    this.vfxRewind.style.opacity = '0.52';
    window.setTimeout(() => {
      this.vfxRewind.style.opacity = '0';
    }, 220);
  }

  public flashAlarm(): void {
    this.vfxAlarm.style.opacity = '1';
    window.setTimeout(() => {
      this.vfxAlarm.style.opacity = '0';
    }, 340);
  }

  public setHeartbeatVignette(intensity: number): void {
    if (!this.vfxHeartbeat) return;
    const op = Math.max(0, Math.min(0.85, intensity));
    this.vfxHeartbeat.style.opacity = op > 0.01 ? op.toFixed(3) : '0';
  }

  public updateJoystick(visible: boolean, originX: number, originY: number, dx: number, dy: number): void {
    if (!visible) {
      this.joystickBase.classList.remove('visible');
      return;
    }
    this.joystickBase.classList.add('visible');
    this.joystickBase.style.left = `${originX}px`;
    this.joystickBase.style.top = `${originY}px`;
    this.joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
}

