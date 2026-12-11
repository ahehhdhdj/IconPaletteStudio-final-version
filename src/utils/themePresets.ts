import type {
  DayThemePresetId,
  NightThemePresetId,
  ThemeMode,
  UiPrefs,
} from '../types/icon';

export interface ThemeSurfaceTokens {
  label: string;
  bg: string;
  panel: string;
  panel2: string;
  border: string;
  text: string;
  muted: string;
  headerBg: string;
}

export const NIGHT_THEME_PRESETS: Record<NightThemePresetId, ThemeSurfaceTokens> = {
  midnight: {
    label: 'Полуночная',
    bg: '#0c0d14',
    panel: '#151724',
    panel2: '#1c1f30',
    border: 'rgba(255, 255, 255, 0.09)',
    text: '#f3f4f8',
    muted: '#9aa0b8',
    headerBg: 'rgba(21, 23, 36, 0.9)',
  },
  graphite: {
    label: 'Графитовая',
    bg: '#121318',
    panel: '#1a1c24',
    panel2: '#232631',
    border: 'rgba(255, 255, 255, 0.1)',
    text: '#f1f3f7',
    muted: '#a0a6b8',
    headerBg: 'rgba(26, 28, 36, 0.92)',
  },
  amoled: {
    label: 'AMOLED чёрная',
    bg: '#000000',
    panel: '#0e1017',
    panel2: '#171a24',
    border: 'rgba(255, 255, 255, 0.13)',
    text: '#f6f7fb',
    muted: '#9aa1b6',
    headerBg: 'rgba(14, 16, 23, 0.92)',
  },
};

export const DAY_THEME_PRESETS: Record<DayThemePresetId, ThemeSurfaceTokens> = {
  frost: {
    label: 'Светлая',
    bg: '#f4f5fa',
    panel: '#ffffff',
    panel2: '#eef0f7',
    border: 'rgba(15, 20, 40, 0.12)',
    text: '#141726',
    muted: '#5c637a',
    headerBg: 'rgba(255, 255, 255, 0.92)',
  },
  paper: {
    label: 'Тёплая бумага',
    bg: '#f5f2eb',
    panel: '#fcfaf5',
    panel2: '#ebe6dc',
    border: 'rgba(45, 36, 20, 0.12)',
    text: '#1f1b14',
    muted: '#665e50',
    headerBg: 'rgba(252, 250, 245, 0.94)',
  },
  pure: {
    label: 'Чистый белый',
    bg: '#ffffff',
    panel: '#f7f8fb',
    panel2: '#edeff5',
    border: 'rgba(15, 20, 40, 0.12)',
    text: '#101320',
    muted: '#565e73',
    headerBg: 'rgba(255, 255, 255, 0.95)',
  },
};

export const THEME_ACCENT_SWATCHES = [
  '#7c5cff',
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#ec4899',
];

function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [124, 92, 255];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 + (r2 - r1) * ratioB);
  const g = Math.round(g1 + (g2 - g1) * ratioB);
  const b = Math.round(b1 + (b2 - b1) * ratioB);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function resolveIsLightTheme(themeMode: ThemeMode, systemPrefersLight: boolean): boolean {
  if (themeMode === 'light') return true;
  if (themeMode === 'dark') return false;
  return systemPrefersLight;
}

export function applyUiThemeToDocument(prefs: UiPrefs, systemPrefersLight: boolean): boolean {
  const isLight = resolveIsLightTheme(prefs.themeMode, systemPrefersLight);
  const tokens = isLight
    ? DAY_THEME_PRESETS[prefs.themeVariants.dayPreset] ?? DAY_THEME_PRESETS.frost
    : NIGHT_THEME_PRESETS[prefs.themeVariants.nightPreset] ?? NIGHT_THEME_PRESETS.midnight;

  const activeAccent = isLight
    ? prefs.themeVariants.dayAccent || prefs.accent || '#6d4aff'
    : prefs.themeVariants.nightAccent || prefs.accent || '#7c5cff';

  const readableAccentText = isLight
    ? mixHex(activeAccent, '#111827', 0.28)
    : mixHex(activeAccent, '#ffffff', 0.34);

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--bg', tokens.bg);
  rootStyle.setProperty('--panel', tokens.panel);
  rootStyle.setProperty('--panel-2', tokens.panel2);
  rootStyle.setProperty('--border', tokens.border);
  rootStyle.setProperty('--text', tokens.text);
  rootStyle.setProperty('--muted', tokens.muted);
  rootStyle.setProperty('--header-bg', tokens.headerBg);
  rootStyle.setProperty('--accent', activeAccent);
  rootStyle.setProperty('--accent-2', readableAccentText);

  document.body.classList.toggle('ui-light', isLight);
  document.body.classList.toggle('ui-compact', Boolean(prefs.compact));

  return isLight;
}
