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
import { MascotFigure } from './DemoMascot';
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

interface StagePlacement {
  left: number;
  top: number;
  mascotSide: 'left' | 'right';
}

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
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

function computeStagePlacement(
  spot: SpotlightRect | null,
  stageW: number,
  stageH: number,
  vp: ViewportSize,
): StagePlacement {
  const maxLeft = Math.max(VIEWPORT_MARGIN, vp.width - stageW - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, vp.height - stageH - VIEWPORT_MARGIN);

  const clampLeft = (x: number): number => Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, x));
  const clampTop = (y: number): number => Math.min(maxTop, Math.max(VIEWPORT_MARGIN, y));

  if (!spot) {
    return {
      left: clampLeft((vp.width - stageW) / 2),
      top: clampTop((vp.height - stageH) / 2),
      mascotSide: 'left',
    };
  }

  const spaceBelow = vp.height - spot.bottom - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceAbove = spot.top - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceRight = vp.width - spot.right - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceLeft = spot.left - STAGE_GAP - VIEWPORT_MARGIN;

  const isTallSideTarget = spot.height > vp.height * 0.5 && spot.width < vp.width * 0.65;

  const pickHorizontalMascotSide = (leftPos: number): 'left' | 'right' => {
    if (vp.width < 680) return 'left';
    const roomOnRight = vp.width - (leftPos + stageW);
    const roomOnLeft = leftPos;
    if (spot.left < 160 && roomOnRight > roomOnLeft + 80) {
      return 'right';
    }
    return 'left';
  };

  const tryRight = (): StagePlacement | null => {
    if (spaceRight < stageW) return null;
    const idealTop = isTallSideTarget
      ? Math.min(maxTop, Math.max(VIEWPORT_MARGIN + 44, vp.height * 0.24))
      : clampTop(spot.top + spot.height / 2 - stageH / 2);
    return {
      left: clampLeft(spot.right + STAGE_GAP),
      top: clampTop(idealTop),
      mascotSide: 'left',
    };
  };

  const tryLeft = (): StagePlacement | null => {
    if (spaceLeft < stageW) return null;
    const idealTop = isTallSideTarget
      ? Math.min(maxTop, Math.max(VIEWPORT_MARGIN + 44, vp.height * 0.24))
      : clampTop(spot.top + spot.height / 2 - stageH / 2);
    return {
      left: clampLeft(spot.left - stageW - STAGE_GAP),
      top: clampTop(idealTop),
      mascotSide: 'left',
    };
  };

  const tryBelow = (): StagePlacement | null => {
    if (spaceBelow < stageH) return null;
    const left = clampLeft(spot.left + spot.width / 2 - stageW / 2);
    return {
      left,
      top: clampTop(spot.bottom + STAGE_GAP),
      mascotSide: pickHorizontalMascotSide(left),
    };
  };

  const tryAbove = (): StagePlacement | null => {
    if (spaceAbove < stageH) return null;
    const left = clampLeft(spot.left + spot.width / 2 - stageW / 2);
    return {
      left,
      top: clampTop(spot.top - stageH - STAGE_GAP),
      mascotSide: pickHorizontalMascotSide(left),
    };
  };

  const order = isTallSideTarget
    ? [tryRight, tryLeft, tryBelow, tryAbove]
    : [tryBelow, tryAbove, tryRight, tryLeft];

  for (const fn of order) {
    const candidate = fn();
    if (candidate) return candidate;
  }

  const centeredLeft = clampLeft(spot.left + spot.width / 2 - stageW / 2);
  if (spaceRight >= spaceBelow && spaceRight >= spaceAbove && vp.width >= 760) {
    return {
      left: clampLeft(spot.right + STAGE_GAP),
      top: clampTop(spot.top),
      mascotSide: 'left',
    };
  }
  if (spaceLeft >= spaceBelow && spaceLeft >= spaceAbove && vp.width >= 760) {
    return {
      left: clampLeft(spot.left - stageW - STAGE_GAP),
      top: clampTop(spot.top),
      mascotSide: 'left',
    };
  }
  if (spaceBelow >= spaceAbove) {
    return {
      left: centeredLeft,
      top: clampTop(spot.bottom + STAGE_GAP),
      mascotSide: pickHorizontalMascotSide(centeredLeft),
    };
  }
  return {
    left: centeredLeft,
    top: clampTop(spot.top - stageH - STAGE_GAP),
    mascotSide: pickHorizontalMascotSide(centeredLeft),
  };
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
  const [placement, setPlacement] = useState<StagePlacement>({
    left: VIEWPORT_MARGIN,
    top: VIEWPORT_MARGIN,
    mascotSide: 'left',
  });
  const [targetMissing, setTargetMissing] = useState<boolean>(false);
  const [inputCompleted, setInputCompleted] = useState<boolean>(false);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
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

  // Repositionnement intelligent de l'ensemble (Mascotte + Carte) dans le viewport.
  useLayoutEffect(() => {
    if (isConclusion || stepInteractionMode === 'modal') return undefined;
    const node = stageRef.current;

    const reposition = (): void => {
      const rect = node ? node.getBoundingClientRect() : null;
      const sw =
        rect && rect.width > 0 ? rect.width : Math.min(480, vp.width - VIEWPORT_MARGIN * 2);
      const sh = rect && rect.height > 0 ? rect.height : 240;
      setPlacement(computeStagePlacement(spot, sw, sh, vp));
    };

    reposition();

    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(reposition);
    ro.observe(node);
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

    return (
      <div
        className="demo-tour-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-tour-modal-title"
      >
        <div className="demo-tour-modal-card">
          <div className="demo-tour-modal-hero">
            <MascotFigure club={club} variant="modal" height={206} />
          </div>

          <div className="demo-tour-modal-body">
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
      </div>
    );
  }

  if (!currentStep) return <></>;

  const chapterMeta = getChapterMeta(currentStep.chapter);

  /* ===================== ÉTAPES GUIDÉES AVEC SPOTLIGHT + MASCOTTE ===================== */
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
        key={currentStep.id}
        className={`demo-tour-stage mascot-on-${placement.mascotSide}`}
        style={stageStyle}
        role="dialog"
        aria-live="polite"
        aria-labelledby="demo-tour-step-title"
      >
        <div className="demo-tour-mascot-slot" aria-hidden="true">
          <MascotFigure
            club={club}
            variant="companion"
            side={placement.mascotSide}
            height={146}
          />
        </div>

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
            <div className="demo-tour-footer">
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
