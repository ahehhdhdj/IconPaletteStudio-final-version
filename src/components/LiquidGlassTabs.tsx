import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface LiquidTabOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface LiquidGlassTabsProps<T extends string> {
  options: ReadonlyArray<LiquidTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}

interface ThumbMetrics {
  left: number;
  width: number;
  ready: boolean;
}

function rubberBand(offset: number, limit = 12): number {
  const abs = Math.abs(offset);
  const damped = (limit * abs) / (abs + limit * 2.4);
  return Math.sign(offset) * damped;
}

export function LiquidGlassTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: LiquidGlassTabsProps<T>): React.ReactElement {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [metrics, setMetrics] = useState<ThumbMetrics>({ left: 4, width: 0, ready: false });
  const [isDragging, setIsDragging] = useState(false);

  const metricsRef = useRef<ThumbMetrics>(metrics);
  metricsRef.current = metrics;

  const rafIdRef = useRef<number | null>(null);
  const thumbXRef = useRef(4);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    trackWidth: number;
    trackLeft: number;
    active: boolean;
    lastValue: T;
    pendingClientX: number;
  } | null>(null);

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  const applyThumbX = useCallback((x: number) => {
    thumbXRef.current = x;
    const thumb = thumbRef.current;
    if (thumb) {
      thumb.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    }
  }, []);

  const cancelRaf = () => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  const measureActive = useCallback(() => {
    const track = trackRef.current;
    const btn = btnRefs.current[activeIndex];
    if (!track || !btn) return;
    const left = btn.offsetLeft;
    const width = btn.offsetWidth;
    setMetrics((prev) => {
      if (prev.ready && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.width - width) < 0.5) {
        return prev;
      }
      return { left, width, ready: true };
    });
    if (!dragStateRef.current?.active) {
      applyThumbX(left);
    }
  }, [activeIndex, applyThumbX]);

  useLayoutEffect(() => {
    measureActive();
  }, [measureActive, options.length]);

  useLayoutEffect(() => {
    if (!isDragging) {
      applyThumbX(metrics.left);
    }
  }, [metrics.left, isDragging, applyThumbX]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureActive());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measureActive]);

  useEffect(() => () => cancelRaf(), []);

  const resolveOptionIndexAtClientX = useCallback(
    (clientX: number): number => {
      const btns = btnRefs.current;
      let bestIdx = activeIndex;
      let bestDist = Infinity;
      for (let i = 0; i < options.length; i++) {
        const el = btns[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right) {
          return i;
        }
        const cx = r.left + r.width / 2;
        const d = Math.abs(clientX - cx);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    [activeIndex, options.length]
  );

  const flushDragFrame = useCallback(() => {
    rafIdRef.current = null;
    const state = dragStateRef.current;
    if (!state || !state.active) return;

    const clientX = state.pendingClientX;
    const curMetrics = metricsRef.current;
    const pad = 4;
    const half = Math.max(24, curMetrics.width / 2);
    const minCenter = pad + half;
    const maxCenter = state.trackWidth - pad - half;
    const localX = clientX - state.trackLeft;

    let nextCenter = localX;
    if (localX < minCenter) {
      nextCenter = minCenter + rubberBand(localX - minCenter, 12);
    } else if (localX > maxCenter) {
      nextCenter = maxCenter + rubberBand(localX - maxCenter, 12);
    }

    applyThumbX(nextCenter - curMetrics.width / 2);

    const idx = resolveOptionIndexAtClientX(clientX);
    const nextVal = options[idx]?.value;
    if (nextVal && nextVal !== state.lastValue) {
      state.lastValue = nextVal;
      onChange(nextVal);
    }
  }, [applyThumbX, onChange, options, resolveOptionIndexAtClientX]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      trackWidth: rect.width,
      trackLeft: rect.left,
      active: false,
      lastValue: value,
      pendingClientX: e.clientX,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    state.pendingClientX = e.clientX;
    if (!state.active) {
      if (Math.abs(e.clientX - state.startX) < 6) return;
      state.active = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on unsupported platforms
      }
    }
    if (rafIdRef.current === null) {
      rafIdRef.current = window.requestAnimationFrame(flushDragFrame);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    cancelRaf();
    const wasDragging = state.active;
    dragStateRef.current = null;
    if (wasDragging) {
      setIsDragging(false);
      applyThumbX(metricsRef.current.left);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const nextIdx = (activeIndex + dir + options.length) % options.length;
      const nextOpt = options[nextIdx];
      if (nextOpt) {
        onChange(nextOpt.value);
        btnRefs.current[nextIdx]?.focus();
      }
    }
  };

  const thumbClass = [
    'liquid-tab-thumb',
    metrics.ready ? 'is-ready' : '',
    isDragging ? 'is-dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const trackClass = ['liquid-tabs', className || ''].filter(Boolean).join(' ');

  return (
    <div
      ref={trackRef}
      className={trackClass}
      role="tablist"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={thumbRef}
        className={thumbClass}
        aria-hidden="true"
        style={{
          width: metrics.width > 0 ? `${metrics.width}px` : undefined,
        }}
      />

      <div className="liquid-tabs-base-row">
        {options.map((opt, idx) => {
          const isActive = opt.value === value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`liquid-tab-btn${isActive ? ' active' : ''}`}
              onClick={() => {
                if (opt.value !== value) {
                  onChange(opt.value);
                }
              }}
            >
              {opt.icon && <span className="liquid-tab-icon">{opt.icon}</span>}
              <span className="liquid-tab-label">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
