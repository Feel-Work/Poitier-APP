import { useEffect, useRef, useState } from 'react';
import { findScrollContainer, getStickyTopInset } from './guidedScroll';
import { findRenderedElement } from './tourEvents';

export interface SpotlightGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  ry: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface UseSpotlightTrackerOptions {
  enabled: boolean;
  stepId: string | null;
  route: string | null;
  /** Sélecteur unique ou liste de sélecteurs (union des bounding boxes). */
  targetSelector: string | readonly string[] | null;
  /** Élément précis ciblé par la flèche directionnelle (défaut : `targetSelector`). */
  pointerSelector?: string | null;
  /** True sur les étapes de navigation sidebar/menu (conserve un repère doux sur le menu). */
  isNavStep?: boolean;
  /** Marge autour de la cible (défaut : 6 px, 4 px sur nav, 0 px sur tiroir `.sheet-panel`). */
  padding?: number;
  /** Suspend l'affichage pendant le scroll guidé ou le montage d'une nouvelle route. */
  suspended?: boolean;
  /** Active l'interpolation fluide courte (~220 ms) lors d'un changement d'étape sur la même page. */
  allowStepTransition?: boolean;
}

export interface SpotlightTrackerResult {
  rect: SpotlightGeometry | null;
  contextRect: SpotlightGeometry | null;
  pointerTargetRect: SpotlightGeometry | null;
  targetEl: Element | null;
  activeSheetEl: Element | null;
  viewport: ViewportSize;
  visible: boolean;
  missing: boolean;
}

const DEFAULT_PAD = 6;
const NAV_PAD = 4;
const DESKTOP_SIDEBAR_BP = 960;
const INTERP_DURATION_MS = 220;
const SETTLE_WINDOW_MS = 500;

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function parseRadiusPx(el: Element): number {
  if (typeof window === 'undefined') return 10;
  const style = window.getComputedStyle(el);
  const raw = style.borderTopLeftRadius || style.borderRadius || '';
  const match = raw.match(/[\d.]+/);
  if (!match) return 0;
  const value = Number.parseFloat(match[0]);
  return Number.isFinite(value) ? value : 0;
}

function findOpenSheetPanel(): Element | null {
  if (typeof document === 'undefined') return null;
  const panels = document.querySelectorAll('.sheet-backdrop .sheet-panel');
  for (let i = panels.length - 1; i >= 0; i -= 1) {
    const panel = panels[i];
    if (!panel) continue;
    const rect = panel.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return panel;
    }
  }
  return null;
}

/** Résout un ou plusieurs sélecteurs vers tous les éléments rendus (dimensions > 0). */
function resolveTargetElements(selector: string | readonly string[] | null): Element[] {
  if (!selector || typeof document === 'undefined') return [];
  const selectors = typeof selector === 'string' ? [selector] : selector;
  const out: Element[] = [];
  const seen = new Set<Element>();
  for (const sel of selectors) {
    const el = findRenderedElement(sel);
    if (el && !seen.has(el)) {
      seen.add(el);
      out.push(el);
    }
  }
  return out;
}

/**
 * Calcule le rectangle de clipping visible pour un élément en intersectant
 * tous ses ancêtres scrollables (`overflow-y: auto | scroll | overlay`) et le viewport
 * (en tenant compte d'un éventuel header sticky).
 */
function computeClipBounds(
  el: Element,
  vp: ViewportSize,
  edge: number,
): { left: number; top: number; right: number; bottom: number } {
  const stickyTop = getStickyTopInset(window);
  let left = edge;
  let top = Math.max(edge, stickyTop);
  let right = vp.width - edge;
  let bottom = vp.height - edge;

  // Ne clippe pas contre `.topbar` si la cible est dans le menu/sidebar/sheet
  if (el.closest('.sidebar, .bottom-nav, .sheet-panel')) {
    top = edge;
  }

  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    const ox = style.overflowX;
    const clipsY =
      (oy === 'auto' || oy === 'scroll' || oy === 'overlay' || oy === 'hidden' || oy === 'clip') &&
      cur.scrollHeight > cur.clientHeight + 2;
    const clipsX =
      (ox === 'auto' || ox === 'scroll' || ox === 'overlay' || ox === 'hidden' || ox === 'clip') &&
      cur.scrollWidth > cur.clientWidth + 2;

    if (clipsY || clipsX) {
      const cr = cur.getBoundingClientRect();
      if (clipsY && cr.height > 0) {
        top = Math.max(top, cr.top);
        bottom = Math.min(bottom, cr.bottom);
      }
      if (clipsX && cr.width > 0) {
        left = Math.max(left, cr.left);
        right = Math.min(right, cr.right);
      }
    }
    cur = cur.parentElement;
  }

  return { left, top, right, bottom };
}

/** Mesure l'union des bounding boxes, hérite du borderRadius et applique le clipping parent. */
function measureElements(
  elements: readonly Element[],
  vp: ViewportSize,
  pad: number,
  edge: number,
): SpotlightGeometry | null {
  if (elements.length === 0) return null;

  let minLeft = Number.POSITIVE_INFINITY;
  let minTop = Number.POSITIVE_INFINITY;
  let maxRight = Number.NEGATIVE_INFINITY;
  let maxBottom = Number.NEGATIVE_INFINITY;

  for (const el of elements) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.left < minLeft) minLeft = r.left;
    if (r.top < minTop) minTop = r.top;
    if (r.right > maxRight) maxRight = r.right;
    if (r.bottom > maxBottom) maxBottom = r.bottom;
  }

  if (!Number.isFinite(minLeft) || maxRight <= minLeft || maxBottom <= minTop) {
    return null;
  }

  const primary = elements[0];
  const clip = computeClipBounds(primary, vp, edge);

  const x0 = Math.max(clip.left, minLeft - pad);
  const y0 = Math.max(clip.top, minTop - pad);
  const x1 = Math.min(clip.right, maxRight + pad);
  const y1 = Math.min(clip.bottom, maxBottom + pad);

  const width = Math.max(0, x1 - x0);
  const height = Math.max(0, y1 - y0);
  if (width < 2 || height < 2) return null;

  const baseRadius = parseRadiusPx(primary);
  const rawRadius = baseRadius > 0 ? baseRadius + Math.round(pad * 0.45) : 10;
  const maxR = Math.min(width, height) / 2;
  const r = Math.min(maxR, Math.max(4, rawRadius));

  return { x: x0, y: y0, width, height, rx: r, ry: r };
}

function measureNavContext(vp: ViewportSize): SpotlightGeometry | null {
  if (typeof document === 'undefined') return null;
  if (vp.width >= DESKTOP_SIDEBAR_BP) {
    const navEl = document.querySelector('.sidebar-nav');
    if (navEl) return measureElements([navEl], vp, 6, 4);
  } else {
    const qcList = document.querySelector('.qc-menu-list');
    if (qcList) return measureElements([qcList], vp, 8, 4);
    const bottomNav = document.querySelector('.bottom-nav');
    if (bottomNav) return measureElements([bottomNav], vp, 0, 0);
  }
  return null;
}

function geomClose(a: SpotlightGeometry | null, b: SpotlightGeometry | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.x - b.x) < 0.4 &&
    Math.abs(a.y - b.y) < 0.4 &&
    Math.abs(a.width - b.width) < 0.4 &&
    Math.abs(a.height - b.height) < 0.4 &&
    Math.abs(a.rx - b.rx) < 0.4
  );
}

function lerpGeom(a: SpotlightGeometry, b: SpotlightGeometry, t: number): SpotlightGeometry {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    width: a.width + (b.width - a.width) * t,
    height: a.height + (b.height - a.height) * t,
    rx: a.rx + (b.rx - a.rx) * t,
    ry: a.ry + (b.ry - a.ry) * t,
  };
}

/**
 * Moteur de tracking temps réel haute précision (zéro lag au scroll, capture-phase scroll,
 * ResizeObserver sur cible + conteneur scrollable, MutationObserver + fenêtre de settling 500 ms,
 * clipping parent, union de bounding boxes et interpolation courte sur changement d'étape même page).
 */
export function useSpotlightTracker({
  enabled,
  stepId,
  route,
  targetSelector,
  pointerSelector = null,
  isNavStep = false,
  padding,
  suspended = false,
  allowStepTransition = true,
}: UseSpotlightTrackerOptions): SpotlightTrackerResult {
  const [state, setState] = useState<SpotlightTrackerResult>(() => ({
    rect: null,
    contextRect: null,
    pointerTargetRect: null,
    targetEl: null,
    activeSheetEl: null,
    viewport: readViewport(),
    visible: false,
    missing: false,
  }));

  const displayedRectRef = useRef<SpotlightGeometry | null>(null);
  const prevStepMetaRef = useRef<{ stepId: string | null; route: string | null }>({
    stepId: null,
    route: null,
  });

  useEffect(() => {
    if (!enabled || !stepId || !targetSelector) {
      displayedRectRef.current = null;
      prevStepMetaRef.current = { stepId: null, route: null };
      setState((prev) =>
        prev.rect === null && !prev.visible && !prev.missing
          ? prev
          : {
              rect: null,
              contextRect: null,
              pointerTargetRect: null,
              targetEl: null,
              activeSheetEl: null,
              viewport: readViewport(),
              visible: false,
              missing: false,
            },
      );
      return undefined;
    }

    if (suspended) {
      // Garde le spotlight masqué (opacité 0) pendant le scroll guidé ou le montage d'une nouvelle route
      setState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return undefined;
    }

    const prevMeta = prevStepMetaRef.current;
    const isSamePageStepChange =
      allowStepTransition &&
      prevMeta.stepId !== null &&
      prevMeta.stepId !== stepId &&
      prevMeta.route === route &&
      displayedRectRef.current !== null;
    prevStepMetaRef.current = { stepId, route };

    let cancelled = false;
    let rafId = 0;
    let settleRafId = 0;
    let interpRafId = 0;
    let settleUntil = performance.now() + SETTLE_WINDOW_MS;
    let missingSince = 0;
    let lastSheetEl: Element | null = isNavStep ? null : findOpenSheetPanel();
    let observedTargets: Element[] = [];
    let observedScrollParent: HTMLElement | null = null;
    let didInitialMeasure = false;

    const cancelInterp = (): void => {
      if (interpRafId !== 0) {
        window.cancelAnimationFrame(interpRafId);
        interpRafId = 0;
      }
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            cancelInterp();
            scheduleUpdate();
          })
        : null;

    const targetMutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            cancelInterp();
            startSettle(SETTLE_WINDOW_MS);
            scheduleUpdate();
          })
        : null;

    const syncObservers = (els: Element[]): void => {
      const primary = els[0] ?? null;
      const scrollContainer = primary ? findScrollContainer(primary) : null;
      const scrollEl = scrollContainer instanceof HTMLElement ? scrollContainer : null;

      const sameTargets =
        els.length === observedTargets.length &&
        els.every((el, idx) => el === observedTargets[idx]);
      if (sameTargets && scrollEl === observedScrollParent) return;

      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver.observe(document.documentElement);
        for (const el of els) resizeObserver.observe(el);
        if (scrollEl) resizeObserver.observe(scrollEl);
      }

      if (targetMutationObserver) {
        targetMutationObserver.disconnect();
        for (const el of els) {
          targetMutationObserver.observe(el, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['open', 'class', 'style', 'aria-expanded', 'hidden'],
          });
        }
      }

      observedTargets = els;
      observedScrollParent = scrollEl;
    };

    const commit = (
      nextRect: SpotlightGeometry | null,
      nextContext: SpotlightGeometry | null,
      nextPointer: SpotlightGeometry | null,
      primaryEl: Element | null,
      openSheet: Element | null,
      vp: ViewportSize,
      isVisible: boolean,
      isMissing: boolean,
    ): void => {
      displayedRectRef.current = nextRect;
      setState((prev) => {
        if (
          prev.visible === isVisible &&
          prev.missing === isMissing &&
          prev.targetEl === primaryEl &&
          prev.activeSheetEl === openSheet &&
          prev.viewport.width === vp.width &&
          prev.viewport.height === vp.height &&
          geomClose(prev.rect, nextRect) &&
          geomClose(prev.contextRect, nextContext) &&
          geomClose(prev.pointerTargetRect, nextPointer)
        ) {
          return prev;
        }
        return {
          rect: nextRect,
          contextRect: nextContext,
          pointerTargetRect: nextPointer,
          targetEl: primaryEl,
          activeSheetEl: openSheet,
          viewport: vp,
          visible: isVisible,
          missing: isMissing,
        };
      });
    };

    const runStepInterpolation = (
      fromRect: SpotlightGeometry,
      toRect: SpotlightGeometry,
      nextContext: SpotlightGeometry | null,
      nextPointer: SpotlightGeometry | null,
      primaryEl: Element | null,
      openSheet: Element | null,
      vp: ViewportSize,
    ): void => {
      cancelInterp();
      const startTime = performance.now();

      const stepFrame = (now: number): void => {
        if (cancelled) return;
        const p = Math.min(1, (now - startTime) / INTERP_DURATION_MS);
        const eased = easeOutCubic(p);
        const cur = lerpGeom(fromRect, toRect, eased);
        commit(cur, nextContext, nextPointer, primaryEl, openSheet, vp, true, false);
        if (p < 1) {
          interpRafId = window.requestAnimationFrame(stepFrame);
        } else {
          interpRafId = 0;
        }
      };

      interpRafId = window.requestAnimationFrame(stepFrame);
    };

    const measureNow = (instant: boolean): void => {
      if (cancelled) return;
      const vp = readViewport();

      let elements = resolveTargetElements(targetSelector);
      let activeSheet: Element | null = null;
      let effectiveIsSheet = false;

      if (!isNavStep) {
        const openSheet = findOpenSheetPanel();
        if (openSheet) {
          const isStepOwnSheet = elements.length === 1 && elements[0] === openSheet;
          if (!isStepOwnSheet) {
            activeSheet = openSheet;
            elements = [openSheet];
          }
          effectiveIsSheet = true;
        }
      }

      if (!effectiveIsSheet && elements.length === 1 && elements[0].classList.contains('sheet-panel')) {
        effectiveIsSheet = true;
      }

      syncObservers(elements);

      if (elements.length === 0) {
        if (missingSince === 0) {
          missingSince = performance.now();
          startSettle(400);
        } else if (performance.now() - missingSince > 350) {
          commit(null, null, null, null, null, vp, false, true);
        }
        return;
      }

      missingSince = 0;
      const resolvedPad =
        padding !== undefined
          ? padding
          : effectiveIsSheet
            ? 0
            : isNavStep
              ? NAV_PAD
              : DEFAULT_PAD;
      const edge = effectiveIsSheet ? 0 : 4;

      const measured = measureElements(elements, vp, resolvedPad, edge);
      if (!measured) {
        return;
      }

      const contextRect = isNavStep ? measureNavContext(vp) : null;

      // Élément pointé par la flèche directionnelle
      let pointerRect: SpotlightGeometry | null = null;
      if (!activeSheet) {
        if (pointerSelector) {
          const pEl = findRenderedElement(pointerSelector);
          if (pEl) {
            pointerRect = measureElements([pEl], vp, 2, 2);
          }
        } else {
          pointerRect = measured;
        }
      }

      const primaryEl = elements[0] ?? null;

      if (!didInitialMeasure) {
        didInitialMeasure = true;
        if (
          !instant &&
          isSamePageStepChange &&
          displayedRectRef.current &&
          !geomClose(displayedRectRef.current, measured)
        ) {
          runStepInterpolation(
            displayedRectRef.current,
            measured,
            contextRect,
            pointerRect,
            primaryEl,
            activeSheet,
            vp,
          );
          return;
        }
      }

      commit(measured, contextRect, pointerRect, primaryEl, activeSheet, vp, true, false);
    };

    const scheduleUpdate = (instant = true): void => {
      if (instant) cancelInterp();
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        measureNow(instant);
      });
    };

    const settle = (): void => {
      if (cancelled) return;
      // Ne perturbe pas une interpolation de changement d'étape en cours
      if (interpRafId === 0) {
        measureNow(true);
      }
      if (performance.now() < settleUntil) {
        settleRafId = window.requestAnimationFrame(settle);
      } else {
        settleRafId = 0;
      }
    };

    const startSettle = (durationMs: number): void => {
      settleUntil = Math.max(settleUntil, performance.now() + durationMs);
      if (settleRafId === 0) {
        settleRafId = window.requestAnimationFrame(settle);
      }
    };

    // Capture-phase scroll : suit INSTANTANÉMENT tous les conteneurs internes + window (0 ms de lag)
    const onCaptureScroll = (): void => {
      cancelInterp();
      scheduleUpdate(true);
    };

    const onResize = (): void => {
      cancelInterp();
      startSettle(260);
      scheduleUpdate(true);
    };

    const bodyObserver =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver(() => {
            if (!isNavStep) {
              const nextSheet = findOpenSheetPanel();
              if (nextSheet !== lastSheetEl) {
                lastSheetEl = nextSheet;
                cancelInterp();
                measureNow(true);
                startSettle(SETTLE_WINDOW_MS);
                return;
              }
            }
            startSettle(320);
            scheduleUpdate(true);
          })
        : null;

    if (bodyObserver && document.body) {
      bodyObserver.observe(document.body, { childList: true, subtree: true });
    }

    // Mesure initiale + fenêtre de settling 500 ms (suit les animations CSS / tiroirs frame par frame)
    measureNow(false);
    settleRafId = window.requestAnimationFrame(settle);

    window.addEventListener('scroll', onCaptureScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      cancelled = true;
      cancelInterp();
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (settleRafId !== 0) window.cancelAnimationFrame(settleRafId);
      resizeObserver?.disconnect();
      targetMutationObserver?.disconnect();
      bodyObserver?.disconnect();
      window.removeEventListener('scroll', onCaptureScroll, { capture: true });
      window.removeEventListener('resize', onResize);
    };
  }, [
    enabled,
    stepId,
    route,
    targetSelector,
    pointerSelector,
    isNavStep,
    padding,
    suspended,
    allowStepTransition,
  ]);

  return state;
}
