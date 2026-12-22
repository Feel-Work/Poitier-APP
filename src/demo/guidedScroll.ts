/**
 * Moteur de défilement guidé chorégraphié (`requestAnimationFrame` + `easeInOutCubic`).
 * - Détecte le vrai conteneur scrollable ancêtre (drawer `.sheet-body`, panneau interne ou `window`).
 * - Tient compte des en-têtes sticky (`.topbar` mobile) et d'une marge de sécurité (~80 px).
 * - S'interrompt proprement si l'utilisateur scrolle manuellement (molette, tactile ou clavier).
 */

export type ScrollDirection = 'up' | 'down';

export interface GuidedScrollPlan {
  needed: boolean;
  direction: ScrollDirection;
  container: HTMLElement | Window;
  startScrollTop: number;
  targetScrollTop: number;
  distance: number;
}

export interface GuidedScrollHandle {
  promise: Promise<'completed' | 'interrupted'>;
  cancel: () => void;
}

const SCROLL_INTERRUPT_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Trouve le plus proche ancêtre scrollable verticalement (`overflow-y: auto | scroll | overlay`). */
export function findScrollContainer(el: Element): HTMLElement | Window {
  if (typeof window === 'undefined') return el as unknown as Window;
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if (
      (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
      cur.scrollHeight > cur.clientHeight + 2
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return window;
}

/** Hauteur éventuelle d'un en-tête sticky masquant le haut du conteneur scrollable. */
export function getStickyTopInset(container: HTMLElement | Window): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  if (container === window) {
    const topbar = document.querySelector('.topbar');
    if (topbar) {
      const style = window.getComputedStyle(topbar);
      if (style.display !== 'none' && (style.position === 'sticky' || style.position === 'fixed')) {
        const rect = topbar.getBoundingClientRect();
        if (rect.height > 0 && rect.top <= 4) {
          return Math.ceil(rect.bottom);
        }
      }
    }
    return 0;
  }
  return 0;
}

export function getScrollTop(container: HTMLElement | Window): number {
  if (container === window) {
    return window.scrollY || document.documentElement.scrollTop || 0;
  }
  return (container as HTMLElement).scrollTop;
}

export function setScrollTop(container: HTMLElement | Window, value: number): void {
  if (container === window) {
    window.scrollTo({ top: value, left: window.scrollX, behavior: 'auto' });
  } else {
    (container as HTMLElement).scrollTop = value;
  }
}

export function getMaxScrollTop(container: HTMLElement | Window): number {
  if (container === window) {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollHeight - window.innerHeight);
  }
  const el = container as HTMLElement;
  return Math.max(0, el.scrollHeight - el.clientHeight);
}

/**
 * Évalue si `el` (ou une boîte englobante) est hors de la zone visible de son conteneur scrollable
 * avec une marge de sécurité `marginPx` (80 px par défaut) et calcule le trajet optimal.
 */
export function planGuidedScroll(el: Element, marginPx = 80): GuidedScrollPlan {
  const container = findScrollContainer(el);
  const startScrollTop = getScrollTop(container);
  const maxScrollTop = getMaxScrollTop(container);
  const stickyInset = getStickyTopInset(container);

  const elRect = el.getBoundingClientRect();
  let visTop: number;
  let visBottom: number;
  if (container === window) {
    visTop = stickyInset;
    visBottom = window.innerHeight;
  } else {
    const cRect = (container as HTMLElement).getBoundingClientRect();
    visTop = Math.max(0, cRect.top) + stickyInset;
    visBottom = Math.min(window.innerHeight, cRect.bottom);
  }

  const visHeight = Math.max(120, visBottom - visTop);
  const safeMargin = Math.min(marginPx, Math.floor(visHeight * 0.16));

  const fitsComfortably = elRect.height <= visHeight - safeMargin * 2;
  const alreadyVisible = fitsComfortably
    ? elRect.top >= visTop + safeMargin && elRect.bottom <= visBottom - safeMargin
    : elRect.top >= visTop - 16 &&
      elRect.top <= visTop + safeMargin + 36 &&
      elRect.bottom >= visTop + Math.min(visHeight * 0.45, elRect.height);

  if (alreadyVisible || maxScrollTop <= 2) {
    return {
      needed: false,
      direction: 'down',
      container,
      startScrollTop,
      targetScrollTop: startScrollTop,
      distance: 0,
    };
  }

  // Centre les éléments de taille normale ; ancre en haut (+28 px) les grandes sections (ex. Heatmap + Tableau)
  const desiredTop =
    elRect.height <= visHeight * 0.72
      ? visTop + (visHeight - elRect.height) / 2
      : visTop + 28;
  const rawDelta = elRect.top - desiredTop;
  const targetScrollTop = Math.max(0, Math.min(maxScrollTop, Math.round(startScrollTop + rawDelta)));
  const actualDelta = targetScrollTop - startScrollTop;
  const distance = Math.abs(actualDelta);

  if (distance < 24) {
    return {
      needed: false,
      direction: 'down',
      container,
      startScrollTop,
      targetScrollTop: startScrollTop,
      distance: 0,
    };
  }

  return {
    needed: true,
    direction: actualDelta > 0 ? 'down' : 'up',
    container,
    startScrollTop,
    targetScrollTop,
    distance,
  };
}

/**
 * Exécute le défilement guidé via `requestAnimationFrame` (`easeInOutCubic`, 650–1000 ms).
 * S'interrompt immédiatement si l'utilisateur prend la main (molette, tactile, clavier).
 */
export function runGuidedScroll(plan: GuidedScrollPlan): GuidedScrollHandle {
  if (!plan.needed || typeof window === 'undefined') {
    return {
      promise: Promise.resolve('completed'),
      cancel: () => {},
    };
  }

  if (prefersReducedMotion()) {
    setScrollTop(plan.container, plan.targetScrollTop);
    return {
      promise: Promise.resolve('completed'),
      cancel: () => {},
    };
  }

  const durationMs = Math.round(Math.max(650, Math.min(1000, 520 + plan.distance * 0.45)));
  const startY = plan.startScrollTop;
  const deltaY = plan.targetScrollTop - startY;

  let rafId = 0;
  let finished = false;
  let resolvePromise: ((result: 'completed' | 'interrupted') => void) | null = null;

  const cleanup = (): void => {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    window.removeEventListener('wheel', onManualInput, true);
    window.removeEventListener('touchstart', onManualInput, true);
    window.removeEventListener('keydown', onManualKey, true);
  };

  const finish = (outcome: 'completed' | 'interrupted'): void => {
    if (finished) return;
    finished = true;
    cleanup();
    resolvePromise?.(outcome);
  };

  const onManualInput = (): void => {
    finish('interrupted');
  };

  const onManualKey = (e: KeyboardEvent): void => {
    if (SCROLL_INTERRUPT_KEYS.has(e.key)) {
      finish('interrupted');
    }
  };

  const promise = new Promise<'completed' | 'interrupted'>((resolve) => {
    resolvePromise = resolve;

    window.addEventListener('wheel', onManualInput, { capture: true, passive: true });
    window.addEventListener('touchstart', onManualInput, { capture: true, passive: true });
    window.addEventListener('keydown', onManualKey, { capture: true });

    const startTime = performance.now();

    const tick = (now: number): void => {
      if (finished) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeInOutCubic(progress);
      setScrollTop(plan.container, Math.round(startY + deltaY * eased));

      if (progress >= 1) {
        finish('completed');
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
  });

  return {
    promise,
    cancel: () => finish('interrupted'),
  };
}
