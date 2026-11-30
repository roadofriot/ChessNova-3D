import * as THREE from 'three';

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function drawTileInlayBorder(
  ctx: CanvasRenderingContext2D,
  size: number,
  borderHex: string
): void {
  // Subtle recessed dark hairline around each square tile + fine inner bevel for crisp grid definition
  ctx.save();
  ctx.strokeStyle = borderHex;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, size - 32, size - 32);
  ctx.restore();
}

export function createWoodTexture(
  baseHex: string,
  grainHex: string,
  highlightHex: string,
  anisotropy: number,
  seed = 1,
  subtle = false,
  tileBorderHex?: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const lineCount = subtle ? 72 : 120;
  const alphaScale = subtle ? 0.34 : 0.72;

  for (let i = 0; i < lineCount; i++) {
    const y = (i / lineCount) * size;
    const amp = (subtle ? 1.0 : 2.0) + hash2D(i, seed) * (subtle ? 2.2 : 4.2);
    const freq = 0.007 + hash2D(seed, i) * 0.009;
    const phase = hash2D(i * 1.7, seed * 2.3) * Math.PI * 2;

    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) {
      const dy = Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 0.4) * (amp * 0.45);
      ctx.lineTo(x, y + dy);
    }
    ctx.strokeStyle = i % 3 === 0 ? highlightHex : grainHex;
    ctx.globalAlpha = (i % 3 === 0 ? 0.1 : 0.16) * alphaScale;
    ctx.lineWidth = 1 + hash2D(i + 5, seed) * (subtle ? 1.6 : 2.4);
    ctx.stroke();
  }

  if (!subtle) {
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = grainHex;
    for (let i = 0; i < 320; i++) {
      const x = hash2D(i, seed + 11) * size;
      const y = hash2D(seed + 19, i) * size;
      const w = 6 + hash2D(i * 3, seed) * 16;
      ctx.fillRect(x, y, w, 1);
    }
  }

  ctx.globalAlpha = 1;
  if (tileBorderHex) {
    drawTileInlayBorder(ctx, size, tileBorderHex);
  }
  return configureColorTexture(canvas, anisotropy);
}

export function createMarbleTexture(
  baseHex: string,
  veinHex: string,
  softCloudHex: string,
  anisotropy: number,
  seed = 3,
  subtle = false,
  tileBorderHex?: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const cloudAlpha = subtle ? 0.06 : 0.14;
  for (let i = 0; i < 16; i++) {
    const cx = hash2D(i, seed) * size;
    const cy = hash2D(seed, i) * size;
    const r = 70 + hash2D(i + 7, seed + 3) * 140;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, softCloudHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = cloudAlpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const veinCount = subtle ? 6 : 12;
  const veinScale = subtle ? 0.32 : 0.65;
  for (let v = 0; v < veinCount; v++) {
    let x = hash2D(v, seed + 2) * size * 0.4;
    let y = hash2D(seed + 5, v) * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 32; step++) {
      x += size / 26;
      y += Math.sin(step * 0.42 + v * 1.9 + seed) * 7 + (hash2D(step, v + seed) - 0.5) * 6;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = veinHex;
    ctx.globalAlpha = (v % 4 === 0 ? 0.18 : 0.09) * veinScale;
    ctx.lineWidth = v % 4 === 0 ? 1.5 : 0.9;
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  if (tileBorderHex) {
    drawTileInlayBorder(ctx, size, tileBorderHex);
  }
  return configureColorTexture(canvas, anisotropy);
}

export function createBrushedMetalTexture(
  baseHex: string,
  streakHex: string,
  anisotropy: number,
  subtle = false,
  tileBorderHex?: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const count = subtle ? 180 : 320;
  const alphaMax = subtle ? 0.035 : 0.065;
  for (let i = 0; i < count; i++) {
    const y = (i / count) * size;
    ctx.fillStyle = streakHex;
    ctx.globalAlpha = 0.015 + hash2D(i, 9) * alphaMax;
    ctx.fillRect(0, y, size, 1.2);
  }

  ctx.globalAlpha = 1;
  if (tileBorderHex) {
    drawTileInlayBorder(ctx, size, tileBorderHex);
  }
  return configureColorTexture(canvas, anisotropy);
}

export function createCoordinateStripTexture(
  labels: string[],
  textColor: string,
  _bgColor: string,
  anisotropy: number
): THREE.CanvasTexture {
  const width = 2048;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  ctx.font = '700 66px "Inter", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const step = width / labels.length;
  labels.forEach((label, idx) => {
    const cx = step * idx + step / 2;
    const cy = height / 2 + 2;

    // Subtle dark shadow for crisp readability on any wood, stone, or slate bezel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillText(label, cx + 2, cy + 3);

    ctx.fillStyle = textColor;
    ctx.fillText(label, cx, cy);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.18,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
