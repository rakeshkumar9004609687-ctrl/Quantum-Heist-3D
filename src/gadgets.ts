import { CloneGadgetId, GadgetId, HackerUpgradeId, LevelDef, SaveData } from './types';
import { countTotalSRanks } from './cosmetics';

export interface GadgetDef {
  id: GadgetId;
  name: string;
  shortName: string;
  hotkey: string;
  keyCode: string;
  tagline: string;
  detail: string;
  requiredSRanks: number;
  requiredFloorsCleared: number;
  maxCharges: number;
  cooldownSec: number;
  accentHex: number;
  accentCss: string;
  swatchPrimary: string;
  swatchAccent: string;
}

export interface CloneGadgetDef {
  id: CloneGadgetId;
  name: string;
  shortName: string;
  hotkey: string;
  keyCode: string;
  tagline: string;
  detail: string;
  requiredSRanks: number;
  requiredFloorsCleared: number;
  accentHex: number;
  accentCss: string;
  swatchPrimary: string;
  swatchAccent: string;
}

export interface HackerUpgradeDef {
  id: HackerUpgradeId;
  name: string;
  shortName: string;
  tagline: string;
  detail: string;
  requiredSRanks: number;
  requiredFloorsCleared: number;
  accentHex: number;
  accentCss: string;
  swatchPrimary: string;
  swatchAccent: string;
}

export const GADGETS: GadgetDef[] = [
  {
    id: 'emp_mine',
    name: 'EMP STICKY MINE',
    shortName: 'EMP',
    hotkey: '1',
    keyCode: 'Digit1',
    tagline: 'Sticks to floor/walls and detonates a cyan EMP pulse.',
    detail: 'Disables nearby cameras & lasers and stuns guards for 5.5s.',
    requiredSRanks: 0,
    requiredFloorsCleared: 0,
    maxCharges: 2,
    cooldownSec: 2.5,
    accentHex: 0x22d3ee,
    accentCss: '#22d3ee',
    swatchPrimary: '#083344',
    swatchAccent: '#22d3ee',
  },
  {
    id: 'smoke_bomb',
    name: 'DECOY SMOKE BOMB',
    shortName: 'SMOKE',
    hotkey: '2',
    keyCode: 'Digit2',
    tagline: 'Deploys a 3D volumetric neon smoke cloud.',
    detail: 'Blocks guard & camera line-of-sight inside/through the cloud for 6.0s.',
    requiredSRanks: 0,
    requiredFloorsCleared: 0,
    maxCharges: 2,
    cooldownSec: 2.5,
    accentHex: 0xa78bfa,
    accentCss: '#a78bfa',
    swatchPrimary: '#1e1b4b',
    swatchAccent: '#a78bfa',
  },
  {
    id: 'glass_cutter',
    name: 'GLASS-CUTTER LASER',
    shortName: 'CUTTER',
    hotkey: '3',
    keyCode: 'Digit3',
    tagline: 'Focused cyan-amber beam that slices security barriers.',
    detail: 'Temporarily bypasses a nearby laser emitter or locked security door for 6.5s.',
    requiredSRanks: 1,
    requiredFloorsCleared: 1,
    maxCharges: 2,
    cooldownSec: 2.5,
    accentHex: 0xfbbf24,
    accentCss: '#fbbf24',
    swatchPrimary: '#451a03',
    swatchAccent: '#fbbf24',
  },
  {
    id: 'hacker_tool',
    name: 'CAMERA HACKER TOOL',
    shortName: 'HACK',
    hotkey: '4',
    keyCode: 'Digit4',
    tagline: 'Wireless cyber-deck that loops nearby security camera feeds.',
    detail: 'Temporarily loops & freezes nearby swiveling cameras for 8.0s so you & ghosts pass unseen.',
    requiredSRanks: 0,
    requiredFloorsCleared: 0,
    maxCharges: 2,
    cooldownSec: 2.5,
    accentHex: 0x10b981,
    accentCss: '#10b981',
    swatchPrimary: '#064e3b',
    swatchAccent: '#10b981',
  },
];

export const CLONE_GADGETS: CloneGadgetDef[] = [
  {
    id: 'clone_decoy',
    name: 'CLONE DECOY EMITTER',
    shortName: 'DECOY',
    hotkey: '5',
    keyCode: 'Digit5',
    tagline: 'Past timeline ghosts deploy holographic decoy pulses during their 20s runs.',
    detail:
      'Empowers past ghosts to auto-emit holographic lure pulses (or replay your [5] pulses), drawing nearby guards away for 4.5s.',
    requiredSRanks: 1,
    requiredFloorsCleared: 1,
    accentHex: 0xf472b6,
    accentCss: '#f472b6',
    swatchPrimary: '#500724',
    swatchAccent: '#f472b6',
  },
  {
    id: 'clone_tripwire',
    name: 'CLONE TRIPWIRE',
    shortName: 'TRIPWIRE',
    hotkey: '6',
    keyCode: 'Digit6',
    tagline: 'Past timeline ghosts anchor neon laser tripwires along their path.',
    detail:
      'Ghosts replay your [6] tripwires & auto-set neon tripwires during their 20s run; guards crossing a wire are stunned (2.2s) & slowed (4.5s).',
    requiredSRanks: 2,
    requiredFloorsCleared: 2,
    accentHex: 0xfb923c,
    accentCss: '#fb923c',
    swatchPrimary: '#431407',
    swatchAccent: '#fb923c',
  },
];

export const HACKER_UPGRADES: HackerUpgradeDef[] = [
  {
    id: 'radio_corruptor',
    name: 'RADIO CORRUPTOR',
    shortName: 'RADIO',
    tagline: 'Remote guard comms jammer for Camera Hacker Tool.',
    detail:
      'When you or a ghost triggers HACK [4], corrupts nearby guard radios for 6.0s — narrowing vision cones & delaying detection.',
    requiredSRanks: 2,
    requiredFloorsCleared: 2,
    accentHex: 0x06b6d4,
    accentCss: '#06b6d4',
    swatchPrimary: '#083344',
    swatchAccent: '#06b6d4',
  },
  {
    id: 'patrol_reverser',
    name: 'PATROL REVERSER',
    shortName: 'REVERSE',
    tagline: 'Spoofed waypoint relay for Camera Hacker Tool.',
    detail:
      'When you or a ghost triggers HACK [4], forces nearby patrolling guards to reverse their patrol direction for 6.5s.',
    requiredSRanks: 4,
    requiredFloorsCleared: 4,
    accentHex: 0xc084fc,
    accentCss: '#c084fc',
    swatchPrimary: '#2e1065',
    swatchAccent: '#c084fc',
  },
];

export const DEFAULT_EQUIPPED_GADGETS: GadgetId[] = ['emp_mine', 'smoke_bomb', 'hacker_tool'];

export function getGadgetById(id: GadgetId): GadgetDef {
  return GADGETS.find((g) => g.id === id) ?? GADGETS[0];
}

export function getCloneGadgetById(id: CloneGadgetId): CloneGadgetDef {
  return CLONE_GADGETS.find((g) => g.id === id) ?? CLONE_GADGETS[0];
}

export function getHackerUpgradeById(id: HackerUpgradeId): HackerUpgradeDef {
  return HACKER_UPGRADES.find((u) => u.id === id) ?? HACKER_UPGRADES[0];
}

export function countClearedFloors(save: SaveData): number {
  return Math.max(Object.keys(save.bestLoops).length, save.bestVaultDepth ?? 0, save.bestEndlessStreak ?? 0);
}

/**
 * A gadget unlocks when the player meets EITHER the S-rank milestone OR the floors-cleared/vault-depth milestone,
 * or is free to test in Custom Level mode.
 */
export function isGadgetUnlocked(
  gadget: GadgetDef,
  save: SaveData,
  levels: LevelDef[],
  isCustomMode = false
): boolean {
  if (isCustomMode) return true;
  if (gadget.requiredSRanks <= 0 && gadget.requiredFloorsCleared <= 0) return true;
  const sRanks = countTotalSRanks(save, levels);
  const cleared = countClearedFloors(save);
  return sRanks >= gadget.requiredSRanks || cleared >= gadget.requiredFloorsCleared;
}

export function isCloneGadgetUnlocked(
  gadget: CloneGadgetDef,
  save: SaveData,
  levels: LevelDef[],
  isCustomMode = false
): boolean {
  if (isCustomMode) return true;
  if (gadget.requiredSRanks <= 0 && gadget.requiredFloorsCleared <= 0) return true;
  const sRanks = countTotalSRanks(save, levels);
  const cleared = countClearedFloors(save);
  return sRanks >= gadget.requiredSRanks || cleared >= gadget.requiredFloorsCleared;
}

export function isHackerUpgradeUnlocked(
  upgrade: HackerUpgradeDef,
  save: SaveData,
  levels: LevelDef[],
  isCustomMode = false
): boolean {
  if (isCustomMode) return true;
  if (upgrade.requiredSRanks <= 0 && upgrade.requiredFloorsCleared <= 0) return true;
  const sRanks = countTotalSRanks(save, levels);
  const cleared = countClearedFloors(save);
  return sRanks >= upgrade.requiredSRanks || cleared >= upgrade.requiredFloorsCleared;
}

export function getNewlyUnlockedGadgets(
  prevSRanks: number,
  newSRanks: number,
  prevCleared: number,
  newCleared: number
): GadgetDef[] {
  const unlocked: GadgetDef[] = [];
  for (const g of GADGETS) {
    if (g.requiredSRanks <= 0 && g.requiredFloorsCleared <= 0) continue;
    const wasUnlocked = prevSRanks >= g.requiredSRanks || prevCleared >= g.requiredFloorsCleared;
    const nowUnlocked = newSRanks >= g.requiredSRanks || newCleared >= g.requiredFloorsCleared;
    if (!wasUnlocked && nowUnlocked) {
      unlocked.push(g);
    }
  }
  return unlocked;
}

export function getNewlyUnlockedCloneGadgets(
  prevSRanks: number,
  newSRanks: number,
  prevCleared: number,
  newCleared: number
): CloneGadgetDef[] {
  const unlocked: CloneGadgetDef[] = [];
  for (const g of CLONE_GADGETS) {
    if (g.requiredSRanks <= 0 && g.requiredFloorsCleared <= 0) continue;
    const wasUnlocked = prevSRanks >= g.requiredSRanks || prevCleared >= g.requiredFloorsCleared;
    const nowUnlocked = newSRanks >= g.requiredSRanks || newCleared >= g.requiredFloorsCleared;
    if (!wasUnlocked && nowUnlocked) {
      unlocked.push(g);
    }
  }
  return unlocked;
}

export function getNewlyUnlockedHackerUpgrades(
  prevSRanks: number,
  newSRanks: number,
  prevCleared: number,
  newCleared: number
): HackerUpgradeDef[] {
  const unlocked: HackerUpgradeDef[] = [];
  for (const u of HACKER_UPGRADES) {
    if (u.requiredSRanks <= 0 && u.requiredFloorsCleared <= 0) continue;
    const wasUnlocked = prevSRanks >= u.requiredSRanks || prevCleared >= u.requiredFloorsCleared;
    const nowUnlocked = newSRanks >= u.requiredSRanks || newCleared >= u.requiredFloorsCleared;
    if (!wasUnlocked && nowUnlocked) {
      unlocked.push(u);
    }
  }
  return unlocked;
}
