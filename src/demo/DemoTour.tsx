import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
} from 'react';
import {
  openPlayerSheet,
  openQuickCreate,
  resetAppForTutorial,
  setSidebarCreateOpen,
  setSquadAddModal,
  useApp,
} from '../store';
import { DEMO_DURATION_SECONDS, isDemoMode, type ClubDemoConfig } from './demoConfig';
import { DemoMascot, getMascotMouthAnchor, type MascotFacing } from './DemoMascot';
import { resumeDemo, startDemoTimer, useDemoSession } from './demoSession';
import { findRenderedElement, onTourAction, waitForElement, type TourActionName } from './tourEvents';
import {
  getChapterMeta,
  getConclusionCopy,
  getTutorialSteps,
  TOUR_CHAPTERS,
  type TutorialStep,
} from './tutorialSteps';
import './demo.css';
import './demo-tour.css';

const WAIT_TIMEOUT_MS = 4_000;
const SPOTLIGHT_PAD = 8;
const VIEWPORT_MARGIN = 12;
const STAGE_GAP = 16;
const SETTLE_WINDOW_MS = 650;
const MOBILE_STACK_BREAKPOINT = 560;
const COMPACT_DESKTOP_BREAKPOINT = 680;
const MASCOT_TOP_OFFSET = 14;
const MASCOT_LEFT_OFFSET = 16;
const TAIL_CORNER_GUARD = 38;

export interface DemoTourProps {
  /** Hook optionnel routé par `step.requiredAction` avant l'affichage de chaque étape. */
  onStepEnter?: ((action: TourActionName) => void | Promise<void>) | undefined;
}

interface SpotlightRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

type MascotLayout = 'left' | 'right' | 'top' | 'bottom';

interface StagePlacement {
  left: number;
  top: number;
  mascotLayout: MascotLayout;
}

interface BoxSize {
  width: number;
  height: number;
}

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function resolveStageMascotSize(vpWidth: number): number {
  if (vpWidth < MOBILE_STACK_BREAKPOINT) return 74;
  if (vpWidth < COMPACT_DESKTOP_BREAKPOINT) return 80;
  return 104;
}

function measureSpotlight(el: Element, vp: ViewportSize): SpotlightRect | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const left = Math.max(2, rect.left - SPOTLIGHT_PAD);
  const top = Math.max(2, rect.top - SPOTLIGHT_PAD);
  const right = Math.min(vp.width - 2, rect.right + SPOTLIGHT_PAD);
  const bottom = Math.min(vp.height - 2, rect.bottom + SPOTLIGHT_PAD);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  if (width <= 0 || height <= 0) return null;
  return { left, top, right, bottom, width, height };
}

function isOutsideViewport(el: Element, vp: ViewportSize): boolean {
  const rect = el.getBoundingClientRect();
  const safeMargin = 32;
  return (
    rect.top < safeMargin ||
    rect.left < safeMargin ||
    rect.bottom > vp.height - safeMargin ||
    rect.right > vp.width - safeMargin
  );
}

function rectOverlapArea(
  left: number,
  top: number,
  width: number,
  height: number,
  spot: SpotlightRect,
): number {
  const ox = Math.max(0, Math.min(left + width, spot.right) - Math.max(left, spot.left));
  const oy = Math.max(0, Math.min(top + height, spot.bottom) - Math.max(top, spot.top));
  return ox * oy;
}

function computeStagePlacement(
  spot: SpotlightRect | null,
  stageW: number,
  stageH: number,
  vp: ViewportSize,
): StagePlacement {
  const isStacked = vp.width < MOBILE_STACK_BREAKPOINT;
  const maxLeft = Math.max(VIEWPORT_MARGIN, vp.width - stageW - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, vp.height - stageH - VIEWPORT_MARGIN);

  const clampLeft = (x: number): number => Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, x));
  const clampTop = (y: number): number => Math.min(maxTop, Math.max(VIEWPORT_MARGIN, y));

  if (!spot) {
    return {
      left: clampLeft((vp.width - stageW) / 2),
      top: clampTop((vp.height - stageH) / 2),
      mascotLayout: isStacked ? 'top' : 'left',
    };
  }

  const spaceBelow = vp.height - spot.bottom - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceAbove = spot.top - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceRight = vp.width - spot.right - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceLeft = spot.left - STAGE_GAP - VIEWPORT_MARGIN;

  const isTallSideTarget = spot.height > vp.height * 0.5 && spot.width < vp.width * 0.65;

  const pickHorizontalSide = (leftPos: number): 'left' | 'right' => {
    const spotCenterX = spot.left + spot.width / 2;
    const roomOnRight = vp.width - (leftPos + stageW);
    const roomOnLeft = leftPos;
    if (spotCenterX > vp.width * 0.62 && roomOnLeft >= roomOnRight) {
      return 'right';
    }
    if (spot.left < 160 && roomOnRight > roomOnLeft + 80) {
      return 'right';
    }
    return 'left';
  };

  const tryRight = (): StagePlacement | null => {
    if (isStacked || spaceRight < stageW) return null;
    const idealTop = isTallSideTarget
      ? Math.min(maxTop, Math.max(VIEWPORT_MARGIN + 44, vp.height * 0.24))
      : clampTop(spot.top + spot.height / 2 - stageH / 2);
    return {
      left: clampLeft(spot.right + STAGE_GAP),
      top: clampTop(idealTop),
      mascotLayout: 'left',
    };
  };

  const tryLeft = (): StagePlacement | null => {
    if (isStacked || spaceLeft < stageW) return null;
    const idealTop = isTallSideTarget
      ? Math.min(maxTop, Math.max(VIEWPORT_MARGIN + 44, vp.height * 0.24))
      : clampTop(spot.top + spot.height / 2 - stageH / 2);
    return {
      left: clampLeft(spot.left - stageW - STAGE_GAP),
      top: clampTop(idealTop),
      mascotLayout: 'right',
    };
  };

  const tryBelow = (): StagePlacement | null => {
    if (spaceBelow < stageH) return null;
    const left = clampLeft(spot.left + spot.width / 2 - stageW / 2);
    return {
      left,
      top: clampTop(spot.bottom + STAGE_GAP),
      mascotLayout: isStacked ? 'top' : pickHorizontalSide(left),
    };
  };

  const tryAbove = (): StagePlacement | null => {
    if (spaceAbove < stageH) return null;
    const left = clampLeft(spot.left + spot.width / 2 - stageW / 2);
    return {
      left,
      top: clampTop(spot.top - stageH - STAGE_GAP),
      mascotLayout: isStacked ? 'bottom' : pickHorizontalSide(left),
    };
  };

  const order = isTallSideTarget
    ? [tryRight, tryLeft, tryBelow, tryAbove]
    : [tryBelow, tryAbove, tryRight, tryLeft];

  for (const fn of order) {
    const candidate = fn();
    if (candidate) return candidate;
  }

  // Repli contraint : choisit parmi les 4 positions bornées au viewport celle qui minimise le recouvrement du spotlight.
  const centeredLeft = clampLeft(spot.left + spot.width / 2 - stageW / 2);
  const candidates: StagePlacement[] = [
    {
      left: centeredLeft,
      top: clampTop(spot.bottom + STAGE_GAP),
      mascotLayout: isStacked ? 'top' : pickHorizontalSide(centeredLeft),
    },
    {
      left: centeredLeft,
      top: clampTop(spot.top - stageH - STAGE_GAP),
      mascotLayout: isStacked ? 'bottom' : pickHorizontalSide(centeredLeft),
    },
  ];

  if (!isStacked) {
    candidates.push(
      {
        left: clampLeft(spot.right + STAGE_GAP),
        top: clampTop(spot.top + spot.height / 2 - stageH / 2),
        mascotLayout: 'left',
      },
      {
        left: clampLeft(spot.left - stageW - STAGE_GAP),
        top: clampTop(spot.top + spot.height / 2 - stageH / 2),
        mascotLayout: 'right',
      },
    );
  }

  let best = candidates[0];
  let bestOverlap = rectOverlapArea(best.left, best.top, stageW, stageH, spot);
  for (let i = 1; i < candidates.length; i += 1) {
    const c = candidates[i];
    const ov = rectOverlapArea(c.left, c.top, stageW, stageH, spot);
    if (ov < bestOverlap) {
      best = c;
      bestOverlap = ov;
    }
  }
  return best;
}

interface SpeechBubbleTailProps {
  layout: MascotLayout;
  offsetPx: number;
}

/**
 * Queue de bulle de BD organique (courbes de Bézier SVG) en bordure continue
 * (même fond --surface-elevated et même contour que la bulle, zéro glow),
 * pointant directement vers la gueule de la mascotte.
 */
function SpeechBubbleTail({ layout, offsetPx }: SpeechBubbleTailProps): ReactElement {
  if (layout === 'left') {
    return (
      <svg
        className="demo-tour-tail demo-tour-tail-left"
        style={{ top: offsetPx - 15 }}
        width={22}
        height={30}
        viewBox="0 0 22 30"
        aria-hidden="true"
      >
        <path
          className="demo-tour-tail-fill"
          d="M 22 3 C 15 5.5, 8 10, 1.5 15 C 9.5 15.8, 16 19.5, 22 26.5 Z"
        />
        <path
          className="demo-tour-tail-stroke"
          d="M 21 3.3 C 14.8 5.7, 8 10.1, 1.5 15 C 9.5 15.8, 15.8 19.4, 21 25.8"
        />
      </svg>
    );
  }

  if (layout === 'right') {
    return (
      <svg
        className="demo-tour-tail demo-tour-tail-right"
        style={{ top: offsetPx - 15 }}
        width={22}
        height={30}
        viewBox="0 0 22 30"
        aria-hidden="true"
      >
        <path
          className="demo-tour-tail-fill"
          d="M 0 3 C 7 5.5, 14 10, 20.5 15 C 12.5 15.8, 6 19.5, 0 26.5 Z"
        />
        <path
          className="demo-tour-tail-stroke"
          d="M 1 3.3 C 7.2 5.7, 14 10.1, 20.5 15 C 12.5 15.8, 6.2 19.4, 1 25.8"
        />
      </svg>
    );
  }

  if (layout === 'top') {
    return (
      <svg
        className="demo-tour-tail demo-tour-tail-top"
        style={{ left: offsetPx - 15 }}
        width={30}
        height={22}
        viewBox="0 0 30 22"
        aria-hidden="true"
      >
        <path
          className="demo-tour-tail-fill"
          d="M 4 22 C 6.5 15, 10.5 8, 15 1.5 C 16.2 9.5, 20 16, 27 22 Z"
        />
        <path
          className="demo-tour-tail-stroke"
          d="M 4.4 21 C 6.7 14.8, 10.6 8, 15 1.5 C 16.2 9.5, 19.9 15.8, 26.4 21"
        />
      </svg>
    );
  }

  return (
    <svg
      className="demo-tour-tail demo-tour-tail-bottom"
      style={{ left: offsetPx - 15 }}
      width={30}
      height={22}
      viewBox="0 0 30 22"
      aria-hidden="true"
    >
      <path
        className="demo-tour-tail-fill"
        d="M 4 0 C 6.5 7, 10.5 14, 15 20.5 C 16.2 12.5, 20 6, 27 0 Z"
      />
      <path
        className="demo-tour-tail-stroke"
        d="M 4.4 1 C 6.7 7.2, 10.6 14, 15 20.5 C 16.2 12.5, 19.9 6.2, 26.4 1"
      />
    </svg>
  );
}

function swallowClick(e: MouseEvent<HTMLDivElement>): void {
  e.preventDefault();
  e.stopPropagation();
}

interface DemoTourActiveProps {
  club: ClubDemoConfig;
  hasStartedTimer: boolean;
  onStepEnter?: ((action: TourActionName) => void | Promise<void>) | undefined;
}

function DemoTourActive({ club, hasStartedTimer, onStepEnter }: DemoTourActiveProps): ReactElement {
  const { demoCreatedPlayerName } = useApp();
  const steps = useMemo(
    () => getTutorialSteps(club.slug, demoCreatedPlayerName),
    [club.slug, demoCreatedPlayerName],
  );
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [targetEl, setTargetEl] = useState<Element | null>(null);
  const [spot, setSpot] = useState<SpotlightRect | null>(null);
  const [vp, setVp] = useState<ViewportSize>(() => readViewport());
  const [placement, setPlacement] = useState<StagePlacement>(() => ({
    left: VIEWPORT_MARGIN,
    top: VIEWPORT_MARGIN,
    mascotLayout: readViewport().width < MOBILE_STACK_BREAKPOINT ? 'top' : 'left',
  }));
  const [bubbleSize, setBubbleSize] = useState<BoxSize>({ width: 360, height: 220 });
  const [targetMissing, setTargetMissing] = useState<boolean>(false);
  const [inputCompleted, setInputCompleted] = useState<boolean>(false);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const bubbleWrapRef = useRef<HTMLDivElement | null>(null);
  const onStepEnterRef = useRef(onStepEnter);
  onStepEnterRef.current = onStepEnter;

  const isConclusion = stepIndex >= steps.length;
  const currentStep: TutorialStep | undefined = isConclusion ? undefined : steps[stepIndex];
  const stepId = currentStep?.id ?? null;
  const stepRequiredAction = currentStep?.requiredAction ?? null;
  const stepSelector = currentStep?.targetSelector ?? null;
  const stepInteractionMode = currentStep?.interactionMode ?? null;

  const goToStep = useCallback(
    (nextIndex: number): void => {
      const clamped = Math.max(0, Math.min(steps.length, nextIndex));
      setConfirmExit(false);
      setInputCompleted(false);
      setStepIndex(clamped);
    },
    [steps.length],
  );

  const handleFinishTour = useCallback(
    (returnToDashboard: boolean): void => {
      setSquadAddModal(null);
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      if (returnToDashboard) {
        resetAppForTutorial();
      }
      if (hasStartedTimer) {
        resumeDemo();
      } else {
        startDemoTimer();
      }
    },
    [hasStartedTimer],
  );

  // Préparation de la vue via onStepEnter(requiredAction), recherche résiliente de la cible et écoute de l'action.
  useEffect(() => {
    if (isConclusion) {
      setSquadAddModal(null);
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTargetEl(null);
      setSpot(null);
      return undefined;
    }
    if (!stepId || !stepRequiredAction) return undefined;

    let cancelled = false;
    let advanced = false;
    let unsubscribe: (() => void) | null = null;

    setTargetEl(null);
    setSpot(null);
    setTargetMissing(false);
    setInputCompleted(false);
    setConfirmExit(false);

    const handleAdvance = (): void => {
      if (cancelled || advanced) return;
      advanced = true;
      goToStep(stepIndex + 1);
    };

    const runStep = async (): Promise<void> => {
      const hook = onStepEnterRef.current;
      if (hook) {
        try {
          await hook(stepRequiredAction);
        } catch {
          /* erreur ignorée pour ne jamais bloquer le tutoriel */
        }
        if (cancelled) return;
      }

      if (stepInteractionMode === 'modal') {
        return;
      }

      unsubscribe = onTourAction((actionName) => {
        if (actionName !== stepRequiredAction || cancelled) return;
        if (stepInteractionMode === 'input') {
          setInputCompleted(true);
        } else {
          handleAdvance();
        }
      });

      if (!stepSelector) {
        return;
      }

      const el = await waitForElement(stepSelector, WAIT_TIMEOUT_MS);
      if (cancelled || advanced) return;

      if (!el) {
        setTargetMissing(true);
        return;
      }

      const viewport = readViewport();
      setVp(viewport);
      if (isOutsideViewport(el, viewport)) {
        const reduced =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const isTall = el.getBoundingClientRect().height > viewport.height * 0.42;
        el.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: isTall ? 'start' : 'center',
          inline: 'nearest',
        });
      }
      setTargetEl(el);
      setSpot(measureSpotlight(el, viewport));
    };

    void runStep();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [isConclusion, stepIndex, stepId, stepRequiredAction, stepSelector, stepInteractionMode, goToStep]);

  // Suivi continu du rectangle spotlight (ResizeObserver + scroll/resize + ré-acquisition si remount).
  useEffect(() => {
    if (isConclusion || !stepSelector || stepInteractionMode === 'modal') return undefined;

    let rafId = 0;
    let settleRafId = 0;
    let settleEnd = Date.now() + SETTLE_WINDOW_MS;
    let activeEl: Element | null = targetEl;

    const update = (): void => {
      if (!activeEl || !activeEl.isConnected) {
        const refound = findRenderedElement(stepSelector);
        if (refound) {
          activeEl = refound;
          setTargetEl(refound);
          setTargetMissing(false);
        }
      }
      const nextVp = readViewport();
      setVp(nextVp);
      setSpot(activeEl ? measureSpotlight(activeEl, nextVp) : null);
    };

    const scheduleUpdate = (): void => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update();
      });
    };

    const handleResize = (): void => {
      if (activeEl && activeEl.isConnected) {
        const nextVp = readViewport();
        if (isOutsideViewport(activeEl, nextVp)) {
          const isTall = activeEl.getBoundingClientRect().height > nextVp.height * 0.42;
          activeEl.scrollIntoView({
            behavior: 'auto',
            block: isTall ? 'start' : 'center',
            inline: 'nearest',
          });
        }
      }
      scheduleUpdate();
    };

    const settle = (): void => {
      update();
      if (Date.now() < settleEnd) {
        settleRafId = window.requestAnimationFrame(settle);
      } else {
        settleRafId = 0;
      }
    };

    settleRafId = window.requestAnimationFrame(settle);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
    if (resizeObserver) {
      if (activeEl) resizeObserver.observe(activeEl);
      resizeObserver.observe(document.documentElement);
    }

    window.addEventListener('scroll', scheduleUpdate, { capture: true, passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      settleEnd = 0;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (settleRafId !== 0) window.cancelAnimationFrame(settleRafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('scroll', scheduleUpdate, { capture: true });
      window.removeEventListener('resize', handleResize);
    };
  }, [isConclusion, stepSelector, stepInteractionMode, targetEl]);

  // Repositionnement intelligent de l'ensemble composite (Mascotte + Queue + Bulle) dans le viewport.
  useLayoutEffect(() => {
    if (isConclusion || stepInteractionMode === 'modal') return undefined;
    const node = stageRef.current;
    const bubbleNode = bubbleWrapRef.current;

    const reposition = (): void => {
      const rect = node ? node.getBoundingClientRect() : null;
      const sw =
        rect && rect.width > 0 ? rect.width : Math.min(488, vp.width - VIEWPORT_MARGIN * 2);
      const sh = rect && rect.height > 0 ? rect.height : 240;
      const next = computeStagePlacement(spot, sw, sh, vp);
      setPlacement((prev) =>
        Math.abs(prev.left - next.left) < 0.5 &&
        Math.abs(prev.top - next.top) < 0.5 &&
        prev.mascotLayout === next.mascotLayout
          ? prev
          : next,
      );

      if (bubbleNode) {
        const br = bubbleNode.getBoundingClientRect();
        if (br.width > 0 && br.height > 0) {
          const bw = Math.round(br.width);
          const bh = Math.round(br.height);
          setBubbleSize((prev) =>
            prev.width === bw && prev.height === bh ? prev : { width: bw, height: bh },
          );
        }
      }
    };

    reposition();

    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(reposition);
    ro.observe(node);
    if (bubbleNode) ro.observe(bubbleNode);
    return () => ro.disconnect();
  }, [isConclusion, stepInteractionMode, spot, vp, stepIndex, targetMissing, inputCompleted, confirmExit]);

  // Touche Échap pour proposer de quitter sans bloquer.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !isConclusion) {
        setConfirmExit((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConclusion]);

  /* ===================== ÉCRAN FINAL (CONCLUSION) ===================== */
  if (isConclusion) {
    const conclusionCopy = getConclusionCopy(club.slug, demoCreatedPlayerName);
    const isNarrowModal = vp.width < COMPACT_DESKTOP_BREAKPOINT;
    const modalMascotSize = isNarrowModal ? 84 : 108;
    const modalAnchor = getMascotMouthAnchor(conclusionCopy.pose, 'right');
    const modalTailLayout: MascotLayout = isNarrowModal ? 'top' : 'left';
    const modalTailOffset = isNarrowModal
      ? Math.max(36, Math.round(14 + modalMascotSize * modalAnchor.xRatio))
      : Math.max(38, Math.round(8 + modalMascotSize * modalAnchor.yRatio + modalAnchor.offsetY));

    return (
      <div
        className="demo-tour-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-tour-modal-title"
      >
        <div className="demo-tour-modal-card">
          <div className="demo-tour-modal-dialogue">
            <div className="demo-tour-modal-mascot" aria-hidden="true">
              <DemoMascot
                club={club}
                pose={conclusionCopy.pose}
                variant="stage"
                facing="right"
                size={modalMascotSize}
              />
            </div>

            <div className="demo-tour-modal-speech">
              <SpeechBubbleTail layout={modalTailLayout} offsetPx={modalTailOffset} />
              <div className="demo-tour-modal-kicker">
                <span className="eyebrow">
                  {club.clubName} · {club.mascotName}
                </span>
                <span className="num demo-tour-progress">
                  {steps.length} / {steps.length}
                </span>
              </div>

              <h2 className="page-title demo-tour-modal-title" id="demo-tour-modal-title">
                {conclusionCopy.title}
              </h2>

              <p className="demo-tour-modal-desc">{conclusionCopy.description}</p>
            </div>
          </div>

          <ul className="demo-tour-chapter-chips" aria-label="Chapitres de la visite">
            {TOUR_CHAPTERS.map((ch) => (
              <li key={ch.id} className="demo-tour-chapter-chip done">
                <span className="demo-tour-chapter-num num">{ch.order}</span>
                <span>{ch.shortLabel}</span>
              </li>
            ))}
          </ul>

          <div className="demo-tour-modal-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => handleFinishTour(true)}
              >
                {hasStartedTimer
                  ? 'Reprendre ma démo libre'
                  : 'Lancer mes 15 minutes de démo libre'}
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => goToStep(steps.length - 1)}
              >
                Revenir à l’étape précédente
              </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentStep) return <></>;

  const chapterMeta = getChapterMeta(currentStep.chapter);

  /* ===================== ÉTAPES GUIDÉES AVEC SPOTLIGHT + MASCOTTE + BULLE ===================== */
  const mascotSize = resolveStageMascotSize(vp.width);
  const mascotFacing: MascotFacing = placement.mascotLayout === 'right' ? 'left' : 'right';
  const mouthAnchor = getMascotMouthAnchor(currentStep.pose, mascotFacing);
  const isHorizontalLayout =
    placement.mascotLayout === 'left' || placement.mascotLayout === 'right';

  const rawTailOffset = isHorizontalLayout
    ? MASCOT_TOP_OFFSET + mascotSize * mouthAnchor.yRatio + mouthAnchor.offsetY
    : MASCOT_LEFT_OFFSET + mascotSize * mouthAnchor.xRatio;
  const maxTailOffset = Math.max(
    TAIL_CORNER_GUARD,
    (isHorizontalLayout ? bubbleSize.height : bubbleSize.width) - TAIL_CORNER_GUARD,
  );
  const tailOffsetPx = Math.max(
    TAIL_CORNER_GUARD,
    Math.min(maxTailOffset, Math.round(rawTailOffset)),
  );

  const stageStyle: CSSProperties = {
    left: placement.left,
    top: placement.top,
  };

  const chapterIndex = TOUR_CHAPTERS.findIndex((c) => c.id === currentStep.chapter);
  const canPrev = stepIndex > 0;
  const isClickStep = currentStep.interactionMode === 'click';
  const isInputStep = currentStep.interactionMode === 'input';

  const hintText = targetMissing
    ? 'Élément en cours de chargement ou masqué sur cet écran. Vous pouvez passer cette étape librement.'
    : isInputStep && inputCompleted && currentStep.inputDoneHint
      ? currentStep.inputDoneHint
      : currentStep.actionHint ?? '';

  return (
    <>
      {spot ? (
        <>
          <div
            className="demo-tour-blocker"
            style={{ top: 0, left: 0, width: '100%', height: spot.top }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-blocker"
            style={{
              top: spot.bottom,
              left: 0,
              width: '100%',
              height: Math.max(0, vp.height - spot.bottom),
            }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-blocker"
            style={{ top: spot.top, left: 0, width: spot.left, height: spot.height }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-blocker"
            style={{
              top: spot.top,
              left: spot.right,
              width: Math.max(0, vp.width - spot.right),
              height: spot.height,
            }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-ring"
            style={{
              top: spot.top,
              left: spot.left,
              width: spot.width,
              height: spot.height,
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div
          className="demo-tour-blocker demo-tour-blocker-full"
          onClick={swallowClick}
          aria-hidden="true"
        />
      )}

      <div
        ref={stageRef}
        className={`demo-tour-stage mascot-layout-${placement.mascotLayout}`}
        style={stageStyle}
        role="dialog"
        aria-live="polite"
        aria-labelledby="demo-tour-step-title"
      >
        <div className="demo-tour-mascot-slot" aria-hidden="true">
          <DemoMascot
            club={club}
            pose={currentStep.pose}
            variant="stage"
            facing={mascotFacing}
            size={mascotSize}
          />
        </div>

        <div className="demo-tour-speech-col">
          <div ref={bubbleWrapRef} key={currentStep.id} className="demo-tour-bubble-wrap">
            <SpeechBubbleTail layout={placement.mascotLayout} offsetPx={tailOffsetPx} />
            <div className="demo-tour-bubble">
              <div className="demo-tour-topbar">
                <span className="eyebrow demo-tour-chapter-label">{chapterMeta.label}</span>
                <div className="demo-tour-topbar-right">
                  <span className="num demo-tour-progress">
                    Étape {stepIndex + 1} / {steps.length}
                  </span>
                  <button
                    type="button"
                    className="demo-tour-close-btn"
                    onClick={() => setConfirmExit((v) => !v)}
                    aria-label="Quitter le tutoriel"
                    title="Quitter le tutoriel"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* Barre de progression par chapitres */}
              <div
                className="demo-tour-chapters-bar"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={steps.length}
                aria-valuenow={stepIndex + 1}
                aria-label={`Progression du tutoriel : étape ${stepIndex + 1} sur ${steps.length}`}
              >
                {TOUR_CHAPTERS.map((ch, idx) => {
                  const stateClass =
                    idx < chapterIndex ? 'done' : idx === chapterIndex ? 'active' : '';
                  return (
                    <span
                      key={ch.id}
                      className={`demo-tour-chapter-seg ${stateClass}`.trim()}
                      title={ch.label}
                    />
                  );
                })}
              </div>

              <h2 className="demo-tour-title" id="demo-tour-step-title">
                {currentStep.title}
              </h2>

              <p className="demo-tour-message">{currentStep.description}</p>

              {hintText ? (
                <p
                  className={`demo-tour-hint${isInputStep && inputCompleted ? ' is-done' : ''}`}
                >
                  {hintText}
                </p>
              ) : null}
            </div>
          </div>

          {confirmExit ? (
            <div className="demo-tour-exit-confirm">
              <span>Quitter le guide et passer en démo libre ?</span>
              <div className="demo-tour-exit-actions">
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => setConfirmExit(false)}
                >
                  Rester
                </button>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => handleFinishTour(false)}
                >
                  Démo libre
                </button>
              </div>
            </div>
          ) : (
            <div className="demo-tour-controls">
              <div className="demo-tour-footer-left">
                {canPrev ? (
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={() => goToStep(stepIndex - 1)}
                  >
                    Précédent
                  </button>
                ) : null}
                <button
                  type="button"
                  className="demo-tour-link-btn"
                  onClick={() => setConfirmExit(true)}
                >
                  Quitter le tuto
                </button>
              </div>

              <div className="demo-tour-footer-right">
                {isClickStep ? (
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={() => goToStep(stepIndex + 1)}
                  >
                    Passer l’étape
                  </button>
                ) : isInputStep ? (
                  <>
                    {!inputCompleted ? (
                      <button
                        type="button"
                        className="demo-tour-link-btn"
                        onClick={() => goToStep(stepIndex + 1)}
                      >
                        Passer l’étape
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={`btn sm ${inputCompleted ? 'primary' : 'ghost'}`}
                      onClick={() => goToStep(stepIndex + 1)}
                    >
                      Suivant
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn sm primary"
                    onClick={() => goToStep(stepIndex + 1)}
                  >
                    Suivant
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export function DemoTour({ onStepEnter }: DemoTourProps): ReactElement | null {
  const session = useDemoSession();
  if (!isDemoMode || !session.active || session.status !== 'tutorial' || !session.club) {
    return null;
  }
  const hasStartedTimer =
    session.expiresAt !== null ||
    (session.pausedRemainingMs !== null &&
      session.pausedRemainingMs < DEMO_DURATION_SECONDS * 1000);
  return (
    <DemoTourActive
      key={`${session.club.slug}-${session.tutorialRunId}`}
      club={session.club}
      hasStartedTimer={hasStartedTimer}
      onStepEnter={onStepEnter}
    />
  );
}
