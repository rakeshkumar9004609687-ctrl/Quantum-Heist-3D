import { GadgetId, GhostRecording, LevelDef, TimelineFrame } from './types';

export const MAX_COOP_GHOSTS = 2;

export const COOP_GHOST_PALETTE = [
  { hex: 0xfbbf24, css: '#fbbf24', name: 'CO-OP GOLD' },
  { hex: 0xf472b6, css: '#f472b6', name: 'CO-OP MAGENTA' },
];

const CODE_PREFIX = 'QH1:';
const SAMPLE_STRIDE = 3; // 60Hz / 3 = 20Hz keyframes (smoothly interpolated back to 60Hz)

const EVT_PING = 1;
const EVT_HOLO = 2;
const EVT_EMP = 3;
const EVT_SMOKE = 4;
const EVT_CUTTER = 5;
const EVT_HACKER = 6;

export interface DecodedCoopGhost {
  name: string;
  levelIndex: number;
  frames: TimelineFrame[];
  durationSec: number;
  actionCount: number;
}

export function sanitizeCallsign(raw: string, fallback = 'ALLY 1'): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 12);
  return cleaned.length > 0 ? cleaned : fallback;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64: string): Uint8Array | null {
  try {
    let norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4 !== 0) norm += '=';
    const bin = atob(norm);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function encodeRotByte(rotY: number, crouching: boolean): number {
  let norm = rotY % (Math.PI * 2);
  if (norm < 0) norm += Math.PI * 2;
  const q = Math.round((norm / (Math.PI * 2)) * 127) & 0x7f;
  return (q << 1) | (crouching ? 1 : 0);
}

function decodeRotByte(byte: number): { rotY: number; crouching: boolean } {
  const crouching = (byte & 1) === 1;
  const q = (byte >> 1) & 0x7f;
  const rotY = (q / 127) * Math.PI * 2;
  return { rotY, crouching };
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

interface PackedEvent {
  tick: number;
  type: number;
  x: number;
  z: number;
  rotY: number;
}

/**
 * Encodes a recorded GhostRecording into a compact, copy-pasteable `QH1:...` code.
 * Downsamples movement to 20Hz (5 bytes/sample) and preserves all gadget/ping actions at exact 60Hz ticks.
 */
export function encodeGhostCode(
  recording: GhostRecording,
  levelIndex: number,
  callsign?: string
): string {
  const frames = recording.frames;
  const totalTicks = Math.min(1200, frames.length);
  const name = sanitizeCallsign(callsign ?? recording.coopName ?? `AGENT ${recording.id}`, 'ALLY 1');
  const nameBytes = new TextEncoder().encode(name).slice(0, 12);

  // Sample every SAMPLE_STRIDE ticks, always including the final frame
  const sampleIndices: number[] = [];
  for (let i = 0; i < totalTicks; i += SAMPLE_STRIDE) {
    sampleIndices.push(i);
  }
  if (totalTicks > 0 && sampleIndices[sampleIndices.length - 1] !== totalTicks - 1) {
    sampleIndices.push(totalTicks - 1);
  }

  // Collect exact action events
  const events: PackedEvent[] = [];
  for (let i = 0; i < totalTicks; i++) {
    const f = frames[i];
    if (f.pinged) {
      events.push({ tick: i, type: EVT_PING, x: f.x, z: f.z, rotY: f.rotY });
    }
    if (f.holoDeployed) {
      events.push({
        tick: i,
        type: EVT_HOLO,
        x: f.holoDeployed.x,
        z: f.holoDeployed.z,
        rotY: f.holoDeployed.rotY,
      });
    }
    if (f.empDeployed) {
      events.push({ tick: i, type: EVT_EMP, x: f.empDeployed.x, z: f.empDeployed.z, rotY: 0 });
    }
    if (f.smokeDeployed) {
      events.push({ tick: i, type: EVT_SMOKE, x: f.smokeDeployed.x, z: f.smokeDeployed.z, rotY: 0 });
    }
    if (f.cutterUsed) {
      events.push({
        tick: i,
        type: EVT_CUTTER,
        x: f.cutterUsed.x,
        z: f.cutterUsed.z,
        rotY: f.cutterUsed.rotY,
      });
    }
    if (f.hackerUsed) {
      events.push({ tick: i, type: EVT_HACKER, x: f.hackerUsed.x, z: f.hackerUsed.z, rotY: 0 });
    }
  }

  // Header: 1(ver) + 1(levelIdx) + 2(totalTicks) + 2(sampleCount) + 2(eventCount) + 1(nameLen) + nameBytes
  const headerSize = 9 + nameBytes.length;
  const sampleBytes = sampleIndices.length * 5;
  const eventBytes = events.length * 8; // 2(tick) + 1(type) + 2(x) + 2(z) + 1(rot)
  const buf = new ArrayBuffer(headerSize + sampleBytes + eventBytes);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  let off = 0;
  view.setUint8(off++, 1); // version 1
  view.setUint8(off++, Math.max(0, Math.min(255, levelIndex)));
  view.setUint16(off, totalTicks, true);
  off += 2;
  view.setUint16(off, sampleIndices.length, true);
  off += 2;
  view.setUint16(off, events.length, true);
  off += 2;
  view.setUint8(off++, nameBytes.length);
  u8.set(nameBytes, off);
  off += nameBytes.length;

  for (const idx of sampleIndices) {
    const f = frames[idx];
    const qx = Math.max(-32000, Math.min(32000, Math.round(f.x * 100)));
    const qz = Math.max(-32000, Math.min(32000, Math.round(f.z * 100)));
    view.setInt16(off, qx, true);
    off += 2;
    view.setInt16(off, qz, true);
    off += 2;
    view.setUint8(off++, encodeRotByte(f.rotY, f.crouching));
  }

  for (const ev of events) {
    view.setUint16(off, ev.tick, true);
    off += 2;
    view.setUint8(off++, ev.type);
    view.setInt16(off, Math.max(-32000, Math.min(32000, Math.round(ev.x * 100))), true);
    off += 2;
    view.setInt16(off, Math.max(-32000, Math.min(32000, Math.round(ev.z * 100))), true);
    off += 2;
    view.setUint8(off++, encodeRotByte(ev.rotY, false));
  }

  return CODE_PREFIX + bytesToBase64Url(u8);
}

/**
 * Decodes a `QH1:...` Ghost Path code back into a full 60Hz `TimelineFrame[]` array,
 * clamping coordinates safely inside the target floor dimensions.
 */
export function decodeGhostCode(
  rawCode: string,
  floorWidth = 36,
  floorDepth = 26
): DecodedCoopGhost | null {
  const trimmed = rawCode.trim().replace(/\s+/g, '');
  if (!trimmed.startsWith(CODE_PREFIX)) return null;
  const bytes = base64UrlToBytes(trimmed.slice(CODE_PREFIX.length));
  if (!bytes || bytes.length < 9) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;
  const version = view.getUint8(off++);
  if (version !== 1) return null;

  const levelIndex = view.getUint8(off++);
  const totalTicks = view.getUint16(off, true);
  off += 2;
  const sampleCount = view.getUint16(off, true);
  off += 2;
  const eventCount = view.getUint16(off, true);
  off += 2;
  const nameLen = view.getUint8(off++);

  if (totalTicks < 2 || totalTicks > 1205 || sampleCount < 1 || sampleCount > 600 || eventCount > 200 || nameLen > 24) {
    return null;
  }
  const expectedLen = 9 + nameLen + sampleCount * 5 + eventCount * 8;
  if (bytes.length < expectedLen) return null;

  const nameRaw = new TextDecoder().decode(bytes.subarray(off, off + nameLen));
  off += nameLen;
  const name = sanitizeCallsign(nameRaw, 'FRIEND');

  const hw = floorWidth / 2 - 0.55;
  const hd = floorDepth / 2 - 0.55;
  const clampX = (v: number) => Math.max(-hw, Math.min(hw, v));
  const clampZ = (v: number) => Math.max(-hd, Math.min(hd, v));

  const samples: { tick: number; x: number; z: number; rotY: number; crouching: boolean }[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const x = clampX(view.getInt16(off, true) / 100);
    off += 2;
    const z = clampZ(view.getInt16(off, true) / 100);
    off += 2;
    const { rotY, crouching } = decodeRotByte(view.getUint8(off++));
    const tick = i === sampleCount - 1 ? totalTicks - 1 : Math.min(totalTicks - 1, i * SAMPLE_STRIDE);
    samples.push({ tick, x, z, rotY, crouching });
  }

  // Reconstruct 60Hz frames via linear interpolation between keyframes
  const frames: TimelineFrame[] = new Array(totalTicks);
  let seg = 0;
  for (let t = 0; t < totalTicks; t++) {
    while (seg < samples.length - 2 && samples[seg + 1].tick < t) {
      seg++;
    }
    const a = samples[seg];
    const b = samples[Math.min(samples.length - 1, seg + 1)];
    const span = Math.max(1, b.tick - a.tick);
    const alpha = a.tick === b.tick ? 0 : Math.max(0, Math.min(1, (t - a.tick) / span));
    const x = a.x + (b.x - a.x) * alpha;
    const z = a.z + (b.z - a.z) * alpha;
    const rotY = lerpAngle(a.rotY, b.rotY, alpha);
    const crouching = alpha < 0.5 ? a.crouching : b.crouching;
    frames[t] = {
      x,
      z,
      rotY,
      speed: 0,
      crouching,
      pinged: false,
      holoDeployed: null,
      empDeployed: null,
      smokeDeployed: null,
      cutterUsed: null,
      hackerUsed: null,
    };
  }

  // Recompute speeds from interpolated positions
  for (let t = 0; t < totalTicks; t++) {
    if (t === 0) {
      frames[t].speed = 0;
    } else {
      const dist = Math.hypot(frames[t].x - frames[t - 1].x, frames[t].z - frames[t - 1].z);
      frames[t].speed = dist * 60;
    }
  }

  // Re-inject action events at exact ticks
  let actionCount = 0;
  for (let i = 0; i < eventCount; i++) {
    const tick = view.getUint16(off, true);
    off += 2;
    const type = view.getUint8(off++);
    const x = clampX(view.getInt16(off, true) / 100);
    off += 2;
    const z = clampZ(view.getInt16(off, true) / 100);
    off += 2;
    const { rotY } = decodeRotByte(view.getUint8(off++));
    if (tick < 0 || tick >= totalTicks) continue;
    const f = frames[tick];
    if (type === EVT_PING) {
      f.pinged = true;
      actionCount++;
    } else if (type === EVT_HOLO) {
      f.holoDeployed = { x, z, rotY };
      actionCount++;
    } else if (type === EVT_EMP) {
      f.empDeployed = { x, z };
      actionCount++;
    } else if (type === EVT_SMOKE) {
      f.smokeDeployed = { x, z };
      actionCount++;
    } else if (type === EVT_CUTTER) {
      f.cutterUsed = { x, z, rotY };
      actionCount++;
    } else if (type === EVT_HACKER) {
      f.hackerUsed = { x, z };
      actionCount++;
    }
  }

  return {
    name,
    levelIndex,
    frames,
    durationSec: Math.round((totalTicks / 60) * 10) / 10,
    actionCount,
  };
}

export function countRecordingActions(rec: GhostRecording): number {
  let count = 0;
  for (const f of rec.frames) {
    if (f.pinged) count++;
    if (f.holoDeployed) count++;
    if (f.empDeployed) count++;
    if (f.smokeDeployed) count++;
    if (f.cutterUsed) count++;
    if (f.hackerUsed) count++;
  }
  return count;
}

export type GhostRoleTag = 'INFILTRATOR' | 'HACKER' | 'DISTRACTION' | 'BREACHER' | 'SUPPORT';

export type GhostTimelineEventKind = 'emp' | 'smoke' | 'cutter' | 'hacker' | 'holo' | 'ping';

export interface GhostTimelineEvent {
  timeSec: number;
  kind: GhostTimelineEventKind;
  label: string;
  colorCss: string;
}

export interface GhostSneakSpan {
  startSec: number;
  endSec: number;
}

export interface GhostRunStats {
  durationSec: number;
  distanceMeters: number;
  actionCount: number;
  totalGadgetsUsed: number;
  gadgetsUsed: {
    emp: number;
    smoke: number;
    cutter: number;
    holo: number;
    ping: number;
  };
  platesTriggered: number;
  terminalsHacked: number;
  sneakPct: number;
  stealthRating: number;
  stealthGrade: 'S' | 'A' | 'B' | 'C';
  loopEfficiency: number;
  timelineEvents: GhostTimelineEvent[];
  sneakSpans: GhostSneakSpan[];
  roleTag: GhostRoleTag;
  roleColor: string;
  roleSummary: string;
}

export interface LoadoutSynergy {
  id: string;
  name: string;
  badge: string;
  bonusText: string;
  requirement: string;
  accentCss: string;
  contributionPct: number;
  active: boolean;
}

export interface ProjectedSuccessEstimate {
  ratePct: number;
  tierLabel: string;
  tierColor: string;
  breakdown: string;
}

export function analyzeGhostRun(rec: GhostRecording, level?: LevelDef | null): GhostRunStats {
  const frames = rec.frames;
  const durationSec = Math.round((frames.length / 60) * 10) / 10;

  let distance = 0;
  let crouchFrames = 0;
  const gadgetsUsed = { emp: 0, smoke: 0, cutter: 0, holo: 0, ping: 0 };
  const timelineEvents: GhostTimelineEvent[] = [];
  const sneakSpans: GhostSneakSpan[] = [];
  let sneakStartTick = -1;

  const platesHit = new Set<string>();
  const terminalDwell = new Map<string, number>();

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const timeSec = Math.round((i / 60) * 10) / 10;
    if (i > 0) {
      distance += Math.hypot(f.x - frames[i - 1].x, f.z - frames[i - 1].z);
    }
    if (f.crouching) {
      crouchFrames++;
      if (sneakStartTick === -1) sneakStartTick = i;
    } else if (sneakStartTick !== -1) {
      sneakSpans.push({ startSec: sneakStartTick / 60, endSec: i / 60 });
      sneakStartTick = -1;
    }

    if (f.empDeployed) {
      gadgetsUsed.emp++;
      timelineEvents.push({ timeSec, kind: 'emp', label: 'EMP', colorCss: '#22d3ee' });
    }
    if (f.smokeDeployed) {
      gadgetsUsed.smoke++;
      timelineEvents.push({ timeSec, kind: 'smoke', label: 'SMOKE', colorCss: '#c084fc' });
    }
    if (f.cutterUsed) {
      gadgetsUsed.cutter++;
      timelineEvents.push({ timeSec, kind: 'cutter', label: 'CUTTER', colorCss: '#fbbf24' });
    }
    if (f.hackerUsed) {
      gadgetsUsed.emp++;
      timelineEvents.push({ timeSec, kind: 'hacker', label: 'HACK', colorCss: '#10b981' });
    }
    if (f.holoDeployed) {
      gadgetsUsed.holo++;
      timelineEvents.push({ timeSec, kind: 'holo', label: 'HOLO', colorCss: '#a78bfa' });
    }
    if (f.pinged) {
      gadgetsUsed.ping++;
      timelineEvents.push({ timeSec, kind: 'ping', label: 'PING', colorCss: '#38bdf8' });
    }

    // Sample every 6 ticks (10Hz) for spatial plate/terminal overlap
    if (level && i % 6 === 0) {
      for (const p of level.plates) {
        if (Math.hypot(f.x - p.x, f.z - p.z) <= p.radius + 0.35) {
          platesHit.add(p.id);
        }
      }
      for (const t of level.terminals ?? []) {
        const rad = t.radius ?? 1.65;
        if (Math.hypot(f.x - t.x, f.z - t.z) <= rad + 0.35) {
          terminalDwell.set(t.id, (terminalDwell.get(t.id) ?? 0) + 0.1);
        }
      }
    }
  }

  if (sneakStartTick !== -1 && frames.length > 0) {
    sneakSpans.push({ startSec: sneakStartTick / 60, endSec: frames.length / 60 });
  }

  let terminalsHacked = 0;
  if (level?.terminals) {
    for (const t of level.terminals) {
      const dwell = terminalDwell.get(t.id) ?? 0;
      if (dwell >= Math.min(0.6, (t.hackDuration ?? 1.2) * 0.5)) {
        terminalsHacked++;
      }
    }
  }

  const platesTriggered = platesHit.size;
  const actionCount =
    gadgetsUsed.emp + gadgetsUsed.smoke + gadgetsUsed.cutter + gadgetsUsed.holo + gadgetsUsed.ping;
  const totalGadgetsUsed = actionCount;
  const sneakPct = frames.length > 0 ? Math.round((crouchFrames / frames.length) * 100) : 0;
  const distanceMeters = Math.round(distance * 10) / 10;

  // Stealth rating (0-100): blends crouch discipline, stealth gadget usage, and clean objective support
  const rawStealth =
    48 +
    Math.min(34, sneakPct * 0.55) +
    Math.min(12, (gadgetsUsed.smoke + gadgetsUsed.holo + gadgetsUsed.emp) * 5) +
    (platesTriggered > 0 || terminalsHacked > 0 ? 6 : 0);
  const stealthRating = Math.max(25, Math.min(99, Math.round(rawStealth)));
  const stealthGrade: 'S' | 'A' | 'B' | 'C' =
    stealthRating >= 88 ? 'S' : stealthRating >= 74 ? 'A' : stealthRating >= 58 ? 'B' : 'C';

  // Loop efficiency (0-100%): how productively the ghost uses the 20s timeline window
  const durationRatio = Math.min(1, durationSec / 18);
  const distanceScore = Math.min(1, distanceMeters / 22);
  const utilityScore = Math.min(1, (actionCount * 0.35 + platesTriggered * 0.45 + terminalsHacked * 0.55));
  const loopEfficiency = Math.max(
    15,
    Math.min(99, Math.round(durationRatio * 36 + distanceScore * 28 + utilityScore * 36))
  );

  let roleTag: GhostRoleTag = 'INFILTRATOR';
  let roleColor = '#22d3ee';
  let roleSummary = 'Agile stealth pathing & objective extraction';

  if (terminalsHacked > 0 || gadgetsUsed.emp > 0) {
    roleTag = 'HACKER';
    roleColor = '#38bdf8';
    roleSummary = 'Disables security grids via terminals & EMP';
  } else if (gadgetsUsed.cutter > 0) {
    roleTag = 'BREACHER';
    roleColor = '#fbbf24';
    roleSummary = 'Slices laser barriers & sealed vault doors';
  } else if (gadgetsUsed.holo > 0 || gadgetsUsed.ping > 0 || gadgetsUsed.smoke > 0) {
    roleTag = 'DISTRACTION';
    roleColor = '#c084fc';
    roleSummary = 'Pulls guard sightlines with holos, smoke & pings';
  } else if (platesTriggered > 0) {
    roleTag = 'SUPPORT';
    roleColor = '#34d399';
    roleSummary = 'Holds pressure plates & coordinates locks';
  }

  return {
    durationSec,
    distanceMeters,
    actionCount,
    totalGadgetsUsed,
    gadgetsUsed,
    platesTriggered,
    terminalsHacked,
    sneakPct,
    stealthRating,
    stealthGrade,
    loopEfficiency,
    timelineEvents,
    sneakSpans,
    roleTag,
    roleColor,
    roleSummary,
  };
}

export function evaluateLoadoutSynergies(
  recordings: GhostRecording[],
  equippedGadgets: GadgetId[],
  level?: LevelDef | null
): LoadoutSynergy[] {
  const statsList = recordings.map((r) => analyzeGhostRun(r, level));

  const hasEmp = equippedGadgets.includes('emp_mine') || statsList.some((s) => s.gadgetsUsed.emp > 0);
  const hasSmoke = equippedGadgets.includes('smoke_bomb') || statsList.some((s) => s.gadgetsUsed.smoke > 0);
  const hasCutter = equippedGadgets.includes('glass_cutter') || statsList.some((s) => s.gadgetsUsed.cutter > 0);
  // Hologram Decoy [Q] is always part of the core thief loadout, and pairs with ally ghosts or smoke
  const hasHoloOrPing =
    statsList.some((s) => s.gadgetsUsed.holo > 0 || s.gadgetsUsed.ping > 0) || recordings.length > 0;
  const hasPlateSupport = statsList.some((s) => s.platesTriggered > 0);
  const hasHacker = statsList.some((s) => s.terminalsHacked > 0 || s.roleTag === 'HACKER');
  const coopCount = recordings.filter((r) => r.isCoop).length;

  return [
    {
      id: 'emp_cutter',
      name: 'GRID BREAKER',
      badge: 'EMP + CUTTER',
      bonusText: '+1.5s Laser & Door Bypass Window',
      requirement: 'Pair EMP Sticky Mine with Glass-Cutter Laser',
      accentCss: '#fbbf24',
      contributionPct: 10,
      active: hasEmp && hasCutter,
    },
    {
      id: 'holo_smoke',
      name: 'PHANTOM VEIL',
      badge: 'HOLO + SMOKE',
      bonusText: '+1.8s Guard Distraction & Smoke Cover',
      requirement: 'Combine Hologram Decoy with Decoy Smoke Bomb',
      accentCss: '#c084fc',
      contributionPct: 9,
      active: hasSmoke && hasHoloOrPing,
    },
    {
      id: 'dual_plate',
      name: 'DUAL-PLATE SYNC',
      badge: 'PLATE LINK',
      bonusText: 'Synchronized Pressure Lock Hold',
      requirement: 'Stage a ghost holding a floor pressure plate',
      accentCss: '#34d399',
      contributionPct: 9,
      active: hasPlateSupport || (coopCount > 0 && (level?.plates.length ?? 0) >= 2),
    },
    {
      id: 'cyber_override',
      name: 'CYBER OVERRIDE',
      badge: 'HACKER + EMP',
      bonusText: '+2.0s Terminal & Camera Blackout',
      requirement: 'Combine EMP Sticky Mine with a Hacker ghost run',
      accentCss: '#22d3ee',
      contributionPct: 10,
      active: hasEmp && hasHacker,
    },
    {
      id: 'coop_sync',
      name: 'QUANTUM SQUAD',
      badge: 'CO-OP LINK',
      bonusText: '+1 Extra Hologram Decoy Charge on Entry',
      requirement: 'Stage at least 1 Co-Op Ally ghost in briefing',
      accentCss: '#f472b6',
      contributionPct: 11,
      active: coopCount >= 1,
    },
  ];
}

export function computeProjectedSuccessRate(
  recordings: GhostRecording[],
  equippedGadgets: GadgetId[],
  synergies: LoadoutSynergy[],
  level?: LevelDef | null
): ProjectedSuccessEstimate {
  const threat = Math.max(1, Math.min(5, level?.difficulty ?? 2));
  const basePct = 56 - (threat - 1) * 6; // 56% on Tier 1 down to 32% on Tier 5

  // Live thief loadout (Hologram Decoy core + equipped gadgets)
  const gearBonus = 4 + equippedGadgets.length * 4;

  // Staged ghosts contribution (weighted by loop efficiency)
  const statsList = recordings.map((r) => analyzeGhostRun(r, level));
  const avgEff =
    statsList.length > 0
      ? statsList.reduce((acc, s) => acc + s.loopEfficiency, 0) / statsList.length
      : 0;
  const ghostBonus =
    recordings.length > 0
      ? Math.min(20, recordings.length * 7 + Math.round(avgEff * 0.06))
      : 0;

  // Active loadout synergies
  const synergyBonus = synergies
    .filter((s) => s.active)
    .reduce((acc, s) => acc + s.contributionPct, 0);

  const ratePct = Math.max(24, Math.min(98, Math.round(basePct + gearBonus + ghostBonus + synergyBonus)));

  let tierLabel = 'SOLO RISK';
  let tierColor = '#fb7185';
  if (ratePct >= 90) {
    tierLabel = 'APEX LOCK';
    tierColor = '#22d3ee';
  } else if (ratePct >= 78) {
    tierLabel = 'OPTIMAL SYNC';
    tierColor = '#34d399';
  } else if (ratePct >= 62) {
    tierLabel = 'TACTICAL EDGE';
    tierColor = '#38bdf8';
  } else if (ratePct >= 48) {
    tierLabel = 'VIABLE PLAN';
    tierColor = '#fbbf24';
  }

  const parts = [`BASE ${basePct}%`, `+${gearBonus}% GEAR`];
  if (ghostBonus > 0) parts.push(`+${ghostBonus}% SQUAD`);
  if (synergyBonus > 0) parts.push(`+${synergyBonus}% SYNERGY`);

  return {
    ratePct,
    tierLabel,
    tierColor,
    breakdown: parts.join(' • '),
  };
}

/**
 * Generates a realistic, floor-aware tactical Co-Op Ghost run for the selected floor
 * so players can immediately test and inspect Co-Op Ghost stats & synergies in the Lobby.
 */
export function createTacticalPresetGhost(
  level: LevelDef,
  slotIndex: number,
  nextId: number
): GhostRecording {
  const pal = COOP_GHOST_PALETTE[slotIndex % COOP_GHOST_PALETTE.length];
  const isSupportPreset = slotIndex % 2 === 0;
  const coopName = isSupportPreset ? 'VEX_OPS' : 'KIRA_HEX';

  const startX = level.spawn.x;
  const startZ = level.spawn.z;

  // Choose a smart objective waypoint on this floor (plate, terminal, or flank near diamond)
  const targetPlate = level.plates[slotIndex % Math.max(1, level.plates.length)];
  const targetTerm = level.terminals?.[0];
  const midX = isSupportPreset
    ? targetPlate
      ? targetPlate.x
      : (startX + level.diamond.x) * 0.5
    : targetTerm
    ? targetTerm.x
    : (startX + level.exit.x) * 0.5;
  const midZ = isSupportPreset
    ? targetPlate
      ? targetPlate.z
      : (startZ + level.diamond.z) * 0.5
    : targetTerm
    ? targetTerm.z
    : (startZ + level.exit.z) * 0.5;

  const endX = level.exit.x;
  const endZ = level.exit.z;

  const totalTicks = isSupportPreset ? 960 : 1020; // 16.0s or 17.0s
  const frames: TimelineFrame[] = [];

  for (let t = 0; t < totalTicks; t++) {
    let x = startX;
    let z = startZ;
    let crouching = false;

    if (t < 300) {
      const u = t / 300;
      const ease = u * u * (3 - 2 * u);
      x = startX + (midX - startX) * ease;
      z = startZ + (midZ - startZ) * ease;
      crouching = u > 0.5;
    } else if (t < 640) {
      // Hold objective (plate / terminal / distraction flank)
      x = midX;
      z = midZ;
      crouching = true;
    } else {
      const u = (t - 640) / (totalTicks - 640);
      const ease = u * u * (3 - 2 * u);
      x = midX + (endX - midX) * ease;
      z = midZ + (endZ - midZ) * ease;
      crouching = u < 0.28;
    }

    const prev = frames[t - 1];
    const dx = prev ? x - prev.x : midX - startX;
    const dz = prev ? z - prev.z : midZ - startZ;
    const speed = prev ? Math.hypot(dx, dz) * 60 : 0;
    const rotY = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : prev?.rotY ?? 0;

    frames.push({
      x,
      z,
      rotY,
      speed,
      crouching,
      pinged: isSupportPreset && t === 360,
      holoDeployed: !isSupportPreset && t === 320 ? { x: midX, z: midZ, rotY } : null,
      empDeployed: !isSupportPreset && t === 440 ? { x: midX, z: midZ } : null,
      smokeDeployed: isSupportPreset && t === 480 ? { x: midX, z: midZ } : null,
      cutterUsed: !isSupportPreset && t === 680 ? { x: (midX + endX) * 0.5, z: (midZ + endZ) * 0.5, rotY } : null,
    });
  }

  return {
    id: nextId,
    colorHex: pal.hex,
    colorCss: pal.css,
    frames,
    isCoop: true,
    coopName,
  };
}

