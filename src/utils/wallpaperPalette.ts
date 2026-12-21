import type { GlowPosition, PresetPalette } from '../types/icon';

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

type Rgb = [number, number, number];
type Hsl = [number, number, number]; // h: 0..360, s: 0..1, l: 0..1

export type WallpaperMood = 'dark' | 'light' | 'vivid' | 'muted';

export interface ExtractedWallpaperPalette {
  swatches: string[];
  deepBg: string;
  lightBg: string;
  primaryAccent: string;
  secondaryAccent: string;
  tertiaryAccent: string;
  mood: WallpaperMood;
  moodLabel: string;
  avgLuma: number;
}

export type WallpaperSuggestionCategory = 'plain' | 'glow' | 'dual';

export interface WallpaperSuggestion {
  id: string;
  category: WallpaperSuggestionCategory;
  title: string;
  subtitle: string;
  preset: PresetPalette;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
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

function hslToRgb(h: number, s: number, l: number): Rgb {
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

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

function relLuma(rgb: Rgb): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

function hexToRgbTuple(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function colorDistSq(a: Rgb, b: Rgb): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function pickContrastingFg(bgHex: string, hueHint: number): string {
  const l = relLuma(hexToRgbTuple(bgHex));
  if (l > 0.38) {
    return hslToHex(hueHint, 0.22, 0.11);
  }
  return hslToHex(hueHint, 0.28, 0.95);
}

function ensureAccentVibrancy(rgb: Rgb, minS = 0.56, minL = 0.46, maxL = 0.66): Hsl {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  return [
    h,
    s < 0.08 ? 0.45 : clamp(Math.max(s, minS), 0.42, 0.92),
    clamp(l, minL, maxL),
  ];
}

/**
 * Extracts dominant, deep, light, and accent colors from any wallpaper image entirely client-side.
 */
export function extractPaletteFromImage(img: HTMLImageElement): ExtractedWallpaperPalette {
  const sampleSize = 72;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    return {
      swatches: ['#0c1224', '#265cff', '#06b6d4', '#8b5cf6', '#e8eefc'],
      deepBg: '#0c1224',
      lightBg: '#eef2fb',
      primaryAccent: '#3b6dff',
      secondaryAccent: '#0ea5e9',
      tertiaryAccent: '#8b5cf6',
      mood: 'dark',
      moodLabel: 'Тёмные обои',
      avgLuma: 0.22,
    };
  }

  // Cover-crop onto sample canvas so edges/letterboxing don't skew palette
  const natW = img.naturalWidth || img.width || sampleSize;
  const natH = img.naturalHeight || img.height || sampleSize;
  const srcRatio = natW / natH;
  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;
  if (srcRatio > 1) {
    sw = natH;
    sx = (natW - sw) * 0.5;
  } else if (srcRatio < 1) {
    sh = natW;
    sy = (natH - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sampleSize, sampleSize);

  const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
  const pixels: Rgb[] = [];
  let lumaSum = 0;
  let satSum = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 140) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    pixels.push([r, g, b]);
    const [, s, l] = rgbToHsl(r, g, b);
    lumaSum += l;
    satSum += s;
  }

  if (pixels.length === 0) {
    return {
      swatches: ['#0c1224', '#265cff', '#06b6d4', '#8b5cf6', '#e8eefc'],
      deepBg: '#0c1224',
      lightBg: '#eef2fb',
      primaryAccent: '#3b6dff',
      secondaryAccent: '#0ea5e9',
      tertiaryAccent: '#8b5cf6',
      mood: 'dark',
      moodLabel: 'Тёмные обои',
      avgLuma: 0.25,
    };
  }

  const avgLuma = lumaSum / pixels.length;
  const avgSat = satSum / pixels.length;

  // Deterministic K-means++ (k = 8) seeded from the most vivid midtone pixel
  const k = Math.min(8, pixels.length);
  const centers: Rgb[] = [];

  let firstIdx = 0;
  let bestSeedScore = -1;
  for (let i = 0; i < pixels.length; i += 3) {
    const [, s, l] = rgbToHsl(pixels[i][0], pixels[i][1], pixels[i][2]);
    const score = s * (1 - Math.abs(l - 0.5) * 1.4);
    if (score > bestSeedScore) {
      bestSeedScore = score;
      firstIdx = i;
    }
  }
  centers.push([...pixels[firstIdx]] as Rgb);

  while (centers.length < k) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < pixels.length; i += 4) {
      let minD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = colorDistSq(pixels[i], centers[c]);
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestIdx = i;
      }
    }
    centers.push([...pixels[bestIdx]] as Rgb);
  }

  const counts = new Uint32Array(k);
  const sumR = new Float64Array(k);
  const sumG = new Float64Array(k);
  const sumB = new Float64Array(k);

  for (let iter = 0; iter < 8; iter++) {
    counts.fill(0);
    sumR.fill(0);
    sumG.fill(0);
    sumB.fill(0);
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = colorDistSq(p, centers[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      counts[bestC]++;
      sumR[bestC] += p[0];
      sumG[bestC] += p[1];
      sumB[bestC] += p[2];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centers[c] = [
          Math.round(sumR[c] / counts[c]),
          Math.round(sumG[c] / counts[c]),
          Math.round(sumB[c] / counts[c]),
        ];
      }
    }
  }

  const clusters = centers
    .map((rgb, i) => {
      const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
      const weight = counts[i] / pixels.length;
      return { rgb, hsl, weight };
    })
    .filter((c) => c.weight > 0.008);

  if (clusters.length === 0) {
    clusters.push({
      rgb: pixels[0],
      hsl: rgbToHsl(pixels[0][0], pixels[0][1], pixels[0][2]),
      weight: 1,
    });
  }

  // Score clusters for accent suitability (vividness + midtone + visible share)
  const accentRanked = [...clusters].sort((a, b) => {
    const score = (c: (typeof clusters)[number]) => {
      const [, s, l] = c.hsl;
      const midBias = 1 - Math.min(1, Math.abs(l - 0.52) * 1.65);
      return Math.sqrt(c.weight) * (0.35 + s * 1.85) * (0.4 + midBias * 0.8);
    };
    return score(b) - score(a);
  });

  const primaryHsl = ensureAccentVibrancy(accentRanked[0].rgb, 0.58, 0.48, 0.64);

  // Choose secondary accent with meaningful hue separation
  let secondaryCluster = accentRanked.find(
    (c) => hueDistance(c.hsl[0], primaryHsl[0]) >= 34 && c.hsl[1] >= 0.14
  );
  if (!secondaryCluster) {
    secondaryCluster = accentRanked.find(
      (c) => hueDistance(c.hsl[0], primaryHsl[0]) >= 22
    );
  }
  const secondaryHsl: Hsl = secondaryCluster
    ? ensureAccentVibrancy(secondaryCluster.rgb, 0.56, 0.48, 0.66)
    : [(primaryHsl[0] + 46) % 360, clamp(primaryHsl[1], 0.55, 0.84), 0.56];

  // Choose tertiary accent distinct from both primary and secondary
  const tertiaryCluster = accentRanked.find(
    (c) =>
      hueDistance(c.hsl[0], primaryHsl[0]) >= 28 &&
      hueDistance(c.hsl[0], secondaryHsl[0]) >= 28 &&
      c.hsl[1] >= 0.12
  );
  const tertiaryHsl: Hsl = tertiaryCluster
    ? ensureAccentVibrancy(tertiaryCluster.rgb, 0.54, 0.48, 0.66)
    : [(primaryHsl[0] + 185) % 360, clamp(primaryHsl[1] * 0.9, 0.5, 0.8), 0.58];

  // Pick darkest cluster for rich tinted background
  const byDark = [...clusters].sort((a, b) => a.hsl[2] - b.hsl[2]);
  const darkBase = byDark[0].hsl;
  const deepBg = hslToHex(
    darkBase[1] > 0.08 ? darkBase[0] : primaryHsl[0],
    clamp(Math.max(darkBase[1] * 0.72, 0.24), 0.2, 0.48),
    clamp(Math.min(darkBase[2], 0.11), 0.06, 0.11)
  );

  // Soft wallpaper-tinted light background
  const lightBg = hslToHex(
    primaryHsl[0],
    clamp(primaryHsl[1] * 0.26, 0.1, 0.24),
    0.93
  );

  const primaryAccent = hslToHex(primaryHsl[0], primaryHsl[1], primaryHsl[2]);
  const secondaryAccent = hslToHex(secondaryHsl[0], secondaryHsl[1], secondaryHsl[2]);
  const tertiaryAccent = hslToHex(tertiaryHsl[0], tertiaryHsl[1], tertiaryHsl[2]);

  // Build deduplicated representative swatches strip
  const swatches: string[] = [];
  const pushUnique = (hex: string) => {
    const low = hex.toLowerCase();
    if (!swatches.some((s) => s.toLowerCase() === low)) {
      swatches.push(hex);
    }
  };
  pushUnique(deepBg);
  pushUnique(primaryAccent);
  pushUnique(secondaryAccent);
  pushUnique(tertiaryAccent);
  const byWeight = [...clusters].sort((a, b) => b.weight - a.weight);
  for (const c of byWeight) {
    if (swatches.length >= 6) break;
    pushUnique(rgbToHex(c.rgb[0], c.rgb[1], c.rgb[2]));
  }
  pushUnique(lightBg);

  let mood: WallpaperMood = 'muted';
  let moodLabel = 'Спокойные обои';
  if (avgSat >= 0.42) {
    mood = 'vivid';
    moodLabel = 'Насыщенные обои';
  } else if (avgLuma < 0.34) {
    mood = 'dark';
    moodLabel = 'Тёмные обои';
  } else if (avgLuma > 0.64) {
    mood = 'light';
    moodLabel = 'Светлые обои';
  }

  return {
    swatches: swatches.slice(0, 6),
    deepBg,
    lightBg,
    primaryAccent,
    secondaryAccent,
    tertiaryAccent,
    mood,
    moodLabel,
    avgLuma,
  };
}

function shiftHexHue(hex: string, deg: number, satMul = 1, lightShift = 0): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  return hslToHex(h + deg, clamp(s * satMul, 0.14, 0.96), clamp(l + lightShift, 0.06, 0.96));
}

function deepVariantOf(hex: string, hueShift = 0, lightness = 0.09, sat = 0.34): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const [h, s] = rgbToHsl(r, g, b);
  return hslToHex(h + hueShift, clamp(Math.max(s * 0.6, sat), 0.16, 0.52), lightness);
}

function softLightVariantOf(hex: string, hueShift = 0, lightness = 0.93, sat = 0.2): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const [h] = rgbToHsl(r, g, b);
  return hslToHex(h + hueShift, sat, lightness);
}

/**
 * Generates 18 curated icon palette variations (6 plain, 6 single-glow, 6 dual-gradient)
 * derived strictly from the extracted wallpaper palette. Changing `seed` rotates pairings
 * and nudges hue/position harmoniously for additional variations.
 */
export function buildWallpaperSuggestions(
  palette: ExtractedWallpaperPalette,
  seed = 0
): WallpaperSuggestion[] {
  const accents = [palette.primaryAccent, palette.secondaryAccent, palette.tertiaryAccent];
  const pick = (offset: number) => accents[(seed + offset) % accents.length];

  const hueNudge = seed === 0 ? 0 : ((seed * 17) % 36) - 18;
  const c1 = seed === 0 ? pick(0) : shiftHexHue(pick(0), hueNudge);
  const c2 = seed === 0 ? pick(1) : shiftHexHue(pick(1), -hueNudge * 0.6);
  const c3 = seed === 0 ? pick(2) : shiftHexHue(pick(2), hueNudge * 0.5);

  const deep1 = seed === 0 ? palette.deepBg : deepVariantOf(c1, 0, 0.085, 0.36);
  const deep2 = deepVariantOf(c2, 0, 0.095, 0.34);
  const deepNeutral = deepVariantOf(c1, 0, 0.11, 0.12);
  const deep3 = deepVariantOf(c3, 0, 0.09, 0.3);

  const light1 = seed === 0 ? palette.lightBg : softLightVariantOf(c1, 0, 0.93, 0.2);
  const light2 = softLightVariantOf(c2, 0, 0.94, 0.16);

  const lightFg = pickContrastingFg(deep1, rgbToHsl(...hexToRgbTuple(c1))[0]);
  const darkFg1 = deepVariantOf(c1, 0, 0.14, 0.42);
  const darkFg2 = deepVariantOf(c2, 0, 0.14, 0.4);

  const solidFg1 = pickContrastingFg(c1, rgbToHsl(...hexToRgbTuple(c1))[0]);
  const solidFg2 = pickContrastingFg(c2, rgbToHsl(...hexToRgbTuple(c2))[0]);

  const cornerPosCycle: GlowPosition[] = ['corners', 'bottom-right', 'top-left', 'bottom-left'];
  const cornerPos = cornerPosCycle[seed % cornerPosCycle.length];

  const noGlow = {
    enabled: false,
    color: c1,
    position: 'bottom' as GlowPosition,
    intensity: 0,
    radius: 85,
    symbolGlow: 0,
    rimGlow: 0,
    useSecondColor: false,
    secondColor: c2,
    softness: 69,
    centerFill: 0,
    offsetX: 0,
    offsetY: 0,
    rimThickness: 36,
    coreBoost: 50,
    blend: 'normal' as const,
  };

  return [
    // --- Обычные (без glow) ---
    {
      id: `plain-deep-${seed}`,
      category: 'plain',
      title: 'Тёмный тон обоев',
      subtitle: 'Без свечения · строгий',
      preset: {
        label: 'Тёмный тон обоев',
        bg: deep1,
        fg: lightFg,
        glow: noGlow,
      },
    },
    {
      id: `plain-light-${seed}`,
      category: 'plain',
      title: 'Светлый пастель',
      subtitle: 'Без свечения · чистый',
      preset: {
        label: 'Светлый пастель',
        bg: light1,
        fg: darkFg1,
        glow: noGlow,
      },
    },
    {
      id: `plain-accent1-${seed}`,
      category: 'plain',
      title: 'Заливка · Основной',
      subtitle: 'Акцент обоев на фоне',
      preset: {
        label: 'Заливка · Основной',
        bg: c1,
        fg: solidFg1,
        glow: noGlow,
      },
    },
    {
      id: `plain-accent2-${seed}`,
      category: 'plain',
      title: 'Заливка · Второй',
      subtitle: 'Дополнительный цвет',
      preset: {
        label: 'Заливка · Второй',
        bg: c2,
        fg: solidFg2,
        glow: noGlow,
      },
    },
    {
      id: `plain-graphite-${seed}`,
      category: 'plain',
      title: 'Тёмный + акцент',
      subtitle: 'Цветной символ на тёмном',
      preset: {
        label: 'Тёмный + акцент',
        bg: deepNeutral,
        fg: shiftHexHue(c1, 0, 0.92, 0.14),
        glow: noGlow,
      },
    },
    {
      id: `plain-soft-inv-${seed}`,
      category: 'plain',
      title: 'Светлый + второй тон',
      subtitle: 'Спокойный контраст',
      preset: {
        label: 'Светлый + второй тон',
        bg: light2,
        fg: darkFg2,
        glow: noGlow,
      },
    },

    // --- С Glow эффектом ---
    {
      id: `glow-bottom-${seed}`,
      category: 'glow',
      title: 'Glow снизу',
      subtitle: 'Классическое свечение',
      preset: {
        label: 'Glow снизу',
        bg: deep1,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c1,
          position: 'bottom',
          intensity: 88,
          radius: 88,
          symbolGlow: 20,
          rimGlow: 18,
          useSecondColor: false,
          secondColor: c2,
          softness: 72,
          centerFill: 0,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 34,
          coreBoost: 48,
          blend: 'normal',
        },
      },
    },
    {
      id: `glow-top-${seed}`,
      category: 'glow',
      title: 'Glow сверху',
      subtitle: 'Атмосферная шапка',
      preset: {
        label: 'Glow сверху',
        bg: deep2,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c2,
          position: 'top',
          intensity: 84,
          radius: 90,
          symbolGlow: 18,
          rimGlow: 16,
          useSecondColor: false,
          secondColor: c1,
          softness: 76,
          centerFill: 0,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 32,
          coreBoost: 44,
          blend: 'screen',
        },
      },
    },
    {
      id: `glow-sides-${seed}`,
      category: 'glow',
      title: 'Glow по бокам',
      subtitle: 'Симметричные края',
      preset: {
        label: 'Glow по бокам',
        bg: deep1,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c1,
          position: 'sides',
          intensity: 86,
          radius: 92,
          symbolGlow: 16,
          rimGlow: 20,
          useSecondColor: false,
          secondColor: c2,
          softness: 70,
          centerFill: 0,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 34,
          coreBoost: 46,
          blend: 'screen',
        },
      },
    },
    {
      id: `glow-rim-${seed}`,
      category: 'glow',
      title: 'Светящаяся рамка',
      subtitle: 'Контур в тон обоев',
      preset: {
        label: 'Светящаяся рамка',
        bg: deepNeutral,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c3,
          position: 'rim',
          intensity: 90,
          radius: 86,
          symbolGlow: 18,
          rimGlow: 30,
          useSecondColor: false,
          secondColor: c1,
          softness: 66,
          centerFill: 10,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 38,
          coreBoost: 52,
          blend: 'screen',
        },
      },
    },
    {
      id: `glow-center-${seed}`,
      category: 'glow',
      title: 'Сияние из центра',
      subtitle: 'Без чёрного пятна',
      preset: {
        label: 'Сияние из центра',
        bg: deep1,
        fg: '#f7f9ff',
        glow: {
          enabled: true,
          color: c1,
          position: 'center',
          intensity: 84,
          radius: 112,
          symbolGlow: 22,
          rimGlow: 10,
          useSecondColor: false,
          secondColor: c2,
          softness: 84,
          centerFill: 58,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 32,
          coreBoost: 50,
          blend: 'screen',
        },
      },
    },
    {
      id: `glow-light-halo-${seed}`,
      category: 'glow',
      title: 'Светлый с ореолом',
      subtitle: 'Мягкий цветной отблеск',
      preset: {
        label: 'Светлый с ореолом',
        bg: light1,
        fg: darkFg1,
        glow: {
          enabled: true,
          color: c1,
          position: 'bottom',
          intensity: 58,
          radius: 95,
          symbolGlow: 10,
          rimGlow: 14,
          useSecondColor: false,
          secondColor: c2,
          softness: 82,
          centerFill: 18,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 36,
          coreBoost: 30,
          blend: 'normal',
        },
      },
    },

    // --- С двойным градиентом ---
    {
      id: `dual-sides-${seed}`,
      category: 'dual',
      title: 'Дуэт · Бока',
      subtitle: 'Двойной градиент',
      preset: {
        label: 'Дуэт · Бока',
        bg: deep1,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c1,
          useSecondColor: true,
          secondColor: c2,
          position: 'sides',
          intensity: 88,
          radius: 94,
          symbolGlow: 18,
          rimGlow: 22,
          softness: 74,
          centerFill: 16,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 34,
          coreBoost: 46,
          blend: 'screen',
        },
      },
    },
    {
      id: `dual-corners-${seed}`,
      category: 'dual',
      title: 'Дуэт · Углы',
      subtitle: 'Переход по диагонали',
      preset: {
        label: 'Дуэт · Углы',
        bg: deep2,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c1,
          useSecondColor: true,
          secondColor: c2,
          position: cornerPos,
          intensity: 86,
          radius: 102,
          symbolGlow: 20,
          rimGlow: 18,
          softness: 78,
          centerFill: 20,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 34,
          coreBoost: 44,
          blend: 'screen',
        },
      },
    },
    {
      id: `dual-tb-${seed}`,
      category: 'dual',
      title: 'Дуэт · Верх / Низ',
      subtitle: 'Градиент во всю плитку',
      preset: {
        label: 'Дуэт · Верх / Низ',
        bg: deep1,
        fg: '#f7f9ff',
        glow: {
          enabled: true,
          color: c1,
          useSecondColor: true,
          secondColor: c2,
          position: 'top-bottom',
          intensity: 88,
          radius: 104,
          symbolGlow: 18,
          rimGlow: 20,
          softness: 80,
          centerFill: 28,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 34,
          coreBoost: 48,
          blend: 'screen',
        },
      },
    },
    {
      id: `dual-full-${seed}`,
      category: 'dual',
      title: 'Дуэт · Полный центр',
      subtitle: 'Насыщенная середина',
      preset: {
        label: 'Дуэт · Полный центр',
        bg: deep1,
        fg: '#ffffff',
        glow: {
          enabled: true,
          color: c1,
          useSecondColor: true,
          secondColor: c3,
          position: 'center',
          intensity: 90,
          radius: 122,
          symbolGlow: 22,
          rimGlow: 16,
          softness: 86,
          centerFill: 72,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 34,
          coreBoost: 54,
          blend: 'screen',
        },
      },
    },
    {
      id: `dual-add-${seed}`,
      category: 'dual',
      title: 'Дуэт · Сложение',
      subtitle: 'Яркий контраст (Add)',
      preset: {
        label: 'Дуэт · Сложение',
        bg: deep3,
        fg: '#f7f9ff',
        glow: {
          enabled: true,
          color: c2,
          useSecondColor: true,
          secondColor: c3,
          position: 'corners',
          intensity: 80,
          radius: 96,
          symbolGlow: 20,
          rimGlow: 24,
          softness: 70,
          centerFill: 18,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 32,
          coreBoost: 48,
          blend: 'add',
        },
      },
    },
    {
      id: `dual-rim-${seed}`,
      category: 'dual',
      title: 'Дуэт · Рамка',
      subtitle: 'Двухцветный контур',
      preset: {
        label: 'Дуэт · Рамка',
        bg: deepNeutral,
        fg: lightFg,
        glow: {
          enabled: true,
          color: c1,
          useSecondColor: true,
          secondColor: c3,
          position: 'rim',
          intensity: 92,
          radius: 92,
          symbolGlow: 16,
          rimGlow: 28,
          softness: 68,
          centerFill: 22,
          offsetX: 0,
          offsetY: 0,
          rimThickness: 40,
          coreBoost: 50,
          blend: 'screen',
        },
      },
    },
  ];
}
