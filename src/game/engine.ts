import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GamePhase, HudSnapshot, ShiftConfig, UpgradeKey, UpgradeLevels } from '../types/game';
import { UPGRADE_DEFS, getUpgradeCost } from '../types/game';
import { SHIFTS } from './levels';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  buildCottage,
  buildInstancedPines,
  buildMailbox,
  buildPlowTruck,
  buildSnowman,
  buildStreetLamp,
  type CottageRig,
  type TruckRig,
} from './models';
import { SnowField } from './snowField';
import { SoundEngine } from './audio';

// Zero-GC module-scope math helpers
const _dummy = new THREE.Object3D();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v2d = new THREE.Vector2();

interface ColliderCircle {
  x: number;
  z: number;
  r: number;
}

interface SnowParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  scale: number;
  life: number;
  maxLife: number;
}

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
  maxLife: number;
  isExhaust: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onShiftComplete: (snapshot: HudSnapshot) => void;
  onPauseToggle: () => void;
  onUpgradeShortcut: () => void;
}

export class SnowPlowEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly isSoftwareGl: boolean;
  private readonly textures: ProceduralTextures;
  public readonly sound: SoundEngine;

  // Lighting
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  // World & Entities
  private worldGroup = new THREE.Group();
  private snowField: SnowField | null = null;
  private truck: TruckRig;
  private cottages: CottageRig[] = [];
  private colliders: ColliderCircle[] = [];
  private disposePines: (() => void) | null = null;

  // Particle pools
  private snowChunksMesh: THREE.InstancedMesh;
  private snowParticles: SnowParticle[] = [];
  private smokeMesh: THREE.InstancedMesh;
  private smokeParticles: SmokeParticle[] = [];
  private fallingSnowPoints: THREE.Points;
  private fallingSnowPositions: Float32Array;

  // Simulation state
  private phase: GamePhase = 'title';
  private shiftIndex = 0;
  private currentShift: ShiftConfig = SHIFTS[0];

  private truckPos = new THREE.Vector3(-13, 0, 6);
  private truckVel = new THREE.Vector2(0, 0);
  private truckYaw = Math.PI;
  private wheelSpin = 0;
  private steerAngle = 0;
  private bodyPitch = 0;
  private bodyRoll = 0;

  // Gameplay stats
  private coins = 0;
  private coinFrac = 0;
  private score = 0;
  private combo = 1;
  private maxComboReached = 1;
  private comboMeter = 0;
  private comboTimer = 0;
  private boostCharge = 1.0;
  private boostActiveTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private eventCounter = 0;
  private recentEvent: HudSnapshot['recentEvent'] = null;
  private recentEventTimer = 0;

  private upgrades: UpgradeLevels = {
    blade: 1,
    engine: 1,
    combo: 1,
    boost: 1,
  };

  // Camera tracking
  private camZoom = 1.0;
  private targetZoom = 1.0;
  private camTarget = new THREE.Vector3(0, 0, 0);
  private titleOrbitAngle = 0.65;

  // Input state
  private heldKeys = new Set<string>();
  private justPressedBoost = false;
  private pointerSteerActive = false;
  private pointerScreen = new THREE.Vector2(0, 0);
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Loop state
  private frameId = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private chimneyEmitAccum = 0;
  private exhaustEmitAccum = 0;
  private shiftFinishedEmitted = false;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.sound = new SoundEngine();

    // 1. Software WebGL detection
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Studio Environment Reflections
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Isometric Orthographic Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    const frustum = 18.5;
    this.camera = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      0.5,
      140
    );

    // 4. 3-Point Warm/Cool Winter Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xaad0f5, 0x62738c, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe4be, 2.1);
    this.sunLight.position.set(26, 36, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const d = 30;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xa2c8ff, 0.55);
    this.rimLight.position.set(-24, 16, -24);
    this.scene.add(this.rimLight);

    // 5. Procedural Textures & Hero Plow Truck
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.truck = buildPlowTruck(this.textures);
    this.scene.add(this.truck.root);
    this.scene.add(this.worldGroup);

    // 6. Pooled Snow Chunk Particles (InstancedMesh)
    const chunkGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const chunkMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.72 });
    this.snowChunksMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, 180);
    this.snowChunksMesh.frustumCulled = false;
    this.snowChunksMesh.castShadow = true;
    for (let i = 0; i < 180; i++) {
      this.snowParticles.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
      });
      _dummy.position.set(0, -20, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.snowChunksMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.snowChunksMesh);

    // 7. Pooled Chimney & Exhaust Smoke Puffs (InstancedMesh)
    const smokeGeo = new THREE.IcosahedronGeometry(0.24, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xeaf0f8,
      roughness: 0.95,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, 90);
    this.smokeMesh.frustumCulled = false;
    for (let i = 0; i < 90; i++) {
      this.smokeParticles.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
        isExhaust: false,
      });
      _dummy.position.set(0, -20, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.smokeMesh);

    // 8. Ambient Falling Snowflakes
    const flakeCount = 280;
    this.fallingSnowPositions = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) {
      this.fallingSnowPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.fallingSnowPositions[i * 3 + 1] = Math.random() * 22;
      this.fallingSnowPositions[i * 3 + 2] = (Math.random() - 0.5) * 62;
    }
    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(this.fallingSnowPositions, 3));
    const flakeMat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.textures.snowflakeSprite,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.fallingSnowPoints = new THREE.Points(flakeGeo, flakeMat);
    this.scene.add(this.fallingSnowPoints);

    // Load initial shift
    this.loadShift(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.tick();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.heldKeys.clear();
      this.pointerSteerActive = false;
      this.sound.updateDriveAudio(0, 0, false, false);
    } else {
      this.sound.unlock();
    }
  }

  public startNewGame(): void {
    this.sound.unlock();
    this.coins = 0;
    this.coinFrac = 0;
    this.score = 0;
    this.upgrades = { blade: 1, engine: 1, combo: 1, boost: 1 };
    this.truck.applyUpgrades(this.upgrades);
    this.loadShift(0);
    this.phase = 'playing';
    this.emitHud();
  }

  public startNextShift(): void {
    this.sound.unlock();
    const next = this.shiftIndex + 1;
    if (next < SHIFTS.length) {
      this.loadShift(next);
      this.phase = 'playing';
      this.emitHud();
    }
  }

  public replayShift(): void {
    this.sound.unlock();
    this.loadShift(this.shiftIndex);
    this.phase = 'playing';
    this.emitHud();
  }

  public purchaseUpgrade(key: UpgradeKey): boolean {
    const def = UPGRADE_DEFS.find((u) => u.key === key);
    if (!def) return false;
    const cur = this.upgrades[key];
    if (cur >= def.maxLevel) return false;
    const cost = getUpgradeCost(def, cur);
    if (this.coins < cost) return false;

    this.coins -= cost;
    this.upgrades = { ...this.upgrades, [key]: cur + 1 };
    this.truck.applyUpgrades(this.upgrades);
    this.sound.unlock();
    this.sound.playUpgrade();
    this.pushEvent(`${def.label} Lv.${cur + 1}!`, 'upgrade');
    this.emitHud();
    return true;
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    const m = this.sound.toggleMute();
    this.emitHud();
    return m;
  }

  private pushEvent(text: string, tone: 'combo' | 'bonus' | 'upgrade'): void {
    this.eventCounter++;
    this.recentEvent = { id: this.eventCounter, text, tone };
    this.recentEventTimer = 2.2;
  }

  private loadShift(idx: number): void {
    this.shiftIndex = idx;
    this.currentShift = SHIFTS[idx];
    this.shiftFinishedEmitted = false;

    // Clear previous world objects
    if (this.snowField) {
      this.worldGroup.remove(this.snowField.mesh);
      this.worldGroup.remove(this.snowField.roadGroup);
      this.snowField.dispose();
      this.snowField = null;
    }
    if (this.disposePines) {
      this.disposePines();
      this.disposePines = null;
    }
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children.pop()!;
      this.worldGroup.remove(child);
    }
    this.cottages = [];
    this.colliders = [];

    // Sky, fog, lighting
    this.scene.background = new THREE.Color(this.currentShift.skyColor);
    this.scene.fog = new THREE.FogExp2(this.currentShift.fogColor, this.currentShift.fogDensity);
    this.sunLight.color.setHex(this.currentShift.sunColor);
    this.sunLight.intensity = this.currentShift.sunIntensity;
    this.hemiLight.color.setHex(this.currentShift.hemiSky);
    this.hemiLight.groundColor.setHex(this.currentShift.hemiGround);

    // SnowField & roads
    this.snowField = new SnowField(this.currentShift, this.textures);
    this.worldGroup.add(this.snowField.roadGroup);
    this.worldGroup.add(this.snowField.mesh);

    // Cottages
    for (const c of this.currentShift.cottages) {
      const rig = buildCottage(
        c.x,
        c.z,
        c.rotationY,
        c.wallColor,
        c.roofColor ?? 0x3b4859,
        c.scale ?? 1,
        this.textures
      );
      this.worldGroup.add(rig.root);
      this.cottages.push(rig);
      this.colliders.push({ x: c.x, z: c.z, r: 2.35 * (c.scale ?? 1) });
    }

    // Streetlamps
    for (const l of this.currentShift.lamps) {
      const lamp = buildStreetLamp(l.x, l.z, this.textures);
      this.worldGroup.add(lamp);
      this.colliders.push({ x: l.x, z: l.z, r: 0.45 });
    }

    // Snowmen
    for (const s of this.currentShift.snowmen) {
      const man = buildSnowman(s.x, s.z, s.rotationY ?? 0, this.textures);
      this.worldGroup.add(man);
      this.colliders.push({ x: s.x, z: s.z, r: 0.65 });
    }

    // Mailboxes
    for (const m of this.currentShift.mailboxes) {
      const box = buildMailbox(m.x, m.z, m.rotationY ?? 0);
      this.worldGroup.add(box);
      this.colliders.push({ x: m.x, z: m.z, r: 0.35 });
    }

    // Alpine Boulders
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x6c7785, roughness: 0.9, metalness: 0.05 });
    const boulderSnowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.72 });
    for (const b of this.currentShift.boulders) {
      const grp = new THREE.Group();
      const sc = b.scale ?? 1;
      grp.position.set(b.x, 0, b.z);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * sc, 0), boulderMat);
      rock.scale.set(1.15, 0.72, 1.0);
      rock.position.y = 0.42 * sc;
      rock.rotation.y = b.x * 0.7;
      rock.castShadow = true;
      rock.receiveShadow = true;
      grp.add(rock);

      const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 * sc, 0), boulderSnowMat);
      cap.scale.set(1.05, 0.4, 0.95);
      cap.position.y = 0.8 * sc;
      grp.add(cap);

      this.worldGroup.add(grp);
      this.colliders.push({ x: b.x, z: b.z, r: 1.05 * sc });
    }

    // Pond collider if present (keep truck out of deep center, allow grazing rim)
    if (this.currentShift.pond) {
      this.colliders.push({
        x: this.currentShift.pond.x,
        z: this.currentShift.pond.z,
        r: Math.min(this.currentShift.pond.rx, this.currentShift.pond.rz) * 0.85,
      });
    }

    // Pine Forest Perimeter
    this.disposePines = buildInstancedPines(this.currentShift.pineRings, this.scene);
    for (const p of this.currentShift.pineRings) {
      if (Math.abs(p.x) < 25 && Math.abs(p.z) < 25) {
        this.colliders.push({ x: p.x, z: p.z, r: 0.7 * p.scale });
      }
    }

    // Reset truck & combo
    this.truckPos.set(this.currentShift.spawn.x, 0, this.currentShift.spawn.z);
    this.truckVel.set(0, 0);
    this.truckYaw = this.currentShift.spawn.rotY;
    this.combo = 1;
    this.maxComboReached = 1;
    this.comboMeter = 0;
    this.comboTimer = 0;
    this.boostCharge = 1.0;
    this.boostActiveTimer = 0;
    this.recentEvent = null;
    this.camTarget.copy(this.truckPos);

    this.truck.applyUpgrades(this.upgrades);
    this.syncTruckTransform(0);
    this.emitHud();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    const frustum = 18.5 / this.camZoom;
    this.camera.left = (-frustum * aspect) / 2;
    this.camera.right = (frustum * aspect) / 2;
    this.camera.top = frustum / 2;
    this.camera.bottom = -frustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onWheel = (e: WheelEvent): void => {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom - e.deltaY * 0.0008, 0.72, 1.45);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    if (e.button !== 0) return;
    this.sound.unlock();
    this.pointerSteerActive = true;
    this.pointerScreen.set(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerSteerActive) return;
    this.pointerScreen.set(e.clientX, e.clientY);
  };

  private onPointerUp = (): void => {
    this.pointerSteerActive = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.heldKeys.add(e.code);

    if (!e.repeat) {
      if (e.code === 'Space' && this.phase === 'playing') {
        this.justPressedBoost = true;
      } else if (e.code === 'Escape' && (this.phase === 'playing' || this.phase === 'paused')) {
        this.callbacks.onPauseToggle();
      } else if (e.code === 'KeyU' && this.phase === 'playing') {
        this.callbacks.onUpgradeShortcut();
      } else if (e.code === 'KeyM') {
        this.toggleMute();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.heldKeys.clear();
    this.pointerSteerActive = false;
    this.sound.updateDriveAudio(0, 0, false, false);
  };

  private triggerSnowChunk(x: number, y: number, z: number, vx: number, vy: number, vz: number, scale: number): void {
    for (let i = 0; i < this.snowParticles.length; i++) {
      const p = this.snowParticles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.scale = scale;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.35;
        return;
      }
    }
  }

  private triggerSmoke(x: number, y: number, z: number, isExhaust: boolean): void {
    for (let i = 0; i < this.smokeParticles.length; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = (Math.random() - 0.5) * 0.35;
        p.vy = isExhaust ? 1.5 + Math.random() * 0.7 : 0.9 + Math.random() * 0.45;
        p.vz = (Math.random() - 0.5) * 0.35;
        p.scale = isExhaust ? 0.14 : 0.3;
        p.life = 0;
        p.maxLife = isExhaust ? 0.75 : 2.1;
        p.isExhaust = isExhaust;
        return;
      }
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    this.updateAmbient(dt);

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.updateSimulation(dt);
      }
      this.updatePlayCamera(dt);
    } else {
      this.updatePlayCamera(dt);
    }

    this.updateParticles(dt);
    this.snowField?.syncIfDirty();

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateAmbient(dt: number): void {
    // Falling snowflakes
    const pos = this.fallingSnowPositions;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] += Math.sin(this.lastTime * 0.001 + i) * dt * 0.45 - dt * 0.35;
      pos[i + 1] -= dt * 2.1;
      pos[i + 2] += dt * 0.25;
      if (pos[i + 1] < 0) {
        pos[i + 1] = 20 + Math.random() * 4;
        pos[i] = this.camTarget.x + (Math.random() - 0.5) * 56;
        pos[i + 2] = this.camTarget.z + (Math.random() - 0.5) * 56;
      }
    }
    (this.fallingSnowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Gentle chimney smoke
    this.chimneyEmitAccum += dt;
    if (this.chimneyEmitAccum > 0.32) {
      this.chimneyEmitAccum = 0;
      for (const c of this.cottages) {
        if (Math.random() < 0.65) {
          this.triggerSmoke(c.chimneyTop.x, c.chimneyTop.y, c.chimneyTop.z, false);
        }
      }
    }

    // Beacon pulse rotation
    this.truck.beaconLight.rotation.y += dt * 5.0;
    const beaconMat = this.truck.beaconLight.material as THREE.MeshStandardMaterial;
    beaconMat.emissiveIntensity = 1.2 + Math.sin(this.lastTime * 0.009) * 0.55;
  }

  private updateTitleCamera(dt: number): void {
    this.titleOrbitAngle += dt * 0.14;
    const radius = 26;
    const cx = Math.cos(this.titleOrbitAngle) * radius;
    const cz = Math.sin(this.titleOrbitAngle) * radius;
    this.camTarget.set(
      THREE.MathUtils.damp(this.camTarget.x, this.truckPos.x * 0.45, 2, dt),
      0,
      THREE.MathUtils.damp(this.camTarget.z, this.truckPos.z * 0.45, 2, dt)
    );
    this.camera.position.set(this.camTarget.x + cx, 21, this.camTarget.z + cz);
    this.camera.lookAt(this.camTarget);
  }

  private updatePlayCamera(dt: number): void {
    // Follow truck with smooth damping + lookahead
    const lookAheadX = this.truckVel.x * 0.22;
    const lookAheadZ = this.truckVel.y * 0.22;

    this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, this.truckPos.x + lookAheadX, 6.5, dt);
    this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, this.truckPos.z + lookAheadZ, 6.5, dt);

    // Zoom damping
    const prevZoom = this.camZoom;
    this.camZoom = THREE.MathUtils.damp(this.camZoom, this.targetZoom, 8, dt);
    if (Math.abs(prevZoom - this.camZoom) > 0.0005) {
      this.onResize();
    }

    // Decaying camera shake
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.001) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    }

    this.camera.position.set(this.camTarget.x + 24 + sx, 25 + sy, this.camTarget.z + 24);
    this.camera.lookAt(this.camTarget);

    // Keep shadow camera centered near player
    this.sunLight.position.set(this.camTarget.x + 26, 36, this.camTarget.z + 18);
    this.sunLight.target.position.copy(this.camTarget);
    this.sunLight.target.updateMatrixWorld();
  }

  private updateSimulation(dt: number): void {
    // 1. Gather isometric camera-relative input direction
    let ix = 0;
    let iz = 0;

    const up = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp');
    const down = this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown');
    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');

    // Camera sits at (+24, +25, +24) looking at origin:
    // Screen Up   -> (-1, -1)
    // Screen Down -> (+1, +1)
    // Screen Left -> (-1, +1)
    // Screen Right-> (+1, -1)
    if (up) {
      ix -= 1;
      iz -= 1;
    }
    if (down) {
      ix += 1;
      iz += 1;
    }
    if (left) {
      ix -= 1;
      iz += 1;
    }
    if (right) {
      ix += 1;
      iz -= 1;
    }

    if (ix === 0 && iz === 0 && this.pointerSteerActive) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndcX = ((this.pointerScreen.x - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((this.pointerScreen.y - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(_v2d.set(ndcX, ndcY), this.camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, _v2)) {
        const dx = _v2.x - this.truckPos.x;
        const dz = _v2.z - this.truckPos.z;
        if (dx * dx + dz * dz > 1.0) {
          ix = dx;
          iz = dz;
        }
      }
    }

    const inputLen = Math.hypot(ix, iz);
    if (inputLen > 0) {
      ix /= inputLen;
      iz /= inputLen;
    }

    // 2. Boost trigger & recharge
    const rechargeRate = 0.2 + (this.upgrades.boost - 1) * 0.055;
    if (this.boostActiveTimer > 0) {
      this.boostActiveTimer -= dt;
    } else {
      this.boostCharge = Math.min(1.0, this.boostCharge + rechargeRate * dt);
    }

    if (this.justPressedBoost) {
      this.justPressedBoost = false;
      if (this.boostCharge >= 0.45 && this.boostActiveTimer <= 0) {
        this.boostCharge = Math.max(0, this.boostCharge - 0.55);
        this.boostActiveTimer = 0.65 + (this.upgrades.boost - 1) * 0.12;
        this.hitstopTimer = 0.032;
        this.shakeIntensity = 0.45;
        this.sound.playBoost();

        // Snow-burst shockwave clearing ahead of blade!
        const fx = -Math.sin(this.truckYaw);
        const fz = -Math.cos(this.truckYaw);
        const burstX = this.truckPos.x + fx * 2.3;
        const burstZ = this.truckPos.z + fz * 2.3;
        const burstRadius = 2.6 + (this.upgrades.boost - 1) * 0.55;

        if (this.snowField) {
          const res = this.snowField.clearRadialBurst(burstX, burstZ, burstRadius);
          this.handleSnowReward(res.removedVolume, res.deepDriftVolume, res.newlyClearedDriveways);
          for (let i = 0; i < 24; i++) {
            const ang = (i / 24) * Math.PI * 2;
            const spd = 4.5 + Math.random() * 4.5;
            this.triggerSnowChunk(
              burstX + Math.cos(ang) * 0.7,
              0.35,
              burstZ + Math.sin(ang) * 0.7,
              Math.cos(ang) * spd,
              3.5 + Math.random() * 3.5,
              Math.sin(ang) * spd,
              0.9 + Math.random() * 0.7
            );
          }
        }
      }
    }

    // 3. Truck Physics (Engine speed, snow resistance, ice drift)
    const maxSpeed = 8.4 + (this.upgrades.engine - 1) * 1.35 + (this.boostActiveTimer > 0 ? 4.8 + this.upgrades.boost * 0.6 : 0);
    const accel = 24 + (this.upgrades.engine - 1) * 4.2 + (this.boostActiveTimer > 0 ? 18 : 0);

    const onIce = this.snowField ? this.snowField.isPositionOnIce(this.truckPos.x, this.truckPos.z) : false;
    const fx = -Math.sin(this.truckYaw);
    const fz = -Math.cos(this.truckYaw);
    const snowAhead = this.snowField ? this.snowField.getSnowDepthAt(this.truckPos.x + fx * 1.85, this.truckPos.z + fz * 1.85) : 0;

    // Deep drift resistance eased by engine upgrade
    const torqueResist = Math.max(0.55, 1.0 - snowAhead * (0.34 - (this.upgrades.engine - 1) * 0.05));
    const effectiveMax = maxSpeed * torqueResist;

    if (inputLen > 0) {
      // Smoothly turn truck yaw toward desired direction
      const targetYaw = Math.atan2(-ix, -iz);
      let diff = targetYaw - this.truckYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const turnRate = onIce ? 3.8 : 6.6;
      const maxStep = turnRate * dt;
      const yawDelta = THREE.MathUtils.clamp(diff, -maxStep, maxStep);
      this.truckYaw += yawDelta;
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, THREE.MathUtils.clamp(diff * 0.65, -0.45, 0.45), 10, dt);

      const driveFx = -Math.sin(this.truckYaw);
      const driveFz = -Math.cos(this.truckYaw);
      this.truckVel.x += driveFx * accel * dt;
      this.truckVel.y += driveFz * accel * dt;
    } else {
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, 0, 10, dt);
    }

    // Damping / friction (lower on ice for cozy drift!)
    const friction = onIce ? 1.4 : inputLen > 0 ? 3.2 : 5.8;
    const dampFactor = Math.exp(-friction * dt);
    this.truckVel.multiplyScalar(dampFactor);

    const speed = this.truckVel.length();
    if (speed > effectiveMax) {
      this.truckVel.multiplyScalar(effectiveMax / speed);
    }

    // Integrate position
    this.truckPos.x += this.truckVel.x * dt;
    this.truckPos.z += this.truckVel.y * dt;

    // Boundary clamp [-23.4, +23.4]
    if (this.truckPos.x < -23.4) {
      this.truckPos.x = -23.4;
      this.truckVel.x = Math.max(0, this.truckVel.x);
    } else if (this.truckPos.x > 23.4) {
      this.truckPos.x = 23.4;
      this.truckVel.x = Math.min(0, this.truckVel.x);
    }
    if (this.truckPos.z < -23.4) {
      this.truckPos.z = -23.4;
      this.truckVel.y = Math.max(0, this.truckVel.y);
    } else if (this.truckPos.z > 23.4) {
      this.truckPos.z = 23.4;
      this.truckVel.y = Math.min(0, this.truckVel.y);
    }

    // Circle collider resolution with props/cottages
    const truckRadius = 1.28;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const dx = this.truckPos.x - c.x;
      const dz = this.truckPos.z - c.z;
      const minD = truckRadius + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        this.truckPos.x = c.x + nx * minD;
        this.truckPos.z = c.z + nz * minD;
        const vn = this.truckVel.x * nx + this.truckVel.y * nz;
        if (vn < 0) {
          if (vn < -3.2) {
            this.sound.playBump();
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
          }
          this.truckVel.x -= 1.35 * vn * nx;
          this.truckVel.y -= 1.35 * vn * nz;
        }
      }
    }

    // 4. Plow Blade Snow Sweeping
    const curFx = -Math.sin(this.truckYaw);
    const curFz = -Math.cos(this.truckYaw);
    const rightX = Math.cos(this.truckYaw);
    const rightZ = -Math.sin(this.truckYaw);

    const bladeCenterX = this.truckPos.x + curFx * 1.85;
    const bladeCenterZ = this.truckPos.z + curFz * 1.85;
    const bladeHalfWidth = 1.3 + (this.upgrades.blade - 1) * 0.34;

    let snowLoad = 0;
    if (this.snowField) {
      const res = this.snowField.clearWithBlade(
        bladeCenterX,
        bladeCenterZ,
        curFx,
        curFz,
        rightX,
        rightZ,
        bladeHalfWidth,
        0.95
      );
      snowLoad = res.removedVolume;
      this.handleSnowReward(res.removedVolume, res.deepDriftVolume, res.newlyClearedDriveways);

      // Spray snow chunks from blade wings proportional to snow volume & speed
      if (res.removedVolume > 0.08 && speed > 1.2) {
        const count = Math.min(5, Math.ceil(res.removedVolume * 1.8));
        for (let p = 0; p < count; p++) {
          const side = Math.random() > 0.5 ? 1 : -1;
          const sx = bladeCenterX + rightX * side * (bladeHalfWidth * (0.7 + Math.random() * 0.3));
          const sz = bladeCenterZ + rightZ * side * (bladeHalfWidth * (0.7 + Math.random() * 0.3));
          this.triggerSnowChunk(
            sx,
            0.3 + Math.random() * 0.25,
            sz,
            rightX * side * (2.2 + Math.random() * 2.8) + curFx * speed * 0.35,
            2.4 + Math.random() * 2.4,
            rightZ * side * (2.2 + Math.random() * 2.8) + curFz * speed * 0.35,
            0.55 + Math.random() * 0.65
          );
        }
      }

      // Check shift completion!
      if (!this.shiftFinishedEmitted && this.snowField.getClearPercent() >= this.currentShift.targetPercent) {
        this.shiftFinishedEmitted = true;
        this.coins += 120 + this.shiftIndex * 60;
        this.sound.playShiftComplete();
        this.sound.updateDriveAudio(0, 0, false, false);
        this.emitHud();
        this.callbacks.onShiftComplete(this.buildSnapshot());
      }
    }

    // 5. Combo Decay & Recent Event Timer
    const maxComboDuration = 2.6 + (this.upgrades.combo - 1) * 0.65;
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0 && this.combo > 1) {
        this.combo = 1;
        this.comboMeter = 0;
      }
    }
    if (this.recentEventTimer > 0) {
      this.recentEventTimer -= dt;
      if (this.recentEventTimer <= 0) this.recentEvent = null;
    }

    // 6. Exhaust Smoke & Visual Truck Kinematics
    this.exhaustEmitAccum += dt;
    if (this.exhaustEmitAccum > (speed > 2 ? 0.08 : 0.22)) {
      this.exhaustEmitAccum = 0;
      const tip = this.truck.exhaustTips[0];
      _v1.set(tip.x, tip.y, tip.z).applyAxisAngle(_v2.set(0, 1, 0), this.truckYaw).add(this.truckPos);
      this.triggerSmoke(_v1.x, _v1.y, _v1.z, true);
      if (this.upgrades.engine >= 2) {
        const tip2 = this.truck.exhaustTips[1];
        _v1.set(tip2.x, tip2.y, tip2.z).applyAxisAngle(_v2.set(0, 1, 0), this.truckYaw).add(this.truckPos);
        this.triggerSmoke(_v1.x, _v1.y, _v1.z, true);
      }
    }

    // Squash/pitch/roll cab dynamics
    const targetPitch = inputLen > 0 ? -0.045 : 0.025 * Math.min(1, speed / 4);
    const targetRoll = this.steerAngle * Math.min(1, speed / 5) * 0.18;
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 10, dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 10, dt);
    this.wheelSpin += speed * dt * 2.4;

    this.syncTruckTransform(dt);

    // 7. Continuous Web Audio Drive & Scrape Foley
    this.sound.updateDriveAudio(speed / 10, snowLoad * 1.4, this.boostActiveTimer > 0, true);

    // 8. Throttled HUD snapshot emission (~15Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private handleSnowReward(removedVolume: number, deepDriftVolume: number, newlyClearedDriveways: string[]): void {
    if (removedVolume > 0.01) {
      const maxComboCap = 5 + (this.upgrades.combo - 1) * 2;
      const maxComboDuration = 2.6 + (this.upgrades.combo - 1) * 0.65;

      this.comboTimer = maxComboDuration;
      this.comboMeter += removedVolume + deepDriftVolume * 0.8;

      const threshold = 4.5 + this.combo * 1.4;
      if (this.comboMeter >= threshold && this.combo < maxComboCap) {
        this.comboMeter -= threshold;
        this.combo++;
        if (this.combo > this.maxComboReached) this.maxComboReached = this.combo;
        this.sound.playComboChime(this.combo);
        this.pushEvent(`Combo x${this.combo}!`, 'combo');
      }

      const rawCoins = (removedVolume * 1.35 + deepDriftVolume * 1.2) * (1 + (this.combo - 1) * 0.25);
      this.coinFrac += rawCoins;
      const wholeCoins = Math.floor(this.coinFrac);
      if (wholeCoins > 0) {
        this.coinFrac -= wholeCoins;
        this.coins += wholeCoins;
        this.score += wholeCoins * 10;
      }

      if (deepDriftVolume > 1.2) {
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);
      }
    }

    for (const label of newlyClearedDriveways) {
      const dIdx = this.currentShift.driveways.findIndex((d) => d.label === label);
      if (dIdx >= 0 && this.cottages[dIdx]) {
        this.cottages[dIdx].setCleared(true);
      }
      const bonus = 45 + this.combo * 5;
      this.coins += bonus;
      this.score += bonus * 15;
      this.sound.playDrivewayBonus();
      this.pushEvent(`${label} Cleared! +${bonus}`, 'bonus');
    }
  }

  private syncTruckTransform(_dt: number): void {
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckYaw;
    this.truck.bodyGroup.rotation.x = this.bodyPitch;
    this.truck.bodyGroup.rotation.z = this.bodyRoll;

    for (const fw of this.truck.frontWheels) {
      fw.rotation.y = this.steerAngle;
      fw.children[0].rotation.x = -this.wheelSpin;
    }
    for (const rw of this.truck.rearWheels) {
      rw.rotation.x = -this.wheelSpin;
    }
  }

  private updateParticles(dt: number): void {
    // Snow chunk particles
    let chunksDirty = false;
    for (let i = 0; i < this.snowParticles.length; i++) {
      const p = this.snowParticles[i];
      if (!p.active) continue;
      chunksDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -20, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.snowChunksMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rx += dt * 7;
      p.ry += dt * 5;

      const t = p.life / p.maxLife;
      const sc = p.scale * (1 - t * t);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      this.snowChunksMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (chunksDirty) this.snowChunksMesh.instanceMatrix.needsUpdate = true;

    // Smoke puffs
    let smokeDirty = false;
    for (let i = 0; i < this.smokeParticles.length; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) continue;
      smokeDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -20, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const sc = p.scale * (0.6 + t * 1.4) * (1 - t * 0.7);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(Math.max(0.001, sc));
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (smokeDirty) this.smokeMesh.instanceMatrix.needsUpdate = true;
  }

  public buildSnapshot(): HudSnapshot {
    const maxComboDuration = 2.6 + (this.upgrades.combo - 1) * 0.65;
    return {
      shiftIndex: this.shiftIndex,
      shiftName: this.currentShift.name,
      shiftCount: SHIFTS.length,
      clearPercent: this.snowField ? this.snowField.getClearPercent() : 0,
      targetPercent: this.currentShift.targetPercent,
      drivewaysCleared: this.snowField ? this.snowField.getDrivewaysClearedCount() : 0,
      drivewaysTotal: this.currentShift.driveways.length,
      coins: this.coins,
      score: this.score,
      combo: this.combo,
      maxComboReached: this.maxComboReached,
      comboTimerRatio: this.combo > 1 ? this.comboTimer / maxComboDuration : 0,
      boostCharge: this.boostCharge,
      isBoosting: this.boostActiveTimer > 0,
      speedKmh: Math.round(this.truckVel.length() * 4.2),
      upgrades: { ...this.upgrades },
      muted: this.sound.isMuted(),
      recentEvent: this.recentEvent,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.buildSnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.sound.dispose();
    this.snowField?.dispose();
    this.disposePines?.();
    this.textures.dispose();

    this.snowChunksMesh.geometry.dispose();
    (this.snowChunksMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.fallingSnowPoints.geometry.dispose();
    (this.fallingSnowPoints.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
