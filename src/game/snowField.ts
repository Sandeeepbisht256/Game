import * as THREE from 'three';
import type { ShiftConfig } from '../types/game';
import type { ProceduralTextures } from './textures';

export const SNOW_WORLD_SIZE = 50;
export const SNOW_GRID_RES = 84;
const HALF_WORLD = SNOW_WORLD_SIZE / 2;
const CELL_STEP = SNOW_WORLD_SIZE / (SNOW_GRID_RES - 1);

export interface PlowSweepResult {
  removedVolume: number;
  deepDriftVolume: number;
  newlyClearedDriveways: string[];
}

export class SnowField {
  public readonly mesh: THREE.Mesh;
  public readonly roadGroup: THREE.Group;

  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly heightData: Float32Array;
  private readonly initialRoadMask: Uint8Array;
  private readonly clearedMask: Uint8Array;
  private readonly drivewayIndex: Int8Array;
  private readonly iceMask: Uint8Array;

  private totalRoadCells = 0;
  private clearedRoadCells = 0;

  private drivewayTotals: number[] = [];
  private drivewayClearedCounts: number[] = [];
  private drivewayDone: boolean[] = [];
  private shiftConfig: ShiftConfig;

  private dirty = false;

  constructor(shift: ShiftConfig, textures: ProceduralTextures) {
    this.shiftConfig = shift;
    const count = SNOW_GRID_RES * SNOW_GRID_RES;
    this.heightData = new Float32Array(count);
    this.initialRoadMask = new Uint8Array(count);
    this.clearedMask = new Uint8Array(count);
    this.drivewayIndex = new Int8Array(count).fill(-1);
    this.iceMask = new Uint8Array(count);

    this.geometry = new THREE.PlaneGeometry(
      SNOW_WORLD_SIZE,
      SNOW_WORLD_SIZE,
      SNOW_GRID_RES - 1,
      SNOW_GRID_RES - 1
    );
    this.geometry.rotateX(-Math.PI / 2);

    const colors = new Float32Array(count * 3);
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.material = new THREE.MeshStandardMaterial({
      map: textures.snowMap,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;

    this.roadGroup = new THREE.Group();
    this.buildRoadAndProps(shift, textures);
    this.initializeSnowHeights(shift);
    this.syncGeometry();
  }

  private buildRoadAndProps(shift: ShiftConfig, textures: ProceduralTextures): void {
    // 1. Sub-road dark earth / curb base (y = -0.04)
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320),
      new THREE.MeshStandardMaterial({ color: 0xe6eff9, roughness: 0.85, metalness: 0.0 })
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.05;
    baseGround.receiveShadow = true;
    this.roadGroup.add(baseGround);

    // 2. Cobblestone road segments (y = 0.005)
    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.roadMap,
      color: 0x9aa6b8,
      roughness: 0.84,
      metalness: 0.05,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x67758a,
      roughness: 0.88,
    });

    for (const r of shift.roads) {
      const roadTex = textures.roadMap.clone();
      roadTex.needsUpdate = true;
      roadTex.repeat.set(Math.max(1, r.w / 4.5), Math.max(1, r.d / 4.5));
      const mat = roadMat.clone();
      mat.map = roadTex;

      const curb = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.36, 0.04, r.d + 0.36), curbMat);
      curb.position.set(r.x, -0.015, r.z);
      curb.receiveShadow = true;
      this.roadGroup.add(curb);

      const deck = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), mat);
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(r.x, 0.006, r.z);
      deck.receiveShadow = true;
      this.roadGroup.add(deck);
    }

    // 3. Driveway stone pads (y = 0.008)
    const driveMat = new THREE.MeshStandardMaterial({
      map: textures.roadMap,
      color: 0xb59c84,
      roughness: 0.82,
      metalness: 0.04,
    });
    for (const d of shift.driveways) {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.d), driveMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(d.x, 0.008, d.z);
      pad.receiveShadow = true;
      this.roadGroup.add(pad);
    }

    // 4. Ice patches on roads (y = 0.018)
    const iceMat = new THREE.MeshPhysicalMaterial({
      map: textures.iceMap,
      color: 0xcbeeff,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const ice of shift.icePatches) {
      const geo = new THREE.CircleGeometry(1, 24);
      geo.rotateX(-Math.PI / 2);
      geo.scale(ice.rx, 1, ice.rz);
      const patch = new THREE.Mesh(geo, iceMat);
      patch.position.set(ice.x, 0.018, ice.z);
      patch.receiveShadow = true;
      this.roadGroup.add(patch);
    }

    // 5. Frozen village pond if present (y = 0.012)
    if (shift.pond) {
      const pondGeo = new THREE.CircleGeometry(1, 28);
      pondGeo.rotateX(-Math.PI / 2);
      pondGeo.scale(shift.pond.rx, 1, shift.pond.rz);
      const pondMat = new THREE.MeshPhysicalMaterial({
        map: textures.iceMap,
        color: 0x99d6f2,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
      });
      const pond = new THREE.Mesh(pondGeo, pondMat);
      pond.position.set(shift.pond.x, 0.015, shift.pond.z);
      pond.receiveShadow = true;
      this.roadGroup.add(pond);

      const rimGeo = new THREE.RingGeometry(0.95, 1.12, 28);
      rimGeo.rotateX(-Math.PI / 2);
      rimGeo.scale(shift.pond.rx, 1, shift.pond.rz);
      const rim = new THREE.Mesh(rimGeo, curbMat);
      rim.position.set(shift.pond.x, 0.012, shift.pond.z);
      this.roadGroup.add(rim);
    }
  }

  private initializeSnowHeights(shift: ShiftConfig): void {
    this.drivewayTotals = new Array(shift.driveways.length).fill(0);
    this.drivewayClearedCounts = new Array(shift.driveways.length).fill(0);
    this.drivewayDone = new Array(shift.driveways.length).fill(false);

    for (let iz = 0; iz < SNOW_GRID_RES; iz++) {
      const wz = -HALF_WORLD + iz * CELL_STEP;
      for (let ix = 0; ix < SNOW_GRID_RES; ix++) {
        const wx = -HALF_WORLD + ix * CELL_STEP;
        const idx = iz * SNOW_GRID_RES + ix;

        // Check if on road or driveway
        let onRoad = false;
        for (const r of shift.roads) {
          if (Math.abs(wx - r.x) <= r.w * 0.5 && Math.abs(wz - r.z) <= r.d * 0.5) {
            onRoad = true;
            break;
          }
        }

        let dIdx = -1;
        for (let di = 0; di < shift.driveways.length; di++) {
          const d = shift.driveways[di];
          if (Math.abs(wx - d.x) <= d.w * 0.5 && Math.abs(wz - d.z) <= d.d * 0.5) {
            onRoad = true;
            dIdx = di;
            this.drivewayTotals[di]++;
            break;
          }
        }

        // Exclude frozen pond from snow blanket
        let onPond = false;
        if (shift.pond) {
          const nx = (wx - shift.pond.x) / shift.pond.rx;
          const nz = (wz - shift.pond.z) / shift.pond.rz;
          if (nx * nx + nz * nz <= 1.02) {
            onPond = true;
          }
        }

        // Check ice patches
        for (const ice of shift.icePatches) {
          const nx = (wx - ice.x) / ice.rx;
          const nz = (wz - ice.z) / ice.rz;
          if (nx * nx + nz * nz <= 1.0) {
            this.iceMask[idx] = 1;
            break;
          }
        }

        if (onRoad && !onPond) {
          this.initialRoadMask[idx] = 1;
          this.totalRoadCells++;
        }
        this.drivewayIndex[idx] = dIdx;

        // Base cozy undulating snow height
        const wave =
          Math.sin(wx * 0.35 + wz * 0.25) * 0.045 +
          Math.cos(wx * 0.22 - wz * 0.4) * 0.035;
        let h = onPond ? -0.09 : (onRoad ? 0.34 : 0.44) + wave;

        // Add deep snowdrift mounds
        if (!onPond) {
          for (const dr of shift.drifts) {
            const dx = wx - dr.x;
            const dz = wz - dr.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < dr.radius) {
              const t = 1 - dist / dr.radius;
              h += dr.height * (t * t * (3 - 2 * t));
            }
          }
        }

        this.heightData[idx] = h;
      }
    }
  }

  public isPositionOnIce(wx: number, wz: number): boolean {
    const ix = Math.round((wx + HALF_WORLD) / CELL_STEP);
    const iz = Math.round((wz + HALF_WORLD) / CELL_STEP);
    if (ix < 0 || ix >= SNOW_GRID_RES || iz < 0 || iz >= SNOW_GRID_RES) return false;
    const idx = iz * SNOW_GRID_RES + ix;
    return this.iceMask[idx] === 1 && this.heightData[idx] < 0.14;
  }

  public getSnowDepthAt(wx: number, wz: number): number {
    const ix = Math.round((wx + HALF_WORLD) / CELL_STEP);
    const iz = Math.round((wz + HALF_WORLD) / CELL_STEP);
    if (ix < 0 || ix >= SNOW_GRID_RES || iz < 0 || iz >= SNOW_GRID_RES) return 0;
    return Math.max(0, this.heightData[iz * SNOW_GRID_RES + ix]);
  }

  public clearWithBlade(
    bladeCenterX: number,
    bladeCenterZ: number,
    forwardX: number,
    forwardZ: number,
    rightX: number,
    rightZ: number,
    halfWidth: number,
    bladeDepth: number
  ): PlowSweepResult {
    const bound = halfWidth + bladeDepth + 1.0;
    const minIx = Math.max(0, Math.floor((bladeCenterX - bound + HALF_WORLD) / CELL_STEP));
    const maxIx = Math.min(SNOW_GRID_RES - 1, Math.ceil((bladeCenterX + bound + HALF_WORLD) / CELL_STEP));
    const minIz = Math.max(0, Math.floor((bladeCenterZ - bound + HALF_WORLD) / CELL_STEP));
    const maxIz = Math.min(SNOW_GRID_RES - 1, Math.ceil((bladeCenterZ + bound + HALF_WORLD) / CELL_STEP));

    let removedVolume = 0;
    let deepDriftVolume = 0;
    const newlyClearedDriveways: string[] = [];

    for (let iz = minIz; iz <= maxIz; iz++) {
      const wz = -HALF_WORLD + iz * CELL_STEP;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const wx = -HALF_WORLD + ix * CELL_STEP;
        const dx = wx - bladeCenterX;
        const dz = wz - bladeCenterZ;

        // Project into blade local coordinates
        const localSide = dx * rightX + dz * rightZ;
        const localFwd = dx * forwardX + dz * forwardZ;

        const absSide = Math.abs(localSide);
        if (Math.abs(localFwd) <= bladeDepth && absSide <= halfWidth + 0.55) {
          const idx = iz * SNOW_GRID_RES + ix;
          const curH = this.heightData[idx];

          if (absSide <= halfWidth) {
            if (curH > -0.02) {
              const targetH = -0.075;
              const removed = Math.max(0, curH);
              this.heightData[idx] = targetH;
              this.dirty = true;

              if (removed > 0.03) {
                removedVolume += removed;
                if (removed > 0.52) deepDriftVolume += removed;
              }

              if (this.initialRoadMask[idx] === 1 && this.clearedMask[idx] === 0) {
                this.clearedMask[idx] = 1;
                this.clearedRoadCells++;

                const dIdx = this.drivewayIndex[idx];
                if (dIdx >= 0 && !this.drivewayDone[dIdx]) {
                  this.drivewayClearedCounts[dIdx]++;
                  if (this.drivewayClearedCounts[dIdx] >= this.drivewayTotals[dIdx] * 0.8) {
                    this.drivewayDone[dIdx] = true;
                    newlyClearedDriveways.push(this.shiftConfig.driveways[dIdx].label);
                  }
                }
              }
            }
          } else if (curH > 0.02 && curH < 0.92) {
            // Lateral berm snowbank buildup outside blade wings!
            this.heightData[idx] = Math.min(0.92, curH + 0.055);
            this.dirty = true;
          }
        }
      }
    }

    return { removedVolume, deepDriftVolume, newlyClearedDriveways };
  }

  public clearRadialBurst(cx: number, cz: number, radius: number): PlowSweepResult {
    const minIx = Math.max(0, Math.floor((cx - radius + HALF_WORLD) / CELL_STEP));
    const maxIx = Math.min(SNOW_GRID_RES - 1, Math.ceil((cx + radius + HALF_WORLD) / CELL_STEP));
    const minIz = Math.max(0, Math.floor((cz - radius + HALF_WORLD) / CELL_STEP));
    const maxIz = Math.min(SNOW_GRID_RES - 1, Math.ceil((cz + radius + HALF_WORLD) / CELL_STEP));

    let removedVolume = 0;
    let deepDriftVolume = 0;
    const newlyClearedDriveways: string[] = [];
    const rSq = radius * radius;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const wz = -HALF_WORLD + iz * CELL_STEP;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const wx = -HALF_WORLD + ix * CELL_STEP;
        const dx = wx - cx;
        const dz = wz - cz;
        if (dx * dx + dz * dz <= rSq) {
          const idx = iz * SNOW_GRID_RES + ix;
          const curH = this.heightData[idx];
          if (curH > -0.02) {
            const removed = Math.max(0, curH);
            this.heightData[idx] = -0.075;
            this.dirty = true;
            if (removed > 0.03) {
              removedVolume += removed;
              if (removed > 0.5) deepDriftVolume += removed;
            }
            if (this.initialRoadMask[idx] === 1 && this.clearedMask[idx] === 0) {
              this.clearedMask[idx] = 1;
              this.clearedRoadCells++;
              const dIdx = this.drivewayIndex[idx];
              if (dIdx >= 0 && !this.drivewayDone[dIdx]) {
                this.drivewayClearedCounts[dIdx]++;
                if (this.drivewayClearedCounts[dIdx] >= this.drivewayTotals[dIdx] * 0.8) {
                  this.drivewayDone[dIdx] = true;
                  newlyClearedDriveways.push(this.shiftConfig.driveways[dIdx].label);
                }
              }
            }
          }
        }
      }
    }
    return { removedVolume, deepDriftVolume, newlyClearedDriveways };
  }

  public syncIfDirty(): void {
    if (!this.dirty) return;
    this.syncGeometry();
    this.dirty = false;
  }

  private syncGeometry(): void {
    const pos = this.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.geometry.attributes.color as THREE.BufferAttribute;

    for (let i = 0; i < this.heightData.length; i++) {
      const h = this.heightData[i];
      pos.setY(i, h);

      if (h <= 0.01) {
        // Sunk beneath road
        col.setXYZ(i, 0.72, 0.84, 0.95);
      } else if (h < 0.2) {
        // Crisp cool icy rim around cleared track
        col.setXYZ(i, 0.76, 0.87, 0.97);
      } else if (h < 0.52) {
        // Cozy soft powder
        col.setXYZ(i, 0.95, 0.97, 1.0);
      } else {
        // Sunlit deep snowdrift ridge
        col.setXYZ(i, 1.0, 1.0, 1.0);
      }
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  public getClearPercent(): number {
    if (this.totalRoadCells === 0) return 100;
    return Math.min(100, Math.round((this.clearedRoadCells / this.totalRoadCells) * 100));
  }

  public getDrivewaysClearedCount(): number {
    let n = 0;
    for (const done of this.drivewayDone) if (done) n++;
    return n;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.roadGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });
  }
}
