import React, { useState } from 'react';
import type {
  GlowPosition,
  PolarityMode,
  PresetPalette,
  RecolorMode,
  ShadowMode,
  UiPrefs,
} from '../types/icon';
import { normalizeHex } from '../utils/recolorEngine';
import { QUICK_THEMES } from '../utils/themePresets';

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
}) => {
  const [isDragOver, setIsDragOver] = useState(false);

  const sidebarQuickThemes = QUICK_THEMES.filter((t) =>
    ['amoled', 'white', 'mint', 'crimson'].includes(t.id)
  );

  return (
    <aside className="card">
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

      <div className="card-title">Целевая палитра</div>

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

            <select
              value={glowPosition}
              onChange={(e) => onGlowPositionChange(e.target.value as GlowPosition)}
              aria-label="Позиция свечения"
            >
              <option value="bottom">Снизу вверх (как на фото)</option>
              <option value="center">Из центра</option>
              <option value="top">Сверху вниз</option>
              <option value="bottom-right">Из правого угла</option>
              <option value="rim">По краям плитки</option>
            </select>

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
          </>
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

      <div className="card-title" style={{ marginTop: 14 }}>
        Быстрые пресеты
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
              style={{
                background: p.glow?.enabled
                  ? `radial-gradient(circle at 50% 85%, ${p.glow.color} 0%, ${p.bg} 72%), ${p.fg}`
                  : `linear-gradient(135deg, ${p.bg} 50%, ${p.fg} 50%)`,
              }}
            />
            {p.label}
          </button>
        ))}
      </div>

      <div className="status">{statusText}</div>
    </aside>
  );
};
