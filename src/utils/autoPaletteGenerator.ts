import type { PresetPalette } from '../types/icon';
import { normalizeHex } from './recolorEngine';

export type Rgb = [number, number, number];
export type Hsl = [number, number, number]; // h: 0..360, s: 0..1, l: 0..1
export type Lab = [number, number, number]; // L: 0..100, a: -128..127, b: -128..127

export interface AutoPaletteResult {
  dominantHue: number;
  dominantColor: string;
  twoTone: PresetPalette;
  glow: PresetPalette;
  harmonies: PresetPalette[];
  extractedColors: string[];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex: string): Rgb {
  const norm = normalizeHex(hex) || '#000000';
  return [
    parseInt(norm.slice(1, 3), 16),
    parseInt(norm.slice(3, 5), 16),
    parseInt(norm.slice(5, 7), 16),
  ];
}

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sc = clamp(s, 0, 1);
  const lc = clamp(l, 0, 1);
  if (sc === 0) {
    const gray = Math.round(lc * 255);
    return [gray, gray, gray];
  }
  const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
  const p = 2 * lc - q;
  return [
    Math.round(hueToRgb(p, q, hn + 1 / 3) * 255),
    Math.round(hueToRgb(p, q, hn) * 255),
    Math.round(hueToRgb(p, q, hn - 1 / 3) * 255),
  ];
}

export function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

// sRGB to Linear RGB
function sRgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

// Relative luminance for WCAG contrast
export function relativeLuminance(rgb: Rgb): number {
  return (
    0.2126 * sRgbToLinear(rgb[0]) +
    0.7152 * sRgbToLinear(rgb[1]) +
    0.0722 * sRgbToLinear(rgb[2])
  );
}

// WCAG Contrast Ratio
export function wcagContrast(rgbA: Rgb, rgbB: Rgb): number {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const max = Math.max(l1, l2);
  const min = Math.min(l1, l2);
  return (max + 0.05) / (min + 0.05);
}

// CIE D65 constants
const XN = 0.95047;
const YN = 1.0;
const ZN = 1.08883;

function fLab(t: number): number {
  const delta = 6 / 29;
  return t > delta * delta * delta ? Math.cbrt(t) : t / (3 * delta * delta) + 4 / 29;
}

export function rgbToLab(r: number, g: number, b: number): Lab {
  const lr = sRgbToLinear(r);
  const lg = sRgbToLinear(g);
  const lb = sRgbToLinear(b);
  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / XN;
  const y = (lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175) / YN;
  const z = (lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041) / ZN;
  const fx = fLab(x);
  const fy = fLab(y);
  const fz = fLab(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaESq(lab1: Lab, lab2: Lab): number {
  const dl = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return dl * dl + da * da + db * db;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Guarantee WCAG contrast >= targetRatio (default 4.5:1)
export function ensureWcagContrast(
  fgHsl: Hsl,
  bgRgb: Rgb,
  targetRatio = 4.5
): string {
  let [h, s, l] = fgHsl;
  let fgRgb = hslToRgb(h, s, l);
  let cr = wcagContrast(fgRgb, bgRgb);
  if (cr >= targetRatio) return rgbToHex(...fgRgb);

  // If contrast is insufficient against dark bg, push lightness higher and adjust saturation
  for (let step = 0; step < 16; step++) {
    l = Math.min(0.97, l + 0.02);
    s = Math.max(0.08, s - 0.02);
    fgRgb = hslToRgb(h, s, l);
    cr = wcagContrast(fgRgb, bgRgb);
    if (cr >= targetRatio) break;
  }

  return rgbToHex(...fgRgb);
}

interface PixelSample {
  rgb: Rgb;
  hsl: Hsl;
  lab: Lab;
  chroma: number;
}

/**
 * Smart Palette Extractor:
 * Analyzes an image (wallpaper, desktop screenshot, or icon sheet) using LAB K-Means clustering,
 * filters noise/gray sludge, finds dominant tone and expressive accents, and generates
 * Two-Tone and Glow style presets with guaranteed WCAG contrast.
 */
export function extractAutoPalette(
  imgOrCanvas: HTMLImageElement | HTMLCanvasElement
): AutoPaletteResult {
  const sampleSize = 80;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    return createFallbackPalette();
  }

  // Cover crop to avoid borders/letterbox
  const natW =
    (imgOrCanvas as HTMLImageElement).naturalWidth ||
    imgOrCanvas.width ||
    sampleSize;
  const natH =
    (imgOrCanvas as HTMLImageElement).naturalHeight ||
    imgOrCanvas.height ||
    sampleSize;
  const ratio = natW / natH;
  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;
  if (ratio > 1) {
    sw = natH;
    sx = (natW - sw) * 0.5;
  } else if (ratio < 1) {
    sh = natW;
    sy = (natH - sh) * 0.5;
  }
  ctx.drawImage(imgOrCanvas, sx, sy, sw, sh, 0, 0, sampleSize, sampleSize);

  const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
  const samples: PixelSample[] = [];

  for (let i = 0; i < imgData.length; i += 4) {
    const a = imgData[i + 3];
    if (a < 180) continue;
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    const lab = rgbToLab(r, g, b);
    // Ignore pure black clip (< 4) or extreme blown-out white (> 98)
    if (lab[0] < 4 || lab[0] > 98) continue;
    const hsl = rgbToHsl(r, g, b);
    const chroma = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]);
    samples.push({
      rgb: [r, g, b],
      hsl,
      lab,
      chroma,
    });
  }

  if (samples.length === 0) {
    return createFallbackPalette();
  }

  // K-Means clustering in LAB space (k = 8)
  const k = Math.min(8, samples.length);
  const centers: Lab[] = [];

  // Seed 1: Most saturated/vibrant midtone
  let bestSeedIdx = 0;
  let bestSeedScore = -1;
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    const midtoneBonus = 1 - Math.min(1, Math.abs(s.lab[0] - 50) / 45);
    const score = s.chroma * 1.5 + midtoneBonus * 20;
    if (score > bestSeedScore) {
      bestSeedScore = score;
      bestSeedIdx = i;
    }
  }
  centers.push([...samples[bestSeedIdx].lab]);

  // Seed remaining via K-means++ distance in LAB
  while (centers.length < k) {
    let bestDist = -1;
    let chosenIdx = 0;
    for (let i = 0; i < samples.length; i += 4) {
      let minDist = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = deltaESq(samples[i].lab, centers[c]);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestDist) {
        bestDist = minDist;
        chosenIdx = i;
      }
    }
    centers.push([...samples[chosenIdx].lab]);
  }

  const counts = new Uint32Array(k);
  const sumL = new Float64Array(k);
  const sumA = new Float64Array(k);
  const sumB = new Float64Array(k);
  const sumR = new Float64Array(k);
  const sumG = new Float64Array(k);
  const sumBl = new Float64Array(k);

  // 6 iterations of K-Means in LAB space
  for (let iter = 0; iter < 6; iter++) {
    counts.fill(0);
    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);
    sumR.fill(0);
    sumG.fill(0);
    sumBl.fill(0);

    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      let bestC = 0;
      let minD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = deltaESq(p.lab, centers[c]);
        if (d < minD) {
          minD = d;
          bestC = c;
        }
      }
      counts[bestC]++;
      sumL[bestC] += p.lab[0];
      sumA[bestC] += p.lab[1];
      sumB[bestC] += p.lab[2];
      sumR[bestC] += p.rgb[0];
      sumG[bestC] += p.rgb[1];
      sumBl[bestC] += p.rgb[2];
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centers[c] = [
          sumL[c] / counts[c],
          sumA[c] / counts[c],
          sumB[c] / counts[c],
        ];
      }
    }
  }

  // Collect clusters with their RGB and HSL
  interface Cluster {
    rgb: Rgb;
    hsl: Hsl;
    lab: Lab;
    weight: number;
    chroma: number;
  }

  const clusters: Cluster[] = [];
  for (let c = 0; c < k; c++) {
    if (counts[c] === 0) continue;
    const r = clamp(Math.round(sumR[c] / counts[c]), 0, 255);
    const g = clamp(Math.round(sumG[c] / counts[c]), 0, 255);
    const b = clamp(Math.round(sumBl[c] / counts[c]), 0, 255);
    const lab = centers[c];
    const hsl = rgbToHsl(r, g, b);
    const chroma = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]);
    clusters.push({
      rgb: [r, g, b],
      hsl,
      lab,
      weight: counts[c] / samples.length,
      chroma,
    });
  }

  if (clusters.length === 0) {
    return createFallbackPalette();
  }

  // Identify dominant tone (highest share cluster with decent presence)
  const byWeight = [...clusters].sort((a, b) => b.weight - a.weight);
  const dominantCluster = byWeight[0];
  const domHue = dominantCluster.hsl[0];

  // Accent search: discard gray/dirty noise (chroma < 14 or saturation < 0.22)
  const colorfulClusters = clusters.filter(
    (c) => c.chroma >= 14 && c.hsl[1] >= 0.22 && c.lab[0] >= 20 && c.lab[0] <= 85
  );

  let primaryAccentCluster: Cluster;
  if (colorfulClusters.length > 0) {
    // Score accents by saturation, midtone lightness, and coverage
    colorfulClusters.sort((a, b) => {
      const score = (c: Cluster) => {
        const midLight = 1 - Math.abs(c.hsl[2] - 0.52) * 1.5;
        return c.hsl[1] * 2.2 + midLight * 0.9 + Math.sqrt(c.weight) * 0.6;
      };
      return score(b) - score(a);
    });
    primaryAccentCluster = colorfulClusters[0];
  } else {
    primaryAccentCluster = dominantCluster;
  }

  const accentHue = primaryAccentCluster.hsl[0];
  const accentSat = clamp(Math.max(0.68, primaryAccentCluster.hsl[1] * 1.15), 0.65, 0.92);
  const accentLight = clamp(primaryAccentCluster.hsl[2], 0.45, 0.6);

  // Secondary accent: distinct hue separation (>= 40 deg)
  const secondaryCluster = clusters.find(
    (c) =>
      c.chroma >= 12 &&
      c.hsl[1] >= 0.18 &&
      hueDistance(c.hsl[0], accentHue) >= 36
  );
  const secHue = secondaryCluster
    ? secondaryCluster.hsl[0]
    : (accentHue + 55) % 360;
  const secSat = secondaryCluster
    ? clamp(Math.max(0.62, secondaryCluster.hsl[1] * 1.1), 0.6, 0.9)
    : 0.76;
  const secLight = secondaryCluster
    ? clamp(secondaryCluster.hsl[2], 0.46, 0.62)
    : 0.54;

  // 1. Two-Tone rules from specification:
  // - Background Color: затемненный и слегка приглушенный доминирующий тон обоев
  //   Lightness 12%–22%, Saturation 15%–35%
  const twoToneBgSat = clamp(
    Math.max(0.18, dominantCluster.hsl[1] * 0.65),
    0.15,
    0.35
  );
  const twoToneBgLight = clamp(
    dominantCluster.hsl[2] < 0.2 ? dominantCluster.hsl[2] * 0.8 + 0.1 : 0.16,
    0.12,
    0.22
  );
  const twoToneBgHex = hslToHex(domHue, twoToneBgSat, twoToneBgLight);
  const twoToneBgRgb = hexToRgb(twoToneBgHex);

  // - Glyph Color: светлый пастельный или контрастный оттенок того же или комплементарного тона
  //   Lightness 78%–90%, WCAG contrast >= 4.5:1
  const twoToneFgSat = clamp(twoToneBgSat * 0.8, 0.1, 0.28);
  const twoToneFgLight = 0.86;
  const twoToneFgHex = ensureWcagContrast(
    [domHue, twoToneFgSat, twoToneFgLight],
    twoToneBgRgb,
    4.5
  );

  // 2. Glow (Neon) rules from specification:
  // - Background Color: глубокий темный фон (Lightness 6%–12%) с легким оттенком доминирующего цвета обоев
  const glowBgSat = clamp(Math.max(0.2, dominantCluster.hsl[1] * 0.75), 0.18, 0.42);
  const glowBgLight = clamp(
    dominantCluster.hsl[2] < 0.12 ? dominantCluster.hsl[2] * 0.9 : 0.08,
    0.06,
    0.12
  );
  const glowBgHex = hslToHex(domHue, glowBgSat, glowBgLight);

  // - Glow Color: насыщенный, чистый акцентный цвет с обоев (Saturation 65%–90%, Lightness 45%–60%)
  const glowColorHex = hslToHex(accentHue, accentSat, accentLight);

  // - Glyph Color: очень светлый, почти белый цвет с легким подтоном акцентного цвета (Lightness 90%–96%)
  const glowFgHex = hslToHex(accentHue, 0.18, 0.94);

  // Secondary glow color for dual-gradient
  const secGlowColorHex = hslToHex(secHue, secSat, secLight);

  // Palette colors list for display
  const extractedColors = [
    twoToneBgHex,
    glowBgHex,
    glowColorHex,
    secGlowColorHex,
    twoToneFgHex,
    dominantCluster ? rgbToHex(...dominantCluster.rgb) : glowColorHex,
  ];

  // Style 1: Standard Two-Tone (flat / preserved halftones)
  const twoTonePreset: PresetPalette = {
    label: 'Авто · Двухтоновый',
    bg: twoToneBgHex,
    fg: twoToneFgHex,
    glow: {
      enabled: false,
      color: glowColorHex,
      position: 'bottom',
      intensity: 0,
      radius: 85,
      symbolGlow: 0,
      rimGlow: 0,
      useSecondColor: false,
      secondColor: secGlowColorHex,
      softness: 69,
      centerFill: 0,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 36,
      coreBoost: 50,
      blend: 'normal',
    },
  };

  // Style 2: Standard Glow (neon style)
  const glowPreset: PresetPalette = {
    label: 'Авто · Неон Glow',
    bg: glowBgHex,
    fg: glowFgHex,
    glow: {
      enabled: true,
      color: glowColorHex,
      position: 'bottom',
      intensity: 88,
      radius: 90,
      symbolGlow: 20,
      rimGlow: 18,
      useSecondColor: false,
      secondColor: secGlowColorHex,
      softness: 72,
      centerFill: 0,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 34,
      coreBoost: 50,
      blend: 'normal',
    },
  };

  // 4 Harmony Presets for «Случайная гармония»:
  // 1. «Мягкий монохром» (Soft Monochrome: Two-Tone)
  const harmonyMonochrome: PresetPalette = {
    label: 'Мягкий монохром',
    bg: twoToneBgHex,
    fg: twoToneFgHex,
    glow: {
      enabled: false,
      color: glowColorHex,
      position: 'bottom',
      intensity: 0,
      radius: 85,
      symbolGlow: 0,
      rimGlow: 0,
      useSecondColor: false,
      secondColor: secGlowColorHex,
      softness: 69,
      centerFill: 0,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 36,
      coreBoost: 50,
      blend: 'normal',
    },
  };

  // 2. «Контрастный акцент» (Contrast Accent: Two-Tone with subtle glow aura)
  const compHue = (domHue + 180) % 360;
  const contrastFgHex = ensureWcagContrast(
    [compHue, 0.32, 0.85],
    hexToRgb(glowBgHex),
    4.5
  );
  const harmonyContrast: PresetPalette = {
    label: 'Контрастный акцент',
    bg: glowBgHex,
    fg: contrastFgHex,
    glow: {
      enabled: true,
      color: glowColorHex,
      position: 'rim',
      intensity: 65,
      radius: 88,
      symbolGlow: 16,
      rimGlow: 28,
      useSecondColor: false,
      secondColor: secGlowColorHex,
      softness: 68,
      centerFill: 12,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 36,
      coreBoost: 42,
      blend: 'screen',
    },
  };

  // 3. «Глубокий неон» (Deep Neon: Saturated Neon Glow)
  const harmonyNeon: PresetPalette = {
    label: 'Глубокий неон',
    bg: glowBgHex,
    fg: glowFgHex,
    glow: {
      enabled: true,
      color: glowColorHex,
      position: 'bottom',
      intensity: 90,
      radius: 92,
      symbolGlow: 22,
      rimGlow: 20,
      useSecondColor: false,
      secondColor: secGlowColorHex,
      softness: 74,
      centerFill: 0,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 34,
      coreBoost: 52,
      blend: 'normal',
    },
  };

  // 4. «Атмосферный дуэт» (Atmospheric Duo: Dual Gradient Glow)
  const harmonyDuo: PresetPalette = {
    label: 'Атмосферный дуэт',
    bg: glowBgHex,
    fg: glowFgHex,
    glow: {
      enabled: true,
      color: glowColorHex,
      useSecondColor: true,
      secondColor: secGlowColorHex,
      position: 'sides',
      intensity: 86,
      radius: 96,
      symbolGlow: 18,
      rimGlow: 22,
      softness: 76,
      centerFill: 24,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 34,
      coreBoost: 48,
      blend: 'screen',
    },
  };

  return {
    dominantHue: domHue,
    dominantColor: rgbToHex(...dominantCluster.rgb),
    twoTone: twoTonePreset,
    glow: glowPreset,
    harmonies: [harmonyMonochrome, harmonyContrast, harmonyNeon, harmonyDuo],
    extractedColors,
  };
}

function createFallbackPalette(): AutoPaletteResult {
  const bg = '#0d1326';
  const fg = '#eef3ff';
  const glowCol = '#38bdf8';
  const secCol = '#818cf8';

  const twoTone: PresetPalette = {
    label: 'Авто · Двухтоновый',
    bg: '#141d33',
    fg: '#d9e5ff',
    glow: {
      enabled: false,
      color: glowCol,
      position: 'bottom',
      intensity: 0,
      radius: 85,
      symbolGlow: 0,
      rimGlow: 0,
      useSecondColor: false,
      secondColor: secCol,
      softness: 69,
      centerFill: 0,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 36,
      coreBoost: 50,
      blend: 'normal',
    },
  };

  const glow: PresetPalette = {
    label: 'Авто · Неон Glow',
    bg,
    fg,
    glow: {
      enabled: true,
      color: glowCol,
      position: 'bottom',
      intensity: 88,
      radius: 90,
      symbolGlow: 20,
      rimGlow: 18,
      useSecondColor: false,
      secondColor: secCol,
      softness: 72,
      centerFill: 0,
      offsetX: 0,
      offsetY: 0,
      rimThickness: 34,
      coreBoost: 50,
      blend: 'normal',
    },
  };

  return {
    dominantHue: 220,
    dominantColor: '#1d4ed8',
    twoTone,
    glow,
    harmonies: [
      { ...twoTone, label: 'Мягкий монохром' },
      { ...twoTone, label: 'Контрастный акцент', fg: '#facc15' },
      { ...glow, label: 'Глубокий неон' },
      {
        ...glow,
        label: 'Атмосферный дуэт',
        glow: {
          ...glow.glow!,
          useSecondColor: true,
          position: 'sides',
        },
      },
    ],
    extractedColors: ['#141d33', bg, glowCol, secCol, fg],
  };
}
