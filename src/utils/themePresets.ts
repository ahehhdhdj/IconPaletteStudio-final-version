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
  borderStrong: string;
  text: string;
  muted: string;
  headerBg: string;
  checkerA: string;
  checkerB: string;
  shadowColor: string;
}

export interface QuickThemeItem {
  id: string;
  label: string;
  mode: 'dark' | 'light';
  nightPreset?: NightThemePresetId;
  dayPreset?: DayThemePresetId;
  accent: string;
  bg: string;
  panel: string;
}

export const NIGHT_THEME_PRESETS: Record<NightThemePresetId, ThemeSurfaceTokens> = {
  midnight: {
    label: 'Полуночная',
    bg: '#101218',
    panel: '#171a22',
    panel2: '#1f232d',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.15)',
    text: '#eceff4',
    muted: '#949cab',
    headerBg: 'rgba(23, 26, 34, 0.9)',
    checkerA: '#292e3b',
    checkerB: '#191c25',
    shadowColor: 'rgba(0, 0, 0, 0.36)',
  },
  graphite: {
    label: 'Графитовая',
    bg: '#141518',
    panel: '#1b1d21',
    panel2: '#23262b',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.14)',
    text: '#eceef2',
    muted: '#969ca6',
    headerBg: 'rgba(27, 29, 33, 0.92)',
    checkerA: '#2d3138',
    checkerB: '#1d2025',
    shadowColor: 'rgba(0, 0, 0, 0.35)',
  },
  amoled: {
    label: 'AMOLED',
    bg: '#000000',
    panel: '#0d0e11',
    panel2: '#15171b',
    border: 'rgba(255, 255, 255, 0.1)',
    borderStrong: 'rgba(255, 255, 255, 0.19)',
    text: '#f2f3f5',
    muted: '#8f96a3',
    headerBg: 'rgba(10, 11, 14, 0.92)',
    checkerA: '#22252b',
    checkerB: '#111317',
    shadowColor: 'rgba(0, 0, 0, 0.6)',
  },
  'mint-dark': {
    label: 'Мятная ночь',
    bg: '#0e1514',
    panel: '#151f1d',
    panel2: '#1d2926',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.15)',
    text: '#eaf0ee',
    muted: '#8fa39d',
    headerBg: 'rgba(21, 31, 29, 0.9)',
    checkerA: '#263632',
    checkerB: '#17221f',
    shadowColor: 'rgba(0, 0, 0, 0.38)',
  },
  'crimson-dark': {
    label: 'Красная ночь',
    bg: '#161012',
    panel: '#1f1618',
    panel2: '#291e21',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.15)',
    text: '#f2ecee',
    muted: '#a69499',
    headerBg: 'rgba(31, 22, 24, 0.9)',
    checkerA: '#36272c',
    checkerB: '#22171b',
    shadowColor: 'rgba(0, 0, 0, 0.4)',
  },
};

export const DAY_THEME_PRESETS: Record<DayThemePresetId, ThemeSurfaceTokens> = {
  frost: {
    label: 'Светлая',
    bg: '#f3f4f6',
    panel: '#ffffff',
    panel2: '#eceef2',
    border: 'rgba(17, 24, 39, 0.09)',
    borderStrong: 'rgba(17, 24, 39, 0.16)',
    text: '#161a23',
    muted: '#5d6574',
    headerBg: 'rgba(255, 255, 255, 0.92)',
    checkerA: '#dce0e6',
    checkerB: '#f3f4f6',
    shadowColor: 'rgba(17, 24, 39, 0.07)',
  },
  paper: {
    label: 'Тёплая бумага',
    bg: '#f3f0e9',
    panel: '#fbf9f4',
    panel2: '#eae5db',
    border: 'rgba(46, 37, 22, 0.1)',
    borderStrong: 'rgba(46, 37, 22, 0.17)',
    text: '#1f1b15',
    muted: '#665e51',
    headerBg: 'rgba(251, 249, 244, 0.92)',
    checkerA: '#ded9ce',
    checkerB: '#f4f1ea',
    shadowColor: 'rgba(46, 37, 22, 0.07)',
  },
  pure: {
    label: 'Белая',
    bg: '#ffffff',
    panel: '#f7f8fa',
    panel2: '#eef0f3',
    border: 'rgba(17, 24, 39, 0.09)',
    borderStrong: 'rgba(17, 24, 39, 0.16)',
    text: '#11141c',
    muted: '#5b6270',
    headerBg: 'rgba(255, 255, 255, 0.94)',
    checkerA: '#dfe2e8',
    checkerB: '#f6f7f9',
    shadowColor: 'rgba(17, 24, 39, 0.06)',
  },
  'mint-light': {
    label: 'Мятная',
    bg: '#eef4f2',
    panel: '#f9fbfa',
    panel2: '#e4edea',
    border: 'rgba(20, 48, 41, 0.1)',
    borderStrong: 'rgba(20, 48, 41, 0.17)',
    text: '#142420',
    muted: '#506660',
    headerBg: 'rgba(249, 251, 250, 0.92)',
    checkerA: '#d4e0dc',
    checkerB: '#edf3f1',
    shadowColor: 'rgba(20, 48, 41, 0.07)',
  },
  'crimson-light': {
    label: 'Красная',
    bg: '#f6f0f1',
    panel: '#fcf9fa',
    panel2: '#eee4e6',
    border: 'rgba(56, 20, 28, 0.1)',
    borderStrong: 'rgba(56, 20, 28, 0.17)',
    text: '#241418',
    muted: '#6d545a',
    headerBg: 'rgba(252, 249, 250, 0.92)',
    checkerA: '#e3d5d8',
    checkerB: '#f5eff0',
    shadowColor: 'rgba(56, 20, 28, 0.07)',
  },
};

export const QUICK_THEMES: QuickThemeItem[] = [
  {
    id: 'amoled',
    label: 'AMOLED',
    mode: 'dark',
    nightPreset: 'amoled',
    accent: '#4a5568',
    bg: '#000000',
    panel: '#15171b',
  },
  {
    id: 'white',
    label: 'Белая',
    mode: 'light',
    dayPreset: 'pure',
    accent: '#2c3e55',
    bg: '#ffffff',
    panel: '#eef0f3',
  },
  {
    id: 'mint',
    label: 'Мятная',
    mode: 'dark',
    nightPreset: 'mint-dark',
    accent: '#3b7365',
    bg: '#0e1514',
    panel: '#1d2926',
  },
  {
    id: 'mint-light',
    label: 'Св. мята',
    mode: 'light',
    dayPreset: 'mint-light',
    accent: '#316b5c',
    bg: '#eef4f2',
    panel: '#e4edea',
  },
  {
    id: 'crimson',
    label: 'Красная',
    mode: 'dark',
    nightPreset: 'crimson-dark',
    accent: '#8c3b4c',
    bg: '#161012',
    panel: '#291e21',
  },
  {
    id: 'crimson-light',
    label: 'Св. красная',
    mode: 'light',
    dayPreset: 'crimson-light',
    accent: '#8a3446',
    bg: '#f6f0f1',
    panel: '#eee4e6',
  },
];

export const THEME_ACCENT_SWATCHES = [
  '#4f6280',
  '#3b7365',
  '#8c3b4c',
  '#6b5a7a',
  '#8a6b43',
  '#4a5568',
];

function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [79, 98, 128];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function resolveIsLightTheme(themeMode: ThemeMode, systemPrefersLight: boolean): boolean {
  if (themeMode === 'light') return true;
  if (themeMode === 'dark') return false;
  return systemPrefersLight;
}

export function applyUiThemeToDocument(
  prefs: UiPrefs,
  systemPrefersLight: boolean,
  hasActiveWallpaper = false
): boolean {
  const isLight = resolveIsLightTheme(prefs.themeMode, systemPrefersLight);
  const tokens = isLight
    ? DAY_THEME_PRESETS[prefs.themeVariants.dayPreset] ?? DAY_THEME_PRESETS.frost
    : NIGHT_THEME_PRESETS[prefs.themeVariants.nightPreset] ?? NIGHT_THEME_PRESETS.midnight;

  const activeAccent = isLight
    ? prefs.themeVariants.dayAccent || prefs.accent || '#3b4e6b'
    : prefs.themeVariants.nightAccent || prefs.accent || '#4f6280';

  const wp = prefs.wallpaper;
  const surfaceAlpha = hasActiveWallpaper
    ? Math.max(0.45, Math.min(1, (wp?.surfaceOpacity ?? 82) / 100))
    : 1;
  const subSurfaceAlpha = hasActiveWallpaper
    ? Math.max(0.4, Math.min(1, surfaceAlpha - 0.05))
    : 1;
  const headerAlpha = hasActiveWallpaper
    ? Math.max(0.55, Math.min(0.96, surfaceAlpha - 0.03))
    : isLight
      ? 0.94
      : 0.92;

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--bg', tokens.bg);
  rootStyle.setProperty('--panel', hexToRgba(tokens.panel, surfaceAlpha));
  rootStyle.setProperty('--panel-solid', tokens.panel);
  rootStyle.setProperty('--panel-2', hexToRgba(tokens.panel2, subSurfaceAlpha));
  rootStyle.setProperty('--panel-2-solid', tokens.panel2);
  rootStyle.setProperty('--border', tokens.border);
  rootStyle.setProperty('--border-strong', tokens.borderStrong);
  rootStyle.setProperty('--text', tokens.text);
  rootStyle.setProperty('--muted', tokens.muted);
  rootStyle.setProperty('--header-bg', hexToRgba(tokens.panel, headerAlpha));
  rootStyle.setProperty('--accent', activeAccent);
  rootStyle.setProperty('--accent-2', tokens.text);
  rootStyle.setProperty(
    '--accent-soft',
    isLight ? 'rgba(17, 24, 39, 0.04)' : 'rgba(255, 255, 255, 0.04)'
  );
  rootStyle.setProperty('--accent-ring', hexToRgba(activeAccent, 0.24));
  rootStyle.setProperty('--checker-a', tokens.checkerA);
  rootStyle.setProperty('--checker-b', tokens.checkerB);
  rootStyle.setProperty('--shadow-color', tokens.shadowColor);
  rootStyle.setProperty('--wp-blur', `${Math.max(0, Math.min(40, wp?.blur ?? 12))}px`);
  rootStyle.setProperty('--wp-dim', `${Math.max(0, Math.min(0.92, (wp?.dim ?? 45) / 100))}`);

  document.body.classList.toggle('ui-light', isLight);
  document.body.classList.toggle('ui-compact', Boolean(prefs.compact));
  document.body.classList.toggle('has-wallpaper', hasActiveWallpaper);

  return isLight;
}
