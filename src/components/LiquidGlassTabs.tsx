import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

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

interface TrackSize {
  width: number;
  height: number;
}

interface ShellPull {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
}

const NEUTRAL_PULL: ShellPull = { tx: 0, ty: 0, sx: 1, sy: 1 };

function rubberBand(offset: number, limit = 18): number {
  const abs = Math.abs(offset);
  const damped = (limit * abs) / (abs + limit * 2.15);
  return Math.sign(offset) * damped;
}

let cachedCapsuleMapUrl: string | null = null;

/**
 * Generates a smooth rounded-capsule convex meniscus normal map once on an offscreen
 * canvas. Neutral interior (128,128) keeps icons/text razor sharp while the outer
 * curved rim bends refracted light outward just like iOS 26 Liquid Glass.
 */
function getCapsuleDisplacementMapUrl(): string | null {
  if (typeof document === 'undefined') return null;
  if (cachedCapsuleMapUrl) return cachedCapsuleMapUrl;
  try {
    const w = 180;
    const h = 92;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;
    const r = h * 0.5;
    const cxHalf = w * 0.5 - r;
    const cy = h * 0.5;
    const bevel = 16;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Signed distance to rounded stadium/capsule
        const px = x + 0.5 - w * 0.5;
        const py = y + 0.5 - cy;
        const qx = Math.max(0, Math.abs(px) - cxHalf);
        const distFromSpine = Math.hypot(qx, py);
        const depth = r - distFromSpine; // >0 inside capsule, 0 at edge

        let nx = 0;
        let ny = 0;
        if (depth >= -2 && depth < bevel && distFromSpine > 0.0001) {
          const t = Math.max(0, Math.min(1, depth / bevel));
          // Steep cubic meniscus slope near the rim, fading flat to 0 inside
          const strength = (1 - t) * (1 - t);
          const dirX = (px >= 0 ? 1 : -1) * (qx / distFromSpine);
          const dirY = py / distFromSpine;
          nx = dirX * strength;
          ny = dirY * strength;
        }

        const idx = (y * w + x) * 4;
        data[idx] = Math.round(128 + nx * 127);
        data[idx + 1] = Math.round(128 + ny * 127);
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    cachedCapsuleMapUrl = canvas.toDataURL('image/png');
    return cachedCapsuleMapUrl;
  } catch {
    return null;
  }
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
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [metrics, setMetrics] = useState<ThumbMetrics>({ left: 4, width: 0, ready: false });
  const [trackSize, setTrackSize] = useState<TrackSize>({ width: 0, height: 60 });
  const [isPressed, setIsPressed] = useState(false);
  const [isSliding, setIsSliding] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragCenterX, setDragCenterX] = useState<number | null>(null);
  const [velocityStretch, setVelocityStretch] = useState(0);
  const [velocitySkew, setVelocitySkew] = useState(0);
  const [shellPull, setShellPull] = useState<ShellPull>(NEUTRAL_PULL);
  const [shellRebound, setShellRebound] = useState(false);

  const slideTimerRef = useRef<number | null>(null);
  const velDecayTimerRef = useRef<number | null>(null);
  const reboundTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    active: boolean;
    lastValue: T;
  } | null>(null);

  const displacementMapUrl = useMemo(
    () => (liquidEnabled ? getCapsuleDisplacementMapUrl() : null),
    [liquidEnabled]
  );

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  const clearTimers = () => {
    if (slideTimerRef.current !== null) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (velDecayTimerRef.current !== null) {
      window.clearTimeout(velDecayTimerRef.current);
      velDecayTimerRef.current = null;
    }
    if (reboundTimerRef.current !== null) {
      window.clearTimeout(reboundTimerRef.current);
      reboundTimerRef.current = null;
    }
  };

  const triggerShellBounce = useCallback(
    (dir = 0) => {
      if (!liquidEnabled) return;
      setShellPull({
        tx: dir * 4,
        ty: 0,
        sx: 1.032,
        sy: 0.985,
      });
      setShellRebound(true);
      if (reboundTimerRef.current !== null) {
        window.clearTimeout(reboundTimerRef.current);
      }
      window.requestAnimationFrame(() => {
        setShellPull(NEUTRAL_PULL);
      });
      reboundTimerRef.current = window.setTimeout(() => {
        setShellRebound(false);
        reboundTimerRef.current = null;
      }, 460);
    },
    [liquidEnabled]
  );

  const triggerSlideBubble = useCallback(
    (direction = 0) => {
      if (!liquidEnabled) return;
      setIsSliding(true);
      if (direction !== 0) {
        setVelocityStretch(0.14);
        setVelocitySkew(direction * 2.2);
        triggerShellBounce(direction);
      }
      if (slideTimerRef.current !== null) {
        window.clearTimeout(slideTimerRef.current);
      }
      slideTimerRef.current = window.setTimeout(() => {
        setIsSliding(false);
        setVelocityStretch(0);
        setVelocitySkew(0);
        slideTimerRef.current = null;
      }, 390);
    },
    [liquidEnabled, triggerShellBounce]
  );

  const measureActive = useCallback(() => {
    const track = trackRef.current;
    const btn = btnRefs.current[activeIndex];
    if (!track || !btn) return;
    const left = btn.offsetLeft;
    const width = btn.offsetWidth;
    const tW = track.offsetWidth;
    const tH = track.offsetHeight;
    setMetrics((prev) => {
      if (prev.ready && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.width - width) < 0.5) {
        return prev;
      }
      return { left, width, ready: true };
    });
    setTrackSize((prev) => {
      if (Math.abs(prev.width - tW) < 0.5 && Math.abs(prev.height - tH) < 0.5) {
        return prev;
      }
      return { width: tW, height: tH };
    });
  }, [activeIndex]);

  useLayoutEffect(() => {
    measureActive();
  }, [measureActive, options.length, liquidEnabled]);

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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!liquidEnabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const now = performance.now();
    const track = trackRef.current;
    const trackRect = track?.getBoundingClientRect();
    if (trackRect) {
      setDragCenterX(
        Math.max(
          4 + metrics.width / 2,
          Math.min(trackRect.width - 4 - metrics.width / 2, e.clientX - trackRect.left)
        )
      );
    }
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastT: now,
      active: false,
      lastValue: value,
    };
    setShellRebound(false);
    setShellPull({ tx: 0, ty: 0, sx: 1.02, sy: 1.025 });
    setIsPressed(true);
    const idx = resolveOptionIndexAtClientX(e.clientX);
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
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.active) {
      if (Math.hypot(dx, dy) < 4) return;
      state.active = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on unsupported platforms
      }
    }

    const track = trackRef.current;
    if (!track) return;
    const trackRect = track.getBoundingClientRect();
    const pad = 4;
    const half = Math.max(28, metrics.width / 2);
    const minCenter = pad + half;
    const maxCenter = trackRect.width - pad - half;
    const localX = e.clientX - trackRect.left;

    // Rubber-band resistance when pulling beyond left or right edge
    let overshoot = 0;
    let nextCenter = localX;
    if (localX < minCenter) {
      overshoot = localX - minCenter;
      nextCenter = minCenter + rubberBand(overshoot, 24);
    } else if (localX > maxCenter) {
      overshoot = localX - maxCenter;
      nextCenter = maxCenter + rubberBand(overshoot, 24);
    }
    setDragCenterX(nextCenter);

    // Whole capsule stretches elastically toward horizontal & vertical pull (matching video)
    const absOvershoot = Math.abs(overshoot);
    const extraX = Math.min(0.11, (Math.abs(dx) / 220) * 0.045 + (absOvershoot / 70) * 0.075);
    const extraY = Math.min(0.13, (Math.abs(dy) / 120) * 0.11);
    setShellPull({
      tx: rubberBand(dx * 0.13 + overshoot * 0.52, 20),
      ty: rubberBand(dy * 0.32, 14),
      sx: 1.02 + extraX - extraY * 0.3,
      sy: 1.025 + extraY - extraX * 0.28,
    });

    const now = performance.now();
    const dt = Math.max(8, now - state.lastT);
    const vx = (e.clientX - state.lastX) / dt;
    state.lastX = e.clientX;
    state.lastT = now;

    const absV = Math.min(1.8, Math.abs(vx));
    setVelocityStretch(absV * 0.16);
    setVelocitySkew(Math.max(-3.6, Math.min(3.6, vx * 2.1)));

    if (velDecayTimerRef.current !== null) {
      window.clearTimeout(velDecayTimerRef.current);
    }
    velDecayTimerRef.current = window.setTimeout(() => {
      setVelocityStretch(0);
      setVelocitySkew(0);
      velDecayTimerRef.current = null;
    }, 95);

    const idx = resolveOptionIndexAtClientX(e.clientX);
    const nextVal = options[idx]?.value;
    if (nextVal && nextVal !== state.lastValue) {
      state.lastValue = nextVal;
      onChange(nextVal);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const wasDragging = state.active;
    setIsPressed(false);
    setShellRebound(true);
    setShellPull(NEUTRAL_PULL);
    if (reboundTimerRef.current !== null) {
      window.clearTimeout(reboundTimerRef.current);
    }
    reboundTimerRef.current = window.setTimeout(() => {
      setShellRebound(false);
      reboundTimerRef.current = null;
    }, 460);

    if (wasDragging) {
      setIsDragging(false);
      setDragCenterX(null);
      triggerSlideBubble(0);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    } else {
      setDragCenterX(null);
    }
    dragStateRef.current = null;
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
  const thumbLeft =
    liquidEnabled && (isDragging || isPressed) && dragCenterX !== null
      ? dragCenterX - metrics.width / 2
      : metrics.left;

  // Expanded droplet dimensions matching the protruding convex glass lens in the video
  const expandX = isBubbleActive ? 14 + Math.min(18, velocityStretch * 85) : 0;
  const expandY = isBubbleActive ? 11 + Math.min(4, velocityStretch * 14) : 0;
  const lensW = Math.max(0, metrics.width + expandX * 2);
  const lensLeft = thumbLeft - expandX;
  const lensCenterX = thumbLeft + metrics.width / 2;
  const lensScale = isBubbleActive ? 1.16 : 1;

  // Cutout mask on base labels so magnified clone inside the droplet has ZERO double-text
  const maskStart = Math.max(0, lensLeft + 5);
  const maskEnd = lensLeft + lensW - 5;
  const baseLabelsMask =
    isBubbleActive && metrics.ready && lensW > 12
      ? `linear-gradient(to right, #000 0px, #000 ${maskStart.toFixed(1)}px, transparent ${(maskStart + 4).toFixed(1)}px, transparent ${Math.max(maskStart + 4, maskEnd - 4).toFixed(1)}px, #000 ${maskEnd.toFixed(1)}px, #000 100%)`
      : undefined;

  // Exact inverse alignment so the cloned row inside the droplet magnifies straight around the lens center
  const cloneInnerWidth = trackSize.width > 0 ? trackSize.width : '100%';
  const cloneShiftX = -lensLeft;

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
      style={
        liquidEnabled
          ? {
              transform: `translate3d(${shellPull.tx.toFixed(2)}px, ${shellPull.ty.toFixed(2)}px, 0) scaleX(${shellPull.sx.toFixed(3)}) scaleY(${shellPull.sy.toFixed(3)})`,
            }
          : undefined
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      onKeyDown={handleKeyDown}
    >
      {/* Hidden SVG convex glass refraction filter (used gracefully in Chromium/Android WebView) */}
      {liquidEnabled && displacementMapUrl && (
        <svg className="liquid-svg-defs" width="0" height="0" aria-hidden="true">
          <defs>
            <filter
              id="lg-lens-refract"
              x="-8%"
              y="-14%"
              width="116%"
              height="128%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={displacementMapUrl}
                x="0"
                y="0"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="lg-map"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="lg-map"
                scale="18"
                xChannelSelector="R"
                yChannelSelector="G"
                result="lg-disp"
              />
              <feGaussianBlur in="lg-disp" stdDeviation="0.45" result="lg-soft" />
            </filter>
            <filter
              id="lg-capsule-refract"
              x="-4%"
              y="-8%"
              width="108%"
              height="116%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={displacementMapUrl}
                x="0"
                y="0"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="cap-map"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="cap-map"
                scale="10"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}

      {/* Resting pill / lifted protruding crystal magnifying droplet */}
      <div
        className={thumbClass}
        aria-hidden="true"
        style={{
          left: `${lensLeft.toFixed(2)}px`,
          width: metrics.width > 0 ? `${lensW.toFixed(2)}px` : undefined,
          top: isBubbleActive ? `${-expandY}px` : undefined,
          bottom: isBubbleActive ? `${-expandY}px` : undefined,
          transform:
            liquidEnabled && isBubbleActive && velocitySkew !== 0
              ? `skewX(${velocitySkew.toFixed(2)}deg)`
              : undefined,
        }}
      >
        {liquidEnabled && (
          <>
            <span className="liquid-lens-optics" />
            {/* Real clipped magnified clone of icons + labels right inside the convex lens */}
            <div
              className={`liquid-lens-magnifier${isBubbleActive ? ' is-open' : ''}`}
              style={{
                width: typeof cloneInnerWidth === 'number' ? `${cloneInnerWidth}px` : cloneInnerWidth,
                height: `${trackSize.height}px`,
                top: isBubbleActive ? `${expandY.toFixed(1)}px` : '-4px',
                transformOrigin: `${lensCenterX.toFixed(1)}px 50%`,
                transform: `translate3d(${cloneShiftX.toFixed(2)}px, 0, 0) scale(${lensScale})`,
              }}
            >
              {options.map((opt) => {
                const isActive = opt.value === value;
                return (
                  <div
                    key={opt.value}
                    className={`liquid-lens-clone-item${isActive ? ' active' : ''}`}
                  >
                    {opt.icon && <span className="liquid-tab-icon">{opt.icon}</span>}
                    <span className="liquid-tab-label">{opt.label}</span>
                  </div>
                );
              })}
            </div>
            <span className="liquid-tab-thumb-rim" />
          </>
        )}
      </div>

      {/* Real interactive tab buttons (masked out directly under the lifted lens so zero double text) */}
      <div
        className="liquid-tabs-base-row"
        style={
          liquidEnabled && baseLabelsMask
            ? {
                WebkitMaskImage: baseLabelsMask,
                maskImage: baseLabelsMask,
              }
            : undefined
        }
      >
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
