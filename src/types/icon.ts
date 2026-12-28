export type RecolorMode = 'adaptive' | 'strict2' | 'luma' | 'vector' | 'xiaomi';
export type PolarityMode = 'auto' | 'invert';
export type ShadowMode = 'neutral' | 'remove' | 'asis';
export type IconShape = 'shape-rounded' | 'shape-circle' | 'shape-square';
export type GridBg = 'bg-checker' | 'bg-dark' | 'bg-light';
export type GlowPosition =
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'sides'
  | 'top-bottom'
  | 'corners'
  | 'center'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-left'
  | 'top-right'
  | 'rim';
export type GlowBlendMode = 'normal' | 'screen' | 'add';

export type AppTab = 'studio' | 'mtz' | 'settings';
export type ThemeMode = 'dark' | 'light' | 'system';
export type NightThemePresetId =
  | 'midnight'
  | 'graphite'
  | 'amoled'
  | 'mint-dark'
  | 'crimson-dark';
export type DayThemePresetId =
  | 'frost'
  | 'paper'
  | 'pure'
  | 'mint-light'
  | 'crimson-light';

export interface ThemeVariantPrefs {
  nightPreset: NightThemePresetId;
  nightAccent: string;
  dayPreset: DayThemePresetId;
  dayAccent: string;
}

export interface WallpaperPrefs {
  enabled: boolean;
  hasImage: boolean;
  fileName: string;
  blur: number; // 0..40 px
  dim: number; // 0..90 %
  surfaceOpacity: number; // 55..100 %
}

export type MtzWallpaperTarget = 'none' | 'both' | 'home' | 'lock';
export type MtzGlobalThemeMode = 'off' | 'layers' | 'full';
export type MtzGlobalPolarityMode = 'match' | 'raw' | 'swap';
export type MtzGlobalColorSource = 'sampled' | 'palette';
export type ExportSize = 0 | 192 | 256 | 512;
export type ExportShapeMask =
  | 'none'
  | 'shape-rounded'
  | 'shape-circle'
  | 'shape-square'
  | 'shape-squircle';

export interface MtzExportPrefs {
  folderName: string;
  folderUri: string;
  fileName: string;
  overwrite: boolean;
  autoDetectPolarity?: boolean; // Авто-определение фона/символа (защита от инверсии)
  globalAutoTheme?: MtzGlobalThemeMode; // Автоперекрас всех системных иконок в MTZ (transform_config.xml + слои)
  globalAutoOpaque?: boolean; // Непрозрачный BlackColor (#ff) для точного совпадения 1:1 с иконками из MTZ
  globalAutoPolarity?: MtzGlobalPolarityMode; // Сопоставление BlackColor/WhiteColor в transform_config.xml
  globalAutoSource?: MtzGlobalColorSource; // Источник цветов автопокраса: 'sampled' (из самих иконок MTZ) или 'palette'
  themeTitle?: string;
  themeAuthor?: string;
  themeDesigner?: string;
  wallpaperTarget?: MtzWallpaperTarget;
  exportSize?: ExportSize; // 0 = оригинал, 192/256/512 px
  exportShapeMask?: ExportShapeMask; // Маска формы при экспорте PNG/ZIP/MTZ
  dynamicClockCalendar?: boolean; // Динамические часы и календарь в MTZ (fancy_icons)
}

export interface UiPrefs {
  light: boolean;
  themeMode: ThemeMode;
  compact: boolean;
  accent: string;
  shape: IconShape;
  themeVariants: ThemeVariantPrefs;
  mtzExport: MtzExportPrefs;
  wallpaper: WallpaperPrefs;
}

export interface LumaBounds {
  lo: number;
  hi: number;
}

export interface TileBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface GlowSpec {
  enabled: boolean;
  color: [number, number, number];
  position: GlowPosition;
  intensity: number; // 0..100
  radius: number; // 25..150
  symbolGlow: number; // 0..100
  rimGlow: number; // 0..100
  useSecondColor?: boolean;
  secondColor?: [number, number, number];
  softness?: number; // 15..100
  centerFill?: number; // 0..100
  offsetX?: number; // -50..50
  offsetY?: number; // -50..50
  rimThickness?: number; // 15..100
  coreBoost?: number; // 0..100
  blend?: GlowBlendMode;
}

export interface PaletteSpec {
  dstBg: [number, number, number];
  dstFg: [number, number, number];
  mode: RecolorMode;
  invert: boolean;
  autoDetectPolarity?: boolean;
  shadow: ShadowMode;
  glow: GlowSpec;
  symbolScale?: number; // 55..125 %, default 100
  outlineWidth?: number; // 0..8 px, default 0
  outlineColor?: [number, number, number];
  shadowBlur?: number; // 0..18 px, default 0
  shadowOpacity?: number; // 0..80 %, default 35
  autoCrop?: boolean; // Авто-обрезка прозрачных полей и оптическое центрирование
}

export interface IconItem {
  id: string;
  name: string;
  origName: string;
  origExt: string;
  zipPath: string;
  isMask: boolean;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  src32: Uint32Array;
  dstImageData: ImageData | null;
  dst32: Uint32Array | null;
  originalDataUrl: string | null;
  recoloredCanvas: HTMLCanvasElement | null;
  recoloredDataUrl: string | null;
  canvasDirty: boolean;
  previewDirty: boolean;
  lumaBounds?: LumaBounds;
  tileBounds?: TileBounds;
  edgeDist?: Uint8Array;
  bgIsLight?: boolean;
  hasTile?: boolean;
  maskCacheKey?: string;
  fgMask?: Uint8Array;
  shadowMask?: Uint8Array;
  blurHalf?: Uint8Array;
  blurHalfW?: number;
  blurHalfH?: number;
  blurCacheKey?: string;
  excluded?: boolean; // Исключена из перекраски при экспорте MTZ (сохраняется оригинал)
  customColorApplied?: boolean; // Покрашена индивидуально через мультивыбор
}

export interface SavedUserPreset {
  id: string;
  name: string;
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
  symbolScale?: number;
  outlineWidth?: number;
  outlineColor?: string;
  shadowBlur?: number;
  shadowOpacity?: number;
  autoCrop?: boolean;
}

export interface PendingImageTask {
  name: string;
  zipPath?: string;
  priority?: number;
  blob: Blob;
  fromArchive: boolean;
}

export interface PresetPalette {
  label: string;
  bg: string;
  fg: string;
  glow?: {
    enabled: boolean;
    color: string;
    position?: GlowPosition;
    intensity?: number;
    radius?: number;
    symbolGlow?: number;
    rimGlow?: number;
    useSecondColor?: boolean;
    secondColor?: string;
    softness?: number;
    centerFill?: number;
    offsetX?: number;
    offsetY?: number;
    rimThickness?: number;
    coreBoost?: number;
    blend?: GlowBlendMode;
  };
}
