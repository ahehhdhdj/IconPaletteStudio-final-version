import React from 'react';
import type {
  DayThemePresetId,
  IconShape,
  NightThemePresetId,
  ThemeMode,
  UiPrefs,
} from '../types/icon';
import { isNativeAndroid, supportsWebDirectorySavePicker } from '../utils/nativeFolderPicker';
import {
  DAY_THEME_PRESETS,
  NIGHT_THEME_PRESETS,
  THEME_ACCENT_SWATCHES,
} from '../utils/themePresets';

interface SettingsPanelProps {
  uiPrefs: UiPrefs;
  onUpdateUiPrefs: (patch: Partial<UiPrefs>) => void;
  onPickMtzFolder: () => void;
  onClearMtzFolder: () => void;
  onExportMtzNow: () => void;
  hasIcons: boolean;
  iconCount: number;
  statusText: string;
}

const NIGHT_KEYS: NightThemePresetId[] = ['midnight', 'graphite', 'amoled'];
const DAY_KEYS: DayThemePresetId[] = ['frost', 'paper', 'pure'];

const SHAPE_OPTIONS: Array<{ value: IconShape; label: string }> = [
  { value: 'shape-rounded', label: 'Скруглённая' },
  { value: 'shape-circle', label: 'Круг' },
  { value: 'shape-square', label: 'Квадрат' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  uiPrefs,
  onUpdateUiPrefs,
  onPickMtzFolder,
  onClearMtzFolder,
  onExportMtzNow,
  hasIcons,
  iconCount,
  statusText,
}) => {
  const nativeAndroid = isNativeAndroid();
  const webDirSupported = supportsWebDirectorySavePicker();
  const folderSelectionSupported = nativeAndroid || webDirSupported;

  const { mtzExport, themeVariants, themeMode } = uiPrefs;
  const hasSelectedFolder = Boolean(mtzExport.folderName);

  const handleThemeModeChange = (mode: ThemeMode) => {
    onUpdateUiPrefs({
      themeMode: mode,
      light: mode === 'light',
    });
  };

  const handleNightPresetChange = (nightPreset: NightThemePresetId) => {
    onUpdateUiPrefs({
      themeVariants: {
        ...themeVariants,
        nightPreset,
      },
    });
  };

  const handleDayPresetChange = (dayPreset: DayThemePresetId) => {
    onUpdateUiPrefs({
      themeVariants: {
        ...themeVariants,
        dayPreset,
      },
    });
  };

  const handleNightAccentChange = (nightAccent: string) => {
    onUpdateUiPrefs({
      accent: nightAccent,
      themeVariants: {
        ...themeVariants,
        nightAccent,
      },
    });
  };

  const handleDayAccentChange = (dayAccent: string) => {
    onUpdateUiPrefs({
      themeVariants: {
        ...themeVariants,
        dayAccent,
      },
    });
  };

  const handleFileNameChange = (value: string) => {
    onUpdateUiPrefs({
      mtzExport: {
        ...mtzExport,
        fileName: value,
      },
    });
  };

  const handleFileNameBlur = () => {
    const cleaned = (mtzExport.fileName || '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .trim();
    const normalized = !cleaned
      ? 'recolored_theme.mtz'
      : /\.mtz$/i.test(cleaned)
        ? cleaned
        : `${cleaned}.mtz`;
    if (normalized !== mtzExport.fileName) {
      onUpdateUiPrefs({
        mtzExport: {
          ...mtzExport,
          fileName: normalized,
        },
      });
    }
  };

  return (
    <section className="settings-shell" aria-label="Настройки приложения">
      <div className="settings-grid">
        <div className="card">
          <div className="card-title">Сохранение MTZ в папку</div>

          <div className="color-box">
            <div className="color-top">
              <span>Папка назначения</span>
            </div>
            <div className="settings-path-box">
              {hasSelectedFolder
                ? mtzExport.folderName
                : nativeAndroid
                  ? 'Не выбрана (открывается системный выбор куда сохранить)'
                  : 'Не выбрана (стандартное скачивание браузера)'}
            </div>
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="primary"
                onClick={onPickMtzFolder}
                disabled={!folderSelectionSupported}
              >
                {hasSelectedFolder ? 'Изменить папку для MTZ' : 'Выбрать папку для MTZ'}
              </button>
              {hasSelectedFolder && (
                <button type="button" onClick={onClearMtzFolder}>
                  Сбросить папку
                </button>
              )}
            </div>
            {!folderSelectionSupported && (
              <div className="sub" style={{ marginTop: 8 }}>
                Прямое сохранение в выбранную папку поддерживается в Android APK и в
                настольных браузерах Chrome / Edge.
              </div>
            )}
          </div>

          <div className="color-box">
            <div className="color-top">
              <label htmlFor="mtzFileNameInput">Имя MTZ-файла</label>
            </div>
            <input
              id="mtzFileNameInput"
              type="text"
              value={mtzExport.fileName}
              onChange={(e) => handleFileNameChange(e.target.value)}
              onBlur={handleFileNameBlur}
              placeholder="recolored_theme.mtz"
            />
          </div>

          <div className="color-box">
            <div className="color-top" style={{ marginBottom: 0 }}>
              <span>Если файл уже есть в папке</span>
              <button
                type="button"
                className={`ui-pill${mtzExport.overwrite ? ' active' : ''}`}
                onClick={() =>
                  onUpdateUiPrefs({
                    mtzExport: {
                      ...mtzExport,
                      overwrite: !mtzExport.overwrite,
                    },
                  })
                }
              >
                {mtzExport.overwrite ? 'Перезаписывать' : 'Создавать новый'}
              </button>
            </div>
            <div className="sub" style={{ marginTop: 6 }}>
              {mtzExport.overwrite
                ? 'Старый MTZ с таким именем будет заменён новым.'
                : 'Будет сохранён новый файл с номером в имени, чтобы не затирать старую тему.'}
            </div>
          </div>

          <div className="btn-row" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="primary"
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={onExportMtzNow}
              disabled={!hasIcons}
            >
              {hasIcons
                ? `Сохранить MTZ (${iconCount} иконок)`
                : 'Сначала загрузите иконки в студии'}
            </button>
          </div>

          {statusText && <div className="status">{statusText}</div>}
        </div>

        <div className="card">
          <div className="card-title">Дневная и ночная тема</div>

          <div className="color-box">
            <div className="color-top">
              <span>Активный режим</span>
            </div>
            <div className="segmented-control" role="group" aria-label="Режим темы">
              <button
                type="button"
                className={`seg-btn${themeMode === 'dark' ? ' active' : ''}`}
                onClick={() => handleThemeModeChange('dark')}
              >
                Ночная
              </button>
              <button
                type="button"
                className={`seg-btn${themeMode === 'light' ? ' active' : ''}`}
                onClick={() => handleThemeModeChange('light')}
              >
                Дневная
              </button>
              <button
                type="button"
                className={`seg-btn${themeMode === 'system' ? ' active' : ''}`}
                onClick={() => handleThemeModeChange('system')}
              >
                Как в системе
              </button>
            </div>
          </div>

          <div className="color-box">
            <div className="color-top">
              <span>Настройка ночной темы</span>
              <span className="sub" style={{ marginTop: 0 }}>
                {NIGHT_THEME_PRESETS[themeVariants.nightPreset].label}
              </span>
            </div>
            <div className="theme-preset-grid">
              {NIGHT_KEYS.map((key) => {
                const preset = NIGHT_THEME_PRESETS[key];
                const active = themeVariants.nightPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`theme-preset-card${active ? ' active' : ''}`}
                    onClick={() => handleNightPresetChange(key)}
                  >
                    <span
                      className="theme-swatch-pair"
                      style={{
                        background: preset.bg,
                        borderColor: 'rgba(255,255,255,0.22)',
                      }}
                    >
                      <span
                        className="theme-swatch-inner"
                        style={{ background: preset.panel }}
                      />
                    </span>
                    <span className="theme-preset-name">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="settings-accent-bar">
              <span className="sub" style={{ marginTop: 0 }}>
                Акцент ночи:
              </span>
              <div className="ui-accent-row" style={{ marginLeft: 0 }}>
                {THEME_ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={`night-${hex}`}
                    type="button"
                    className={`accent-dot${
                      themeVariants.nightAccent.toLowerCase() === hex ? ' active-dot' : ''
                    }`}
                    style={{ background: hex }}
                    aria-label={`Акцент ночной темы ${hex}`}
                    onClick={() => handleNightAccentChange(hex)}
                  />
                ))}
                <input
                  type="color"
                  className="mini-color-input"
                  value={themeVariants.nightAccent}
                  onChange={(e) => handleNightAccentChange(e.target.value)}
                  aria-label="Свой цвет акцента ночной темы"
                />
              </div>
            </div>
          </div>

          <div className="color-box">
            <div className="color-top">
              <span>Настройка дневной темы</span>
              <span className="sub" style={{ marginTop: 0 }}>
                {DAY_THEME_PRESETS[themeVariants.dayPreset].label}
              </span>
            </div>
            <div className="theme-preset-grid">
              {DAY_KEYS.map((key) => {
                const preset = DAY_THEME_PRESETS[key];
                const active = themeVariants.dayPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`theme-preset-card${active ? ' active' : ''}`}
                    onClick={() => handleDayPresetChange(key)}
                  >
                    <span
                      className="theme-swatch-pair"
                      style={{
                        background: preset.bg,
                        borderColor: 'rgba(15,20,40,0.22)',
                      }}
                    >
                      <span
                        className="theme-swatch-inner"
                        style={{ background: preset.panel }}
                      />
                    </span>
                    <span className="theme-preset-name">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="settings-accent-bar">
              <span className="sub" style={{ marginTop: 0 }}>
                Акцент дня:
              </span>
              <div className="ui-accent-row" style={{ marginLeft: 0 }}>
                {THEME_ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={`day-${hex}`}
                    type="button"
                    className={`accent-dot${
                      themeVariants.dayAccent.toLowerCase() === hex ? ' active-dot' : ''
                    }`}
                    style={{ background: hex }}
                    aria-label={`Акцент дневной темы ${hex}`}
                    onClick={() => handleDayAccentChange(hex)}
                  />
                ))}
                <input
                  type="color"
                  className="mini-color-input"
                  value={themeVariants.dayAccent}
                  onChange={(e) => handleDayAccentChange(e.target.value)}
                  aria-label="Свой цвет акцента дневной темы"
                />
              </div>
            </div>
          </div>

          <div className="color-box" style={{ marginBottom: 0 }}>
            <div className="color-top">
              <span>Интерфейс студии</span>
              <button
                type="button"
                className={`ui-pill${uiPrefs.compact ? ' active' : ''}`}
                onClick={() => onUpdateUiPrefs({ compact: !uiPrefs.compact })}
              >
                {uiPrefs.compact ? 'Компактно: Вкл' : 'Компактно: Выкл'}
              </button>
            </div>
            <div className="segmented-control" role="group" aria-label="Форма превью иконок">
              {SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`seg-btn${uiPrefs.shape === opt.value ? ' active' : ''}`}
                  onClick={() => onUpdateUiPrefs({ shape: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
