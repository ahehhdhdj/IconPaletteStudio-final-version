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
  liquidEnabled?: boolean;
}

interface ThumbMetrics {
  left: number;
  width: number;
  ready: boolean;
}

function rubberBand(offset: number, limit = 16): number {
  const abs = Math.abs(offset);
  const damped = (limit * abs) / (abs + limit * 2.2);
  return Math.sign(offset) * damped;
}

export function LiquidGlassTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  liquidEnabled = true,
}: LiquidGlassTabsProps<T>): React.ReactElement {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [metrics, setMetrics] = useState<ThumbMetrics>({ left: 4, width: 0, ready: false });
  const [isPressed, setIsPressed] = useState(false);
  const [isSliding, setIsSliding] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [shellRebound, setShellRebound] = useState(false);

  const metricsRef = useRef<ThumbMetrics>(metrics);
  metricsRef.current = metrics;

  const slideTimerRef = useRef<number | null>(null);
  const reboundTimerRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // Pure ref-driven motion state (120/144Hz zero-React-render drag updates)
  const motionRef = useRef({
    thumbX: 4,
    scaleX: 1,
    scaleY: 1,
    shellTx: 0,
    shellTy: 0,
    shellSx: 1,
    shellSy: 1,
    velStretch: 0,
  });

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    trackWidth: number;
    trackLeft: number;
    active: boolean;
    lastValue: T;
    lastHoverIdx: number | null;
    pendingClientX: number;
    pendingClientY: number;
  } | null>(null);

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  const applyMotionToDom = useCallback(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    const m = motionRef.current;
    if (track) {
      if (liquidEnabled) {
        track.style.transform = `translate3d(${m.shellTx.toFixed(2)}px, ${m.shellTy.toFixed(2)}px, 0) scaleX(${m.shellSx.toFixed(3)}) scaleY(${m.shellSy.toFixed(3)})`;
      } else {
        track.style.transform = '';
      }
    }
    if (thumb) {
      thumb.style.transform = liquidEnabled
        ? `translate3d(${m.thumbX.toFixed(2)}px, 0, 0) scaleX(${m.scaleX.toFixed(3)}) scaleY(${m.scaleY.toFixed(3)})`
        : `translate3d(${m.thumbX.toFixed(2)}px, 0, 0)`;
    }
  }, [liquidEnabled]);

  const cancelRaf = () => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  const clearTimers = () => {
    cancelRaf();
    if (slideTimerRef.current !== null) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (reboundTimerRef.current !== null) {
      window.clearTimeout(reboundTimerRef.current);
      reboundTimerRef.current = null;
    }
  };

  const resetShellToNeutral = useCallback(() => {
    const m = motionRef.current;
    m.shellTx = 0;
    m.shellTy = 0;
    m.shellSx = 1;
    m.shellSy = 1;
    applyMotionToDom();
  }, [applyMotionToDom]);

  const triggerShellBounce = useCallback(
    (dir = 0) => {
      if (!liquidEnabled) return;
      const m = motionRef.current;
      m.shellTx = dir * 3;
      m.shellTy = 0;
      m.shellSx = 1.028;
      m.shellSy = 0.988;
      setShellRebound(true);
      applyMotionToDom();
      if (reboundTimerRef.current !== null) {
        window.clearTimeout(reboundTimerRef.current);
      }
      window.requestAnimationFrame(() => {
        resetShellToNeutral();
      });
      reboundTimerRef.current = window.setTimeout(() => {
        setShellRebound(false);
        reboundTimerRef.current = null;
      }, 420);
    },
    [liquidEnabled, applyMotionToDom, resetShellToNeutral]
  );

  const triggerSlideBubble = useCallback(
    (direction = 0) => {
      if (!liquidEnabled) return;
      setIsSliding(true);
      const m = motionRef.current;
      m.thumbX = metricsRef.current.left;
      m.scaleX = direction !== 0 ? 1.18 : 1.12;
      m.scaleY = 1.24;
      applyMotionToDom();
      if (direction !== 0) {
        triggerShellBounce(direction);
      }
      if (slideTimerRef.current !== null) {
        window.clearTimeout(slideTimerRef.current);
      }
      slideTimerRef.current = window.setTimeout(() => {
        setIsSliding(false);
        motionRef.current.velStretch = 0;
        motionRef.current.scaleX = 1;
        motionRef.current.scaleY = 1;
        motionRef.current.thumbX = metricsRef.current.left;
        applyMotionToDom();
        slideTimerRef.current = null;
      }, 280);
    },
    [liquidEnabled, applyMotionToDom, triggerShellBounce]
  );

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
      motionRef.current.thumbX = left;
      applyMotionToDom();
    }
  }, [activeIndex, applyMotionToDom]);

  useLayoutEffect(() => {
    measureActive();
  }, [measureActive, options.length, liquidEnabled]);

  useLayoutEffect(() => {
    if (!isDragging && !isPressed) {
      const m = motionRef.current;
      m.thumbX = metrics.left;
      if (!isSliding) {
        m.scaleX = 1;
        m.scaleY = 1;
      }
      applyMotionToDom();
    }
  }, [metrics.left, isDragging, isPressed, isSliding, applyMotionToDom]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureActive());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measureActive]);

  useEffect(() => clearTimers, []);

  const prevIndexRef = useRef(activeIndex);
  useEffect(() => {
    if (prevIndexRef.current !== activeIndex) {
      const dir = Math.sign(activeIndex - prevIndexRef.current);
      prevIndexRef.current = activeIndex;
      triggerSlideBubble(dir);
    }
  }, [activeIndex, triggerSlideBubble]);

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
    const clientY = state.pendingClientY;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;
    const curMetrics = metricsRef.current;
    const pad = 4;
    const half = Math.max(28, curMetrics.width / 2);
    const minCenter = pad + half;
    const maxCenter = state.trackWidth - pad - half;
    const localX = clientX - state.trackLeft;

    let overshoot = 0;
    let nextCenter = localX;
    if (localX < minCenter) {
      overshoot = localX - minCenter;
      nextCenter = minCenter + rubberBand(overshoot, 20);
    } else if (localX > maxCenter) {
      overshoot = localX - maxCenter;
      nextCenter = maxCenter + rubberBand(overshoot, 20);
    }

    const now = performance.now();
    const dt = Math.max(4, now - state.lastT);
    const vx = Math.abs(clientX - state.lastX) / dt;
    state.lastX = clientX;
    state.lastT = now;

    const m = motionRef.current;
    const targetStretch = Math.min(0.14, vx * 0.085);
    m.velStretch = m.velStretch * 0.65 + targetStretch * 0.35;

    const absOvershoot = Math.abs(overshoot);
    const extraX = Math.min(0.085, (Math.abs(dx) / 240) * 0.035 + (absOvershoot / 80) * 0.055);
    const extraY = Math.min(0.1, (Math.abs(dy) / 130) * 0.085);

    m.thumbX = nextCenter - curMetrics.width / 2;
    m.scaleX = 1.12 + m.velStretch;
    m.scaleY = 1.24 + m.velStretch * 0.25;
    m.shellTx = rubberBand(dx * 0.1 + overshoot * 0.44, 16);
    m.shellTy = rubberBand(dy * 0.28, 12);
    m.shellSx = 1.016 + extraX - extraY * 0.28;
    m.shellSy = 1.02 + extraY - extraX * 0.24;
    applyMotionToDom();

    const idx = resolveOptionIndexAtClientX(clientX);
    if (idx !== state.lastHoverIdx) {
      state.lastHoverIdx = idx;
      setHoverIdx(idx);
    }
    const nextVal = options[idx]?.value;
    if (nextVal && nextVal !== state.lastValue) {
      state.lastValue = nextVal;
      onChange(nextVal);
    }
  }, [applyMotionToDom, onChange, options, resolveOptionIndexAtClientX]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!liquidEnabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const now = performance.now();
    const idx = resolveOptionIndexAtClientX(e.clientX);
    const btn = btnRefs.current[idx];
    const snappedLeft = btn ? btn.offsetLeft : metricsRef.current.left;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastT: now,
      trackWidth: rect.width,
      trackLeft: rect.left,
      active: false,
      lastValue: value,
      lastHoverIdx: idx,
      pendingClientX: e.clientX,
      pendingClientY: e.clientY,
    };

    const m = motionRef.current;
    m.thumbX = snappedLeft;
    m.scaleX = 1.12;
    m.scaleY = 1.24;
    m.shellTx = 0;
    m.shellTy = 0;
    m.shellSx = 1.018;
    m.shellSy = 1.022;
    setShellRebound(false);
    setIsPressed(true);
    setHoverIdx(idx);
    applyMotionToDom();

    const nextVal = options[idx]?.value;
    if (nextVal && nextVal !== value) {
      dragStateRef.current.lastValue = nextVal;
      onChange(nextVal);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!liquidEnabled) return;
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    state.pendingClientX = e.clientX;
    state.pendingClientY = e.clientY;
    if (!state.active) {
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (Math.hypot(dx, dy) < 4) return;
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
    setIsPressed(false);
    setHoverIdx(null);
    setShellRebound(true);
    resetShellToNeutral();
    if (reboundTimerRef.current !== null) {
      window.clearTimeout(reboundTimerRef.current);
    }
    reboundTimerRef.current = window.setTimeout(() => {
      setShellRebound(false);
      reboundTimerRef.current = null;
    }, 420);

    if (wasDragging) {
      setIsDragging(false);
      triggerSlideBubble(0);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    } else {
      motionRef.current.velStretch = 0;
      motionRef.current.thumbX = metricsRef.current.left;
      motionRef.current.scaleX = 1;
      motionRef.current.scaleY = 1;
      applyMotionToDom();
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

  const isBubbleActive = liquidEnabled && (isPressed || isDragging || isSliding);

  const thumbClass = [
    'liquid-tab-thumb',
    metrics.ready ? 'is-ready' : '',
    isBubbleActive ? 'is-bubble' : '',
    isDragging ? 'is-dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const trackClass = [
    'liquid-tabs',
    !liquidEnabled ? 'is-classic' : '',
    isBubbleActive ? 'is-lens-open' : '',
    shellRebound ? 'is-shell-rebound' : '',
    isDragging ? 'is-shell-dragging' : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ');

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
      >
        {liquidEnabled && <span className="liquid-tab-thumb-specular" />}
      </div>

      <div className="liquid-tabs-base-row">
        {options.map((opt, idx) => {
          const isActive = opt.value === value;
          const isMagnified =
            isBubbleActive && (hoverIdx !== null ? hoverIdx === idx : isActive);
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
              className={`liquid-tab-btn${isActive ? ' active' : ''}${isMagnified ? ' is-magnified' : ''}`}
              onClick={() => {
                if (opt.value !== value) {
                  const dir = Math.sign(idx - activeIndex);
                  triggerSlideBubble(dir);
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
