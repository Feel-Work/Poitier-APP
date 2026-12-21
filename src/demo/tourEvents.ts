import { isDemoMode } from './demoConfig';

export type TourActionName =
  | 'player_created'
  | 'dispo_filter_clicked'
  | 'player_sheet_opened'
  | 'player_tab_switched'
  | 'nav_medical_clicked'
  | 'nav_rpe_clicked'
  | 'nav_seances_clicked'
  | 'nav_matches_clicked'
  | 'nav_tests_clicked'
  | 'tests_entry_opened'
  | 'tests_entry_typed'
  | 'tests_bronco_valid'
  | 'tests_bronco_invalid'
  | 'tests_compare_opened'
  | 'export_triggered'
  | 'rpe_wellness_submitted'
  | 'rpe_wellness_analysis_viewed'
  | 'nav_chat_clicked'
  | 'quick_create_opened';

const VALID_ACTIONS = new Set<string>([
  'player_created',
  'dispo_filter_clicked',
  'player_sheet_opened',
  'player_tab_switched',
  'nav_medical_clicked',
  'nav_rpe_clicked',
  'nav_seances_clicked',
  'nav_matches_clicked',
  'nav_tests_clicked',
  'tests_entry_opened',
  'tests_entry_typed',
  'tests_bronco_valid',
  'tests_bronco_invalid',
  'tests_compare_opened',
  'export_triggered',
  'rpe_wellness_submitted',
  'rpe_wellness_analysis_viewed',
  'nav_chat_clicked',
  'quick_create_opened',
]);

interface TourActionDetail {
  actionName: TourActionName;
}

const TOUR_EVENT_NAME = 'spr:demo-tour-action';
const CLOSE_OVERLAYS_EVENT_NAME = 'spr:demo-close-overlays';

/** Demande la fermeture synchrone de tous les tiroirs/modales ouverts (y compris à état local). */
export function emitCloseOverlays(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLOSE_OVERLAYS_EVENT_NAME));
}

/** S'abonne à l'événement global de fermeture des tiroirs/modales. */
export function onCloseOverlays(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (): void => handler();
  window.addEventListener(CLOSE_OVERLAYS_EVENT_NAME, listener);
  return () => {
    window.removeEventListener(CLOSE_OVERLAYS_EVENT_NAME, listener);
  };
}

function isTourActionName(value: unknown): value is TourActionName {
  return typeof value === 'string' && VALID_ACTIONS.has(value);
}

/** Émet un événement d'action du tutoriel (no-op strict hors mode démo). */
export function emitTourAction(actionName: TourActionName): void {
  if (!isDemoMode || typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<TourActionDetail>(TOUR_EVENT_NAME, {
      detail: { actionName },
    }),
  );
}

/** S'abonne aux actions du tutoriel et renvoie la fonction de désabonnement. */
export function onTourAction(handler: (actionName: TourActionName) => void): () => void {
  if (!isDemoMode || typeof window === 'undefined') {
    return () => {};
  }
  const listener = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    const detail: unknown = event.detail;
    if (typeof detail !== 'object' || detail === null) return;
    const actionName = (detail as Record<string, unknown>)['actionName'];
    if (!isTourActionName(actionName)) return;
    handler(actionName);
  };
  window.addEventListener(TOUR_EVENT_NAME, listener);
  return () => {
    window.removeEventListener(TOUR_EVENT_NAME, listener);
  };
}

/** Trouve le premier élément correspondant au sélecteur qui est réellement visible (dimensions > 0). */
export function findRenderedElement(selector: string): Element | null {
  if (typeof document === 'undefined' || !selector) return null;
  const matches = document.querySelectorAll(selector);
  for (let i = 0; i < matches.length; i += 1) {
    const candidate = matches[i];
    if (!candidate) continue;
    const rect = candidate.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return candidate;
    }
  }
  return null;
}

/**
 * Attend qu'un élément rendu correspondant à `selector` apparaisse dans le DOM
 * (MutationObserver + court polling de secours pour les changements CSS/animations).
 */
export function waitForElement(selector: string, timeoutMs = 4000): Promise<Element | null> {
  if (!isDemoMode || typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  const immediate = findRenderedElement(selector);
  if (immediate) return Promise.resolve(immediate);

  const root = document.body ?? document.documentElement;
  if (!root) {
    return Promise.resolve(null);
  }

  return new Promise<Element | null>((resolve) => {
    let settled = false;

    const finish = (result: Element | null): void => {
      if (settled) return;
      settled = true;
      observer?.disconnect();
      window.clearInterval(pollId);
      window.clearTimeout(timerId);
      resolve(result);
    };

    const check = (): void => {
      const found = findRenderedElement(selector);
      if (found) finish(found);
    };

    const observer =
      typeof MutationObserver !== 'undefined' ? new MutationObserver(check) : null;

    if (observer) {
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-tour', 'hidden', 'style', 'class', 'open'],
      });
    }

    const pollId = window.setInterval(check, 50);
    const timerId = window.setTimeout(() => {
      finish(findRenderedElement(selector));
    }, timeoutMs);
  });
}
