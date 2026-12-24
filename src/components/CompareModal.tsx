import React, { useEffect, useRef, useState } from 'react';
import type { GridBg, IconItem } from '../types/icon';
import {
  composeCustomIconCanvas,
  getOriginalDataUrl,
  getRecoloredDataUrl,
  hasOriginalIconBackup,
  isIconCustomLocked,
  type CustomIconMode,
  type CustomIconOptions,
} from '../utils/recolorEngine';

interface CompareModalProps {
  item: IconItem | null;
  gridClass: GridBg;
  renderSeq: number;
  onClose: () => void;
  onDelete: (id: string) => void;
  onDownload: (item: IconItem) => void;
  onApplyCustomImage: (
    item: IconItem,
    img: HTMLImageElement,
    options: CustomIconOptions
  ) => void;
  onResetIcon: (item: IconItem) => void;
  onToggleExcluded: (item: IconItem) => void;
}

const DEFAULT_CUSTOM_OPTS: CustomIconOptions = {
  mode: 'tile-mask',
  fit: 'cover',
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  radius: 22,
  opacity: 1,
  lockRecolor: true,
};

export const CompareModal: React.FC<CompareModalProps> = ({
  item,
  gridClass,
  renderSeq: _renderSeq,
  onClose,
  onDelete,
  onDownload,
  onApplyCustomImage,
  onResetIcon,
  onToggleExcluded,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const [customImg, setCustomImg] = useState<HTMLImageElement | null>(null);
  const [customUrl, setCustomUrl] = useState<string | null>(null);
  const [customFileName, setCustomFileName] = useState('');
  const [opts, setOpts] = useState<CustomIconOptions>(DEFAULT_CUSTOM_OPTS);
  const [editorOpen, setEditorOpen] = useState(false);

  // Clean up object URLs and reset editor state when switching icons
  useEffect(() => {
    setEditorOpen(false);
    setCustomImg(null);
    setCustomFileName('');
    setOpts(DEFAULT_CUSTOM_OPTS);
    setCustomUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  useEffect(() => {
    if (!item || !customImg || !previewCanvasRef.current) return;
    composeCustomIconCanvas(item, customImg, opts, previewCanvasRef.current);
  }, [item, customImg, opts]);

  const handlePickCustomFile = (file: File) => {
    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setCustomUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setCustomImg(img);
      setCustomFileName(file.name);
      setEditorOpen(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
    };
    img.src = nextUrl;
  };

  const clearDraftImage = () => {
    setCustomImg(null);
    setCustomFileName('');
    setCustomUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const beforeSrc = item ? getOriginalDataUrl(item) : '';
  const afterSrc = item ? getRecoloredDataUrl(item) || beforeSrc : '';
  const isLocked = item ? isIconCustomLocked(item) : false;
  const hasBackup = item ? hasOriginalIconBackup(item) : false;

  const setMode = (mode: CustomIconMode) => {
    setOpts((prev) => ({
      ...prev,
      mode,
      opacity: mode === 'overlay' && prev.opacity === 1 ? 0.92 : prev.opacity,
      fit: mode === 'replace' ? 'contain' : 'cover',
    }));
  };

  return (
    <div
      className={`modal${item ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={item ? 'true' : 'false'}
      aria-labelledby="modalTitle"
    >
      <div className="modal-box modal-box-wide">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="modalTitle" className="modal-title-text">
              {item ? item.name : 'Иконка'}
            </strong>
            {item && (
              <div className="sub">
                {item.width} × {item.height} px
                {isLocked ? ' · своя картинка' : ''}
                {item.excluded ? ' · исключена из MTZ' : ''}
              </div>
            )}
          </div>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="compare-row">
          <div className="compare-box">
            <div className="sub" style={{ marginBottom: 8 }}>
              До
            </div>
            {item && <img src={beforeSrc} alt="До" className={gridClass} />}
          </div>
          <div className="compare-box">
            <div className="sub" style={{ marginBottom: 8 }}>
              {customImg ? 'Предпросмотр' : 'После'}
            </div>
            {item && customImg ? (
              <canvas
                ref={previewCanvasRef}
                className={`compare-preview-canvas ${gridClass}`}
              />
            ) : (
              item && <img src={afterSrc} alt="После" className={gridClass} />
            )}
          </div>
        </div>

        {item && (
          <div className="color-box" style={{ marginBottom: 12 }}>
            <div className="color-top" style={{ marginBottom: 0 }}>
              <div>
                <span>Исключить из перекраски MTZ</span>
                <div className="sub" style={{ marginTop: 2 }}>
                  Сохранит оригинальный значок приложения при экспорте темы
                </div>
              </div>
              <button
                type="button"
                className={`ui-pill${item.excluded ? ' active' : ''}`}
                onClick={() => onToggleExcluded(item)}
              >
                {item.excluded ? 'Оригинал' : 'Красить'}
              </button>
            </div>
          </div>
        )}

        <div className="custom-icon-panel">
          <div className="custom-icon-head">
            <div>
              <div className="custom-icon-title">Заменить иконку или добавить фото</div>
              <div className="sub">
                Загрузите свой PNG или фотографию для этой иконки — изменение сразу попадёт в ZIP и MTZ.
              </div>
            </div>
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
                {customImg ? 'Другое фото' : 'Выбрать PNG / фото'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePickCustomFile(file);
                }}
              />
              {hasBackup && item && (
                <button
                  type="button"
                  onClick={() => {
                    clearDraftImage();
                    onResetIcon(item);
                  }}
                >
                  Вернуть оригинал
                </button>
              )}
            </div>
          </div>

          {customImg && editorOpen && item && (
            <div className="custom-icon-controls">
              <div className="sub" style={{ marginBottom: 8 }}>
                Файл: {customFileName}
              </div>

              <div className="segmented-control" role="group" aria-label="Режим наложения фото">
                <button
                  type="button"
                  className={`seg-btn${opts.mode === 'replace' ? ' active' : ''}`}
                  onClick={() => setMode('replace')}
                >
                  Заменить PNG
                </button>
                <button
                  type="button"
                  className={`seg-btn${opts.mode === 'tile-mask' ? ' active' : ''}`}
                  onClick={() => setMode('tile-mask')}
                >
                  В форму иконки
                </button>
                <button
                  type="button"
                  className={`seg-btn${opts.mode === 'overlay' ? ' active' : ''}`}
                  onClick={() => setMode('overlay')}
                >
                  Поверх иконки
                </button>
              </div>

              <div className="custom-icon-mini-row">
                <div className="btn-row">
                  <button
                    type="button"
                    className={`ui-pill${opts.fit === 'cover' ? ' active' : ''}`}
                    onClick={() => setOpts((p) => ({ ...p, fit: 'cover' }))}
                  >
                    Заполнить
                  </button>
                  <button
                    type="button"
                    className={`ui-pill${opts.fit === 'contain' ? ' active' : ''}`}
                    onClick={() => setOpts((p) => ({ ...p, fit: 'contain' }))}
                  >
                    Вписать
                  </button>
                </div>
                <button
                  type="button"
                  className={`ui-pill${opts.lockRecolor ? ' active' : ''}`}
                  onClick={() => setOpts((p) => ({ ...p, lockRecolor: !p.lockRecolor }))}
                >
                  {opts.lockRecolor ? 'Не перекрашивать' : 'Красить с Glow'}
                </button>
              </div>

              <div className="custom-icon-sliders">
                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Масштаб</span>
                    <span className="glow-slider-val">{Math.round(opts.zoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={250}
                    value={Math.round(opts.zoom * 100)}
                    onChange={(e) =>
                      setOpts((p) => ({ ...p, zoom: Number(e.target.value) / 100 }))
                    }
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Прозрачность фото</span>
                    <span className="glow-slider-val">{Math.round(opts.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(opts.opacity * 100)}
                    onChange={(e) =>
                      setOpts((p) => ({ ...p, opacity: Number(e.target.value) / 100 }))
                    }
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Сдвиг по X</span>
                    <span className="glow-slider-val">{opts.offsetX}%</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={opts.offsetX}
                    onChange={(e) => setOpts((p) => ({ ...p, offsetX: Number(e.target.value) }))}
                  />
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Сдвиг по Y</span>
                    <span className="glow-slider-val">{opts.offsetY}%</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={opts.offsetY}
                    onChange={(e) => setOpts((p) => ({ ...p, offsetY: Number(e.target.value) }))}
                  />
                </div>

                {opts.mode !== 'tile-mask' && (
                  <div className="glow-slider-row" style={{ gridColumn: '1 / -1' }}>
                    <div className="glow-slider-head">
                      <span>Скругление углов</span>
                      <span className="glow-slider-val">{opts.radius}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      value={opts.radius}
                      onChange={(e) => setOpts((p) => ({ ...p, radius: Number(e.target.value) }))}
                    />
                  </div>
                )}
              </div>

              <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                <button type="button" onClick={clearDraftImage}>
                  Отмена
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    onApplyCustomImage(item, customImg, opts);
                    clearDraftImage();
                  }}
                >
                  Применить к иконке
                </button>
              </div>
            </div>
          )}
        </div>

        {customUrl && !editorOpen && (
          <img src={customUrl} alt="" style={{ display: 'none' }} />
        )}

        <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <button
            type="button"
            className="danger-btn"
            onClick={() => {
              if (item) onDelete(item.id);
            }}
          >
            Удалить иконку
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (item) onDownload(item);
            }}
          >
            Скачать иконку
          </button>
        </div>
      </div>
    </div>
  );
};
