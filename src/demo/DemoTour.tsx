import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react';
import {
  goToMedical,
  goToRpe,
  openPlayerSheet,
  openQuickCreate,
  resetAppForTutorial,
  setClubInfoOpen,
  setMatchesSubTab,
  setSidebarCreateOpen,
  setSquadAddModal,
  setTab,
  setTestsSubTab,
  setTourNavTarget,
  setTourRouteLock,
  useApp,
} from '../store';
import type { TabId } from '../types';
import { DEMO_DURATION_SECONDS, isDemoMode, type ClubDemoConfig } from './demoConfig';
import { DemoMascot, preloadMascotPoses } from './DemoMascot';
import { resumeDemo, startDemoTimer, useDemoSession } from './demoSession';
import {
  planGuidedScroll,
  runGuidedScroll,
  type GuidedScrollHandle,
  type ScrollDirection,
} from './guidedScroll';
import {
  emitCloseOverlays,
  findPrimaryRenderedElement,
  findRenderedElement,
  onTourAction,
  waitForElement,
} from './tourEvents';
import { TourPointerArrow } from './TourPointerArrow';
import { TourScrollIndicator } from './TourScrollIndicator';
import { TourSpotlightSvg } from './TourSpotlightSvg';
import {
  getChapterMeta,
  getConclusionCopy,
  getIntroCopy,
  getTutorialSteps,
  TOUR_CHAPTERS,
  type TutorialStep,
} from './tutorialSteps';
import {
  useSpotlightTracker,
  type SpotlightGeometry,
  type ViewportSize,
} from './useSpotlightTracker';
import './demo.css';
import './demo-tour.css';

const WAIT_TIMEOUT_MS = 3_500;
const FOCUS_PULSE_CLASS = 'demo-tour-action-pulse';
const DESKTOP_SIDEBAR_BREAKPOINT = 960;
const VIEWPORT_CLAMP_MARGIN = 12;
const LOCKED_INTERACTIVE_SELECTOR =
  'button, a, [role="button"], .tap, .li, .pcard, .dispo-tile';

export interface DemoTourProps {
  /** Hook optionnel routé par `step.id` avant l'affichage de chaque étape. */
  onStepEnter?: ((stepId: string) => void | Promise<void>) | undefined;
}

interface StagePos {
  x: number;
  y: number;
}

interface StageSize {
  width: number;
  height: number;
}

interface LockedTipState {
  text: string;
  x: number;
  y: number;
  placement: 'above' | 'below';
  pulseKey: number;
}

interface ScrollIndicatorState {
  visible: boolean;
  direction: ScrollDirection;
}

function nextAnimationFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function clampStagePos(pos: StagePos, size: StageSize, vp: ViewportSize): StagePos {
  const maxX = Math.max(VIEWPORT_CLAMP_MARGIN, vp.width - size.width - VIEWPORT_CLAMP_MARGIN);
  const maxY = Math.max(VIEWPORT_CLAMP_MARGIN, vp.height - size.height - VIEWPORT_CLAMP_MARGIN);
  return {
    x: Math.round(Math.max(VIEWPORT_CLAMP_MARGIN, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(VIEWPORT_CLAMP_MARGIN, Math.min(maxY, pos.y))),
  };
}

function rectOverlapArea(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): number {
  const ox = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return ox * oy;
}

function readSidebarWidth(vp: ViewportSize): number {
  if (vp.width < DESKTOP_SIDEBAR_BREAKPOINT || typeof document === 'undefined') return 0;
  const side = document.querySelector('.sidebar');
  if (!side) return 292;
  const r = side.getBoundingClientRect();
  return r.width > 0 ? Math.ceil(r.width) : 292;
}

/**
 * Calcule le meilleur emplacement initial anti-collision pour le bloc [Grand'Goule + Bulle]
 * afin de ne jamais recouvrir la sidebar pendant une étape nav, ni le centre de la cible/flèche,
 * ni un tiroir latéral ouvert (`.sheet-panel`).
 */
function computeAutoStagePos(
  size: StageSize,
  vp: ViewportSize,
  spotRect: SpotlightGeometry | null,
  pointerRect: SpotlightGeometry | null,
  isNavStep: boolean,
  hasOpenSheet: boolean,
): StagePos {
  const pad = 22;
  const sw = size.width;
  const sh = size.height;

  // Mobile / petit écran : bas centré (ou haut si la cible est dans le tiers inférieur)
  if (vp.width < DESKTOP_SIDEBAR_BREAKPOINT) {
    const centeredX = (vp.width - sw) / 2;
    const targetInBottom =
      spotRect !== null && spotRect.y + spotRect.height > vp.height - sh - 24;
    const rawY = targetInBottom ? 16 : vp.height - sh - 14;
    return clampStagePos({ x: centeredX, y: rawY }, size, vp);
  }

  const sidebarW = readSidebarWidth(vp);

  // Si un tiroir latéral droit (.sheet-panel) est ouvert : ancrage propre juste à gauche du tiroir
  if (hasOpenSheet && spotRect && spotRect.x >= sw + 32) {
    const besideSheetX = spotRect.x - sw - 26;
    const besideSheetY = Math.max(pad, Math.min(vp.height - sh - pad, vp.height - sh - 28));
    return clampStagePos({ x: besideSheetX, y: besideSheetY }, size, vp);
  }

  const candidates: { pos: StagePos; bias: number }[] = [
    // Bas-droite : zone la plus dégagée pour les onglets sidebar et en-têtes
    { pos: { x: vp.width - sw - pad, y: vp.height - sh - pad }, bias: 0 },
    // Haut-droite : idéal si la cible occupe la moitié inférieure (ex. Heatmap / Tableau)
    { pos: { x: vp.width - sw - pad, y: pad }, bias: 8 },
    // Juste à droite de la sidebar, aligné en bas : idéal si bouton cible à droite en haut
    { pos: { x: sidebarW + 24, y: vp.height - sh - pad }, bias: 14 },
    // Juste à droite de la sidebar, aligné en haut
    { pos: { x: sidebarW + 24, y: pad }, bias: 22 },
    // Coin bas-gauche (hors étapes nav)
    { pos: { x: pad, y: vp.height - sh - pad }, bias: isNavStep ? 400 : 28 },
    // Milieu-droite
    { pos: { x: vp.width - sw - pad, y: Math.round((vp.height - sh) / 2) }, bias: 16 },
  ];

  // Si une cible étroite est à droite, ajoute un candidat juste à gauche d'elle
  if (spotRect && spotRect.x > sw + 44) {
    candidates.push({
      pos: {
        x: spotRect.x - sw - 54,
        y: Math.max(pad, Math.min(vp.height - sh - pad, spotRect.y - 40)),
      },
      bias: 12,
    });
  }

  const avoidBoxes: { rect: { x: number; y: number; width: number; height: number }; weight: number }[] = [];

  if (spotRect) {
    avoidBoxes.push({
      rect: {
        x: spotRect.x - 10,
        y: spotRect.y - 10,
        width: spotRect.width + 20,
        height: spotRect.height + 20,
      },
      weight: 1.0,
    });
  }
  if (pointerRect) {
    avoidBoxes.push({
      rect: {
        x: pointerRect.x - 62,
        y: pointerRect.y - 44,
        width: pointerRect.width + 124,
        height: pointerRect.height + 88,
      },
      weight: 3.5,
    });
  }
  if (isNavStep && sidebarW > 0) {
    avoidBoxes.push({
      rect: { x: 0, y: 0, width: sidebarW + 64, height: vp.height },
      weight: 5.0,
    });
  }

  let bestPos = clampStagePos(candidates[0].pos, size, vp);
  let bestScore = Number.POSITIVE_INFINITY;

  for (const cand of candidates) {
    const clamped = clampStagePos(cand.pos, size, vp);
    const box = { x: clamped.x, y: clamped.y, width: sw, height: sh };
    let score = cand.bias * 1000;
    for (const avoid of avoidBoxes) {
      score += rectOverlapArea(box, avoid.rect) * avoid.weight;
    }
    if (score < bestScore) {
      bestScore = score;
      bestPos = clamped;
    }
  }

  return bestPos;
}

function findLockedControl(target: Element | null): HTMLElement | null {
  if (!target) return null;
  if (target.closest('.demo-tour-stage, .demo-tour-modal-backdrop')) return null;

  const explicit = target.closest('[data-tour-locked]');
  if (explicit instanceof HTMLElement) return explicit;

  const lockedZone = target.closest('[data-tour-clicks-locked="true"]');
  if (lockedZone) {
    const interactive = target.closest(LOCKED_INTERACTIVE_SELECTOR);
    if (interactive instanceof HTMLElement && lockedZone.contains(interactive)) {
      return interactive;
    }
  }
  return null;
}

function computeTipPosition(
  el: HTMLElement,
  vp: ViewportSize,
): Pick<LockedTipState, 'x' | 'y' | 'placement'> {
  const rect = el.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const x = Math.min(vp.width - 116, Math.max(116, centerX));
  const preferAbove = rect.top > 48;
  return {
    x,
    y: preferAbove ? rect.top - 8 : Math.min(vp.height - 16, rect.bottom + 8),
    placement: preferAbove ? 'above' : 'below',
  };
}

function GripIcon(): ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="5.5" cy="3.5" r="1.35" />
      <circle cx="10.5" cy="3.5" r="1.35" />
      <circle cx="5.5" cy="8" r="1.35" />
      <circle cx="10.5" cy="8" r="1.35" />
      <circle cx="5.5" cy="12.5" r="1.35" />
      <circle cx="10.5" cy="12.5" r="1.35" />
    </svg>
  );
}

function ResetPosIcon(): ReactElement {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

interface DemoTourActiveProps {
  club: ClubDemoConfig;
  hasStartedTimer: boolean;
  onStepEnter?: ((stepId: string) => void | Promise<void>) | undefined;
}

function DemoTourActive({
  club,
  hasStartedTimer,
  onStepEnter,
}: DemoTourActiveProps): ReactElement {
  const { demoCreatedPlayerName } = useApp();
  const steps = useMemo(
    () => getTutorialSteps(club.slug, demoCreatedPlayerName),
    [club.slug, demoCreatedPlayerName],
  );

  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPreparingStep, setIsPreparingStep] = useState<boolean>(false);
  const [actionCompleted, setActionCompleted] = useState<boolean>(false);
  const [lockedTip, setLockedTip] = useState<LockedTipState | null>(null);
  const [scrollIndicator, setScrollIndicator] = useState<ScrollIndicatorState>({
    visible: false,
    direction: 'down',
  });

  // Drag & Drop libre du bloc [Grand'Goule + Bulle]
  const stageRef = useRef<HTMLElement | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 368, height: 420 });
  const [userPos, setUserPos] = useState<StagePos | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const onStepEnterRef = useRef(onStepEnter);
  onStepEnterRef.current = onStepEnter;
  const lockedTipTimerRef = useRef<number | null>(null);
  const didGuidedScrollRef = useRef<boolean>(false);

  const isIntro = !hasStarted;
  const isConclusion = hasStarted && stepIndex >= steps.length;
  const currentStep: TutorialStep | undefined =
    isIntro || isConclusion ? undefined : steps[stepIndex];
  const stepId = currentStep?.id ?? null;
  const stepRoute = currentStep?.route ?? null;
  const stepNavTargetTab = currentStep?.navTargetTab ?? null;
  const stepRequiredAction = currentStep?.requiredAction ?? null;
  const stepOptionalAction = currentStep?.optionalAction ?? null;
  const stepResetAction = currentStep?.resetAction ?? null;
  const stepSelector = currentStep?.targetSelector ?? null;
  const stepFocusSelector = currentStep?.focusSelector ?? null;
  const stepPointerSelector = currentStep?.pointerSelector ?? null;
  const stepInteractionMode = currentStep?.interactionMode ?? null;
  const stepLockSpotlightClicks = Boolean(currentStep?.lockSpotlightClicks);
  const isNavStep = stepInteractionMode === 'nav';

  // Préchargement immédiat des 9 variantes détourées de Grand'Goule dès le montage du tour
  useEffect(() => {
    preloadMascotPoses();
  }, []);

  // Moteur de tracking haute précision SVG + Capture-phase Scroll + Observers
  const tracker = useSpotlightTracker({
    enabled: !isIntro && !isConclusion && Boolean(stepId),
    stepId,
    route: stepRoute,
    targetSelector: stepSelector,
    pointerSelector: stepPointerSelector,
    isNavStep,
    padding: currentStep?.spotlightPadding,
    suspended: isPreparingStep,
    allowStepTransition: !didGuidedScrollRef.current,
  });

  const targetMissing = tracker.missing && !isPreparingStep;
  const activeSheetEl = tracker.activeSheetEl;
  const hasOpenSheet =
    Boolean(activeSheetEl) || Boolean(tracker.targetEl?.classList.contains('sheet-panel'));

  const requiresAction =
    Boolean(stepRequiredAction) &&
    (stepInteractionMode === 'click' ||
      stepInteractionMode === 'input' ||
      stepInteractionMode === 'nav');
  const canAdvance = !requiresAction || actionCompleted || targetMissing;
  const isActionLocked = requiresAction && !actionCompleted && !targetMissing;
  const isActionDone = (requiresAction || Boolean(stepOptionalAction)) && actionCompleted;

  // Classe globale sur body pendant le tour
  useEffect(() => {
    document.body.classList.add('demo-tour-active');
    return () => {
      document.body.classList.remove('demo-tour-active');
      setTourRouteLock(null);
      setTourNavTarget(null);
    };
  }, []);

  // Verrouillage strict des routes parasites + surbrillance de l'onglet cible dans le menu
  useEffect(() => {
    if (isIntro || isConclusion || !stepRoute) {
      setTourRouteLock(null);
      setTourNavTarget(null);
      return;
    }
    if (isNavStep && stepNavTargetTab) {
      setTourNavTarget(stepNavTargetTab);
      setTourRouteLock([stepRoute, stepNavTargetTab]);
      return;
    }
    setTourNavTarget(null);
    setTourRouteLock(stepRoute);
  }, [isIntro, isConclusion, stepRoute, isNavStep, stepNavTargetTab]);

  // Mesure temps réel des dimensions du bloc compagnon pour un clamping viewport strict
  useLayoutEffect(() => {
    if (isIntro || isConclusion) return undefined;
    const node = stageRef.current;
    if (!node) return undefined;

    const readSize = (): void => {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - r.width) < 1 && Math.abs(prev.height - r.height) < 1
            ? prev
            : { width: Math.ceil(r.width), height: Math.ceil(r.height) },
        );
      }
    };

    readSize();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(readSize);
    ro.observe(node);
    return () => ro.disconnect();
  }, [isIntro, isConclusion, stepId]);

  // Re-clamp automatique si l'utilisateur redimensionne la fenêtre après avoir déplacé la bulle
  useEffect(() => {
    setUserPos((prev) => {
      if (!prev) return prev;
      const next = clampStagePos(prev, stageSize, tracker.viewport);
      return next.x === prev.x && next.y === prev.y ? prev : next;
    });
  }, [stageSize, tracker.viewport]);

  const closeAllOverlays = useCallback((): void => {
    setSquadAddModal(null);
    openPlayerSheet(null);
    openQuickCreate(null);
    setSidebarCreateOpen(false);
    setClubInfoOpen(false);
    emitCloseOverlays();
  }, []);

  const goToStep = useCallback(
    (nextIndex: number): void => {
      const clamped = Math.max(0, Math.min(steps.length, nextIndex));
      const nextStep = steps[clamped];
      if (!nextStep?.keepOverlaysOnEnter) {
        closeAllOverlays();
      }
      setLockedTip(null);
      setActionCompleted(false);
      setScrollIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      setStepIndex(clamped);
    },
    [steps, closeAllOverlays],
  );

  const handleFinishTour = useCallback(
    (returnToDashboard: boolean): void => {
      setTourRouteLock(null);
      setTourNavTarget(null);
      closeAllOverlays();
      setLockedTip(null);
      if (returnToDashboard) {
        resetAppForTutorial();
      }
      if (hasStartedTimer) {
        resumeDemo();
      } else {
        startDemoTimer();
      }
    },
    [closeAllOverlays, hasStartedTimer],
  );

  const handleFinishToModule = useCallback(
    (targetTab: TabId): void => {
      setTourRouteLock(null);
      setTourNavTarget(null);
      closeAllOverlays();
      setLockedTip(null);
      if (targetTab === 'medical') {
        goToMedical('injuries');
      } else if (targetTab === 'rpe') {
        goToRpe('donnees');
      } else if (targetTab === 'tests') {
        setTestsSubTab('board');
        setTab('tests');
      } else if (targetTab === 'matches') {
        setMatchesSubTab('lineup');
        setTab('matches');
      } else {
        setTab(targetTab);
      }
      if (hasStartedTimer) {
        resumeDemo();
      } else {
        startDemoTimer();
      }
    },
    [closeAllOverlays, hasStartedTimer],
  );

  // Orchestration d'entrée d'étape : hook onStepEnter -> montage cible -> scroll guidé chorégraphié -> verrouillage spotlight + flèche
  useEffect(() => {
    if (isIntro) {
      return undefined;
    }
    if (isConclusion) {
      closeAllOverlays();
      setLockedTip(null);
      setScrollIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return undefined;
    }
    if (!stepId) return undefined;

    let cancelled = false;
    let advanced = false;
    let unsubscribe: (() => void) | null = null;
    let activeScrollHandle: GuidedScrollHandle | null = null;

    setActionCompleted(false);
    setIsPreparingStep(true);
    didGuidedScrollRef.current = false;

    const handleAdvance = (): void => {
      if (cancelled || advanced) return;
      advanced = true;
      goToStep(stepIndex + 1);
    };

    if (stepRequiredAction || stepOptionalAction) {
      unsubscribe = onTourAction((actionName) => {
        if (cancelled) return;
        if (stepResetAction && actionName === stepResetAction) {
          setActionCompleted(false);
          return;
        }
        if (stepOptionalAction && actionName === stepOptionalAction) {
          setActionCompleted(true);
          return;
        }
        if (!stepRequiredAction || actionName !== stepRequiredAction) return;
        if (stepInteractionMode === 'input') {
          setActionCompleted(true);
        } else {
          setActionCompleted(true);
          handleAdvance();
        }
      });
    }

    const runStep = async (): Promise<void> => {
      const hook = onStepEnterRef.current;
      if (hook) {
        try {
          await hook(stepId);
        } catch {
          /* erreur ignorée pour ne jamais bloquer le tutoriel */
        }
        if (cancelled || advanced) return;
      }

      if (!stepSelector) {
        setIsPreparingStep(false);
        return;
      }

      const primaryEl = await waitForElement(stepSelector, WAIT_TIMEOUT_MS);
      if (cancelled || advanced) return;

      if (!primaryEl) {
        setIsPreparingStep(false);
        return;
      }

      // Laisse le navigateur terminer le layout après changement de vue ou ouverture de tiroir
      await nextAnimationFrame();
      if (cancelled || advanced) return;

      // Scroll guidé chorégraphié si la cible (ou le bouton d'action à l'intérieur d'un tiroir) est hors écran
      if (!isNavStep) {
        const focusEl = stepFocusSelector ? findRenderedElement(stepFocusSelector) : null;
        const isSheetPanel = primaryEl.classList.contains('sheet-panel');
        const scrollCandidate = isSheetPanel ? focusEl : primaryEl;

        if (scrollCandidate) {
          const plan = planGuidedScroll(scrollCandidate, 80);
          if (plan.needed) {
            didGuidedScrollRef.current = true;
            setScrollIndicator({ visible: true, direction: plan.direction });

            // Brève amorce visuelle (120 ms) avant de lancer la glisse fluide
            await new Promise<void>((resolve) => {
              window.setTimeout(resolve, 120);
            });
            if (cancelled || advanced) return;

            activeScrollHandle = runGuidedScroll(plan);
            await activeScrollHandle.promise;
            activeScrollHandle = null;
            if (cancelled || advanced) return;

            setScrollIndicator({ visible: false, direction: plan.direction });
          }
        }
      }

      setIsPreparingStep(false);

      // Sur les étapes de saisie (ex. Bronco), donne le focus au champ sans casser le scroll
      if (stepInteractionMode === 'input' && stepFocusSelector) {
        const inputEl = findPrimaryRenderedElement(stepFocusSelector);
        if (inputEl instanceof HTMLElement) {
          window.setTimeout(() => {
            if (!cancelled) {
              inputEl.focus({ preventScroll: true });
            }
          }, 140);
        }
      }
    };

    void runStep();

    return () => {
      cancelled = true;
      activeScrollHandle?.cancel();
      setScrollIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      if (unsubscribe) unsubscribe();
    };
  }, [
    isIntro,
    isConclusion,
    stepIndex,
    stepId,
    stepRequiredAction,
    stepOptionalAction,
    stepResetAction,
    stepSelector,
    stepFocusSelector,
    stepInteractionMode,
    isNavStep,
    goToStep,
    closeAllOverlays,
  ]);

  // Surbrillance matte de l'élément précis attendu quand une action est requise
  useEffect(() => {
    if (isIntro || isConclusion || !stepFocusSelector || !isActionLocked || isPreparingStep) {
      return undefined;
    }
    let highlighted: Element | null = null;
    const apply = (): void => {
      const next = findRenderedElement(stepFocusSelector);
      if (highlighted && highlighted !== next) {
        highlighted.classList.remove(FOCUS_PULSE_CLASS);
      }
      if (next) {
        next.classList.add(FOCUS_PULSE_CLASS);
        highlighted = next;
      }
    };
    apply();
    const timer = window.setInterval(apply, 180);
    return () => {
      window.clearInterval(timer);
      if (highlighted) highlighted.classList.remove(FOCUS_PULSE_CLASS);
    };
  }, [
    isIntro,
    isConclusion,
    stepFocusSelector,
    isActionLocked,
    isPreparingStep,
    tracker.targetEl,
    activeSheetEl,
  ]);

  // Marqueur DOM sur la zone verrouillée aux clics (ex. Tableau de bord purement informatif)
  useEffect(() => {
    const el = tracker.targetEl;
    if (isIntro || isConclusion || !stepLockSpotlightClicks || !el || activeSheetEl) {
      return undefined;
    }
    el.setAttribute('data-tour-clicks-locked', 'true');
    return () => {
      el.removeAttribute('data-tour-clicks-locked');
    };
  }, [isIntro, isConclusion, stepLockSpotlightClicks, tracker.targetEl, activeSheetEl]);

  // Feedback visuel (curseur + micro-tooltip) sur les boutons/onglets temporairement verrouillés
  useEffect(() => {
    if (isIntro || isConclusion) return undefined;

    const clearStickyTimer = (): void => {
      if (lockedTipTimerRef.current !== null) {
        window.clearTimeout(lockedTipTimerRef.current);
        lockedTipTimerRef.current = null;
      }
    };

    const showTipFor = (el: HTMLElement, stickyMs = 0): void => {
      const text = el.getAttribute('data-tour-locked') || 'Disponible en démo libre';
      const pos = computeTipPosition(el, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      clearStickyTimer();
      setLockedTip((prev) => ({
        text,
        ...pos,
        pulseKey: stickyMs > 0 ? (prev?.pulseKey ?? 0) + 1 : prev?.pulseKey ?? 0,
      }));
      if (stickyMs > 0) {
        lockedTipTimerRef.current = window.setTimeout(() => {
          lockedTipTimerRef.current = null;
          setLockedTip(null);
        }, stickyMs);
      }
    };

    const onPointerOver = (e: PointerEvent): void => {
      const el = findLockedControl(e.target as Element | null);
      if (!el) return;
      if (lockedTipTimerRef.current === null) {
        showTipFor(el, 0);
      }
    };

    const onPointerOut = (e: PointerEvent): void => {
      if (lockedTipTimerRef.current !== null) return;
      const from = findLockedControl(e.target as Element | null);
      if (!from) return;
      const to = findLockedControl(e.relatedTarget as Element | null);
      if (to === from) return;
      setLockedTip(null);
    };

    const onFocusIn = (e: FocusEvent): void => {
      const el = findLockedControl(e.target as Element | null);
      if (el) showTipFor(el, 0);
    };

    const onFocusOut = (): void => {
      if (lockedTipTimerRef.current === null) {
        setLockedTip(null);
      }
    };

    const onCaptureClick = (e: globalThis.MouseEvent): void => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest('.demo-tour-stage, .demo-tour-modal-backdrop')) return;

      const lockedEl = findLockedControl(target);
      if (lockedEl) {
        e.preventDefault();
        e.stopPropagation();
        showTipFor(lockedEl, 1900);
        return;
      }

      clearStickyTimer();
      setLockedTip(null);

      if (stepLockSpotlightClicks && !activeSheetEl) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onScrollHide = (): void => {
      if (lockedTipTimerRef.current === null) {
        setLockedTip(null);
      }
    };

    window.addEventListener('pointerover', onPointerOver, true);
    window.addEventListener('pointerout', onPointerOut, true);
    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('click', onCaptureClick, true);
    window.addEventListener('scroll', onScrollHide, { capture: true, passive: true });

    return () => {
      clearStickyTimer();
      window.removeEventListener('pointerover', onPointerOver, true);
      window.removeEventListener('pointerout', onPointerOut, true);
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('click', onCaptureClick, true);
      window.removeEventListener('scroll', onScrollHide, { capture: true });
    };
  }, [isIntro, isConclusion, stepLockSpotlightClicks, activeSheetEl]);

  // Raccourcis clavier respectant le verrouillage des étapes interactives
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isConclusion) return;
      if (isIntro) {
        if (e.key === 'Escape') {
          handleFinishTour(false);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (activeSheetEl) return;
        handleFinishTour(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);
      if (isEditing) return;

      if (e.key === 'ArrowRight' && canAdvance) {
        e.preventDefault();
        goToStep(stepIndex + 1);
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault();
        goToStep(stepIndex - 1);
      } else if (e.key === 'Enter' && stepInteractionMode === 'info' && tag !== 'BUTTON') {
        e.preventDefault();
        goToStep(stepIndex + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isIntro,
    isConclusion,
    activeSheetEl,
    canAdvance,
    stepIndex,
    stepInteractionMode,
    goToStep,
    handleFinishTour,
  ]);

  // Position calculée (auto anti-collision ou position manuelle choisie par l'utilisateur)
  const autoPos = useMemo(
    () =>
      computeAutoStagePos(
        stageSize,
        tracker.viewport,
        tracker.rect,
        tracker.pointerTargetRect,
        isNavStep,
        hasOpenSheet,
      ),
    [
      stageSize,
      tracker.viewport,
      tracker.rect,
      tracker.pointerTargetRect,
      isNavStep,
      hasOpenSheet,
    ],
  );

  const effectivePos = useMemo(
    () =>
      userPos
        ? clampStagePos(userPos, stageSize, tracker.viewport)
        : autoPos,
    [userPos, stageSize, tracker.viewport, autoPos],
  );

  // Handlers Pointer Events pour le Drag & Drop fluide (souris + tactile)
  const handleDragPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>): void => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as Element | null;
      if (target?.closest('button, a, input, select, textarea, [role="button"]')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore if capture unsupported */
      }
      dragSessionRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: effectivePos.x,
        originY: effectivePos.y,
      };
      setIsDragging(true);
    },
    [effectivePos.x, effectivePos.y],
  );

  const handleDragPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>): void => {
      const drag = dragSessionRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const next = clampStagePos(
        { x: drag.originX + dx, y: drag.originY + dy },
        stageSize,
        tracker.viewport,
      );
      setUserPos(next);
    },
    [stageSize, tracker.viewport],
  );

  const handleDragPointerEnd = useCallback((e: ReactPointerEvent<HTMLElement>): void => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragSessionRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }
  }, []);

  /* ===================== ÉCRAN D'ACCUEIL INTERMÉDIAIRE (AVANT L'ÉTAPE 1) ===================== */
  if (isIntro) {
    const introCopy = getIntroCopy(club.slug);

    return (
      <div
        className="demo-tour-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-tour-intro-title"
      >
        <div className="demo-tour-modal-card demo-tour-intro-card">
          <div className="demo-tour-intro-hero">
            <div className="demo-tour-intro-mascot" aria-hidden="true">
              <DemoMascot club={club} pose={introCopy.pose} variant="stage" size={146} />
            </div>

            <div className="demo-tour-modal-head-text">
              <div className="demo-tour-modal-kicker">
                <span className="eyebrow">
                  {club.clubName} · {introCopy.eyebrow}
                </span>
              </div>
              <h2 className="page-title demo-tour-modal-title" id="demo-tour-intro-title">
                {introCopy.title}
              </h2>
            </div>
          </div>

          <div className="demo-tour-intro-copy">
            {introCopy.paragraphs.map((p, idx) => (
              <p key={idx} className="demo-tour-modal-desc">
                {p}
              </p>
            ))}
          </div>

          {/* Annonce explicite du déplacement libre Drag & Drop dès l'écran d'introduction */}
          <div className="demo-tour-drag-callout" role="note">
            <span className="demo-tour-drag-callout-icon" aria-hidden="true">
              <GripIcon />
            </span>
            <span>{introCopy.dragTip}</span>
          </div>

          <div className="demo-tour-chapter-chips" aria-label="Au programme de la visite">
            {TOUR_CHAPTERS.map((ch) => (
              <span key={ch.id} className="demo-tour-chapter-chip">
                <span className="demo-tour-chapter-num num">{ch.order}</span>
                <span>{ch.shortLabel}</span>
              </span>
            ))}
          </div>

          <div className="demo-tour-modal-actions">
            <button
              type="button"
              className="btn demo-tour-btn-red"
              onClick={() => setHasStarted(true)}
            >
              {introCopy.startLabel}
            </button>
            <button
              type="button"
              className="demo-tour-skip-link demo-tour-intro-skip"
              onClick={() => handleFinishTour(false)}
            >
              {introCopy.skipLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ===================== ÉCRAN FINAL (CONCLUSION CLIQUABLE) ===================== */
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
          <div className="demo-tour-modal-head">
            <div className="demo-tour-modal-mascot" aria-hidden="true">
              <DemoMascot club={club} pose={conclusionCopy.pose} variant="stage" size={126} />
            </div>

            <div className="demo-tour-modal-head-text">
              <div className="demo-tour-modal-kicker">
                <span className="eyebrow">
                  {club.clubName} · {club.mascotName}
                </span>
                <span className="demo-tour-complete-badge">
                  <span aria-hidden="true">✓</span>
                  <span>Visite terminée</span>
                </span>
              </div>
              <h2 className="page-title demo-tour-modal-title" id="demo-tour-modal-title">
                {conclusionCopy.title}
              </h2>
            </div>
          </div>

          <p className="demo-tour-modal-desc">{conclusionCopy.description}</p>

          <div className="demo-tour-modules-section">
            <span className="demo-tour-modules-label">
              Ouvrir directement un module en démo libre :
            </span>
            <div
              className="demo-tour-chapter-chips"
              role="group"
              aria-label="Modules de la plateforme"
            >
              {TOUR_CHAPTERS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="demo-tour-chapter-chip done is-clickable"
                  onClick={() => handleFinishToModule(ch.targetTab)}
                >
                  <span className="demo-tour-chapter-num num">{ch.order}</span>
                  <span>{ch.shortLabel}</span>
                  <span className="demo-tour-chip-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="demo-tour-modal-actions">
            <button
              type="button"
              className="btn demo-tour-btn-red"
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
  const chapterIndex = TOUR_CHAPTERS.findIndex((c) => c.id === currentStep.chapter);
  const canPrev = stepIndex > 0;
  const isLastStep = stepIndex === steps.length - 1;
  const isDesktop = tracker.viewport.width >= DESKTOP_SIDEBAR_BREAKPOINT;

  const mascotSize = isDesktop
    ? tracker.viewport.height >= 860
      ? 168
      : 144
    : 108;

  const showPointerArrow =
    tracker.visible &&
    !isPreparingStep &&
    !scrollIndicator.visible &&
    Boolean(stepPointerSelector) &&
    Boolean(tracker.pointerTargetRect) &&
    !activeSheetEl;

  const hintText = targetMissing
    ? 'Zone temporairement indisponible sur cet écran — vous pouvez continuer librement.'
    : activeSheetEl
      ? 'Tiroir ouvert : testez ou fermez-le (×), ou cliquez sur Suivant pour continuer.'
      : isActionDone && currentStep.inputDoneHint
        ? currentStep.inputDoneHint
        : currentStep.actionHint ?? '';

  const stageStyle: CSSProperties = {
    transform: `translate3d(${effectivePos.x}px, ${effectivePos.y}px, 0)`,
  };

  const lockedTipStyle: CSSProperties | undefined = lockedTip
    ? {
        left: lockedTip.x,
        top: lockedTip.y,
      }
    : undefined;

  const showStepDragTip = Boolean(currentStep.showDragTip) && userPos === null;

  return (
    <>
      {/* Overlay SVG plein écran unique : masque découpé + bouclier anti-clic + cadre rouge synchronisé au pixel près */}
      <TourSpotlightSvg
        viewport={tracker.viewport}
        rect={tracker.rect}
        contextRect={tracker.contextRect}
        visible={tracker.visible && !isPreparingStep}
        fullDimFallback={targetMissing}
        isNavStep={isNavStep}
      />

      {/* Indicateur animé de geste tactile pendant le défilement guidé */}
      <TourScrollIndicator
        visible={scrollIndicator.visible}
        direction={scrollIndicator.direction}
      />

      {/* Flèche directionnelle SVG animée sur chaque élément à cliquer/saisir */}
      <TourPointerArrow
        targetRect={tracker.pointerTargetRect}
        viewport={tracker.viewport}
        preferredSide={currentStep.preferredArrowSide}
        visible={showPointerArrow}
      />

      {/* Micro-tooltip sur les contrôles verrouillés pendant le tour */}
      {lockedTip && lockedTipStyle ? (
        <div
          key={lockedTip.pulseKey}
          className={`demo-tour-locked-tip is-${lockedTip.placement}`}
          style={lockedTipStyle}
          role="status"
          aria-live="polite"
        >
          <span className="demo-tour-locked-dot" aria-hidden="true" />
          <span>{lockedTip.text}</span>
        </div>
      ) : null}

      {/* Compagnon flottant [Grand'Goule + Bulle organique] librement déplaçable en Drag & Drop */}
      <aside
        ref={stageRef}
        className={`demo-tour-stage${isDesktop ? ' is-desktop' : ' is-mobile'}${
          isDragging ? ' is-dragging' : ''
        }`}
        style={stageStyle}
        role="dialog"
        aria-live="polite"
        aria-labelledby="demo-tour-step-title"
      >
        {/* Grand'Goule grande, libre, détourée et solidaire de la bulle lors du Drag & Drop */}
        <div
          className="demo-tour-mascot-stage"
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerEnd}
          onPointerCancel={handleDragPointerEnd}
          title="Glisser pour déplacer Grand’Goule et sa bulle"
          aria-hidden="true"
        >
          <DemoMascot club={club} pose={currentStep.pose} variant="stage" size={mascotSize} />
        </div>

        {/* Bulle de dialogue organique élargie, lisible et déplaçable */}
        <div key={currentStep.id} className="demo-tour-bubble">
          <svg
            className="demo-tour-bubble-tail"
            width="42"
            height="19"
            viewBox="0 0 42 19"
            fill="none"
            aria-hidden="true"
          >
            <path
              className="demo-tour-bubble-tail-fill"
              d="M4 19 C12 17, 17 10, 20 1 C23 10, 29 16, 38 19 Z"
            />
            <path
              className="demo-tour-bubble-tail-stroke"
              d="M4 18.4 C12 16.4, 17 9.8, 20 1 C23 9.8, 29 15.6, 38 18.4"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Poignée de déplacement explicite (Drag & Drop souris + tactile) */}
          <div
            className={`demo-tour-drag-handle${showStepDragTip ? ' is-nudging' : ''}`}
            onPointerDown={handleDragPointerDown}
            onPointerMove={handleDragPointerMove}
            onPointerUp={handleDragPointerEnd}
            onPointerCancel={handleDragPointerEnd}
            title="Maintenir et glisser pour déplacer librement la bulle"
          >
            <span className="demo-tour-drag-grip">
              <GripIcon />
              <span className="demo-tour-drag-label">Déplacer</span>
            </span>

            <div className="demo-tour-topbar-right">
              {userPos !== null ? (
                <button
                  type="button"
                  className="demo-tour-reset-pos-btn"
                  onClick={() => setUserPos(null)}
                  title="Replacer automatiquement la bulle"
                  aria-label="Replacer automatiquement la bulle"
                >
                  <ResetPosIcon />
                  <span>Auto</span>
                </button>
              ) : null}
              <span className="num demo-tour-progress">
                {stepIndex + 1} / {steps.length}
              </span>
              <button
                type="button"
                className="demo-tour-close-btn"
                onClick={() => handleFinishTour(false)}
                aria-label="Passer directement en démo libre"
                title="Passer directement en démo libre"
              >
                ×
              </button>
            </div>
          </div>

          <div className="demo-tour-bubble-body">
            <div className="demo-tour-chapter-row">
              <span className="eyebrow demo-tour-chapter-label">{chapterMeta.label}</span>
            </div>

            <div
              className="demo-tour-chapters-bar"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={steps.length}
              aria-valuenow={stepIndex + 1}
              aria-label={`Progression du tour guidé : étape ${stepIndex + 1} sur ${steps.length}`}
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

            {/* Astuce explicite de déplacement Drag & Drop sur la 1re étape */}
            {showStepDragTip ? (
              <div className="demo-tour-step-drag-tip" role="note">
                <span className="demo-tour-step-drag-tip-ic" aria-hidden="true">
                  <GripIcon />
                </span>
                <span>
                  Tu peux déplacer Grand’Goule et cette bulle où tu veux sur l’écran via la poignée ci-dessus.
                </span>
              </div>
            ) : null}

            {hintText ? (
              <div
                className={`demo-tour-hint${
                  isActionLocked ? ' is-required' : isActionDone ? ' is-done' : ''
                }`}
              >
                {isActionLocked ? (
                  <span className="demo-tour-action-pill required">
                    {isNavStep ? 'Clic menu requis' : 'Action guidée'}
                  </span>
                ) : isActionDone ? (
                  <span className="demo-tour-action-pill done">Validé</span>
                ) : null}
                <span className="demo-tour-hint-text">{hintText}</span>
              </div>
            ) : null}
          </div>

          <div className="demo-tour-footer">
            <div className="demo-tour-nav-btns">
              {canPrev ? (
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => goToStep(stepIndex - 1)}
                >
                  Précédent
                </button>
              ) : null}

              {isNavStep && isActionLocked ? (
                <button
                  type="button"
                  className="btn sm ghost demo-tour-nav-wait-btn"
                  disabled
                  title={`Cliquez sur « ${currentStep.navTargetLabel ?? 'l’onglet'} » dans le menu`}
                >
                  Clique sur « {currentStep.navTargetLabel} »
                </button>
              ) : (
                <button
                  type="button"
                  className={`btn sm ${canAdvance ? 'primary' : 'ghost'}`}
                  disabled={!canAdvance}
                  title={
                    isActionLocked
                      ? 'Effectuez l’action indiquée par la flèche pour enchaîner automatiquement'
                      : undefined
                  }
                  onClick={() => goToStep(stepIndex + 1)}
                >
                  {isLastStep ? 'Terminer' : 'Suivant'}
                </button>
              )}
            </div>

            <div className="demo-tour-footer-links">
              <button
                type="button"
                className="demo-tour-skip-link"
                onClick={() => handleFinishTour(false)}
              >
                Quitter vers démo libre
              </button>
              {isActionLocked ? (
                <button
                  type="button"
                  className="demo-tour-pass-step-link"
                  onClick={() => goToStep(stepIndex + 1)}
                >
                  Passer cette étape →
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </aside>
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
