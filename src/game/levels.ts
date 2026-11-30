import type { ShiftConfig } from '../types/game';

function generatePinePerimeter(
  excludedRects: Array<{ x: number; z: number; w: number; d: number }>,
  seed: number,
  count: number
): Array<{ x: number; z: number; scale: number }> {
  const pines: Array<{ x: number; z: number; scale: number }> = [];
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  let attempts = 0;
  while (pines.length < count && attempts < count * 12) {
    attempts++;
    // Distribute around perimeter and cozy pockets outside roads
    const angle = rand() * Math.PI * 2;
    const isOuter = rand() < 0.72;
    const dist = isOuter ? 23.5 + rand() * 24 : 8 + rand() * 15;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    let blocked = false;
    for (const r of excludedRects) {
      if (
        Math.abs(x - r.x) < r.w * 0.5 + 2.2 &&
        Math.abs(z - r.z) < r.d * 0.5 + 2.2
      ) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // Avoid overlapping other pines too closely
    for (const p of pines) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < 4.2) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    pines.push({
      x,
      z,
      scale: 0.85 + rand() * 0.3, // ±15% natural variation around 1.0
    });
  }
  return pines;
}

const shift1Exclusions = [
  { x: 0, z: -12, w: 32, d: 6.5 },
  { x: 0, z: 12, w: 32, d: 6.5 },
  { x: -13, z: 0, w: 6.5, d: 30 },
  { x: 13, z: 0, w: 6.5, d: 30 },
  { x: 0, z: 0, w: 12, d: 10 },
  // Cottage & pond zones
  { x: -19, z: -17, w: 8, d: 8 },
  { x: 18, z: -18, w: 8, d: 8 },
  { x: -19, z: 18, w: 8, d: 8 },
  { x: 19, z: 18, w: 8, d: 8 },
  { x: 0, z: 0, w: 9, d: 9 },
];

const shift2Exclusions = [
  { x: 0, z: 0, w: 15, d: 15 },
  { x: 0, z: -15, w: 34, d: 6.5 },
  { x: 0, z: 15, w: 34, d: 6.5 },
  { x: -15, z: 0, w: 6.5, d: 34 },
  { x: 15, z: 0, w: 6.5, d: 34 },
  { x: 0, z: 0, w: 34, d: 6 },
  { x: 0, z: 0, w: 6, d: 34 },
  { x: -20, z: -20, w: 9, d: 9 },
  { x: 20, z: -20, w: 9, d: 9 },
  { x: -20, z: 20, w: 9, d: 9 },
  { x: 20, z: 20, w: 9, d: 9 },
];

const shift3Exclusions = [
  { x: -12, z: -15, w: 18, d: 7 },
  { x: 0, z: -8, w: 7, d: 20 },
  { x: 10, z: 0, w: 24, d: 7 },
  { x: -12, z: 10, w: 22, d: 7 },
  { x: 2, z: 16, w: 30, d: 7 },
  { x: -16, z: 0, w: 7, d: 26 },
  { x: 16, z: 8, w: 7, d: 22 },
  { x: -19, z: -19, w: 9, d: 9 },
  { x: 18, z: -14, w: 9, d: 9 },
  { x: -19, z: 19, w: 9, d: 9 },
  { x: 19, z: 19, w: 9, d: 9 },
];

export const SHIFTS: ShiftConfig[] = [
  {
    id: 'pinehollow',
    name: 'Pinehollow Lane',
    description: 'Clear the village loop and warm cottage driveways before morning cocoa.',
    targetPercent: 88,
    skyColor: 0xc4d8ec,
    fogColor: 0xc4d8ec,
    fogDensity: 0.0085,
    sunColor: 0xffe4be,
    sunIntensity: 2.1,
    hemiSky: 0xaad0f5,
    hemiGround: 0x62738c,
    spawn: { x: -13, z: 6, rotY: Math.PI },
    roads: [
      { x: 0, z: -12, w: 30, d: 5.8, kind: 'road' },
      { x: 0, z: 12, w: 30, d: 5.8, kind: 'road' },
      { x: -13, z: 0, w: 5.8, d: 29, kind: 'road' },
      { x: 13, z: 0, w: 5.8, d: 29, kind: 'road' },
    ],
    driveways: [
      { id: 'd1', label: "Baker's Cottage", x: -6, z: -16.8, w: 4.4, d: 4.0 },
      { id: 'd2', label: "Timber Lodge", x: 7, z: -16.8, w: 4.4, d: 4.0 },
      { id: 'd3', label: "Lantern House", x: -6, z: 16.8, w: 4.4, d: 4.0 },
      { id: 'd4', label: "Cocoa Cabin", x: 7, z: 16.8, w: 4.4, d: 4.0 },
    ],
    icePatches: [
      { x: 13, z: -2, rx: 2.4, rz: 4.2 },
    ],
    drifts: [
      { x: 0, z: -12, radius: 2.8, height: 0.85 },
      { x: 13, z: 5, radius: 2.6, height: 0.8 },
      { x: -2, z: 12, radius: 2.9, height: 0.88 },
    ],
    cottages: [
      { x: -6, z: -21.2, rotationY: 0, wallColor: 0xb85c43, roofColor: 0x4b5563 },
      { x: 7, z: -21.2, rotationY: 0, wallColor: 0xc98a4b, roofColor: 0x3b4d5e },
      { x: -6, z: 21.2, rotationY: Math.PI, wallColor: 0x6b8e78, roofColor: 0x454f5e },
      { x: 7, z: 21.2, rotationY: Math.PI, wallColor: 0xa44b4b, roofColor: 0x3b4252 },
    ],
    lamps: [
      { x: -9.5, z: -8.5 },
      { x: 9.5, z: -8.5 },
      { x: -9.5, z: 8.5 },
      { x: 9.5, z: 8.5 },
      { x: -16.8, z: 0 },
      { x: 16.8, z: 0 },
    ],
    snowmen: [
      { x: -2.5, z: -4.8, rotationY: 0.4 },
      { x: 3.5, z: 4.5, rotationY: -0.6 },
    ],
    mailboxes: [
      { x: -3.2, z: -15.6, rotationY: 0 },
      { x: 9.8, z: -15.6, rotationY: 0 },
      { x: -3.2, z: 15.6, rotationY: Math.PI },
      { x: 9.8, z: 15.6, rotationY: Math.PI },
    ],
    boulders: [
      { x: -6.2, z: 2.2, scale: 1.1 },
      { x: 5.8, z: -3.5, scale: 0.9 },
      { x: 19.5, z: -8.5, scale: 1.3 },
    ],
    pond: { x: 0, z: 0, rx: 4.5, rz: 3.8 },
    pineRings: generatePinePerimeter(shift1Exclusions, 101, 78),
  },
  {
    id: 'frostbrook',
    name: 'Frostbrook Square',
    description: 'Sweep the cobblestone market plaza, cross-streets, and frosted alleys.',
    targetPercent: 89,
    skyColor: 0xb7cbe3,
    fogColor: 0xb7cbe3,
    fogDensity: 0.009,
    sunColor: 0xffd7ab,
    sunIntensity: 2.0,
    hemiSky: 0x99c4f2,
    hemiGround: 0x596a82,
    spawn: { x: 0, z: 15, rotY: Math.PI },
    roads: [
      { x: 0, z: 0, w: 12.5, d: 12.5, kind: 'plaza' },
      { x: 0, z: -15, w: 34, d: 5.5, kind: 'road' },
      { x: 0, z: 15, w: 34, d: 5.5, kind: 'road' },
      { x: -15, z: 0, w: 5.5, d: 34, kind: 'road' },
      { x: 15, z: 0, w: 5.5, d: 34, kind: 'road' },
      { x: 0, z: 0, w: 34, d: 5.0, kind: 'road' },
      { x: 0, z: 0, w: 5.0, d: 34, kind: 'road' },
    ],
    driveways: [
      { id: 'f1', label: 'Clockwork Bakery', x: -8, z: -19.5, w: 4.4, d: 3.8 },
      { id: 'f2', label: 'Wool & Hearth', x: 8, z: -19.5, w: 4.4, d: 3.8 },
      { id: 'f3', label: 'Alpine Post', x: -19.5, z: -8, w: 3.8, d: 4.4 },
      { id: 'f4', label: 'Lantern Inn', x: 19.5, z: 8, w: 3.8, d: 4.4 },
      { id: 'f5', label: 'Maple Bookstore', x: 8, z: 19.5, w: 4.4, d: 3.8 },
    ],
    icePatches: [
      { x: -3.5, z: 3.2, rx: 2.8, rz: 2.5 },
      { x: 9.5, z: -15, rx: 3.4, rz: 2.2 },
      { x: -15, z: 7.5, rx: 2.2, rz: 3.4 },
    ],
    drifts: [
      { x: 0, z: 0, radius: 3.2, height: 0.92 },
      { x: -8, z: -15, radius: 2.7, height: 0.85 },
      { x: 15, z: -6, radius: 2.8, height: 0.88 },
      { x: -7, z: 15, radius: 2.7, height: 0.84 },
    ],
    cottages: [
      { x: -8, z: -23.5, rotationY: 0, wallColor: 0xd19453, roofColor: 0x3b4859 },
      { x: 8, z: -23.5, rotationY: 0, wallColor: 0x9c4848, roofColor: 0x454e59 },
      { x: -23.5, z: -8, rotationY: Math.PI / 2, wallColor: 0x5d8277, roofColor: 0x3e4b5b },
      { x: 23.5, z: 8, rotationY: -Math.PI / 2, wallColor: 0xc26e4e, roofColor: 0x394352 },
      { x: 8, z: 23.5, rotationY: Math.PI, wallColor: 0x7a8ca3, roofColor: 0x384150 },
    ],
    lamps: [
      { x: -6.8, z: -6.8 },
      { x: 6.8, z: -6.8 },
      { x: -6.8, z: 6.8 },
      { x: 6.8, z: 6.8 },
      { x: -11.5, z: -11.5 },
      { x: 11.5, z: 11.5 },
    ],
    snowmen: [
      { x: -9.5, z: 9.5, rotationY: 0.8 },
      { x: 9.5, z: -9.5, rotationY: -2.1 },
    ],
    mailboxes: [
      { x: -5.2, z: -18.5, rotationY: 0 },
      { x: 10.8, z: -18.5, rotationY: 0 },
      { x: 10.8, z: 18.5, rotationY: Math.PI },
    ],
    boulders: [
      { x: -9.5, z: -9.2, scale: 1.0 },
      { x: 9.2, z: 9.4, scale: 1.15 },
    ],
    pineRings: generatePinePerimeter(shift2Exclusions, 202, 84),
  },
  {
    id: 'timberidge',
    name: 'Timberidge Pass',
    description: 'Break through heavy alpine drifts on the mountain switchback.',
    targetPercent: 90,
    skyColor: 0xb1c4dd,
    fogColor: 0xb1c4dd,
    fogDensity: 0.0095,
    sunColor: 0xffcda0,
    sunIntensity: 2.15,
    hemiSky: 0x9ec6f2,
    hemiGround: 0x52627a,
    spawn: { x: -16, z: 16, rotY: Math.PI / 2 },
    roads: [
      { x: 0, z: 16, w: 35, d: 6.0, kind: 'road' },
      { x: 15, z: 7.5, w: 6.0, d: 21, kind: 'road' },
      { x: 0, z: 0, w: 35, d: 6.0, kind: 'road' },
      { x: -15, z: -7.5, w: 6.0, d: 21, kind: 'road' },
      { x: 0, z: -15, w: 35, d: 6.0, kind: 'road' },
      { x: 15, z: -15, w: 10, d: 10, kind: 'plaza' },
    ],
    driveways: [
      { id: 't1', label: 'Basecamp Shed', x: -8, z: 20.8, w: 4.5, d: 4.0 },
      { id: 't2', label: 'Ranger Outpost', x: 7, z: 20.8, w: 4.5, d: 4.0 },
      { id: 't3', label: 'Pinecrest Chalet', x: -8, z: -20.0, w: 4.5, d: 4.0 },
      { id: 't4', label: 'Summit Lodge', x: 15, z: -21.5, w: 5.5, d: 4.0 },
    ],
    icePatches: [
      { x: 3, z: 16, rx: 3.5, rz: 2.4 },
      { x: -4, z: 0, rx: 3.6, rz: 2.4 },
      { x: -15, z: -7, rx: 2.4, rz: 3.6 },
      { x: 6, z: -15, rx: 3.5, rz: 2.4 },
    ],
    drifts: [
      { x: -5, z: 16, radius: 2.9, height: 0.9 },
      { x: 15, z: 8, radius: 2.9, height: 0.94 },
      { x: 4, z: 0, radius: 3.1, height: 0.95 },
      { x: -15, z: -6, radius: 2.8, height: 0.92 },
      { x: 0, z: -15, radius: 3.0, height: 0.95 },
      { x: 15, z: -15, radius: 3.4, height: 0.98 },
    ],
    cottages: [
      { x: -8, z: 24.5, rotationY: Math.PI, wallColor: 0xa65341, roofColor: 0x3b4454 },
      { x: 7, z: 24.5, rotationY: Math.PI, wallColor: 0x628070, roofColor: 0x3b4454 },
      { x: -8, z: -24.0, rotationY: 0, wallColor: 0xc2854c, roofColor: 0x3f4c5e },
      { x: 15, z: -25.5, rotationY: 0, wallColor: 0xb84c4c, roofColor: 0x374151, scale: 1.18 },
    ],
    lamps: [
      { x: -11.5, z: 12.2 },
      { x: 11.2, z: 12.2 },
      { x: 11.2, z: 3.6 },
      { x: -11.2, z: -3.6 },
      { x: -11.2, z: -11.2 },
      { x: 10.5, z: -11.2 },
    ],
    snowmen: [
      { x: 0, z: 8, rotationY: 0.3 },
      { x: 4, z: -8, rotationY: -0.7 },
    ],
    mailboxes: [
      { x: -5.2, z: 19.6, rotationY: Math.PI },
      { x: 9.8, z: 19.6, rotationY: Math.PI },
      { x: -5.2, z: -18.8, rotationY: 0 },
    ],
    boulders: [
      { x: -7, z: 8.2, scale: 1.4 },
      { x: 6.5, z: 7.5, scale: 1.2 },
      { x: -6.5, z: -7.5, scale: 1.35 },
      { x: 6.2, z: -7.8, scale: 1.5 },
    ],
    pineRings: generatePinePerimeter(shift3Exclusions, 303, 92),
  },
];
