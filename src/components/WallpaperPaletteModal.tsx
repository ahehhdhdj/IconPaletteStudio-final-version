import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  GridBg,
  IconItem,
  IconShape,
  PaletteSpec,
  PolarityMode,
  PresetPalette,
  RecolorMode,
  ShadowMode,
} from '../types/icon';
import { hexToRgb, recolorItemPixels } from '../utils/recolorEngine';
import {
  buildWallpaperSuggestions,
  extractPaletteFromImage,
  type ExtractedWallpaperPalette,
  type WallpaperSuggestion,
  type WallpaperSuggestionCategory,
} from '../utils/wallpaperPalette';

interface WallpaperPaletteModalProps {
  open: boolean;
  appWallpaperUrl: string | null;
  previewItem: IconItem | null;
  totalIcons: number;
  shape: IconShape;
  gridClass: GridBg;
  mode: RecolorMode;
  polarity: PolarityMode;
  shadow: ShadowMode;
  onApplyPresetToPreview: (preset: PresetPalette) => void;
  onApplyPresetToAll: (preset: PresetPalette) => void;
  onSetAsAppWallpaper: (file: File) => void;
  onClose: () => void;
}

type CategoryFilter = 'all' | WallpaperSuggestionCategory;

function presetToSpec(
  preset: PresetPalette,
  mode: RecolorMode,
  polarity: PolarityMode,
  shadow: ShadowMode
): PaletteSpec {
  const g = preset.glow;
  return {
    dstBg: hexToRgb(preset.bg),
    dstFg: hexToRgb(preset.fg),
    mode,
    invert: polarity === 'invert',
    shadow,
    glow: {
      enabled: Boolean(g?.enabled),
      color: hexToRgb(g?.color || '#265cff'),
      position: g?.position ?? 'bottom',
      intensity: g?.intensity ?? 85,
      radius: g?.radius ?? 88,
      symbolGlow: g?.symbolGlow ?? 18,
      rimGlow: g?.rimGlow ?? 18,
      useSecondColor: Boolean(g?.useSecondColor),
      secondColor: hexToRgb(g?.secondColor || '#06b6d4'),
      softness: g?.softness ?? 70,
      centerFill: g?.centerFill ?? 0,
      offsetX: g?.offsetX ?? 0,
      offsetY: g?.offsetY ?? 0,
      rimThickness: g?.rimThickness ?? 34,
      coreBoost: g?.coreBoost ?? 48,
      blend: g?.blend ?? 'normal',
    },
  };
}

function buildFallbackTileBackground(preset: PresetPalette): string {
  const g = preset.glow;
  if (!g?.enabled) return preset.bg;
  const c1 = g.color;
  const c2 = g.useSecondColor && g.secondColor ? g.secondColor : c1;
  switch (g.position) {
    case 'top':
      return `radial-gradient(120% 85% at 50% 0%, ${c1}d8, transparent 70%), ${preset.bg}`;
    case 'sides':
      return `radial-gradient(70% 100% at 0% 50%, ${c1}d8, transparent 65%), radial-gradient(70% 100% at 100% 50%, ${c2}d8, transparent 65%), ${preset.bg}`;
    case 'top-bottom':
      return `radial-gradient(110% 70% at 50% 0%, ${c1}d0, transparent 65%), radial-gradient(110% 70% at 50% 100%, ${c2}d8, transparent 65%), ${preset.bg}`;
    case 'corners':
      return `radial-gradient(85% 85% at 12% 12%, ${c1}cc, transparent 64%), radial-gradient(85% 85% at 88% 88%, ${c2}d4, transparent 64%), ${preset.bg}`;
    case 'center':
      return `radial-gradient(85% 85% at 50% 50%, ${c1}e0 0%, ${c2}88 45%, transparent 78%), ${preset.bg}`;
    case 'rim':
      return `radial-gradient(100% 100% at 50% 50%, ${preset.bg} 42%, ${c1}cc 82%, ${c2}ee 100%)`;
    case 'bottom-right':
      return `radial-gradient(95% 95% at 95% 95%, ${c1}e0, transparent 65%), radial-gradient(80% 80% at 10% 10%, ${c2}99, transparent 62%), ${preset.bg}`;
    case 'top-left':
      return `radial-gradient(95% 95% at 5% 5%, ${c1}e0, transparent 65%), radial-gradient(80% 80% at 90% 90%, ${c2}99, transparent 62%), ${preset.bg}`;
    case 'bottom-left':
      return `radial-gradient(95% 95% at 5% 95%, ${c1}e0, transparent 65%), radial-gradient(80% 80% at 90% 10%, ${c2}99, transparent 62%), ${preset.bg}`;
    default:
      return `radial-gradient(120% 85% at 50% 100%, ${c1}d8, transparent 70%), ${preset.bg}`;
  }
}

interface SuggestionTileProps {
  suggestion: WallpaperSuggestion;
  selected: boolean;
  previewItem: IconItem | null;
  shape: IconShape;
  gridClass: GridBg;
  mode: RecolorMode;
  polarity: PolarityMode;
  shadow: ShadowMode;
  onSelect: () => void;
}

const SuggestionTile: React.FC<SuggestionTileProps> = ({
  suggestion,
  selected,
  previewItem,
  shape,
  gridClass,
  mode,
  polarity,
  shadow,
  onSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !previewItem) return;

    const scratch: IconItem = {
      id: previewItem.id,
      name: previewItem.name,
      origName: previewItem.origName,
      origExt: previewItem.origExt,
      zipPath: previewItem.zipPath,
      isMask: previewItem.isMask,
      width: previewItem.width,
      height: previewItem.height,
      canvas: previewItem.canvas,
      src32: previewItem.src32,
      dstImageData: null,
      dst32: null,
      originalDataUrl: null,
      recoloredCanvas: null,
      recoloredDataUrl: null,
      canvasDirty: true,
      previewDirty: true,
    };

    const w = scratch.width || 128;
    const h = scratch.height || 128;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    recolorItemPixels(scratch, presetToSpec(suggestion.preset, mode, polarity, shadow));
    if (scratch.dstImageData) {
      ctx.putImageData(scratch.dstImageData, 0, 0);
    } else {
      ctx.drawImage(previewItem.canvas, 0, 0);
    }
  }, [suggestion, previewItem, mode, polarity, shadow]);

  const g = suggestion.preset.glow;

  return (
    <button
      type="button"
      className={`wp-match-card${selected ? ' active' : ''}`}
      onClick={onSelect}
    >
      <div className={`wp-match-thumb-wrap ${shape}`}>
        <div className={`icon-thumb-wrap ${gridClass} wp-match-frame`}>
          {previewItem ? (
            <canvas ref={canvasRef} className="wp-match-canvas" />
          ) : (
            <div
              className="wp-match-fallback"
              style={{
                background: buildFallbackTileBackground(suggestion.preset),
                color: suggestion.preset.fg,
              }}
              aria-hidden="true"
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3L4.5 7.5V16.5L12 21L19.5 16.5V7.5L12 3Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12" r="2.8" fill="currentColor" />
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className="wp-match-card-title">{suggestion.title}</div>
      <div className="wp-match-card-sub">{suggestion.subtitle}</div>
      <div className="wp-match-dots" aria-hidden="true">
        <span style={{ background: suggestion.preset.bg }} />
        {g?.enabled && <span style={{ background: g.color }} />}
        {g?.enabled && g.useSecondColor && g.secondColor && (
          <span style={{ background: g.secondColor }} />
        )}
        <span style={{ background: suggestion.preset.fg }} />
      </div>
    </button>
  );
};

export const WallpaperPaletteModal: React.FC<WallpaperPaletteModalProps> = ({
  open,
  appWallpaperUrl,
  previewItem,
  totalIcons,
  shape,
  gridClass,
  mode,
  polarity,
  shadow,
  onApplyPresetToPreview,
  onApplyPresetToAll,
  onSetAsAppWallpaper,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const customUrlRef = useRef<string | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [customFile, setCustomFile] = useState<File | null>(null);
  const [palette, setPalette] = useState<ExtractedWallpaperPalette | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [seed, setSeed] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const analyzeUrl = (url: string, label: string, file: File | null) => {
    setAnalyzing(true);
    setErrorText('');
    setSourceUrl(url);
    setSourceName(label);
    setCustomFile(file);

    const img = new Image();
    img.onload = () => {
      const extracted = extractPaletteFromImage(img);
      setPalette(extracted);
      setSeed(0);
      setSelectedId(null);
      setAnalyzing(false);
    };
    img.onerror = () => {
      setAnalyzing(false);
      setErrorText('Не удалось прочитать изображение обоев');
    };
    img.src = url;
  };

  // Cleanup temporary object URL on unmount
  useEffect(() => {
    return () => {
      if (customUrlRef.current) {
        URL.revokeObjectURL(customUrlRef.current);
        customUrlRef.current = null;
      }
    };
  }, []);

  // Automatically load the app's current wallpaper when modal opens and no custom source is picked
  useEffect(() => {
    if (!open) return;
    if (!customFile && appWallpaperUrl && sourceUrl !== appWallpaperUrl) {
      analyzeUrl(appWallpaperUrl, 'Обои приложения', null);
    } else if (!customFile && !appWallpaperUrl && sourceUrl && sourceUrl !== customUrlRef.current) {
      setSourceUrl(null);
      setPalette(null);
      setSourceName('');
    }
  }, [open, appWallpaperUrl, customFile, sourceUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const suggestions = useMemo(() => {
    if (!palette) return [];
    return buildWallpaperSuggestions(palette, seed);
  }, [palette, seed]);

  const filtered = useMemo(() => {
    if (category === 'all') return suggestions;
    return suggestions.filter((s) => s.category === category);
  }, [suggestions, category]);

  const selectedSuggestion = useMemo(() => {
    if (!selectedId) return suggestions[0] ?? null;
    return suggestions.find((s) => s.id === selectedId) ?? suggestions[0] ?? null;
  }, [suggestions, selectedId]);

  const handlePickFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorText('Выберите изображение (PNG, JPG или WebP)');
      return;
    }
    if (customUrlRef.current) {
      URL.revokeObjectURL(customUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    customUrlRef.current = url;
    analyzeUrl(url, file.name, file);
  };

  const handleUseAppWallpaper = () => {
    if (!appWallpaperUrl) return;
    if (customUrlRef.current) {
      URL.revokeObjectURL(customUrlRef.current);
      customUrlRef.current = null;
    }
    analyzeUrl(appWallpaperUrl, 'Обои приложения', null);
  };

  const handleSelectCard = (s: WallpaperSuggestion) => {
    setSelectedId(s.id);
    onApplyPresetToPreview(s.preset);
  };

  const countByCat = {
    all: suggestions.length,
    plain: suggestions.filter((s) => s.category === 'plain').length,
    glow: suggestions.filter((s) => s.category === 'glow').length,
    dual: suggestions.filter((s) => s.category === 'dual').length,
  };

  return (
    <div
      className={`modal${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={open ? 'true' : 'false'}
      aria-labelledby="wpMatchModalTitle"
    >
      <div className="modal-box modal-box-xl">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="wpMatchModalTitle" className="modal-title-text">
              Подбор иконок под обои
            </strong>
            <div className="sub">
              {palette
                ? `${palette.moodLabel} · ${sourceName || 'Изображение'}`
                : 'Загрузите обои — цвета и варианты подберутся автоматически'}
            </div>
          </div>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="wp-match-source">
          <div className="btn-row">
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (fileInputRef.current) {
                  fileInputRef.current.value = '';
                  fileInputRef.current.click();
                }
              }}
            >
              {sourceUrl ? 'Выбрать другие обои' : 'Загрузить обои'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handlePickFile(file);
              }}
            />
            {appWallpaperUrl && customFile && (
              <button type="button" onClick={handleUseAppWallpaper}>
                Взять обои приложения
              </button>
            )}
            {customFile && (
              <button
                type="button"
                onClick={() => {
                  onSetAsAppWallpaper(customFile);
                }}
              >
                Поставить фоном приложения
              </button>
            )}
          </div>

          {errorText && <div className="wp-match-error">{errorText}</div>}

          {sourceUrl && palette && (
            <div className="wp-match-palette-row">
              <img src={sourceUrl} alt="Обои" className="wp-match-mini-img" />
              <div className="wp-match-palette-meta">
                <div className="wp-match-swatches" aria-label="Извлечённые цвета обоев">
                  {palette.swatches.map((hex, i) => (
                    <span
                      key={`${hex}-${i}`}
                      className="wp-match-swatch"
                      style={{ background: hex }}
                      title={hex.toUpperCase()}
                    />
                  ))}
                </div>
                <div className="sub" style={{ marginTop: 0 }}>
                  {analyzing ? 'Анализ цветов...' : 'Палитра извлечена из ваших обоев'}
                </div>
              </div>
              <button
                type="button"
                className="wp-match-shuffle-btn"
                onClick={() => {
                  setSeed((s) => s + 1);
                  setSelectedId(null);
                }}
              >
                Ещё вариации
              </button>
            </div>
          )}
        </div>

        {!sourceUrl && (
          <div className="wp-match-empty">
            Загрузите обои с телефона или компьютера — приложение само найдёт основные
            тона и предложит обычные, glow и двухцветные градиентные варианты для иконок.
          </div>
        )}

        {palette && (
          <>
            <div className="wp-match-filter-bar" role="tablist" aria-label="Категории вариантов">
              {(
                [
                  { id: 'all', label: `Все (${countByCat.all})` },
                  { id: 'plain', label: `Обычные (${countByCat.plain})` },
                  { id: 'glow', label: `Glow (${countByCat.glow})` },
                  { id: 'dual', label: `Градиент (${countByCat.dual})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={category === tab.id}
                  className={`seg-btn${category === tab.id ? ' active' : ''}`}
                  onClick={() => setCategory(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="wp-match-grid">
              {filtered.map((s) => (
                <SuggestionTile
                  key={s.id}
                  suggestion={s}
                  selected={selectedSuggestion?.id === s.id}
                  previewItem={previewItem}
                  shape={shape}
                  gridClass={gridClass}
                  mode={mode}
                  polarity={polarity}
                  shadow={shadow}
                  onSelect={() => handleSelectCard(s)}
                />
              ))}
            </div>
          </>
        )}

        <div className="btn-row wp-match-footer">
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
          <div className="btn-row">
            <button
              type="button"
              disabled={!selectedSuggestion}
              onClick={() => {
                if (!selectedSuggestion) return;
                onApplyPresetToPreview(selectedSuggestion.preset);
                onClose();
              }}
            >
              В пример
            </button>
            <button
              type="button"
              className="primary"
              disabled={!selectedSuggestion || totalIcons === 0}
              onClick={() => {
                if (!selectedSuggestion) return;
                onApplyPresetToAll(selectedSuggestion.preset);
                onClose();
              }}
            >
              {totalIcons > 0 ? `Окрасить все (${totalIcons})` : 'Окрасить все'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
