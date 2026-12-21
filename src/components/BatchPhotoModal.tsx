import React, { useEffect, useRef } from 'react';
import type { GridBg, IconItem } from '../types/icon';
import {
  composeCustomIconCanvas,
  type CustomBlendMode,
  type CustomIconMode,
  type CustomIconOptions,
} from '../utils/recolorEngine';

interface BatchPhotoModalProps {
  open: boolean;
  items: IconItem[];
  gridClass: GridBg;
  img: HTMLImageElement | null;
  fileName: string;
  opts: CustomIconOptions;
  hasAnyBackup: boolean;
  onPickFile: (file: File) => void;
  onClearDraft: () => void;
  onOptsChange: (next: CustomIconOptions) => void;
  onApplyAll: () => void;
  onResetAll: () => void;
  onClose: () => void;
}

const MODE_ITEMS: Array<{ id: CustomIconMode; label: string }> = [
  { id: 'under-symbol', label: 'Фон под символ' },
  { id: 'tile-mask', label: 'В форму иконки' },
  { id: 'overlay', label: 'Поверх иконки' },
  { id: 'replace', label: 'Заменить PNG' },
];

const BLEND_ITEMS: Array<{ id: CustomBlendMode; label: string }> = [
  { id: 'source-over', label: 'Обычное' },
  { id: 'screen', label: 'Экран (Screen)' },
  { id: 'multiply', label: 'Умножение (Multiply)' },
  { id: 'soft-light', label: 'Мягкий свет' },
];

interface PreviewTileProps {
  item: IconItem;
  img: HTMLImageElement | null;
  opts: CustomIconOptions;
  gridClass: GridBg;
}

const BatchPreviewTile: React.FC<PreviewTileProps> = ({
  item,
  img,
  opts,
  gridClass,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (img) {
      composeCustomIconCanvas(item, img, opts, canvas);
      return;
    }
    const w = item.width || 128;
    const h = item.height || 128;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (item.dstImageData) {
      ctx.putImageData(item.dstImageData, 0, 0);
    } else {
      ctx.drawImage(item.canvas, 0, 0);
    }
  }, [item, img, opts]);

  return (
    <div className="batch-preview-tile">
      <div className={`batch-preview-frame ${gridClass}`}>
        <canvas ref={canvasRef} className="batch-preview-canvas" />
      </div>
      <div className="batch-preview-name" title={item.name}>
        {item.name}
      </div>
    </div>
  );
};

export const BatchPhotoModal: React.FC<BatchPhotoModalProps> = ({
  open,
  items,
  gridClass,
  img,
  fileName,
  opts,
  hasAnyBackup,
  onPickFile,
  onClearDraft,
  onOptsChange,
  onApplyAll,
  onResetAll,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const previewItems = items.slice(0, 6);
  const patch = (next: Partial<CustomIconOptions>) => {
    onOptsChange({ ...opts, ...next });
  };

  const setMode = (mode: CustomIconMode) => {
    patch({
      mode,
      opacity: mode === 'overlay' && opts.opacity === 1 ? 0.72 : opts.opacity,
      fit: mode === 'replace' ? 'contain' : 'cover',
    });
  };

  const triggerPick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  return (
    <div
      className={`modal${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={open ? 'true' : 'false'}
      aria-labelledby="batchPhotoModalTitle"
    >
      <div className="modal-box modal-box-wide">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="batchPhotoModalTitle" className="modal-title-text">
              Одно фото на все иконки
            </strong>
            <div className="sub">
              Иконок: {items.length}
              {fileName ? ` · ${fileName}` : ''}
            </div>
          </div>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="batch-photo-toolbar">
          <div className="btn-row">
            <button type="button" className="primary" onClick={triggerPick}>
              {img ? 'Заменить фото' : 'Выбрать фото'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onPickFile(file);
              }}
            />
            {img && (
              <button type="button" onClick={onClearDraft}>
                Убрать
              </button>
            )}
            {hasAnyBackup && (
              <button type="button" onClick={onResetAll}>
                Сбросить все фото
              </button>
            )}
          </div>
          {!img && (
            <div className="sub">
              Выберите картинку — она сразу отобразится на превью ниже, и вы сможете настроить фон, размытие и символ.
            </div>
          )}
        </div>

        {previewItems.length > 0 && (
          <div className="batch-preview-grid" aria-label="Предпросмотр на иконках">
            {previewItems.map((item) => (
              <BatchPreviewTile
                key={item.id}
                item={item}
                img={img}
                opts={opts}
                gridClass={gridClass}
              />
            ))}
          </div>
        )}

        <div className="custom-icon-controls" style={{ marginTop: 14 }}>
          <div className="batch-mode-grid" role="group" aria-label="Режим наложения фото">
            {MODE_ITEMS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`seg-btn${opts.mode === m.id ? ' active' : ''}`}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="custom-icon-mini-row">
            <div className="btn-row">
              <button
                type="button"
                className={`ui-pill${opts.fit === 'cover' ? ' active' : ''}`}
                onClick={() => patch({ fit: 'cover' })}
              >
                Заполнить
              </button>
              <button
                type="button"
                className={`ui-pill${opts.fit === 'contain' ? ' active' : ''}`}
                onClick={() => patch({ fit: 'contain' })}
              >
                Вписать
              </button>
            </div>
            <button
              type="button"
              className={`ui-pill${opts.lockRecolor ? ' active' : ''}`}
              onClick={() => patch({ lockRecolor: !opts.lockRecolor })}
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
                onChange={(e) => patch({ zoom: Number(e.target.value) / 100 })}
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
                onChange={(e) => patch({ opacity: Number(e.target.value) / 100 })}
              />
            </div>

            <div className="glow-slider-row">
              <div className="glow-slider-head">
                <span>Затемнение фото</span>
                <span className="glow-slider-val">{Math.round(opts.dim ?? 0)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                value={Math.round(opts.dim ?? 0)}
                onChange={(e) => patch({ dim: Number(e.target.value) })}
              />
            </div>

            <div className="glow-slider-row">
              <div className="glow-slider-head">
                <span>Размытие фото</span>
                <span className="glow-slider-val">{opts.blur ?? 0} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={opts.blur ?? 0}
                onChange={(e) => patch({ blur: Number(e.target.value) })}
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
                onChange={(e) => patch({ offsetX: Number(e.target.value) })}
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
                onChange={(e) => patch({ offsetY: Number(e.target.value) })}
              />
            </div>

            {opts.mode === 'under-symbol' && (
              <>
                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Цвет символа</span>
                    <span className="glow-slider-val">
                      {(opts.symbolColor || '#ffffff').toUpperCase()}
                    </span>
                  </div>
                  <div className="btn-row" style={{ marginTop: 2 }}>
                    <input
                      type="color"
                      className="mini-color-input"
                      value={opts.symbolColor || '#ffffff'}
                      onChange={(e) => patch({ symbolColor: e.target.value })}
                      aria-label="Цвет символа"
                    />
                    <button
                      type="button"
                      className={`ui-pill${
                        (opts.symbolColor || '#ffffff').toLowerCase() === '#ffffff'
                          ? ' active'
                          : ''
                      }`}
                      onClick={() => patch({ symbolColor: '#ffffff' })}
                    >
                      Белый
                    </button>
                    <button
                      type="button"
                      className={`ui-pill${
                        (opts.symbolColor || '').toLowerCase() === '#11141c' ? ' active' : ''
                      }`}
                      onClick={() => patch({ symbolColor: '#11141c' })}
                    >
                      Чёрный
                    </button>
                  </div>
                </div>

                <div className="glow-slider-row">
                  <div className="glow-slider-head">
                    <span>Яркость символа</span>
                    <span className="glow-slider-val">
                      {Math.round((opts.symbolOpacity ?? 1) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round((opts.symbolOpacity ?? 1) * 100)}
                    onChange={(e) => patch({ symbolOpacity: Number(e.target.value) / 100 })}
                  />
                </div>
              </>
            )}

            {opts.mode === 'overlay' && (
              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Смешивание</span>
                </div>
                <select
                  value={opts.blendMode || 'source-over'}
                  onChange={(e) => patch({ blendMode: e.target.value as CustomBlendMode })}
                >
                  {BLEND_ITEMS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(opts.mode === 'replace' || opts.mode === 'overlay') && (
              <div className="glow-slider-row">
                <div className="glow-slider-head">
                  <span>Скругление углов</span>
                  <span className="glow-slider-val">{opts.radius}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={opts.radius}
                  onChange={(e) => patch({ radius: Number(e.target.value) })}
                />
              </div>
            )}
          </div>
        </div>

        <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
          <button type="button" onClick={onClose}>
            Отмена
          </button>
          <button
            type="button"
            className="primary"
            disabled={!img || items.length === 0}
            onClick={onApplyAll}
          >
            Применить ко всем ({items.length})
          </button>
        </div>
      </div>
    </div>
  );
};
