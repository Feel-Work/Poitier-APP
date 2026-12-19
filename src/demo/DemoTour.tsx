import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
} from 'react';
import { isDemoMode, type ClubDemoConfig } from './demoConfig';
import { DemoMascot } from './DemoMascot';
import { resumeDemo, startDemoTimer, useDemoSession } from './demoSession';
import { onTourAction, waitForElement } from './tourEvents';
import { getTourSteps } from './tourSteps';
import './demo.css';
import './demo-tour.css';

const SKIP_DELAY_MS = 15_000;
const WAIT_TIMEOUT_MS = 4_000;
const SPOTLIGHT_PAD = 6;
const VIEWPORT_MARGIN = 12;
const BUBBLE_GAP = 14;
const SETTLE_WINDOW_MS = 550;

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

interface BubblePos {
  left: number;
  top: number;
}

export interface DemoTourProps {
  /** Hook optionnel appelé avant chaque étape (index 0 à 4) pour préparer la bonne vue. */
  onStepEnter?: ((stepIndex: number) => void | Promise<void>) | undefined;
}

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1024, height: 768 };
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function measureSpotlight(el: Element, vp: ViewportSize): SpotlightRect | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const left = Math.max(0, rect.left - SPOTLIGHT_PAD);
  const top = Math.max(0, rect.top - SPOTLIGHT_PAD);
  const right = Math.min(vp.width, rect.right + SPOTLIGHT_PAD);
  const bottom = Math.min(vp.height, rect.bottom + SPOTLIGHT_PAD);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  if (width <= 0 || height <= 0) return null;
  return { left, top, right, bottom, width, height };
}

function isOutsideViewport(el: Element, vp: ViewportSize): boolean {
  const rect = el.getBoundingClientRect();
  const safeMargin = 24;
  return (
    rect.top < safeMargin ||
    rect.left < safeMargin ||
    rect.bottom > vp.height - safeMargin ||
    rect.right > vp.width - safeMargin
  );
}

function computeBubblePosition(
  spot: SpotlightRect | null,
  bubbleW: number,
  bubbleH: number,
  vp: ViewportSize,
): BubblePos {
  const maxLeft = Math.max(VIEWPORT_MARGIN, vp.width - bubbleW - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, vp.height - bubbleH - VIEWPORT_MARGIN);

  if (!spot) {
    return {
      left: Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, (vp.width - bubbleW) / 2)),
      top: Math.min(maxTop, Math.max(VIEWPORT_MARGIN, (vp.height - bubbleH) / 2)),
    };
  }

  const centeredLeft = spot.left + spot.width / 2 - bubbleW / 2;
  const clampedLeft = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, centeredLeft));
  const spaceBelow = vp.height - spot.bottom - BUBBLE_GAP - VIEWPORT_MARGIN;
  const spaceAbove = spot.top - BUBBLE_GAP - VIEWPORT_MARGIN;

  if (spaceBelow >= bubbleH) {
    return { left: clampedLeft, top: Math.min(maxTop, spot.bottom + BUBBLE_GAP) };
  }
  if (spaceAbove >= bubbleH) {
    return { left: clampedLeft, top: Math.max(VIEWPORT_MARGIN, spot.top - bubbleH - BUBBLE_GAP) };
  }

  if (vp.width >= 720) {
    const spaceRight = vp.width - spot.right - BUBBLE_GAP - VIEWPORT_MARGIN;
    const spaceLeft = spot.left - BUBBLE_GAP - VIEWPORT_MARGIN;
    const centeredTop = spot.top + spot.height / 2 - bubbleH / 2;
    const clampedTop = Math.min(maxTop, Math.max(VIEWPORT_MARGIN, centeredTop));
    if (spaceRight >= bubbleW) {
      return { left: Math.min(maxLeft, spot.right + BUBBLE_GAP), top: clampedTop };
    }
    if (spaceLeft >= bubbleW) {
      return { left: Math.max(VIEWPORT_MARGIN, spot.left - bubbleW - BUBBLE_GAP), top: clampedTop };
    }
  }

  if (spaceBelow >= spaceAbove) {
    return { left: clampedLeft, top: Math.min(maxTop, Math.max(VIEWPORT_MARGIN, spot.bottom + BUBBLE_GAP)) };
  }
  return { left: clampedLeft, top: Math.max(VIEWPORT_MARGIN, Math.min(maxTop, spot.top - bubbleH - BUBBLE_GAP)) };
}

function swallowClick(e: MouseEvent<HTMLDivElement>): void {
  e.preventDefault();
  e.stopPropagation();
}

interface DemoTourActiveProps {
  club: ClubDemoConfig;
  expiresAt: number | null;
  onStepEnter?: ((stepIndex: number) => void | Promise<void>) | undefined;
}

function DemoTourActive({ club, expiresAt, onStepEnter }: DemoTourActiveProps): ReactElement {
  const steps = getTourSteps(club.slug);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [phase, setPhase] = useState<'step' | 'done'>('step');
  const [showSkip, setShowSkip] = useState<boolean>(false);
  const [targetEl, setTargetEl] = useState<Element | null>(null);
  const [spot, setSpot] = useState<SpotlightRect | null>(null);
  const [vp, setVp] = useState<ViewportSize>(() => readViewport());
  const [bubblePos, setBubblePos] = useState<BubblePos>({ left: VIEWPORT_MARGIN, top: VIEWPORT_MARGIN });
  const [targetMissing, setTargetMissing] = useState<boolean>(false);

  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const onStepEnterRef = useRef(onStepEnter);
  onStepEnterRef.current = onStepEnter;

  const currentStep = steps[stepIndex];

  const advanceFromStep = useCallback(
    (index: number): void => {
      if (index + 1 >= steps.length) {
        setPhase('done');
        return;
      }
      setStepIndex(index + 1);
    },
    [steps.length],
  );

  // Préparation de la vue, recherche de la cible et abonnement à l'action requise.
  useEffect(() => {
    if (phase !== 'step' || !currentStep) return undefined;

    let cancelled = false;
    let advanced = false;
    let unsubscribe: (() => void) | null = null;

    setShowSkip(false);
    setTargetEl(null);
    setSpot(null);
    setTargetMissing(false);

    const handleAdvance = (): void => {
      if (cancelled || advanced) return;
      advanced = true;
      advanceFromStep(stepIndex);
    };

    const startStep = async (): Promise<void> => {
      const hook = onStepEnterRef.current;
      if (hook) {
        try {
          await hook(stepIndex);
        } catch {
          /* erreur du hook ignorée pour ne pas bloquer le tutoriel */
        }
        if (cancelled) return;
      }

      unsubscribe = onTourAction((actionName) => {
        if (actionName === currentStep.requiredAction) {
          handleAdvance();
        }
      });

      const el = await waitForElement(currentStep.selector, WAIT_TIMEOUT_MS);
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
        el.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'center',
          inline: 'center',
        });
      }
      setTargetEl(el);
      setSpot(measureSpotlight(el, viewport));
    };

    void startStep();

    const skipTimerId = window.setTimeout(() => {
      if (!cancelled) setShowSkip(true);
    }, SKIP_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(skipTimerId);
      if (unsubscribe) unsubscribe();
    };
  }, [phase, stepIndex, currentStep, advanceFromStep]);

  // Suivi du rectangle spotlight (ResizeObserver + scroll/resize + courte fenêtre de stabilisation).
  useEffect(() => {
    if (phase !== 'step' || !targetEl) return undefined;

    let rafId = 0;
    let settleRafId = 0;
    let settleEnd = Date.now() + SETTLE_WINDOW_MS;

    const update = (): void => {
      const nextVp = readViewport();
      setVp(nextVp);
      setSpot(measureSpotlight(targetEl, nextVp));
    };

    const scheduleUpdate = (): void => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update();
      });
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
      resizeObserver.observe(targetEl);
      resizeObserver.observe(document.documentElement);
    }

    window.addEventListener('scroll', scheduleUpdate, { capture: true, passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      settleEnd = 0;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (settleRafId !== 0) window.cancelAnimationFrame(settleRafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('scroll', scheduleUpdate, { capture: true });
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [phase, targetEl]);

  // Repositionnement automatique de la bulle dans le viewport.
  useLayoutEffect(() => {
    if (phase !== 'step') return undefined;
    const node = bubbleRef.current;

    const reposition = (): void => {
      const rect = node ? node.getBoundingClientRect() : null;
      const bw = rect && rect.width > 0 ? rect.width : Math.min(340, vp.width - VIEWPORT_MARGIN * 2);
      const bh = rect && rect.height > 0 ? rect.height : 190;
      setBubblePos(computeBubblePosition(spot, bw, bh, vp));
    };

    reposition();

    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(reposition);
    ro.observe(node);
    return () => ro.disconnect();
  }, [phase, spot, vp, stepIndex, showSkip, targetMissing]);

  if (phase === 'done') {
    const hasActiveTimer = expiresAt !== null;
    const handleFinish = (): void => {
      if (hasActiveTimer) {
        resumeDemo();
      } else {
        startDemoTimer();
      }
    };

    return (
      <div
        className="demo-tour-done"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-tour-done-title"
      >
        <div className="card demo-panel">
          <DemoMascot club={club} size={64} />
          <div className="eyebrow">
            {club.clubName} · {club.mascotName}
          </div>
          <h2 className="page-title" id="demo-tour-done-title">
            Bravo, vous êtes prêt
          </h2>
          <p className="demo-text">
            {hasActiveTimer
              ? 'Vous avez revu les actions essentielles. Votre essai libre est toujours en cours : reprenez votre exploration sans perdre votre avancement.'
              : 'Vous avez parcouru les 5 écrans clés. Lancez maintenant votre essai libre pour explorer les données démo à votre rythme.'}
          </p>
          <button type="button" className="btn primary" onClick={handleFinish}>
            {hasActiveTimer ? 'Reprendre ma démo libre' : 'Lancer mes 15 minutes de démo libre'}
          </button>
        </div>
      </div>
    );
  }

  if (!currentStep) return <></>;

  const bubbleStyle: CSSProperties = {
    left: bubblePos.left,
    top: bubblePos.top,
  };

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
        ref={bubbleRef}
        className="demo-tour-bubble"
        style={bubbleStyle}
        role="dialog"
        aria-live="polite"
        aria-labelledby="demo-tour-step-title"
      >
        <div className="demo-tour-head">
          <DemoMascot club={club} size={44} />
          <div className="demo-tour-meta">
            <span className="eyebrow">{club.mascotName}</span>
            <h2 className="demo-tour-title" id="demo-tour-step-title">
              {currentStep.title}
            </h2>
          </div>
          <span className="num demo-tour-progress">
            {stepIndex + 1} / {steps.length}
          </span>
        </div>

        <p className="demo-tour-message">{currentStep.message}</p>

        <p className="demo-tour-hint">
          {targetMissing
            ? 'Élément introuvable pour le moment. Patientez quelques instants pour passer cette étape.'
            : currentStep.hint}
        </p>

        {showSkip ? (
          <div className="demo-tour-footer">
            <button
              type="button"
              className="demo-tour-skip"
              onClick={() => advanceFromStep(stepIndex)}
            >
              Passer cette étape
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}

export function DemoTour({ onStepEnter }: DemoTourProps): ReactElement | null {
  const session = useDemoSession();
  if (!isDemoMode || !session.active || session.status !== 'tutorial' || !session.club) {
    return null;
  }
  return (
    <DemoTourActive
      key={session.club.slug}
      club={session.club}
      expiresAt={session.expiresAt}
      onStepEnter={onStepEnter}
    />
  );
}
