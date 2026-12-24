import React, { useEffect, useRef, useState } from 'react';
import type { IconItem, IconShape } from '../types/icon';
import {
  generateMtzPreviewCoverCanvas,
  prettyAppLabel,
} from '../utils/contrastAndPresets';
import { deliverFile, getOriginalDataUrl, getRecoloredDataUrl } from '../utils/recolorEngine';

interface DesktopPreviewModalProps {
  open: boolean;
  items: IconItem[];
  shape: IconShape;
  wallpaperUrl: string | null;
  themeTitle?: string;
  bgHex: string;
  fgHex: string;
  onClose: () => void;
}

export const DesktopPreviewModal: React.FC<DesktopPreviewModalProps> = ({
  open,
  items,
  shape,
  wallpaperUrl,
  themeTitle,
  bgHex,
  fgHex,
  onClose,
}) => {
  const [splitPct, setSplitPct] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [savingCover, setSavingCover] = useState(false);
  const phoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const updateSplitFromClientX = (clientX: number) => {
    const el = phoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(0, Math.min(100, pct)));
  };

  const handleSaveCover = async () => {
    if (!items.length || savingCover) return;
    setSavingCover(true);
    try {
      const canvas = await generateMtzPreviewCoverCanvas(items, {
        title: themeTitle || 'Recolored Icons',
        bgHex,
        fgHex,
        shape,
        wallpaperUrl,
      });
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      );
      if (blob) {
        await deliverFile('preview_icons.jpg', 'image/jpeg', blob);
      }
    } finally {
      setSavingCover(false);
    }
  };

  const gridItems = open ? items.slice(0, 16) : [];
  const dockItems = open ? items.slice(0, 4) : [];

  const renderScreenLayer = (mode: 'before' | 'after') => (
    <div
      className="xiaomi-screen-layer"
      style={
        wallpaperUrl
          ? { backgroundImage: `url(${wallpaperUrl})` }
          : {
              background: `linear-gradient(155deg, ${bgHex} 0%, #0b0d12 100%)`,
            }
      }
    >
      <div className="xiaomi-screen-dim" />
      <div className="xiaomi-status-bar">
        <span>12:30</span>
        <span className="xiaomi-notch" aria-hidden="true" />
        <span>5G · 100%</span>
      </div>

      <div className="xiaomi-clock-block">
        <div className="xiaomi-clock-time">12:30</div>
        <div className="xiaomi-clock-sub">
          {themeTitle || 'Макет рабочего стола'}
        </div>
      </div>

      <div className={`xiaomi-icon-grid ${shape}`}>
        {gridItems.map((item) => {
          const src =
            mode === 'before' || item.excluded
              ? getOriginalDataUrl(item)
              : getRecoloredDataUrl(item) || getOriginalDataUrl(item);
          return (
            <div key={item.id} className="xiaomi-app-tile">
              <div className="xiaomi-app-icon-wrap">
                <img src={src} alt={item.name} draggable={false} />
              </div>
              {showLabels && (
                <span className="xiaomi-app-label">{prettyAppLabel(item.name)}</span>
              )}
            </div>
          );
        })}
      </div>

      <div className={`xiaomi-dock ${shape}`}>
        {dockItems.map((item) => {
          const src =
            mode === 'before' || item.excluded
              ? getOriginalDataUrl(item)
              : getRecoloredDataUrl(item) || getOriginalDataUrl(item);
          return (
            <div key={`dock_${item.id}`} className="xiaomi-app-icon-wrap">
              <img src={src} alt={item.name} draggable={false} />
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className={`modal${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal={open ? 'true' : 'false'}
      aria-labelledby="desktopPreviewTitle"
    >
      <div className="modal-box modal-box-wide">
        <div className="modal-header-row">
          <div style={{ minWidth: 0 }}>
            <strong id="desktopPreviewTitle" className="modal-title-text">
              Макет рабочего стола Xiaomi
            </strong>
            <div className="sub">
              Потяните линию сравнения, чтобы оценить «До / После» на обоях
            </div>
          </div>
          <button type="button" onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div className="xiaomi-preview-toolbar">
          <div className="btn-row">
            <button
              type="button"
              className={`ui-pill${splitPct <= 5 ? ' active' : ''}`}
              onClick={() => setSplitPct(0)}
            >
              Всё «После»
            </button>
            <button
              type="button"
              className={`ui-pill${splitPct > 40 && splitPct < 60 ? ' active' : ''}`}
              onClick={() => setSplitPct(50)}
            >
              50 / 50
            </button>
            <button
              type="button"
              className={`ui-pill${splitPct >= 95 ? ' active' : ''}`}
              onClick={() => setSplitPct(100)}
            >
              Всё «До»
            </button>
          </div>
          <button
            type="button"
            className={`ui-pill${showLabels ? ' active' : ''}`}
            onClick={() => setShowLabels((v) => !v)}
          >
            Подписи
          </button>
        </div>

        {open && items.length === 0 ? (
          <div className="wp-match-empty">
            Загрузите иконки или демо-набор, чтобы посмотреть рабочий стол Xiaomi.
          </div>
        ) : (
          <div className="xiaomi-phone-stage">
            <div
              ref={phoneRef}
              className="xiaomi-phone-frame"
              onPointerDown={(e) => {
                setIsDragging(true);
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
                updateSplitFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!isDragging) return;
                updateSplitFromClientX(e.clientX);
              }}
              onPointerUp={(e) => {
                setIsDragging(false);
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
              }}
              onPointerCancel={() => setIsDragging(false)}
            >
              {renderScreenLayer('after')}

              <div
                className="xiaomi-screen-clip-before"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                {renderScreenLayer('before')}
              </div>

              <div
                className="xiaomi-split-line"
                style={{ left: `${splitPct}%` }}
                aria-hidden="true"
              >
                <div className="xiaomi-split-knob">⇆</div>
              </div>

              <span className="xiaomi-split-tag xiaomi-tag-left">До</span>
              <span className="xiaomi-split-tag xiaomi-tag-right">После</span>
            </div>
          </div>
        )}

        <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
          <button
            type="button"
            disabled={!items.length || savingCover}
            onClick={handleSaveCover}
          >
            {savingCover ? 'Создание обложки...' : 'Скачать preview_icons.jpg'}
          </button>
          <button type="button" className="primary" onClick={onClose}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
};
