import * as THREE from 'three';

export type GardenPhaseId = 'fading' | 'remembered' | 'bleached' | 'ashes';

export interface GardenPhase {
  id: GardenPhaseId;
  label: string;
  poeticNote: string;
  uiMode: 'dark' | 'light';
  /** 0 = vivid antique pigment retained, 1 = almost fully bleached to ghostly alabaster */
  fadeLevel: number;
  /** Subtle glowing venation skeleton visibility (highest in Ashes) */
  veinGhostGlow: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  waterDeep: THREE.Color;
  waterTint: THREE.Color;
  waterReflectivity: number;
  /** Vivid botanical pigment revealed in the heart and wherever pointer light touches */
  pigmentHeart: THREE.Color;
  pigmentBlade: THREE.Color;
  /** Bleached / faded translucent alabaster-parchment target color */
  fadedTip: THREE.Color;
  petalSheen: THREE.Color;
  petalSubsurface: THREE.Color;
  stamenEmissive: THREE.Color;
  stamenIntensity: number;
  keyLightColor: THREE.Color;
  keyLightIntensity: number;
  keyLightPos: THREE.Vector3;
  rimLightColor: THREE.Color;
  rimLightIntensity: number;
  fillLightColor: THREE.Color;
  fillLightIntensity: number;
  shaftColor: THREE.Color;
  shaftOpacity: number;
  pollenColor: THREE.Color;
  pollenDirection: number;
  bloomOpen: number;
  petalFallSpeed: number;
  exposure: number;
  bloomStrength: number;
  cameraAzimuthOffset: number;
  cameraElevation: number;
  cameraDistance: number;
}

export const GARDEN_PHASES: Record<GardenPhaseId, GardenPhase> = {
  fading: {
    id: 'fading',
    label: 'Fading',
    poeticNote: 'Color drains softly toward pale glass',
    uiMode: 'dark',
    fadeLevel: 0.64,
    veinGhostGlow: 0.14,
    skyTop: new THREE.Color('#090d0d'),
    skyHorizon: new THREE.Color('#1c2423'),
    fogColor: new THREE.Color('#131a19'),
    fogDensity: 0.035,
    waterDeep: new THREE.Color('#070b0b'),
    waterTint: new THREE.Color('#a4b0ab'),
    waterReflectivity: 0.68,
    pigmentHeart: new THREE.Color('#b85c6b'), // antique pressed dusty rose
    pigmentBlade: new THREE.Color('#d6988e'), // faded rose-apricot wash
    fadedTip: new THREE.Color('#e1e3de'), // bleached bone-alabaster
    petalSheen: new THREE.Color('#f4dcd2'),
    petalSubsurface: new THREE.Color('#d67872'),
    stamenEmissive: new THREE.Color('#f7be83'),
    stamenIntensity: 1.9,
    keyLightColor: new THREE.Color('#f3ccb0'),
    keyLightIntensity: 2.65,
    keyLightPos: new THREE.Vector3(5.2, 6.0, 3.6),
    rimLightColor: new THREE.Color('#9ec0bc'),
    rimLightIntensity: 1.75,
    fillLightColor: new THREE.Color('#4e625e'),
    fillLightIntensity: 0.56,
    shaftColor: new THREE.Color('#f0cdb6'),
    shaftOpacity: 0.095,
    pollenColor: new THREE.Color('#f4d2b4'),
    pollenDirection: 0.35,
    bloomOpen: 0.72,
    petalFallSpeed: 0.52,
    exposure: 1.06,
    bloomStrength: 0.22,
    cameraAzimuthOffset: 0.0,
    cameraElevation: 0.31,
    cameraDistance: 8.65,
  },
  remembered: {
    id: 'remembered',
    label: 'Remembered',
    poeticNote: 'Before the conservatory lost its color',
    uiMode: 'dark',
    fadeLevel: 0.16,
    veinGhostGlow: 0.08,
    skyTop: new THREE.Color('#0e0b11'),
    skyHorizon: new THREE.Color('#281f28'),
    fogColor: new THREE.Color('#1b161d'),
    fogDensity: 0.032,
    waterDeep: new THREE.Color('#0a080d'),
    waterTint: new THREE.Color('#c2a5ad'),
    waterReflectivity: 0.68,
    pigmentHeart: new THREE.Color('#a83c54'), // deep velvety botanical carmine-plum
    pigmentBlade: new THREE.Color('#d87b86'), // rich antique garden peony rose
    fadedTip: new THREE.Color('#f2dfd8'), // tender blush-ivory tip
    petalSheen: new THREE.Color('#ffd3cc'),
    petalSubsurface: new THREE.Color('#df6874'),
    stamenEmissive: new THREE.Color('#ffbe6b'),
    stamenIntensity: 2.25,
    keyLightColor: new THREE.Color('#ffcfac'),
    keyLightIntensity: 2.9,
    keyLightPos: new THREE.Vector3(4.8, 6.4, 4.2),
    rimLightColor: new THREE.Color('#bda4c4'),
    rimLightIntensity: 1.85,
    fillLightColor: new THREE.Color('#5a4b5d'),
    fillLightIntensity: 0.62,
    shaftColor: new THREE.Color('#f5c6a8'),
    shaftOpacity: 0.11,
    pollenColor: new THREE.Color('#ffd89c'),
    pollenDirection: 0.78,
    bloomOpen: 0.92,
    petalFallSpeed: 0.36,
    exposure: 1.08,
    bloomStrength: 0.24,
    cameraAzimuthOffset: 0.2,
    cameraElevation: 0.28,
    cameraDistance: 8.35,
  },
  bleached: {
    id: 'bleached',
    label: 'Bleached',
    poeticNote: 'Sun-washed herbarium in pale morning mist',
    uiMode: 'light',
    fadeLevel: 0.88,
    veinGhostGlow: 0.05,
    skyTop: new THREE.Color('#bfc9c4'),
    skyHorizon: new THREE.Color('#e2e3dc'),
    fogColor: new THREE.Color('#d4dbd6'),
    fogDensity: 0.022,
    waterDeep: new THREE.Color('#707e78'),
    waterTint: new THREE.Color('#eceae3'),
    waterReflectivity: 0.62,
    pigmentHeart: new THREE.Color('#c27b76'), // faint rose blush hidden until touched
    pigmentBlade: new THREE.Color('#d8b1a2'),
    fadedTip: new THREE.Color('#f8f6f0'), // sun-bleached parchment white
    petalSheen: new THREE.Color('#fff4ea'),
    petalSubsurface: new THREE.Color('#dd957e'),
    stamenEmissive: new THREE.Color('#eaa252'),
    stamenIntensity: 1.3,
    keyLightColor: new THREE.Color('#fff2de'),
    keyLightIntensity: 3.1,
    keyLightPos: new THREE.Vector3(4.6, 7.2, 4.5),
    rimLightColor: new THREE.Color('#b8d2cb'),
    rimLightIntensity: 1.55,
    fillLightColor: new THREE.Color('#8ea099'),
    fillLightIntensity: 0.65,
    shaftColor: new THREE.Color('#fff4df'),
    shaftOpacity: 0.095,
    pollenColor: new THREE.Color('#b28454'),
    pollenDirection: -0.45,
    bloomOpen: 0.46,
    petalFallSpeed: 0.92,
    exposure: 0.98,
    bloomStrength: 0.14,
    cameraAzimuthOffset: -0.24,
    cameraElevation: 0.35,
    cameraDistance: 8.75,
  },
  ashes: {
    id: 'ashes',
    label: 'Ashes',
    poeticNote: 'Only silver veins remain in the dark',
    uiMode: 'dark',
    fadeLevel: 0.94,
    veinGhostGlow: 0.56,
    skyTop: new THREE.Color('#05080b'),
    skyHorizon: new THREE.Color('#101a20'),
    fogColor: new THREE.Color('#0a1115'),
    fogDensity: 0.044,
    waterDeep: new THREE.Color('#04070a'),
    waterTint: new THREE.Color('#7c9ba6'),
    waterReflectivity: 0.74,
    pigmentHeart: new THREE.Color('#6f7ea8'), // bruised nocturnal hydrangea indigo when touched
    pigmentBlade: new THREE.Color('#97a8c6'),
    fadedTip: new THREE.Color('#cfd8de'), // ghostly silver-ash translucent glass
    petalSheen: new THREE.Color('#b7d5e4'),
    petalSubsurface: new THREE.Color('#7da9bf'),
    stamenEmissive: new THREE.Color('#ebd0a0'),
    stamenIntensity: 2.1,
    keyLightColor: new THREE.Color('#b4d4ea'),
    keyLightIntensity: 2.25,
    keyLightPos: new THREE.Vector3(-3.8, 6.8, -3.0),
    rimLightColor: new THREE.Color('#9dcde0'),
    rimLightIntensity: 2.2,
    fillLightColor: new THREE.Color('#253944'),
    fillLightIntensity: 0.48,
    shaftColor: new THREE.Color('#9ec7da'),
    shaftOpacity: 0.09,
    pollenColor: new THREE.Color('#d8e6ef'),
    pollenDirection: 0.85,
    bloomOpen: 0.56,
    petalFallSpeed: 0.34,
    exposure: 1.1,
    bloomStrength: 0.25,
    cameraAzimuthOffset: -0.18,
    cameraElevation: 0.28,
    cameraDistance: 8.55,
  },
};

export const PHASE_ORDER: GardenPhaseId[] = ['fading', 'remembered', 'bleached', 'ashes'];

export function clonePhase(source: GardenPhase): GardenPhase {
  return {
    ...source,
    skyTop: source.skyTop.clone(),
    skyHorizon: source.skyHorizon.clone(),
    fogColor: source.fogColor.clone(),
    waterDeep: source.waterDeep.clone(),
    waterTint: source.waterTint.clone(),
    pigmentHeart: source.pigmentHeart.clone(),
    pigmentBlade: source.pigmentBlade.clone(),
    fadedTip: source.fadedTip.clone(),
    petalSheen: source.petalSheen.clone(),
    petalSubsurface: source.petalSubsurface.clone(),
    stamenEmissive: source.stamenEmissive.clone(),
    keyLightColor: source.keyLightColor.clone(),
    keyLightPos: source.keyLightPos.clone(),
    rimLightColor: source.rimLightColor.clone(),
    fillLightColor: source.fillLightColor.clone(),
    shaftColor: source.shaftColor.clone(),
    pollenColor: source.pollenColor.clone(),
  };
}

export function dampPhase(current: GardenPhase, target: GardenPhase, lambda: number, dt: number): void {
  const t = 1 - Math.exp(-lambda * dt);
  current.fadeLevel = THREE.MathUtils.lerp(current.fadeLevel, target.fadeLevel, t);
  current.veinGhostGlow = THREE.MathUtils.lerp(current.veinGhostGlow, target.veinGhostGlow, t);
  current.skyTop.lerp(target.skyTop, t);
  current.skyHorizon.lerp(target.skyHorizon, t);
  current.fogColor.lerp(target.fogColor, t);
  current.fogDensity = THREE.MathUtils.lerp(current.fogDensity, target.fogDensity, t);
  current.waterDeep.lerp(target.waterDeep, t);
  current.waterTint.lerp(target.waterTint, t);
  current.waterReflectivity = THREE.MathUtils.lerp(current.waterReflectivity, target.waterReflectivity, t);
  current.pigmentHeart.lerp(target.pigmentHeart, t);
  current.pigmentBlade.lerp(target.pigmentBlade, t);
  current.fadedTip.lerp(target.fadedTip, t);
  current.petalSheen.lerp(target.petalSheen, t);
  current.petalSubsurface.lerp(target.petalSubsurface, t);
  current.stamenEmissive.lerp(target.stamenEmissive, t);
  current.stamenIntensity = THREE.MathUtils.lerp(current.stamenIntensity, target.stamenIntensity, t);
  current.keyLightColor.lerp(target.keyLightColor, t);
  current.keyLightIntensity = THREE.MathUtils.lerp(current.keyLightIntensity, target.keyLightIntensity, t);
  current.keyLightPos.lerp(target.keyLightPos, t);
  current.rimLightColor.lerp(target.rimLightColor, t);
  current.rimLightIntensity = THREE.MathUtils.lerp(current.rimLightIntensity, target.rimLightIntensity, t);
  current.fillLightColor.lerp(target.fillLightColor, t);
  current.fillLightIntensity = THREE.MathUtils.lerp(current.fillLightIntensity, target.fillLightIntensity, t);
  current.shaftColor.lerp(target.shaftColor, t);
  current.shaftOpacity = THREE.MathUtils.lerp(current.shaftOpacity, target.shaftOpacity, t);
  current.pollenColor.lerp(target.pollenColor, t);
  current.pollenDirection = THREE.MathUtils.lerp(current.pollenDirection, target.pollenDirection, t);
  current.bloomOpen = THREE.MathUtils.lerp(current.bloomOpen, target.bloomOpen, t);
  current.petalFallSpeed = THREE.MathUtils.lerp(current.petalFallSpeed, target.petalFallSpeed, t);
  current.exposure = THREE.MathUtils.lerp(current.exposure, target.exposure, t);
  current.bloomStrength = THREE.MathUtils.lerp(current.bloomStrength, target.bloomStrength, t);
  current.cameraAzimuthOffset = THREE.MathUtils.lerp(current.cameraAzimuthOffset, target.cameraAzimuthOffset, t);
  current.cameraElevation = THREE.MathUtils.lerp(current.cameraElevation, target.cameraElevation, t);
  current.cameraDistance = THREE.MathUtils.lerp(current.cameraDistance, target.cameraDistance, t);
}
