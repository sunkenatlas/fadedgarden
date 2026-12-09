import * as THREE from 'three';

export interface BotanicalTextureSet {
  petalNormalMap: THREE.DataTexture;
  petalRoughnessMap: THREE.CanvasTexture;
  stoneNormalMap: THREE.DataTexture;
  stoneRoughnessMap: THREE.CanvasTexture;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  return [canvas, ctx];
}

function heightCanvasToNormalTexture(canvas: HTMLCanvasElement, strength: number): THREE.DataTexture {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const dst = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(dst, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates procedural botanical petal venation (normal + roughness)
 * and weathered conservatory stone maps on offscreen canvases.
 */
export function createBotanicalTextures(): BotanicalTextureSet {
  const size = 512;

  // 1. Petal vein heightmap
  const [heightCanvas, hCtx] = createCanvas(size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Subtle longitudinal striation (botanical cell grain)
  for (let i = 0; i < 420; i++) {
    const u = Math.random();
    const x = u * size;
    const spread = (u - 0.5) * size * 0.28;
    const alpha = 0.03 + Math.random() * 0.05;
    hCtx.strokeStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    hCtx.lineWidth = 0.6 + Math.random() * 1.4;
    hCtx.beginPath();
    hCtx.moveTo(size * 0.5 + (u - 0.5) * size * 0.14, size);
    hCtx.quadraticCurveTo(x + spread * 0.35, size * 0.45, x, 0);
    hCtx.stroke();
  }

  // Central sculpted midrib
  const midGrad = hCtx.createLinearGradient(0, size, 0, 0);
  midGrad.addColorStop(0, 'rgba(240,240,240,0.65)');
  midGrad.addColorStop(0.65, 'rgba(210,210,210,0.34)');
  midGrad.addColorStop(1, 'rgba(180,180,180,0.06)');
  hCtx.strokeStyle = midGrad;
  hCtx.lineWidth = 6.5;
  hCtx.lineCap = 'round';
  hCtx.beginPath();
  hCtx.moveTo(size * 0.5, size);
  hCtx.lineTo(size * 0.5, size * 0.06);
  hCtx.stroke();

  // Branching delicate arched vascular veins
  const veinCount = 15;
  for (let i = 0; i < veinCount; i++) {
    const t = i / (veinCount - 1);
    const startY = size * (0.94 - t * 0.72);
    const sideSign = i % 2 === 0 ? 1 : -1;
    const reachX = size * (0.5 + sideSign * (0.28 + Math.sin(t * Math.PI) * 0.2));
    const endY = Math.max(size * 0.04, startY - size * (0.24 + (1 - t) * 0.18));

    hCtx.strokeStyle = `rgba(235,235,235,${0.26 - t * 0.11})`;
    hCtx.lineWidth = 2.6 - t * 1.3;
    hCtx.beginPath();
    hCtx.moveTo(size * 0.5, startY);
    hCtx.bezierCurveTo(
      size * 0.5 + sideSign * size * 0.12,
      startY - size * 0.08,
      reachX - sideSign * size * 0.05,
      endY + size * 0.12,
      reachX,
      endY,
    );
    hCtx.stroke();
  }

  const petalNormalMap = heightCanvasToNormalTexture(heightCanvas, 2.2);

  // 2. Petal roughness map: silky satin near veins (0.26), softly matte velvet tissue (0.54)
  const [roughCanvas, rCtx] = createCanvas(size);
  const baseGrad = rCtx.createLinearGradient(0, size, 0, 0);
  baseGrad.addColorStop(0, '#5a5a5a'); // slightly glossier wax base (~0.35)
  baseGrad.addColorStop(0.55, '#787878'); // satin mid (~0.47)
  baseGrad.addColorStop(1, '#949494'); // delicate matte parchment edge (~0.58)
  rCtx.fillStyle = baseGrad;
  rCtx.fillRect(0, 0, size, size);

  // Overlay subtle inverse-vein sheen contrast
  rCtx.globalAlpha = 0.22;
  rCtx.globalCompositeOperation = 'multiply';
  rCtx.drawImage(heightCanvas, 0, 0);
  rCtx.globalCompositeOperation = 'source-over';
  rCtx.globalAlpha = 1.0;

  // Fine organic micro-speckle
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 90 + Math.floor(Math.random() * 55);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.08)`;
    rCtx.fillRect(x, y, 2, 2);
  }

  const petalRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  petalRoughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  petalRoughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  // 3. Weathered carved stone plinth textures (basalt / mossy travertine)
  const [stoneHeightCanvas, shCtx] = createCanvas(256);
  shCtx.fillStyle = '#808080';
  shCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 5;
    const shade = Math.random() > 0.5 ? 190 : 50;
    shCtx.fillStyle = `rgba(${shade},${shade},${shade},0.07)`;
    shCtx.beginPath();
    shCtx.arc(x, y, r, 0, Math.PI * 2);
    shCtx.fill();
  }
  const stoneNormalMap = heightCanvasToNormalTexture(stoneHeightCanvas, 2.8);
  stoneNormalMap.wrapS = THREE.RepeatWrapping;
  stoneNormalMap.wrapT = THREE.RepeatWrapping;
  stoneNormalMap.repeat.set(4, 1);

  const [stoneRoughCanvas, srCtx] = createCanvas(256);
  srCtx.fillStyle = '#b8b8b8';
  srCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = Math.random() > 0.65 ? 95 : 210; // wet basalt sheen patches vs matte mineral grain
    srCtx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    srCtx.fillRect(x, y, 2 + Math.random() * 8, 2 + Math.random() * 4);
  }
  const stoneRoughnessMap = new THREE.CanvasTexture(stoneRoughCanvas);
  stoneRoughnessMap.wrapS = THREE.RepeatWrapping;
  stoneRoughnessMap.wrapT = THREE.RepeatWrapping;
  stoneRoughnessMap.repeat.set(4, 1);

  return {
    petalNormalMap,
    petalRoughnessMap,
    stoneNormalMap,
    stoneRoughnessMap,
  };
}
