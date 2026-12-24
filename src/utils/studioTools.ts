import type {
  ExportShapeMask,
  GlowBlendMode,
  GlowPosition,
  IconItem,
  IconShape,
  PolarityMode,
  PresetPalette,
  RecolorMode,
  SavedUserPreset,
  ShadowMode,
  UiPrefs,
} from '../types/icon';
import { getContrastRatio } from './contrastAndPresets';
import { hexToRgb, normalizeHex } from './recolorEngine';

// ---------------------------------------------------------------------------
// 1. Color Harmony & Random Palette Generator
// ---------------------------------------------------------------------------

export type HarmonyKind = 'random' | 'monochrome' | 'complementary' | 'analogous' | 'pastel';

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(1, s));
  const ll = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return `#${[r + m, g + m, b + m]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

export function generateHarmonyPalette(baseHex: string, kind: HarmonyKind): PresetPalette {
  const safeHex = normalizeHex(baseHex) || '#265cff';
  const [r, g, b] = hexToRgb(safeHex);
  const [baseH] = rgbToHsl(r, g, b);

  let bg = '#0f1320';
  let fg = '#f2f5fc';
  let glowColor = '#4f7cff';
  let secondColor = '#22d3ee';
  let useSecond = false;
  let pos: GlowPosition = 'bottom';
  let label = 'Гармония';

  if (kind === 'monochrome') {
    bg = hslToHex(baseH, 0.34, 0.11);
    fg = hslToHex(baseH, 0.25, 0.94);
    glowColor = hslToHex(baseH, 0.72, 0.56);
    label = 'Монохром';
  } else if (kind === 'complementary') {
    const compH = (baseH + 180) % 360;
    bg = hslToHex(baseH, 0.4, 0.1);
    fg = hslToHex(compH, 0.35, 0.94);
    glowColor = hslToHex(compH, 0.82, 0.58);
    secondColor = hslToHex(baseH, 0.8, 0.55);
    useSecond = true;
    pos = 'sides';
    label = 'Комплементарная';
  } else if (kind === 'analogous') {
    const h2 = (baseH + 34) % 360;
    const h3 = (baseH + 332) % 360;
    bg = hslToHex(baseH, 0.38, 0.1);
    fg = hslToHex(h2, 0.28, 0.94);
    glowColor = hslToHex(h2, 0.78, 0.56);
    secondColor = hslToHex(h3, 0.76, 0.56);
    useSecond = true;
    pos = 'corners';
    label = 'Родственная';
  } else if (kind === 'pastel') {
    const h2 = (baseH + 42) % 360;
    bg = hslToHex(baseH, 0.28, 0.92);
    fg = hslToHex(baseH, 0.32, 0.18);
    glowColor = hslToHex(h2, 0.72, 0.74);
    secondColor = hslToHex(baseH, 0.65, 0.76);
    useSecond = true;
    pos = 'sides';
    label = 'Пастель';
  } else {
    const h = Math.floor(Math.random() * 360);
    const isLight = Math.random() < 0.22;
    const h2 = (h + 28 + Math.floor(Math.random() * 68)) % 360;
    const positions: GlowPosition[] = ['bottom', 'sides', 'corners', 'rim', 'top-bottom'];
    pos = positions[Math.floor(Math.random() * positions.length)];
    if (isLight) {
      bg = hslToHex(h, 0.26, 0.92);
      fg = hslToHex(h, 0.34, 0.15);
      glowColor = hslToHex(h2, 0.7, 0.72);
      secondColor = hslToHex(h, 0.66, 0.75);
    } else {
      bg = hslToHex(h, 0.42, 0.09 + Math.random() * 0.05);
      fg = hslToHex(h, 0.22, 0.95);
      glowColor = hslToHex(h, 0.84, 0.56);
      secondColor = hslToHex(h2, 0.8, 0.58);
    }
    useSecond = Math.random() > 0.35;
    label = 'Случайная';
  }

  // Guarantee high contrast between tile background and inner symbol
  if (getContrastRatio(bg, fg) < 4.5) {
    fg = kind === 'pastel' ? '#161922' : '#f4f6fb';
  }

  return {
    label,
    bg,
    fg,
    glow: {
      enabled: true,
      color: glowColor,
      useSecondColor: useSecond,
      secondColor,
      position: pos,
      intensity: kind === 'pastel' ? 54 : 78,
      radius: 90,
      symbolGlow: 16,
      rimGlow: 18,
      softness: 74,
      blend: kind === 'pastel' ? 'normal' : 'screen',
      rimThickness: 34,
      coreBoost: 36,
      offsetX: 0,
      offsetY: 0,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Export Shape Masking (including authentic HyperOS / Xiaomi Squircle)
// ---------------------------------------------------------------------------

export function traceExportShapePath(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mask: ExportShapeMask | IconShape
): void {
  const s = Math.min(w, h);
  ctx.beginPath();
  if (mask === 'shape-circle') {
    ctx.arc(w / 2, h / 2, s / 2, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }
  if (mask === 'shape-squircle') {
    // Superellipse-inspired Xiaomi / HyperOS squircle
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
  const r =
    mask === 'shape-square'
      ? s * 0.06
      : mask === 'shape-rounded'
        ? s * 0.22
        : 0;
  if (r <= 0) {
    ctx.rect(0, 0, w, h);
    ctx.closePath();
    return;
  }
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// 3. Missing Icon Generator (by package name + letter / simple glyph)
// ---------------------------------------------------------------------------

export type GeneratedGlyph =
  | 'letter'
  | 'star'
  | 'bolt'
  | 'shield'
  | 'heart'
  | 'folder'
  | 'mail'
  | 'globe'
  | 'music'
  | 'camera'
  | 'chat';

export function deriveShortLabelFromPackage(pkg: string): string {
  const stem = pkg
    .trim()
    .replace(/\.png$/i, '')
    .split(/[._-]+/)
    .filter(
      (p) =>
        p &&
        !['com', 'org', 'net', 'ru', 'io', 'android', 'miui', 'xiaomi', 'app', 'client'].includes(
          p.toLowerCase()
        )
    );
  const last = stem[stem.length - 1] || pkg.trim() || 'A';
  return last.charAt(0).toUpperCase();
}

export function normalizePackageFileName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/\.png$/i, '');
  return `${cleaned || 'custom_app'}.png`;
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  glyph: GeneratedGlyph,
  label: string,
  size: number,
  color: string
): void {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.25;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.055;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (glyph) {
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 1.15 : r * 0.5;
        const x = cx + Math.cos(ang) * rad;
        const y = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bolt': {
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.22, cy - r * 1.18);
      ctx.lineTo(cx - r * 0.72, cy + r * 0.14);
      ctx.lineTo(cx - r * 0.05, cy + r * 0.14);
      ctx.lineTo(cx - r * 0.24, cy + r * 1.18);
      ctx.lineTo(cx + r * 0.72, cy - r * 0.18);
      ctx.lineTo(cx + r * 0.05, cy - r * 0.18);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shield': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 1.1);
      ctx.lineTo(cx + r * 0.9, cy - r * 0.65);
      ctx.lineTo(cx + r * 0.82, cy + r * 0.2);
      ctx.quadraticCurveTo(cx + r * 0.5, cy + r * 0.95, cx, cy + r * 1.16);
      ctx.quadraticCurveTo(cx - r * 0.5, cy + r * 0.95, cx - r * 0.82, cy + r * 0.2);
      ctx.lineTo(cx - r * 0.9, cy - r * 0.65);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.95);
      ctx.bezierCurveTo(cx - r * 1.3, cy + r * 0.15, cx - r * 1.1, cy - r * 1.05, cx, cy - r * 0.35);
      ctx.bezierCurveTo(cx + r * 1.1, cy - r * 1.05, cx + r * 1.3, cy + r * 0.15, cx, cy + r * 0.95);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'folder': {
      ctx.beginPath();
      ctx.roundRect(cx - r * 1.0, cy - r * 0.62, r * 2.0, r * 1.42, size * 0.04);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(cx - r * 1.0, cy - r * 0.88, r * 0.88, r * 0.45, size * 0.03);
      ctx.fill();
      break;
    }
    case 'mail': {
      ctx.beginPath();
      ctx.roundRect(cx - r * 1.05, cy - r * 0.72, r * 2.1, r * 1.44, size * 0.04);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.98, cy - r * 0.6);
      ctx.lineTo(cx, cy + r * 0.16);
      ctx.lineTo(cx + r * 0.98, cy - r * 0.6);
      ctx.stroke();
      break;
    }
    case 'globe': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.48, r * 1.02, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.0, cy);
      ctx.lineTo(cx + r * 1.0, cy);
      ctx.stroke();
      break;
    }
    case 'music': {
      ctx.fillRect(cx + r * 0.25, cy - r * 0.88, r * 0.24, r * 1.42);
      ctx.beginPath();
      ctx.roundRect(cx + r * 0.25, cy - r * 0.95, r * 0.72, r * 0.3, size * 0.03);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.06, cy + r * 0.56, r * 0.44, r * 0.32, -0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'camera': {
      ctx.beginPath();
      ctx.roundRect(cx - r * 1.05, cy - r * 0.62, r * 2.1, r * 1.42, size * 0.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.1, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'chat': {
      ctx.beginPath();
      ctx.roundRect(cx - r * 1.0, cy - r * 0.76, r * 2.0, r * 1.32, size * 0.07);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy + r * 0.5);
      ctx.lineTo(cx - r * 0.75, cy + r * 0.98);
      ctx.lineTo(cx + r * 0.02, cy + r * 0.52);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'letter':
    default: {
      const text = (label.trim() || 'A').slice(0, 2).toUpperCase();
      const fontSize = Math.round(size * (text.length === 1 ? 0.46 : 0.34));
      ctx.font = `700 ${fontSize}px "Manrope", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + size * 0.02);
      break;
    }
  }
  ctx.restore();
}

export async function createGeneratedIconBlob(options: {
  label: string;
  glyph: GeneratedGlyph;
  size?: number;
}): Promise<Blob> {
  const size = Math.max(96, Math.min(512, options.size ?? 256));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');

  // Neutral high-contrast light tile + dark symbol so auto-polarity & recolorEngine always match studio palette cleanly
  ctx.fillStyle = '#dfe4e7';
  ctx.fillRect(0, 0, size, size);
  drawGlyph(ctx, options.glyph, options.label, size, '#374151');

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось создать PNG'))),
      'image/png'
    );
  });
}

// ---------------------------------------------------------------------------
// 4. Dynamic Clock & Calendar Fancy Icons for Xiaomi / HyperOS MTZ
// ---------------------------------------------------------------------------

async function canvasBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось создать PNG слой fancy_icons'))),
      'image/png'
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildDynamicMtzFancyEntries(options: {
  bgHex: string;
  fgHex: string;
  glowColorHex?: string;
  shape: IconShape;
}): Promise<Array<{ path: string; data: string | Uint8Array }>> {
  const S = 256;
  const bg = normalizeHex(options.bgHex) || '#111521';
  const fg = normalizeHex(options.fgHex) || '#f2f5fc';
  const glow = normalizeHex(options.glowColorHex || '') || fg;

  const drawBaseTile = (ctx: CanvasRenderingContext2D) => {
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    traceExportShapePath(ctx, S, S, options.shape === 'shape-rounded' ? 'shape-rounded' : options.shape);
    ctx.clip();
    const grad = ctx.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
    const rg = ctx.createRadialGradient(S / 2, S * 0.9, 10, S / 2, S * 0.9, S * 0.72);
    const [gr, gg, gb] = hexToRgb(glow);
    rg.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0.28)`);
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, S, S);
    ctx.restore();
  };

  // --- Clock (com.android.deskclock) ---
  const clockBg = document.createElement('canvas');
  clockBg.width = S;
  clockBg.height = S;
  const cbCtx = clockBg.getContext('2d');
  if (cbCtx) {
    drawBaseTile(cbCtx);
    cbCtx.save();
    cbCtx.strokeStyle = fg;
    cbCtx.globalAlpha = 0.22;
    cbCtx.lineWidth = 6;
    cbCtx.beginPath();
    cbCtx.arc(S / 2, S / 2, S * 0.34, 0, Math.PI * 2);
    cbCtx.stroke();
    cbCtx.globalAlpha = 0.75;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const major = i % 3 === 0;
      const r1 = S * (major ? 0.27 : 0.305);
      const r2 = S * 0.34;
      cbCtx.lineWidth = major ? 5 : 2.5;
      cbCtx.beginPath();
      cbCtx.moveTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1);
      cbCtx.lineTo(S / 2 + Math.cos(a) * r2, S / 2 + Math.sin(a) * r2);
      cbCtx.stroke();
    }
    cbCtx.restore();
  }

  const hourC = document.createElement('canvas');
  hourC.width = S;
  hourC.height = S;
  const hCtx = hourC.getContext('2d');
  if (hCtx) {
    hCtx.strokeStyle = fg;
    hCtx.lineWidth = 10;
    hCtx.lineCap = 'round';
    hCtx.beginPath();
    hCtx.moveTo(S / 2, S / 2);
    hCtx.lineTo(S / 2, S * 0.3);
    hCtx.stroke();
  }

  const minC = document.createElement('canvas');
  minC.width = S;
  minC.height = S;
  const mCtx = minC.getContext('2d');
  if (mCtx) {
    mCtx.strokeStyle = fg;
    mCtx.lineWidth = 6;
    mCtx.lineCap = 'round';
    mCtx.beginPath();
    mCtx.moveTo(S / 2, S / 2);
    mCtx.lineTo(S / 2, S * 0.21);
    mCtx.stroke();
  }

  const dotC = document.createElement('canvas');
  dotC.width = S;
  dotC.height = S;
  const dCtx = dotC.getContext('2d');
  if (dCtx) {
    dCtx.fillStyle = fg;
    dCtx.beginPath();
    dCtx.arc(S / 2, S / 2, 10, 0, Math.PI * 2);
    dCtx.fill();
  }

  const clockManifest = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<Icon version="1" frameRate="1" width="256" height="256" screenWidth="1080" resDensity="480" extraResourcesDensity="480">',
    '  <Image src="bg.png" x="0" y="0" />',
    '  <Image src="hour.png" x="128" y="128" align="center" alignV="center" pivotX="128" pivotY="128" rotation="#hour12*30+#minute*0.5" />',
    '  <Image src="minute.png" x="128" y="128" align="center" alignV="center" pivotX="128" pivotY="128" rotation="#minute*6" />',
    '  <Image src="center.png" x="0" y="0" />',
    '</Icon>',
  ].join('\n');

  // --- Calendar (com.android.calendar) ---
  const calBg = document.createElement('canvas');
  calBg.width = S;
  calBg.height = S;
  const calCtx = calBg.getContext('2d');
  if (calCtx) {
    drawBaseTile(calCtx);
    calCtx.save();
    traceExportShapePath(calCtx, S, S, options.shape === 'shape-rounded' ? 'shape-rounded' : options.shape);
    calCtx.clip();
    calCtx.fillStyle = glow;
    calCtx.globalAlpha = 0.24;
    calCtx.fillRect(0, 0, S, S * 0.28);
    calCtx.restore();
  }

  const calManifest = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<Icon version="1" frameRate="0" width="256" height="256" screenWidth="1080" resDensity="480" extraResourcesDensity="480">',
    '  <Image src="bg.png" x="0" y="0" />',
    `  <DateTime x="128" y="42" color="${fg}" size="28" align="center" alignV="center" format="EEE" />`,
    `  <DateTime x="128" y="152" color="${fg}" size="112" align="center" alignV="center" bold="true" format="dd" />`,
    '</Icon>',
  ].join('\n');

  return [
    { path: 'fancy_icons/com.android.deskclock/manifest.xml', data: clockManifest },
    { path: 'fancy_icons/com.android.deskclock/bg.png', data: await canvasBytes(clockBg) },
    { path: 'fancy_icons/com.android.deskclock/hour.png', data: await canvasBytes(hourC) },
    { path: 'fancy_icons/com.android.deskclock/minute.png', data: await canvasBytes(minC) },
    { path: 'fancy_icons/com.android.deskclock/center.png', data: await canvasBytes(dotC) },
    { path: 'fancy_icons/com.android.calendar/manifest.xml', data: calManifest },
    { path: 'fancy_icons/com.android.calendar/bg.png', data: await canvasBytes(calBg) },
  ];
}

// ---------------------------------------------------------------------------
// 5. Full Project Backup Export & Import (.ipsproj.json)
// ---------------------------------------------------------------------------

export const PROJECT_BACKUP_FORMAT = 'ips_project_backup';
export const PROJECT_BACKUP_VERSION = 1;

export interface ProjectIconRecord {
  name: string;
  zipPath: string;
  dataUrl: string;
  excluded?: boolean;
  customColorApplied?: boolean;
}

export interface ProjectBackupPayload {
  format: typeof PROJECT_BACKUP_FORMAT;
  version: number;
  savedAt: string;
  palette: {
    bg: string;
    fg: string;
    mode: RecolorMode;
    polarity: PolarityMode;
    shadow: ShadowMode;
    glow: {
      enabled: boolean;
      color: string;
      position: GlowPosition;
      intensity: number;
      radius: number;
      symbolGlow: number;
      rimGlow: number;
      useSecondColor: boolean;
      secondColor: string;
      softness: number;
      centerFill: number;
      offsetX: number;
      offsetY: number;
      rimThickness: number;
      coreBoost: number;
      blend: GlowBlendMode;
    };
    symbolScale: number;
    outlineWidth: number;
    outlineColor: string;
    shadowBlur: number;
    shadowOpacity: number;
    autoCrop: boolean;
  };
  uiPrefs: Partial<UiPrefs>;
  savedPresets: SavedUserPreset[];
  icons: ProjectIconRecord[];
}

export function serializeProjectBackup(
  items: IconItem[],
  palette: ProjectBackupPayload['palette'],
  uiPrefs: UiPrefs,
  savedPresets: SavedUserPreset[]
): string {
  const icons: ProjectIconRecord[] = items.map((item) => ({
    name: item.name,
    zipPath: item.zipPath,
    dataUrl: item.canvas.toDataURL('image/png'),
    excluded: Boolean(item.excluded),
    customColorApplied: Boolean(item.customColorApplied),
  }));

  const payload: ProjectBackupPayload = {
    format: PROJECT_BACKUP_FORMAT,
    version: PROJECT_BACKUP_VERSION,
    savedAt: new Date().toISOString(),
    palette,
    uiPrefs: {
      shape: uiPrefs.shape,
      compact: uiPrefs.compact,
      mtzExport: uiPrefs.mtzExport,
    },
    savedPresets,
    icons,
  };
  return JSON.stringify(payload);
}

export function parseProjectBackup(rawJson: string): ProjectBackupPayload {
  const parsed = JSON.parse(rawJson) as Partial<ProjectBackupPayload>;
  if (!parsed || parsed.format !== PROJECT_BACKUP_FORMAT || !parsed.palette) {
    throw new Error('Неверный формат файла проекта (.ipsproj.json)');
  }
  const icons = Array.isArray(parsed.icons)
    ? parsed.icons.filter(
        (x): x is ProjectIconRecord =>
          Boolean(x && typeof x.name === 'string' && typeof x.dataUrl === 'string' && x.dataUrl.startsWith('data:image/'))
      )
    : [];
  const savedPresets = Array.isArray(parsed.savedPresets) ? parsed.savedPresets : [];
  return {
    format: PROJECT_BACKUP_FORMAT,
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    palette: parsed.palette,
    uiPrefs: parsed.uiPrefs && typeof parsed.uiPrefs === 'object' ? parsed.uiPrefs : {},
    savedPresets,
    icons,
  };
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);base64/.exec(meta || '');
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}
