import * as THREE from 'three';

export interface ProceduralTextures {
  roadMap: THREE.CanvasTexture;
  snowMap: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  shingleMap: THREE.CanvasTexture;
  iceMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  snowflakeSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 16));

  // 1. Cobblestone / Winter Road Texture
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#333b48';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle cobblestone rows
  const rows = 16;
  const cols = 10;
  const rh = 512 / rows;
  const cw = 512 / cols;
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset;
      const y = row * rh;
      const shade = 54 + Math.floor(rand() * 20);
      const blueTint = shade + 10;
      rctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${blueTint})`;
      rctx.beginPath();
      rctx.roundRect(x + 2, y + 2, cw - 4, rh - 4, 5);
      rctx.fill();

      // Subtle frost highlight on upper stone edge
      if (rand() > 0.55) {
        rctx.fillStyle = 'rgba(210, 228, 245, 0.08)';
        rctx.fillRect(x + 4, y + 3, cw - 8, 3);
      }
    }
  }
  const roadMap = new THREE.CanvasTexture(roadCanvas);
  roadMap.colorSpace = THREE.SRGBColorSpace;
  roadMap.wrapS = THREE.RepeatWrapping;
  roadMap.wrapT = THREE.RepeatWrapping;
  roadMap.repeat.set(6, 6);
  roadMap.anisotropy = aniso;

  // 2. Crisp Powdery Snow Grain Texture
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 256;
  snowCanvas.height = 256;
  const sctx = snowCanvas.getContext('2d')!;
  sctx.fillStyle = '#f2f7ff';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const size = 1 + rand() * 2.2;
    sctx.fillStyle = rand() > 0.45 ? 'rgba(255,255,255,0.65)' : 'rgba(188,212,238,0.35)';
    sctx.fillRect(x, y, size, size);
  }
  const snowMap = new THREE.CanvasTexture(snowCanvas);
  snowMap.colorSpace = THREE.SRGBColorSpace;
  snowMap.wrapS = THREE.RepeatWrapping;
  snowMap.wrapT = THREE.RepeatWrapping;
  snowMap.repeat.set(8, 8);
  snowMap.anisotropy = aniso;

  // 3. Warm Timber Plank Texture
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wctx = woodCanvas.getContext('2d')!;
  wctx.fillStyle = '#d8ccb8';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wctx.fillStyle = 'rgba(40, 24, 14, 0.16)';
    wctx.fillRect(0, y, 256, 3);
    wctx.fillStyle = 'rgba(255, 248, 238, 0.12)';
    wctx.fillRect(0, y + 3, 256, 2);
  }
  for (let i = 0; i < 400; i++) {
    wctx.fillStyle = 'rgba(60, 35, 18, 0.06)';
    wctx.fillRect(rand() * 256, rand() * 256, 14 + rand() * 28, 1.5);
  }
  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = THREE.RepeatWrapping;
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = aniso;

  // 4. Roof Shingle Texture
  const shingleCanvas = document.createElement('canvas');
  shingleCanvas.width = 256;
  shingleCanvas.height = 256;
  const shctx = shingleCanvas.getContext('2d')!;
  shctx.fillStyle = '#9aa8b8';
  shctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 12; row++) {
    const y = row * (256 / 12);
    shctx.fillStyle = 'rgba(20, 30, 45, 0.25)';
    shctx.fillRect(0, y, 256, 2);
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + (row % 2) * 16;
      shctx.fillStyle = 'rgba(20, 30, 45, 0.18)';
      shctx.fillRect(x, y, 2, 256 / 12);
    }
  }
  const shingleMap = new THREE.CanvasTexture(shingleCanvas);
  shingleMap.colorSpace = THREE.SRGBColorSpace;
  shingleMap.wrapS = THREE.RepeatWrapping;
  shingleMap.wrapT = THREE.RepeatWrapping;
  shingleMap.anisotropy = aniso;

  // 5. Frozen Ice Crackle Texture
  const iceCanvas = document.createElement('canvas');
  iceCanvas.width = 256;
  iceCanvas.height = 256;
  const ictx = iceCanvas.getContext('2d')!;
  const iceGrad = ictx.createLinearGradient(0, 0, 256, 256);
  iceGrad.addColorStop(0, '#bfe7fa');
  iceGrad.addColorStop(0.5, '#d6f2ff');
  iceGrad.addColorStop(1, '#a7daf5');
  ictx.fillStyle = iceGrad;
  ictx.fillRect(0, 0, 256, 256);
  ictx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ictx.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    ictx.beginPath();
    let cx = rand() * 256;
    let cy = rand() * 256;
    ictx.moveTo(cx, cy);
    for (let s = 0; s < 3; s++) {
      cx += (rand() - 0.5) * 60;
      cy += (rand() - 0.5) * 60;
      ictx.lineTo(cx, cy);
    }
    ictx.stroke();
  }
  const iceMap = new THREE.CanvasTexture(iceCanvas);
  iceMap.colorSpace = THREE.SRGBColorSpace;
  iceMap.wrapS = THREE.RepeatWrapping;
  iceMap.wrapT = THREE.RepeatWrapping;
  iceMap.anisotropy = aniso;

  // 6. Soft Radial Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shdCtx = shadowCanvas.getContext('2d')!;
  const shdGrad = shdCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shdGrad.addColorStop(0, 'rgba(12, 24, 42, 0.55)');
  shdGrad.addColorStop(0.6, 'rgba(12, 24, 42, 0.22)');
  shdGrad.addColorStop(1, 'rgba(12, 24, 42, 0)');
  shdCtx.fillStyle = shdGrad;
  shdCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 7. Soft Snowflake Sprite
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 64;
  flakeCanvas.height = 64;
  const fctx = flakeCanvas.getContext('2d')!;
  const fGrad = fctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  fGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  fGrad.addColorStop(0.45, 'rgba(235, 246, 255, 0.75)');
  fGrad.addColorStop(1, 'rgba(235, 246, 255, 0)');
  fctx.fillStyle = fGrad;
  fctx.fillRect(0, 0, 64, 64);
  const snowflakeSprite = new THREE.CanvasTexture(flakeCanvas);
  snowflakeSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    roadMap,
    snowMap,
    woodMap,
    shingleMap,
    iceMap,
    contactShadow,
    snowflakeSprite,
    dispose: () => {
      roadMap.dispose();
      snowMap.dispose();
      woodMap.dispose();
      shingleMap.dispose();
      iceMap.dispose();
      contactShadow.dispose();
      snowflakeSprite.dispose();
    },
  };
}
