export type RecolorMode = 'adaptive' | 'strict2' | 'luma' | 'vector';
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

export type AppTab = 'studio' | 'mtz' | 'honor' | 'settings';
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
export type HonorThemeFormat = 'hnt' | 'hwt';

export interface MtzExportPrefs {
  folderName: string;
  folderUri: string;
  fileName: string;
  overwrite: boolean;
  autoDetectPolarity?: boolean; // Авто-определение фона/символа (защита от инверсии)
  globalAutoTheme?: MtzGlobalThemeMode; // Автоперекрас всех системных иконок в MTZ (transform_config.xml + слои)
  honorFormat?: HonorThemeFormat; // legacy fallback
  honorTemplateLayers?: boolean; // legacy fallback
  themeTitle?: string;
  themeAuthor?: string;
  themeDesigner?: string;
  wallpaperTarget?: MtzWallpaperTarget;
}

export interface HonorExportPrefs {
  format: HonorThemeFormat;
  fileName: string;
  overwrite: boolean;
  includeTemplateLayers: boolean;
  themeTitle?: string;
  themeAuthor?: string;
  themeDesigner?: string;
  wallpaperTarget?: MtzWallpaperTarget;
}

export interface UiPrefs {
  light: boolean;
  themeMode: ThemeMode;
  compact: boolean;
  accent: string;
  shape: IconShape;
  themeVariants: ThemeVariantPrefs;
  mtzExport: MtzExportPrefs;
  honorExport: HonorExportPrefs;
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
