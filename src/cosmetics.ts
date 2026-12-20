import { LevelDef, SaveData } from './types';

export type OutfitAccessoryKind =
  | 'none'
  | 'visor_halo'
  | 'shoulder_nodes'
  | 'solar_crest'
  | 'prism_fins'
  | 'quantum_crown';

export type TrailStyleKind =
  | 'cyan_pulse'
  | 'violet_glitch'
  | 'emerald_circuit'
  | 'solar_flare'
  | 'crimson_ribbon'
  | 'prismatic_quantum';

export interface OutfitDef {
  id: string;
  name: string;
  tagline: string;
  requiredSRanks: number;
  suitHex: number;
  accentHex: number;
  emissiveHex: number;
  ringHex: number;
  ghostTintHex: number;
  swatchPrimary: string;
  swatchAccent: string;
  accessory: OutfitAccessoryKind;
}

export interface TrailDef {
  id: string;
  name: string;
  tagline: string;
  requiredSRanks: number;
  style: TrailStyleKind;
  primaryHex: number;
  secondaryHex: number;
  swatchPrimary: string;
  swatchSecondary: string;
}

export const OUTFITS: OutfitDef[] = [
  {
    id: 'neon_agent',
    name: 'NEON AGENT',
    tagline: 'Standard issue blueprint infiltration suit.',
    requiredSRanks: 0,
    suitHex: 0x162238,
    accentHex: 0x38bdf8,
    emissiveHex: 0x22d3ee,
    ringHex: 0x38bdf8,
    ghostTintHex: 0x22d3ee,
    swatchPrimary: '#162238',
    swatchAccent: '#22d3ee',
    accessory: 'none',
  },
  {
    id: 'cyber_phantom',
    name: 'CYBER PHANTOM',
    tagline: 'Ultraviolet weave with holographic visor halo.',
    requiredSRanks: 1,
    suitHex: 0x1a1333,
    accentHex: 0xa78bfa,
    emissiveHex: 0xc084fc,
    ringHex: 0xa78bfa,
    ghostTintHex: 0xa78bfa,
    swatchPrimary: '#1a1333',
    swatchAccent: '#a78bfa',
    accessory: 'visor_halo',
  },
  {
    id: 'emerald_viper',
    name: 'EMERALD VIPER',
    tagline: 'Bio-stealth carbon rig with dual shoulder relays.',
    requiredSRanks: 5,
    suitHex: 0x0d2622,
    accentHex: 0x34d399,
    emissiveHex: 0x10b981,
    ringHex: 0x34d399,
    ghostTintHex: 0x34d399,
    swatchPrimary: '#0d2622',
    swatchAccent: '#34d399',
    accessory: 'shoulder_nodes',
  },
  {
    id: 'solar_eclipse',
    name: 'SOLAR ECLIPSE',
    tagline: 'Gilded obsidian chassis with resonant solar crest.',
    requiredSRanks: 12,
    suitHex: 0x261c10,
    accentHex: 0xfbbf24,
    emissiveHex: 0xf59e0b,
    ringHex: 0xfbbf24,
    ghostTintHex: 0xfbbf24,
    swatchPrimary: '#261c10',
    swatchAccent: '#fbbf24',
    accessory: 'solar_crest',
  },
  {
    id: 'crimson_mirage',
    name: 'CRIMSON MIRAGE',
    tagline: 'Overclocked ruby stealth armor with prism fins.',
    requiredSRanks: 20,
    suitHex: 0x2a1019,
    accentHex: 0xf43f5e,
    emissiveHex: 0xfb7185,
    ringHex: 0xf43f5e,
    ghostTintHex: 0xf43f5e,
    swatchPrimary: '#2a1019',
    swatchAccent: '#f43f5e',
    accessory: 'prism_fins',
  },
  {
    id: 'quantum_sovereign',
    name: 'QUANTUM SOVEREIGN',
    tagline: 'Apex master thief regalia with floating quantum crown.',
    requiredSRanks: 30,
    suitHex: 0x1b263b,
    accentHex: 0x67e8f9,
    emissiveHex: 0xfde68a,
    ringHex: 0xfde68a,
    ghostTintHex: 0x67e8f9,
    swatchPrimary: '#e2e8f0',
    swatchAccent: '#fde68a',
    accessory: 'quantum_crown',
  },
];

export const TRAILS: TrailDef[] = [
  {
    id: 'cyan_pulse',
    name: 'CYAN PULSE',
    tagline: 'Crisp blueprint slipstream motes.',
    requiredSRanks: 0,
    style: 'cyan_pulse',
    primaryHex: 0x38bdf8,
    secondaryHex: 0x67e8f9,
    swatchPrimary: '#38bdf8',
    swatchSecondary: '#67e8f9',
  },
  {
    id: 'violet_glitch',
    name: 'VIOLET GLITCH',
    tagline: 'Digital scanline slices shimmering in your wake.',
    requiredSRanks: 1,
    style: 'violet_glitch',
    primaryHex: 0xa78bfa,
    secondaryHex: 0xe879f9,
    swatchPrimary: '#a78bfa',
    swatchSecondary: '#e879f9',
  },
  {
    id: 'emerald_circuit',
    name: 'EMERALD CIRCUIT',
    tagline: 'Rising neon data diamonds and matrix sparks.',
    requiredSRanks: 5,
    style: 'emerald_circuit',
    primaryHex: 0x34d399,
    secondaryHex: 0x6ee7b7,
    swatchPrimary: '#34d399',
    swatchSecondary: '#6ee7b7',
  },
  {
    id: 'solar_flare',
    name: 'SOLAR FLARE',
    tagline: 'Incandescent gold embers and radiant flare sparks.',
    requiredSRanks: 12,
    style: 'solar_flare',
    primaryHex: 0xfbbf24,
    secondaryHex: 0xfb923c,
    swatchPrimary: '#fbbf24',
    swatchSecondary: '#fb923c',
  },
  {
    id: 'crimson_ribbon',
    name: 'CRIMSON RIBBON',
    tagline: 'High-voltage ruby streaks and afterimage rings.',
    requiredSRanks: 20,
    style: 'crimson_ribbon',
    primaryHex: 0xf43f5e,
    secondaryHex: 0xfb7185,
    swatchPrimary: '#f43f5e',
    swatchSecondary: '#fb7185',
  },
  {
    id: 'prismatic_quantum',
    name: 'PRISMATIC QUANTUM',
    tagline: 'Spectrum-shifting quantum rings and prism shards.',
    requiredSRanks: 30,
    style: 'prismatic_quantum',
    primaryHex: 0x67e8f9,
    secondaryHex: 0xfde68a,
    swatchPrimary: '#22d3ee',
    swatchSecondary: '#fbbf24',
  },
];

export function countTotalSRanks(save: SaveData, levels: LevelDef[]): number {
  let count = 0;
  for (let i = 0; i < levels.length; i++) {
    const bLoops = save.bestLoops[i];
    if (bLoops !== undefined && bLoops <= levels[i].parLoops) {
      count++;
    }
  }
  return count;
}

export function getOutfitById(id: string | undefined): OutfitDef {
  return OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
}

export function getTrailById(id: string | undefined): TrailDef {
  return TRAILS.find((t) => t.id === id) ?? TRAILS[0];
}

export function isOutfitUnlocked(outfit: OutfitDef, totalSRanks: number): boolean {
  return totalSRanks >= outfit.requiredSRanks;
}

export function isTrailUnlocked(trail: TrailDef, totalSRanks: number): boolean {
  return totalSRanks >= trail.requiredSRanks;
}

export function getNewlyUnlockedCosmetics(prevSRanks: number, newSRanks: number): string[] {
  if (newSRanks <= prevSRanks) return [];
  const unlocked: string[] = [];
  for (const o of OUTFITS) {
    if (o.requiredSRanks > prevSRanks && o.requiredSRanks <= newSRanks) {
      unlocked.push(`${o.name} OUTFIT`);
    }
  }
  for (const t of TRAILS) {
    if (t.requiredSRanks > prevSRanks && t.requiredSRanks <= newSRanks) {
      unlocked.push(`${t.name} TRAIL`);
    }
  }
  return unlocked;
}
