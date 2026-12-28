import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import UPNG from 'upng-js';
import type {
  ExportShapeMask,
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

// Reusable scratch buffers to eliminate per-icon GC allocations during slider drags
let _colFalloffX = new Float32Array(0);
let _rowFalloffY = new Float32Array(0);
let _colFalloffX2 = new Float32Array(0);
let _rowFalloffY2 = new Float32Array(0);
let _colMixX = new Float32Array(0);
let _rowMixY = new Float32Array(0);
let _colDx2 = new Float32Array(0);
let _haloRow = new Float32Array(0);
let _halfSrc = new Float32Array(0);
let _halfTmp = new Float32Array(0);
let _halfDst1 = new Float32Array(0);
let _halfDst2 = new Float32Array(0);
let _radialLut = new Float32Array(512);
let _rimEdgeLut = new Float32Array(0);
const _itemSpecKeys = new WeakMap<IconItem, string>();
const _customLockedItems = new WeakSet<IconItem>();
const _originalBackups = new WeakMap<
  IconItem,
  {
    src32: Uint32Array;
    width: number;
    height: number;
    canvas: HTMLCanvasElement;
    originalDataUrl: string | null;
    lumaBounds?: LumaBounds;
    bgIsLight?: boolean;
    hasTile?: boolean;
  }
>();

export type CustomIconMode = 'under-symbol' | 'replace' | 'tile-mask' | 'overlay';
export type CustomBlendMode = 'source-over' | 'screen' | 'multiply' | 'soft-light';

export interface CustomIconOptions {
  mode: CustomIconMode;
  fit: 'cover' | 'contain';
  zoom: number; // 0.5..2.5
  offsetX: number; // -50..50 (%)
  offsetY: number; // -50..50 (%)
  radius: number; // 0..50 (%)
  opacity: number; // 0.1..1
  blur?: number; // 0..16 px
  dim?: number; // 0..85 %
  blendMode?: CustomBlendMode;
  symbolColor?: string; // hex for under-symbol mode
  symbolOpacity?: number; // 0.2..1
  lockRecolor: boolean;
}

export function isIconCustomLocked(item: IconItem): boolean {
  return _customLockedItems.has(item);
}

export function hasOriginalIconBackup(item: IconItem): boolean {
  return _originalBackups.has(item);
}

export function makePaletteSpecKey(paletteSpec: PaletteSpec): string {
  const g = paletteSpec.glow;
  const g2 =
    g.useSecondColor && g.secondColor
      ? `1:${g.secondColor[0]},${g.secondColor[1]},${g.secondColor[2]}`
      : '0';
  const oc = paletteSpec.outlineColor;
  const fx = `${paletteSpec.symbolScale ?? 100}|${paletteSpec.outlineWidth ?? 0}|${oc ? `${oc[0]},${oc[1]},${oc[2]}` : '255,255,255'}|${paletteSpec.shadowBlur ?? 0}|${paletteSpec.shadowOpacity ?? 35}|${paletteSpec.autoCrop ? 1 : 0}`;
  return `${paletteSpec.dstBg[0]},${paletteSpec.dstBg[1]},${paletteSpec.dstBg[2]}|${paletteSpec.dstFg[0]},${paletteSpec.dstFg[1]},${paletteSpec.dstFg[2]}|${paletteSpec.mode}|${paletteSpec.invert ? 1 : 0}|${paletteSpec.autoDetectPolarity === false ? 0 : 1}|${paletteSpec.shadow}|${g.enabled ? 1 : 0}|${g.color[0]},${g.color[1]},${g.color[2]}|${g.position}|${g.intensity}|${g.radius}|${g.symbolGlow}|${g.rimGlow}|${g2}|${g.softness ?? 69}|${g.centerFill ?? 0}|${g.offsetX ?? 0}|${g.offsetY ?? 0}|${g.rimThickness ?? 36}|${g.coreBoost ?? 50}|${g.blend ?? 'normal'}|${fx}`;
}

export function isItemUpToDate(item: IconItem, specKey: string): boolean {
  return (
    Boolean(item.excluded) ||
    Boolean(item.customColorApplied) ||
    _customLockedItems.has(item) ||
    (Boolean(item.dstImageData) && _itemSpecKeys.get(item) === specKey)
  );
}

export function getItemSpecKey(item: IconItem): string | undefined {
  return _itemSpecKeys.get(item);
}

function getBlurShift(w: number, h: number): number {
  const maxDim = w > h ? w : h;
  if (maxDim >= 192) return 2;
  if (maxDim >= 64) return 1;
  return 0;
}

function ensureFloatBuf(buf: Float32Array<ArrayBuffer>, size: number): Float32Array<ArrayBuffer> {
  return buf.length >= size ? buf : new Float32Array(size);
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
      sum += src[row + (x < w ? x : w - 1)];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * invWin;
      const outIdx = x - radius;
      const inIdx = x + radius + 1;
      sum += src[row + (inIdx < w ? inIdx : w - 1)] - src[row + (outIdx > 0 ? outIdx : 0)];
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = tmp[x] * (radius + 1);
    for (let y = 1; y <= radius; y++) {
      sum += tmp[(y < h ? y : h - 1) * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * invWin;
      const outY = y - radius;
      const inY = y + radius + 1;
      sum += tmp[(inY < h ? inY : h - 1) * w + x] - tmp[(outY > 0 ? outY : 0) * w + x];
    }
  }
}

function ensureHalfResBlur(
  item: IconItem,
  fgMask: Uint8Array,
  shadowMask: Uint8Array,
  blurCacheKey: string
): void {
  if (item.blurHalf && item.blurCacheKey === blurCacheKey) {
    return;
  }

  const w = item.width;
  const h = item.height;
  const src32 = item.src32;
  const shift = getBlurShift(w, h);
  const step = 1 << shift;
  const hw = shift > 0 ? (w + step - 1) >> shift : w;
  const hh = shift > 0 ? (h + step - 1) >> shift : h;
  const hLen = hw * hh;

  _halfSrc = ensureFloatBuf(_halfSrc, hLen);
  _halfTmp = ensureFloatBuf(_halfTmp, hLen);
  _halfDst1 = ensureFloatBuf(_halfDst1, hLen);
  _halfDst2 = ensureFloatBuf(_halfDst2, hLen);

  if (shift === 2) {
    // 4-tap stratified downsample of each 4x4 block (4x faster than 16 taps, identical soft halo)
    for (let hy = 0; hy < hh; hy++) {
      const y0 = hy << 2;
      const y1 = y0 + 2 < h ? y0 + 2 : y0;
      const row0 = y0 * w;
      const row1 = y1 * w;
      const hRow = hy * hw;
      for (let hx = 0; hx < hw; hx++) {
        const x0 = hx << 2;
        const x1 = x0 + 2 < w ? x0 + 2 : x0;
        let acc = 0;
        let i = row0 + x0;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        i = row0 + x1;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        i = row1 + x0;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        i = row1 + x1;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        _halfSrc[hRow + hx] = acc * 0.25;
      }
    }
  } else if (shift === 1) {
    for (let hy = 0; hy < hh; hy++) {
      const y0 = hy << 1;
      const y1 = y0 + 1 < h ? y0 + 1 : y0;
      const row0 = y0 * w;
      const row1 = y1 * w;
      const hRow = hy * hw;
      for (let hx = 0; hx < hw; hx++) {
        const x0 = hx << 1;
        const x1 = x0 + 1 < w ? x0 + 1 : x0;
        let acc = 0;
        let i = row0 + x0;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        i = row0 + x1;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        i = row1 + x0;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        i = row1 + x1;
        if (src32[i] >>> 24 >= 24 && !shadowMask[i]) acc += fgMask[i];
        _halfSrc[hRow + hx] = acc * 0.25;
      }
    }
  } else {
    for (let i = 0; i < hLen; i++) {
      _halfSrc[i] = src32[i] >>> 24 >= 24 && !shadowMask[i] ? fgMask[i] : 0;
    }
  }

  const baseRadius = Math.max(2, Math.round(Math.min(w, h) * 0.042));
  const r1 = Math.max(1, shift > 0 ? Math.round(baseRadius / step) : baseRadius);
  const r2 = Math.max(1, Math.floor(r1 * 0.75));
  boxBlur1Pass(_halfSrc, _halfTmp, _halfDst1, hw, hh, r1);
  boxBlur1Pass(_halfDst1, _halfTmp, _halfDst2, hw, hh, r2);

  if (!item.blurHalf || item.blurHalf.length !== hLen) {
    item.blurHalf = new Uint8Array(hLen);
  }
  const out = item.blurHalf;
  for (let i = 0; i < hLen; i++) {
    const v = _halfDst2[i];
    out[i] = v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
  }
  item.blurHalfW = hw;
  item.blurHalfH = hh;
  item.blurCacheKey = blurCacheKey;
}

export function detectSourceBgIsLight(
  src32: Uint32Array,
  w: number,
  h: number,
  bounds?: LumaBounds,
  hasTile?: boolean
): boolean {
  const lumaAt = (px: number) =>
    (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;

  // If icon has no solid background plate (floating transparent glyph),
  // non-transparent pixels are the glyph itself.
  if (hasTile === false) {
    let glyphLumaSum = 0;
    let glyphCount = 0;
    for (let i = 0; i < src32.length; i++) {
      const px = src32[i];
      if (px >>> 24 >= 140) {
        glyphLumaSum += lumaAt(px);
        glyphCount++;
      }
    }
    if (glyphCount > 0) {
      const avg = glyphLumaSum / glyphCount;
      // If glyph is dark (avg < 128), dark is FG (return true)
      // If glyph is light (avg >= 128), light is FG, so darkIsFg is false
      return avg < 128;
    }
  }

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
  | { kind: 'luma'; lut: Uint32Array; fgWeightByteLut: Uint8Array }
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
  const fgWeightByteLut = new Uint8Array(256);

  if (mode === 'strict2') {
    const mid = bounds ? (bounds.lo + bounds.hi) >> 1 : 128;
    for (let l = 0; l < 256; l++) {
      const isFg = darkIsFg ? l <= mid : l >= mid;
      lut[l] = isFg ? fgPack : bgPack;
      fgWeightByteLut[l] = isFg ? 255 : 0;
    }
    return { kind: 'luma', lut, fgWeightByteLut };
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
      fgWeightByteLut[l] = (fgWeight * 255 + 0.5) | 0;
      const r = (bgR + (fgR - bgR) * fgWeight + 0.5) | 0;
      const g = (bgG + (fgG - bgG) * fgWeight + 0.5) | 0;
      const b = (bgB + (fgB - bgB) * fgWeight + 0.5) | 0;
      lut[l] = (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16);
    }
    return { kind: 'luma', lut, fgWeightByteLut };
  }

  if (mode === 'xiaomi') {
    // Exact MIUI/HyperOS IconCustomizer GrayScale formula:
    // L = (77*R + 150*G + 29*B) >> 8, linear lerp across full [0..255] range.
    for (let l = 0; l < 256; l++) {
      const t = darkIsFg ? 1 - l / 255 : l / 255;
      fgWeightByteLut[l] = (t * 255 + 0.5) | 0;
      const r = (bgR + (fgR - bgR) * t + 0.5) | 0;
      const g = (bgG + (fgG - bgG) * t + 0.5) | 0;
      const b = (bgB + (fgB - bgB) * t + 0.5) | 0;
      lut[l] = (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16);
    }
    return { kind: 'luma', lut, fgWeightByteLut };
  }

  if (mode === 'luma') {
    for (let l = 0; l < 256; l++) {
      const lv = darkIsFg ? l : 255 - l;
      let t = (0.88 - lv / 255) / 0.52;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      fgWeightByteLut[l] = (t * 255 + 0.5) | 0;
      const r = (bgR + (fgR - bgR) * t + 0.5) | 0;
      const g = (bgG + (fgG - bgG) * t + 0.5) | 0;
      const b = (bgB + (fgB - bgB) * t + 0.5) | 0;
      lut[l] = (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16);
    }
    return { kind: 'luma', lut, fgWeightByteLut };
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

export function recolorItemPixels(
  item: IconItem,
  paletteSpec: PaletteSpec,
  force = false
): boolean {
  const specKey = makePaletteSpecKey(paletteSpec);
  if ((_customLockedItems.has(item) || (item.customColorApplied && !force)) && item.dstImageData) {
    return false;
  }
  if (!force && item.dstImageData && _itemSpecKeys.get(item) === specKey) {
    return false;
  }

  const w = item.width;
  const h = item.height;
  const len = item.src32.length;
  if (!item.dstImageData || item.dstImageData.width !== w || item.dstImageData.height !== h) {
    item.dstImageData = new ImageData(w, h);
    item.dst32 = new Uint32Array(item.dstImageData.data.buffer);
  }

  if (item.isMask || item.excluded) {
    item.dst32!.set(item.src32);
    item.recoloredDataUrl = null;
    item.canvasDirty = true;
    item.previewDirty = true;
    _itemSpecKeys.set(item, specKey);
    return true;
  }

  if (!item.lumaBounds) {
    item.lumaBounds = computeIconLumaBounds(item.src32);
  }

  const src32 = item.src32;

  if (item.hasTile === undefined) {
    let solid = 0;
    for (let i = 0; i < len; i++) {
      if (src32[i] >>> 24 >= 250) solid++;
    }
    item.hasTile = solid >= len * 0.4;
  }

  if (item.bgIsLight === undefined) {
    item.bgIsLight = detectSourceBgIsLight(src32, w, h, item.lumaBounds, item.hasTile);
  }

  const useAutoPolarity = paletteSpec.autoDetectPolarity !== false;
  const effectiveBgIsLight = useAutoPolarity ? item.bgIsLight : false;
  const darkIsFg = paletteSpec.invert ? !effectiveBgIsLight : effectiveBgIsLight;
  const spec = makeTargetLut(
    paletteSpec.dstBg,
    paletteSpec.dstFg,
    paletteSpec.mode,
    item.lumaBounds,
    darkIsFg
  );
  const dst32 = item.dst32!;
  const lut = spec.lut;

  const shadowMode = paletteSpec.shadow || 'neutral';
  const useShadow = shadowMode !== 'asis' && item.hasTile && effectiveBgIsLight;
  let shadowLimit = -1;
  if (useShadow) {
    const lo = item.lumaBounds.lo;
    const hi = item.lumaBounds.hi;
    shadowLimit = Math.floor((lo + hi) / 2 - 0.15 * (hi - lo));
  }
  const bgc = paletteSpec.dstBg;
  const shadowRgb =
    (((bgc[0] * 0.3) | 0) & 0xff) |
    ((((bgc[1] * 0.3) | 0) & 0xff) << 8) |
    ((((bgc[2] * 0.3) | 0) & 0xff) << 16);
  const removeShadow = shadowMode === 'remove';

  const glow = paletteSpec.glow;
  const glowActive =
    glow.enabled &&
    (glow.intensity > 0 || glow.symbolGlow > 0 || glow.rimGlow > 0);

  const maskKey = `${paletteSpec.mode}|${paletteSpec.invert ? 1 : 0}|${useShadow ? 1 : 0}`;
  const needBuildMasks = glowActive && (!item.fgMask || !item.shadowMask || item.maskCacheKey !== maskKey);

  let fgMask: Uint8Array | null = null;
  let shadowMask: Uint8Array | null = null;
  if (glowActive) {
    if (!item.fgMask || item.fgMask.length !== len) {
      item.fgMask = new Uint8Array(len);
    }
    if (!item.shadowMask || item.shadowMask.length !== len) {
      item.shadowMask = new Uint8Array(len);
    }
    if (needBuildMasks) {
      item.fgMask.fill(0);
      item.shadowMask.fill(0);
    }
    fgMask = item.fgMask;
    shadowMask = item.shadowMask;
  }

  const canFuseLumaGlow = glowActive && !needBuildMasks && spec.kind === 'luma';

  if (!canFuseLumaGlow) {
    if (spec.kind === 'luma') {
      const fgWeightByteLut = spec.fgWeightByteLut;
      if (needBuildMasks && fgMask && shadowMask) {
        if (shadowLimit >= 0) {
          for (let i = 0; i < len; i++) {
            const px = src32[i];
            const a = px & 0xff000000;
            if (a === 0) {
              dst32[i] = 0;
              continue;
            }
            const l = (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;
            if (l < shadowLimit && px >>> 24 < 250) {
              dst32[i] = removeShadow ? 0 : shadowRgb | a;
              shadowMask[i] = 1;
              continue;
            }
            const cl = l < 0 ? 0 : l > 255 ? 255 : l;
            dst32[i] = lut[cl] | a;
            fgMask[i] = fgWeightByteLut[cl];
          }
        } else {
          for (let i = 0; i < len; i++) {
            const px = src32[i];
            const a = px & 0xff000000;
            if (a === 0) {
              dst32[i] = 0;
              continue;
            }
            const l = (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;
            const cl = l < 0 ? 0 : l > 255 ? 255 : l;
            dst32[i] = lut[cl] | a;
            fgMask[i] = fgWeightByteLut[cl];
          }
        }
        item.maskCacheKey = maskKey;
      } else {
        if (shadowLimit >= 0) {
          for (let i = 0; i < len; i++) {
            const px = src32[i];
            const a = px & 0xff000000;
            if (a === 0) {
              dst32[i] = 0;
              continue;
            }
            const l = (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;
            if (l < shadowLimit && px >>> 24 < 250) {
              dst32[i] = removeShadow ? 0 : shadowRgb | a;
              continue;
            }
            dst32[i] = lut[l < 0 ? 0 : l > 255 ? 255 : l] | a;
          }
        } else {
          for (let i = 0; i < len; i++) {
            const px = src32[i];
            const a = px & 0xff000000;
            if (a === 0) {
              dst32[i] = 0;
              continue;
            }
            const l = (77 * (px & 0xff) + 150 * ((px >>> 8) & 0xff) + 29 * ((px >>> 16) & 0xff)) >> 8;
            dst32[i] = lut[l < 0 ? 0 : l > 255 ? 255 : l] | a;
          }
        }
      }
    } else {
      const { vx, vy, vz, invNorm, baseOffset } = spec;
      if (needBuildMasks && fgMask && shadowMask) {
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
            dst32[i] = removeShadow ? 0 : shadowRgb | a;
            shadowMask[i] = 1;
            continue;
          }
          const t = (r * vx + g * vy + b * vz - baseOffset) * invNorm;
          if (t <= 0) {
            dst32[i] = lut[0] | a;
          } else if (t >= 1) {
            dst32[i] = lut[255] | a;
            fgMask[i] = 255;
          } else {
            const idx = (t * 255 + 0.5) | 0;
            dst32[i] = lut[idx] | a;
            fgMask[i] = idx;
          }
        }
        item.maskCacheKey = maskKey;
      } else {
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
            dst32[i] = removeShadow ? 0 : shadowRgb | a;
            continue;
          }
          const t = (r * vx + g * vy + b * vz - baseOffset) * invNorm;
          if (t <= 0) {
            dst32[i] = lut[0] | a;
          } else if (t >= 1) {
            dst32[i] = lut[255] | a;
          } else {
            dst32[i] = lut[(t * 255 + 0.5) | 0] | a;
          }
        }
      }
    }
  }

  if (glowActive && fgMask && shadowMask) {
    if (!item.tileBounds) {
      item.tileBounds = computeTileBounds(src32, w, h);
    }
    const useRim = glow.rimGlow > 0 && Boolean(item.hasTile);
    if (useRim && !item.edgeDist) {
      item.edgeDist = computeEdgeDistance(src32, w, h);
    }

    const useHalo = glow.symbolGlow > 0;
    if (useHalo) {
      ensureHalfResBlur(item, fgMask, shadowMask, maskKey);
    }

    const tb = item.tileBounds;
    const spanX = Math.max(1, tb.maxX - tb.minX);
    const spanY = Math.max(1, tb.maxY - tb.minY);
    const invSpanX = 1 / spanX;
    const invSpanY = 1 / spanY;
    const spread = Math.max(0.25, glow.radius / 100);
    const tileStrength = Math.max(0, Math.min(1, glow.intensity / 100));
    const useTile = tileStrength > 0;
    const symStrength = Math.max(0, Math.min(1, glow.symbolGlow / 100)) * 0.9 * 1.35;
    const rimStrength = Math.max(0, Math.min(1, glow.rimGlow / 100)) * 0.68;

    const gR = glow.color[0];
    const gG = glow.color[1];
    const gB = glow.color[2];
    const useSecond = Boolean(glow.useSecondColor && glow.secondColor);
    const g2R = useSecond && glow.secondColor ? glow.secondColor[0] : gR;
    const g2G = useSecond && glow.secondColor ? glow.secondColor[1] : gG;
    const g2B = useSecond && glow.secondColor ? glow.secondColor[2] : gB;
    const dGR = g2R - gR;
    const dGG = g2G - gG;
    const dGB = g2B - gB;

    const fgR = paletteSpec.dstFg[0];
    const fgG = paletteSpec.dstFg[1];
    const fgB = paletteSpec.dstFg[2];

    const softness = Math.max(15, Math.min(100, glow.softness ?? 69));
    const centerFill = Math.max(0, Math.min(1, (glow.centerFill ?? 0) / 100));
    const negK = -(1.2 + (1 - softness / 100) * 4.2);
    const ox = (glow.offsetX ?? 0) / 100;
    const oy = (glow.offsetY ?? 0) / 100;
    const coreFactor = Math.max(0, Math.min(100, glow.coreBoost ?? 50)) / 50;
    const boostScale = 0.12 * coreFactor;
    const glowBlend = glow.blend || 'normal';
    const isScreenBlend = glowBlend === 'screen';
    const isAddBlend = glowBlend === 'add';
    const inv255 = 1 / 255;

    const boostR = (gR / 255) * boostScale;
    const boostG = (gG / 255) * boostScale;
    const boostB = (gB / 255) * boostScale;

    const haloR = gR * 0.45 + fgR * 0.55;
    const haloG = gG * 0.45 + fgG * 0.55;
    const haloB = gB * 0.45 + fgB * 0.55;
    const halo2R = g2R * 0.45 + fgR * 0.55;
    const halo2G = g2G * 0.45 + fgG * 0.55;
    const halo2B = g2B * 0.45 + fgB * 0.55;

    const rimR = gR * 0.65 + fgR * 0.35;
    const rimG = gG * 0.65 + fgG * 0.35;
    const rimB = gB * 0.65 + fgB * 0.35;
    const rim2R = g2R * 0.65 + fgR * 0.35;
    const rim2G = g2G * 0.65 + fgG * 0.35;
    const rim2B = g2B * 0.65 + fgB * 0.35;

    const pos = glow.position;
    const isRimMode = pos === 'rim';
    const isSidesMode = pos === 'sides';
    const isTopBottomMode = pos === 'top-bottom';
    const isCornersMode = pos === 'corners';
    const useVerticalMix =
      useSecond && (isTopBottomMode || pos === 'left' || pos === 'right');
    const useHorizontalMix = useSecond && !useVerticalMix && !isCornersMode;

    let radialLut: Float32Array | null = null;
    const invRadialMax2 = 1 / (1.15 * 1.15);

    if (useSecond) {
      if (useHorizontalMix) {
        _colMixX = ensureFloatBuf(_colMixX, w);
        for (let x = 0; x < w; x++) {
          const nx = (x - tb.minX) * invSpanX;
          _colMixX[x] = nx <= 0 ? 0 : nx >= 1 ? 1 : nx;
        }
      }
      if (useVerticalMix) {
        _rowMixY = ensureFloatBuf(_rowMixY, h);
        for (let y = 0; y < h; y++) {
          const ny = (y - tb.minY) * invSpanY;
          _rowMixY[y] = ny <= 0 ? 0 : ny >= 1 ? 1 : ny;
        }
      }
    }

    if (useTile) {
      if (isRimMode) {
        const expPower = Math.max(
          1.1,
          3.2 - spread * 1.4 + (1 - softness / 100) * 1.1
        );
        radialLut = _radialLut;
        for (let k = 0; k < 512; k++) {
          radialLut[k] = Math.pow(Math.sqrt(k / 511), expPower);
        }
        _colDx2 = ensureFloatBuf(_colDx2, w);
        for (let x = 0; x < w; x++) {
          const dxC = ((x - tb.minX) * invSpanX - (0.5 + ox)) * 2;
          _colDx2[x] = dxC * dxC;
        }
      } else if (isSidesMode) {
        const rx = 0.62 * spread;
        const ry = 0.78 * spread;
        const kX = negK / (rx * rx);
        const kY = negK / (ry * ry);
        const cxL = 0.04 + ox;
        const cxR = 0.96 + ox;
        const cy = 0.5 + oy;
        _colFalloffX = ensureFloatBuf(_colFalloffX, w);
        _rowFalloffY = ensureFloatBuf(_rowFalloffY, h);
        if (useSecond) {
          _colMixX = ensureFloatBuf(_colMixX, w);
        }
        for (let x = 0; x < w; x++) {
          const nx = (x - tb.minX) * invSpanX;
          const dxL = nx - cxL;
          const dxR = nx - cxR;
          const eL = Math.exp(dxL * dxL * kX);
          const eR = Math.exp(dxR * dxR * kX);
          _colFalloffX[x] = eL > eR ? eL : eR;
          if (useSecond) {
            const denom = eL + eR;
            _colMixX[x] = denom > 1e-12 ? eR / denom : nx <= 0 ? 0 : nx >= 1 ? 1 : nx;
          }
        }
        for (let y = 0; y < h; y++) {
          const dy = (y - tb.minY) * invSpanY - cy;
          _rowFalloffY[y] = Math.exp(dy * dy * kY);
        }
      } else if (isTopBottomMode) {
        const rx = 0.78 * spread;
        const ry = 0.62 * spread;
        const kX = negK / (rx * rx);
        const kY = negK / (ry * ry);
        const cx = 0.5 + ox;
        const cyT = 0.04 + oy;
        const cyB = 0.96 + oy;
        _colFalloffX = ensureFloatBuf(_colFalloffX, w);
        _rowFalloffY = ensureFloatBuf(_rowFalloffY, h);
        if (useSecond) {
          _rowMixY = ensureFloatBuf(_rowMixY, h);
        }
        for (let x = 0; x < w; x++) {
          const dx = (x - tb.minX) * invSpanX - cx;
          _colFalloffX[x] = Math.exp(dx * dx * kX);
        }
        for (let y = 0; y < h; y++) {
          const ny = (y - tb.minY) * invSpanY;
          const dyT = ny - cyT;
          const dyB = ny - cyB;
          const eT = Math.exp(dyT * dyT * kY);
          const eB = Math.exp(dyB * dyB * kY);
          _rowFalloffY[y] = eT > eB ? eT : eB;
          if (useSecond) {
            const denom = eT + eB;
            _rowMixY[y] = denom > 1e-12 ? eB / denom : ny <= 0 ? 0 : ny >= 1 ? 1 : ny;
          }
        }
      } else if (isCornersMode) {
        const rx = 0.74 * spread;
        const ry = 0.74 * spread;
        const kX = negK / (rx * rx);
        const kY = negK / (ry * ry);
        const c1x = 0.08 + ox;
        const c1y = 0.08 + oy;
        const c2x = 0.92 + ox;
        const c2y = 0.92 + oy;
        _colFalloffX = ensureFloatBuf(_colFalloffX, w);
        _rowFalloffY = ensureFloatBuf(_rowFalloffY, h);
        _colFalloffX2 = ensureFloatBuf(_colFalloffX2, w);
        _rowFalloffY2 = ensureFloatBuf(_rowFalloffY2, h);
        for (let x = 0; x < w; x++) {
          const nx = (x - tb.minX) * invSpanX;
          const dx1 = nx - c1x;
          const dx2 = nx - c2x;
          _colFalloffX[x] = Math.exp(dx1 * dx1 * kX);
          _colFalloffX2[x] = Math.exp(dx2 * dx2 * kX);
        }
        for (let y = 0; y < h; y++) {
          const ny = (y - tb.minY) * invSpanY;
          const dy1 = ny - c1y;
          const dy2 = ny - c2y;
          _rowFalloffY[y] = Math.exp(dy1 * dy1 * kY);
          _rowFalloffY2[y] = Math.exp(dy2 * dy2 * kY);
        }
      } else {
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
        } else if (pos === 'left') {
          cx = 0.04;
          cy = 0.5;
          rx = 0.62 * spread;
          ry = 0.78 * spread;
        } else if (pos === 'right') {
          cx = 0.96;
          cy = 0.5;
          rx = 0.62 * spread;
          ry = 0.78 * spread;
        } else if (pos === 'bottom-right') {
          cx = 0.86;
          cy = 0.9;
          rx = 0.78 * spread;
          ry = 0.72 * spread;
        } else if (pos === 'bottom-left') {
          cx = 0.14;
          cy = 0.9;
          rx = 0.78 * spread;
          ry = 0.72 * spread;
        } else if (pos === 'top-left') {
          cx = 0.14;
          cy = 0.1;
          rx = 0.78 * spread;
          ry = 0.72 * spread;
        } else if (pos === 'top-right') {
          cx = 0.86;
          cy = 0.1;
          rx = 0.78 * spread;
          ry = 0.72 * spread;
        }
        cx += ox;
        cy += oy;
        const kX = negK / (rx * rx);
        const kY = negK / (ry * ry);

        _colFalloffX = ensureFloatBuf(_colFalloffX, w);
        _rowFalloffY = ensureFloatBuf(_rowFalloffY, h);
        for (let x = 0; x < w; x++) {
          const dx = (x - tb.minX) * invSpanX - cx;
          _colFalloffX[x] = Math.exp(dx * dx * kX);
        }
        for (let y = 0; y < h; y++) {
          const dy = (y - tb.minY) * invSpanY - cy;
          _rowFalloffY[y] = Math.exp(dy * dy * kY);
        }
      }
    }

    const edgeDist = item.edgeDist;
    const rimPct = Math.max(15, Math.min(100, glow.rimThickness ?? 36));
    const rimThick = Math.max(
      1.5,
      Math.min(w, h) * (0.012 + (rimPct / 100) * 0.068)
    );
    const rimMaxD = Math.ceil(rimThick * 2.2);
    let rimEdgeLut: Float32Array | null = null;
    if (useRim && edgeDist) {
      const invRimThick2 = 1 / (rimThick * rimThick);
      _rimEdgeLut = ensureFloatBuf(_rimEdgeLut, rimMaxD + 1);
      rimEdgeLut = _rimEdgeLut;
      for (let d = 0; d < rimMaxD; d++) {
        rimEdgeLut[d] = Math.exp(-(d * d) * invRimThick2) * rimStrength;
      }
    }

    const blurHalf = useHalo ? item.blurHalf ?? null : null;
    const hw = item.blurHalfW || w;
    const hh = item.blurHalfH || h;
    const shift = getBlurShift(w, h);
    const stepMask = (1 << shift) - 1;
    const invStep = shift > 0 ? 1 / (1 << shift) : 1;

    if (blurHalf && shift > 0) {
      _haloRow = ensureFloatBuf(_haloRow, w);
    }

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const rowFalloffY = useTile && !isRimMode ? _rowFalloffY[y] : 0;
      const rowFalloffY2 = useTile && isCornersMode ? _rowFalloffY2[y] : 0;
      const rowScaledTile = rowFalloffY * tileStrength;
      const rowHasTile =
        centerFill > 0 ? useTile : isRimMode || isCornersMode ? useTile : rowScaledTile > 0.002;
      const rowHasBoost =
        rowHasTile && !isRimMode && !isCornersMode && boostScale > 0 && rowScaledTile > 0.015;
      const dyC = isRimMode ? ((y - tb.minY) * invSpanY - (0.5 + oy)) * 2 : 0;
      const dyC2 = dyC * dyC;
      const rowMixVal = useVerticalMix ? _rowMixY[y] : 0;

      // Pre-upsample one row of the low-res blur buffer (eliminates 4-way branching per pixel)
      let useHaloRowBuf = false;
      let directBlurRowOffset = 0;
      if (blurHalf) {
        if (shift > 0) {
          useHaloRowBuf = true;
          const hy0 = y >> shift;
          const hy1 = hy0 + 1 < hh ? hy0 + 1 : hy0;
          const yf = (y & stepMask) * invStep;
          const invYf = 1 - yf;
          const bRow0 = hy0 * hw;
          const bRow1 = hy1 * hw;
          const haloRow = _haloRow;
          for (let x = 0; x < w; x++) {
            const hx0 = x >> shift;
            const hx1 = hx0 + 1 < hw ? hx0 + 1 : hx0;
            const xf = (x & stepMask) * invStep;
            const top = blurHalf[bRow0 + hx0] * (1 - xf) + blurHalf[bRow0 + hx1] * xf;
            const bot = yf > 0 ? blurHalf[bRow1 + hx0] * (1 - xf) + blurHalf[bRow1 + hx1] * xf : top;
            haloRow[x] = (top * invYf + bot * yf) * inv255;
          }
        } else {
          directBlurRowOffset = y * hw;
        }
      }

      const haloRow = _haloRow;
      const rowBoostR = rowFalloffY * boostR;
      const rowBoostG = rowFalloffY * boostG;
      const rowBoostB = rowFalloffY * boostB;

      for (let x = 0; x < w; x++) {
        const i = row + x;
        let basePx: number;
        let a: number;

        if (canFuseLumaGlow) {
          const spx = src32[i];
          a = spx & 0xff000000;
          if (a === 0) {
            dst32[i] = 0;
            continue;
          }
          if (shadowMask[i]) {
            dst32[i] = removeShadow ? 0 : shadowRgb | a;
            continue;
          }
          const l = (77 * (spx & 0xff) + 150 * ((spx >>> 8) & 0xff) + 29 * ((spx >>> 16) & 0xff)) >> 8;
          basePx = lut[l < 0 ? 0 : l > 255 ? 255 : l];
        } else {
          basePx = dst32[i];
          a = basePx & 0xff000000;
          if (a === 0 || shadowMask[i]) continue;
        }

        const fgByte = fgMask[i];
        const fgW = fgByte * inv255;
        const bgMask = 1 - fgW;

        let changed = false;
        let r = 0;
        let g = 0;
        let b = 0;

        let mixT = 0;
        if (useSecond) {
          if (useHorizontalMix) mixT = _colMixX[x];
          else if (useVerticalMix) mixT = rowMixVal;
        }

        if (rowHasTile && fgByte < 254) {
          let fx = 0;
          let rawF = 0;
          if (radialLut) {
            const r2 = (_colDx2[x] + dyC2) * invRadialMax2;
            const ri = r2 >= 1 ? 511 : (r2 * 511) | 0;
            fx = radialLut[ri];
            rawF = fx;
          } else if (isCornersMode) {
            const e1 = _colFalloffX[x] * rowFalloffY;
            const e2 = _colFalloffX2[x] * rowFalloffY2;
            fx = e1 > e2 ? e1 : e2;
            rawF = fx;
            if (useSecond) {
              const denom = e1 + e2;
              if (denom > 1e-12) {
                mixT = e2 / denom;
              } else {
                const nx = (x - tb.minX) * invSpanX;
                const ny = (y - tb.minY) * invSpanY;
                const d1 = (nx - (0.08 + ox)) * (nx - (0.08 + ox)) + (ny - (0.08 + oy)) * (ny - (0.08 + oy));
                const d2 = (nx - (0.92 + ox)) * (nx - (0.92 + ox)) + (ny - (0.92 + oy)) * (ny - (0.92 + oy));
                const sumD = d1 + d2;
                mixT = sumD > 1e-6 ? d1 / sumD : 0.5;
              }
            }
          } else {
            fx = _colFalloffX[x];
            rawF = rowFalloffY * fx;
          }
          const effF = centerFill > 0 ? centerFill + (1 - centerFill) * rawF : rawF;
          const scaled = tileStrength * effF;
          const amt = (scaled < 1 ? scaled : 1) * bgMask;
          if (amt > 0.002) {
            r = basePx & 0xff;
            g = (basePx >>> 8) & 0xff;
            b = (basePx >>> 16) & 0xff;
            changed = true;
            const curGR = useSecond ? gR + dGR * mixT : gR;
            const curGG = useSecond ? gG + dGG * mixT : gG;
            const curGB = useSecond ? gB + dGB * mixT : gB;

            if (isAddBlend) {
              r += curGR * amt;
              g += curGG * amt;
              b += curGB * amt;
            } else if (isScreenBlend) {
              const sR = 255 - (255 - r) * (255 - curGR) * inv255;
              const sG = 255 - (255 - g) * (255 - curGG) * inv255;
              const sB = 255 - (255 - b) * (255 - curGB) * inv255;
              r += (sR - r) * amt;
              g += (sG - g) * amt;
              b += (sB - b) * amt;
            } else {
              r += (curGR - r) * amt;
              g += (curGG - g) * amt;
              b += (curGB - b) * amt;
            }

            if (boostScale > 0) {
              if (isRimMode || isCornersMode) {
                const boost = amt * fx;
                if (boost > 0.015) {
                  r += (255 - r) * boost * boostR;
                  g += (255 - g) * boost * boostG;
                  b += (255 - b) * boost * boostB;
                }
              } else if (rowHasBoost) {
                const boost = amt * fx;
                if (boost > 0.015) {
                  r += (255 - r) * boost * rowBoostR;
                  g += (255 - g) * boost * rowBoostG;
                  b += (255 - b) * boost * rowBoostB;
                }
              }
            }
          }
        }

        if (blurHalf) {
          const bNorm = useHaloRowBuf ? haloRow[x] : blurHalf[directBlurRowOffset + x] * inv255;
          const halo = bNorm - fgW * 0.72;
          if (halo > 0.005) {
            if (!changed) {
              r = basePx & 0xff;
              g = (basePx >>> 8) & 0xff;
              b = (basePx >>> 16) & 0xff;
              changed = true;
            }
            const rawH = halo * symStrength;
            const hAmt = (rawH < 1 ? rawH : 1) * (1 - fgW * 0.5);
            const curHR = useSecond ? haloR + (halo2R - haloR) * mixT : haloR;
            const curHG = useSecond ? haloG + (halo2G - haloG) * mixT : haloG;
            const curHB = useSecond ? haloB + (halo2B - haloB) * mixT : haloB;
            if (isAddBlend) {
              r += curHR * hAmt * 0.85;
              g += curHG * hAmt * 0.85;
              b += curHB * hAmt * 0.85;
            } else {
              r += (curHR - r) * hAmt;
              g += (curHG - g) * hAmt;
              b += (curHB - b) * hAmt;
            }
          }
        }

        if (rimEdgeLut && edgeDist && src32[i] >>> 24 >= 200) {
          const d = edgeDist[i];
          if (d < rimMaxD) {
            const rawR = rimEdgeLut[d] * (1 - fgW * 0.75);
            const rAmt = rawR < 1 ? rawR : 1;
            if (rAmt > 0.004) {
              if (!changed) {
                r = basePx & 0xff;
                g = (basePx >>> 8) & 0xff;
                b = (basePx >>> 16) & 0xff;
                changed = true;
              }
              const curRR = useSecond ? rimR + (rim2R - rimR) * mixT : rimR;
              const curRG = useSecond ? rimG + (rim2G - rimG) * mixT : rimG;
              const curRB = useSecond ? rimB + (rim2B - rimB) * mixT : rimB;
              if (isAddBlend) {
                r += curRR * rAmt * 0.9;
                g += curRG * rAmt * 0.9;
                b += curRB * rAmt * 0.9;
              } else {
                r += (curRR - r) * rAmt;
                g += (curRG - g) * rAmt;
                b += (curRB - b) * rAmt;
              }
            }
          }
        }

        if (changed) {
          const ri = r < 0 ? 0 : r > 255 ? 255 : (r + 0.5) | 0;
          const gi = g < 0 ? 0 : g > 255 ? 255 : (g + 0.5) | 0;
          const bi = b < 0 ? 0 : b > 255 ? 255 : (b + 0.5) | 0;
          dst32[i] = ri | (gi << 8) | (bi << 16) | a;
        } else if (canFuseLumaGlow) {
          dst32[i] = basePx | a;
        }
      }
    }
  }

  applyGlobalIconEffects(item, paletteSpec);

  item.recoloredDataUrl = null;
  item.canvasDirty = true;
  item.previewDirty = true;
  _itemSpecKeys.set(item, specKey);
  return true;
}

let _fxCanvasA: HTMLCanvasElement | null = null;
let _fxCanvasB: HTMLCanvasElement | null = null;

function ensureScratchCanvas(existing: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = existing || document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function applyGlobalIconEffects(item: IconItem, spec: PaletteSpec): void {
  const symScale = Math.max(55, Math.min(125, spec.symbolScale ?? 100));
  const outlineW = Math.max(0, Math.min(8, spec.outlineWidth ?? 0));
  const shadowBlur = Math.max(0, Math.min(18, spec.shadowBlur ?? 0));
  const shadowOpacity = Math.max(0, Math.min(80, spec.shadowOpacity ?? 35));
  const autoCrop = Boolean(spec.autoCrop);

  if (!autoCrop && symScale === 100 && outlineW === 0 && shadowBlur === 0) {
    return;
  }
  if (!item.dstImageData || !item.dst32) return;

  const w = item.width;
  const h = item.height;
  _fxCanvasA = ensureScratchCanvas(_fxCanvasA, w, h);
  _fxCanvasB = ensureScratchCanvas(_fxCanvasB, w, h);
  const ctxA = _fxCanvasA.getContext('2d', { willReadFrequently: true });
  const ctxB = _fxCanvasB.getContext('2d', { willReadFrequently: true });
  if (!ctxA || !ctxB) return;

  ctxA.clearRect(0, 0, w, h);
  ctxA.putImageData(item.dstImageData, 0, 0);

  // 0. Smart auto-crop & optical centering (trims transparent margins and normalizes visible size)
  const origTb = item.tileBounds ?? (autoCrop || outlineW > 0 ? computeTileBounds(item.src32, w, h) : undefined);
  let effMinX = origTb ? origTb.minX : 0;
  let effMinY = origTb ? origTb.minY : 0;
  let effMaxX = origTb ? origTb.maxX : w - 1;
  let effMaxY = origTb ? origTb.maxY : h - 1;

  if (autoCrop && origTb) {
    item.tileBounds = origTb;
    const contentW = Math.max(1, origTb.maxX - origTb.minX + 1);
    const contentH = Math.max(1, origTb.maxY - origTb.minY + 1);
    if (contentW < w * 0.94 || contentH < h * 0.94 || origTb.minX > 4 || origTb.minY > 4) {
      const targetMax = Math.min(w, h) * 0.88;
      const fitScale = targetMax / Math.max(contentW, contentH);
      const dw = contentW * fitScale;
      const dh = contentH * fitScale;
      const dx = (w - dw) / 2;
      const dy = (h - dh) / 2;
      ctxB.clearRect(0, 0, w, h);
      ctxB.imageSmoothingEnabled = true;
      ctxB.imageSmoothingQuality = 'high';
      ctxB.drawImage(_fxCanvasA, origTb.minX, origTb.minY, contentW, contentH, dx, dy, dw, dh);
      ctxA.clearRect(0, 0, w, h);
      ctxA.drawImage(_fxCanvasB, 0, 0);
      effMinX = dx;
      effMinY = dy;
      effMaxX = dx + dw - 1;
      effMaxY = dy + dh - 1;
    }
  }

  // 1. Scale inner symbol / tile and apply optional soft drop shadow
  const scaleFactor = symScale / 100;
  if (symScale !== 100 || shadowBlur > 0) {
    ctxB.clearRect(0, 0, w, h);
    if (shadowBlur > 0) {
      ctxB.save();
      ctxB.shadowColor = `rgba(0, 0, 0, ${(shadowOpacity / 100).toFixed(3)})`;
      ctxB.shadowBlur = shadowBlur * (Math.max(w, h) / 192);
      ctxB.shadowOffsetY = Math.max(1, Math.round((shadowBlur * 0.28) * (Math.max(w, h) / 192)));
    }
    const dw = w * scaleFactor;
    const dh = h * scaleFactor;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctxB.imageSmoothingEnabled = true;
    ctxB.imageSmoothingQuality = 'high';
    ctxB.drawImage(_fxCanvasA, dx, dy, dw, dh);
    if (shadowBlur > 0) {
      ctxB.restore();
    }
    ctxA.clearRect(0, 0, w, h);
    ctxA.drawImage(_fxCanvasB, 0, 0);
  }

  // 2. Crisp rounded outline stroke along visible icon bounds
  if (outlineW > 0) {
    const oc = spec.outlineColor ?? [255, 255, 255];
    const strokeW = Math.max(1, outlineW * (Math.max(w, h) / 192));
    const cx = w / 2;
    const cy = h / 2;
    const rawBx = cx + (effMinX - cx) * scaleFactor;
    const rawBy = cy + (effMinY - cy) * scaleFactor;
    const rawBw = (effMaxX - effMinX + 1) * scaleFactor;
    const rawBh = (effMaxY - effMinY + 1) * scaleFactor;
    const bx = Math.max(0, rawBx) + strokeW / 2;
    const by = Math.max(0, rawBy) + strokeW / 2;
    const bw = Math.max(4, Math.min(w, rawBw) - strokeW);
    const bh = Math.max(4, Math.min(h, rawBh) - strokeW);
    const rr = Math.min(bw, bh) * 0.22;

    ctxA.save();
    ctxA.strokeStyle = `rgba(${oc[0]}, ${oc[1]}, ${oc[2]}, 0.9)`;
    ctxA.lineWidth = strokeW;
    ctxA.beginPath();
    ctxA.moveTo(bx + rr, by);
    ctxA.arcTo(bx + bw, by, bx + bw, by + bh, rr);
    ctxA.arcTo(bx + bw, by + bh, bx, by + bh, rr);
    ctxA.arcTo(bx, by + bh, bx, by, rr);
    ctxA.arcTo(bx, by, bx + bw, by, rr);
    ctxA.closePath();
    ctxA.stroke();
    ctxA.restore();
  }

  const out = ctxA.getImageData(0, 0, w, h);
  item.dst32.set(new Uint32Array(out.data.buffer));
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

const MAX_ICON_DIM = 512;

function fitIconDimensions(w: number, h: number): { width: number; height: number } {
  const safeW = Math.max(1, w || 128);
  const safeH = Math.max(1, h || 128);
  const maxSide = Math.max(safeW, safeH);
  if (maxSide <= MAX_ICON_DIM) {
    return { width: safeW, height: safeH };
  }
  const scale = MAX_ICON_DIM / maxSide;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export async function decodeBlobToCanvas(
  blob: Blob
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      const { width: w, height: h } = fitIconDimensions(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx?.drawImage(bitmap, 0, 0, w, h);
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
    URL.revokeObjectURL(objUrl);
  }

  const { width: w, height: h } = fitIconDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height
  );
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

function traceMaskForExport(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mask: ExportShapeMask
): void {
  const s = Math.min(w, h);
  ctx.beginPath();
  if (mask === 'shape-circle') {
    ctx.arc(w / 2, h / 2, s / 2, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }
  if (mask === 'shape-squircle') {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const n = 4.2;
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const x = cx + Math.sign(cos) * Math.pow(Math.abs(cos), 2 / n) * rx;
      const y = cy + Math.sign(sin) * Math.pow(Math.abs(sin), 2 / n) * ry;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    return;
  }
  const r = mask === 'shape-square' ? s * 0.06 : s * 0.22;
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

export async function getExportData(
  item: IconItem,
  targetSize = 0,
  shapeMask: ExportShapeMask = 'none'
): Promise<{ fileName: string; mime: string; blob: Blob }> {
  let fmt = exportFormatFor(item.name);
  const rawSrc = item.excluded ? item.canvas : ensureRecoloredCanvas(item);
  let src = rawSrc;
  const needResize = targetSize > 0 && (rawSrc.width !== targetSize || rawSrc.height !== targetSize);
  const needMask = shapeMask !== 'none' && !item.isMask;
  if (needResize || needMask) {
    const outW = needResize ? targetSize : rawSrc.width;
    const outH = needResize ? targetSize : rawSrc.height;
    const outC = document.createElement('canvas');
    outC.width = outW;
    outC.height = outH;
    const rc = outC.getContext('2d');
    if (rc) {
      rc.imageSmoothingEnabled = true;
      rc.imageSmoothingQuality = 'high';
      if (needMask) {
        rc.save();
        traceMaskForExport(rc, outW, outH, shapeMask);
        rc.clip();
        rc.drawImage(rawSrc, 0, 0, outW, outH);
        rc.restore();
      } else {
        rc.drawImage(rawSrc, 0, 0, outW, outH);
      }
      src = outC;
    }
  }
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
    blob = await canvasToBlob(src, 'image/png');
    if (!blob || blob.size === 0) {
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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  radiusPct: number
): void {
  const r = Math.max(0, Math.min(0.5, radiusPct / 100)) * Math.min(w, h);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(0, 0, w, h, r);
  } else {
    ctx.moveTo(r, 0);
    ctx.lineTo(w - r, 0);
    ctx.quadraticCurveTo(w, 0, w, r);
    ctx.lineTo(w, h - r);
    ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h);
    ctx.quadraticCurveTo(0, h, 0, h - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
  }
  ctx.closePath();
}

let _composeMaskCanvas: HTMLCanvasElement | null = null;
let _composeSymCanvas: HTMLCanvasElement | null = null;

function getScratchCanvas(slot: 'mask' | 'sym', w: number, h: number): HTMLCanvasElement {
  let c = slot === 'mask' ? _composeMaskCanvas : _composeSymCanvas;
  if (!c) {
    c = document.createElement('canvas');
    if (slot === 'mask') _composeMaskCanvas = c;
    else _composeSymCanvas = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function drawSymbolLayerFromSource(
  src32: Uint32Array,
  w: number,
  h: number,
  bounds: LumaBounds,
  bgIsLight: boolean,
  symbolHex: string,
  symbolOpacity: number
): HTMLCanvasElement {
  const c = getScratchCanvas('sym', w, h);
  const sctx = c.getContext('2d');
  if (!sctx) return c;
  const imgData = sctx.createImageData(w, h);
  const out = imgData.data;
  const [symR, symG, symB] = hexToRgb(symbolHex || '#ffffff');
  const span = Math.max(1, bounds.hi - bounds.lo);
  const symAlphaScale = Math.max(0.05, Math.min(1, symbolOpacity));

  for (let i = 0; i < src32.length; i++) {
    const px = src32[i];
    const origA = px >>> 24;
    if (origA < 8) continue;
    const r = px & 0xff;
    const g = (px >>> 8) & 0xff;
    const b = (px >>> 16) & 0xff;
    const l = (77 * r + 150 * g + 29 * b) >> 8;
    let t = (l - bounds.lo) / span;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const rawFg = bgIsLight ? 1 - t : t;
    // Soft threshold isolates the symbol cleanly while preserving anti-aliased edges
    let fg = (rawFg - 0.16) / 0.54;
    if (fg <= 0) continue;
    if (fg > 1) fg = 1;
    const outIdx = i << 2;
    out[outIdx] = symR;
    out[outIdx + 1] = symG;
    out[outIdx + 2] = symB;
    out[outIdx + 3] = Math.round(fg * origA * symAlphaScale);
  }
  sctx.putImageData(imgData, 0, 0);
  return c;
}

export function composeCustomIconCanvas(
  item: IconItem,
  img: HTMLImageElement,
  options: CustomIconOptions,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const backup = _originalBackups.get(item);
  const w = backup ? backup.width : item.width || 256;
  const h = backup ? backup.height : item.height || 256;
  const baseCanvas = backup ? backup.canvas : item.canvas;
  const origSrc32 = backup ? backup.src32 : item.src32;

  const canvas = targetCanvas || document.createElement('canvas');
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, w, h);

  const iw = img.naturalWidth || img.width || w;
  const ih = img.naturalHeight || img.height || h;
  const scaleBase =
    options.fit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const drawW = iw * scaleBase * options.zoom;
  const drawH = ih * scaleBase * options.zoom;
  const dx = (w - drawW) / 2 + (options.offsetX / 100) * w;
  const dy = (h - drawH) / 2 + (options.offsetY / 100) * h;
  const blurPx = Math.max(0, Math.min(20, options.blur ?? 0));
  const dimAlpha = Math.max(0, Math.min(0.88, (options.dim ?? 0) / 100));
  const blendMode = options.blendMode || 'source-over';
  const alpha = Math.max(0.05, Math.min(1, options.opacity));

  const drawPhotoWithEffects = (clipRadius: boolean) => {
    ctx.save();
    if (clipRadius && options.radius > 0) {
      drawRoundedRectPath(ctx, w, h, options.radius);
      ctx.clip();
    }
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = options.mode === 'overlay' ? blendMode : 'source-over';
    if (blurPx > 0) {
      // Scale blur relative to icon canvas size so previews match full-res exports
      const scaledBlur = blurPx * (Math.min(w, h) / 192);
      ctx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
    }
    // Slight bleed when blurred prevents transparent edges at canvas borders
    const bleed = blurPx > 0 ? Math.ceil(blurPx * 1.4 * (Math.min(w, h) / 192)) : 0;
    ctx.drawImage(img, dx - bleed, dy - bleed, drawW + bleed * 2, drawH + bleed * 2);
    ctx.filter = 'none';
    if (dimAlpha > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(0, 0, 0, ${dimAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  };

  if (options.mode === 'replace') {
    drawPhotoWithEffects(true);
    return canvas;
  }

  if (options.mode === 'tile-mask' || options.mode === 'under-symbol') {
    drawPhotoWithEffects(false);

    // Clip photo + dim strictly to the original icon alpha silhouette
    const maskCanvas = getScratchCanvas('mask', w, h);
    const mctx = maskCanvas.getContext('2d');
    if (mctx) {
      mctx.clearRect(0, 0, w, h);
      mctx.drawImage(baseCanvas, 0, 0, w, h);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.globalAlpha = 1;
    ctx.drawImage(maskCanvas, 0, 0, w, h);
    ctx.restore();

    if (options.mode === 'under-symbol') {
      const bounds =
        backup?.lumaBounds ?? item.lumaBounds ?? computeIconLumaBounds(origSrc32);
      const bgIsLight =
        backup?.bgIsLight ??
        item.bgIsLight ??
        detectSourceBgIsLight(origSrc32, w, h, bounds);
      const symCanvas = drawSymbolLayerFromSource(
        origSrc32,
        w,
        h,
        bounds,
        bgIsLight,
        options.symbolColor || '#ffffff',
        options.symbolOpacity ?? 1
      );
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(symCanvas, 0, 0, w, h);
      ctx.restore();
    }
    return canvas;
  }

  // 'overlay' mode: place custom photo cleanly over the current recolored icon
  if (item.dstImageData && !backup) {
    const tmp = ensureRecoloredCanvas(item);
    ctx.drawImage(tmp, 0, 0, w, h);
  } else if (item.dstImageData && !_customLockedItems.has(item)) {
    const tmp = ensureRecoloredCanvas(item);
    ctx.drawImage(tmp, 0, 0, w, h);
  } else {
    ctx.drawImage(baseCanvas, 0, 0, w, h);
  }
  drawPhotoWithEffects(true);
  return canvas;
}

function clearItemAnalysisCaches(item: IconItem): void {
  item.lumaBounds = undefined;
  item.tileBounds = undefined;
  item.edgeDist = undefined;
  item.bgIsLight = undefined;
  item.hasTile = undefined;
  item.maskCacheKey = undefined;
  item.fgMask = undefined;
  item.shadowMask = undefined;
  item.blurHalf = undefined;
  item.blurHalfW = undefined;
  item.blurHalfH = undefined;
  item.blurCacheKey = undefined;
  item.recoloredDataUrl = null;
  item.canvasDirty = true;
  item.previewDirty = true;
}

export function applyCustomImageToIcon(
  item: IconItem,
  img: HTMLImageElement,
  options: CustomIconOptions,
  currentSpecKey?: string
): void {
  if (!_originalBackups.has(item)) {
    const backupCanvas = document.createElement('canvas');
    backupCanvas.width = item.width;
    backupCanvas.height = item.height;
    const bctx = backupCanvas.getContext('2d');
    bctx?.drawImage(item.canvas, 0, 0);
    _originalBackups.set(item, {
      src32: item.src32.slice(),
      width: item.width,
      height: item.height,
      canvas: backupCanvas,
      originalDataUrl: item.originalDataUrl,
      lumaBounds: item.lumaBounds,
      bgIsLight: item.bgIsLight,
      hasTile: item.hasTile,
    });
  }

  const composed = composeCustomIconCanvas(item, img, options);
  const ctx = composed.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const w = composed.width;
  const h = composed.height;
  const imgData = ctx.getImageData(0, 0, w, h);

  item.width = w;
  item.height = h;
  item.dstImageData = imgData;
  item.dst32 = new Uint32Array(imgData.data.buffer);
  item.src32 = new Uint32Array(imgData.data.buffer).slice();
  clearItemAnalysisCaches(item);

  if (options.lockRecolor) {
    _customLockedItems.add(item);
    _itemSpecKeys.set(item, `custom:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`);
  } else {
    _customLockedItems.delete(item);
    if (currentSpecKey) {
      _itemSpecKeys.set(item, currentSpecKey);
    } else {
      _itemSpecKeys.delete(item);
    }
  }
}

export function resetIconToOriginal(item: IconItem): boolean {
  const backup = _originalBackups.get(item);
  if (!backup) return false;
  item.width = backup.width;
  item.height = backup.height;
  item.src32 = backup.src32.slice();
  item.originalDataUrl = backup.originalDataUrl;
  const ctx = item.canvas.getContext('2d');
  if (ctx) {
    item.canvas.width = backup.width;
    item.canvas.height = backup.height;
    ctx.drawImage(backup.canvas, 0, 0);
  }
  _customLockedItems.delete(item);
  _itemSpecKeys.delete(item);
  _originalBackups.delete(item);
  clearItemAnalysisCaches(item);
  return true;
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
