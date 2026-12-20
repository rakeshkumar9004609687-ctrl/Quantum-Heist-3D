import { LevelDef, SaveData } from './types';

const MAX_SAVE_BYTES = 3 * 1024 * 1024;
const INTERSTITIAL_COOLDOWN_MS = 90_000;
const HEALTH_LOG_COOLDOWN_MS = 5_000;

export const REWARD_ID_GADGET_RECHARGE = 'quantum-heist-gadget-recharge-v1';

export interface PlayablesCloudEnvelope {
  v: 1;
  save?: unknown;
  customLevels?: unknown;
  community?: unknown;
  masterLeaderboard?: unknown;
}

export type CloudSlotKey = keyof Omit<PlayablesCloudEnvelope, 'v'>;

let firstFrameSent = false;
let gameReadySent = false;
let healthHandlersInstalled = false;
let lastHealthErrorMs = 0;
let lastHealthWarnMs = 0;
let lastSentScore = -1;
let lastInterstitialMs = 0;
let floorsClearedSinceAd = 0;
let activeLanguageTag = 'en';

let cloudLoaded = false;
let cloudLoadPromise: Promise<PlayablesCloudEnvelope | null> | null = null;
let cloudEnvelope: PlayablesCloudEnvelope = { v: 1 };
let cloudDirty = false;
let saveDebounceTimer: number | null = null;
let saveInFlight: Promise<void> | null = null;

function getYTGame(): typeof ytgame | undefined {
  return typeof ytgame !== 'undefined' ? ytgame : undefined;
}

export function isPlayablesSdkLoaded(): boolean {
  return getYTGame() !== undefined;
}

export function isInPlayablesEnv(): boolean {
  const sdk = getYTGame();
  return Boolean(sdk && sdk.IN_PLAYABLES_ENV);
}

export function notifyFirstFrameReady(): void {
  if (firstFrameSent) return;
  firstFrameSent = true;
  const sdk = getYTGame();
  if (!sdk?.game?.firstFrameReady) return;
  try {
    sdk.game.firstFrameReady();
  } catch {
    // Ignore SDK errors during bootstrap
  }
}

export function notifyGameReady(): void {
  if (gameReadySent) return;
  if (!firstFrameSent) {
    notifyFirstFrameReady();
  }
  gameReadySent = true;
  const sdk = getYTGame();
  if (!sdk?.game?.gameReady) return;
  try {
    sdk.game.gameReady();
  } catch {
    // Ignore SDK errors during bootstrap
  }
}

export function getSystemAudioEnabled(): boolean {
  const sdk = getYTGame();
  if (!sdk?.IN_PLAYABLES_ENV || !sdk.system?.isAudioEnabled) return true;
  try {
    return Boolean(sdk.system.isAudioEnabled());
  } catch {
    return true;
  }
}

export function subscribeAudioEnabledChange(callback: (enabled: boolean) => void): () => void {
  const sdk = getYTGame();
  if (!sdk?.system?.onAudioEnabledChange) return () => {};
  try {
    return sdk.system.onAudioEnabledChange((enabled: boolean) => {
      if (!sdk.IN_PLAYABLES_ENV) return;
      callback(Boolean(enabled));
    });
  } catch {
    return () => {};
  }
}

export function subscribePlayablesPause(callback: () => void): () => void {
  const sdk = getYTGame();
  if (!sdk?.system?.onPause) return () => {};
  try {
    return sdk.system.onPause(() => {
      callback();
    });
  } catch {
    return () => {};
  }
}

export function subscribePlayablesResume(callback: () => void): () => void {
  const sdk = getYTGame();
  if (!sdk?.system?.onResume) return () => {};
  try {
    return sdk.system.onResume(() => {
      callback();
    });
  } catch {
    return () => {};
  }
}

/**
 * Fetches current YouTube user locale (never persisted in cloud save).
 */
export async function initPlayablesLanguage(): Promise<string> {
  const sdk = getYTGame();
  if (!sdk?.system?.getLanguage) return activeLanguageTag;
  try {
    const tag = await sdk.system.getLanguage();
    if (typeof tag === 'string' && tag.trim().length > 0) {
      activeLanguageTag = tag.trim();
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.lang = activeLanguageTag;
      }
    }
  } catch {
    // Keep default locale tag on local/no-op environments
  }
  return activeLanguageTag;
}

export function getPlayablesLanguage(): string {
  return activeLanguageTag;
}

export function logPlayablesError(): void {
  const now = Date.now();
  if (now - lastHealthErrorMs < HEALTH_LOG_COOLDOWN_MS) return;
  lastHealthErrorMs = now;
  const sdk = getYTGame();
  if (!sdk?.health?.logError) return;
  try {
    sdk.health.logError();
  } catch {
    // Ignore health logging errors
  }
}

export function logPlayablesWarning(): void {
  const now = Date.now();
  if (now - lastHealthWarnMs < HEALTH_LOG_COOLDOWN_MS) return;
  lastHealthWarnMs = now;
  const sdk = getYTGame();
  if (!sdk?.health?.logWarning) return;
  try {
    sdk.health.logWarning();
  } catch {
    // Ignore health logging errors
  }
}

export function installGlobalPlayablesHealthHandlers(): void {
  if (healthHandlersInstalled || typeof window === 'undefined') return;
  healthHandlersInstalled = true;
  window.addEventListener('error', () => {
    logPlayablesError();
  });
  window.addEventListener('unhandledrejection', () => {
    logPlayablesWarning();
  });
}

function toWellFormedString(str: string): string {
  const maybe = str as unknown as { toWellFormed?: () => string; isWellFormed?: () => boolean };
  if (typeof maybe.isWellFormed === 'function' && maybe.isWellFormed()) {
    return str;
  }
  if (typeof maybe.toWellFormed === 'function') {
    return maybe.toWellFormed();
  }
  return str.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
}

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length * 2;
}

function parseCloudPayload(rawText: string): PlayablesCloudEnvelope | null {
  if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
    return null;
  }
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.v === 1) {
      return {
        v: 1,
        save: obj.save,
        customLevels: obj.customLevels,
        community: obj.community,
        masterLeaderboard: obj.masterLeaderboard,
      };
    }
    // Support legacy raw SaveData object if ever stored directly
    if ('schemaVersion' in obj || 'currentLevel' in obj || 'unlockedLevel' in obj) {
      return { v: 1, save: obj };
    }
    return null;
  } catch {
    return null;
  }
}

export async function initPlayablesCloudStore(): Promise<PlayablesCloudEnvelope | null> {
  if (cloudLoaded) return cloudEnvelope;
  if (cloudLoadPromise) return cloudLoadPromise;

  cloudLoadPromise = (async () => {
    const sdk = getYTGame();
    if (!sdk?.IN_PLAYABLES_ENV || !sdk.game?.loadData) {
      cloudLoaded = true;
      return null;
    }
    try {
      const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(''), 2500));
      const raw = await Promise.race([sdk.game.loadData(), timeout]);
      const parsed = parseCloudPayload(raw);
      if (parsed) {
        cloudEnvelope = {
          v: 1,
          save: parsed.save ?? cloudEnvelope.save,
          customLevels: parsed.customLevels ?? cloudEnvelope.customLevels,
          community: parsed.community ?? cloudEnvelope.community,
          masterLeaderboard: parsed.masterLeaderboard ?? cloudEnvelope.masterLeaderboard,
        };
      }
      cloudLoaded = true;
      return cloudEnvelope;
    } catch {
      logPlayablesWarning();
      cloudLoaded = true;
      return null;
    }
  })();

  return cloudLoadPromise;
}

export async function getPlayablesCloudSlot(key: CloudSlotKey): Promise<unknown | undefined> {
  if (!isInPlayablesEnv()) return undefined;
  const env = await initPlayablesCloudStore();
  return env ? env[key] : undefined;
}

function serializeEnvelopeForCloud(): string | null {
  let payload = toWellFormedString(JSON.stringify(cloudEnvelope));
  if (utf8ByteLength(payload) <= MAX_SAVE_BYTES) {
    return payload;
  }
  // If custom levels or leaderboard ever bloat near 3 MiB, trim optional large arrays safely
  const trimmed: PlayablesCloudEnvelope = {
    v: 1,
    save: cloudEnvelope.save,
    masterLeaderboard: cloudEnvelope.masterLeaderboard,
    community: cloudEnvelope.community,
    customLevels: Array.isArray(cloudEnvelope.customLevels)
      ? cloudEnvelope.customLevels.slice(0, 8)
      : cloudEnvelope.customLevels,
  };
  payload = toWellFormedString(JSON.stringify(trimmed));
  if (utf8ByteLength(payload) <= MAX_SAVE_BYTES) {
    return payload;
  }
  const minimal: PlayablesCloudEnvelope = {
    v: 1,
    save: cloudEnvelope.save,
  };
  payload = toWellFormedString(JSON.stringify(minimal));
  return utf8ByteLength(payload) <= MAX_SAVE_BYTES ? payload : null;
}

async function performCloudWrite(): Promise<void> {
  const sdk = getYTGame();
  if (!sdk?.IN_PLAYABLES_ENV || !sdk.game?.saveData) return;
  if (!cloudDirty) return;

  const payload = serializeEnvelopeForCloud();
  if (!payload) {
    logPlayablesWarning();
    return;
  }

  cloudDirty = false;
  try {
    await sdk.game.saveData(payload);
  } catch {
    cloudDirty = true;
    logPlayablesWarning();
  }
}

export function setPlayablesCloudSlot(key: CloudSlotKey, value: unknown, immediate = false): void {
  cloudEnvelope = {
    ...cloudEnvelope,
    v: 1,
    [key]: value,
  };
  if (!isInPlayablesEnv()) return;

  cloudDirty = true;
  if (immediate) {
    if (saveDebounceTimer !== null) {
      window.clearTimeout(saveDebounceTimer);
      saveDebounceTimer = null;
    }
    void flushPlayablesCloudSave();
    return;
  }

  if (saveDebounceTimer === null) {
    saveDebounceTimer = window.setTimeout(() => {
      saveDebounceTimer = null;
      void flushPlayablesCloudSave();
    }, 350);
  }
}

export async function flushPlayablesCloudSave(): Promise<void> {
  if (!isInPlayablesEnv()) return;
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  if (saveInFlight) {
    await saveInFlight;
  }
  if (!cloudDirty) return;
  saveInFlight = performCloudWrite().finally(() => {
    saveInFlight = null;
  });
  await saveInFlight;
}

/**
 * Single consistent integer progression score for YouTube Playables leaderboards.
 * Aligns directly with the in-game HEIST SCORE readout.
 */
export function computeHeistScore(save: SaveData, levels: readonly LevelDef[]): number {
  let score = 0;
  for (let i = 0; i < levels.length; i++) {
    const best = save.bestLoops[i];
    if (best === undefined) continue;
    score += 1000;
    const par = levels[i].parLoops;
    if (best <= par) {
      score += 500;
    } else if (best <= par + 1) {
      score += 250;
    }
    const masterMods = save.masterClears?.[i] ?? 0;
    if (masterMods > 0) {
      score += masterMods * 300;
    }
  }
  score += Math.max(0, Math.floor(save.bestEndlessStreak || 0)) * 250;
  score += Math.max(0, Math.floor(save.bestVaultDepth || 0)) * 250;

  return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(score)));
}

export async function sendPlayablesScore(score: number): Promise<void> {
  const sdk = getYTGame();
  if (!sdk?.engagement?.sendScore) return;
  const cleanScore = Math.floor(score);
  if (!Number.isFinite(cleanScore) || cleanScore <= 0 || cleanScore > Number.MAX_SAFE_INTEGER) {
    return;
  }
  if (cleanScore === lastSentScore) return;
  lastSentScore = cleanScore;
  try {
    await sdk.engagement.sendScore({ value: cleanScore });
  } catch {
    logPlayablesWarning();
  }
}

export async function openPlayablesYTContent(
  id: string,
  contentType: 'VIDEO' | 'PLAYABLE' = 'VIDEO'
): Promise<boolean> {
  const sdk = getYTGame();
  if (!sdk?.engagement?.openYTContent || !id) return false;
  try {
    const resolvedType =
      contentType === 'PLAYABLE'
        ? sdk.engagement.ContentType?.PLAYABLE ?? 'PLAYABLE'
        : sdk.engagement.ContentType?.VIDEO ?? 'VIDEO';
    await sdk.engagement.openYTContent({
      id,
      contentType: resolvedType as ytgame.engagement.ContentType,
    });
    return true;
  } catch {
    logPlayablesWarning();
    return false;
  }
}

export function noteFloorClearedForAds(): void {
  floorsClearedSinceAd++;
}

export async function maybeShowInterstitialAd(
  pauseForAd: () => void,
  resumeFromAd: () => void
): Promise<void> {
  const sdk = getYTGame();
  if (!sdk?.IN_PLAYABLES_ENV || !sdk.ads?.requestInterstitialAd) return;

  const now = Date.now();
  if (floorsClearedSinceAd < 2) return;
  if (lastInterstitialMs > 0 && now - lastInterstitialMs < INTERSTITIAL_COOLDOWN_MS) return;

  floorsClearedSinceAd = 0;
  lastInterstitialMs = now;
  pauseForAd();
  try {
    await sdk.ads.requestInterstitialAd();
  } catch {
    logPlayablesWarning();
  } finally {
    resumeFromAd();
  }
}

export async function requestRewardedAd(
  rewardId: string,
  pauseForAd: () => void,
  resumeFromAd: () => void
): Promise<boolean> {
  const sdk = getYTGame();
  if (!sdk?.ads?.requestRewardedAd) return false;

  pauseForAd();
  try {
    const earned = await sdk.ads.requestRewardedAd(rewardId);
    return Boolean(earned);
  } catch {
    logPlayablesWarning();
    return false;
  } finally {
    resumeFromAd();
  }
}
