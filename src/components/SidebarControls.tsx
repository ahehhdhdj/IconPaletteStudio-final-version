import React, { useEffect, useRef, useState } from 'react';
import type {
  GlowBlendMode,
  GlowPosition,
  IconItem,
  PaletteSpec,
  PolarityMode,
  PresetPalette,
  RecolorMode,
  SavedUserPreset,
  ShadowMode,
  UiPrefs,
} from '../types/icon';
import { getContrastRatio, suggestContrastFix } from '../utils/contrastAndPresets';
import { normalizeHex } from '../utils/recolorEngine';
import { initScrollGuard, isScrollActiveOrFast } from '../utils/scrollGuard';
import { QUICK_THEMES } from '../utils/themePresets';
import type { HarmonyKind } from '../utils/studioTools';
import { LiveIconPreview } from './LiveIconPreview';

const ACCENT_OPTIONS = ['#4f6280', '#3b7365', '#8c3b4c', '#8a6b43'];

const PRESETS: PresetPalette[] = [
  {
    label: 'Синий неон (фото)',
    bg: '#070d29',
    fg: '#eef4ff',
    glow: {
      enabled: true,
      color: '#265cff',
      position: 'bottom',
      intensity: 88,
      radius: 85,
      symbolGlow: 20,
      rimGlow: 18,
    },
  },
  {
    label: 'Фиолет неон',
    bg: '#110829',
    fg: '#f3ecff',
    glow: {
      enabled: true,
      color: '#8b5cf6',
      position: 'bottom',
      intensity: 88,
      radius: 85,
      symbolGlow: 20,
      rimGlow: 18,
    },
  },
  {
    label: 'По бокам (дуэт)',
    bg: '#090d1e',
    fg: '#f0f7ff',
    glow: {
      enabled: true,
      color: '#2563eb',
      useSecondColor: true,
      secondColor: '#06b6d4',
      position: 'sides',
      intensity: 85,
      radius: 90,
      symbolGlow: 16,
      rimGlow: 22,
      softness: 70,
      blend: 'screen',
      rimThickness: 32,
      coreBoost: 45,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Углы (розовый + фиолет)',
    bg: '#140b1d',
    fg: '#faf2ff',
    glow: {
      enabled: true,
      color: '#8b5cf6',
      useSecondColor: true,
      secondColor: '#ec4899',
      position: 'corners',
      intensity: 80,
      radius: 95,
      symbolGlow: 18,
      rimGlow: 16,
      softness: 74,
      blend: 'screen',
      rimThickness: 34,
      coreBoost: 40,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Кибер (циан + роза)',
    bg: '#080a16',
    fg: '#f2f7ff',
    glow: {
      enabled: true,
      color: '#06b6d4',
      useSecondColor: true,
      secondColor: '#f43f5e',
      position: 'sides',
      intensity: 82,
      radius: 92,
      symbolGlow: 20,
      rimGlow: 24,
      softness: 68,
      blend: 'add',
      rimThickness: 30,
      coreBoost: 45,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Закат (янтарь + роза)',
    bg: '#160b10',
    fg: '#fff3eb',
    glow: {
      enabled: true,
      color: '#f59e0b',
      useSecondColor: true,
      secondColor: '#e11d48',
      position: 'top-bottom',
      intensity: 86,
      radius: 96,
      symbolGlow: 18,
      rimGlow: 20,
      softness: 76,
      blend: 'screen',
      rimThickness: 34,
      coreBoost: 48,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Аврора (мята + индиго)',
    bg: '#081314',
    fg: '#ecfffb',
    glow: {
      enabled: true,
      color: '#10b981',
      useSecondColor: true,
      secondColor: '#6366f1',
      position: 'corners',
      intensity: 82,
      radius: 100,
      symbolGlow: 18,
      rimGlow: 18,
      softness: 80,
      blend: 'screen',
      rimThickness: 36,
      coreBoost: 38,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Лёд и пламя',
    bg: '#0c0e14',
    fg: '#f6f8fc',
    glow: {
      enabled: true,
      color: '#38bdf8',
      useSecondColor: true,
      secondColor: '#f97316',
      position: 'sides',
      intensity: 88,
      radius: 90,
      symbolGlow: 16,
      rimGlow: 22,
      softness: 70,
      blend: 'screen',
      rimThickness: 32,
      coreBoost: 46,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Нефрит + лайм',
    bg: '#07140f',
    fg: '#f0fdf4',
    glow: {
      enabled: true,
      color: '#059669',
      useSecondColor: true,
      secondColor: '#a3e635',
      position: 'bottom',
      intensity: 86,
      radius: 92,
      symbolGlow: 20,
      rimGlow: 18,
      softness: 72,
      blend: 'screen',
      rimThickness: 32,
      coreBoost: 42,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Рамка (синий + фиолет)',
    bg: '#090915',
    fg: '#f1f3ff',
    glow: {
      enabled: true,
      color: '#3b82f6',
      useSecondColor: true,
      secondColor: '#a855f7',
      position: 'rim',
      intensity: 78,
      radius: 98,
      symbolGlow: 14,
      rimGlow: 42,
      softness: 68,
      blend: 'screen',
      rimThickness: 40,
      coreBoost: 36,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Рубин + золото',
    bg: '#160809',
    fg: '#fff8ec',
    glow: {
      enabled: true,
      color: '#dc2626',
      useSecondColor: true,
      secondColor: '#eab308',
      position: 'top-bottom',
      intensity: 84,
      radius: 94,
      symbolGlow: 16,
      rimGlow: 22,
      softness: 74,
      blend: 'screen',
      rimThickness: 30,
      coreBoost: 44,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Лаванда + персик',
    bg: '#120e1a',
    fg: '#faf5ff',
    glow: {
      enabled: true,
      color: '#a78bfa',
      useSecondColor: true,
      secondColor: '#fb923c',
      position: 'corners',
      intensity: 78,
      radius: 105,
      symbolGlow: 15,
      rimGlow: 16,
      softness: 82,
      blend: 'normal',
      rimThickness: 36,
      coreBoost: 30,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Океан (градиент)',
    bg: '#060f1d',
    fg: '#eef8ff',
    glow: {
      enabled: true,
      color: '#0ea5e9',
      useSecondColor: true,
      secondColor: '#1d4ed8',
      position: 'bottom',
      intensity: 90,
      radius: 94,
      symbolGlow: 20,
      rimGlow: 20,
      softness: 76,
      blend: 'screen',
      rimThickness: 34,
      coreBoost: 46,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Светлый опал',
    bg: '#eef2f8',
    fg: '#1e2436',
    glow: {
      enabled: true,
      color: '#38bdf8',
      useSecondColor: true,
      secondColor: '#f472b6',
      position: 'sides',
      intensity: 56,
      radius: 102,
      symbolGlow: 10,
      rimGlow: 20,
      softness: 82,
      blend: 'normal',
      rimThickness: 36,
      coreBoost: 10,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    label: 'Фиолет + Лаванда',
    bg: '#463371',
    fg: '#cebdfb',
  },
  {
    label: 'Тёмно-синий + Сирень',
    bg: '#181a76',
    fg: '#9ea7f5',
  },
  {
    label: 'Изумруд + Мята',
    bg: '#152a26',
    fg: '#9ef0dc',
  },
  {
    label: 'Бордо + Розовый',
    bg: '#3b1628',
    fg: '#ffb3d1',
  },
];

function presetSwatchBackground(p: PresetPalette): string {
  const g = p.glow;
  if (!g?.enabled) {
    return `linear-gradient(135deg, ${p.bg} 50%, ${p.fg} 50%)`;
  }
  if (g.useSecondColor && g.secondColor) {
    if (g.position === 'top-bottom') {
      return `linear-gradient(180deg, ${g.color} 0%, ${p.bg} 50%, ${g.secondColor} 100%)`;
    }
    if (g.position === 'corners') {
      return `linear-gradient(135deg, ${g.color} 0%, ${p.bg} 48%, ${g.secondColor} 100%)`;
    }
    if (g.position === 'rim') {
      return `radial-gradient(circle, ${p.bg} 34%, transparent 72%), linear-gradient(90deg, ${g.color}, ${g.secondColor})`;
    }
    return `linear-gradient(90deg, ${g.color} 0%, ${p.bg} 48%, ${g.secondColor} 100%)`;
  }
  return `radial-gradient(circle at 50% 85%, ${g.color} 0%, ${p.bg} 72%), ${p.fg}`;
}

const QUICK_GLOW_POSITIONS: Array<{ id: GlowPosition; label: string }> = [
  { id: 'bottom', label: 'Снизу' },
  { id: 'top', label: 'Сверху' },
  { id: 'sides', label: 'Бока' },
  { id: 'rim', label: 'Рамка' },
];

interface SidebarControlsProps {
  uiPrefs: UiPrefs;
  isLightActive: boolean;
  onUpdateUiPrefs: (patch: Partial<UiPrefs>) => void;
  bgHex: string;
  fgHex: string;
  bgText: string;
  fgText: string;
  onBgPickerChange: (hex: string) => void;
  onFgPickerChange: (hex: string) => void;
  onBgTextChange: (text: string) => void;
  onFgTextChange: (text: string) => void;
  glowEnabled: boolean;
  onGlowEnabledChange: (enabled: boolean) => void;
  glowColorHex: string;
  glowColorText: string;
  onGlowColorPickerChange: (hex: string) => void;
  onGlowColorTextChange: (text: string) => void;
  glowPosition: GlowPosition;
  onGlowPositionChange: (pos: GlowPosition) => void;
  glowIntensity: number;
  onGlowIntensityChange: (val: number) => void;
  glowRadius: number;
  onGlowRadiusChange: (val: number) => void;
  symbolGlow: number;
  onSymbolGlowChange: (val: number) => void;
  rimGlow: number;
  onRimGlowChange: (val: number) => void;
  glowUseSecondColor: boolean;
  onGlowUseSecondColorChange: (enabled: boolean) => void;
  glowSecondColorHex: string;
  glowSecondColorText: string;
  onGlowSecondColorPickerChange: (hex: string) => void;
  onGlowSecondColorTextChange: (text: string) => void;
  glowSoftness: number;
  onGlowSoftnessChange: (val: number) => void;
  glowCenterFill: number;
  onGlowCenterFillChange: (val: number) => void;
  glowOffsetX: number;
  onGlowOffsetXChange: (val: number) => void;
  glowOffsetY: number;
  onGlowOffsetYChange: (val: number) => void;
  glowRimThickness: number;
  onGlowRimThicknessChange: (val: number) => void;
  glowCoreBoost: number;
  onGlowCoreBoostChange: (val: number) => void;
  glowBlend: GlowBlendMode;
  onGlowBlendChange: (blend: GlowBlendMode) => void;
  onResetGlowAdvanced: () => void;
  onApplyPreset: (preset: PresetPalette) => void;
  onSwapColors: () => void;
  onRecolorNow: () => void;
  mode: RecolorMode;
  onModeChange: (mode: RecolorMode) => void;
  polarity: PolarityMode;
  onPolarityChange: (polarity: PolarityMode) => void;
  shadow: ShadowMode;
  onShadowChange: (shadow: ShadowMode) => void;
  onLoadDemo: () => void;
  onDropFiles: (files: File[]) => void;
  statusText: string;
  previewItem: IconItem | null;
  previewIndex: number;
  iconCount: number;
  liveSpec: PaletteSpec;
  hasUnappliedChanges: boolean;
  onPreviewPrev: () => void;
  onPreviewNext: () => void;
  onOpenWallpaperMatch: () => void;
  onOpenPresetTransfer: () => void;
  // New features: Undo/Redo, global effects, saved presets
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  symbolScale: number;
  onSymbolScaleChange: (val: number) => void;
  outlineWidth: number;
  onOutlineWidthChange: (val: number) => void;
  outlineColorHex: string;
  onOutlineColorChange: (hex: string) => void;
  shadowBlur: number;
  onShadowBlurChange: (val: number) => void;
  shadowOpacity: number;
  onShadowOpacityChange: (val: number) => void;
  onResetEffects: () => void;
  savedPresets: SavedUserPreset[];
  onSaveUserPreset: (name: string) => void;
  onApplyUserPreset: (preset: SavedUserPreset) => void;
  onDeleteUserPreset: (id: string) => void;
  autoCrop: boolean;
  onAutoCropChange: (val: boolean) => void;
  onGenerateHarmony: (kind: HarmonyKind) => void;
  onOpenPaletteCompare: () => void;
}

export const SidebarControls: React.FC<SidebarControlsProps> = ({
  uiPrefs,
  isLightActive,
  onUpdateUiPrefs,
  bgHex,
  fgHex,
  bgText,
  fgText,
  onBgPickerChange,
  onFgPickerChange,
  onBgTextChange,
  onFgTextChange,
  glowEnabled,
  onGlowEnabledChange,
  glowColorHex,
  glowColorText,
  onGlowColorPickerChange,
  onGlowColorTextChange,
  glowPosition,
  onGlowPositionChange,
  glowIntensity,
  onGlowIntensityChange,
  glowRadius,
  onGlowRadiusChange,
  symbolGlow,
  onSymbolGlowChange,
  rimGlow,
  onRimGlowChange,
  glowUseSecondColor,
  onGlowUseSecondColorChange,
  glowSecondColorHex,
  glowSecondColorText,
  onGlowSecondColorPickerChange,
  onGlowSecondColorTextChange,
  glowSoftness,
  onGlowSoftnessChange,
  glowCenterFill,
  onGlowCenterFillChange,
  glowOffsetX,
  onGlowOffsetXChange,
  glowOffsetY,
  onGlowOffsetYChange,
  glowRimThickness,
  onGlowRimThicknessChange,
  glowCoreBoost,
  onGlowCoreBoostChange,
  glowBlend,
  onGlowBlendChange,
  onResetGlowAdvanced,
  onApplyPreset,
  onSwapColors,
  onRecolorNow,
  mode,
  onModeChange,
  polarity,
  onPolarityChange,
  shadow,
  onShadowChange,
  onLoadDemo,
  onDropFiles,
  statusText,
  previewItem,
  previewIndex,
  iconCount,
  liveSpec,
  hasUnappliedChanges,
  onPreviewPrev,
  onPreviewNext,
  onOpenWallpaperMatch,
  onOpenPresetTransfer,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  symbolScale,
  onSymbolScaleChange,
  outlineWidth,
  onOutlineWidthChange,
  outlineColorHex,
  onOutlineColorChange,
  shadowBlur,
  onShadowBlurChange,
  shadowOpacity,
  onShadowOpacityChange,
  onResetEffects,
  savedPresets,
  onSaveUserPreset,
  onApplyUserPreset,
  onDeleteUserPreset,
  autoCrop,
  onAutoCropChange,
  onGenerateHarmony,
  onOpenPaletteCompare,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [glowAdvOpen, setGlowAdvOpen] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  const contrastRatio = getContrastRatio(bgHex, fgHex);
  const isLowContrast = contrastRatio < 3;
  const isMidContrast = contrastRatio >= 3 && contrastRatio < 4.5;

  // Invisible scroll-velocity & vertical-swipe guard against accidental touch edits
  const rangeTouchRef = useRef<{
    el: HTMLInputElement | null;
    startX: number;
    startY: number;
    initialValue: string;
    blocked: boolean;
  }>({
    el: null,
    startX: 0,
    startY: 0,
    initialValue: '',
    blocked: false,
  });

  const rangeClearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    initScrollGuard();
    return () => {
      if (rangeClearTimerRef.current !== null) {
        window.clearTimeout(rangeClearTimerRef.current);
      }
    };
  }, []);

  const handleTouchStartCapture = (e: React.TouchEvent<HTMLElement>) => {
    if (rangeClearTimerRef.current !== null) {
      window.clearTimeout(rangeClearTimerRef.current);
      rangeClearTimerRef.current = null;
    }
    const target = e.target;
    if (target instanceof HTMLInputElement && target.type === 'range') {
      const touch = e.touches[0];
      rangeTouchRef.current = {
        el: target,
        startX: touch ? touch.clientX : 0,
        startY: touch ? touch.clientY : 0,
        initialValue: target.value,
        blocked: isScrollActiveOrFast(),
      };
    }
  };

  const handleTouchMoveCapture = (e: React.TouchEvent<HTMLElement>) => {
    const st = rangeTouchRef.current;
    if (!st.el || !e.touches[0]) return;
    if (!st.blocked) {
      const dx = Math.abs(e.touches[0].clientX - st.startX);
      const dy = Math.abs(e.touches[0].clientY - st.startY);
      if (isScrollActiveOrFast() || (dy > 8 && dy > dx * 1.15)) {
        st.blocked = true;
        st.el.value = st.initialValue;
      }
    }
  };

  const handleTouchEndCapture = () => {
    if (rangeClearTimerRef.current !== null) {
      window.clearTimeout(rangeClearTimerRef.current);
      rangeClearTimerRef.current = null;
    }
    if (rangeTouchRef.current.blocked) {
      rangeClearTimerRef.current = window.setTimeout(() => {
        rangeClearTimerRef.current = null;
        rangeTouchRef.current.el = null;
        rangeTouchRef.current.blocked = false;
      }, 80);
    } else {
      rangeTouchRef.current.el = null;
      rangeTouchRef.current.blocked = false;
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLElement>) => {
    if (!isScrollActiveOrFast()) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, select, input')) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleChangeCapture = (e: React.FormEvent<HTMLElement>) => {
    const target = e.target;
    const st = rangeTouchRef.current;
    if (target instanceof HTMLInputElement && target.type === 'range') {
      if ((st.el === target && st.blocked) || isScrollActiveOrFast()) {
        if (st.el === target) {
          target.value = st.initialValue;
        }
        e.stopPropagation();
      }
      return;
    }
    if (
      (target instanceof HTMLSelectElement ||
        (target instanceof HTMLInputElement && target.type === 'color')) &&
      isScrollActiveOrFast()
    ) {
      e.stopPropagation();
    }
  };

  const sidebarQuickThemes = QUICK_THEMES.filter((t) =>
    ['amoled', 'white', 'mint', 'crimson'].includes(t.id)
  );

  return (
    <aside
      className="card"
      onTouchStartCapture={handleTouchStartCapture}
      onTouchMoveCapture={handleTouchMoveCapture}
      onTouchEndCapture={handleTouchEndCapture}
      onTouchCancelCapture={handleTouchEndCapture}
      onClickCapture={handleClickCapture}
      onChangeCapture={handleChangeCapture}
    >
      <LiveIconPreview
        sourceItem={previewItem}
        sourceIndex={previewIndex}
        totalCount={iconCount}
        shape={uiPrefs.shape}
        spec={liveSpec}
        hasUnappliedChanges={hasUnappliedChanges}
        onPrev={onPreviewPrev}
        onNext={onPreviewNext}
        onApplyAll={onRecolorNow}
      />

      <div className="ui-bar">
        <div className="ui-bar-top">
          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>Тема:</span>
          <button
            type="button"
            className={`ui-pill${isLightActive ? ' active' : ''}`}
            onClick={() => {
              const nextLight = !isLightActive;
              onUpdateUiPrefs({
                light: nextLight,
                themeMode: nextLight ? 'light' : 'dark',
              });
            }}
          >
            {isLightActive ? 'Дневная' : 'Ночная'}
          </button>
          <button
            type="button"
            className={`ui-pill${uiPrefs.compact ? ' active' : ''}`}
            onClick={() => onUpdateUiPrefs({ compact: !uiPrefs.compact })}
          >
            Компактно
          </button>
          <div className="ui-accent-row" title="Цвет акцента UI" style={{ marginLeft: 'auto' }}>
            {ACCENT_OPTIONS.map((accent) => {
              const currentAccent = isLightActive
                ? uiPrefs.themeVariants.dayAccent
                : uiPrefs.themeVariants.nightAccent;
              return (
                <button
                  key={accent}
                  type="button"
                  className={`accent-dot${currentAccent === accent ? ' active-dot' : ''}`}
                  style={{ background: accent }}
                  aria-label={`Цвет акцента ${accent}`}
                  onClick={() =>
                    onUpdateUiPrefs({
                      accent,
                      themeVariants: isLightActive
                        ? { ...uiPrefs.themeVariants, dayAccent: accent }
                        : { ...uiPrefs.themeVariants, nightAccent: accent },
                    })
                  }
                />
              );
            })}
          </div>
        </div>
        <div className="quick-theme-strip">
          {sidebarQuickThemes.map((qt) => {
            const active =
              (qt.mode === 'dark' &&
                !isLightActive &&
                uiPrefs.themeVariants.nightPreset === qt.nightPreset) ||
              (qt.mode === 'light' &&
                isLightActive &&
                uiPrefs.themeVariants.dayPreset === qt.dayPreset);
            return (
              <button
                key={qt.id}
                type="button"
                className={`ui-pill quick-theme-pill${active ? ' active' : ''}`}
                onClick={() => {
                  if (qt.mode === 'dark' && qt.nightPreset) {
                    onUpdateUiPrefs({
                      themeMode: 'dark',
                      light: false,
                      accent: qt.accent,
                      themeVariants: {
                        ...uiPrefs.themeVariants,
                        nightPreset: qt.nightPreset,
                        nightAccent: qt.accent,
                      },
                    });
                  } else if (qt.mode === 'light' && qt.dayPreset) {
                    onUpdateUiPrefs({
                      themeMode: 'light',
                      light: true,
                      accent: qt.accent,
                      themeVariants: {
                        ...uiPrefs.themeVariants,
                        dayPreset: qt.dayPreset,
                        dayAccent: qt.accent,
                      },
                    });
                  }
                }}
              >
                <span
                  className="mini-theme-dot"
                  style={{ background: qt.accent }}
                  aria-hidden="true"
                />
                {qt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`dropzone${isDragOver ? ' dragover' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files?.length) {
            onDropFiles(Array.from(e.dataTransfer.files));
          }
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
          Перетащите PNG, ZIP или MTZ сюда
        </div>
        <div className="sub">
          Или нажмите «Загрузить файлы» выше. Можно добавить демо-набор для проверки.
        </div>
        <div style={{ marginTop: 10 }}>
          <button type="button" onClick={onLoadDemo}>
            Загрузить демо-иконки
          </button>
        </div>
      </div>

      <div className="card-title-row">
        <div className="card-title" style={{ margin: 0 }}>
          Целевая палитра
        </div>
        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          <button
            type="button"
            className="ui-pill"
            style={{ padding: '5px 8px' }}
            disabled={!canUndo}
            title="Отменить (Ctrl+Z)"
            onClick={onUndo}
          >
            ↩
          </button>
          <button
            type="button"
            className="ui-pill"
            style={{ padding: '5px 8px' }}
            disabled={!canRedo}
            title="Повторить (Ctrl+Shift+Z)"
            onClick={onRedo}
          >
            ↪
          </button>
          <button
            type="button"
            className="ui-pill"
            onClick={onOpenWallpaperMatch}
          >
            Под обои
          </button>
        </div>
      </div>

      <div className={`contrast-bar${isLowContrast ? ' is-warn' : ''}`}>
        <span className="contrast-text">
          Контраст: <strong>{contrastRatio.toFixed(1)}:1</strong>{' '}
          {isLowContrast
            ? '· низкий, значок может сливаться'
            : isMidContrast
              ? '· нормальный'
              : '· отличный'}
        </span>
        {isLowContrast && (
          <button
            type="button"
            className="ui-pill"
            style={{ padding: '4px 9px', fontSize: 11 }}
            onClick={() => {
              const fixed = suggestContrastFix(bgHex, fgHex);
              onFgPickerChange(fixed);
            }}
          >
            Исправить
          </button>
        )}
      </div>

      <div className="color-box">
        <div className="color-top">
          <span>Фон квадрата иконки</span>
          <span style={{ color: 'var(--muted)', fontFamily: 'monospace' }}>
            {normalizeHex(bgHex) || bgHex}
          </span>
        </div>
        <div className="color-controls">
          <input
            type="color"
            value={bgHex}
            onChange={(e) => onBgPickerChange(e.target.value)}
            aria-label="Выбрать цвет фона квадрата иконки"
          />
          <input
            type="text"
            value={bgText}
            maxLength={7}
            onChange={(e) => onBgTextChange(e.target.value)}
            aria-label="HEX код цвета фона"
          />
        </div>
      </div>

      <div className="color-box">
        <div className="color-top">
          <span>Символ / значок внутри</span>
          <span style={{ color: 'var(--muted)', fontFamily: 'monospace' }}>
            {normalizeHex(fgHex) || fgHex}
          </span>
        </div>
        <div className="color-controls">
          <input
            type="color"
            value={fgHex}
            onChange={(e) => onFgPickerChange(e.target.value)}
            aria-label="Выбрать цвет символа"
          />
          <input
            type="text"
            value={fgText}
            maxLength={7}
            onChange={(e) => onFgTextChange(e.target.value)}
            aria-label="HEX код цвета символа"
          />
        </div>
      </div>

      <div className="color-box">
        <div className="color-top" style={{ marginBottom: 7 }}>
          <span>Подбор гармонии</span>
          <button
            type="button"
            className="ui-pill"
            onClick={onOpenPaletteCompare}
          >
            2×2 Сравнение
          </button>
        </div>
        <div className="harmony-strip">
          <button
            type="button"
            className="ui-pill"
            onClick={() => onGenerateHarmony('random')}
          >
            Случайная
          </button>
          <button
            type="button"
            className="ui-pill"
            onClick={() => onGenerateHarmony('monochrome')}
          >
            Моно
          </button>
          <button
            type="button"
            className="ui-pill"
            onClick={() => onGenerateHarmony('complementary')}
          >
            Компл.
          </button>
          <button
            type="button"
            className="ui-pill"
            onClick={() => onGenerateHarmony('analogous')}
          >
            Родств.
          </button>
          <button
            type="button"
            className="ui-pill"
            onClick={() => onGenerateHarmony('pastel')}
          >
            Пастель
          </button>
        </div>
      </div>

      <div className="color-box">
        <div className="color-top" style={{ marginBottom: glowEnabled ? 10 : 0 }}>
          <span>Свечение (Glow)</span>
          <button
            type="button"
            className={`ui-pill${glowEnabled ? ' active' : ''}`}
            onClick={() => onGlowEnabledChange(!glowEnabled)}
          >
            {glowEnabled ? 'Вкл' : 'Выкл'}
          </button>
        </div>

        {glowEnabled && (
          <>
            <div className="color-controls" style={{ marginBottom: 8 }}>
              <input
                type="color"
                value={glowColorHex}
                onChange={(e) => onGlowColorPickerChange(e.target.value)}
                aria-label="Выбрать цвет свечения"
              />
              <input
                type="text"
                value={glowColorText}
                maxLength={7}
                onChange={(e) => onGlowColorTextChange(e.target.value)}
                aria-label="HEX код цвета свечения"
              />
            </div>

            <div className="glow-quick-pos" role="group" aria-label="Быстрый выбор стороны свечения">
              {QUICK_GLOW_POSITIONS.map((qp) => (
                <button
                  key={qp.id}
                  type="button"
                  className={`ui-pill${glowPosition === qp.id ? ' active' : ''}`}
                  onClick={() => onGlowPositionChange(qp.id)}
                >
                  {qp.label}
                </button>
              ))}
            </div>

            <select
              value={glowPosition}
              onChange={(e) => onGlowPositionChange(e.target.value as GlowPosition)}
              aria-label="Позиция свечения"
            >
              <option value="bottom">Снизу вверх (как на фото)</option>
              <option value="top">Сверху вниз</option>
              <option value="sides">По бокам (слева и справа)</option>
              <option value="left">Слева направо</option>
              <option value="right">Справа налево</option>
              <option value="top-bottom">Сверху и снизу</option>
              <option value="corners">По углам (диагональ)</option>
              <option value="center">Из центра</option>
              <option value="bottom-right">Из нижнего правого угла</option>
              <option value="bottom-left">Из нижнего левого угла</option>
              <option value="top-left">Из верхнего левого угла</option>
              <option value="top-right">Из верхнего правого угла</option>
              <option value="rim">По краям плитки (периметр)</option>
            </select>

            <div className="glow-second-color-row">
              <span className="sub">2-й цвет (градиент)</span>
              <button
                type="button"
                className={`ui-pill${glowUseSecondColor ? ' active' : ''}`}
                onClick={() => onGlowUseSecondColorChange(!glowUseSecondColor)}
              >
                {glowUseSecondColor ? 'Вкл' : 'Выкл'}
              </button>
            </div>

            {glowUseSecondColor && (
              <div className="color-controls" style={{ marginBottom: 8 }}>
                <input
                  type="color"
                  value={glowSecondColorHex}
                  onChange={(e) => onGlowSecondColorPickerChange(e.target.value)}
                  aria-label="Выбрать второй цвет свечения"
                />
                <input
                  type="text"
                  value={glowSecondColorText}
                  maxLength={7}
                  onChange={(e) => onGlowSecondColorTextChange(e.target.value)}
                  aria-label="HEX код второго цвета свечения"
                />
              </div>
            )}

            <div className="glow-sliders">
              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Сила свечения</span>
                  <span className="glow-slider-val">{glowIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={glowIntensity}
                  onChange={(e) => onGlowIntensityChange(Number(e.target.value))}
                />
              </div>

              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Радиус / размер</span>
                  <span className="glow-slider-val">{glowRadius}%</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={150}
                  value={glowRadius}
                  onChange={(e) => onGlowRadiusChange(Number(e.target.value))}
                />
              </div>

              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Ореол символа</span>
                  <span className="glow-slider-val">{symbolGlow}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={symbolGlow}
                  onChange={(e) => onSymbolGlowChange(Number(e.target.value))}
                />
              </div>

              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Свечение края</span>
                  <span className="glow-slider-val">{rimGlow}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={rimGlow}
                  onChange={(e) => onRimGlowChange(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="glow-adv-toggle-row">
              <button
                type="button"
                className="glow-adv-toggle"
                aria-expanded={glowAdvOpen}
                onClick={() => setGlowAdvOpen((v) => !v)}
              >
                {glowAdvOpen ? 'Скрыть тонкие настройки' : 'Тонкие настройки'}
              </button>
              {glowAdvOpen && (
                <button
                  type="button"
                  className="ui-pill"
                  onClick={onResetGlowAdvanced}
                >
                  Сброс
                </button>
              )}
            </div>

            {glowAdvOpen && (
              <div className="glow-sliders glow-adv-panel">
                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Смешивание</span>
                  </div>
                  <div className="glow-blend-strip" role="group" aria-label="Режим смешивания свечения">
                    {(
                      [
                        ['normal', 'Обычный'],
                        ['screen', 'Экран'],
                        ['add', 'Сложение'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`ui-pill${glowBlend === id ? ' active' : ''}`}
                        onClick={() => onGlowBlendChange(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Мягкость спада</span>
                    <span className="glow-slider-val">{glowSoftness}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={glowSoftness}
                    onChange={(e) => onGlowSoftnessChange(Number(e.target.value))}
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Заполнение центра</span>
                    <span className="glow-slider-val">{glowCenterFill}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={glowCenterFill}
                    onChange={(e) => onGlowCenterFillChange(Number(e.target.value))}
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Яркость центра (буст)</span>
                    <span className="glow-slider-val">{glowCoreBoost}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={glowCoreBoost}
                    onChange={(e) => onGlowCoreBoostChange(Number(e.target.value))}
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Толщина свечения края</span>
                    <span className="glow-slider-val">{glowRimThickness}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={glowRimThickness}
                    onChange={(e) => onGlowRimThicknessChange(Number(e.target.value))}
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Смещение по X</span>
                    <span className="glow-slider-val">
                      {glowOffsetX > 0 ? `+${glowOffsetX}` : glowOffsetX}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={glowOffsetX}
                    onChange={(e) => onGlowOffsetXChange(Number(e.target.value))}
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Смещение по Y</span>
                    <span className="glow-slider-val">
                      {glowOffsetY > 0 ? `+${glowOffsetY}` : glowOffsetY}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={glowOffsetY}
                    onChange={(e) => onGlowOffsetYChange(Number(e.target.value))}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="color-box">
        <div
          className="color-top"
          style={{ marginBottom: fxOpen ? 10 : 0 }}
        >
          <span>Масштаб, обводка и тень</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {(symbolScale !== 100 || outlineWidth > 0 || shadowBlur > 0 || autoCrop) && (
              <button
                type="button"
                className="ui-pill"
                onClick={onResetEffects}
              >
                Сброс
              </button>
            )}
            <button
              type="button"
              className={`ui-pill${fxOpen ? ' active' : ''}`}
              onClick={() => setFxOpen((v) => !v)}
            >
              {fxOpen ? 'Скрыть' : 'Настроить'}
            </button>
          </div>
        </div>

        {fxOpen && (
          <div className="glow-sliders" style={{ marginTop: 4 }}>
            <div className="color-top" style={{ marginBottom: 4 }}>
              <div>
                <span style={{ fontSize: 12 }}>Авто-кроп и центрирование</span>
                <div className="sub" style={{ marginTop: 2 }}>
                  Обрезает лишние прозрачные поля и выравнивает размер
                </div>
              </div>
              <button
                type="button"
                className={`ui-pill${autoCrop ? ' active' : ''}`}
                onClick={() => onAutoCropChange(!autoCrop)}
              >
                {autoCrop ? 'Вкл' : 'Выкл'}
              </button>
            </div>
            <div className="glow-slider-row">
              <div className="glow-slider-head">
                <span>Масштаб иконки</span>
                <span className="glow-slider-val">{symbolScale}%</span>
              </div>
              <input
                type="range"
                min={55}
                max={125}
                value={symbolScale}
                onChange={(e) => onSymbolScaleChange(Number(e.target.value))}
              />
            </div>

            <div className="glow-slider-row">
              <div className="glow-slider-head">
                <span>Толщина обводки</span>
                <span className="glow-slider-val">{outlineWidth} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={outlineWidth}
                onChange={(e) => onOutlineWidthChange(Number(e.target.value))}
              />
            </div>

            {outlineWidth > 0 && (
              <div className="color-controls" style={{ marginTop: 2 }}>
                <input
                  type="color"
                  value={outlineColorHex}
                  onChange={(e) => onOutlineColorChange(e.target.value)}
                  aria-label="Цвет обводки"
                />
                <span className="sub">Цвет контура: {outlineColorHex}</span>
              </div>
            )}

            <div className="glow-slider-row">
              <div className="glow-slider-head">
                <span>Мягкая тень</span>
                <span className="glow-slider-val">{shadowBlur} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={18}
                value={shadowBlur}
                onChange={(e) => onShadowBlurChange(Number(e.target.value))}
              />
            </div>

            {shadowBlur > 0 && (
              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Плотность тени</span>
                  <span className="glow-slider-val">{shadowOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={80}
                  value={shadowOpacity}
                  onChange={(e) => onShadowOpacityChange(Number(e.target.value))}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="btn-row" style={{ marginBottom: 10 }}>
        <button type="button" className="primary" style={{ flex: 1 }} onClick={onRecolorNow}>
          Окрасить PNG
        </button>
        <button type="button" onClick={onSwapColors}>
          Поменять цвета
        </button>
      </div>

      <div className="btn-row" style={{ marginBottom: 10 }}>
        <select
          value={mode}
          onChange={(e) => onModeChange(e.target.value as RecolorMode)}
          style={{ width: '100%' }}
          aria-label="Режим перекраски"
        >
          <option value="adaptive">Адаптивно по иконке (строго в заданные цвета)</option>
          <option value="strict2">Строго 2 цвета (чёткая граница без полутонов)</option>
          <option value="luma">По яркости (Luma)</option>
          <option value="vector">Векторная проекция</option>
          <option value="xiaomi">Xiaomi GrayScale 1:1 (как автоперекрас темы)</option>
        </select>
      </div>

      <div className="btn-row" style={{ marginBottom: 10 }}>
        <select
          value={polarity}
          onChange={(e) => onPolarityChange(e.target.value as PolarityMode)}
          style={{ width: '100%' }}
          aria-label="Определение фона и символа"
        >
          <option value="auto">Фон и символ: определять по иконке</option>
          <option value="invert">Фон и символ: поменять местами</option>
        </select>
      </div>

      <div className="btn-row" style={{ marginBottom: 10 }}>
        <select
          value={shadow}
          onChange={(e) => onShadowChange(e.target.value as ShadowMode)}
          style={{ width: '100%' }}
          aria-label="Обработка теней иконки"
        >
          <option value="neutral">Тени иконки: нейтральные (не красить в цвет символа)</option>
          <option value="remove">Тени иконки: убрать</option>
          <option value="asis">Тени иконки: красить как есть</option>
        </select>
      </div>

      <div className="card-title-row" style={{ marginTop: 14 }}>
        <div className="card-title" style={{ margin: 0 }}>
          Быстрые пресеты
        </div>
        <button
          type="button"
          className="ui-pill"
          onClick={onOpenPresetTransfer}
        >
          Экспорт / Импорт
        </button>
      </div>
      <div className="presets">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="preset-btn"
            onClick={() => onApplyPreset(p)}
          >
            <span
              className="swatch"
              style={{ background: presetSwatchBackground(p) }}
            />
            {p.label}
          </button>
        ))}
      </div>

      <div className="color-box" style={{ marginTop: 12, marginBottom: 0 }}>
        <div className="color-top" style={{ marginBottom: 8 }}>
          <span>Мои сохранённые пресеты ({savedPresets.length})</span>
        </div>
        <div className="saved-preset-form">
          <input
            type="text"
            value={newPresetName}
            maxLength={32}
            placeholder="Название пресета..."
            onChange={(e) => setNewPresetName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newPresetName.trim()) {
                onSaveUserPreset(newPresetName);
                setNewPresetName('');
              }
            }}
          />
          <button
            type="button"
            className="ui-pill primary"
            onClick={() => {
              onSaveUserPreset(newPresetName);
              setNewPresetName('');
            }}
          >
            Сохранить
          </button>
        </div>

        {savedPresets.length > 0 && (
          <div className="presets" style={{ marginTop: 8, marginBottom: 0 }}>
            {savedPresets.map((up) => (
              <div key={up.id} className="saved-preset-item">
                <button
                  type="button"
                  className="preset-btn saved-preset-apply"
                  onClick={() => onApplyUserPreset(up)}
                >
                  <span
                    className="swatch"
                    style={{
                      background: up.glow?.enabled
                        ? `radial-gradient(circle at 50% 85%, ${up.glow.color} 0%, ${up.bg} 72%), ${up.fg}`
                        : `linear-gradient(135deg, ${up.bg} 50%, ${up.fg} 50%)`,
                    }}
                  />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {up.name}
                  </span>
                </button>
                <button
                  type="button"
                  className="saved-preset-del"
                  title="Удалить пресет"
                  onClick={() => onDeleteUserPreset(up.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="status">{statusText}</div>
    </aside>
  );
};
