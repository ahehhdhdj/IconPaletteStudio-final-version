export type RecolorMode = 'adaptive' | 'strict2' | 'luma' | 'vector';
export type PolarityMode = 'auto' | 'invert';
export type ShadowMode = 'neutral' | 'remove' | 'asis';
export type IconShape = 'shape-rounded' | 'shape-circle' | 'shape-square';
export type GridBg = 'bg-checker' | 'bg-dark' | 'bg-light';
export type GlowPosition = 'bottom' | 'center' | 'top' | 'bottom-right' | 'rim';

export interface UiPrefs {
  light: boolean;
  compact: boolean;
  accent: string;
  shape: IconShape;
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
}

export interface PaletteSpec {
  dstBg: [number, number, number];
  dstFg: [number, number, number];
  mode: RecolorMode;
  invert: boolean;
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
  };
}
