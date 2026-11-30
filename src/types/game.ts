export type GamePhase = 'title' | 'playing' | 'paused' | 'shift_complete' | 'victory';

export type UpgradeKey = 'blade' | 'engine' | 'combo' | 'boost';

export interface UpgradeLevels {
  blade: number;  // 1..5: plow blade width & snow berm push
  engine: number; // 1..5: top speed, acceleration, deep-drift torque
  combo: number;  // 1..5: combo decay duration & max multiplier cap
  boost: number;  // 1..5: boost speed, burst radius, recharge rate
}

export interface UpgradeDef {
  key: UpgradeKey;
  label: string;
  shortDesc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'blade',
    label: 'Wide Blade',
    shortDesc: 'Wider steel V-plow swath',
    maxLevel: 5,
    baseCost: 45,
    costStep: 55,
  },
  {
    key: 'engine',
    label: 'Diesel Torque',
    shortDesc: 'Faster speed & drift power',
    maxLevel: 5,
    baseCost: 40,
    costStep: 50,
  },
  {
    key: 'combo',
    label: 'Cocoa Thermos',
    shortDesc: 'Longer combo & higher cap',
    maxLevel: 5,
    baseCost: 50,
    costStep: 60,
  },
  {
    key: 'boost',
    label: 'Snow-Burst',
    shortDesc: 'Stronger Space boost & blast',
    maxLevel: 5,
    baseCost: 55,
    costStep: 65,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  if (currentLevel >= def.maxLevel) return Infinity;
  return def.baseCost + (currentLevel - 1) * def.costStep;
}

export interface HudSnapshot {
  shiftIndex: number;
  shiftName: string;
  shiftCount: number;
  clearPercent: number;
  targetPercent: number;
  drivewaysCleared: number;
  drivewaysTotal: number;
  coins: number;
  score: number;
  combo: number;
  maxComboReached: number;
  comboTimerRatio: number; // 0..1
  boostCharge: number;     // 0..1
  isBoosting: boolean;
  speedKmh: number;
  upgrades: UpgradeLevels;
  muted: boolean;
  recentEvent: { id: number; text: string; tone: 'combo' | 'bonus' | 'upgrade' } | null;
}

export interface RoadRect {
  x: number;
  z: number;
  w: number;
  d: number;
  kind?: 'road' | 'plaza';
}

export interface DrivewayZone {
  id: string;
  label: string;
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface IcePatch {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export interface DriftZone {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface CottageSpec {
  x: number;
  z: number;
  rotationY: number;
  wallColor: number;
  roofColor?: number;
  scale?: number;
}

export interface PropSpec {
  x: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export interface ShiftConfig {
  id: string;
  name: string;
  description: string;
  targetPercent: number;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  spawn: { x: number; z: number; rotY: number };
  roads: RoadRect[];
  driveways: DrivewayZone[];
  icePatches: IcePatch[];
  drifts: DriftZone[];
  cottages: CottageSpec[];
  lamps: PropSpec[];
  snowmen: PropSpec[];
  mailboxes: PropSpec[];
  boulders: PropSpec[];
  pineRings: Array<{ x: number; z: number; scale: number }>;
  pond?: { x: number; z: number; rx: number; rz: number };
}
