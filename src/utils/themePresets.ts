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
    panel: '#161618',
    panel2: '#202023',
    border: 'rgba(255, 255, 255, 0.1)',
    borderStrong: 'rgba(255, 255, 255, 0.2)',
    text: '#f5f5f7',
    muted: '#9b9ba2',
    headerBg: 'rgba(10, 10, 12, 0.86)',
    checkerA: '#26262a',
    checkerB: '#121215',
    shadowColor: 'rgba(0, 0, 0, 0.65)',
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
  const wpDensity = Math.max(0.28, Math.min(0.92, (wp?.surfaceOpacity ?? 62) / 100));
  const surfaceAlpha = hasActiveWallpaper
    ? wpDensity
    : isLight
      ? 0.94
      : 0.94;
  const subSurfaceAlpha = hasActiveWallpaper
    ? Math.max(0.06, Math.min(0.26, wpDensity * 0.22))
    : isLight
      ? 0.045
      : 0.05;
  const headerAlpha = hasActiveWallpaper
    ? Math.max(0.28, Math.min(0.72, wpDensity * 0.72))
    : isLight
      ? 0.82
      : 0.68;

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--bg', tokens.bg);
  rootStyle.setProperty('--panel', hexToRgba(tokens.panel, surfaceAlpha));
  rootStyle.setProperty('--panel-solid', tokens.panel);
  rootStyle.setProperty(
    '--panel-2',
    isLight
      ? `rgba(17, 24, 39, ${subSurfaceAlpha.toFixed(3)})`
      : `rgba(255, 255, 255, ${subSurfaceAlpha.toFixed(3)})`
  );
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
    isLight ? 'rgba(17, 24, 39, 0.045)' : 'rgba(255, 255, 255, 0.05)'
  );
  rootStyle.setProperty('--accent-ring', hexToRgba(activeAccent, 0.34));
  rootStyle.setProperty('--checker-a', tokens.checkerA);
  rootStyle.setProperty('--checker-b', tokens.checkerB);
  rootStyle.setProperty('--shadow-color', tokens.shadowColor);
  rootStyle.setProperty('--wp-blur', `${Math.max(0, Math.min(40, wp?.blur ?? 14))}px`);
  rootStyle.setProperty('--wp-dim', `${Math.max(0, Math.min(0.92, (wp?.dim ?? 42) / 100))}`);

  // Refined iOS 26 Liquid Glass optical tokens
  rootStyle.setProperty('--liquid-active', isLight ? '#007AFF' : '#32B4FF');
  rootStyle.setProperty(
    '--glass-surface',
    hasActiveWallpaper
      ? isLight
        ? `rgba(255, 255, 255, ${Math.max(0.46, Math.min(0.86, wpDensity)).toFixed(3)})`
        : hexToRgba(tokens.panel, Math.max(0.42, Math.min(0.76, wpDensity * 0.86)))
      : isLight
        ? 'rgba(255, 255, 255, 0.88)'
        : 'rgba(26, 26, 30, 0.78)'
  );
  rootStyle.setProperty(
    '--glass-track',
    hasActiveWallpaper
      ? isLight
        ? 'rgba(248, 250, 252, 0.62)'
        : 'rgba(22, 22, 26, 0.54)'
      : isLight
        ? 'rgba(245, 247, 250, 0.76)'
        : 'rgba(30, 30, 34, 0.62)'
  );
  rootStyle.setProperty(
    '--glass-btn',
    hasActiveWallpaper
      ? isLight
        ? 'rgba(255, 255, 255, 0.58)'
        : 'rgba(44, 44, 48, 0.56)'
      : isLight
        ? 'rgba(255, 255, 255, 0.92)'
        : 'rgba(48, 48, 52, 0.58)'
  );
  rootStyle.setProperty(
    '--glass-btn-active',
    isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.14)'
  );
  rootStyle.setProperty(
    '--glass-rim',
    isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 255, 255, 0.24)'
  );
  rootStyle.setProperty(
    '--glass-rim-strong',
    isLight ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 255, 255, 0.48)'
  );
  rootStyle.setProperty(
    '--glass-edge',
    isLight ? 'rgba(17, 24, 39, 0.08)' : 'rgba(255, 255, 255, 0.09)'
  );
  rootStyle.setProperty(
    '--glass-shadow',
    isLight
      ? '0 14px 36px -18px rgba(17, 24, 39, 0.16)'
      : '0 22px 48px -20px rgba(0, 0, 0, 0.72)'
  );

  const isLiquid = prefs.liquidGlass !== false;
  document.body.classList.toggle('ui-light', isLight);
  document.body.classList.toggle('ui-compact', Boolean(prefs.compact));
  document.body.classList.toggle('ui-liquid', isLiquid);
  document.body.classList.toggle('ui-classic', !isLiquid);
  document.body.classList.toggle('has-wallpaper', hasActiveWallpaper);

  return isLight;
}
