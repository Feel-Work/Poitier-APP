import { isDemoMode } from './demoConfig';

export type TourActionName =
  | 'dispo_filter_clicked'
  | 'player_sheet_opened'
  | 'player_tab_switched'
  | 'tests_compare_opened'
  | 'export_triggered';

interface TourActionDetail {
  actionName: TourActionName;
}

const TOUR_EVENT_NAME = 'spr:demo-tour-action';

function isTourActionName(value: unknown): value is TourActionName {
  return (
    value === 'dispo_filter_clicked' ||
    value === 'player_sheet_opened' ||
    value === 'player_tab_switched' ||
    value === 'tests_compare_opened' ||
    value === 'export_triggered'
  );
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

function findRenderedElement(selector: string): Element | null {
  if (typeof document === 'undefined') return null;
  const matches = document.querySelectorAll(selector);
  for (let i = 0; i < matches.length; i += 1) {
    const candidate = matches[i];
    if (candidate && candidate.getClientRects().length > 0) {
      return candidate;
    }
  }
  return null;
}

/** Attend qu'un élément rendu correspondant à `selector` apparaisse dans le DOM. */
export function waitForElement(selector: string, timeoutMs = 4000): Promise<Element | null> {
  if (!isDemoMode || typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  const immediate = findRenderedElement(selector);
  if (immediate) return Promise.resolve(immediate);

  const root = document.body ?? document.documentElement;
  if (!root || typeof MutationObserver === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise<Element | null>((resolve) => {
    let settled = false;

    const finish = (result: Element | null): void => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      window.clearTimeout(timerId);
      resolve(result);
    };

    const observer = new MutationObserver(() => {
      const found = findRenderedElement(selector);
      if (found) finish(found);
    });

    const timerId = window.setTimeout(() => {
      finish(findRenderedElement(selector));
    }, timeoutMs);

    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-tour', 'hidden', 'style', 'class'],
    });
  });
}
