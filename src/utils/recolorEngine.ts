import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import UPNG from 'upng-js';
import type {
  IconItem,
  LumaBounds,
  PaletteSpec,
  RecolorMode,
  TileBounds,
} from '../types/icon';

export const SRC_BG: [number, number, number] = [223, 228, 231];
export const SRC_FG: [number, number, number] = [82, 97, 104];
export const RASTER_EXTS = ['png', 'jpg', 'jpeg', 'webp'];

export function normalizeHex(val: string): string | null {
  let s = (val || '').trim();
  if (!s.startsWith('#')) s = '#' + s;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) || '#000000';
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

export function baseFileName(p: string): string {
  return String(p || '').split('/').pop()?.split('\\').pop() || '';
}

export function fileExt(name: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

export function exportFormatFor(name: string): { mime: string; ext: string } {
  const ext = fileExt(name);
  if (ext === 'jpg' || ext === 'jpeg') return { mime: 'image/jpeg', ext };
  if (ext === 'webp') return { mime: 'image/webp', ext };
  return { mime: 'image/png', ext: 'png' };
}

export function isZipOrMtzSignature(uint8: Uint8Array): boolean {
  return Boolean(uint8 && uint8.length >= 4 && uint8[0] === 0x50 && uint8[1] === 0x4b);
}

export function detectImageMime(ab: ArrayBuffer): string | null {
  if (!ab || ab.byteLength < 12) return null;
  const h = new Uint8Array(ab.slice(0, 12));
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return 'image/png';
  if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg';
  if (h[8] === 0x57 && h[9] === 0x45 && h[10] === 0x42 && h[11] === 0x50) return 'image/webp';
  return null;
}

export function computeIconLumaBounds(src32: Uint32Array): LumaBounds {
  const hist = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < src32.length; i++) {
    const px = src32[i];
    if (px >>> 24 < 250) continue;
    const r = px & 0xff;
    const g = (px >>> 8) & 0xff;
    const b = (px >>> 16) & 0xff;
    const l = (77 * r + 150 * g + 29 * b) >> 8;
    hist[l < 0 ? 0 : l > 255 ? 255 : l]++;
    total++;
  }
  if (total === 0) {
    for (let i = 0; i < src32.length; i++) {
      const px = src32[i];
      if (px >>> 24 < 16) continue;
      const l = (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;
      hist[l < 0 ? 0 : l > 255 ? 255 : l]++;
      total++;
    }
  }
  if (total === 0) return { lo: 0, hi: 255 };

  const lowTarget = Math.max(1, Math.floor(total * 0.05));
  const highTarget = Math.max(lowTarget + 1, Math.floor(total * 0.95));

  let acc = 0;
  let lo = 0;
  for (let l = 0; l < 256; l++) {
    acc += hist[l];
    if (acc >= lowTarget) {
      lo = l;
      break;
    }
  }

  acc = 0;
  let hi = 255;
  for (let l = 0; l < 256; l++) {
    acc += hist[l];
    if (acc >= highTarget) {
      hi = l;
      break;
    }
  }

  if (hi - lo < 12) {
    return { lo: 0, hi: 255 };
  }
  return { lo, hi };
}

function computeTileBounds(src32: Uint32Array, w: number, h: number): TileBounds {
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (src32[row + x] >>> 24 >= 200) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { minX: 0, maxX: Math.max(0, w - 1), minY: 0, maxY: Math.max(0, h - 1) };
  }
  return { minX, maxX, minY, maxY };
}

function computeEdgeDistance(src32: Uint32Array, w: number, h: number): Uint8Array {
  const len = w * h;
  const dist = new Uint8Array(len);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const isBorderY = y === 0 || y === h - 1;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      if (isBorderY || x === 0 || x === w - 1 || src32[idx] >>> 24 < 200) {
        dist[idx] = 0;
      } else {
        dist[idx] = 255;
      }
    }
  }

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0 && dist[idx - 1] + 1 < d) d = dist[idx - 1] + 1;
      if (y > 0 && dist[idx - w] + 1 < d) d = dist[idx - w] + 1;
      dist[idx] = d;
    }
  }

  for (let y = h - 1; y >= 0; y--) {
    const row = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x + 1 < w && dist[idx + 1] + 1 < d) d = dist[idx + 1] + 1;
      if (y + 1 < h && dist[idx + w] + 1 < d) d = dist[idx + w] + 1;
      dist[idx] = d;
    }
  }

  return dist;
}

function boxBlur1Pass(
  src: Float32Array,
  tmp: Float32Array,
  dst: Float32Array,
  w: number,
  h: number,
  radius: number
): void {
  const win = 2 * radius + 1;
  const invWin = 1 / win;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = src[row] * (radius + 1);
    for (let x = 1; x <= radius; x++) {
      sum += src[row + Math.min(x, w - 1)];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * invWin;
      const outIdx = Math.max(0, x - radius);
      const inIdx = Math.min(w - 1, x + radius + 1);
      sum += src[row + inIdx] - src[row + outIdx];
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = tmp[x] * (radius + 1);
    for (let y = 1; y <= radius; y++) {
      sum += tmp[Math.min(y, h - 1) * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * invWin;
      const outY = Math.max(0, y - radius);
      const inY = Math.min(h - 1, y + radius + 1);
      sum += tmp[inY * w + x] - tmp[outY * w + x];
    }
  }
}

function blurMask(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst1 = new Float32Array(w * h);
  const dst2 = new Float32Array(w * h);
  boxBlur1Pass(src, tmp, dst1, w, h, radius);
  boxBlur1Pass(dst1, tmp, dst2, w, h, Math.max(1, Math.floor(radius * 0.75)));
  return dst2;
}

export function detectSourceBgIsLight(
  src32: Uint32Array,
  w: number,
  h: number,
  bounds?: LumaBounds
): boolean {
  const lumaAt = (px: number) =>
    (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;
  const inset = Math.max(1, Math.round(Math.min(w, h) * 0.04));
  let sum = 0;
  let n = 0;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let x1 = 0;
    while (x1 < w && src32[row + x1] >>> 24 < 200) x1++;
    if (x1 >= w) continue;
    let x2 = w - 1;
    while (x2 > x1 && src32[row + x2] >>> 24 < 200) x2--;
    sum +=
      lumaAt(src32[row + Math.min(x1 + inset, x2)]) +
      lumaAt(src32[row + Math.max(x2 - inset, x1)]);
    n += 2;
  }

  for (let x = 0; x < w; x++) {
    let y1 = 0;
    while (y1 < h && src32[y1 * w + x] >>> 24 < 200) y1++;
    if (y1 >= h) continue;
    let y2 = h - 1;
    while (y2 > y1 && src32[y2 * w + x] >>> 24 < 200) y2--;
    sum +=
      lumaAt(src32[Math.min(y1 + inset, y2) * w + x]) +
      lumaAt(src32[Math.max(y2 - inset, y1) * w + x]);
    n += 2;
  }

  if (!n) return true;
  const mid = bounds ? (bounds.lo + bounds.hi) / 2 : 127.5;
  return sum / n >= mid;
}

type LutSpec =
  | { kind: 'luma'; lut: Uint32Array; fgWeightLut: Float32Array }
  | {
      kind: 'vector';
      lut: Uint32Array;
      vx: number;
      vy: number;
      vz: number;
      invNorm: number;
      baseOffset: number;
    };

export function makeTargetLut(
  dstBg: [number, number, number],
  dstFg: [number, number, number],
  mode: RecolorMode,
  bounds: LumaBounds | undefined,
  darkIsFg: boolean
): LutSpec {
  const bgR = dstBg[0] & 0xff;
  const bgG = dstBg[1] & 0xff;
  const bgB = dstBg[2] & 0xff;
  const fgR = dstFg[0] & 0xff;
  const fgG = dstFg[1] & 0xff;
  const fgB = dstFg[2] & 0xff;
  const bgPack = bgR | (bgG << 8) | (bgB << 16);
  const fgPack = fgR | (fgG << 8) | (fgB << 16);

  const lut = new Uint32Array(256);
  const fgWeightLut = new Float32Array(256);

  if (mode === 'strict2') {
    const mid = bounds ? (bounds.lo + bounds.hi) >> 1 : 128;
    for (let l = 0; l < 256; l++) {
      const isFg = darkIsFg ? l <= mid : l >= mid;
      lut[l] = isFg ? fgPack : bgPack;
      fgWeightLut[l] = isFg ? 1 : 0;
    }
    return { kind: 'luma', lut, fgWeightLut };
  }

  if (mode === 'adaptive') {
    const lo = bounds ? bounds.lo : 0;
    const hi = bounds ? bounds.hi : 255;
    const span = Math.max(1, hi - lo);
    for (let l = 0; l < 256; l++) {
      let t = (l - lo) / span;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const fgWeight = darkIsFg ? 1 - t : t;
      fgWeightLut[l] = fgWeight;
      const r = (bgR + (fgR - bgR) * fgWeight + 0.5) | 0;
      const g = (bgG + (fgG - bgG) * fgWeight + 0.5) | 0;
      const b = (bgB + (fgB - bgB) * fgWeight + 0.5) | 0;
      lut[l] = (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16);
    }
    return { kind: 'luma', lut, fgWeightLut };
  }

  if (mode === 'luma') {
    for (let l = 0; l < 256; l++) {
      const lv = darkIsFg ? l : 255 - l;
      let t = (0.88 - lv / 255) / 0.52;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      fgWeightLut[l] = t;
      const r = (bgR + (fgR - bgR) * t + 0.5) | 0;
      const g = (bgG + (fgG - bgG) * t + 0.5) | 0;
      const b = (bgB + (fgB - bgB) * t + 0.5) | 0;
      lut[l] = (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16);
    }
    return { kind: 'luma', lut, fgWeightLut };
  }

  const vx = SRC_FG[0] - SRC_BG[0];
  const vy = SRC_FG[1] - SRC_BG[1];
  const vz = SRC_FG[2] - SRC_BG[2];
  const vNorm2 = vx * vx + vy * vy + vz * vz || 1;
  const dR = fgR - bgR;
  const dG = fgG - bgG;
  const dB = fgB - bgB;
  for (let k = 0; k < 256; k++) {
    const t = k / 255;
    const r = (bgR + dR * t + 0.5) | 0;
    const g = (bgG + dG * t + 0.5) | 0;
    const b = (bgB + dB * t + 0.5) | 0;
    lut[k] = (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16);
  }
  const baseOffset = SRC_BG[0] * vx + SRC_BG[1] * vy + SRC_BG[2] * vz;
  return { kind: 'vector', lut, vx, vy, vz, invNorm: 1 / vNorm2, baseOffset };
}

export function recolorItemPixels(item: IconItem, paletteSpec: PaletteSpec): void {
  const w = item.width;
  const h = item.height;
  const len = item.src32.length;
  if (!item.dstImageData || item.dstImageData.width !== w || item.dstImageData.height !== h) {
    item.dstImageData = new ImageData(w, h);
    item.dst32 = new Uint32Array(item.dstImageData.data.buffer);
  }

  if (item.isMask) {
    item.dst32!.set(item.src32);
    item.recoloredDataUrl = null;
    item.canvasDirty = true;
    item.previewDirty = true;
    return;
  }

  if (!item.lumaBounds) {
    item.lumaBounds = computeIconLumaBounds(item.src32);
  }

  if (item.bgIsLight === undefined) {
    item.bgIsLight = detectSourceBgIsLight(item.src32, w, h, item.lumaBounds);
  }

  const darkIsFg = paletteSpec.invert ? !item.bgIsLight : item.bgIsLight;
  const spec = makeTargetLut(
    paletteSpec.dstBg,
    paletteSpec.dstFg,
    paletteSpec.mode,
    item.lumaBounds,
    darkIsFg
  );
  const src32 = item.src32;
  const dst32 = item.dst32!;
  const lut = spec.lut;

  if (item.hasTile === undefined) {
    let solid = 0;
    for (let i = 0; i < len; i++) {
      if (src32[i] >>> 24 >= 250) solid++;
    }
    item.hasTile = solid >= len * 0.4;
  }

  const shadowMode = paletteSpec.shadow || 'neutral';
  let shadowLimit = -1;
  if (shadowMode !== 'asis' && item.hasTile && item.bgIsLight) {
    const lo = item.lumaBounds.lo;
    const hi = item.lumaBounds.hi;
    shadowLimit = Math.floor((lo + hi) / 2 - 0.15 * (hi - lo));
  }
  const bgc = paletteSpec.dstBg;
  const shadowRgb =
    (((bgc[0] * 0.3) | 0) & 0xff) |
    ((((bgc[1] * 0.3) | 0) & 0xff) << 8) |
    ((((bgc[2] * 0.3) | 0) & 0xff) << 16);

  const glow = paletteSpec.glow;
  const glowActive =
    glow.enabled &&
    (glow.intensity > 0 || glow.symbolGlow > 0 || glow.rimGlow > 0);
  const needFgMask = glowActive && (glow.intensity > 0 || glow.symbolGlow > 0 || glow.rimGlow > 0);
  const fgWeights = needFgMask ? new Float32Array(len) : null;
  const isShadowMask = needFgMask ? new Uint8Array(len) : null;

  if (spec.kind === 'luma') {
    const fgWeightLut = spec.fgWeightLut;
    for (let i = 0; i < len; i++) {
      const px = src32[i];
      const a = px & 0xff000000;
      if (a === 0) {
        dst32[i] = 0;
        continue;
      }
      const r = px & 0xff;
      const g = (px >>> 8) & 0xff;
      const b = (px >>> 16) & 0xff;
      const l = (77 * r + 150 * g + 29 * b) >> 8;
      if (l < shadowLimit && px >>> 24 < 250) {
        dst32[i] = shadowMode === 'remove' ? 0 : shadowRgb | a;
        if (isShadowMask) isShadowMask[i] = 1;
        continue;
      }
      const cl = l < 0 ? 0 : l > 255 ? 255 : l;
      dst32[i] = lut[cl] | a;
      if (fgWeights) fgWeights[i] = fgWeightLut[cl];
    }
  } else {
    const { vx, vy, vz, invNorm, baseOffset } = spec;
    for (let i = 0; i < len; i++) {
      const px = src32[i];
      const a = px & 0xff000000;
      if (a === 0) {
        dst32[i] = 0;
        continue;
      }
      const r = px & 0xff;
      const g = (px >>> 8) & 0xff;
      const b = (px >>> 16) & 0xff;
      if (
        shadowLimit >= 0 &&
        px >>> 24 < 250 &&
        ((77 * r + 150 * g + 29 * b) >> 8) < shadowLimit
      ) {
        dst32[i] = shadowMode === 'remove' ? 0 : shadowRgb | a;
        if (isShadowMask) isShadowMask[i] = 1;
        continue;
      }
      const t = (r * vx + g * vy + b * vz - baseOffset) * invNorm;
      if (t <= 0) {
        dst32[i] = lut[0] | a;
      } else if (t >= 1) {
        dst32[i] = lut[255] | a;
        if (fgWeights) fgWeights[i] = 1;
      } else {
        dst32[i] = lut[(t * 255 + 0.5) | 0] | a;
        if (fgWeights) fgWeights[i] = t;
      }
    }
  }

  if (glowActive && fgWeights && isShadowMask) {
    if (!item.tileBounds) {
      item.tileBounds = computeTileBounds(src32, w, h);
    }
    if (glow.rimGlow > 0 && !item.edgeDist) {
      item.edgeDist = computeEdgeDistance(src32, w, h);
    }

    let blurredFg: Float32Array | null = null;
    if (glow.symbolGlow > 0) {
      const blurSrc = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        if ((src32[i] >>> 24) >= 24 && !isShadowMask[i]) {
          blurSrc[i] = fgWeights[i];
        }
      }
      const blurRadius = Math.max(2, Math.round(Math.min(w, h) * 0.042));
      blurredFg = blurMask(blurSrc, w, h, blurRadius);
    }

    const tb = item.tileBounds;
    const spanX = Math.max(1, tb.maxX - tb.minX);
    const spanY = Math.max(1, tb.maxY - tb.minY);
    const spread = Math.max(0.25, glow.radius / 100);
    const tileStrength = Math.max(0, Math.min(1, glow.intensity / 100));
    const symStrength = Math.max(0, Math.min(1, glow.symbolGlow / 100)) * 0.9;
    const rimStrength = Math.max(0, Math.min(1, glow.rimGlow / 100)) * 0.68;

    const gR = glow.color[0];
    const gG = glow.color[1];
    const gB = glow.color[2];
    const fgR = paletteSpec.dstFg[0];
    const fgG = paletteSpec.dstFg[1];
    const fgB = paletteSpec.dstFg[2];

    const haloR = gR * 0.45 + fgR * 0.55;
    const haloG = gG * 0.45 + fgG * 0.55;
    const haloB = gB * 0.45 + fgB * 0.55;

    const rimR = gR * 0.65 + fgR * 0.35;
    const rimG = gG * 0.65 + fgG * 0.35;
    const rimB = gB * 0.65 + fgB * 0.35;

    const edgeDist = item.edgeDist;
    const rimThick = Math.max(2, Math.round(Math.min(w, h) * 0.036));
    const invRimThick2 = 1 / (rimThick * rimThick);

    const pos = glow.position;
    let cx = 0.5;
    let cy = 0.96;
    let rx = 0.78 * spread;
    let ry = 0.62 * spread;
    if (pos === 'center') {
      cx = 0.5;
      cy = 0.5;
      rx = 0.62 * spread;
      ry = 0.62 * spread;
    } else if (pos === 'top') {
      cx = 0.5;
      cy = 0.04;
      rx = 0.78 * spread;
      ry = 0.62 * spread;
    } else if (pos === 'bottom-right') {
      cx = 0.86;
      cy = 0.9;
      rx = 0.78 * spread;
      ry = 0.72 * spread;
    }
    const invRx2 = 1 / (rx * rx);
    const invRy2 = 1 / (ry * ry);

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const ny = (y - tb.minY) / spanY;
      const dy = ny - cy;
      const dyTerm = dy * dy * invRy2;

      for (let x = 0; x < w; x++) {
        const i = row + x;
        const px = dst32[i];
        const a = px & 0xff000000;
        if (a === 0 || isShadowMask[i]) continue;

        let r = px & 0xff;
        let g = (px >>> 8) & 0xff;
        let b = (px >>> 16) & 0xff;

        const fgW = fgWeights[i];
        const bgMask = 1 - fgW;

        if (tileStrength > 0 && bgMask > 0.005) {
          const nx = (x - tb.minX) / spanX;
          let falloff = 0;
          if (pos === 'rim') {
            const dxC = (nx - 0.5) * 2;
            const dyC = (ny - 0.5) * 2;
            const radial = Math.min(1, Math.sqrt(dxC * dxC + dyC * dyC) / 1.15);
            falloff = Math.pow(radial, Math.max(1.2, 3.2 - spread * 1.4));
          } else {
            const dx = nx - cx;
            const dist2 = dx * dx * invRx2 + dyTerm;
            falloff = Math.exp(-2.5 * dist2);
          }

          const amt = Math.min(1, tileStrength * falloff) * bgMask;
          if (amt > 0.002) {
            r = r + (gR - r) * amt;
            g = g + (gG - g) * amt;
            b = b + (gB - b) * amt;

            const boost = amt * falloff * 0.2;
            if (boost > 0.002) {
              r += (255 - r) * boost * (gR / 255) * 0.6;
              g += (255 - g) * boost * (gG / 255) * 0.6;
              b += (255 - b) * boost * (gB / 255) * 0.6;
            }
          }
        }

        if (blurredFg && symStrength > 0) {
          const halo = Math.max(0, blurredFg[i] - fgW * 0.72);
          if (halo > 0.005) {
            const hAmt = Math.min(1, halo * symStrength * 1.35) * (1 - fgW * 0.5);
            r = r + (haloR - r) * hAmt;
            g = g + (haloG - g) * hAmt;
            b = b + (haloB - b) * hAmt;
          }
        }

        if (rimStrength > 0 && edgeDist && item.hasTile && (src32[i] >>> 24) >= 200) {
          const d = edgeDist[i];
          if (d < rimThick * 2.2) {
            const rimF = Math.exp(-(d * d) * invRimThick2) * (1 - fgW * 0.75);
            const rAmt = Math.min(1, rimStrength * rimF);
            if (rAmt > 0.004) {
              r = r + (rimR - r) * rAmt;
              g = g + (rimG - g) * rAmt;
              b = b + (rimB - b) * rAmt;
            }
          }
        }

        const ri = r < 0 ? 0 : r > 255 ? 255 : (r + 0.5) | 0;
        const gi = g < 0 ? 0 : g > 255 ? 255 : (g + 0.5) | 0;
        const bi = b < 0 ? 0 : b > 255 ? 255 : (b + 0.5) | 0;
        dst32[i] = ri | (gi << 8) | (bi << 16) | a;
      }
    }
  }

  item.recoloredDataUrl = null;
  item.canvasDirty = true;
  item.previewDirty = true;
}

export function ensureRecoloredCanvas(item: IconItem): HTMLCanvasElement {
  if (!item.recoloredCanvas) {
    item.recoloredCanvas = document.createElement('canvas');
  }
  if (item.recoloredCanvas.width !== item.width || item.recoloredCanvas.height !== item.height) {
    item.recoloredCanvas.width = item.width;
    item.recoloredCanvas.height = item.height;
    item.canvasDirty = true;
  }
  if (item.canvasDirty && item.dstImageData) {
    const ctx = item.recoloredCanvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(item.dstImageData, 0, 0);
    }
    item.canvasDirty = false;
  }
  return item.recoloredCanvas;
}

export function getRecoloredDataUrl(item: IconItem): string {
  if (item.recoloredDataUrl) return item.recoloredDataUrl;
  const srcC = ensureRecoloredCanvas(item);
  item.recoloredDataUrl = srcC.toDataURL('image/png');
  return item.recoloredDataUrl;
}

export function getOriginalDataUrl(item: IconItem): string {
  if (!item.originalDataUrl) {
    item.originalDataUrl = item.canvas.toDataURL('image/png');
  }
  return item.originalDataUrl;
}

export async function decodeBlobToCanvas(
  blob: Blob
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      const w = bitmap.width || 128;
      const h = bitmap.height || 128;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx?.drawImage(bitmap, 0, 0);
      if (typeof bitmap.close === 'function') bitmap.close();
      return { canvas, width: w, height: h };
    }
  } catch {
    // Fallback to Image element decoding
  }

  const objUrl = URL.createObjectURL(blob);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objUrl;
    });
  } catch {
    const ab = await blob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 8192)));
    }
    const b64 = btoa(bin);
    const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/png';
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = `data:${mime};base64,${b64}`;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
  }

  const w = img.naturalWidth || img.width || 128;
  const h = img.naturalHeight || img.height || 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx?.drawImage(img, 0, 0, w, h);
  return { canvas, width: w, height: h };
}

export async function createIconItemFromBlob(
  name: string,
  blob: Blob,
  zipPath: string | null = null
): Promise<IconItem> {
  const rawName = baseFileName(name) || 'icon.png';
  const baseName = rawName;
  const { canvas, width: w, height: h } = await decodeBlobToCanvas(blob);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const imgData = ctx.getImageData(0, 0, w, h);
  const src32 = new Uint32Array(imgData.data.buffer).slice();

  return {
    id: `${baseName.toLowerCase()}__${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: baseName,
    origName: rawName,
    origExt: fileExt(rawName),
    zipPath: zipPath || `res/drawable-xxhdpi/${baseName}`,
    isMask: baseName.toLowerCase() === 'icon_mask.png',
    width: w,
    height: h,
    canvas,
    src32,
    dstImageData: null,
    dst32: null,
    originalDataUrl: null,
    recoloredCanvas: null,
    recoloredDataUrl: null,
    canvasDirty: true,
    previewDirty: true,
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));
}

export async function getExportData(
  item: IconItem
): Promise<{ fileName: string; mime: string; blob: Blob }> {
  let fmt = exportFormatFor(item.name);
  const src = ensureRecoloredCanvas(item);
  let canvas = src;
  if (fmt.mime === 'image/jpeg') {
    canvas = document.createElement('canvas');
    canvas.width = src.width;
    canvas.height = src.height;
    const c = canvas.getContext('2d');
    if (c) {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.drawImage(src, 0, 0);
    }
  }

  let blob: Blob | null = null;
  if (fmt.mime === 'image/png') {
    const ctx = src.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      try {
        const imgData = ctx.getImageData(0, 0, src.width, src.height);
        const rgbaCopy = new Uint8Array(imgData.data.length);
        rgbaCopy.set(imgData.data);
        const encoded = UPNG.encode([rgbaCopy.buffer], src.width, src.height, 256);
        if (encoded && encoded.byteLength > 0) {
          blob = new Blob([encoded], { type: 'image/png' });
        }
      } catch {
        blob = null;
      }
    }
    if (!blob) {
      blob = await canvasToBlob(src, 'image/png');
    }
  } else {
    const quality = fmt.mime === 'image/jpeg' ? 0.92 : fmt.mime === 'image/webp' ? 0.92 : undefined;
    blob = await canvasToBlob(canvas, fmt.mime, quality);
    if (!blob || blob.type !== fmt.mime) {
      blob = await canvasToBlob(src, 'image/png');
      fmt = { mime: 'image/png', ext: 'png' };
    }
  }

  if (!blob) {
    throw new Error('Не удалось экспортировать изображение');
  }
  let fileName = item.name;
  if (fmt.mime === 'image/png' && !/\.png$/i.test(fileName)) {
    fileName = RASTER_EXTS.includes(fileExt(fileName))
      ? fileName.replace(/\.[^.]+$/, '.png')
      : `${fileName}.png`;
  }
  return { fileName, mime: fmt.mime, blob };
}

export function uniqueExportName(rawName: string, usedNames: Set<string>): string {
  let clean = (rawName || 'icon.png').replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!clean) clean = 'icon.png';
  if (!usedNames.has(clean.toLowerCase())) {
    usedNames.add(clean.toLowerCase());
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let idx = 1;
  while (usedNames.has(`${stem}_${idx}${ext}`.toLowerCase())) {
    idx++;
  }
  const unique = `${stem}_${idx}${ext}`;
  usedNames.add(unique.toLowerCase());
  return unique;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file data'));
    reader.readAsDataURL(blob);
  });
}

export async function deliverFile(fileName: string, _mimeType: string, blob: Blob): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });
    await Share.share({
      title: fileName,
      files: [written.uri],
      dialogTitle: fileName,
    });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function createDemoIconBlobs(): Promise<Array<{ name: string; blob: Blob }>> {
  const samples: Array<{ name: string; draw: (ctx: CanvasRenderingContext2D) => void }> = [
    {
      name: 'notes.png',
      draw: (ctx) => {
        ctx.fillStyle = '#dfe4e7';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#8b969c';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        [56, 112, 168, 214].forEach((y) => {
          ctx.beginPath();
          ctx.moveTo(40, y);
          ctx.lineTo(216, y);
          ctx.stroke();
        });
        ctx.fillStyle = '#526168';
        ctx.beginPath();
        ctx.moveTo(215, 15);
        ctx.lineTo(240, 40);
        ctx.lineTo(92, 188);
        ctx.lineTo(58, 198);
        ctx.lineTo(68, 164);
        ctx.closePath();
        ctx.fill();
      },
    },
    {
      name: 'camera.png',
      draw: (ctx) => {
        ctx.fillStyle = '#dfe4e7';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#8b969c';
        ctx.lineWidth = 24;
        ctx.beginPath();
        ctx.arc(128, 128, 86, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#526168';
        ctx.beginPath();
        ctx.arc(128, 128, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dfe4e7';
        ctx.beginPath();
        ctx.arc(128, 128, 14, 0, Math.PI * 2);
        ctx.fill();
      },
    },
    {
      name: 'music.png',
      draw: (ctx) => {
        ctx.fillStyle = '#dfe4e7';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#526168';
        ctx.fillRect(142, 54, 22, 122);
        ctx.beginPath();
        ctx.roundRect(142, 46, 68, 26, 10);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(116, 180, 38, 28, -0.25, 0, Math.PI * 2);
        ctx.fill();
      },
    },
    {
      name: 'settings.png',
      draw: (ctx) => {
        ctx.fillStyle = '#dfe4e7';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#526168';
        ctx.beginPath();
        ctx.arc(128, 128, 68, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          ctx.save();
          ctx.translate(128 + Math.cos(ang) * 74, 128 + Math.sin(ang) * 74);
          ctx.rotate(ang);
          ctx.fillRect(-12, -16, 24, 32);
          ctx.restore();
        }
        ctx.fillStyle = '#dfe4e7';
        ctx.beginPath();
        ctx.arc(128, 128, 28, 0, Math.PI * 2);
        ctx.fill();
      },
    },
  ];

  const out: Array<{ name: string; blob: Blob }> = [];
  for (const s of samples) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) s.draw(ctx);
    const blob = await canvasToBlob(c, 'image/png');
    if (blob) out.push({ name: s.name, blob });
  }
  return out;
}
