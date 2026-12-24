import type { IconItem, IconShape, SavedUserPreset } from '../types/icon';
import { ensureRecoloredCanvas, hexToRgb, normalizeHex } from './recolorEngine';

const SAVED_PRESETS_KEY = 'ips_saved_presets';

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function suggestContrastFix(bgHex: string, fgHex: string): string {
  const bgLum = getRelativeLuminance(bgHex);
  const [r, g, b] = hexToRgb(fgHex);
  // Move symbol toward light white on dark background, or dark charcoal on light background
  const target: [number, number, number] = bgLum < 0.36 ? [246, 248, 252] : [18, 20, 26];
  for (let step = 1; step <= 10; step++) {
    const t = step / 10;
    const cand = rgbToHex(
      r + (target[0] - r) * t,
      g + (target[1] - g) * t,
      b + (target[2] - b) * t
    );
    if (getContrastRatio(bgHex, cand) >= 4.5) {
      return cand;
    }
  }
  return rgbToHex(target[0], target[1], target[2]);
}

export function loadSavedPresets(): SavedUserPreset[] {
  try {
    const raw = localStorage.getItem(SAVED_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SavedUserPreset =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        typeof p.bg === 'string' &&
        typeof p.fg === 'string'
    );
  } catch {
    return [];
  }
}

export function saveSavedPresets(presets: SavedUserPreset[]): void {
  try {
    localStorage.setItem(SAVED_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeSavedPresetName(name: string): string {
  return name.trim().slice(0, 32) || 'Мой пресет';
}

export function makeSavedPresetId(): string {
  return `up_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

const KNOWN_APP_LABELS: Record<string, string> = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  vkontakte: 'VK',
  instagram: 'Instagram',
  youtube: 'YouTube',
  camera: 'Камера',
  gallery: 'Галерея',
  contacts: 'Контакты',
  dialer: 'Телефон',
  phone: 'Телефон',
  mms: 'Сообщения',
  messaging: 'Сообщения',
  settings: 'Настройки',
  chrome: 'Chrome',
  browser: 'Браузер',
  music: 'Музыка',
  spotify: 'Spotify',
  clock: 'Часы',
  calendar: 'Календарь',
  calculator: 'Калькулятор',
  notes: 'Заметки',
  weather: 'Погода',
  files: 'Файлы',
  fileexplorer: 'Проводник',
  securitycenter: 'Безопасность',
  themestore: 'Темы',
  play: 'Play Маркет',
  vending: 'Play Маркет',
  gmail: 'Почта',
  maps: 'Карты',
  yandex: 'Яндекс',
  sberbank: 'Сбер',
  tbank: 'Т-Банк',
  tinkoff: 'Т-Банк',
  tiktok: 'TikTok',
  discord: 'Discord',
};

export function prettyAppLabel(fileName: string): string {
  const stem = String(fileName || '')
    .replace(/\.[^.]+$/, '')
    .toLowerCase();
  for (const [key, label] of Object.entries(KNOWN_APP_LABELS)) {
    if (stem.includes(key)) return label;
  }
  const parts = stem.split(/[._-]+/).filter(Boolean);
  const meaningful = parts.filter(
    (p) => !['com', 'org', 'net', 'ru', 'android', 'miui', 'xiaomi', 'app', 'icon', 'client'].includes(p)
  );
  const raw = meaningful[meaningful.length - 1] || parts[parts.length - 1] || 'App';
  return raw.charAt(0).toUpperCase() + raw.slice(1, 14);
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export interface CoverOptions {
  title?: string;
  bgHex?: string;
  fgHex?: string;
  shape?: IconShape;
  wallpaperBlob?: Blob | null;
  wallpaperUrl?: string | null;
  width?: number;
  height?: number;
}

export async function generateMtzPreviewCoverCanvas(
  items: IconItem[],
  options: CoverOptions
): Promise<HTMLCanvasElement> {
  const W = options.width ?? 720;
  const H = options.height ?? 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D недоступен');
  }

  // Backdrop: wallpaper (if provided) or calm gradient derived from palette
  let drewBg = false;
  const wpSource = options.wallpaperBlob || options.wallpaperUrl;
  if (wpSource) {
    let tempUrl: string | null = null;
    try {
      const src =
        typeof wpSource === 'string' ? wpSource : (tempUrl = URL.createObjectURL(wpSource));
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('wp load error'));
        el.src = src;
      });
      const natW = img.naturalWidth || img.width || W;
      const natH = img.naturalHeight || img.height || H;
      const scale = Math.max(W / natW, H / natH);
      const dw = natW * scale;
      const dh = natH * scale;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(0, 0, W, H);
      drewBg = true;
    } catch {
      drewBg = false;
    } finally {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
    }
  }

  if (!drewBg) {
    const baseHex = normalizeHex(options.bgHex || '#10131a') || '#10131a';
    const [r, g, b] = hexToRgb(baseHex);
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, `rgb(${Math.min(255, r + 18)}, ${Math.min(255, g + 20)}, ${Math.min(255, b + 28)})`);
    grad.addColorStop(0.55, `rgb(${Math.max(0, r - 6)}, ${Math.max(0, g - 6)}, ${Math.max(0, b - 4)})`);
    grad.addColorStop(1, '#090a0e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle top Xiaomi status bar & clock
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = `600 ${Math.round(W * 0.032)}px "Manrope", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('12:30', W * 0.08, H * 0.055);
  ctx.textAlign = 'right';
  ctx.fillText('5G  100%', W * 0.92, H * 0.055);

  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.round(W * 0.11)}px "Manrope", system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fillText('12:30', W / 2, H * 0.17);
  ctx.font = `500 ${Math.round(W * 0.034)}px "Manrope", system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText((options.title || 'Recolored Icons').slice(0, 28), W / 2, H * 0.215);

  // 4×5 icon showcase grid
  const cols = 4;
  const rows = 5;
  const sample = items.slice(0, cols * rows);
  const padX = W * 0.09;
  const gridW = W - padX * 2;
  const cellW = gridW / cols;
  const iconSize = Math.round(cellW * 0.64);
  const startY = H * 0.27;
  const rowGap = H * 0.118;
  const shape = options.shape ?? 'shape-rounded';

  for (let i = 0; i < sample.length; i++) {
    const item = sample[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = padX + col * cellW + cellW / 2;
    const ix = Math.round(cx - iconSize / 2);
    const iy = Math.round(startY + row * rowGap);

    const srcCanvas = item.excluded ? item.canvas : ensureRecoloredCanvas(item);
    const radius =
      shape === 'shape-circle'
        ? iconSize / 2
        : shape === 'shape-square'
          ? iconSize * 0.08
          : iconSize * 0.22;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = Math.round(iconSize * 0.16);
    ctx.shadowOffsetY = Math.round(iconSize * 0.05);
    traceRoundedRect(ctx, ix, iy, iconSize, iconSize, radius);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceRoundedRect(ctx, ix, iy, iconSize, iconSize, radius);
    ctx.clip();
    ctx.drawImage(srcCanvas, ix, iy, iconSize, iconSize);
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = `500 ${Math.round(W * 0.025)}px "Manrope", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(prettyAppLabel(item.name), cx, iy + iconSize + Math.round(W * 0.036));
  }

  // Bottom dock pill
  const dockW = W * 0.88;
  const dockH = iconSize * 1.38;
  const dockX = (W - dockW) / 2;
  const dockY = H - dockH - H * 0.042;
  ctx.save();
  traceRoundedRect(ctx, dockX, dockY, dockW, dockH, dockH * 0.34);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  const dockIcons = items.slice(0, 4);
  for (let i = 0; i < dockIcons.length; i++) {
    const item = dockIcons[i];
    const dCell = dockW / 4;
    const cx = dockX + i * dCell + dCell / 2;
    const ix = Math.round(cx - iconSize / 2);
    const iy = Math.round(dockY + (dockH - iconSize) / 2);
    const srcCanvas = item.excluded ? item.canvas : ensureRecoloredCanvas(item);
    const radius =
      shape === 'shape-circle'
        ? iconSize / 2
        : shape === 'shape-square'
          ? iconSize * 0.08
          : iconSize * 0.22;
    ctx.save();
    traceRoundedRect(ctx, ix, iy, iconSize, iconSize, radius);
    ctx.clip();
    ctx.drawImage(srcCanvas, ix, iy, iconSize, iconSize);
    ctx.restore();
  }

  return canvas;
}

export async function generateMtzPreviewCoverBytes(
  items: IconItem[],
  options: CoverOptions
): Promise<Uint8Array> {
  const canvas = await generateMtzPreviewCoverCanvas(items, options);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Не удалось создать preview_icons.jpg'))),
      'image/jpeg',
      0.88
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}
