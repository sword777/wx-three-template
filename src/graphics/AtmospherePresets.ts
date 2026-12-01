import type { AtmospherePresetId } from '../config/gameConfig';

export interface AtmospherePreset {
  id: AtmospherePresetId;
  label: string;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  sunDirection: [number, number, number];
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogDensity: number;
  waterDeep: string;
  waterShallow: string;
  waterFoam: string;
  accentEmissive: string;
  particleColor: string;
  particleMode: 'snow' | 'firefly' | 'ember';
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
}

export const ATMOSPHERE_PRESETS: Record<AtmospherePresetId, AtmospherePreset> = {
  hemu_snow: {
    id: 'hemu_snow',
    label: '禾木雪夜',
    skyTop: '#081224',
    skyHorizon: '#2a4668',
    sunColor: '#a8d5ff',
    sunDirection: [-0.45, 0.55, -0.7],
    sunIntensity: 1.45,
    hemiSky: '#7fb3e6',
    hemiGround: '#1a2738',
    hemiIntensity: 0.95,
    fogColor: '#1e3550',
    fogDensity: 0.022,
    waterDeep: '#091b2e',
    waterShallow: '#1f536e',
    waterFoam: '#c8ecff',
    accentEmissive: '#ffb86b',
    particleColor: '#eef7ff',
    particleMode: 'snow',
    exposure: 1.05,
    bloomStrength: 0.45,
    bloomThreshold: 0.78,
  },
  sunset_cove: {
    id: 'sunset_cove',
    label: '落日海湾',
    skyTop: '#1d2754',
    skyHorizon: '#ff8a5b',
    sunColor: '#ffd29d',
    sunDirection: [0.35, 0.24, -0.9],
    sunIntensity: 2.1,
    hemiSky: '#ffba94',
    hemiGround: '#24304d',
    hemiIntensity: 0.85,
    fogColor: '#d97a6c',
    fogDensity: 0.017,
    waterDeep: '#0b2c44',
    waterShallow: '#1f7485',
    waterFoam: '#ffe5cf',
    accentEmissive: '#ff944d',
    particleColor: '#ffe099',
    particleMode: 'firefly',
    exposure: 1.0,
    bloomStrength: 0.5,
    bloomThreshold: 0.82,
  },
  cyber_neon: {
    id: 'cyber_neon',
    label: '霓虹秘境',
    skyTop: '#050412',
    skyHorizon: '#2e114f',
    sunColor: '#ff4fd8',
    sunDirection: [0.2, 0.42, -0.88],
    sunIntensity: 1.65,
    hemiSky: '#58b4ff',
    hemiGround: '#180c2e',
    hemiIntensity: 0.85,
    fogColor: '#190d33',
    fogDensity: 0.024,
    waterDeep: '#05091a',
    waterShallow: '#123a63',
    waterFoam: '#54f0ff',
    accentEmissive: '#2ef2ff',
    particleColor: '#6efffa',
    particleMode: 'ember',
    exposure: 1.1,
    bloomStrength: 0.72,
    bloomThreshold: 0.72,
  },
};

export const ATMOSPHERE_ORDER: readonly AtmospherePresetId[] = [
  'hemu_snow',
  'sunset_cove',
  'cyber_neon',
];
