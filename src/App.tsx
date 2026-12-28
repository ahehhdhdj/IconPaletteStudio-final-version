import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type JSZip from 'jszip';
import { BatchPhotoModal } from './components/BatchPhotoModal';
import { CompareModal } from './components/CompareModal';
import { DesktopPreviewModal } from './components/DesktopPreviewModal';
import { Header } from './components/Header';
import { IconGeneratorModal } from './components/IconGeneratorModal';
import { IconGridPanel } from './components/IconGridPanel';
import { LiquidGlassTabs } from './components/LiquidGlassTabs';
import { PaletteCompareModal } from './components/PaletteCompareModal';
import { PresetTransferModal } from './components/PresetTransferModal';
import { SettingsPanel } from './components/SettingsPanel';
import { SidebarControls } from './components/SidebarControls';
import { WallpaperPaletteModal } from './components/WallpaperPaletteModal';
import type {
  AppTab,
  GlowBlendMode,
  GlowPosition,
  GridBg,
  IconItem,
  IconShape,
  PaletteSpec,
  PolarityMode,
  PresetPalette,
  RecolorMode,
  SavedUserPreset,
  ShadowMode,
  ThemeMode,
  UiPrefs,
} from './types/icon';
import {
  buildMtzArchive,
  buildZipArchive,
  extractImagesFromFileList,
  samplePaletteFromMtzIcons,
} from './utils/archiveHandler';
import {
  isNativeAndroid,
  pickNativeAndroidFolder,
  pickNativeMtzSaveFolder,
  saveBlobToNativeFolder,
  supportsWebDirectorySavePicker,
} from './utils/nativeFolderPicker';
import {
  applyCustomImageToIcon,
  baseFileName,
  createDemoIconBlobs,
  createIconItemFromBlob,
  deliverFile,
  getExportData,
  hasOriginalIconBackup,
  hexToRgb,
  makePaletteSpecKey,
  normalizeHex,
  recolorItemPixels,
  resetIconToOriginal,
  uniqueExportName,
  type CustomIconOptions,
} from './utils/recolorEngine';
import {
  PRESET_TRANSFER_FORMAT,
  PRESET_TRANSFER_VERSION,
  type PresetTransferPayload,
} from './utils/presetTransfer';
import {
  loadSavedPresets,
  makeSavedPresetId,
  sanitizeSavedPresetName,
  saveSavedPresets,
} from './utils/contrastAndPresets';
import {
  dataUrlToBlob,
  generateHarmonyPalette,
  parseProjectBackup,
  serializeProjectBackup,
  type HarmonyKind,
} from './utils/studioTools';
import { applyUiThemeToDocument, resolveIsLightTheme } from './utils/themePresets';
import { loadWallpaperBlob, saveWallpaperBlob } from './utils/wallpaperStore';
import {
  loadWebMtzDirHandle,
  pickWebDirectoryHandle,
  saveWebMtzDirHandle,
  writeBlobToWebDirectory,
} from './utils/webDirectoryStore';

const LEGACY_NEON_ACCENTS: Record<string, string> = {
  '#7c5cff': '#4f6280',
  '#6d4aff': '#3b4e6b',
  '#10b981': '#3b7365',
  '#e11d48': '#8c3b4c',
  '#2563eb': '#3b587a',
  '#059669': '#316b5c',
  '#dc2626': '#8a3446',
};

function calmAccent(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const lower = hex.toLowerCase();
  return LEGACY_NEON_ACCENTS[lower] ?? hex;
}

const DEFAULT_UI_PREFS: UiPrefs = {
  light: false,
  themeMode: 'dark',
  compact: false,
  accent: '#4f6280',
  shape: 'shape-rounded',
  themeVariants: {
    nightPreset: 'midnight',
    nightAccent: '#4f6280',
    dayPreset: 'frost',
    dayAccent: '#3b4e6b',
  },
  mtzExport: {
    folderName: '',
    folderUri: '',
    fileName: 'recolored_theme.mtz',
    overwrite: true,
    autoDetectPolarity: true,
    globalAutoTheme: 'full',
    globalAutoOpaque: true,
    globalAutoPolarity: 'match',
    globalAutoSource: 'sampled',
    themeTitle: '',
    themeAuthor: '',
    themeDesigner: '',
    wallpaperTarget: 'none',
    exportSize: 0,
    exportShapeMask: 'none',
    dynamicClockCalendar: true,
  },
  wallpaper: {
    enabled: true,
    hasImage: false,
    fileName: '',
    blur: 14,
    dim: 42,
    surfaceOpacity: 82,
  },
};

const DEFAULT_BATCH_PHOTO_OPTS: CustomIconOptions = {
  mode: 'under-symbol',
  fit: 'cover',
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  radius: 22,
  opacity: 1,
  blur: 0,
  dim: 28,
  blendMode: 'source-over',
  symbolColor: '#ffffff',
  symbolOpacity: 1,
  lockRecolor: true,
};

function sanitizeMtzFileName(rawName: string): string {
  const cleaned = (rawName || '').replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!cleaned) return 'recolored_theme.mtz';
  return /\.mtz$/i.test(cleaned) ? cleaned : `${cleaned}.mtz`;
}

function loadInitialUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem('ips_ui_prefs');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UiPrefs>;
      const themeMode: ThemeMode =
        parsed.themeMode === 'dark' ||
        parsed.themeMode === 'light' ||
        parsed.themeMode === 'system'
          ? parsed.themeMode
          : parsed.light
            ? 'light'
            : 'dark';
      return {
        ...DEFAULT_UI_PREFS,
        ...parsed,
        accent: calmAccent(parsed.accent, DEFAULT_UI_PREFS.accent),
        themeMode,
        themeVariants: {
          ...DEFAULT_UI_PREFS.themeVariants,
          ...(parsed.themeVariants || {}),
          nightAccent: calmAccent(
            parsed.themeVariants?.nightAccent || (!parsed.light ? parsed.accent : undefined),
            DEFAULT_UI_PREFS.themeVariants.nightAccent
          ),
          dayAccent: calmAccent(
            parsed.themeVariants?.dayAccent || (parsed.light ? parsed.accent : undefined),
            DEFAULT_UI_PREFS.themeVariants.dayAccent
          ),
        },
        mtzExport: {
          ...DEFAULT_UI_PREFS.mtzExport,
          ...(parsed.mtzExport || {}),
          autoDetectPolarity: parsed.mtzExport?.autoDetectPolarity ?? true,
          globalAutoTheme: parsed.mtzExport?.globalAutoTheme ?? 'full',
          globalAutoOpaque: parsed.mtzExport?.globalAutoOpaque ?? true,
          globalAutoPolarity: parsed.mtzExport?.globalAutoPolarity ?? 'match',
          globalAutoSource: parsed.mtzExport?.globalAutoSource ?? 'sampled',
        },
        wallpaper: {
          ...DEFAULT_UI_PREFS.wallpaper,
          ...(parsed.wallpaper || {}),
        },
      };
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_UI_PREFS;
}

export function App() {
  const [uiPrefs, setUiPrefs] = useState<UiPrefs>(loadInitialUiPrefs);
  const [items, setItems] = useState<IconItem[]>([]);
  const itemsRef = useRef<IconItem[]>(items);
  itemsRef.current = items;

  const [renderSeq, setRenderSeq] = useState(0);
  const [bgHex, setBgHex] = useState('#070d29');
  const [fgHex, setFgHex] = useState('#eef4ff');
  const [bgText, setBgText] = useState('#070d29');
  const [fgText, setFgText] = useState('#eef4ff');

  const [glowEnabled, setGlowEnabled] = useState(true);
  const [glowColorHex, setGlowColorHex] = useState('#265cff');
  const [glowColorText, setGlowColorText] = useState('#265cff');
  const [glowPosition, setGlowPosition] = useState<GlowPosition>('bottom');
  const [glowIntensity, setGlowIntensity] = useState(88);
  const [glowRadius, setGlowRadius] = useState(85);
  const [symbolGlow, setSymbolGlow] = useState(20);
  const [rimGlow, setRimGlow] = useState(18);
  const [glowUseSecondColor, setGlowUseSecondColor] = useState(false);
  const [glowSecondColorHex, setGlowSecondColorHex] = useState('#06b6d4');
  const [glowSecondColorText, setGlowSecondColorText] = useState('#06b6d4');
  const [glowSoftness, setGlowSoftness] = useState(69);
  const [glowCenterFill, setGlowCenterFill] = useState(0);
  const [glowOffsetX, setGlowOffsetX] = useState(0);
  const [glowOffsetY, setGlowOffsetY] = useState(0);
  const [glowRimThickness, setGlowRimThickness] = useState(36);
  const [glowCoreBoost, setGlowCoreBoost] = useState(50);
  const [glowBlend, setGlowBlend] = useState<GlowBlendMode>('normal');

  const [mode, setMode] = useState<RecolorMode>('adaptive');
  const [polarity, setPolarity] = useState<PolarityMode>('auto');
  const [shadow, setShadow] = useState<ShadowMode>('neutral');

  const [symbolScale, setSymbolScale] = useState(100);
  const [outlineWidth, setOutlineWidth] = useState(0);
  const [outlineColorHex, setOutlineColorHex] = useState('#ffffff');
  const [shadowBlur, setShadowBlur] = useState(0);
  const [shadowOpacity, setShadowOpacity] = useState(35);
  const [autoCrop, setAutoCrop] = useState(false);

  const [savedPresets, setSavedPresets] = useState<SavedUserPreset[]>(() => loadSavedPresets());

  interface EditorSnapshot {
    bgHex: string;
    fgHex: string;
    glowEnabled: boolean;
    glowColorHex: string;
    glowPosition: GlowPosition;
    glowIntensity: number;
    glowRadius: number;
    symbolGlow: number;
    rimGlow: number;
    glowUseSecondColor: boolean;
    glowSecondColorHex: string;
    glowSoftness: number;
    glowCenterFill: number;
    glowOffsetX: number;
    glowOffsetY: number;
    glowRimThickness: number;
    glowCoreBoost: number;
    glowBlend: GlowBlendMode;
    mode: RecolorMode;
    polarity: PolarityMode;
    shadow: ShadowMode;
    symbolScale: number;
    outlineWidth: number;
    outlineColorHex: string;
    shadowBlur: number;
    shadowOpacity: number;
    autoCrop: boolean;
  }

  const [historyState, setHistoryState] = useState<{
    entries: EditorSnapshot[];
    index: number;
  }>(() => ({
    entries: [
      {
        bgHex: '#070d29',
        fgHex: '#eef4ff',
        glowEnabled: true,
        glowColorHex: '#265cff',
        glowPosition: 'bottom',
        glowIntensity: 88,
        glowRadius: 85,
        symbolGlow: 20,
        rimGlow: 18,
        glowUseSecondColor: false,
        glowSecondColorHex: '#06b6d4',
        glowSoftness: 69,
        glowCenterFill: 0,
        glowOffsetX: 0,
        glowOffsetY: 0,
        glowRimThickness: 36,
        glowCoreBoost: 50,
        glowBlend: 'normal',
        mode: 'adaptive',
        polarity: 'auto',
        shadow: 'neutral',
        symbolScale: 100,
        outlineWidth: 0,
        outlineColorHex: '#ffffff',
        shadowBlur: 0,
        shadowOpacity: 35,
        autoCrop: false,
      },
    ],
    index: 0,
  }));
  const skipHistoryRef = useRef(false);
  const historyTimerRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [gridClass, setGridClass] = useState<GridBg>('bg-checker');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('');
  const [previewIndex, setPreviewIndex] = useState(0);
  const [appliedSpecKey, setAppliedSpecKey] = useState('');

  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: light)').matches;
  });

  const mtzTemplateZipRef = useRef<JSZip | null>(null);
  const mtzInnerIconsZipRef = useRef<JSZip | null>(null);
  const mtzIconsEntryPathRef = useRef<string | null>(null);
  const webMtzDirHandleRef = useRef<Awaited<ReturnType<typeof loadWebMtzDirHandle>>>(null);
  const bgFlushTimerRef = useRef<number | null>(null);
  const latestSpecRef = useRef<PaletteSpec | null>(null);
  const visibleIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    setSystemPrefersLight(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(null);
  const wallpaperUrlRef = useRef<string | null>(null);

  const [mtzWallpaperUrl, setMtzWallpaperUrl] = useState<string | null>(null);
  const [mtzWallpaperName, setMtzWallpaperName] = useState('');
  const mtzWallpaperUrlRef = useRef<string | null>(null);
  const mtzWallpaperBlobRef = useRef<Blob | null>(null);

  const [batchPhotoOpen, setBatchPhotoOpen] = useState(false);
  const [desktopPreviewOpen, setDesktopPreviewOpen] = useState(false);
  const [iconGeneratorOpen, setIconGeneratorOpen] = useState(false);
  const [paletteCompareOpen, setPaletteCompareOpen] = useState(false);
  const [wallpaperMatchOpen, setWallpaperMatchOpen] = useState(false);
  const [presetTransferOpen, setPresetTransferOpen] = useState(false);
  const [batchPhotoImg, setBatchPhotoImg] = useState<HTMLImageElement | null>(null);
  const batchPhotoUrlRef = useRef<string | null>(null);
  const [batchPhotoFileName, setBatchPhotoFileName] = useState('');
  const [batchPhotoOpts, setBatchPhotoOpts] = useState<CustomIconOptions>(
    DEFAULT_BATCH_PHOTO_OPTS
  );

  useEffect(() => {
    let active = true;
    loadWebMtzDirHandle().then((handle) => {
      if (active) {
        webMtzDirHandleRef.current = handle;
      }
    });
    loadWallpaperBlob().then((blob) => {
      if (!active || !blob) return;
      const url = URL.createObjectURL(blob);
      wallpaperUrlRef.current = url;
      setWallpaperUrl(url);
    });
    return () => {
      active = false;
      if (wallpaperUrlRef.current) {
        URL.revokeObjectURL(wallpaperUrlRef.current);
        wallpaperUrlRef.current = null;
      }
      if (mtzWallpaperUrlRef.current) {
        URL.revokeObjectURL(mtzWallpaperUrlRef.current);
        mtzWallpaperUrlRef.current = null;
      }
      if (batchPhotoUrlRef.current) {
        URL.revokeObjectURL(batchPhotoUrlRef.current);
        batchPhotoUrlRef.current = null;
      }
    };
  }, []);

  const hasActiveWallpaper = Boolean(wallpaperUrl && uiPrefs.wallpaper.enabled);

  useEffect(() => {
    applyUiThemeToDocument(uiPrefs, systemPrefersLight, hasActiveWallpaper);
    try {
      localStorage.setItem('ips_ui_prefs', JSON.stringify(uiPrefs));
    } catch {
      // Ignore storage errors
    }
  }, [uiPrefs, systemPrefersLight, hasActiveWallpaper]);

  const isLightActive = resolveIsLightTheme(uiPrefs.themeMode, systemPrefersLight);

  const updateUiPrefs = useCallback((patch: Partial<UiPrefs>) => {
    setUiPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const buildSpec = useCallback(
    (overrides?: {
      bgHex?: string;
      fgHex?: string;
      mode?: RecolorMode;
      polarity?: PolarityMode;
      shadow?: ShadowMode;
      glowEnabled?: boolean;
      glowColorHex?: string;
      glowPosition?: GlowPosition;
      glowIntensity?: number;
      glowRadius?: number;
      symbolGlow?: number;
      rimGlow?: number;
      glowUseSecondColor?: boolean;
      glowSecondColorHex?: string;
      glowSoftness?: number;
      glowCenterFill?: number;
      glowOffsetX?: number;
      glowOffsetY?: number;
      glowRimThickness?: number;
      glowCoreBoost?: number;
      glowBlend?: GlowBlendMode;
      symbolScale?: number;
      outlineWidth?: number;
      outlineColorHex?: string;
      shadowBlur?: number;
      shadowOpacity?: number;
      autoCrop?: boolean;
    }): PaletteSpec => ({
      dstBg: hexToRgb(overrides?.bgHex ?? bgHex),
      dstFg: hexToRgb(overrides?.fgHex ?? fgHex),
      mode: overrides?.mode ?? mode,
      invert: (overrides?.polarity ?? polarity) === 'invert',
      autoDetectPolarity: uiPrefs.mtzExport.autoDetectPolarity !== false,
      shadow: overrides?.shadow ?? shadow,
      glow: {
        enabled: overrides?.glowEnabled ?? glowEnabled,
        color: hexToRgb(overrides?.glowColorHex ?? glowColorHex),
        position: overrides?.glowPosition ?? glowPosition,
        intensity: overrides?.glowIntensity ?? glowIntensity,
        radius: overrides?.glowRadius ?? glowRadius,
        symbolGlow: overrides?.symbolGlow ?? symbolGlow,
        rimGlow: overrides?.rimGlow ?? rimGlow,
        useSecondColor: overrides?.glowUseSecondColor ?? glowUseSecondColor,
        secondColor: hexToRgb(overrides?.glowSecondColorHex ?? glowSecondColorHex),
        softness: overrides?.glowSoftness ?? glowSoftness,
        centerFill: overrides?.glowCenterFill ?? glowCenterFill,
        offsetX: overrides?.glowOffsetX ?? glowOffsetX,
        offsetY: overrides?.glowOffsetY ?? glowOffsetY,
        rimThickness: overrides?.glowRimThickness ?? glowRimThickness,
        coreBoost: overrides?.glowCoreBoost ?? glowCoreBoost,
        blend: overrides?.glowBlend ?? glowBlend,
      },
      symbolScale: overrides?.symbolScale ?? symbolScale,
      outlineWidth: overrides?.outlineWidth ?? outlineWidth,
      outlineColor: hexToRgb(overrides?.outlineColorHex ?? outlineColorHex),
      shadowBlur: overrides?.shadowBlur ?? shadowBlur,
      shadowOpacity: overrides?.shadowOpacity ?? shadowOpacity,
      autoCrop: overrides?.autoCrop ?? autoCrop,
    }),
    [
      bgHex,
      fgHex,
      mode,
      polarity,
      uiPrefs.mtzExport.autoDetectPolarity,
      shadow,
      glowEnabled,
      glowColorHex,
      glowPosition,
      glowIntensity,
      glowRadius,
      symbolGlow,
      rimGlow,
      glowUseSecondColor,
      glowSecondColorHex,
      glowSoftness,
      glowCenterFill,
      glowOffsetX,
      glowOffsetY,
      glowRimThickness,
      glowCoreBoost,
      glowBlend,
      symbolScale,
      outlineWidth,
      outlineColorHex,
      shadowBlur,
      shadowOpacity,
      autoCrop,
    ]
  );

  // Track Undo/Redo history snapshots (debounced so dragging sliders stays smooth)
  useEffect(() => {
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      return;
    }
    const snap: EditorSnapshot = {
      bgHex,
      fgHex,
      glowEnabled,
      glowColorHex,
      glowPosition,
      glowIntensity,
      glowRadius,
      symbolGlow,
      rimGlow,
      glowUseSecondColor,
      glowSecondColorHex,
      glowSoftness,
      glowCenterFill,
      glowOffsetX,
      glowOffsetY,
      glowRimThickness,
      glowCoreBoost,
      glowBlend,
      mode,
      polarity,
      shadow,
      symbolScale,
      outlineWidth,
      outlineColorHex,
      shadowBlur,
      shadowOpacity,
      autoCrop,
    };
    const key = JSON.stringify(snap);
    if (historyTimerRef.current !== null) {
      window.clearTimeout(historyTimerRef.current);
    }
    historyTimerRef.current = window.setTimeout(() => {
      historyTimerRef.current = null;
      setHistoryState((prev) => {
        const cur = prev.entries[prev.index];
        if (cur && JSON.stringify(cur) === key) return prev;
        const base = prev.entries.slice(0, prev.index + 1);
        base.push(snap);
        const trimmed = base.length > 30 ? base.slice(base.length - 30) : base;
        return { entries: trimmed, index: trimmed.length - 1 };
      });
    }, 280);
    return () => {
      if (historyTimerRef.current !== null) {
        window.clearTimeout(historyTimerRef.current);
        historyTimerRef.current = null;
      }
    };
  }, [
    bgHex,
    fgHex,
    glowEnabled,
    glowColorHex,
    glowPosition,
    glowIntensity,
    glowRadius,
    symbolGlow,
    rimGlow,
    glowUseSecondColor,
    glowSecondColorHex,
    glowSoftness,
    glowCenterFill,
    glowOffsetX,
    glowOffsetY,
    glowRimThickness,
    glowCoreBoost,
    glowBlend,
    mode,
    polarity,
    shadow,
    symbolScale,
    outlineWidth,
    outlineColorHex,
    shadowBlur,
    shadowOpacity,
    autoCrop,
  ]);

  const applySnapshot = useCallback((snap: EditorSnapshot) => {
    skipHistoryRef.current = true;
    setBgHex(snap.bgHex);
    setBgText(snap.bgHex);
    setFgHex(snap.fgHex);
    setFgText(snap.fgHex);
    setGlowEnabled(snap.glowEnabled);
    setGlowColorHex(snap.glowColorHex);
    setGlowColorText(snap.glowColorHex);
    setGlowPosition(snap.glowPosition);
    setGlowIntensity(snap.glowIntensity);
    setGlowRadius(snap.glowRadius);
    setSymbolGlow(snap.symbolGlow);
    setRimGlow(snap.rimGlow);
    setGlowUseSecondColor(snap.glowUseSecondColor);
    setGlowSecondColorHex(snap.glowSecondColorHex);
    setGlowSecondColorText(snap.glowSecondColorHex);
    setGlowSoftness(snap.glowSoftness);
    setGlowCenterFill(snap.glowCenterFill);
    setGlowOffsetX(snap.glowOffsetX);
    setGlowOffsetY(snap.glowOffsetY);
    setGlowRimThickness(snap.glowRimThickness);
    setGlowCoreBoost(snap.glowCoreBoost);
    setGlowBlend(snap.glowBlend);
    setMode(snap.mode);
    setPolarity(snap.polarity);
    setShadow(snap.shadow);
    setSymbolScale(snap.symbolScale);
    setOutlineWidth(snap.outlineWidth);
    setOutlineColorHex(snap.outlineColorHex);
    setShadowBlur(snap.shadowBlur);
    setShadowOpacity(snap.shadowOpacity);
    setAutoCrop(snap.autoCrop);
  }, []);

  const historyStateRef = useRef(historyState);
  historyStateRef.current = historyState;

  const handleUndo = useCallback(() => {
    const cur = historyStateRef.current;
    if (cur.index <= 0) return;
    const nextIndex = cur.index - 1;
    applySnapshot(cur.entries[nextIndex]);
    setHistoryState({ entries: cur.entries, index: nextIndex });
  }, [applySnapshot]);

  const handleRedo = useCallback(() => {
    const cur = historyStateRef.current;
    if (cur.index >= cur.entries.length - 1) return;
    const nextIndex = cur.index + 1;
    applySnapshot(cur.entries[nextIndex]);
    setHistoryState({ entries: cur.entries, index: nextIndex });
  }, [applySnapshot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const cancelBackgroundFlush = useCallback(() => {
    if (bgFlushTimerRef.current !== null) {
      window.clearTimeout(bgFlushTimerRef.current);
      bgFlushTimerRef.current = null;
    }
  }, []);

  const scheduleBackgroundFlush = useCallback(() => {
    cancelBackgroundFlush();
    bgFlushTimerRef.current = window.setTimeout(() => {
      bgFlushTimerRef.current = null;
      const spec = latestSpecRef.current;
      if (!spec) return;
      const all = itemsRef.current;
      let cursor = 0;
      const stepChunk = () => {
        if (latestSpecRef.current !== spec) return;
        const start = performance.now();
        while (cursor < all.length && performance.now() - start < 8) {
          recolorItemPixels(all[cursor], spec);
          cursor++;
        }
        if (cursor < all.length) {
          bgFlushTimerRef.current = window.setTimeout(stepChunk, 12);
        }
      };
      stepChunk();
    }, 120);
  }, [cancelBackgroundFlush]);

  const ensureItemRecolored = useCallback(
    (item: IconItem) => {
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      recolorItemPixels(item, spec);
    },
    [buildSpec]
  );

  const ensureAllItemsRecolored = useCallback(
    (targetItems: IconItem[], force = false): number => {
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      const t0 = performance.now();
      for (let i = 0; i < targetItems.length; i++) {
        recolorItemPixels(targetItems[i], spec, force);
      }
      return performance.now() - t0;
    },
    [buildSpec]
  );

  const runRecolor = useCallback(
    (targetItems: IconItem[], spec: PaletteSpec, visibleOnly = false, force = false) => {
      cancelBackgroundFlush();
      latestSpecRef.current = spec;
      setAppliedSpecKey(makePaletteSpecKey(spec));

      const t0 = performance.now();
      const visIds = visibleIdsRef.current;
      const useVisibleSubset =
        !force && visibleOnly && targetItems.length > 16 && visIds.size > 0;
      let processed = 0;

      if (useVisibleSubset) {
        for (let i = 0; i < targetItems.length; i++) {
          const item = targetItems[i];
          if (visIds.has(item.id)) {
            recolorItemPixels(item, spec);
            processed++;
          }
        }
      } else {
        for (let i = 0; i < targetItems.length; i++) {
          if (force) {
            targetItems[i].customColorApplied = false;
          }
          recolorItemPixels(targetItems[i], spec, force);
        }
        processed = targetItems.length;
      }

      setRenderSeq((s) => s + 1);
      if (targetItems.length > 0) {
        const dt = (performance.now() - t0).toFixed(1);
        if (useVisibleSubset && processed < targetItems.length) {
          setStatusText(`Окрашено видимых: ${processed}/${targetItems.length} за ${dt} мс`);
          scheduleBackgroundFlush();
        } else {
          setStatusText(`Окрашено PNG: ${targetItems.length} за ${dt} мс`);
        }
      }
    },
    [cancelBackgroundFlush, scheduleBackgroundFlush]
  );

  useEffect(() => {
    return () => {
      cancelBackgroundFlush();
    };
  }, [cancelBackgroundFlush]);

  // All live edits update only the 1-icon preview immediately; full grid updates on "Окрасить все"
  const handleBgPickerChange = (hex: string) => {
    const norm = normalizeHex(hex) || hex;
    setBgHex(norm);
    setBgText(norm);
  };

  const handleFgPickerChange = (hex: string) => {
    const norm = normalizeHex(hex) || hex;
    setFgHex(norm);
    setFgText(norm);
  };

  const handleBgTextChange = (text: string) => {
    setBgText(text);
    const norm = normalizeHex(text);
    if (norm) setBgHex(norm);
  };

  const handleFgTextChange = (text: string) => {
    setFgText(text);
    const norm = normalizeHex(text);
    if (norm) setFgHex(norm);
  };

  const handleGlowEnabledChange = (enabled: boolean) => {
    setGlowEnabled(enabled);
  };

  const handleGlowColorPickerChange = (hex: string) => {
    const norm = normalizeHex(hex) || hex;
    setGlowColorHex(norm);
    setGlowColorText(norm);
  };

  const handleGlowColorTextChange = (text: string) => {
    setGlowColorText(text);
    const norm = normalizeHex(text);
    if (norm) setGlowColorHex(norm);
  };

  const handleGlowPositionChange = (pos: GlowPosition) => {
    setGlowPosition(pos);
  };

  const handleGlowIntensityChange = (val: number) => {
    setGlowIntensity(val);
  };

  const handleGlowRadiusChange = (val: number) => {
    setGlowRadius(val);
  };

  const handleSymbolGlowChange = (val: number) => {
    setSymbolGlow(val);
  };

  const handleRimGlowChange = (val: number) => {
    setRimGlow(val);
  };

  const handleGlowUseSecondColorChange = (enabled: boolean) => {
    setGlowUseSecondColor(enabled);
  };

  const handleGlowSecondColorPickerChange = (hex: string) => {
    const norm = normalizeHex(hex) || hex;
    setGlowSecondColorHex(norm);
    setGlowSecondColorText(norm);
  };

  const handleGlowSecondColorTextChange = (text: string) => {
    setGlowSecondColorText(text);
    const norm = normalizeHex(text);
    if (norm) setGlowSecondColorHex(norm);
  };

  const handleGlowSoftnessChange = (val: number) => {
    setGlowSoftness(val);
  };

  const handleGlowCenterFillChange = (val: number) => {
    setGlowCenterFill(val);
  };

  const handleGlowOffsetXChange = (val: number) => {
    setGlowOffsetX(val);
  };

  const handleGlowOffsetYChange = (val: number) => {
    setGlowOffsetY(val);
  };

  const handleGlowRimThicknessChange = (val: number) => {
    setGlowRimThickness(val);
  };

  const handleGlowCoreBoostChange = (val: number) => {
    setGlowCoreBoost(val);
  };

  const handleGlowBlendChange = (blend: GlowBlendMode) => {
    setGlowBlend(blend);
  };

  const handleResetGlowAdvanced = () => {
    setGlowSoftness(69);
    setGlowCenterFill(0);
    setGlowOffsetX(0);
    setGlowOffsetY(0);
    setGlowRimThickness(36);
    setGlowCoreBoost(50);
    setGlowBlend('normal');
  };

  const handleResetEffects = () => {
    setSymbolScale(100);
    setOutlineWidth(0);
    setOutlineColorHex('#ffffff');
    setShadowBlur(0);
    setShadowOpacity(35);
    setAutoCrop(false);
  };

  const handleSaveUserPreset = (rawName: string) => {
    const cleanName = sanitizeSavedPresetName(rawName);
    const next: SavedUserPreset = {
      id: makeSavedPresetId(),
      name: cleanName,
      bg: normalizeHex(bgHex) || bgHex,
      fg: normalizeHex(fgHex) || fgHex,
      mode,
      polarity,
      shadow,
      glow: {
        enabled: glowEnabled,
        color: normalizeHex(glowColorHex) || glowColorHex,
        position: glowPosition,
        intensity: glowIntensity,
        radius: glowRadius,
        symbolGlow,
        rimGlow,
        useSecondColor: glowUseSecondColor,
        secondColor: normalizeHex(glowSecondColorHex) || glowSecondColorHex,
        softness: glowSoftness,
        centerFill: glowCenterFill,
        offsetX: glowOffsetX,
        offsetY: glowOffsetY,
        rimThickness: glowRimThickness,
        coreBoost: glowCoreBoost,
        blend: glowBlend,
      },
      symbolScale,
      outlineWidth,
      outlineColor: normalizeHex(outlineColorHex) || outlineColorHex,
      shadowBlur,
      shadowOpacity,
      autoCrop,
    };
    setSavedPresets((prev) => {
      const updated = [next, ...prev].slice(0, 30);
      saveSavedPresets(updated);
      return updated;
    });
    setStatusText(`Пресет сохранён: ${cleanName}`);
  };

  const handleApplyUserPreset = (preset: SavedUserPreset) => {
    const nBg = normalizeHex(preset.bg) || preset.bg;
    const nFg = normalizeHex(preset.fg) || preset.fg;
    const nGlow = normalizeHex(preset.glow.color) || preset.glow.color;
    const nSecond = normalizeHex(preset.glow.secondColor) || preset.glow.secondColor;
    const nOutline = preset.outlineColor
      ? normalizeHex(preset.outlineColor) || preset.outlineColor
      : '#ffffff';

    setBgHex(nBg);
    setBgText(nBg);
    setFgHex(nFg);
    setFgText(nFg);
    setMode(preset.mode);
    setPolarity(preset.polarity);
    setShadow(preset.shadow);
    setGlowEnabled(preset.glow.enabled);
    setGlowColorHex(nGlow);
    setGlowColorText(nGlow);
    setGlowPosition(preset.glow.position);
    setGlowIntensity(preset.glow.intensity);
    setGlowRadius(preset.glow.radius);
    setSymbolGlow(preset.glow.symbolGlow);
    setRimGlow(preset.glow.rimGlow);
    setGlowUseSecondColor(preset.glow.useSecondColor);
    setGlowSecondColorHex(nSecond);
    setGlowSecondColorText(nSecond);
    setGlowSoftness(preset.glow.softness);
    setGlowCenterFill(preset.glow.centerFill);
    setGlowOffsetX(preset.glow.offsetX);
    setGlowOffsetY(preset.glow.offsetY);
    setGlowRimThickness(preset.glow.rimThickness);
    setGlowCoreBoost(preset.glow.coreBoost);
    setGlowBlend(preset.glow.blend);
    setSymbolScale(preset.symbolScale ?? 100);
    setOutlineWidth(preset.outlineWidth ?? 0);
    setOutlineColorHex(nOutline);
    setShadowBlur(preset.shadowBlur ?? 0);
    setShadowOpacity(preset.shadowOpacity ?? 35);
    setAutoCrop(Boolean(preset.autoCrop));
    setStatusText(`Применён пресет: ${preset.name}`);
  };

  const handleDeleteUserPreset = (id: string) => {
    setSavedPresets((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      saveSavedPresets(updated);
      return updated;
    });
  };

  const handleApplyPreset = (preset: PresetPalette, applyToAll = false) => {
    const nBg = normalizeHex(preset.bg) || preset.bg;
    const nFg = normalizeHex(preset.fg) || preset.fg;
    setBgHex(nBg);
    setBgText(nBg);
    setFgHex(nFg);
    setFgText(nFg);

    if (preset.glow) {
      const nGlow = normalizeHex(preset.glow.color) || preset.glow.color;
      const nextPos = preset.glow.position ?? glowPosition;
      const nextInt = preset.glow.intensity ?? glowIntensity;
      const nextRad = preset.glow.radius ?? glowRadius;
      const nextSym = preset.glow.symbolGlow ?? symbolGlow;
      const nextRim = preset.glow.rimGlow ?? rimGlow;
      const nextUseSecond = preset.glow.useSecondColor ?? false;
      const nextSecondHex =
        (preset.glow.secondColor && normalizeHex(preset.glow.secondColor)) ||
        glowSecondColorHex;
      const nextSoftness = preset.glow.softness ?? 69;
      const nextCenterFill = preset.glow.centerFill ?? 0;
      const nextOx = preset.glow.offsetX ?? 0;
      const nextOy = preset.glow.offsetY ?? 0;
      const nextRimThick = preset.glow.rimThickness ?? 36;
      const nextCoreBoost = preset.glow.coreBoost ?? 50;
      const nextBlend = preset.glow.blend ?? 'normal';

      setGlowEnabled(preset.glow.enabled);
      setGlowColorHex(nGlow);
      setGlowColorText(nGlow);
      setGlowPosition(nextPos);
      setGlowIntensity(nextInt);
      setGlowRadius(nextRad);
      setSymbolGlow(nextSym);
      setRimGlow(nextRim);
      setGlowUseSecondColor(nextUseSecond);
      setGlowSecondColorHex(nextSecondHex);
      setGlowSecondColorText(nextSecondHex);
      setGlowSoftness(nextSoftness);
      setGlowCenterFill(nextCenterFill);
      setGlowOffsetX(nextOx);
      setGlowOffsetY(nextOy);
      setGlowRimThickness(nextRimThick);
      setGlowCoreBoost(nextCoreBoost);
      setGlowBlend(nextBlend);

      if (applyToAll && itemsRef.current.length > 0) {
        const nextSpec = buildSpec({
          bgHex: nBg,
          fgHex: nFg,
          glowEnabled: preset.glow.enabled,
          glowColorHex: nGlow,
          glowPosition: nextPos,
          glowIntensity: nextInt,
          glowRadius: nextRad,
          symbolGlow: nextSym,
          rimGlow: nextRim,
          glowUseSecondColor: nextUseSecond,
          glowSecondColorHex: nextSecondHex,
          glowSoftness: nextSoftness,
          glowCenterFill: nextCenterFill,
          glowOffsetX: nextOx,
          glowOffsetY: nextOy,
          glowRimThickness: nextRimThick,
          glowCoreBoost: nextCoreBoost,
          glowBlend: nextBlend,
        });
        runRecolor(itemsRef.current, nextSpec, false, true);
      }
    } else if (applyToAll && itemsRef.current.length > 0) {
      runRecolor(itemsRef.current, buildSpec({ bgHex: nBg, fgHex: nFg }), false, true);
    }
  };

  const handleImportTransferPayload = (
    payload: PresetTransferPayload,
    applyToAll: boolean
  ) => {
    setMode(payload.mode);
    setPolarity(payload.polarity);
    setShadow(payload.shadow);

    const nBg = normalizeHex(payload.bg) || payload.bg;
    const nFg = normalizeHex(payload.fg) || payload.fg;
    const nGlow = normalizeHex(payload.glow.color) || payload.glow.color;
    const nSecond = normalizeHex(payload.glow.secondColor) || payload.glow.secondColor;

    setBgHex(nBg);
    setBgText(nBg);
    setFgHex(nFg);
    setFgText(nFg);
    setGlowEnabled(payload.glow.enabled);
    setGlowColorHex(nGlow);
    setGlowColorText(nGlow);
    setGlowPosition(payload.glow.position);
    setGlowIntensity(payload.glow.intensity);
    setGlowRadius(payload.glow.radius);
    setSymbolGlow(payload.glow.symbolGlow);
    setRimGlow(payload.glow.rimGlow);
    setGlowUseSecondColor(payload.glow.useSecondColor);
    setGlowSecondColorHex(nSecond);
    setGlowSecondColorText(nSecond);
    setGlowSoftness(payload.glow.softness);
    setGlowCenterFill(payload.glow.centerFill);
    setGlowOffsetX(payload.glow.offsetX);
    setGlowOffsetY(payload.glow.offsetY);
    setGlowRimThickness(payload.glow.rimThickness);
    setGlowCoreBoost(payload.glow.coreBoost);
    setGlowBlend(payload.glow.blend);

    if (applyToAll && itemsRef.current.length > 0) {
      const nextSpec = buildSpec({
        bgHex: nBg,
        fgHex: nFg,
        mode: payload.mode,
        polarity: payload.polarity,
        shadow: payload.shadow,
        glowEnabled: payload.glow.enabled,
        glowColorHex: nGlow,
        glowPosition: payload.glow.position,
        glowIntensity: payload.glow.intensity,
        glowRadius: payload.glow.radius,
        symbolGlow: payload.glow.symbolGlow,
        rimGlow: payload.glow.rimGlow,
        glowUseSecondColor: payload.glow.useSecondColor,
        glowSecondColorHex: nSecond,
        glowSoftness: payload.glow.softness,
        glowCenterFill: payload.glow.centerFill,
        glowOffsetX: payload.glow.offsetX,
        glowOffsetY: payload.glow.offsetY,
        glowRimThickness: payload.glow.rimThickness,
        glowCoreBoost: payload.glow.coreBoost,
        glowBlend: payload.glow.blend,
      });
      runRecolor(itemsRef.current, nextSpec, false, true);
    } else {
      setStatusText('Настройки импортированы в предпросмотр');
    }
  };

  const handleSwapColors = () => {
    const nBg = normalizeHex(fgHex) || fgHex;
    const nFg = normalizeHex(bgHex) || bgHex;
    setBgHex(nBg);
    setBgText(nBg);
    setFgHex(nFg);
    setFgText(nFg);
  };

  const handleRecolorNow = () => {
    if (!itemsRef.current.length) {
      setStatusText('Сначала загрузите PNG-иконки');
      return;
    }
    runRecolor(itemsRef.current, buildSpec(), false, true);
  };

  const handleModeChange = (nextMode: RecolorMode) => {
    setMode(nextMode);
  };

  const handlePolarityChange = (nextPolarity: PolarityMode) => {
    setPolarity(nextPolarity);
  };

  const handleShadowChange = (nextShadow: ShadowMode) => {
    setShadow(nextShadow);
  };

  const sampledMtzColors = useMemo(() => {
    if (activeTab !== 'mtz' || !items.length) return null;
    return samplePaletteFromMtzIcons(items);
    // renderSeq changes whenever icon pixels are recolored
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, items, renderSeq]);

  const handleFilesSelected = useCallback(
    async (files: File[], galleryOnly = false) => {
      if (!files.length) return;
      const t0 = performance.now();
      setStatusText(galleryOnly ? 'Загрузка из галереи...' : 'Обработка файлов...');

      const extracted = await extractImagesFromFileList(files, galleryOnly, (msg) => {
        setStatusText(msg);
      });
      if (extracted.mtzTemplateZip) {
        mtzTemplateZipRef.current = extracted.mtzTemplateZip;
        mtzInnerIconsZipRef.current = extracted.mtzInnerIconsZip;
        mtzIconsEntryPathRef.current = extracted.mtzIconsEntryPath;
      }

      const nextList = [...itemsRef.current];
      const totalTasks = extracted.dedupedTasks.length;
      let addedCount = 0;

      for (let i = 0; i < totalTasks; i++) {
        const task = extracted.dedupedTasks[i];
        try {
          const entry = await createIconItemFromBlob(
            task.name,
            task.blob,
            task.zipPath || null
          );
          const baseName = baseFileName(task.name) || 'icon.png';
          const existingIdx = nextList.findIndex((x) => x.name === baseName);
          if (existingIdx >= 0) {
            nextList[existingIdx] = entry;
          } else {
            nextList.push(entry);
          }
          addedCount++;
        } catch {
          // Silently skip non-decodable entries
        }
        if ((i + 1) % 8 === 0 || i === totalTasks - 1) {
          setStatusText(`Загрузка иконок: ${i + 1} / ${totalTasks}...`);
          await new Promise((resolve) => window.setTimeout(resolve, 0));
        }
      }

      if (addedCount > 0) {
        const spec = buildSpec();
        latestSpecRef.current = spec;
        setAppliedSpecKey(makePaletteSpecKey(spec));
        const firstPass = Math.min(nextList.length, 24);
        for (let i = 0; i < firstPass; i++) {
          recolorItemPixels(nextList[i], spec);
        }
        setItems(nextList);
        setRenderSeq((s) => s + 1);
        if (nextList.length > firstPass) {
          scheduleBackgroundFlush();
        }
      }

      const elapsed = Math.round(performance.now() - t0);
      if (addedCount > 0) {
        setStatusText(`Загружено иконок: ${addedCount} (${elapsed} мс)`);
      } else if (nextList.length > 0) {
        setStatusText(`Новых иконок не добавлено (в списке уже есть: ${nextList.length})`);
      } else if (extracted.unreadableCount > 0) {
        setStatusText('Архив пуст, повреждён или не содержит изображений');
      } else {
        setStatusText('В архиве не найдено растровых PNG/JPG/WebP иконок');
      }
    },
    [buildSpec, scheduleBackgroundFlush]
  );

  const handleLoadDemo = async () => {
    const samples = await createDemoIconBlobs();
    const nextList = [...itemsRef.current];
    for (const s of samples) {
      const entry = await createIconItemFromBlob(s.name, s.blob);
      const existingIdx = nextList.findIndex((x) => x.name === entry.name);
      if (existingIdx >= 0) {
        nextList[existingIdx] = entry;
      } else {
        nextList.push(entry);
      }
    }
    const spec = buildSpec();
    latestSpecRef.current = spec;
    setAppliedSpecKey(makePaletteSpecKey(spec));
    for (let i = 0; i < nextList.length; i++) {
      recolorItemPixels(nextList[i], spec);
    }
    setItems(nextList);
    setRenderSeq((s) => s + 1);
    setStatusText('Загружены 4 демо-иконки');
  };

  const handleDeleteById = (id: string) => {
    const idx = itemsRef.current.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const removed = itemsRef.current[idx];
    const nextList = itemsRef.current.filter((x) => x.id !== id);
    if (selectedId === id) {
      setSelectedId(null);
    }
    setItems(nextList);
    setRenderSeq((s) => s + 1);
    setStatusText(`Удалена иконка: ${removed.name} (осталось: ${nextList.length})`);
  };

  const handleClearAll = () => {
    if (!itemsRef.current.length) {
      setStatusText('Список иконок уже пуст');
      return;
    }
    mtzTemplateZipRef.current = null;
    mtzInnerIconsZipRef.current = null;
    mtzIconsEntryPathRef.current = null;
    setSelectedId(null);
    setItems([]);
    setRenderSeq((s) => s + 1);
    setStatusText('Все иконки удалены');
  };

  const handlePickNativeFolder = useCallback(async () => {
    try {
      setStatusText('Открытие выбора папки...');
      const res = await pickNativeAndroidFolder((loaded, total) => {
        setStatusText(`Чтение папки: ${loaded} / ${total}...`);
      });
      if (res.cancelled) {
        setStatusText('');
        return;
      }
      if (!res.files.length) {
        setStatusText('В выбранной папке нет PNG/JPG/WebP');
        return;
      }
      await handleFilesSelected(res.files, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusText(`Ошибка чтения папки: ${msg}`);
    }
  }, [handleFilesSelected]);

  const handlePickMtzFolder = useCallback(async () => {
    try {
      if (isNativeAndroid()) {
        const res = await pickNativeMtzSaveFolder();
        if (res.cancelled || !res.treeUri) return;
        const folderName = res.folderName || 'Выбранная папка';
        setUiPrefs((prev) => ({
          ...prev,
          mtzExport: {
            ...prev.mtzExport,
            folderName,
            folderUri: res.treeUri || '',
          },
        }));
        setStatusText(`Папка для MTZ: ${folderName}`);
        return;
      }
      if (supportsWebDirectorySavePicker()) {
        const res = await pickWebDirectoryHandle();
        if (res.cancelled || !res.handle) return;
        webMtzDirHandleRef.current = res.handle;
        setUiPrefs((prev) => ({
          ...prev,
          mtzExport: {
            ...prev.mtzExport,
            folderName: res.handle?.name || 'Выбранная папка',
            folderUri: '',
          },
        }));
        setStatusText(`Папка для MTZ: ${res.handle.name}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusText(`Ошибка выбора папки: ${msg}`);
    }
  }, []);

  const handleClearMtzFolder = useCallback(async () => {
    webMtzDirHandleRef.current = null;
    await saveWebMtzDirHandle(null);
    setUiPrefs((prev) => ({
      ...prev,
      mtzExport: {
        ...prev.mtzExport,
        folderName: '',
        folderUri: '',
      },
    }));
    setStatusText('Папка сохранения MTZ сброшена');
  }, []);

  const handleDownloadSingle = async (item: IconItem) => {
    ensureItemRecolored(item);
    const exportSize = uiPrefs.mtzExport.exportSize ?? 0;
    const exportMask = uiPrefs.mtzExport.exportShapeMask ?? 'none';
    const exp = await getExportData(item, exportSize, exportMask);
    await deliverFile(exp.fileName, exp.mime, exp.blob);
  };

  const handleDownloadAll = async () => {
    const current = itemsRef.current;
    if (!current.length) {
      setStatusText('Сначала загрузите иконки');
      return;
    }

    ensureAllItemsRecolored(current);
    const usedNames = new Set<string>();

    // 1. Native Android: save all PNGs silently straight into the chosen folder (no 144 Share popups)
    if (isNativeAndroid()) {
      let treeUri = uiPrefs.mtzExport.folderUri;
      let folderName = uiPrefs.mtzExport.folderName;

      if (!treeUri) {
        try {
          setStatusText('Выберите папку для сохранения всех иконок...');
          const picked = await pickNativeMtzSaveFolder();
          if (picked.cancelled || !picked.treeUri) {
            setStatusText('Сохранение отменено');
            return;
          }
          treeUri = picked.treeUri;
          folderName = picked.folderName || 'Выбранная папка';
          setUiPrefs((prev) => ({
            ...prev,
            mtzExport: {
              ...prev.mtzExport,
              folderName,
              folderUri: treeUri,
            },
          }));
        } catch {
          treeUri = '';
        }
      }

      if (treeUri) {
        let savedCount = 0;
        let failedCount = 0;
        setStatusText(`Сохранение иконок: 0 / ${current.length}...`);
        for (let i = 0; i < current.length; i++) {
          const item = current[i];
          try {
            const exp = await getExportData(
              item,
              uiPrefs.mtzExport.exportSize ?? 0,
              uiPrefs.mtzExport.exportShapeMask ?? 'none'
            );
            const targetName = uniqueExportName(exp.fileName, usedNames);
            await saveBlobToNativeFolder(
              treeUri,
              targetName,
              exp.mime,
              exp.blob,
              uiPrefs.mtzExport.overwrite
            );
            savedCount++;
          } catch {
            failedCount++;
          }
          if ((i + 1) % 3 === 0 || i === current.length - 1) {
            setStatusText(`Сохранение иконок: ${i + 1} / ${current.length}...`);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
          }
        }
        setStatusText(
          failedCount > 0
            ? `Сохранено в ${folderName || 'папку'}: ${savedCount}/${current.length} (ошибок: ${failedCount})`
            : `Все иконки (${savedCount}) сохранены в ${folderName || 'папку'}`
        );
        return;
      }
    }

    // 2. Desktop Chrome/Edge with a pre-selected directory handle: write all PNGs directly into folder
    if (webMtzDirHandleRef.current) {
      let savedCount = 0;
      let failedCount = 0;
      const dirName = uiPrefs.mtzExport.folderName || webMtzDirHandleRef.current.name;
      setStatusText(`Сохранение иконок: 0 / ${current.length}...`);
      for (let i = 0; i < current.length; i++) {
        const item = current[i];
        try {
          const exp = await getExportData(
            item,
            uiPrefs.mtzExport.exportSize ?? 0,
            uiPrefs.mtzExport.exportShapeMask ?? 'none'
          );
          const targetName = uniqueExportName(exp.fileName, usedNames);
          await writeBlobToWebDirectory(
            webMtzDirHandleRef.current,
            targetName,
            exp.blob,
            uiPrefs.mtzExport.overwrite
          );
          savedCount++;
        } catch {
          failedCount++;
        }
        if ((i + 1) % 4 === 0 || i === current.length - 1) {
          setStatusText(`Сохранение иконок: ${i + 1} / ${current.length}...`);
          await new Promise((resolve) => window.setTimeout(resolve, 0));
        }
      }
      setStatusText(
        failedCount > 0
          ? `Сохранено в ${dirName}: ${savedCount}/${current.length} (ошибок: ${failedCount})`
          : `Все иконки (${savedCount}) сохранены в ${dirName}`
      );
      return;
    }

    // 3. Single-icon download directly; multiple icons pack into ONE ZIP so browsers/Share never drop files
    const exportSize = uiPrefs.mtzExport.exportSize ?? 0;
    const exportMask = uiPrefs.mtzExport.exportShapeMask ?? 'none';
    if (current.length === 1) {
      const exp = await getExportData(current[0], exportSize, exportMask);
      await deliverFile(exp.fileName, exp.mime, exp.blob);
      setStatusText(`Скачана иконка: ${exp.fileName}`);
      return;
    }

    setStatusText(`Упаковка всех иконок (${current.length}) в один архив...`);
    const zipBlob = await buildZipArchive(
      current,
      (msg) => setStatusText(msg),
      exportSize,
      exportMask
    );
    await deliverFile('recolored_icons.zip', 'application/zip', zipBlob);
    setStatusText(`Все иконки (${current.length}) сохранены одним архивом recolored_icons.zip`);
  };

  const handleExportZip = async () => {
    const current = itemsRef.current;
    if (!current.length) {
      setStatusText('Сначала загрузите иконки');
      return;
    }
    ensureAllItemsRecolored(current);
    const exportSize = uiPrefs.mtzExport.exportSize ?? 0;
    const exportMask = uiPrefs.mtzExport.exportShapeMask ?? 'none';
    const blob = await buildZipArchive(
      current,
      (msg) => setStatusText(msg),
      exportSize,
      exportMask
    );
    await deliverFile('recolored_icons.zip', 'application/zip', blob);
    setStatusText(`ZIP готов (${current.length} иконок)`);
  };

  const handleExportMtz = async () => {
    const current = itemsRef.current;
    const globalAutoTheme = uiPrefs.mtzExport.globalAutoTheme ?? 'full';
    if (!current.length && globalAutoTheme === 'off') {
      setStatusText('Сначала загрузите иконки или включите автоперекрас в настройках MTZ');
      return;
    }
    try {
      setStatusText('Сборка MTZ...');
      const paletteSpec = current.length ? latestSpecRef.current ?? buildSpec() : buildSpec();
      if (current.length) {
        latestSpecRef.current = paletteSpec;
        for (let i = 0; i < current.length; i++) {
          recolorItemPixels(current[i], paletteSpec);
          if ((i + 1) % 10 === 0 || i === current.length - 1) {
            setStatusText(`Подготовка иконок: ${i + 1} / ${current.length}...`);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
          }
        }
      }
      const wpTarget = uiPrefs.mtzExport.wallpaperTarget ?? 'none';
      const mtzWpBlob =
        wpTarget !== 'none'
          ? mtzWallpaperBlobRef.current ?? (await loadWallpaperBlob())
          : null;
      const blob = await buildMtzArchive(
        current,
        mtzTemplateZipRef.current,
        mtzInnerIconsZipRef.current,
        mtzIconsEntryPathRef.current,
        {
          themeTitle: uiPrefs.mtzExport.themeTitle,
          themeAuthor: uiPrefs.mtzExport.themeAuthor,
          themeDesigner: uiPrefs.mtzExport.themeDesigner,
          wallpaperBlob: mtzWpBlob,
          wallpaperTarget: wpTarget,
          globalAutoTheme,
          paletteSpec,
          iconShape: uiPrefs.shape,
          exportSize: uiPrefs.mtzExport.exportSize ?? 0,
          exportShapeMask: uiPrefs.mtzExport.exportShapeMask ?? 'none',
          dynamicClockCalendar: Boolean(uiPrefs.mtzExport.dynamicClockCalendar),
          bgHex,
          fgHex,
          glowColorHex,
          onProgress: (msg) => setStatusText(msg),
        }
      );
      const fileName = sanitizeMtzFileName(uiPrefs.mtzExport.fileName);
      const authorLabel = (uiPrefs.mtzExport.themeAuthor || '').trim();
      const wpIncluded = Boolean(mtzWpBlob && wpTarget !== 'none');
      const autoLabel =
        globalAutoTheme === 'full'
          ? 'автоперекрас: полный'
          : globalAutoTheme === 'layers'
            ? 'автоперекрас: фон+рамка'
            : null;
      const details = [
        `${current.length} иконок`,
        autoLabel,
        authorLabel ? `автор: ${authorLabel}` : null,
        wpIncluded ? 'с обоями' : 'без обоев',
      ]
        .filter(Boolean)
        .join(' · ');

      if (isNativeAndroid() && uiPrefs.mtzExport.folderUri) {
        const saved = await saveBlobToNativeFolder(
          uiPrefs.mtzExport.folderUri,
          fileName,
          'application/octet-stream',
          blob,
          uiPrefs.mtzExport.overwrite
        );
        setStatusText(
          `MTZ сохранён: ${uiPrefs.mtzExport.folderName}/${saved.fileName} (${details})`
        );
        return;
      }
      if (webMtzDirHandleRef.current) {
        const savedName = await writeBlobToWebDirectory(
          webMtzDirHandleRef.current,
          fileName,
          blob,
          uiPrefs.mtzExport.overwrite
        );
        setStatusText(
          `MTZ сохранён: ${uiPrefs.mtzExport.folderName || webMtzDirHandleRef.current.name}/${savedName} (${details})`
        );
        return;
      }
      await deliverFile(fileName, 'application/octet-stream', blob);
      setStatusText(`MTZ готов (${details})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusText(`Ошибка сборки MTZ: ${msg}`);
    }
  };

  const handleUploadWallpaper = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setStatusText('Выберите изображение для обоев');
      return;
    }
    await saveWallpaperBlob(file);
    if (wallpaperUrlRef.current) {
      URL.revokeObjectURL(wallpaperUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    wallpaperUrlRef.current = nextUrl;
    setWallpaperUrl(nextUrl);
    setUiPrefs((prev) => ({
      ...prev,
      wallpaper: {
        ...prev.wallpaper,
        enabled: true,
        hasImage: true,
        fileName: file.name,
      },
    }));
    setStatusText(`Обои установлены: ${file.name}`);
  }, []);

  const handleClearWallpaper = useCallback(async () => {
    await saveWallpaperBlob(null);
    if (wallpaperUrlRef.current) {
      URL.revokeObjectURL(wallpaperUrlRef.current);
      wallpaperUrlRef.current = null;
    }
    setWallpaperUrl(null);
    setUiPrefs((prev) => ({
      ...prev,
      wallpaper: {
        ...prev.wallpaper,
        hasImage: false,
        fileName: '',
      },
    }));
    setStatusText('Обои удалены');
  }, []);

  const handleUploadMtzWallpaper = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setStatusText('Выберите изображение для обоев MTZ');
      return;
    }
    if (mtzWallpaperUrlRef.current) {
      URL.revokeObjectURL(mtzWallpaperUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    mtzWallpaperUrlRef.current = nextUrl;
    mtzWallpaperBlobRef.current = file;
    setMtzWallpaperUrl(nextUrl);
    setMtzWallpaperName(file.name);
    setUiPrefs((prev) => ({
      ...prev,
      mtzExport: {
        ...prev.mtzExport,
        wallpaperTarget:
          !prev.mtzExport.wallpaperTarget || prev.mtzExport.wallpaperTarget === 'none'
            ? 'both'
            : prev.mtzExport.wallpaperTarget,
      },
    }));
    setStatusText(`Обои для MTZ выбраны: ${file.name}`);
  }, []);

  const handleClearMtzWallpaper = useCallback(() => {
    if (mtzWallpaperUrlRef.current) {
      URL.revokeObjectURL(mtzWallpaperUrlRef.current);
      mtzWallpaperUrlRef.current = null;
    }
    mtzWallpaperBlobRef.current = null;
    setMtzWallpaperUrl(null);
    setMtzWallpaperName('');
    setStatusText('Для MTZ будут использоваться обои приложения');
  }, []);

  const handleApplyCustomImage = useCallback(
    (item: IconItem, img: HTMLImageElement, options: CustomIconOptions) => {
      const spec = latestSpecRef.current ?? buildSpec();
      const specKey = makePaletteSpecKey(spec);
      applyCustomImageToIcon(item, img, options, options.lockRecolor ? undefined : specKey);
      if (!options.lockRecolor) {
        recolorItemPixels(item, spec, true);
      }
      setRenderSeq((s) => s + 1);
      setStatusText(`Обновлена иконка: ${item.name}`);
    },
    [buildSpec]
  );

  const handleResetIcon = useCallback(
    (item: IconItem) => {
      if (!resetIconToOriginal(item)) return;
      item.excluded = false;
      item.customColorApplied = false;
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      recolorItemPixels(item, spec, true);
      setRenderSeq((s) => s + 1);
      setStatusText(`Восстановлен оригинал: ${item.name}`);
    },
    [buildSpec]
  );

  const handleToggleExcluded = useCallback(
    (item: IconItem) => {
      item.excluded = !item.excluded;
      item.previewDirty = true;
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      recolorItemPixels(item, spec, true);
      setRenderSeq((s) => s + 1);
      setStatusText(
        item.excluded
          ? `Исключена из MTZ (останется оригинал): ${item.name}`
          : `Возвращена в перекраску MTZ: ${item.name}`
      );
    },
    [buildSpec]
  );

  const handleBulkRecolor = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const idSet = new Set(ids);
      const spec = buildSpec();
      let count = 0;
      for (const item of itemsRef.current) {
        if (!idSet.has(item.id)) continue;
        item.excluded = false;
        item.customColorApplied = true;
        recolorItemPixels(item, spec, true);
        count++;
      }
      setRenderSeq((s) => s + 1);
      setStatusText(`Покрашено выбранных иконок: ${count}`);
    },
    [buildSpec]
  );

  const handleBulkSetExcluded = useCallback(
    (ids: string[], excluded: boolean) => {
      if (!ids.length) return;
      const idSet = new Set(ids);
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      let count = 0;
      for (const item of itemsRef.current) {
        if (!idSet.has(item.id)) continue;
        item.excluded = excluded;
        item.previewDirty = true;
        recolorItemPixels(item, spec, true);
        count++;
      }
      setRenderSeq((s) => s + 1);
      setStatusText(
        excluded
          ? `В исключения MTZ добавлено: ${count}`
          : `Возвращено в перекраску MTZ: ${count}`
      );
    },
    [buildSpec]
  );

  const handleBulkReset = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const idSet = new Set(ids);
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      let count = 0;
      for (const item of itemsRef.current) {
        if (!idSet.has(item.id)) continue;
        item.excluded = false;
        item.customColorApplied = false;
        resetIconToOriginal(item);
        recolorItemPixels(item, spec, true);
        count++;
      }
      setRenderSeq((s) => s + 1);
      setStatusText(`Сброшено выбранных иконок: ${count}`);
    },
    [buildSpec]
  );

  const handleBulkDelete = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      const idSet = new Set(ids);
      const nextList = itemsRef.current.filter((x) => !idSet.has(x.id));
      const removed = itemsRef.current.length - nextList.length;
      if (selectedId && idSet.has(selectedId)) {
        setSelectedId(null);
      }
      setItems(nextList);
      setRenderSeq((s) => s + 1);
      setStatusText(`Удалено иконок: ${removed} (осталось: ${nextList.length})`);
    },
    [selectedId]
  );

  const handleGenerateHarmony = useCallback(
    (kind: HarmonyKind) => {
      const generated = generateHarmonyPalette(glowColorHex || bgHex, kind);
      handleApplyPreset(generated, false);
      setStatusText(`Сгенерирована гармония: ${generated.label}`);
    },
    [glowColorHex, bgHex]
  );

  const handleAddGeneratedIcons = useCallback(
    async (generated: Array<{ name: string; blob: Blob }>) => {
      if (!generated.length) return;
      const nextList = [...itemsRef.current];
      const spec = buildSpec();
      latestSpecRef.current = spec;
      let added = 0;
      for (const g of generated) {
        try {
          const entry = await createIconItemFromBlob(g.name, g.blob);
          recolorItemPixels(entry, spec, true);
          const idx = nextList.findIndex((x) => x.name === entry.name);
          if (idx >= 0) nextList[idx] = entry;
          else nextList.push(entry);
          added++;
        } catch {
          // Skip invalid entry
        }
      }
      setItems(nextList);
      setRenderSeq((s) => s + 1);
      setStatusText(`Создано и добавлено иконок: ${added}`);
    },
    [buildSpec]
  );

  const handleExportProjectBackup = useCallback(async () => {
    try {
      setStatusText('Сборка файла проекта...');
      const json = serializeProjectBackup(
        itemsRef.current,
        {
          bg: normalizeHex(bgHex) || bgHex,
          fg: normalizeHex(fgHex) || fgHex,
          mode,
          polarity,
          shadow,
          glow: {
            enabled: glowEnabled,
            color: normalizeHex(glowColorHex) || glowColorHex,
            position: glowPosition,
            intensity: glowIntensity,
            radius: glowRadius,
            symbolGlow,
            rimGlow,
            useSecondColor: glowUseSecondColor,
            secondColor: normalizeHex(glowSecondColorHex) || glowSecondColorHex,
            softness: glowSoftness,
            centerFill: glowCenterFill,
            offsetX: glowOffsetX,
            offsetY: glowOffsetY,
            rimThickness: glowRimThickness,
            coreBoost: glowCoreBoost,
            blend: glowBlend,
          },
          symbolScale,
          outlineWidth,
          outlineColor: normalizeHex(outlineColorHex) || outlineColorHex,
          shadowBlur,
          shadowOpacity,
          autoCrop,
        },
        uiPrefs,
        savedPresets
      );
      const blob = new Blob([json], { type: 'application/json' });
      await deliverFile('icon_palette_project.ipsproj.json', 'application/json', blob);
      setStatusText(`Проект сохранён (${itemsRef.current.length} иконок)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusText(`Ошибка сохранения проекта: ${msg}`);
    }
  }, [
    bgHex,
    fgHex,
    mode,
    polarity,
    shadow,
    glowEnabled,
    glowColorHex,
    glowPosition,
    glowIntensity,
    glowRadius,
    symbolGlow,
    rimGlow,
    glowUseSecondColor,
    glowSecondColorHex,
    glowSoftness,
    glowCenterFill,
    glowOffsetX,
    glowOffsetY,
    glowRimThickness,
    glowCoreBoost,
    glowBlend,
    symbolScale,
    outlineWidth,
    outlineColorHex,
    shadowBlur,
    shadowOpacity,
    autoCrop,
    uiPrefs,
    savedPresets,
  ]);

  const handleImportProjectBackup = useCallback(
    async (file: File) => {
      try {
        setStatusText('Загрузка проекта...');
        const text = await file.text();
        const backup = parseProjectBackup(text);
        const p = backup.palette;

        setBgHex(normalizeHex(p.bg) || p.bg);
        setBgText(normalizeHex(p.bg) || p.bg);
        setFgHex(normalizeHex(p.fg) || p.fg);
        setFgText(normalizeHex(p.fg) || p.fg);
        setMode(p.mode);
        setPolarity(p.polarity);
        setShadow(p.shadow);
        setGlowEnabled(p.glow.enabled);
        setGlowColorHex(normalizeHex(p.glow.color) || p.glow.color);
        setGlowColorText(normalizeHex(p.glow.color) || p.glow.color);
        setGlowPosition(p.glow.position);
        setGlowIntensity(p.glow.intensity);
        setGlowRadius(p.glow.radius);
        setSymbolGlow(p.glow.symbolGlow);
        setRimGlow(p.glow.rimGlow);
        setGlowUseSecondColor(p.glow.useSecondColor);
        setGlowSecondColorHex(normalizeHex(p.glow.secondColor) || p.glow.secondColor);
        setGlowSecondColorText(normalizeHex(p.glow.secondColor) || p.glow.secondColor);
        setGlowSoftness(p.glow.softness);
        setGlowCenterFill(p.glow.centerFill);
        setGlowOffsetX(p.glow.offsetX);
        setGlowOffsetY(p.glow.offsetY);
        setGlowRimThickness(p.glow.rimThickness);
        setGlowCoreBoost(p.glow.coreBoost);
        setGlowBlend(p.glow.blend);
        setSymbolScale(p.symbolScale ?? 100);
        setOutlineWidth(p.outlineWidth ?? 0);
        setOutlineColorHex(normalizeHex(p.outlineColor || '#ffffff') || '#ffffff');
        setShadowBlur(p.shadowBlur ?? 0);
        setShadowOpacity(p.shadowOpacity ?? 35);
        setAutoCrop(Boolean(p.autoCrop));

        if (backup.savedPresets.length) {
          setSavedPresets(backup.savedPresets);
          saveSavedPresets(backup.savedPresets);
        }

        if (backup.uiPrefs.shape || backup.uiPrefs.mtzExport) {
          setUiPrefs((prev) => ({
            ...prev,
            shape: backup.uiPrefs.shape ?? prev.shape,
            compact: backup.uiPrefs.compact ?? prev.compact,
            mtzExport: backup.uiPrefs.mtzExport
              ? { ...prev.mtzExport, ...backup.uiPrefs.mtzExport }
              : prev.mtzExport,
          }));
        }

        const restoredItems: IconItem[] = [];
        const spec = buildSpec({
          bgHex: p.bg,
          fgHex: p.fg,
          mode: p.mode,
          polarity: p.polarity,
          shadow: p.shadow,
          glowEnabled: p.glow.enabled,
          glowColorHex: p.glow.color,
          glowPosition: p.glow.position,
          glowIntensity: p.glow.intensity,
          glowRadius: p.glow.radius,
          symbolGlow: p.glow.symbolGlow,
          rimGlow: p.glow.rimGlow,
          glowUseSecondColor: p.glow.useSecondColor,
          glowSecondColorHex: p.glow.secondColor,
          glowSoftness: p.glow.softness,
          glowCenterFill: p.glow.centerFill,
          glowOffsetX: p.glow.offsetX,
          glowOffsetY: p.glow.offsetY,
          glowRimThickness: p.glow.rimThickness,
          glowCoreBoost: p.glow.coreBoost,
          glowBlend: p.glow.blend,
          symbolScale: p.symbolScale ?? 100,
          outlineWidth: p.outlineWidth ?? 0,
          outlineColorHex: p.outlineColor || '#ffffff',
          shadowBlur: p.shadowBlur ?? 0,
          shadowOpacity: p.shadowOpacity ?? 35,
          autoCrop: Boolean(p.autoCrop),
        });
        latestSpecRef.current = spec;
        setAppliedSpecKey(makePaletteSpecKey(spec));

        for (const rec of backup.icons) {
          try {
            const blob = dataUrlToBlob(rec.dataUrl);
            const item = await createIconItemFromBlob(rec.name, blob, rec.zipPath || null);
            item.excluded = Boolean(rec.excluded);
            item.customColorApplied = Boolean(rec.customColorApplied);
            recolorItemPixels(item, spec, true);
            restoredItems.push(item);
          } catch {
            // Skip corrupted icon record
          }
        }

        setItems(restoredItems);
        setSelectedId(null);
        setRenderSeq((s) => s + 1);
        setActiveTab('studio');
        setStatusText(`Проект восстановлен: ${restoredItems.length} иконок`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatusText(`Ошибка импорта проекта: ${msg}`);
      }
    },
    [buildSpec]
  );

  const handlePickBatchPhoto = useCallback((file: File) => {
    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (batchPhotoUrlRef.current) {
        URL.revokeObjectURL(batchPhotoUrlRef.current);
      }
      batchPhotoUrlRef.current = nextUrl;
      setBatchPhotoImg(img);
      setBatchPhotoFileName(file.name);
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setStatusText('Не удалось загрузить изображение');
    };
    img.src = nextUrl;
  }, []);

  const handleClearBatchPhoto = useCallback(() => {
    if (batchPhotoUrlRef.current) {
      URL.revokeObjectURL(batchPhotoUrlRef.current);
      batchPhotoUrlRef.current = null;
    }
    setBatchPhotoImg(null);
    setBatchPhotoFileName('');
  }, []);

  const handleApplyBatchPhoto = useCallback(() => {
    if (!batchPhotoImg) return;
    const all = itemsRef.current;
    if (!all.length) return;
    const spec = latestSpecRef.current ?? buildSpec();
    latestSpecRef.current = spec;
    const specKey = makePaletteSpecKey(spec);
    const lock = batchPhotoOpts.lockRecolor;
    const t0 = performance.now();

    for (let i = 0; i < all.length; i++) {
      applyCustomImageToIcon(
        all[i],
        batchPhotoImg,
        batchPhotoOpts,
        lock ? undefined : specKey
      );
    }

    setRenderSeq((s) => s + 1);
    setBatchPhotoOpen(false);
    const dt = (performance.now() - t0).toFixed(0);
    setStatusText(`Фото применено к иконкам: ${all.length} (${dt} мс)`);
  }, [batchPhotoImg, batchPhotoOpts, buildSpec]);

  const handleResetAllIcons = useCallback(() => {
    const all = itemsRef.current;
    const spec = latestSpecRef.current ?? buildSpec();
    latestSpecRef.current = spec;
    let restored = 0;
    for (let i = 0; i < all.length; i++) {
      if (resetIconToOriginal(all[i])) {
        recolorItemPixels(all[i], spec, true);
        restored++;
      }
    }
    if (restored > 0) {
      setRenderSeq((s) => s + 1);
      setStatusText(`Сброшены фото у иконок: ${restored}`);
    }
  }, [buildSpec]);

  const hasAnyBackup = batchPhotoOpen && items.some((item) => hasOriginalIconBackup(item));

  const liveSpec = buildSpec();
  const liveSpecKey = makePaletteSpecKey(liveSpec);
  const hasUnappliedChanges = items.length > 0 && appliedSpecKey !== liveSpecKey;
  const safePreviewIndex = items.length > 0 ? Math.min(previewIndex, items.length - 1) : 0;
  const previewItem = items[safePreviewIndex] ?? null;

  const selectedItem = selectedId
    ? items.find((item) => item.id === selectedId) ?? null
    : null;

  return (
    <>
      {hasActiveWallpaper && wallpaperUrl && (
        <>
          <div
            className="app-wallpaper-layer"
            style={{ backgroundImage: `url("${wallpaperUrl}")` }}
            aria-hidden="true"
          />
          <div className="app-wallpaper-scrim" aria-hidden="true" />
        </>
      )}

      <Header
        onFilesSelected={handleFilesSelected}
        onFolderEmpty={() => setStatusText('В выбранной папке нет PNG/JPG/WebP')}
        onPickNativeFolder={handlePickNativeFolder}
        onDownloadAll={handleDownloadAll}
        onExportZip={handleExportZip}
        onExportMtz={handleExportMtz}
      />

      <div className="workspace-tabs-wrap">
        <LiquidGlassTabs<AppTab>
          ariaLabel="Разделы приложения"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: 'studio',
              label: 'Студия',
              icon: (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="8" height="8" rx="2.2" />
                  <rect x="13" y="3" width="8" height="8" rx="2.2" />
                  <rect x="3" y="13" width="8" height="8" rx="2.2" />
                  <circle cx="17" cy="17" r="4" />
                </svg>
              ),
            },
            {
              value: 'mtz',
              label: 'MTZ',
              icon: (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3 3 8l9 5 9-5-9-5Z" />
                  <path d="m3 12.5 9 5 9-5" />
                  <path d="m3 17 9 5 9-5" />
                </svg>
              ),
            },
            {
              value: 'settings',
              label: 'Настройки',
              icon: (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="7" x2="20" y2="7" />
                  <circle cx="9" cy="7" r="2.2" fill="currentColor" stroke="none" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <circle cx="15" cy="12" r="2.2" fill="currentColor" stroke="none" />
                  <line x1="4" y1="17" x2="20" y2="17" />
                  <circle cx="11" cy="17" r="2.2" fill="currentColor" stroke="none" />
                </svg>
              ),
            },
          ]}
        />
        <div className="workspace-tab-meta">
          {items.length > 0 ? `Иконок: ${items.length}` : 'Нет иконок'}
        </div>
      </div>

      <div key={activeTab} className="liquid-view-stage">
      {activeTab !== 'studio' ? (
        <SettingsPanel
          section={activeTab}
          uiPrefs={uiPrefs}
          onUpdateUiPrefs={updateUiPrefs}
          onPickMtzFolder={handlePickMtzFolder}
          onClearMtzFolder={handleClearMtzFolder}
          onExportMtzNow={handleExportMtz}
          wallpaperUrl={wallpaperUrl}
          onUploadWallpaper={handleUploadWallpaper}
          onClearWallpaper={handleClearWallpaper}
          mtzWallpaperUrl={mtzWallpaperUrl}
          mtzWallpaperName={mtzWallpaperName}
          onUploadMtzWallpaper={handleUploadMtzWallpaper}
          onClearMtzWallpaper={handleClearMtzWallpaper}
          onOpenWallpaperMatch={() => setWallpaperMatchOpen(true)}
          onOpenPresetTransfer={() => setPresetTransferOpen(true)}
          hasIcons={items.length > 0}
          iconCount={items.length}
          excludedCount={items.filter((x) => x.excluded).length}
          statusText={statusText}
          onOpenDesktopPreview={() => setDesktopPreviewOpen(true)}
          onExportProjectBackup={handleExportProjectBackup}
          onImportProjectBackup={handleImportProjectBackup}
          paletteBgHex={bgHex}
          paletteFgHex={fgHex}
          paletteInvert={polarity === 'invert'}
          studioGlowEnabled={glowEnabled && (glowIntensity > 0 || glowCenterFill > 0)}
          sampledMtzColors={sampledMtzColors}
        />
      ) : (
        <main>
          <SidebarControls
            uiPrefs={uiPrefs}
            isLightActive={isLightActive}
            onUpdateUiPrefs={updateUiPrefs}
            bgHex={bgHex}
            fgHex={fgHex}
            bgText={bgText}
            fgText={fgText}
            onBgPickerChange={handleBgPickerChange}
            onFgPickerChange={handleFgPickerChange}
            onBgTextChange={handleBgTextChange}
            onFgTextChange={handleFgTextChange}
            glowEnabled={glowEnabled}
            onGlowEnabledChange={handleGlowEnabledChange}
            glowColorHex={glowColorHex}
            glowColorText={glowColorText}
            onGlowColorPickerChange={handleGlowColorPickerChange}
            onGlowColorTextChange={handleGlowColorTextChange}
            glowPosition={glowPosition}
            onGlowPositionChange={handleGlowPositionChange}
            glowIntensity={glowIntensity}
            onGlowIntensityChange={handleGlowIntensityChange}
            glowRadius={glowRadius}
            onGlowRadiusChange={handleGlowRadiusChange}
            symbolGlow={symbolGlow}
            onSymbolGlowChange={handleSymbolGlowChange}
            rimGlow={rimGlow}
            onRimGlowChange={handleRimGlowChange}
            glowUseSecondColor={glowUseSecondColor}
            onGlowUseSecondColorChange={handleGlowUseSecondColorChange}
            glowSecondColorHex={glowSecondColorHex}
            glowSecondColorText={glowSecondColorText}
            onGlowSecondColorPickerChange={handleGlowSecondColorPickerChange}
            onGlowSecondColorTextChange={handleGlowSecondColorTextChange}
            glowSoftness={glowSoftness}
            onGlowSoftnessChange={handleGlowSoftnessChange}
            glowCenterFill={glowCenterFill}
            onGlowCenterFillChange={handleGlowCenterFillChange}
            glowOffsetX={glowOffsetX}
            onGlowOffsetXChange={handleGlowOffsetXChange}
            glowOffsetY={glowOffsetY}
            onGlowOffsetYChange={handleGlowOffsetYChange}
            glowRimThickness={glowRimThickness}
            onGlowRimThicknessChange={handleGlowRimThicknessChange}
            glowCoreBoost={glowCoreBoost}
            onGlowCoreBoostChange={handleGlowCoreBoostChange}
            glowBlend={glowBlend}
            onGlowBlendChange={handleGlowBlendChange}
            onResetGlowAdvanced={handleResetGlowAdvanced}
            onApplyPreset={handleApplyPreset}
            onSwapColors={handleSwapColors}
            onRecolorNow={handleRecolorNow}
            mode={mode}
            onModeChange={handleModeChange}
            polarity={polarity}
            onPolarityChange={handlePolarityChange}
            shadow={shadow}
            onShadowChange={handleShadowChange}
            onLoadDemo={handleLoadDemo}
            onDropFiles={(dropped) => handleFilesSelected(dropped, false)}
            statusText={statusText}
            previewItem={previewItem}
            previewIndex={safePreviewIndex}
            iconCount={items.length}
            liveSpec={liveSpec}
            hasUnappliedChanges={hasUnappliedChanges}
            onPreviewPrev={() => {
              if (!items.length) return;
              setPreviewIndex((i) => (i - 1 + items.length) % items.length);
            }}
            onPreviewNext={() => {
              if (!items.length) return;
              setPreviewIndex((i) => (i + 1) % items.length);
            }}
            onOpenWallpaperMatch={() => setWallpaperMatchOpen(true)}
            onOpenPresetTransfer={() => setPresetTransferOpen(true)}
            canUndo={historyState.index > 0}
            canRedo={historyState.index < historyState.entries.length - 1}
            onUndo={handleUndo}
            onRedo={handleRedo}
            symbolScale={symbolScale}
            onSymbolScaleChange={setSymbolScale}
            outlineWidth={outlineWidth}
            onOutlineWidthChange={setOutlineWidth}
            outlineColorHex={outlineColorHex}
            onOutlineColorChange={setOutlineColorHex}
            shadowBlur={shadowBlur}
            onShadowBlurChange={setShadowBlur}
            shadowOpacity={shadowOpacity}
            onShadowOpacityChange={setShadowOpacity}
            onResetEffects={handleResetEffects}
            savedPresets={savedPresets}
            onSaveUserPreset={handleSaveUserPreset}
            onApplyUserPreset={handleApplyUserPreset}
            onDeleteUserPreset={handleDeleteUserPreset}
            autoCrop={autoCrop}
            onAutoCropChange={setAutoCrop}
            onGenerateHarmony={handleGenerateHarmony}
            onOpenPaletteCompare={() => setPaletteCompareOpen(true)}
          />

          <IconGridPanel
            items={items}
            renderSeq={renderSeq}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            shape={uiPrefs.shape}
            onShapeChange={(shape: IconShape) => updateUiPrefs({ shape })}
            gridClass={gridClass}
            onGridClassChange={setGridClass}
            onClearAll={handleClearAll}
            onDeleteById={handleDeleteById}
            onVisibleIdsRef={visibleIdsRef}
            onEnsureItemRecolored={ensureItemRecolored}
            onOpenCompare={(id) => {
              const target = itemsRef.current.find((x) => x.id === id);
              if (target) ensureItemRecolored(target);
              setSelectedId(id);
            }}
            onOpenBatchPhoto={() => {
              const spec = latestSpecRef.current ?? buildSpec();
              latestSpecRef.current = spec;
              // Ensure preview icons are up to date before opening modal
              const sample = itemsRef.current.slice(0, 6);
              for (let i = 0; i < sample.length; i++) {
                recolorItemPixels(sample[i], spec);
              }
              setBatchPhotoOpen(true);
            }}
            onOpenDesktopPreview={() => setDesktopPreviewOpen(true)}
            onOpenIconGenerator={() => setIconGeneratorOpen(true)}
            onBulkRecolor={handleBulkRecolor}
            onBulkSetExcluded={handleBulkSetExcluded}
            onBulkReset={handleBulkReset}
            onBulkDelete={handleBulkDelete}
          />
        </main>
      )}
      </div>

      <CompareModal
        item={selectedItem}
        gridClass={gridClass}
        renderSeq={renderSeq}
        onClose={() => setSelectedId(null)}
        onDelete={handleDeleteById}
        onDownload={handleDownloadSingle}
        onApplyCustomImage={handleApplyCustomImage}
        onResetIcon={handleResetIcon}
        onToggleExcluded={handleToggleExcluded}
      />

      <DesktopPreviewModal
        open={desktopPreviewOpen}
        items={items}
        shape={uiPrefs.shape}
        wallpaperUrl={wallpaperUrl}
        themeTitle={uiPrefs.mtzExport.themeTitle}
        bgHex={bgHex}
        fgHex={fgHex}
        onClose={() => setDesktopPreviewOpen(false)}
      />

      <IconGeneratorModal
        open={iconGeneratorOpen}
        shape={uiPrefs.shape}
        liveSpec={liveSpec}
        onAddGenerated={handleAddGeneratedIcons}
        onClose={() => setIconGeneratorOpen(false)}
      />

      <PaletteCompareModal
        open={paletteCompareOpen}
        previewItem={previewItem}
        shape={uiPrefs.shape}
        currentSpec={liveSpec}
        currentBgHex={bgHex}
        currentFgHex={fgHex}
        currentGlowHex={glowColorHex}
        onApplyPalette={(preset) => {
          handleApplyPreset(preset, false);
          setStatusText(`Применена палитра: ${preset.label}`);
        }}
        onClose={() => setPaletteCompareOpen(false)}
      />

      <BatchPhotoModal
        open={batchPhotoOpen}
        items={items}
        gridClass={gridClass}
        img={batchPhotoImg}
        fileName={batchPhotoFileName}
        opts={batchPhotoOpts}
        hasAnyBackup={hasAnyBackup}
        onPickFile={handlePickBatchPhoto}
        onClearDraft={handleClearBatchPhoto}
        onOptsChange={setBatchPhotoOpts}
        onApplyAll={handleApplyBatchPhoto}
        onResetAll={handleResetAllIcons}
        onClose={() => setBatchPhotoOpen(false)}
      />

      <WallpaperPaletteModal
        open={wallpaperMatchOpen}
        appWallpaperUrl={wallpaperUrl}
        previewItem={previewItem}
        totalIcons={items.length}
        shape={uiPrefs.shape}
        gridClass={gridClass}
        mode={mode}
        polarity={polarity}
        shadow={shadow}
        onApplyPresetToPreview={(preset) => handleApplyPreset(preset, false)}
        onApplyPresetToAll={(preset) => {
          handleApplyPreset(preset, true);
          setActiveTab('studio');
        }}
        onSetAsAppWallpaper={handleUploadWallpaper}
        onClose={() => setWallpaperMatchOpen(false)}
      />

      <PresetTransferModal
        open={presetTransferOpen}
        currentPayload={{
          format: PRESET_TRANSFER_FORMAT,
          version: PRESET_TRANSFER_VERSION,
          bg: normalizeHex(bgHex) || bgHex,
          fg: normalizeHex(fgHex) || fgHex,
          mode,
          polarity,
          shadow,
          glow: {
            enabled: glowEnabled,
            color: normalizeHex(glowColorHex) || glowColorHex,
            position: glowPosition,
            intensity: glowIntensity,
            radius: glowRadius,
            symbolGlow,
            rimGlow,
            useSecondColor: glowUseSecondColor,
            secondColor: normalizeHex(glowSecondColorHex) || glowSecondColorHex,
            softness: glowSoftness,
            centerFill: glowCenterFill,
            offsetX: glowOffsetX,
            offsetY: glowOffsetY,
            rimThickness: glowRimThickness,
            coreBoost: glowCoreBoost,
            blend: glowBlend,
          },
        }}
        totalIcons={items.length}
        onImportToPreview={(payload) => handleImportTransferPayload(payload, false)}
        onImportToAll={(payload) => handleImportTransferPayload(payload, true)}
        onClose={() => setPresetTransferOpen(false)}
      />
    </>
  );
}

export default App;
