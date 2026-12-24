import React, { useEffect, useRef, useState } from 'react';
import type { IconItem, IconShape, PaletteSpec } from '../types/icon';
import { isIconCustomLocked, recolorItemPixels } from '../utils/recolorEngine';

interface LiveIconPreviewProps {
  sourceItem: IconItem | null;
  sourceIndex: number;
  totalCount: number;
  shape: IconShape;
  spec: PaletteSpec;
  hasUnappliedChanges: boolean;
  onPrev: () => void;
  onNext: () => void;
  onApplyAll: () => void;
}

function getStickyTopOffset(): number {
  if (typeof window === 'undefined') return 0;
  const header = document.querySelector('header');
  if (!header) return 0;
  const pos = window.getComputedStyle(header).position;
  if (pos === 'sticky' || pos === 'fixed') {
    return Math.ceil(header.getBoundingClientRect().height);
  }
  return 0;
}

export const LiveIconPreview: React.FC<LiveIconPreviewProps> = ({
  sourceItem,
  sourceIndex,
  totalCount,
  shape,
  spec,
  hasUnappliedChanges,
  onPrev,
  onNext,
  onApplyAll,
}) => {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scratchItemRef = useRef<IconItem | null>(null);
  const sourceRef = useRef<IconItem | null>(null);
  const sourcePixelsRef = useRef<Uint32Array | null>(null);
  const rafRef = useRef<number | null>(null);

  const [isStuck, setIsStuck] = useState(false);
  const [stickyTop, setStickyTop] = useState(0);

  useEffect(() => {
    let checkRaf: number | null = null;

    const updateStickyState = () => {
      checkRaf = null;
      const topOffset = getStickyTopOffset();
      setStickyTop((prev) => (prev === topOffset ? prev : topOffset));

      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      const rect = sentinel.getBoundingClientRect();
      const stuck = rect.top <= topOffset + 1;
      setIsStuck((prev) => (prev === stuck ? prev : stuck));
    };

    const scheduleCheck = () => {
      if (checkRaf === null) {
        checkRaf = window.requestAnimationFrame(updateStickyState);
      }
    };

    updateStickyState();
    window.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', scheduleCheck, { passive: true });

    const header = document.querySelector('header');
    let ro: ResizeObserver | null = null;
    if (header && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleCheck);
      ro.observe(header);
    }

    return () => {
      window.removeEventListener('scroll', scheduleCheck);
      window.removeEventListener('resize', scheduleCheck);
      ro?.disconnect();
      if (checkRaf !== null) {
        window.cancelAnimationFrame(checkRaf);
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!sourceItem) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      scratchItemRef.current = null;
      sourceRef.current = null;
      sourcePixelsRef.current = null;
      return;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;

      // Rebuild scratch clone only when the selected icon or its base pixels change
      if (
        !scratchItemRef.current ||
        sourceRef.current !== sourceItem ||
        sourcePixelsRef.current !== sourceItem.src32
      ) {
        sourceRef.current = sourceItem;
        sourcePixelsRef.current = sourceItem.src32;
        scratchItemRef.current = {
          id: sourceItem.id,
          name: sourceItem.name,
          origName: sourceItem.origName,
          origExt: sourceItem.origExt,
          zipPath: sourceItem.zipPath,
          isMask: sourceItem.isMask,
          width: sourceItem.width,
          height: sourceItem.height,
          canvas: sourceItem.canvas,
          src32: sourceItem.src32,
          dstImageData: null,
          dst32: null,
          originalDataUrl: null,
          recoloredCanvas: null,
          recoloredDataUrl: null,
          canvasDirty: true,
          previewDirty: true,
        };
      }

      const scratch = scratchItemRef.current;
      const w = scratch.width || 128;
      const h = scratch.height || 128;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (sourceItem.excluded) {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(sourceItem.canvas, 0, 0, w, h);
        return;
      }

      if (isIconCustomLocked(sourceItem) && sourceItem.dstImageData) {
        ctx.putImageData(sourceItem.dstImageData, 0, 0);
        return;
      }

      recolorItemPixels(scratch, spec);
      if (scratch.dstImageData) {
        ctx.putImageData(scratch.dstImageData, 0, 0);
      } else {
        ctx.drawImage(sourceItem.canvas, 0, 0);
      }
    });

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [sourceItem, spec, sourceItem?.src32, sourceItem?.dstImageData, sourceItem?.excluded]);

  const isLocked = sourceItem ? isIconCustomLocked(sourceItem) : false;

  const statusLabel = sourceItem
    ? sourceItem.excluded
      ? 'Исключена из MTZ · оригинал'
      : isLocked
      ? 'Своё фото · без перекраски'
      : hasUnappliedChanges
        ? isStuck
          ? 'Пример · не применено'
          : 'Только пример · не применено ко всем'
        : isStuck
          ? 'Применено ко всем'
          : 'Применено ко всем иконкам'
    : 'Загрузите иконки или демо-набор';

  const applyLabel =
    totalCount > 0
      ? isStuck
        ? 'Окрасить все'
        : `Окрасить все (${totalCount})`
      : 'Окрасить все';

  return (
    <>
      <div ref={sentinelRef} className="live-preview-sentinel" aria-hidden="true" />
      <div
        className={`live-preview-sticky${isStuck ? ' is-stuck' : ''}`}
        style={{ top: `${stickyTop}px` }}
      >
        <div
          className={`live-preview-bar${isStuck ? ' is-stuck' : ''}`}
          aria-label="Предпросмотр одной иконки"
        >
          <div className={`live-preview-thumb ${shape}`}>
            <div className="icon-thumb-wrap bg-checker live-preview-frame">
              {sourceItem ? (
                <canvas ref={canvasRef} className="live-preview-canvas" />
              ) : (
                <span className="live-preview-empty">PNG</span>
              )}
            </div>
            {!isStuck && totalCount > 1 && (
              <div className="live-preview-nav">
                <button
                  type="button"
                  className="live-nav-btn"
                  onClick={onPrev}
                  aria-label="Предыдущая иконка для предпросмотра"
                >
                  ‹
                </button>
                <span className="live-preview-idx">
                  {sourceIndex + 1}/{totalCount}
                </span>
                <button
                  type="button"
                  className="live-nav-btn"
                  onClick={onNext}
                  aria-label="Следующая иконка для предпросмотра"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          <div className="live-preview-info">
            <div className="live-preview-title" title={sourceItem?.name || 'Нет иконки'}>
              {sourceItem ? sourceItem.name : 'Предпросмотр иконки'}
            </div>
            <div className="sub live-preview-meta">{statusLabel}</div>
            {isStuck ? (
              <div className="live-preview-stuck-controls">
                {totalCount > 1 && (
                  <div className="live-preview-nav">
                    <button
                      type="button"
                      className="live-nav-btn"
                      onClick={onPrev}
                      aria-label="Предыдущая иконка для предпросмотра"
                    >
                      ‹
                    </button>
                    <span className="live-preview-idx">
                      {sourceIndex + 1}/{totalCount}
                    </span>
                    <button
                      type="button"
                      className="live-nav-btn"
                      onClick={onNext}
                      aria-label="Следующая иконка для предпросмотра"
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="live-preview-actions">
                <button
                  type="button"
                  className={hasUnappliedChanges ? 'primary' : ''}
                  style={{ width: '100%', justifyContent: 'center' }}
                  disabled={totalCount === 0}
                  onClick={onApplyAll}
                >
                  {applyLabel}
                </button>
              </div>
            )}
          </div>

          {isStuck && (
            <button
              type="button"
              className={`live-preview-stuck-apply${hasUnappliedChanges ? ' primary' : ''}`}
              disabled={totalCount === 0}
              onClick={onApplyAll}
            >
              {applyLabel}
            </button>
          )}
        </div>
      </div>
    </>
  );
};
