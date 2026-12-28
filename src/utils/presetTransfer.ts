import type {
  GlowBlendMode,
  GlowPosition,
  PolarityMode,
  RecolorMode,
  ShadowMode,
} from '../types/icon';
import { normalizeHex } from './recolorEngine';

export const PRESET_TRANSFER_FORMAT = 'icon-palette-studio-preset';
export const PRESET_TRANSFER_VERSION = 1;
export const PRESET_CODE_PREFIX = 'IPS1:';

export interface PresetTransferPayload {
  format: typeof PRESET_TRANSFER_FORMAT;
  version: number;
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
}

const VALID_MODES: RecolorMode[] = ['adaptive', 'strict2', 'luma', 'vector', 'xiaomi'];
const VALID_POLARITIES: PolarityMode[] = ['auto', 'invert'];
const VALID_SHADOWS: ShadowMode[] = ['neutral', 'remove', 'asis'];
const VALID_POSITIONS: GlowPosition[] = [
  'bottom',
  'top',
  'left',
  'right',
  'sides',
  'top-bottom',
  'corners',
  'center',
  'bottom-right',
  'bottom-left',
  'top-left',
  'top-right',
  'rim',
];
const VALID_BLENDS: GlowBlendMode[] = ['normal', 'screen', 'add'];

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function safeHex(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  return normalizeHex(val) || fallback;
}

export function serializePresetJson(payload: PresetTransferPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function encodePresetCode(payload: PresetTransferPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${PRESET_CODE_PREFIX}${b64}`;
}

function decodePresetCode(code: string): string {
  const raw = code.trim().slice(PRESET_CODE_PREFIX.length).trim();
  const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function parsePresetTransferInput(
  rawInput: string
): { ok: true; payload: PresetTransferPayload } | { ok: false; error: string } {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Вставьте JSON или код настроек (IPS1:...)' };
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(PRESET_CODE_PREFIX)) {
    try {
      jsonText = decodePresetCode(trimmed);
    } catch {
      return { ok: false, error: 'Не удалось расшифровать код IPS1' };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Некорректный JSON. Проверьте вставленный текст' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Ожидается объект настроек' };
  }

  const obj = parsed as Record<string, unknown>;
  const bg = safeHex(obj.bg, '');
  const fg = safeHex(obj.fg, '');
  if (!bg || !fg) {
    return { ok: false, error: 'В настройках отсутствуют цвета bg или fg' };
  }

  const gObj =
    obj.glow && typeof obj.glow === 'object' && !Array.isArray(obj.glow)
      ? (obj.glow as Record<string, unknown>)
      : {};

  const mode = VALID_MODES.includes(obj.mode as RecolorMode)
    ? (obj.mode as RecolorMode)
    : 'adaptive';
  const polarity = VALID_POLARITIES.includes(obj.polarity as PolarityMode)
    ? (obj.polarity as PolarityMode)
    : 'auto';
  const shadow = VALID_SHADOWS.includes(obj.shadow as ShadowMode)
    ? (obj.shadow as ShadowMode)
    : 'neutral';
  const position = VALID_POSITIONS.includes(gObj.position as GlowPosition)
    ? (gObj.position as GlowPosition)
    : 'bottom';
  const blend = VALID_BLENDS.includes(gObj.blend as GlowBlendMode)
    ? (gObj.blend as GlowBlendMode)
    : 'normal';

  return {
    ok: true,
    payload: {
      format: PRESET_TRANSFER_FORMAT,
      version: PRESET_TRANSFER_VERSION,
      bg,
      fg,
      mode,
      polarity,
      shadow,
      glow: {
        enabled: Boolean(gObj.enabled),
        color: safeHex(gObj.color, '#265cff'),
        position,
        intensity: clampInt(gObj.intensity, 88, 0, 100),
        radius: clampInt(gObj.radius, 85, 25, 150),
        symbolGlow: clampInt(gObj.symbolGlow, 20, 0, 100),
        rimGlow: clampInt(gObj.rimGlow, 18, 0, 100),
        useSecondColor: Boolean(gObj.useSecondColor),
        secondColor: safeHex(gObj.secondColor, '#06b6d4'),
        softness: clampInt(gObj.softness, 69, 15, 100),
        centerFill: clampInt(gObj.centerFill, 0, 0, 100),
        offsetX: clampInt(gObj.offsetX, 0, -50, 50),
        offsetY: clampInt(gObj.offsetY, 0, -50, 50),
        rimThickness: clampInt(gObj.rimThickness, 36, 15, 100),
        coreBoost: clampInt(gObj.coreBoost, 50, 0, 100),
        blend,
      },
    },
  };
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted WebViews
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
