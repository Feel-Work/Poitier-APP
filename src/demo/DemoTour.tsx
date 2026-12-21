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
  setTourRouteLock,
  useApp,
} from '../store';
import type { TabId } from '../types';
import { DEMO_DURATION_SECONDS, isDemoMode, type ClubDemoConfig } from './demoConfig';
import { DemoMascot } from './DemoMascot';
import { resumeDemo, startDemoTimer, useDemoSession } from './demoSession';
import { findRenderedElement, onTourAction, waitForElement } from './tourEvents';
import {
  getChapterMeta,
  getConclusionCopy,
  getTutorialSteps,
  TOUR_CHAPTERS,
  type TutorialStep,
} from './tutorialSteps';
import './demo.css';
import './demo-tour.css';

const WAIT_TIMEOUT_MS = 3_500;
const SPOTLIGHT_PAD = 8;
const VIEWPORT_MARGIN = 12;
const STAGE_GAP = 16;
const SETTLE_WINDOW_MS = 650;
const FOCUS_PULSE_CLASS = 'demo-tour-action-pulse';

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

interface ViewportSize {
  width: number;
  height: number;
}

interface StagePlacement {
  left: number;
  top: number;
}

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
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

function measureSpotlight(el: Element, vp: ViewportSize, isSheetPanel = false): SpotlightRect | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const pad = isSheetPanel ? 0 : SPOTLIGHT_PAD;
  const edge = isSheetPanel ? 0 : 4;
  const left = Math.max(edge, rect.left - pad);
  const top = Math.max(edge, rect.top - pad);
  const right = Math.min(vp.width - edge, rect.right + pad);
  const bottom = Math.min(vp.height - edge, rect.bottom + pad);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  if (width <= 0 || height <= 0) return null;
  return { left, top, right, bottom, width, height };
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
  preferSide = false,
): StagePlacement {
  const maxLeft = Math.max(VIEWPORT_MARGIN, vp.width - stageW - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, vp.height - stageH - VIEWPORT_MARGIN);

  const clampLeft = (x: number): number => Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, x));
  const clampTop = (y: number): number => Math.min(maxTop, Math.max(VIEWPORT_MARGIN, y));

  if (!spot) {
    return {
      left: clampLeft((vp.width - stageW) / 2),
      top: clampTop((vp.height - stageH) / 2),
    };
  }

  const spaceBelow = vp.height - spot.bottom - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceAbove = spot.top - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceRight = vp.width - spot.right - STAGE_GAP - VIEWPORT_MARGIN;
  const spaceLeft = spot.left - STAGE_GAP - VIEWPORT_MARGIN;

  const isTallSideTarget =
    preferSide || (spot.height > vp.height * 0.48 && spot.width < vp.width * 0.68);
  const isRightAnchored = spot.left > vp.width * 0.35 && spaceLeft >= spaceRight;

  const tryLeft = (): StagePlacement | null => {
    if (spaceLeft < stageW) return null;
    const idealTop = isTallSideTarget
      ? clampTop(Math.max(VIEWPORT_MARGIN + 24, vp.height * 0.22))
      : clampTop(spot.top + spot.height / 2 - stageH / 2);
    return { left: clampLeft(spot.left - stageW - STAGE_GAP), top: idealTop };
  };

  const tryRight = (): StagePlacement | null => {
    if (spaceRight < stageW) return null;
    const idealTop = isTallSideTarget
      ? clampTop(Math.max(VIEWPORT_MARGIN + 24, vp.height * 0.22))
      : clampTop(spot.top + spot.height / 2 - stageH / 2);
    return { left: clampLeft(spot.right + STAGE_GAP), top: idealTop };
  };

  const tryBelow = (): StagePlacement | null => {
    if (spaceBelow < stageH) return null;
    return {
      left: clampLeft(spot.left + spot.width / 2 - stageW / 2),
      top: clampTop(spot.bottom + STAGE_GAP),
    };
  };

  const tryAbove = (): StagePlacement | null => {
    if (spaceAbove < stageH) return null;
    return {
      left: clampLeft(spot.left + spot.width / 2 - stageW / 2),
      top: clampTop(spot.top - stageH - STAGE_GAP),
    };
  };

  const order = isRightAnchored
    ? [tryLeft, tryRight, tryBelow, tryAbove]
    : isTallSideTarget
      ? [tryRight, tryLeft, tryBelow, tryAbove]
      : [tryBelow, tryAbove, tryRight, tryLeft];

  for (const fn of order) {
    const candidate = fn();
    if (candidate) return candidate;
  }

  // Repli optimisé : choisit la position bornée au viewport qui recouvre le moins le spotlight
  // (sur desktop, privilégie naturellement le coin bas-gauche au-dessus de la barre latérale assombrie).
  const centeredLeft = clampLeft(spot.left + spot.width / 2 - stageW / 2);
  const candidates: StagePlacement[] = [
    { left: VIEWPORT_MARGIN, top: maxTop },
    { left: maxLeft, top: maxTop },
    { left: VIEWPORT_MARGIN, top: VIEWPORT_MARGIN },
    { left: centeredLeft, top: clampTop(spot.bottom + STAGE_GAP) },
    { left: centeredLeft, top: clampTop(spot.top - stageH - STAGE_GAP) },
    { left: clampLeft(spot.left - stageW - STAGE_GAP), top: clampTop(spot.top + spot.height / 2 - stageH / 2) },
    { left: clampLeft(spot.right + STAGE_GAP), top: clampTop(spot.top + spot.height / 2 - stageH / 2) },
  ];

  let best = candidates[0];
  let bestOverlap = rectOverlapArea(best.left, best.top, stageW, stageH, spot);
  for (let i = 1; i < candidates.length; i += 1) {
    const c = candidates[i];
    const ov = rectOverlapArea(c.left, c.top, stageW, stageH, spot);
    if (ov < bestOverlap - 1) {
      best = c;
      bestOverlap = ov;
    }
  }
  return best;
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

function DemoTourActive({ club, hasStartedTimer, onStepEnter }: DemoTourActiveProps): ReactElement {
  const { demoCreatedPlayerName } = useApp();
  const steps = useMemo(
    () => getTutorialSteps(club.slug, demoCreatedPlayerName),
    [club.slug, demoCreatedPlayerName],
  );
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [targetEl, setTargetEl] = useState<Element | null>(null);
  const [activeSheetEl, setActiveSheetEl] = useState<Element | null>(null);
  const [spot, setSpot] = useState<SpotlightRect | null>(null);
  const [vp, setVp] = useState<ViewportSize>(() => readViewport());
  const [placement, setPlacement] = useState<StagePlacement>(() => ({
    left: VIEWPORT_MARGIN,
    top: VIEWPORT_MARGIN,
  }));
  const [targetMissing, setTargetMissing] = useState<boolean>(false);
  const [actionCompleted, setActionCompleted] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const onStepEnterRef = useRef(onStepEnter);
  onStepEnterRef.current = onStepEnter;

  const isConclusion = stepIndex >= steps.length;
  const currentStep: TutorialStep | undefined = isConclusion ? undefined : steps[stepIndex];
  const stepId = currentStep?.id ?? null;
  const stepRoute = currentStep?.route ?? null;
  const stepRequiredAction = currentStep?.requiredAction ?? null;
  const stepResetAction = currentStep?.resetAction ?? null;
  const stepSelector = currentStep?.targetSelector ?? null;
  const stepFocusSelector = currentStep?.focusSelector ?? null;
  const stepInteractionMode = currentStep?.interactionMode ?? null;
  const stepLockSpotlightClicks = Boolean(currentStep?.lockSpotlightClicks);

  const requiresAction =
    Boolean(stepRequiredAction) &&
    (stepInteractionMode === 'click' || stepInteractionMode === 'input');
  const canAdvance = !requiresAction || actionCompleted || targetMissing;
  const isActionLocked = requiresAction && !actionCompleted && !targetMissing;
  const isActionDone = requiresAction && actionCompleted;

  // Classe globale sur body pendant le tour pour éviter le double assombrissement des tiroirs/modales.
  useEffect(() => {
    document.body.classList.add('demo-tour-active');
    return () => {
      document.body.classList.remove('demo-tour-active');
      setTourRouteLock(null);
    };
  }, []);

  // Verrouillage strict de la route active pendant le tour guidé.
  useEffect(() => {
    if (isConclusion || !stepRoute) {
      setTourRouteLock(null);
      return;
    }
    setTourRouteLock(stepRoute);
  }, [isConclusion, stepRoute]);

  const goToStep = useCallback(
    (nextIndex: number): void => {
      const clamped = Math.max(0, Math.min(steps.length, nextIndex));
      setActionCompleted(false);
      setStepIndex(clamped);
    },
    [steps.length],
  );

  const closeAllOverlays = useCallback((): void => {
    setSquadAddModal(null);
    openPlayerSheet(null);
    openQuickCreate(null);
    setSidebarCreateOpen(false);
    setClubInfoOpen(false);
  }, []);

  const handleFinishTour = useCallback(
    (returnToDashboard: boolean): void => {
      setTourRouteLock(null);
      closeAllOverlays();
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
      closeAllOverlays();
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

  // Préparation de la vue via onStepEnter(stepId), attente effective du montage DOM, scroll smooth + mesure.
  useEffect(() => {
    if (isConclusion) {
      closeAllOverlays();
      setTargetEl(null);
      setActiveSheetEl(null);
      setSpot(null);
      return undefined;
    }
    if (!stepId) return undefined;

    let cancelled = false;
    let advanced = false;
    let unsubscribe: (() => void) | null = null;

    setTargetMissing(false);
    setActionCompleted(false);
    setActiveSheetEl(null);

    const handleAdvance = (): void => {
      if (cancelled || advanced) return;
      advanced = true;
      goToStep(stepIndex + 1);
    };

    if (stepRequiredAction) {
      unsubscribe = onTourAction((actionName) => {
        if (cancelled) return;
        if (stepResetAction && actionName === stepResetAction) {
          setActionCompleted(false);
          return;
        }
        if (actionName !== stepRequiredAction) return;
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
        setSpot(null);
        return;
      }

      // Attend le montage effectif du sélecteur cible + 2 frames pour laisser le layout se stabiliser.
      const el = await waitForElement(stepSelector, WAIT_TIMEOUT_MS);
      if (cancelled || advanced) return;

      if (!el) {
        setTargetEl(null);
        setSpot(null);
        setTargetMissing(true);
        return;
      }

      await nextAnimationFrame();
      if (cancelled || advanced) return;

      const viewport = readViewport();
      setVp(viewport);

      const isSheetTarget = el.classList.contains('sheet-panel');
      if (!isSheetTarget) {
        const rect = el.getBoundingClientRect();
        const fitsCentered = rect.height <= viewport.height * 0.72;
        el.scrollIntoView({
          behavior: 'smooth',
          block: fitsCentered ? 'center' : 'start',
          inline: 'nearest',
        });
      }

      await nextAnimationFrame();
      if (cancelled || advanced) return;

      setTargetEl(el);
      setSpot(measureSpotlight(el, readViewport(), isSheetTarget));

      // Sur les étapes de saisie (ex. Bronco), donne le focus au champ sans casser le scroll.
      if (stepInteractionMode === 'input' && stepFocusSelector) {
        const inputEl = document.querySelector(stepFocusSelector);
        if (inputEl instanceof HTMLElement) {
          window.setTimeout(() => {
            if (!cancelled) {
              inputEl.focus({ preventScroll: true });
            }
          }, 260);
        }
      }
    };

    void runStep();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [
    isConclusion,
    stepIndex,
    stepId,
    stepRequiredAction,
    stepResetAction,
    stepSelector,
    stepFocusSelector,
    stepInteractionMode,
    goToStep,
    closeAllOverlays,
  ]);

  // Mise en évidence visuelle discrète de l'élément précis attendu quand une action est requise.
  useEffect(() => {
    if (isConclusion || !stepFocusSelector || !isActionLocked) return undefined;
    let highlighted: Element | null = null;
    const apply = (): void => {
      const next = document.querySelector(stepFocusSelector);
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
  }, [isConclusion, stepFocusSelector, isActionLocked, targetEl, activeSheetEl]);

  // Verrouillage des clics parasites sur les étapes purement informatives (ex. carte « Prochain match »).
  useEffect(() => {
    if (isConclusion || !stepLockSpotlightClicks || activeSheetEl) return undefined;

    const onCaptureClick = (e: globalThis.MouseEvent): void => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest('.demo-tour-stage, .demo-tour-modal-backdrop')) return;
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener('click', onCaptureClick, true);
    return () => {
      window.removeEventListener('click', onCaptureClick, true);
    };
  }, [isConclusion, stepLockSpotlightClicks, activeSheetEl]);

  // Suivi réactif du spotlight : ResizeObserver + MutationObserver (dépliages KPI, tiroirs/modales dynamiques) + scroll/resize.
  useEffect(() => {
    if (isConclusion || !stepSelector) return undefined;

    let rafId = 0;
    let settleRafId = 0;
    let settleEnd = Date.now() + SETTLE_WINDOW_MS;
    let currentBaseEl: Element | null = targetEl;
    let observedTargetEl: Element | null = null;

    const resolveEffectiveEl = (): { el: Element | null; isSheet: boolean } => {
      // Transfert dynamique du spotlight sur tout tiroir / modale ouvert pendant l'étape.
      const openSheet = findOpenSheetPanel();
      if (openSheet) {
        const isStepOwnSheet = Boolean(currentBaseEl && currentBaseEl === openSheet);
        if (!isStepOwnSheet) {
          setActiveSheetEl((prev) => (prev === openSheet ? prev : openSheet));
        } else {
          setActiveSheetEl((prev) => (prev === null ? prev : null));
        }
        return { el: openSheet, isSheet: true };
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
            startSettle(320);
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

    const update = (): void => {
      const { el, isSheet } = resolveEffectiveEl();
      syncObservers(el);
      const nextVp = readViewport();
      setVp(nextVp);
      if (el) {
        missingSince = 0;
        setSpot(measureSpotlight(el, nextVp, isSheet));
      } else if (targetEl !== null) {
        if (missingSince === 0) {
          missingSince = Date.now();
          startSettle(260);
        } else if (Date.now() - missingSince > 220) {
          setSpot(null);
          setTargetMissing(true);
        }
      }
    };

    const scheduleUpdate = (): void => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update();
      });
    };

    const bodyObserver =
      typeof MutationObserver !== 'undefined' && document.body
        ? new MutationObserver(() => {
            // Détecte immédiatement l'ouverture/fermeture d'un tiroir .sheet-panel (et suit son animation 320ms).
            startSettle(400);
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
      update();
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
  }, [isConclusion, stepSelector, targetEl]);

  // Positionnement intelligent de la carte tuto compacte (bounding box stricte sans débordement).
  useLayoutEffect(() => {
    if (isConclusion) return undefined;
    const node = stageRef.current;

    const reposition = (): void => {
      const rect = node ? node.getBoundingClientRect() : null;
      const sw =
        rect && rect.width > 0 ? rect.width : Math.min(392, vp.width - VIEWPORT_MARGIN * 2);
      const sh = rect && rect.height > 0 ? rect.height : 230;
      const preferSide =
        Boolean(activeSheetEl) || Boolean(targetEl && targetEl.classList.contains('sheet-panel'));
      const next = computeStagePlacement(spot, sw, sh, vp, preferSide);
      setPlacement((prev) =>
        Math.abs(prev.left - next.left) < 0.5 && Math.abs(prev.top - next.top) < 0.5 ? prev : next,
      );
    };

    reposition();

    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(reposition);
    ro.observe(node);
    return () => ro.disconnect();
  }, [isConclusion, spot, vp, stepIndex, targetMissing, actionCompleted, activeSheetEl, targetEl]);

  // Raccourcis clavier respectant strictement le verrouillage des étapes interactives.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isConclusion) return;
      if (e.key === 'Escape') {
        // Si un tiroir secondaire est ouvert, laisse le tiroir gérer Échap sans quitter le tour.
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
  }, [isConclusion, activeSheetEl, canAdvance, stepIndex, stepInteractionMode, goToStep, handleFinishTour]);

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
            <div className="demo-tour-mascot-badge demo-tour-mascot-badge-lg" aria-hidden="true">
              <DemoMascot
                club={club}
                pose={conclusionCopy.pose}
                variant="avatar"
                facing="right"
                size={56}
              />
            </div>

            <div className="demo-tour-modal-head-text">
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
            </div>
          </div>

          <p className="demo-tour-modal-desc">{conclusionCopy.description}</p>

          <div className="demo-tour-modules-section">
            <span className="demo-tour-modules-label">
              Ouvrir directement un module en démo libre :
            </span>
            <div className="demo-tour-chapter-chips" role="group" aria-label="Modules de la plateforme">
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
  const chapterIndex = TOUR_CHAPTERS.findIndex((c) => c.id === currentStep.chapter);
  const canPrev = stepIndex > 0;
  const isLastStep = stepIndex === steps.length - 1;

  const hintText = targetMissing
    ? 'Zone temporairement indisponible sur cet écran — vous pouvez continuer librement.'
    : activeSheetEl
      ? 'Fenêtre ouverte au premier plan : remplissez ou fermez-la (×) pour revenir à la vue.'
      : isActionDone && currentStep.inputDoneHint
        ? currentStep.inputDoneHint
        : currentStep.actionHint ?? '';

  const stageStyle: CSSProperties = {
    left: placement.left,
    top: placement.top,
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
        ref={stageRef}
        className="demo-tour-stage"
        style={stageStyle}
        role="dialog"
        aria-live="polite"
        aria-labelledby="demo-tour-step-title"
      >
        <div key={currentStep.id} className="demo-tour-card">
          <div className="demo-tour-card-head">
            <div className="demo-tour-mascot-badge" aria-hidden="true">
              <DemoMascot
                club={club}
                pose={currentStep.pose}
                variant="avatar"
                facing="right"
                size={48}
              />
            </div>

            <div className="demo-tour-head-meta">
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

              <h2 className="demo-tour-title" id="demo-tour-step-title">
                {currentStep.title}
              </h2>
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

          <p className="demo-tour-message">{currentStep.description}</p>

          {hintText ? (
            <div
              className={`demo-tour-hint${
                isActionLocked ? ' is-required' : isActionDone ? ' is-done' : ''
              }`}
            >
              {isActionLocked ? (
                <span className="demo-tour-action-pill required">Action requise</span>
              ) : isActionDone ? (
                <span className="demo-tour-action-pill done">Validé</span>
              ) : null}
              <span className="demo-tour-hint-text">{hintText}</span>
            </div>
          ) : null}

          <div className="demo-tour-footer">
            <button
              type="button"
              className="demo-tour-skip-btn"
              onClick={() => handleFinishTour(false)}
            >
              Passer directement en démo libre
            </button>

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
            </div>
          </div>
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
