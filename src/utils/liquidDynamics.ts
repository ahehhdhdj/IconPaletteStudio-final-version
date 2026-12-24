const LIQUID_TARGET_SELECTOR = [
  'button:not(.liquid-tab-btn):not(:disabled)',
  '.file-btn',
  '.icon-card',
  '.segmented-control',
  '.batch-mode-grid',
  '.wp-match-filter-bar',
  '.transfer-tabs',
  '.wp-match-card',
  '.theme-preset-card',
  '.preset-btn',
].join(',');

function rubber(val: number, maxShift: number): number {
  const abs = Math.abs(val);
  return Math.sign(val) * ((maxShift * abs) / (abs + maxShift * 2.1));
}

function isScrollableElement(el: HTMLElement): boolean {
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'SELECT' ||
    el.tagName === 'TEXTAREA' ||
    el.classList.contains('icon-del-btn')
  );
}

interface ActiveDrag {
  el: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  rect: DOMRect;
  reboundTimer: number | null;
}

/**
 * Installs a lightweight global pointer listener that makes every Liquid Glass
 * button, pill, segmented track, and icon card elastically inflate, stretch
 * toward the finger/cursor, shift its specular light hotspot, and snap back
 * with spring overshoot on release.
 */
export function installLiquidDynamics(enabled: boolean): () => void {
  if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return () => {};
  }

  let active: ActiveDrag | null = null;
  let moveRafId: number | null = null;
  let pendingX = 0;
  let pendingY = 0;
  const reboundTimers = new WeakMap<HTMLElement, number>();

  const cancelMoveRaf = () => {
    if (moveRafId !== null) {
      window.cancelAnimationFrame(moveRafId);
      moveRafId = null;
    }
  };

  const resetElement = (el: HTMLElement, withRebound: boolean) => {
    el.classList.remove('is-liquid-pressed');
    el.style.removeProperty('--lq-tx');
    el.style.removeProperty('--lq-ty');
    el.style.removeProperty('--lq-sx');
    el.style.removeProperty('--lq-sy');
    el.style.removeProperty('--lq-gx');
    el.style.removeProperty('--lq-gy');
    if (withRebound) {
      el.classList.add('is-liquid-rebound');
      const prev = reboundTimers.get(el);
      if (prev) window.clearTimeout(prev);
      const tid = window.setTimeout(() => {
        el.classList.remove('is-liquid-rebound');
        reboundTimers.delete(el);
      }, 460);
      reboundTimers.set(el, tid);
    }
  };

  const updateHotspot = (el: HTMLElement, clientX: number, clientY: number, rect: DOMRect) => {
    const gx = Math.max(0, Math.min(100, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const gy = Math.max(0, Math.min(100, ((clientY - rect.top) / Math.max(1, rect.height)) * 100));
    el.style.setProperty('--lq-gx', `${gx.toFixed(1)}%`);
    el.style.setProperty('--lq-gy', `${gy.toFixed(1)}%`);
  };

  const flushPointerFrame = () => {
    moveRafId = null;
    if (!active) return;
    const { el, startX, startY, rect } = active;
    const dx = pendingX - startX;
    const dy = pendingY - startY;

    const isTrack =
      el.classList.contains('segmented-control') ||
      el.classList.contains('batch-mode-grid') ||
      el.classList.contains('wp-match-filter-bar') ||
      el.classList.contains('transfer-tabs');
    const isLargeCard = el.classList.contains('icon-card') || rect.width > 240;
    const maxShift = isTrack ? 12 : isLargeCard ? 10 : 18;

    const tx = rubber(dx, maxShift);
    const ty = rubber(dy, maxShift * 0.9);

    const stretchLimit = isTrack ? 0.1 : isLargeCard ? 0.08 : 0.24;
    const normX = Math.min(1, Math.abs(dx) / 68);
    const normY = Math.min(1, Math.abs(dy) / 68);
    const base = isTrack ? 1.03 : isLargeCard ? 1.03 : 1.09;

    const sx = base + normX * stretchLimit - normY * (stretchLimit * 0.42);
    const sy = base + normY * stretchLimit - normX * (stretchLimit * 0.42);

    el.style.setProperty('--lq-tx', `${tx.toFixed(2)}px`);
    el.style.setProperty('--lq-ty', `${ty.toFixed(2)}px`);
    el.style.setProperty('--lq-sx', sx.toFixed(3));
    el.style.setProperty('--lq-sy', sy.toFixed(3));
    updateHotspot(el, pendingX, pendingY, rect);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rawTarget = e.target as HTMLElement | null;
    if (!rawTarget || isScrollableElement(rawTarget)) return;

    const el = rawTarget.closest(LIQUID_TARGET_SELECTOR) as HTMLElement | null;
    if (!el || el.closest('.liquid-tabs')) return;
    if ((el as HTMLButtonElement).disabled) return;

    if (active && active.el !== el) {
      cancelMoveRaf();
      resetElement(active.el, false);
      active = null;
    }

    const rect = el.getBoundingClientRect();
    const isTrack =
      el.classList.contains('segmented-control') ||
      el.classList.contains('batch-mode-grid') ||
      el.classList.contains('wp-match-filter-bar') ||
      el.classList.contains('transfer-tabs');
    const isLargeCard = el.classList.contains('icon-card') || rect.width > 240;

    if (!isLargeCard && !isTrack) {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on unsupported devices
      }
    }

    el.classList.remove('is-liquid-rebound');
    el.classList.add('is-liquid-pressed');
    const baseInflate = isTrack ? 1.03 : isLargeCard ? 1.035 : 1.1;
    el.style.setProperty('--lq-tx', '0px');
    el.style.setProperty('--lq-ty', '0px');
    el.style.setProperty('--lq-sx', baseInflate.toFixed(3));
    el.style.setProperty('--lq-sy', baseInflate.toFixed(3));
    updateHotspot(el, e.clientX, e.clientY, rect);

    active = {
      el,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      reboundTimer: null,
    };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!active || active.pointerId !== e.pointerId) return;
    pendingX = e.clientX;
    pendingY = e.clientY;
    if (moveRafId === null) {
      moveRafId = window.requestAnimationFrame(flushPointerFrame);
    }
  };

  const releaseActive = (e: PointerEvent) => {
    if (!active || active.pointerId !== e.pointerId) return;
    cancelMoveRaf();
    const el = active.el;
    active = null;
    try {
      if (el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    resetElement(el, true);
  };

  const onWindowBlur = () => {
    cancelMoveRaf();
    if (active) {
      resetElement(active.el, false);
      active = null;
    }
  };

  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerup', releaseActive, { passive: true });
  document.addEventListener('pointercancel', releaseActive, { passive: true });
  window.addEventListener('blur', onWindowBlur);

  return () => {
    cancelMoveRaf();
    if (active) {
      resetElement(active.el, false);
      active = null;
    }
    document.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', releaseActive);
    document.removeEventListener('pointercancel', releaseActive);
    window.removeEventListener('blur', onWindowBlur);
  };
}
