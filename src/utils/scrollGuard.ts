let _initialized = false;
let _lastScrollY = 0;
let _lastScrollTs = 0;
let _velocity = 0; // px/ms

function handleScroll(): void {
  const now = performance.now();
  const y = window.scrollY || document.documentElement.scrollTop || 0;
  if (_lastScrollTs > 0) {
    const dt = Math.max(8, now - _lastScrollTs);
    const instVel = Math.abs(y - _lastScrollY) / dt;
    // Fast rise, gentle decay so momentum flicks stay guarded briefly after slowing down
    _velocity = instVel > _velocity ? instVel : _velocity * 0.65 + instVel * 0.35;
  }
  _lastScrollY = y;
  _lastScrollTs = now;
}

export function initScrollGuard(): void {
  if (_initialized || typeof window === 'undefined') return;
  _initialized = true;
  _lastScrollY = window.scrollY || document.documentElement.scrollTop || 0;
  window.addEventListener('scroll', handleScroll, { passive: true });
}

/**
 * Returns true while the page is actively scrolling fast or right after a scroll flick,
 * preventing accidental slider drags and button taps without exposing a setting toggle.
 */
export function isScrollActiveOrFast(): boolean {
  if (typeof window === 'undefined' || _lastScrollTs === 0) return false;
  const elapsed = performance.now() - _lastScrollTs;
  if (elapsed > 260) {
    _velocity = 0;
    return false;
  }
  if (elapsed < 140 && _velocity > 0.06) return true;
  if (_velocity > 0.3) return true;
  return false;
}
