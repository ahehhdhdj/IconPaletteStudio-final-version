import { useCallback, useEffect, useRef, useState } from 'react';
import type JSZip from 'jszip';
import { BatchPhotoModal } from './components/BatchPhotoModal';
import { CompareModal } from './components/CompareModal';
import { Header } from './components/Header';
import { IconGridPanel } from './components/IconGridPanel';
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
  ShadowMode,
  ThemeMode,
  UiPrefs,
} from './types/icon';
import {
  buildHonorThemeArchive,
  buildMtzArchive,
  buildZipArchive,
  extractImagesFromFileList,
  loadHonorTemplateArchive,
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
    themeTitle: '',
    themeAuthor: '',
    themeDesigner: '',
    wallpaperTarget: 'none',
  },
  honorExport: {
    format: 'hnt',
    fileName: 'recolored_theme.hnt',
    overwrite: true,
    includeTemplateLayers: true,
    themeTitle: '',
    themeAuthor: '',
    themeDesigner: '',
    wallpaperTarget: 'none',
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
        },
        honorExport: {
          ...DEFAULT_UI_PREFS.honorExport,
          ...(parsed.honorExport || {}),
          format:
            parsed.honorExport?.format === 'hwt' ||
            (!parsed.honorExport && parsed.mtzExport?.honorFormat === 'hwt')
              ? 'hwt'
              : 'hnt',
          includeTemplateLayers:
            parsed.honorExport?.includeTemplateLayers ??
            parsed.mtzExport?.honorTemplateLayers ??
            true,
          themeTitle: parsed.honorExport?.themeTitle ?? parsed.mtzExport?.themeTitle ?? '',
          themeAuthor: parsed.honorExport?.themeAuthor ?? parsed.mtzExport?.themeAuthor ?? '',
          themeDesigner:
            parsed.honorExport?.themeDesigner ?? parsed.mtzExport?.themeDesigner ?? '',
          wallpaperTarget:
            parsed.honorExport?.wallpaperTarget ?? parsed.mtzExport?.wallpaperTarget ?? 'none',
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

  const [honorWallpaperUrl, setHonorWallpaperUrl] = useState<string | null>(null);
  const [honorWallpaperName, setHonorWallpaperName] = useState('');
  const honorWallpaperUrlRef = useRef<string | null>(null);
  const honorWallpaperBlobRef = useRef<Blob | null>(null);

  const honorTemplateZipRef = useRef<JSZip | null>(null);
  const honorTemplateInnerIconsZipRef = useRef<JSZip | null>(null);
  const honorTemplateIconsEntryPathRef = useRef<string | null>(null);
  const [honorTemplateName, setHonorTemplateName] = useState('');
  const [honorTemplateCount, setHonorTemplateCount] = useState(0);

  const [batchPhotoOpen, setBatchPhotoOpen] = useState(false);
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
      if (honorWallpaperUrlRef.current) {
        URL.revokeObjectURL(honorWallpaperUrlRef.current);
        honorWallpaperUrlRef.current = null;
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
    ]
  );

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

  const handleFilesSelected = useCallback(
    async (files: File[], galleryOnly = false) => {
      if (!files.length) return;
      const t0 = performance.now();
      setStatusText(galleryOnly ? 'Загрузка из галереи...' : 'Обработка файлов...');

      const extracted = await extractImagesFromFileList(files, galleryOnly);
      if (extracted.mtzTemplateZip) {
        const honorFile = files.find((f) => /\.(hwt|hnt)$/i.test(f.name || ''));
        if (honorFile) {
          honorTemplateZipRef.current = extracted.mtzTemplateZip;
          honorTemplateInnerIconsZipRef.current = extracted.mtzInnerIconsZip;
          honorTemplateIconsEntryPathRef.current = extracted.mtzIconsEntryPath;
          setHonorTemplateName(honorFile.name);
          setHonorTemplateCount(
            Object.values(extracted.mtzTemplateZip.files).filter((entry) => !entry.dir).length
          );
        } else {
          mtzTemplateZipRef.current = extracted.mtzTemplateZip;
          mtzInnerIconsZipRef.current = extracted.mtzInnerIconsZip;
          mtzIconsEntryPathRef.current = extracted.mtzIconsEntryPath;
        }
      }

      const nextList = [...itemsRef.current];
      let addedCount = 0;

      for (const task of extracted.dedupedTasks) {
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
    const exp = await getExportData(item);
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
            const exp = await getExportData(item);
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
          const exp = await getExportData(item);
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
    if (current.length === 1) {
      const exp = await getExportData(current[0]);
      await deliverFile(exp.fileName, exp.mime, exp.blob);
      setStatusText(`Скачана иконка: ${exp.fileName}`);
      return;
    }

    setStatusText(`Упаковка всех иконок (${current.length}) в один архив...`);
    const zipBlob = await buildZipArchive(current);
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
    const blob = await buildZipArchive(current);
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
      if (current.length) {
        ensureAllItemsRecolored(current);
      }
      const paletteSpec = current.length ? latestSpecRef.current ?? buildSpec() : buildSpec();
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

  const handleExportHonor = async () => {
    const current = itemsRef.current;
    const format = uiPrefs.honorExport.format === 'hwt' ? 'hwt' : 'hnt';
    const includeTemplateLayers = uiPrefs.honorExport.includeTemplateLayers !== false;
    if (!current.length && !includeTemplateLayers) {
      setStatusText('Сначала загрузите иконки или включите слои оформления Honor');
      return;
    }
    try {
      setStatusText(`Сборка темы Honor (.${format})...`);
      if (current.length) {
        ensureAllItemsRecolored(current);
      }
      const paletteSpec = current.length ? latestSpecRef.current ?? buildSpec() : buildSpec();
      const wpTarget = uiPrefs.honorExport.wallpaperTarget ?? 'none';
      const wpBlob =
        wpTarget !== 'none'
          ? honorWallpaperBlobRef.current ?? (await loadWallpaperBlob())
          : null;
      const blob = await buildHonorThemeArchive(current, {
        format,
        themeTitle: uiPrefs.honorExport.themeTitle,
        themeAuthor: uiPrefs.honorExport.themeAuthor,
        themeDesigner: uiPrefs.honorExport.themeDesigner,
        wallpaperBlob: wpBlob,
        wallpaperTarget: wpTarget,
        includeTemplateLayers,
        paletteSpec,
        iconShape: uiPrefs.shape,
        templateZip: honorTemplateZipRef.current,
        templateInnerIconsZip: honorTemplateInnerIconsZipRef.current,
        templateIconsEntryPath: honorTemplateIconsEntryPathRef.current,
      });
      const baseName = (uiPrefs.honorExport.fileName || 'recolored_theme')
        .replace(/[\\/:*?"<>|]/g, '_')
        .trim()
        .replace(/\.(hnt|hwt|mtz)$/i, '');
      const fileName = `${baseName || 'recolored_theme'}.${format}`;
      const authorLabel = (uiPrefs.honorExport.themeAuthor || '').trim();
      const wpIncluded = Boolean(wpBlob && wpTarget !== 'none');
      const details = [
        `${current.length} иконок`,
        honorTemplateZipRef.current ? 'по шаблону' : 'базовый + preview/',
        includeTemplateLayers ? 'слои: фон+маска+рамка' : null,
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
          uiPrefs.honorExport.overwrite
        );
        setStatusText(
          `Honor .${format} сохранён: ${uiPrefs.mtzExport.folderName}/${saved.fileName} (${details})`
        );
        return;
      }
      if (webMtzDirHandleRef.current) {
        const savedName = await writeBlobToWebDirectory(
          webMtzDirHandleRef.current,
          fileName,
          blob,
          uiPrefs.honorExport.overwrite
        );
        setStatusText(
          `Honor .${format} сохранён: ${uiPrefs.mtzExport.folderName || webMtzDirHandleRef.current.name}/${savedName} (${details})`
        );
        return;
      }
      await deliverFile(fileName, 'application/octet-stream', blob);
      setStatusText(`Honor .${format} готов (${details})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusText(`Ошибка сборки Honor .${format}: ${msg}`);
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

  const handleUploadHonorWallpaper = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setStatusText('Выберите изображение для обоев Honor');
      return;
    }
    if (honorWallpaperUrlRef.current) {
      URL.revokeObjectURL(honorWallpaperUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    honorWallpaperUrlRef.current = nextUrl;
    honorWallpaperBlobRef.current = file;
    setHonorWallpaperUrl(nextUrl);
    setHonorWallpaperName(file.name);
    setUiPrefs((prev) => ({
      ...prev,
      honorExport: {
        ...prev.honorExport,
        wallpaperTarget:
          !prev.honorExport.wallpaperTarget || prev.honorExport.wallpaperTarget === 'none'
            ? 'both'
            : prev.honorExport.wallpaperTarget,
      },
    }));
    setStatusText(`Обои для Honor выбраны: ${file.name}`);
  }, []);

  const handleClearHonorWallpaper = useCallback(() => {
    if (honorWallpaperUrlRef.current) {
      URL.revokeObjectURL(honorWallpaperUrlRef.current);
      honorWallpaperUrlRef.current = null;
    }
    honorWallpaperBlobRef.current = null;
    setHonorWallpaperUrl(null);
    setHonorWallpaperName('');
    setStatusText('Для Honor будут использоваться обои приложения');
  }, []);

  const handleUploadHonorTemplate = useCallback(async (file: File) => {
    try {
      const loaded = await loadHonorTemplateArchive(file);
      honorTemplateZipRef.current = loaded.zip;
      honorTemplateInnerIconsZipRef.current = loaded.innerIconsZip;
      honorTemplateIconsEntryPathRef.current = loaded.iconsEntryPath;
      setHonorTemplateName(file.name);
      setHonorTemplateCount(loaded.fileCount);
      if (/\.hwt$/i.test(file.name)) {
        setUiPrefs((prev) => ({
          ...prev,
          honorExport: {
            ...prev.honorExport,
            format: 'hwt',
          },
        }));
      } else if (/\.hnt$/i.test(file.name)) {
        setUiPrefs((prev) => ({
          ...prev,
          honorExport: {
            ...prev.honorExport,
            format: 'hnt',
          },
        }));
      }
      setStatusText(`Шаблон Honor загружен: ${file.name} (${loaded.fileCount} файлов)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusText(`Ошибка чтения шаблона Honor: ${msg}`);
    }
  }, []);

  const handleClearHonorTemplate = useCallback(() => {
    honorTemplateZipRef.current = null;
    honorTemplateInnerIconsZipRef.current = null;
    honorTemplateIconsEntryPathRef.current = null;
    setHonorTemplateName('');
    setHonorTemplateCount(0);
    setStatusText('Шаблон Honor сброшен (будет собран базовый архив с preview/)');
  }, []);

  const handleCopyMtzToHonor = useCallback(() => {
    setUiPrefs((prev) => ({
      ...prev,
      honorExport: {
        ...prev.honorExport,
        themeTitle: prev.mtzExport.themeTitle || '',
        themeAuthor: prev.mtzExport.themeAuthor || '',
        themeDesigner: prev.mtzExport.themeDesigner || '',
        wallpaperTarget: prev.mtzExport.wallpaperTarget ?? 'none',
      },
    }));
    if (mtzWallpaperBlobRef.current) {
      if (honorWallpaperUrlRef.current) {
        URL.revokeObjectURL(honorWallpaperUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(mtzWallpaperBlobRef.current);
      honorWallpaperUrlRef.current = nextUrl;
      honorWallpaperBlobRef.current = mtzWallpaperBlobRef.current;
      setHonorWallpaperUrl(nextUrl);
      setHonorWallpaperName(mtzWallpaperName);
    }
    setStatusText('Название, автор, дизайнер и обои скопированы из MTZ в Honor');
  }, [mtzWallpaperName]);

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
      const spec = latestSpecRef.current ?? buildSpec();
      latestSpecRef.current = spec;
      recolorItemPixels(item, spec, true);
      setRenderSeq((s) => s + 1);
      setStatusText(`Восстановлен оригинал: ${item.name}`);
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
        <div className="workspace-tabs" role="tablist" aria-label="Разделы приложения">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'studio'}
            className={`workspace-tab${activeTab === 'studio' ? ' active' : ''}`}
            onClick={() => setActiveTab('studio')}
          >
            Студия
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mtz'}
            className={`workspace-tab${activeTab === 'mtz' ? ' active' : ''}`}
            onClick={() => setActiveTab('mtz')}
          >
            MTZ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'honor'}
            className={`workspace-tab${activeTab === 'honor' ? ' active' : ''}`}
            onClick={() => setActiveTab('honor')}
          >
            Honor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'settings'}
            className={`workspace-tab${activeTab === 'settings' ? ' active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            Настройки
          </button>
        </div>
        <div className="workspace-tab-meta">
          {items.length > 0 ? `Иконок: ${items.length}` : 'Нет иконок'}
        </div>
      </div>

      {activeTab !== 'studio' ? (
        <SettingsPanel
          section={activeTab}
          uiPrefs={uiPrefs}
          onUpdateUiPrefs={updateUiPrefs}
          onPickMtzFolder={handlePickMtzFolder}
          onClearMtzFolder={handleClearMtzFolder}
          onExportMtzNow={handleExportMtz}
          onExportHonorNow={handleExportHonor}
          onCopyMtzToHonor={handleCopyMtzToHonor}
          wallpaperUrl={wallpaperUrl}
          onUploadWallpaper={handleUploadWallpaper}
          onClearWallpaper={handleClearWallpaper}
          mtzWallpaperUrl={mtzWallpaperUrl}
          mtzWallpaperName={mtzWallpaperName}
          onUploadMtzWallpaper={handleUploadMtzWallpaper}
          onClearMtzWallpaper={handleClearMtzWallpaper}
          honorWallpaperUrl={honorWallpaperUrl}
          honorWallpaperName={honorWallpaperName}
          onUploadHonorWallpaper={handleUploadHonorWallpaper}
          onClearHonorWallpaper={handleClearHonorWallpaper}
          honorTemplateName={honorTemplateName}
          honorTemplateCount={honorTemplateCount}
          onUploadHonorTemplate={handleUploadHonorTemplate}
          onClearHonorTemplate={handleClearHonorTemplate}
          onOpenWallpaperMatch={() => setWallpaperMatchOpen(true)}
          onOpenPresetTransfer={() => setPresetTransferOpen(true)}
          hasIcons={items.length > 0}
          iconCount={items.length}
          statusText={statusText}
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
          />
        </main>
      )}

      <CompareModal
        item={selectedItem}
        gridClass={gridClass}
        renderSeq={renderSeq}
        onClose={() => setSelectedId(null)}
        onDelete={handleDeleteById}
        onDownload={handleDownloadSingle}
        onApplyCustomImage={handleApplyCustomImage}
        onResetIcon={handleResetIcon}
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
