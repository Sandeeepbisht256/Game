import * as THREE from 'three';
import type { ProceduralTextures } from './textures';
import type { UpgradeLevels } from '../types/game';

export interface TruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // Tilts slightly on acceleration/braking/turning
  bladeGroup: THREE.Group;
  bladeWings: THREE.Mesh[];
  heatedEdge: THREE.Mesh;
  frontWheels: THREE.Group[];
  rearWheels: THREE.Group[];
  beaconLight: THREE.Mesh;
  thermosProp: THREE.Group;
  boostCanisters: THREE.Group;
  exhaustStacks: THREE.Group;
  exhaustTips: Array<{ x: number; y: number; z: number }>;
  headlightGlows: THREE.Mesh[];
  applyUpgrades: (upgrades: UpgradeLevels) => void;
}

export interface CottageRig {
  root: THREE.Group;
  chimneyTop: THREE.Vector3;
  porchLantern: THREE.Mesh;
  porchGlowMat: THREE.MeshStandardMaterial;
  setCleared: (cleared: boolean) => void;
}

function createExtrudedPlowBlade(width: number, height: number, depth: number): THREE.BufferGeometry {
  // Curved snowplow scoop profile in YZ, extruded along X
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.18 * depth, 0.04);
  shape.quadraticCurveTo(0.45 * depth, height * 0.42, 0.1 * depth, height);
  shape.lineTo(-0.08 * depth, height);
  shape.quadraticCurveTo(0.24 * depth, height * 0.45, -0.06 * depth, 0.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Rotate so extrusion axis (Z) runs along X, centered at origin
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function createWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material, capMat: THREE.Material): THREE.Group {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  const capGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.28, width + 0.07, 10);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, capMat);
  wheel.add(cap);

  return wheel;
}

export function buildPlowTruck(textures: ProceduralTextures): TruckRig {
  const root = new THREE.Group();

  // Ground contact shadow (y = 0.025, above road)
  const shadowGeo = new THREE.PlaneGeometry(3.4, 4.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Materials (varied roughness >= 0.25 & metalness contrast)
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.72, metalness: 0.45 });
  const cabMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9483b,
    roughness: 0.26,
    metalness: 0.14,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf0ece1, roughness: 0.4, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2b455e, roughness: 0.1, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.92, metalness: 0.02 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8d2dc, roughness: 0.28, metalness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: 0xb87e4c, roughness: 0.84, metalness: 0.02 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x566475, roughness: 0.34, metalness: 0.82 });
  const bladeYellowMat = new THREE.MeshStandardMaterial({ color: 0xf2b134, roughness: 0.36, metalness: 0.25 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff9f1c,
    emissive: 0xff8800,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffe4a0,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  // 1. Chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 3.0), chassisMat);
  chassis.position.set(0, 0.48, 0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Bumpers
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.2, 0.22), steelMat);
  rearBumper.position.set(0, 0.46, 1.55);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);

  // 2. Front Hood & Grille (truck faces -Z!)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.92), cabMat);
  hood.position.set(0, 0.86, -0.82);
  hood.castShadow = true;
  hood.receiveShadow = true;
  bodyGroup.add(hood);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 0.08), rimMat);
  grille.position.set(0, 0.84, -1.29);
  bodyGroup.add(grille);

  // Headlights
  const headlightGlows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(side * 0.54, 0.84, -1.3);
    bodyGroup.add(lamp);
    headlightGlows.push(lamp);
  }

  // 3. Cozy Cabin
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.86, 1.12), cabMat);
  cabBody.position.set(0, 1.14, 0.02);
  cabBody.castShadow = true;
  cabBody.receiveShadow = true;
  bodyGroup.add(cabBody);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.18), trimMat);
  cabRoof.position.set(0, 1.62, 0.02);
  cabRoof.castShadow = true;
  bodyGroup.add(cabRoof);

  // Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.42, 0.06), glassMat);
  windshield.position.set(0, 1.32, -0.53);
  bodyGroup.add(windshield);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 0.06), glassMat);
  rearWin.position.set(0, 1.32, 0.58);
  bodyGroup.add(rearWin);

  for (const side of [-1, 1]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.72), glassMat);
    sideWin.position.set(side * 0.77, 1.32, 0.02);
    bodyGroup.add(sideWin);
  }

  // 4. Roof Light Bar & Amber Beacon
  const lightBarBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.22), chassisMat);
  lightBarBase.position.set(0, 1.72, -0.1);
  bodyGroup.add(lightBarBase);

  const beaconLight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 12), beaconMat);
  beaconLight.position.set(0, 1.82, -0.1);
  bodyGroup.add(beaconLight);

  // 5. Rear Timber Salt-Hopper Bed & Salt Sacks
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.16, 1.05), woodMat);
  bedFloor.position.set(0, 0.66, 1.04);
  bedFloor.castShadow = true;
  bodyGroup.add(bedFloor);

  const sideWallGeo = new THREE.BoxGeometry(0.1, 0.44, 1.05);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(sideWallGeo, woodMat);
    wall.position.set(side * 0.74, 0.94, 1.04);
    wall.castShadow = true;
    bodyGroup.add(wall);
  }
  const backGate = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 0.1), woodMat);
  backGate.position.set(0, 0.94, 1.52);
  backGate.castShadow = true;
  bodyGroup.add(backGate);

  const sackMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.9, metalness: 0 });
  const sack1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 4, 8), sackMat);
  sack1.rotation.z = Math.PI / 2;
  sack1.position.set(-0.22, 0.9, 0.98);
  sack1.castShadow = true;
  bodyGroup.add(sack1);

  const sack2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 8), sackMat);
  sack2.rotation.z = Math.PI / 2;
  sack2.rotation.y = 0.22;
  sack2.position.set(0.2, 0.89, 1.12);
  sack2.castShadow = true;
  bodyGroup.add(sack2);

  // 6. Upgradeable Exhaust Stacks
  const exhaustStacks = new THREE.Group();
  const stackGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.95, 10);
  const leftStack = new THREE.Mesh(stackGeo, rimMat);
  leftStack.position.set(-0.74, 1.25, 0.64);
  leftStack.castShadow = true;
  exhaustStacks.add(leftStack);

  const rightStack = new THREE.Mesh(stackGeo, rimMat);
  rightStack.position.set(0.74, 1.25, 0.64);
  rightStack.castShadow = true;
  exhaustStacks.add(rightStack);
  bodyGroup.add(exhaustStacks);

  // 7. Upgradeable Cocoa Thermos Rack (Combo upgrade visual)
  const thermosProp = new THREE.Group();
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.56), steelMat);
  rack.position.set(0, 1.71, 0.26);
  thermosProp.add(rack);
  const thermosBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.46, 12),
    new THREE.MeshStandardMaterial({ color: 0x2c6e58, roughness: 0.35, metalness: 0.4 })
  );
  thermosBody.rotation.z = Math.PI / 2;
  thermosBody.position.set(0, 1.83, 0.26);
  thermosProp.add(thermosBody);
  const thermosCap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 12), rimMat);
  thermosCap.rotation.z = Math.PI / 2;
  thermosCap.position.set(0.25, 1.83, 0.26);
  thermosProp.add(thermosCap);
  thermosProp.visible = false;
  bodyGroup.add(thermosProp);

  // 8. Upgradeable Rear Boost Canisters
  const boostCanisters = new THREE.Group();
  const canMat = new THREE.MeshStandardMaterial({ color: 0xe85d2a, roughness: 0.28, metalness: 0.55 });
  for (const side of [-1, 1]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 12), canMat);
    can.rotation.x = Math.PI / 2;
    can.position.set(side * 0.44, 0.85, 1.62);
    can.castShadow = true;
    boostCanisters.add(can);
  }
  boostCanisters.visible = false;
  bodyGroup.add(boostCanisters);

  // 9. Four Wheels (front steering pivots!)
  const frontWheels: THREE.Group[] = [];
  const rearWheels: THREE.Group[] = [];
  const wheelRadius = 0.4;
  const wheelWidth = 0.32;

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.84, wheelRadius, -0.78);
    const fw = createWheel(wheelRadius, wheelWidth, tireMat, rimMat, chassisMat);
    pivot.add(fw);
    root.add(pivot);
    frontWheels.push(pivot);

    const rw = createWheel(wheelRadius, wheelWidth, tireMat, rimMat, chassisMat);
    rw.position.set(side * 0.84, wheelRadius, 0.96);
    root.add(rw);
    rearWheels.push(rw);
  }

  // 10. Articulated Curved V-Plow Blade Assembly
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.1, -1.65);
  root.add(bladeGroup);

  // Hydraulic A-frame arms
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.72), steelMat);
    arm.position.set(side * 0.42, 0.3, 0.34);
    arm.rotation.y = side * -0.22;
    arm.castShadow = true;
    bladeGroup.add(arm);
  }

  const mainBladeGeo = createExtrudedPlowBlade(2.35, 0.72, 0.45);
  const mainBlade = new THREE.Mesh(mainBladeGeo, bladeYellowMat);
  mainBlade.position.set(0, 0, -0.14);
  mainBlade.castShadow = true;
  mainBlade.receiveShadow = true;
  bladeGroup.add(mainBlade);

  // Black rubber snow-deflector flap along top
  const flap = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.12, 0.08), tireMat);
  flap.position.set(0, 0.74, -0.04);
  bladeGroup.add(flap);

  // Heated Titanium Cutting Edge (lights up at high blade level!)
  const heatedMat = new THREE.MeshStandardMaterial({
    color: 0xff8c2b,
    emissive: 0xff5e14,
    emissiveIntensity: 0.0,
    roughness: 0.3,
    metalness: 0.7,
  });
  const heatedEdge = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.11, 0.1), heatedMat);
  heatedEdge.position.set(0, 0.06, -0.2);
  bladeGroup.add(heatedEdge);

  // Outer wing extensions (revealed as blade upgrades)
  const wingGeo = createExtrudedPlowBlade(0.46, 0.68, 0.42);
  const bladeWings: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, bladeYellowMat);
    wing.position.set(side * 1.32, 0.02, -0.04);
    wing.rotation.y = side * -0.38;
    wing.castShadow = true;
    wing.visible = false;
    bladeGroup.add(wing);
    bladeWings.push(wing);
  }

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    const bladeScaleX = 1 + (upgrades.blade - 1) * 0.15;
    mainBlade.scale.set(bladeScaleX, 1, 1);
    flap.scale.set(bladeScaleX, 1, 1);
    heatedEdge.scale.set(bladeScaleX, 1, 1);

    const showWings = upgrades.blade >= 3;
    bladeWings.forEach((w, idx) => {
      const side = idx === 0 ? -1 : 1;
      w.visible = showWings;
      w.position.x = side * (1.28 * bladeScaleX);
    });

    const heatMat = heatedEdge.material as THREE.MeshStandardMaterial;
    heatMat.emissiveIntensity = upgrades.blade >= 4 ? (upgrades.blade === 5 ? 1.45 : 0.65) : 0;

    rightStack.visible = upgrades.engine >= 2;
    thermosProp.visible = upgrades.combo >= 2;
    boostCanisters.visible = upgrades.boost >= 2;
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    bladeWings,
    heatedEdge,
    frontWheels,
    rearWheels,
    beaconLight,
    thermosProp,
    boostCanisters,
    exhaustStacks,
    exhaustTips: [
      { x: -0.74, y: 1.75, z: 0.64 },
      { x: 0.74, y: 1.75, z: 0.64 },
    ],
    headlightGlows,
    applyUpgrades,
  };
}

export function buildCottage(
  x: number,
  z: number,
  rotationY: number,
  wallColor: number,
  roofColor: number,
  scale: number,
  textures: ProceduralTextures
): CottageRig {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = rotationY;
  root.scale.setScalar(scale);

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c6673, roughness: 0.9, metalness: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.woodMap, color: wallColor, roughness: 0.78, metalness: 0.02 });
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.shingleMap, color: roofColor, roughness: 0.75, metalness: 0.05 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.65, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf3ede2, roughness: 0.6, metalness: 0.05 });
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd27d,
    emissive: 0xffa73b,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // 1. Stone foundation
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.36, 3.6), stoneMat);
  foundation.position.y = 0.18;
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  root.add(foundation);

  // 2. Main Timber Walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.0, 3.3), wallMat);
  walls.position.y = 1.36;
  walls.castShadow = true;
  walls.receiveShadow = true;
  root.add(walls);

  // 3. Pitched Roof (Extruded triangle gable)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.25, 0);
  gableShape.lineTo(2.25, 0);
  gableShape.lineTo(0, 1.55);
  gableShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 3.7,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 2.34, -1.85);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.castShadow = true;
  roof.receiveShadow = true;
  root.add(roof);

  // Snow blanket layer resting on pitched roof
  const snowRoofShape = new THREE.Shape();
  snowRoofShape.moveTo(-2.32, 0.04);
  snowRoofShape.lineTo(0, 1.66);
  snowRoofShape.lineTo(2.32, 0.04);
  snowRoofShape.lineTo(2.15, -0.06);
  snowRoofShape.lineTo(0, 1.48);
  snowRoofShape.lineTo(-2.15, -0.06);
  snowRoofShape.closePath();

  const snowRoofGeo = new THREE.ExtrudeGeometry(snowRoofShape, {
    depth: 3.78,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  snowRoofGeo.translate(0, 2.36, -1.89);
  const snowRoof = new THREE.Mesh(snowRoofGeo, snowCapMat);
  snowRoof.castShadow = true;
  snowRoof.receiveShadow = true;
  root.add(snowRoof);

  // 4. Brick Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.35, 0.56), new THREE.MeshStandardMaterial({ color: 0x87433a, roughness: 0.88 }));
  chimney.position.set(1.1, 3.35, -0.65);
  chimney.castShadow = true;
  root.add(chimney);

  const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.66), snowCapMat);
  chimneySnow.position.set(1.1, 4.04, -0.65);
  root.add(chimneySnow);

  // 5. Front Porch & Door (facing +Z in local space)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.34, 0.12), new THREE.MeshStandardMaterial({ color: 0x5c3724, roughness: 0.75 }));
  door.position.set(0, 1.03, 1.66);
  root.add(door);

  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.24, 0.9), stoneMat);
  porchDeck.position.set(0, 0.12, 2.05);
  porchDeck.receiveShadow = true;
  root.add(porchDeck);

  const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.95), snowCapMat);
  porchAwning.position.set(0, 2.05, 2.05);
  porchAwning.rotation.x = 0.18;
  porchAwning.castShadow = true;
  root.add(porchAwning);

  // 6. Glowing Cozy Windows (front & sides)
  const winFrameGeo = new THREE.BoxGeometry(0.76, 0.72, 0.12);
  const winPaneGeo = new THREE.BoxGeometry(0.62, 0.58, 0.15);
  for (const wx of [-1.18, 1.18]) {
    const frame = new THREE.Mesh(winFrameGeo, trimMat);
    frame.position.set(wx, 1.35, 1.66);
    root.add(frame);
    const pane = new THREE.Mesh(winPaneGeo, winGlowMat);
    pane.position.set(wx, 1.35, 1.66);
    root.add(pane);
  }
  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.8), trimMat);
    frame.position.set(side * 1.96, 1.35, 0);
    root.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.58, 0.66), winGlowMat);
    pane.position.set(side * 1.96, 1.35, 0);
    root.add(pane);
  }

  // 7. Driveway Lantern Post (turns bright festive gold-green when driveway cleared!)
  const porchGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd17a,
    emissive: 0xff9f2e,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.5, metalness: 0.6 }));
  lanternPost.position.set(1.25, 0.75, 2.55);
  lanternPost.castShadow = true;
  root.add(lanternPost);

  const porchLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), porchGlowMat);
  porchLantern.position.set(1.25, 1.58, 2.55);
  root.add(porchLantern);

  // World-space chimney tip for smoke particle emission
  const chimneyTop = new THREE.Vector3(1.1 * scale, 4.15 * scale, -0.65 * scale);
  chimneyTop.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  chimneyTop.add(new THREE.Vector3(x, 0, z));

  const setCleared = (cleared: boolean) => {
    if (cleared) {
      porchGlowMat.color.setHex(0x88f7b2);
      porchGlowMat.emissive.setHex(0x34d399);
      porchGlowMat.emissiveIntensity = 2.0;
    } else {
      porchGlowMat.color.setHex(0xffd17a);
      porchGlowMat.emissive.setHex(0xff9f2e);
      porchGlowMat.emissiveIntensity = 0.9;
    }
  };

  return { root, chimneyTop, porchLantern, porchGlowMat, setCleared };
}

export function buildStreetLamp(x: number, z: number, textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x242b36, roughness: 0.45, metalness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b0,
    emissive: 0xffb84d,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.42, 8), ironMat);
  base.position.y = 0.21;
  base.castShadow = true;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.75, 8), ironMat);
  pole.position.y = 1.65;
  pole.castShadow = true;
  group.add(pole);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 6), ironMat);
  cap.position.y = 3.34;
  group.add(cap);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.34, 6), bulbMat);
  lantern.position.y = 3.06;
  group.add(lantern);

  return group;
}

export function buildSnowman(x: number, z: number, rotY: number, textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.75 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.85 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.55 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf27d24, roughness: 0.5 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, opacity: 0.38, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const base = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), snowMat);
  base.position.y = 0.46;
  base.castShadow = true;
  group.add(base);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), snowMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), snowMat);
  head.position.y = 1.64;
  head.castShadow = true;
  group.add(head);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.42;
  group.add(scarf);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.64, 0.34);
  group.add(nose);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12), hatMat);
  brim.position.y = 1.86;
  group.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.3, 12), hatMat);
  crown.position.y = 2.02;
  crown.castShadow = true;
  group.add(crown);

  return group;
}

export function buildMailbox(x: number, z: number, rotY: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.95, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x6e472d, roughness: 0.85 })
  );
  post.position.y = 0.47;
  post.castShadow = true;
  group.add(post);

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.24, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x2f5f8a, roughness: 0.42, metalness: 0.35 })
  );
  box.position.y = 1.02;
  box.castShadow = true;
  group.add(box);

  const snow = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.07, 0.44),
    new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.7 })
  );
  snow.position.y = 1.16;
  group.add(snow);

  return group;
}

export function buildInstancedPines(
  pines: Array<{ x: number; z: number; scale: number }>,
  scene: THREE.Scene
): () => void {
  const count = pines.length;
  if (count === 0) return () => {};

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.35, 7);
  trunkGeo.translate(0, 0.675, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.92 });

  const tier1Geo = new THREE.ConeGeometry(1.38, 1.95, 7);
  tier1Geo.translate(0, 1.9, 0);
  const tier2Geo = new THREE.ConeGeometry(1.06, 1.7, 7);
  tier2Geo.translate(0, 2.95, 0);
  const tier3Geo = new THREE.ConeGeometry(0.72, 1.35, 7);
  tier3Geo.translate(0, 3.85, 0);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 });
  const snowCapGeo = new THREE.ConeGeometry(0.54, 0.92, 7);
  snowCapGeo.translate(0, 4.18, 0);
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f6ff, roughness: 0.68 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1 = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const tier2 = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const tier3 = new THREE.InstancedMesh(tier3Geo, foliageMat, count);
  const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, count);

  trunks.castShadow = true;
  tier1.castShadow = true;
  tier2.castShadow = true;
  tier3.castShadow = true;
  tier1.receiveShadow = true;
  tier2.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const p = pines[i];
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.y = (i * 1.618) % (Math.PI * 2);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    tier1.setMatrixAt(i, dummy.matrix);
    tier2.setMatrixAt(i, dummy.matrix);
    tier3.setMatrixAt(i, dummy.matrix);
    snowCaps.setMatrixAt(i, dummy.matrix);

    const shade = 0.86 + ((i * 37) % 100) / 350;
    color.setRGB(0.16 * shade, 0.36 * shade, 0.28 * shade);
    tier1.setColorAt(i, color);
    tier2.setColorAt(i, color);
    tier3.setColorAt(i, color);
  }

  [trunks, tier1, tier2, tier3, snowCaps].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    scene.add(m);
  });

  return () => {
    [trunks, tier1, tier2, tier3, snowCaps].forEach((m) => {
      scene.remove(m);
      m.geometry.dispose();
    });
    trunkMat.dispose();
    foliageMat.dispose();
    snowCapMat.dispose();
  };
}
