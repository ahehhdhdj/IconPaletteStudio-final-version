import React, { useRef } from 'react';
import type {
  DayThemePresetId,
  HonorThemeFormat,
  IconShape,
  MtzGlobalThemeMode,
  MtzWallpaperTarget,
  NightThemePresetId,
  ThemeMode,
  UiPrefs,
  WallpaperPrefs,
} from '../types/icon';
import { isNativeAndroid, supportsWebDirectorySavePicker } from '../utils/nativeFolderPicker';
import {
  DAY_THEME_PRESETS,
  NIGHT_THEME_PRESETS,
  QUICK_THEMES,
  THEME_ACCENT_SWATCHES,
  type QuickThemeItem,
} from '../utils/themePresets';

interface SettingsPanelProps {
  section: 'mtz' | 'honor' | 'settings';
  uiPrefs: UiPrefs;
  onUpdateUiPrefs: (patch: Partial<UiPrefs>) => void;
  onPickMtzFolder: () => void;
  onClearMtzFolder: () => void;
  onExportMtzNow: () => void;
  onExportHonorNow: () => void;
  onCopyMtzToHonor: () => void;
  wallpaperUrl: string | null;
  onUploadWallpaper: (file: File) => void;
  onClearWallpaper: () => void;
  mtzWallpaperUrl: string | null;
  mtzWallpaperName: string;
  onUploadMtzWallpaper: (file: File) => void;
  onClearMtzWallpaper: () => void;
  honorWallpaperUrl: string | null;
  honorWallpaperName: string;
  onUploadHonorWallpaper: (file: File) => void;
  onClearHonorWallpaper: () => void;
  honorTemplateName: string;
  honorTemplateCount: number;
  onUploadHonorTemplate: (file: File) => void;
  onClearHonorTemplate: () => void;
  onOpenWallpaperMatch: () => void;
  onOpenPresetTransfer: () => void;
  hasIcons: boolean;
  iconCount: number;
  statusText: string;
}

const NIGHT_KEYS: NightThemePresetId[] = [
  'midnight',
  'graphite',
  'amoled',
  'mint-dark',
  'crimson-dark',
];
const DAY_KEYS: DayThemePresetId[] = [
  'frost',
  'paper',
  'pure',
  'mint-light',
  'crimson-light',
];

const SHAPE_OPTIONS: Array<{ value: IconShape; label: string }> = [
  { value: 'shape-rounded', label: 'Скруглённая' },
  { value: 'shape-circle', label: 'Круг' },
  { value: 'shape-square', label: 'Квадрат' },
];

const WP_TARGET_OPTIONS: ReadonlyArray<{ id: MtzWallpaperTarget; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'both', label: 'Везде' },
  { id: 'home', label: 'Раб. стол' },
  { id: 'lock', label: 'Блокировка' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  section,
  uiPrefs,
  onUpdateUiPrefs,
  onPickMtzFolder,
  onClearMtzFolder,
  onExportMtzNow,
  onExportHonorNow,
  onCopyMtzToHonor,
  wallpaperUrl,
  onUploadWallpaper,
  onClearWallpaper,
  mtzWallpaperUrl,
  mtzWallpaperName,
  onUploadMtzWallpaper,
  onClearMtzWallpaper,
  honorWallpaperUrl,
  honorWallpaperName,
  onUploadHonorWallpaper,
  onClearHonorWallpaper,
  honorTemplateName,
  honorTemplateCount,
  onUploadHonorTemplate,
  onClearHonorTemplate,
  onOpenWallpaperMatch,
  onOpenPresetTransfer,
  hasIcons,
  iconCount,
  statusText,
}) => {
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const mtzWallpaperInputRef = useRef<HTMLInputElement>(null);
  const honorWallpaperInputRef = useRef<HTMLInputElement>(null);
  const honorTemplateInputRef = useRef<HTMLInputElement>(null);

  const nativeAndroid = isNativeAndroid();
  const webDirSupported = supportsWebDirectorySavePicker();
  const folderSelectionSupported = nativeAndroid || webDirSupported;

  const { mtzExport, honorExport, themeVariants, themeMode, wallpaper } = uiPrefs;
  const hasSelectedFolder = Boolean(mtzExport.folderName);

  const mtzWpTarget: MtzWallpaperTarget = mtzExport.wallpaperTarget ?? 'none';
  const mtzGlobalMode: MtzGlobalThemeMode = mtzExport.globalAutoTheme ?? 'full';
  const canExportMtz = hasIcons || mtzGlobalMode !== 'off';
  const effectiveMtzWpUrl = mtzWallpaperUrl || wallpaperUrl;
  const effectiveMtzWpLabel = mtzWallpaperUrl
    ? mtzWallpaperName || 'Обои для MTZ'
    : wallpaperUrl
      ? `Из фона приложения${wallpaper.fileName ? ` · ${wallpaper.fileName}` : ''}`
      : '';

  const honorFormat: HonorThemeFormat = honorExport.format === 'hwt' ? 'hwt' : 'hnt';
  const honorTemplateLayers = honorExport.includeTemplateLayers !== false;
  const honorWpTarget: MtzWallpaperTarget = honorExport.wallpaperTarget ?? 'none';
  const canExportHonor = hasIcons || honorTemplateLayers;
  const effectiveHonorWpUrl = honorWallpaperUrl || wallpaperUrl;
  const effectiveHonorWpLabel = honorWallpaperUrl
    ? honorWallpaperName || 'Обои для Honor'
    : wallpaperUrl
      ? `Из фона приложения${wallpaper.fileName ? ` · ${wallpaper.fileName}` : ''}`
      : '';

  const updateWallpaper = (patch: Partial<WallpaperPrefs>) => {
    onUpdateUiPrefs({
      wallpaper: {
        ...wallpaper,
        ...patch,
      },
    });
  };

  const handleThemeModeChange = (mode: ThemeMode) => {
    onUpdateUiPrefs({
      themeMode: mode,
      light: mode === 'light',
    });
  };

  const handleApplyQuickTheme = (qt: QuickThemeItem) => {
    if (qt.mode === 'dark' && qt.nightPreset) {
      onUpdateUiPrefs({
        themeMode: 'dark',
        light: false,
        accent: qt.accent,
        themeVariants: {
          ...themeVariants,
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
          ...themeVariants,
          dayPreset: qt.dayPreset,
          dayAccent: qt.accent,
        },
      });
    }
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

  const handleMtzFileNameBlur = () => {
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

  const handleHonorFileNameBlur = () => {
    const cleaned = (honorExport.fileName || '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .trim();
    const base = cleaned.replace(/\.(hnt|hwt|mtz)$/i, '');
    const normalized = `${base || 'recolored_theme'}.${honorFormat}`;
    if (normalized !== honorExport.fileName) {
      onUpdateUiPrefs({
        honorExport: {
          ...honorExport,
          fileName: normalized,
        },
      });
    }
  };

  const renderFolderBlock = (label: string) => (
    <div className="color-box">
      <div className="color-top">
        <span>{label}</span>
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
          {hasSelectedFolder ? 'Изменить папку сохранения' : 'Выбрать папку сохранения'}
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
  );

  if (section === 'mtz') {
    return (
      <section className="settings-shell" aria-label="Настройки темы MTZ">
        <div className="settings-grid settings-grid-single">
          <div className="card">
            <div className="card-title">Тема MTZ (Xiaomi / POCO / Redmi)</div>

            {renderFolderBlock('Папка назначения')}

            <div className="color-box">
              <div className="color-top">
                <label htmlFor="mtzFileNameInput">Имя MTZ-файла</label>
              </div>
              <input
                id="mtzFileNameInput"
                type="text"
                value={mtzExport.fileName}
                onChange={(e) =>
                  onUpdateUiPrefs({
                    mtzExport: {
                      ...mtzExport,
                      fileName: e.target.value,
                    },
                  })
                }
                onBlur={handleMtzFileNameBlur}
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

            <div className="color-box">
              <div className="color-top" style={{ marginBottom: 0 }}>
                <span>Авто-определение фона/символа</span>
                <button
                  type="button"
                  className={`ui-pill${mtzExport.autoDetectPolarity !== false ? ' active' : ''}`}
                  onClick={() =>
                    onUpdateUiPrefs({
                      mtzExport: {
                        ...mtzExport,
                        autoDetectPolarity: mtzExport.autoDetectPolarity === false,
                      },
                    })
                  }
                >
                  {mtzExport.autoDetectPolarity !== false ? 'Вкл' : 'Выкл'}
                </button>
              </div>
              <div className="sub" style={{ marginTop: 6 }}>
                {mtzExport.autoDetectPolarity !== false
                  ? 'Автоматически определяет фон и знак по краевым пикселям каждой иконки при сборке MTZ для защиты от инверсии.'
                  : 'Использовать общий ручной режим полярности без индивидуальной адаптации иконок.'}
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <span>Автоперекрас всех иконок системы</span>
              </div>
              <div
                className="glow-quick-pos"
                role="group"
                aria-label="Режим автоперекраса всех иконок в MTZ"
                style={{ marginBottom: 6 }}
              >
                {(
                  [
                    { id: 'off', label: 'Выкл' },
                    { id: 'layers', label: 'Фон + рамка' },
                    { id: 'full', label: 'Полный' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`ui-pill${mtzGlobalMode === opt.id ? ' active' : ''}`}
                    onClick={() =>
                      onUpdateUiPrefs({
                        mtzExport: {
                          ...mtzExport,
                          globalAutoTheme: opt.id,
                        },
                      })
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="sub" style={{ marginTop: 6 }}>
                {mtzGlobalMode === 'full'
                  ? 'Вшивает transform_config.xml (GrayScale) + icon_background.png, icon_mask.png и icon_border.png. Xiaomi/POCO/Redmi сами перекрасят даже сторонние иконки без PNG — работает даже без загрузки икон-пака.'
                  : mtzGlobalMode === 'layers'
                    ? 'Добавляет фон с Glow, маску формы и рамку: все приложения получают единую форму и свечение, но сохраняют родные цвета значков.'
                    : 'В MTZ попадают только загруженные вами PNG-иконки без глобальных правил для системы.'}
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <span>Автор и название в description.xml</span>
              </div>
              <div className="glow-sliders" style={{ marginTop: 0 }}>
                <div className="glow-slider-row">
                  <label className="glow-slider-head" htmlFor="mtzThemeTitleInput">
                    <span>Название темы</span>
                  </label>
                  <input
                    id="mtzThemeTitleInput"
                    type="text"
                    value={mtzExport.themeTitle || ''}
                    onChange={(e) =>
                      onUpdateUiPrefs({
                        mtzExport: {
                          ...mtzExport,
                          themeTitle: e.target.value,
                        },
                      })
                    }
                    placeholder="Recolored Icons"
                  />
                </div>

                <div className="glow-slider-row">
                  <label className="glow-slider-head" htmlFor="mtzThemeAuthorInput">
                    <span>Автор темы</span>
                  </label>
                  <input
                    id="mtzThemeAuthorInput"
                    type="text"
                    value={mtzExport.themeAuthor || ''}
                    onChange={(e) =>
                      onUpdateUiPrefs({
                        mtzExport: {
                          ...mtzExport,
                          themeAuthor: e.target.value,
                        },
                      })
                    }
                    placeholder="Ваш ник или имя"
                  />
                </div>

                <div className="glow-slider-row">
                  <label className="glow-slider-head" htmlFor="mtzThemeDesignerInput">
                    <span>Дизайнер</span>
                  </label>
                  <input
                    id="mtzThemeDesignerInput"
                    type="text"
                    value={mtzExport.themeDesigner || ''}
                    onChange={(e) =>
                      onUpdateUiPrefs({
                        mtzExport: {
                          ...mtzExport,
                          themeDesigner: e.target.value,
                        },
                      })
                    }
                    placeholder="Если пусто — подставится автор"
                  />
                </div>
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <span>Обои сразу в тему MTZ</span>
              </div>
              <div className="glow-quick-pos" role="group" aria-label="Куда встроить обои в MTZ" style={{ marginBottom: 8 }}>
                {WP_TARGET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`ui-pill${mtzWpTarget === opt.id ? ' active' : ''}`}
                    onClick={() =>
                      onUpdateUiPrefs({
                        mtzExport: {
                          ...mtzExport,
                          wallpaperTarget: opt.id,
                        },
                      })
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {effectiveMtzWpUrl && mtzWpTarget !== 'none' && (
                <div className="wp-preview-wrap" style={{ height: 96, marginBottom: 10 }}>
                  <img
                    src={effectiveMtzWpUrl}
                    alt="Обои для MTZ"
                    className="wp-preview-img"
                  />
                  <div className="wp-preview-meta">
                    <span className="wp-preview-name">{effectiveMtzWpLabel}</span>
                  </div>
                </div>
              )}

              {!effectiveMtzWpUrl && mtzWpTarget !== 'none' && (
                <div className="settings-path-box" style={{ marginBottom: 10 }}>
                  Обои ещё не выбраны. Нажмите «Выбрать фото для MTZ» ниже — оно встроится прямо внутрь .mtz.
                </div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  onClick={() => {
                    if (mtzWallpaperInputRef.current) {
                      mtzWallpaperInputRef.current.value = '';
                      mtzWallpaperInputRef.current.click();
                    }
                  }}
                >
                  {mtzWallpaperUrl ? 'Заменить фото для MTZ' : 'Выбрать фото для MTZ'}
                </button>
                <input
                  ref={mtzWallpaperInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadMtzWallpaper(file);
                  }}
                />
                {mtzWallpaperUrl && (
                  <button type="button" onClick={onClearMtzWallpaper}>
                    {wallpaperUrl ? 'Взять из фона' : 'Убрать'}
                  </button>
                )}
              </div>

              <div className="sub" style={{ marginTop: 6 }}>
                {mtzWpTarget === 'none'
                  ? 'Сейчас в MTZ попадают только иконки. Выберите «Везде», «Раб. стол» или нажмите «Выбрать фото для MTZ».'
                  : 'Внутрь .mtz записываются wallpaper/default_wallpaper.jpg и/или default_lock_wallpaper.jpg (конвертация в JPEG автоматическая).'}
              </div>
            </div>

            <div className="btn-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="primary"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={onExportMtzNow}
                disabled={!canExportMtz}
              >
                {hasIcons
                  ? `Сохранить MTZ (${iconCount} иконок)`
                  : mtzGlobalMode !== 'off'
                    ? 'Сохранить MTZ (автоперекрас всех иконок)'
                    : 'Сначала загрузите иконки или включите автоперекрас'}
              </button>
            </div>

            {statusText && <div className="status">{statusText}</div>}
          </div>
        </div>
      </section>
    );
  }

  if (section === 'honor') {
    return (
      <section className="settings-shell" aria-label="Настройки темы Honor">
        <div className="settings-grid settings-grid-single">
          <div className="card">
            <div className="card-title-row">
              <div className="card-title" style={{ marginBottom: 0 }}>
                Тема Honor (MagicOS .hnt / .hwt)
              </div>
              <button type="button" onClick={onCopyMtzToHonor}>
                Скопировать из MTZ
              </button>
            </div>

            {renderFolderBlock('Папка назначения')}

            <div className="color-box">
              <div className="color-top">
                <span>Базовый шаблон Honor (.hwt / .hnt)</span>
              </div>
              <div className="settings-path-box">
                {honorTemplateName
                  ? `${honorTemplateName} (файлов: ${honorTemplateCount})`
                  : 'Не выбран — создаётся базовый архив с description.xml, icons, preview/ и unlock/theme.xml'}
              </div>
              <div className="btn-row" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (honorTemplateInputRef.current) {
                      honorTemplateInputRef.current.value = '';
                      honorTemplateInputRef.current.click();
                    }
                  }}
                >
                  {honorTemplateName ? 'Заменить шаблон' : 'Загрузить шаблон (.hwt / .hnt)'}
                </button>
                <input
                  ref={honorTemplateInputRef}
                  type="file"
                  accept=".hwt,.hnt,application/zip,application/octet-stream"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadHonorTemplate(file);
                  }}
                />
                {honorTemplateName && (
                  <button type="button" onClick={onClearHonorTemplate}>
                    Убрать
                  </button>
                )}
              </div>
              <div className="sub" style={{ marginTop: 6 }}>
                Загрузите готовую тему (например, jeans.hwt), чтобы сохранить все её системные модули (com.android.*, com.hihonor.*, framework-res, preview/, livepaper*.xml) и заменить только иконки, обои и автора.
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <span>Формат файла</span>
              </div>
              <div className="glow-quick-pos" role="group" aria-label="Формат темы Honor" style={{ marginBottom: 4 }}>
                {(
                  [
                    { id: 'hnt', label: '.hnt (MagicOS)' },
                    { id: 'hwt', label: '.hwt (старые Honor / EMUI)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`ui-pill${honorFormat === opt.id ? ' active' : ''}`}
                    onClick={() => {
                      const base = (honorExport.fileName || 'recolored_theme')
                        .replace(/\.(hnt|hwt|mtz)$/i, '');
                      onUpdateUiPrefs({
                        honorExport: {
                          ...honorExport,
                          format: opt.id,
                          fileName: `${base || 'recolored_theme'}.${opt.id}`,
                        },
                      });
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <label htmlFor="honorFileNameInput">Имя файла темы Honor</label>
              </div>
              <input
                id="honorFileNameInput"
                type="text"
                value={honorExport.fileName}
                onChange={(e) =>
                  onUpdateUiPrefs({
                    honorExport: {
                      ...honorExport,
                      fileName: e.target.value,
                    },
                  })
                }
                onBlur={handleHonorFileNameBlur}
                placeholder={`recolored_theme.${honorFormat}`}
              />
            </div>

            <div className="color-box">
              <div className="color-top" style={{ marginBottom: 0 }}>
                <span>Если файл уже есть в папке</span>
                <button
                  type="button"
                  className={`ui-pill${honorExport.overwrite ? ' active' : ''}`}
                  onClick={() =>
                    onUpdateUiPrefs({
                      honorExport: {
                        ...honorExport,
                        overwrite: !honorExport.overwrite,
                      },
                    })
                  }
                >
                  {honorExport.overwrite ? 'Перезаписывать' : 'Создавать новый'}
                </button>
              </div>
              <div className="sub" style={{ marginTop: 6 }}>
                {honorExport.overwrite
                  ? `Старый .${honorFormat} с таким именем будет заменён новым.`
                  : 'Будет сохранён новый файл с номером в имени.'}
              </div>
            </div>

            <div className="color-box">
              <div className="color-top" style={{ marginBottom: 0 }}>
                <span>Слои оформления для сторонних иконок</span>
                <button
                  type="button"
                  className={`ui-pill${honorTemplateLayers ? ' active' : ''}`}
                  onClick={() =>
                    onUpdateUiPrefs({
                      honorExport: {
                        ...honorExport,
                        includeTemplateLayers: !honorTemplateLayers,
                      },
                    })
                  }
                >
                  {honorTemplateLayers ? 'Вкл' : 'Выкл'}
                </button>
              </div>
              <div className="sub" style={{ marginTop: 6 }}>
                {honorTemplateLayers
                  ? 'Вшивает icon_background_01.png (ваш фон с Glow), чёрную маску icon_mask.png и icon_border.png — все сторонние приложения получают единую форму, фон и рамку (цвета самих значков в Honor не перекрашиваются без PNG).'
                  : 'В тему попадут только загруженные вами перекрашенные PNG-иконки.'}
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <span>Автор и название в description.xml</span>
              </div>
              <div className="glow-sliders" style={{ marginTop: 0 }}>
                <div className="glow-slider-row">
                  <label className="glow-slider-head" htmlFor="honorThemeTitleInput">
                    <span>Название темы</span>
                  </label>
                  <input
                    id="honorThemeTitleInput"
                    type="text"
                    value={honorExport.themeTitle || ''}
                    onChange={(e) =>
                      onUpdateUiPrefs({
                        honorExport: {
                          ...honorExport,
                          themeTitle: e.target.value,
                        },
                      })
                    }
                    placeholder="Recolored Icons"
                  />
                </div>

                <div className="glow-slider-row">
                  <label className="glow-slider-head" htmlFor="honorThemeAuthorInput">
                    <span>Автор темы</span>
                  </label>
                  <input
                    id="honorThemeAuthorInput"
                    type="text"
                    value={honorExport.themeAuthor || ''}
                    onChange={(e) =>
                      onUpdateUiPrefs({
                        honorExport: {
                          ...honorExport,
                          themeAuthor: e.target.value,
                        },
                      })
                    }
                    placeholder="Ваш ник или имя"
                  />
                </div>

                <div className="glow-slider-row">
                  <label className="glow-slider-head" htmlFor="honorThemeDesignerInput">
                    <span>Дизайнер</span>
                  </label>
                  <input
                    id="honorThemeDesignerInput"
                    type="text"
                    value={honorExport.themeDesigner || ''}
                    onChange={(e) =>
                      onUpdateUiPrefs({
                        honorExport: {
                          ...honorExport,
                          themeDesigner: e.target.value,
                        },
                      })
                    }
                    placeholder="Если пусто — подставится автор"
                  />
                </div>
              </div>
            </div>

            <div className="color-box">
              <div className="color-top">
                <span>Обои сразу в тему Honor</span>
              </div>
              <div className="glow-quick-pos" role="group" aria-label="Куда встроить обои в тему Honor" style={{ marginBottom: 8 }}>
                {WP_TARGET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`ui-pill${honorWpTarget === opt.id ? ' active' : ''}`}
                    onClick={() =>
                      onUpdateUiPrefs({
                        honorExport: {
                          ...honorExport,
                          wallpaperTarget: opt.id,
                        },
                      })
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {effectiveHonorWpUrl && honorWpTarget !== 'none' && (
                <div className="wp-preview-wrap" style={{ height: 96, marginBottom: 10 }}>
                  <img
                    src={effectiveHonorWpUrl}
                    alt="Обои для Honor"
                    className="wp-preview-img"
                  />
                  <div className="wp-preview-meta">
                    <span className="wp-preview-name">{effectiveHonorWpLabel}</span>
                  </div>
                </div>
              )}

              {!effectiveHonorWpUrl && honorWpTarget !== 'none' && (
                <div className="settings-path-box" style={{ marginBottom: 10 }}>
                  Обои ещё не выбраны. Нажмите «Выбрать фото для Honor» ниже — оно встроится прямо внутрь .{honorFormat}.
                </div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  onClick={() => {
                    if (honorWallpaperInputRef.current) {
                      honorWallpaperInputRef.current.value = '';
                      honorWallpaperInputRef.current.click();
                    }
                  }}
                >
                  {honorWallpaperUrl ? 'Заменить фото для Honor' : 'Выбрать фото для Honor'}
                </button>
                <input
                  ref={honorWallpaperInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadHonorWallpaper(file);
                  }}
                />
                {honorWallpaperUrl && (
                  <button type="button" onClick={onClearHonorWallpaper}>
                    {wallpaperUrl ? 'Взять из фона' : 'Убрать'}
                  </button>
                )}
              </div>

              <div className="sub" style={{ marginTop: 6 }}>
                {honorWpTarget === 'none'
                  ? `Сейчас в .${honorFormat} попадают только иконки и слои. Выберите «Везде», «Раб. стол» или нажмите «Выбрать фото для Honor».`
                  : 'Внутрь темы записываются wallpaper/home_wallpaper_0.jpg и/или unlock/unlock_wallpaper_0.jpg (конвертация в JPEG автоматическая).'}
              </div>
            </div>

            <div className="btn-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="primary"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={onExportHonorNow}
                disabled={!canExportHonor}
              >
                {hasIcons
                  ? `Сохранить Honor (.${honorFormat}, ${iconCount} иконок)`
                  : honorTemplateLayers
                    ? `Сохранить Honor (.${honorFormat}, фон + маска + рамка)`
                    : 'Сначала загрузите иконки или включите слои'}
              </button>
            </div>

            {statusText && <div className="status">{statusText}</div>}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="settings-shell" aria-label="Настройки приложения">
      <div className="settings-grid">
        <div className="card">
          <div className="card-title">Фон и свои обои</div>

          <div className="color-box">
            <div className="color-top">
              <span>Свои обои приложения</span>
              {wallpaperUrl && (
                <button
                  type="button"
                  className={`ui-pill${wallpaper.enabled ? ' active' : ''}`}
                  onClick={() => updateWallpaper({ enabled: !wallpaper.enabled })}
                >
                  {wallpaper.enabled ? 'Вкл' : 'Выкл'}
                </button>
              )}
            </div>

            {wallpaperUrl ? (
              <div className="wp-preview-wrap">
                <img
                  src={wallpaperUrl}
                  alt="Предпросмотр обоев"
                  className="wp-preview-img"
                  style={{
                    filter: `blur(${Math.round(wallpaper.blur * 0.35)}px)`,
                  }}
                />
                <div
                  className="wp-preview-scrim"
                  style={{ opacity: Math.max(0, Math.min(0.92, wallpaper.dim / 100)) }}
                />
                <div className="wp-preview-meta">
                  <span className="wp-preview-name">{wallpaper.fileName || 'Обои'}</span>
                </div>
              </div>
            ) : (
              <div className="settings-path-box">
                Обои не выбраны. Загрузите любое фото или картинку, чтобы поставить её фоном
                приложения.
              </div>
            )}

            <div className="btn-row" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  if (wallpaperInputRef.current) {
                    wallpaperInputRef.current.value = '';
                    wallpaperInputRef.current.click();
                  }
                }}
              >
                {wallpaperUrl ? 'Заменить обои' : 'Загрузить обои'}
              </button>
              <input
                ref={wallpaperInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadWallpaper(file);
                }}
              />
              <button type="button" onClick={onOpenWallpaperMatch}>
                Подстроить иконки
              </button>
              {wallpaperUrl && (
                <button type="button" className="danger-btn" onClick={onClearWallpaper}>
                  Убрать обои
                </button>
              )}
            </div>
          </div>

          <div className="color-box">
            <div className="glow-sliders" style={{ marginTop: 0 }}>
              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Размытие фона</span>
                  <span className="glow-slider-val">{wallpaper.blur} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={wallpaper.blur}
                  onChange={(e) => updateWallpaper({ blur: Number(e.target.value) })}
                />
              </div>

              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Затемнение фона</span>
                  <span className="glow-slider-val">{wallpaper.dim}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={90}
                  value={wallpaper.dim}
                  onChange={(e) => updateWallpaper({ dim: Number(e.target.value) })}
                />
              </div>

              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Плотность панелей</span>
                  <span className="glow-slider-val">{wallpaper.surfaceOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={100}
                  value={wallpaper.surfaceOpacity}
                  onChange={(e) => updateWallpaper({ surfaceOpacity: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="sub" style={{ marginTop: 8 }}>
              При уменьшении плотности карточки становятся полупрозрачным стеклом поверх ваших обоев.
            </div>
          </div>

          <div className="color-box" style={{ marginBottom: 0 }}>
            <div className="color-top" style={{ marginBottom: 0 }}>
              <span>Перенос настроек (mtztohwt)</span>
              <button type="button" onClick={onOpenPresetTransfer}>
                Экспорт / Импорт
              </button>
            </div>
            <div className="sub" style={{ marginTop: 6 }}>
              Копирование и загрузка цветов, режима, теней и всех параметров Glow через код IPS1 или файл .json.
            </div>
          </div>

          {statusText && <div className="status">{statusText}</div>}
        </div>

        <div className="card">
          <div className="card-title">Темы оформления</div>

          <div className="color-box">
            <div className="color-top">
              <span>Быстрый выбор темы</span>
            </div>
            <div className="theme-preset-grid">
              {QUICK_THEMES.map((qt) => {
                const isActive =
                  (qt.mode === 'dark' &&
                    themeMode === 'dark' &&
                    themeVariants.nightPreset === qt.nightPreset) ||
                  (qt.mode === 'light' &&
                    themeMode === 'light' &&
                    themeVariants.dayPreset === qt.dayPreset);
                return (
                  <button
                    key={qt.id}
                    type="button"
                    className={`theme-preset-card${isActive ? ' active' : ''}`}
                    onClick={() => handleApplyQuickTheme(qt)}
                  >
                    <span
                      className="theme-swatch-pair"
                      style={{
                        background: qt.bg,
                        borderColor:
                          qt.mode === 'light'
                            ? 'rgba(15,20,40,0.22)'
                            : 'rgba(255,255,255,0.24)',
                      }}
                    >
                      <span
                        className="theme-swatch-inner"
                        style={{ background: qt.accent }}
                      />
                    </span>
                    <span className="theme-preset-name">{qt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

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
                Система
              </button>
            </div>
          </div>

          <div className="color-box">
            <div className="color-top">
              <span>Палитра ночной темы</span>
              <span className="sub" style={{ marginTop: 0 }}>
                {NIGHT_THEME_PRESETS[themeVariants.nightPreset]?.label || 'Полуночная'}
              </span>
            </div>
            <div className="theme-preset-grid theme-preset-grid-compact">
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
              <span>Палитра дневной темы</span>
              <span className="sub" style={{ marginTop: 0 }}>
                {DAY_THEME_PRESETS[themeVariants.dayPreset]?.label || 'Светлая'}
              </span>
            </div>
            <div className="theme-preset-grid theme-preset-grid-compact">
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
