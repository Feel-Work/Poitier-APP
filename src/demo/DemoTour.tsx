import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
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
import { DemoMascot } from './DemoMascot';
import { resumeDemo, startDemoTimer, useDemoSession } from './demoSession';
import {
  emitCloseOverlays,
  findRenderedElement,
  onTourAction,
  waitForElement,
} from './tourEvents';
import {
  getChapterMeta,
  getConclusionCopy,
  getIntroCopy,
  getTutorialSteps,
  TOUR_CHAPTERS,
  type TutorialStep,
} from './tutorialSteps';
import './demo.css';
import './demo-tour.css';

const WAIT_TIMEOUT_MS = 3_500;
const SPOTLIGHT_PAD = 8;
const NAV_SPOTLIGHT_PAD = 4;
const SETTLE_WINDOW_MS = 450;
const FOCUS_PULSE_CLASS = 'demo-tour-action-pulse';
const DESKTOP_SIDEBAR_BREAKPOINT = 960;
const MIN_SIDEBAR_AVAIL_FOR_NAV_STEP = 355;
const LOCKED_INTERACTIVE_SELECTOR =
  'button, a, [role="button"], .tap, .li, .pcard, .dispo-tile';

export interface DemoTourProps {
  /** Hook optionnel routé par `step.id` avant l'affichage de chaque étape. */
  onStepEnter?: ((stepId: string) => void | Promise<void>) | undefined;
}

interface SpotlightRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface ActiveSpotState {
  stepId: string;
  rect: SpotlightRect;
  /** Zone exposée dans le voile sombre (identique à `rect`, sauf sur les étapes `nav` desktop où toute la `.sidebar-nav` reste visible). */
  holeRect: SpotlightRect;
  isSheet: boolean;
  instant: boolean;
}

interface ViewportSize {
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

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function readSidebarNavBottom(): number {
  if (typeof document === 'undefined') return 308;
  const nav = document.querySelector('.sidebar-nav');
  if (!nav) return 308;
  const rect = nav.getBoundingClientRect();
  return rect.height > 0 ? Math.ceil(rect.bottom) : 308;
}

function nextAnimationFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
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

function measureSpotlight(
  el: Element,
  vp: ViewportSize,
  pad = SPOTLIGHT_PAD,
  edge = 4,
): SpotlightRect | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const left = Math.max(edge, rect.left - pad);
  const top = Math.max(edge, rect.top - pad);
  const right = Math.min(vp.width - edge, rect.right + pad);
  const bottom = Math.min(vp.height - edge, rect.bottom + pad);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  if (width <= 0 || height <= 0) return null;
  return { left, top, right, bottom, width, height };
}

function measureNavHole(
  targetRect: SpotlightRect,
  vp: ViewportSize,
): SpotlightRect {
  if (vp.width >= DESKTOP_SIDEBAR_BREAKPOINT) {
    const navEl = document.querySelector('.sidebar-nav');
    if (navEl) {
      const navRect = measureSpotlight(navEl, vp, 6, 4);
      if (navRect) return navRect;
    }
  } else {
    const qcList = document.querySelector('.qc-menu-list');
    if (qcList) {
      const qcRect = measureSpotlight(qcList, vp, 8, 4);
      if (qcRect) return qcRect;
    }
    const bottomNav = document.querySelector('.bottom-nav');
    if (bottomNav) {
      const bnRect = measureSpotlight(bottomNav, vp, 0, 0);
      if (bnRect) return bnRect;
    }
  }
  return targetRect;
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

function swallowClick(e: MouseEvent<HTMLDivElement>): void {
  e.preventDefault();
  e.stopPropagation();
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
  const [targetEl, setTargetEl] = useState<Element | null>(null);
  const [activeSheetEl, setActiveSheetEl] = useState<Element | null>(null);
  const [spotState, setSpotState] = useState<ActiveSpotState | null>(null);
  const [vp, setVp] = useState<ViewportSize>(() => readViewport());
  const [navBottom, setNavBottom] = useState<number>(() => readSidebarNavBottom());
  const [targetMissing, setTargetMissing] = useState<boolean>(false);
  const [actionCompleted, setActionCompleted] = useState<boolean>(false);
  const [lockedTip, setLockedTip] = useState<LockedTipState | null>(null);

  const onStepEnterRef = useRef(onStepEnter);
  onStepEnterRef.current = onStepEnter;
  const lockedTipTimerRef = useRef<number | null>(null);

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
  const stepInteractionMode = currentStep?.interactionMode ?? null;
  const stepLockSpotlightClicks = Boolean(currentStep?.lockSpotlightClicks);
  const isNavStep = stepInteractionMode === 'nav';

  const requiresAction =
    Boolean(stepRequiredAction) &&
    (stepInteractionMode === 'click' ||
      stepInteractionMode === 'input' ||
      stepInteractionMode === 'nav');
  const canAdvance = !requiresAction || actionCompleted || targetMissing;
  const isActionLocked = requiresAction && !actionCompleted && !targetMissing;
  const isActionDone = (requiresAction || Boolean(stepOptionalAction)) && actionCompleted;

  // Seul un spotlight explicitement mesuré pour l'étape courante est affiché (zéro cadre rouge flottant entre routes).
  const activeSpot =
    !isIntro && !isConclusion && stepId && spotState && spotState.stepId === stepId
      ? spotState
      : null;

  // Classe globale sur body pendant le tour pour éviter le double assombrissement et les transitions lentes.
  useEffect(() => {
    document.body.classList.add('demo-tour-active');
    return () => {
      document.body.classList.remove('demo-tour-active');
      setTourRouteLock(null);
      setTourNavTarget(null);
    };
  }, []);

  // Suivi taille viewport et hauteur du menu sidebar.
  useEffect(() => {
    const onResize = (): void => {
      setVp(readViewport());
      setNavBottom(readSidebarNavBottom());
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Verrouillage strict de la route active + cible de navigation guidée dans la sidebar.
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
      closeAllOverlays();
      setActiveSheetEl(null);
      setTargetEl(null);
      setSpotState(null);
      setLockedTip(null);
      setActionCompleted(false);
      setStepIndex(clamped);
    },
    [steps.length, closeAllOverlays],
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

  // Préparation de la vue via onStepEnter(stepId), attente effective du montage DOM, scroll + mesure.
  useEffect(() => {
    if (isIntro) {
      return undefined;
    }
    if (isConclusion) {
      closeAllOverlays();
      setTargetEl(null);
      setActiveSheetEl(null);
      setSpotState(null);
      setLockedTip(null);
      return undefined;
    }
    if (!stepId) return undefined;

    let cancelled = false;
    let advanced = false;
    let unsubscribe: (() => void) | null = null;

    setTargetMissing(false);
    setActionCompleted(false);
    setActiveSheetEl(null);
    setTargetEl(null);
    setSpotState(null);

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
        if (cancelled) return;
      }

      if (!stepSelector) {
        setTargetEl(null);
        setSpotState(null);
        return;
      }

      const el = await waitForElement(stepSelector, WAIT_TIMEOUT_MS);
      if (cancelled || advanced) return;

      if (!el) {
        setTargetEl(null);
        setSpotState(null);
        setTargetMissing(true);
        return;
      }

      const viewport = readViewport();
      setVp(viewport);
      setNavBottom(readSidebarNavBottom());

      const isSheetTarget = el.classList.contains('sheet-panel');
      if (!isSheetTarget && !isNavStep) {
        const rect = el.getBoundingClientRect();
        const fitsCentered = rect.height <= viewport.height * 0.72;
        el.scrollIntoView({
          behavior: 'auto',
          block: fitsCentered ? 'center' : 'start',
          inline: 'nearest',
        });
      }

      await nextAnimationFrame();
      if (cancelled || advanced) return;

      const curVp = readViewport();
      setNavBottom(readSidebarNavBottom());
      const measured = measureSpotlight(
        el,
        curVp,
        isSheetTarget ? 0 : isNavStep ? NAV_SPOTLIGHT_PAD : SPOTLIGHT_PAD,
        isSheetTarget ? 0 : 4,
      );
      const holeRect = measured && isNavStep ? measureNavHole(measured, curVp) : measured;

      setTargetEl(el);
      setSpotState(
        measured && holeRect
          ? { stepId, rect: measured, holeRect, isSheet: isSheetTarget, instant: true }
          : null,
      );

      // Sur les étapes de saisie (ex. Bronco), donne le focus au champ sans casser le scroll.
      if (stepInteractionMode === 'input' && stepFocusSelector) {
        const inputEl = document.querySelector(stepFocusSelector);
        if (inputEl instanceof HTMLElement) {
          window.setTimeout(() => {
            if (!cancelled) {
              inputEl.focus({ preventScroll: true });
            }
          }, 180);
        }
      }
    };

    void runStep();

    return () => {
      cancelled = true;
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

  // Mise en évidence visuelle discrète de l'élément précis attendu quand une action est requise.
  useEffect(() => {
    if (isIntro || isConclusion || !stepFocusSelector || !isActionLocked) return undefined;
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
  }, [isIntro, isConclusion, stepFocusSelector, isActionLocked, targetEl, activeSheetEl]);

  // Marqueur DOM sur la zone verrouillée aux clics (ex. Étape 2 Accueil) pour le curseur et le tooltip.
  useEffect(() => {
    if (isIntro || isConclusion || !stepLockSpotlightClicks || !targetEl || activeSheetEl) {
      return undefined;
    }
    targetEl.setAttribute('data-tour-clicks-locked', 'true');
    return () => {
      targetEl.removeAttribute('data-tour-clicks-locked');
    };
  }, [isIntro, isConclusion, stepLockSpotlightClicks, targetEl, activeSheetEl]);

  // Feedback visuel clair (curseur adapté + micro-tooltip « Disponible en démo libre ») sur tous les boutons neutralisés.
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
      const pos = computeTipPosition(el, readViewport());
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

  // Suivi réactif du spotlight : synchronisation instantanée sur les tiroirs (.sheet-panel) + ResizeObserver + scroll/resize.
  useEffect(() => {
    if (isIntro || isConclusion || !stepId || !stepSelector || !targetEl) return undefined;

    let rafId = 0;
    let settleRafId = 0;
    let settleEnd = Date.now() + SETTLE_WINDOW_MS;
    let currentBaseEl: Element | null = targetEl;
    let observedTargetEl: Element | null = null;
    let lastSheetEl: Element | null = isNavStep ? null : findOpenSheetPanel();

    const resolveEffectiveEl = (): { el: Element | null; isSheet: boolean } => {
      // Sur les étapes `nav`, on garde strictement le focus sur l'onglet cible (même si QuickCreateModal mobile est ouvert).
      if (!isNavStep) {
        const openSheet = findOpenSheetPanel();
        if (openSheet) {
          setLockedTip(null);
          const isStepOwnSheet = Boolean(currentBaseEl && currentBaseEl === openSheet);
          if (!isStepOwnSheet) {
            setActiveSheetEl((prev) => (prev === openSheet ? prev : openSheet));
          } else {
            setActiveSheetEl((prev) => (prev === null ? prev : null));
          }
          return { el: openSheet, isSheet: true };
        }
      }

      setActiveSheetEl((prev) => (prev === null ? prev : null));

      if (!currentBaseEl || !currentBaseEl.isConnected) {
        const refound = findRenderedElement(stepSelector);
        if (refound) {
          currentBaseEl = refound;
          setTargetEl(refound);
          setTargetMissing(false);
        } else {
          currentBaseEl = null;
        }
      }

      if (!currentBaseEl) return { el: null, isSheet: false };
      return { el: currentBaseEl, isSheet: currentBaseEl.classList.contains('sheet-panel') };
    };

    const startSettle = (durationMs: number): void => {
      settleEnd = Math.max(settleEnd, Date.now() + durationMs);
      if (settleRafId === 0) {
        settleRafId = window.requestAnimationFrame(settle);
      }
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => scheduleUpdate()) : null;

    const targetMutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            startSettle(260);
            scheduleUpdate();
          })
        : null;

    const syncObservers = (el: Element | null): void => {
      if (observedTargetEl === el) return;
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver.observe(document.documentElement);
        if (el) resizeObserver.observe(el);
      }
      if (targetMutationObserver) {
        targetMutationObserver.disconnect();
        if (el) {
          targetMutationObserver.observe(el, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['open', 'class', 'style', 'aria-expanded', 'hidden'],
          });
        }
      }
      observedTargetEl = el;
    };

    let missingSince = 0;

    const update = (instant = false): void => {
      const { el, isSheet } = resolveEffectiveEl();
      syncObservers(el);
      const nextVp = readViewport();
      setVp(nextVp);
      const nextNavBottom = readSidebarNavBottom();
      setNavBottom((prev) => (Math.abs(prev - nextNavBottom) >= 2 ? nextNavBottom : prev));

      if (el) {
        missingSince = 0;
        const measured = measureSpotlight(
          el,
          nextVp,
          isSheet ? 0 : isNavStep ? NAV_SPOTLIGHT_PAD : SPOTLIGHT_PAD,
          isSheet ? 0 : 4,
        );
        if (measured) {
          const holeRect = isNavStep ? measureNavHole(measured, nextVp) : measured;
          setSpotState((prev) => {
            if (
              prev &&
              prev.stepId === stepId &&
              prev.isSheet === isSheet &&
              prev.instant === instant &&
              Math.abs(prev.rect.left - measured.left) < 0.5 &&
              Math.abs(prev.rect.top - measured.top) < 0.5 &&
              Math.abs(prev.rect.width - measured.width) < 0.5 &&
              Math.abs(prev.rect.height - measured.height) < 0.5 &&
              Math.abs(prev.holeRect.bottom - holeRect.bottom) < 0.5
            ) {
              return prev;
            }
            return { stepId, rect: measured, holeRect, isSheet, instant };
          });
        }
      } else {
        if (missingSince === 0) {
          missingSince = Date.now();
          startSettle(240);
        } else if (Date.now() - missingSince > 220) {
          setSpotState(null);
          setTargetMissing(true);
        }
      }
    };

    const scheduleUpdate = (): void => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update(false);
      });
    };

    const bodyObserver =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver(() => {
            if (!isNavStep) {
              // Bascule synchrone immédiate (0 ms de latence) dès qu'un tiroir .sheet-panel s'ouvre ou se ferme.
              const nextSheet = findOpenSheetPanel();
              if (nextSheet !== lastSheetEl) {
                lastSheetEl = nextSheet;
                update(true);
                startSettle(180);
                return;
              }
            }
            startSettle(220);
            scheduleUpdate();
          })
        : null;

    if (bodyObserver && document.body) {
      bodyObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    function settle(): void {
      update(false);
      if (Date.now() < settleEnd) {
        settleRafId = window.requestAnimationFrame(settle);
      } else {
        settleRafId = 0;
      }
    }

    settleRafId = window.requestAnimationFrame(settle);

    window.addEventListener('scroll', scheduleUpdate, { capture: true, passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      settleEnd = 0;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (settleRafId !== 0) window.cancelAnimationFrame(settleRafId);
      resizeObserver?.disconnect();
      targetMutationObserver?.disconnect();
      bodyObserver?.disconnect();
      window.removeEventListener('scroll', scheduleUpdate, { capture: true });
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [isIntro, isConclusion, stepId, stepSelector, targetEl, isNavStep]);

  // Raccourcis clavier respectant strictement le verrouillage des étapes interactives.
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
              <DemoMascot
                club={club}
                pose={introCopy.pose}
                variant="stage"
                facing="right"
                size={136}
              />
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
              <DemoMascot
                club={club}
                pose={conclusionCopy.pose}
                variant="stage"
                facing="right"
                size={112}
              />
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
  const isDesktopSidebar = vp.width >= DESKTOP_SIDEBAR_BREAKPOINT;

  const spot = activeSpot?.rect ?? null;
  const hole = activeSpot?.holeRect ?? spot;
  const ringInstant = Boolean(activeSpot?.instant);

  // Calcul anti-chevauchement : espace vertical disponible sous `.sidebar-nav`
  const availBelowNav = isDesktopSidebar ? Math.max(0, vp.height - navBottom - 16) : 0;
  const shiftBesideNav =
    isDesktopSidebar && isNavStep && availBelowNav < MIN_SIDEBAR_AVAIL_FOR_NAV_STEP;

  const stageMode: 'sidebar' | 'beside-nav' | 'mobile' = !isDesktopSidebar
    ? 'mobile'
    : shiftBesideNav
      ? 'beside-nav'
      : 'sidebar';

  // Taille généreuse de Grand'Goule détourée, adaptée strictement à l'espace disponible sous les onglets
  const mascotSize =
    stageMode === 'beside-nav'
      ? 124
      : stageMode === 'sidebar'
        ? availBelowNav >= 520
          ? 148
          : availBelowNav >= 430
            ? 120
            : availBelowNav >= 360
              ? 96
              : 80
        : 80;

  const sidebarBubbleBodyMaxH =
    stageMode === 'sidebar'
      ? Math.max(108, availBelowNav - mascotSize - 108)
      : Math.max(140, vp.height - 290);

  const besideTop = spot
    ? Math.max(16, Math.min(vp.height - 360, Math.round(spot.top - 56)))
    : Math.max(16, Math.min(vp.height - 360, 140));

  const stageStyle: CSSProperties =
    stageMode === 'beside-nav'
      ? {
          top: `${besideTop}px`,
          ['--tour-bubble-body-max-h' as string]: `${sidebarBubbleBodyMaxH}px`,
        }
      : stageMode === 'sidebar'
        ? {
            ['--tour-sidebar-max-h' as string]: `${Math.max(220, availBelowNav)}px`,
            ['--tour-bubble-body-max-h' as string]: `${sidebarBubbleBodyMaxH}px`,
          }
        : {};

  const hintText = targetMissing
    ? 'Zone temporairement indisponible sur cet écran — vous pouvez continuer librement.'
    : activeSheetEl
      ? 'Tiroir ouvert : remplissez ou fermez-le (×), ou cliquez sur Suivant pour continuer.'
      : isActionDone && currentStep.inputDoneHint
        ? currentStep.inputDoneHint
        : currentStep.actionHint ?? '';

  const lockedTipStyle: CSSProperties | undefined = lockedTip
    ? {
        left: lockedTip.x,
        top: lockedTip.y,
      }
    : undefined;

  return (
    <>
      {spot && hole ? (
        <>
          <div
            className="demo-tour-blocker"
            style={{ top: 0, left: 0, width: '100%', height: hole.top }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-blocker"
            style={{
              top: hole.bottom,
              left: 0,
              width: '100%',
              height: Math.max(0, vp.height - hole.bottom),
            }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-blocker"
            style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className="demo-tour-blocker"
            style={{
              top: hole.top,
              left: hole.right,
              width: Math.max(0, vp.width - hole.right),
              height: hole.height,
            }}
            onClick={swallowClick}
            aria-hidden="true"
          />
          <div
            className={`demo-tour-ring${ringInstant ? ' is-instant' : ''}${
              isNavStep ? ' is-nav-ring' : ''
            }`}
            style={{
              top: spot.top,
              left: spot.left,
              width: spot.width,
              height: spot.height,
            }}
            aria-hidden="true"
          />
        </>
      ) : targetMissing ? (
        <div
          className="demo-tour-blocker demo-tour-blocker-full"
          onClick={swallowClick}
          aria-hidden="true"
        />
      ) : (
        /* Transition de route en cours : aucun flash noir plein écran, aucun cadre rouge flottant */
        <div
          className="demo-tour-click-shield"
          onClick={swallowClick}
          aria-hidden="true"
        />
      )}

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

      <aside
        className={`demo-tour-stage is-${stageMode}`}
        style={stageStyle}
        role="dialog"
        aria-live="polite"
        aria-labelledby="demo-tour-step-title"
      >
        {/* Grand'Goule grande, libre et détourée au-dessus de la bulle (visuels animés + poses préservés) */}
        <div className="demo-tour-mascot-stage" aria-hidden="true">
          <DemoMascot
            club={club}
            pose={currentStep.pose}
            variant="stage"
            facing={stageMode === 'beside-nav' ? 'left' : 'right'}
            size={mascotSize}
          />
        </div>

        {/* Bulle de dialogue organique avec pointe orientée vers Grand'Goule */}
        <div key={currentStep.id} className="demo-tour-bubble">
          <svg
            className="demo-tour-bubble-tail"
            width="38"
            height="18"
            viewBox="0 0 38 18"
            fill="none"
            aria-hidden="true"
          >
            <path
              className="demo-tour-bubble-tail-fill"
              d="M4 18 C11 16, 15 9, 17 1 C20 9, 25 15, 34 18 Z"
            />
            <path
              className="demo-tour-bubble-tail-stroke"
              d="M4 17.5 C11 15.5, 15 9, 17 1 C20 9, 25 14.5, 34 17.5"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div className="demo-tour-bubble-body">
            <div className="demo-tour-topbar">
              <span className="eyebrow demo-tour-chapter-label">{chapterMeta.label}</span>
              <div className="demo-tour-topbar-right">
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

            {hintText ? (
              <div
                className={`demo-tour-hint${
                  isActionLocked ? ' is-required' : isActionDone ? ' is-done' : ''
                }`}
              >
                {isActionLocked ? (
                  <span className="demo-tour-action-pill required">
                    {isNavStep ? 'Navigation guidée' : 'Action requise'}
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
                  Clique sur « {currentStep.navTargetLabel} » {isDesktopSidebar ? '↖' : '↑'}
                </button>
              ) : (
                <button
                  type="button"
                  className={`btn sm ${canAdvance ? 'primary' : 'ghost'}`}
                  disabled={!canAdvance}
                  title={
                    isActionLocked
                      ? 'Complétez l’action indiquée ci-dessus pour activer Suivant'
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
                Passer en démo libre
              </button>
              {isNavStep && isActionLocked ? (
                <button
                  type="button"
                  className="demo-tour-pass-step-link"
                  onClick={() => goToStep(stepIndex + 1)}
                >
                  Passer →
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
