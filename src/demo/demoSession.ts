import { useEffect, useSyncExternalStore } from 'react';
import {
  DEMO_DURATION_SECONDS,
  findClubByCode,
  findClubBySlug,
  isDemoMode,
  type ClubDemoConfig,
} from './demoConfig';

export type DemoStatus = 'locked' | 'tutorial' | 'demo_active' | 'expired';

/** Seules métadonnées persistées : jamais de donnée médicale. */
interface StoredDemoSession {
  code: string;
  clubSlug: string;
  status: DemoStatus;
  expiresAt: number | null;
  pausedRemainingMs?: number | null;
}

export interface DemoSessionState {
  /** `false` en mode bypass (app finale) : aucun verrouillage, chrono ni stockage. */
  active: boolean;
  status: DemoStatus;
  club: ClubDemoConfig | null;
  expiresAt: number | null;
  /** Temps restant gelé lorsque le tutoriel est relancé pendant une démo libre. */
  pausedRemainingMs: number | null;
  /** Incrémenté à chaque (re)lancement du tutoriel pour repartir proprement à l'étape 1. */
  tutorialRunId: number;
}

const STORAGE_KEY = 'spr_demo_session_v1';

const BYPASS_STATE: DemoSessionState = {
  active: false,
  status: 'demo_active',
  club: null,
  expiresAt: null,
  pausedRemainingMs: null,
  tutorialRunId: 0,
};

let runCounter = 1;

/* ---------- Stockage isolé (point de branchement Supabase futur) ---------- */

function isStatus(v: unknown): v is DemoStatus {
  return v === 'locked' || v === 'tutorial' || v === 'demo_active' || v === 'expired';
}

function readStorage(): StoredDemoSession | null {
  if (!isDemoMode) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const o = data as Record<string, unknown>;
    if (typeof o.code !== 'string' || typeof o.clubSlug !== 'string' || !isStatus(o.status)) {
      return null;
    }
    const expiresAt = typeof o.expiresAt === 'number' ? o.expiresAt : null;
    const pausedRemainingMs =
      typeof o.pausedRemainingMs === 'number' && o.pausedRemainingMs > 0
        ? o.pausedRemainingMs
        : null;
    return { code: o.code, clubSlug: o.clubSlug, status: o.status, expiresAt, pausedRemainingMs };
  } catch {
    return null;
  }
}

function writeStorage(value: StoredDemoSession): void {
  if (!isDemoMode) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* stockage indisponible : la session reste en mémoire */
  }
}

function clearStorage(): void {
  if (!isDemoMode) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignoré */
  }
}

/* ---------- Lecture de ?code=... ---------- */

export function readUrlCode(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('code');
  if (raw === null) return null;
  const code = raw.trim().toUpperCase();
  return code === '' ? null : code;
}

/* ---------- Store ---------- */

function persist(s: DemoSessionState): void {
  if (!s.active || !s.club) {
    clearStorage();
    return;
  }
  writeStorage({
    code: s.club.code,
    clubSlug: s.club.slug,
    status: s.status,
    expiresAt: s.expiresAt,
    pausedRemainingMs: s.pausedRemainingMs,
  });
}

function computeInitialState(): DemoSessionState {
  if (!isDemoMode) return BYPASS_STATE;
  const stored = readStorage();
  const storedClub = stored ? findClubBySlug(stored.clubSlug) : null;
  const urlCode = readUrlCode();
  const urlClub = urlCode ? findClubByCode(urlCode) : null;
  const sameStoredCode =
    stored !== null &&
    storedClub !== null &&
    urlClub !== null &&
    stored.code.trim().toUpperCase() === urlClub.code.trim().toUpperCase() &&
    storedClub.slug === urlClub.slug;

  // Un code d'URL valide, différent de la session stockée, démarre une nouvelle session.
  if (urlClub && !sameStoredCode) {
    return {
      active: true,
      status: 'tutorial',
      club: urlClub,
      expiresAt: null,
      pausedRemainingMs: null,
      tutorialRunId: runCounter,
    };
  }
  if (stored && storedClub) {
    if (stored.status === 'expired') {
      return {
        active: true,
        status: 'expired',
        club: storedClub,
        expiresAt: stored.expiresAt,
        pausedRemainingMs: null,
        tutorialRunId: runCounter,
      };
    }
    if (stored.status === 'demo_active') {
      const end = stored.expiresAt;
      if (end === null || end <= Date.now()) {
        return {
          active: true,
          status: 'expired',
          club: storedClub,
          expiresAt: end,
          pausedRemainingMs: null,
          tutorialRunId: runCounter,
        };
      }
      return {
        active: true,
        status: 'demo_active',
        club: storedClub,
        expiresAt: end,
        pausedRemainingMs: null,
        tutorialRunId: runCounter,
      };
    }
    if (stored.status === 'tutorial') {
      // Chronomètre strictement en pause pendant le tutoriel.
      let paused = stored.pausedRemainingMs ?? null;
      if (paused === null && stored.expiresAt !== null) {
        const rem = stored.expiresAt - Date.now();
        if (rem <= 0) {
          return {
            active: true,
            status: 'expired',
            club: storedClub,
            expiresAt: stored.expiresAt,
            pausedRemainingMs: null,
            tutorialRunId: runCounter,
          };
        }
        paused = rem;
      }
      return {
        active: true,
        status: 'tutorial',
        club: storedClub,
        expiresAt: null,
        pausedRemainingMs: paused,
        tutorialRunId: runCounter,
      };
    }
    if (sameStoredCode && urlClub) {
      return {
        active: true,
        status: 'tutorial',
        club: urlClub,
        expiresAt: null,
        pausedRemainingMs: null,
        tutorialRunId: runCounter,
      };
    }
  }
  return {
    active: true,
    status: 'locked',
    club: null,
    expiresAt: null,
    pausedRemainingMs: null,
    tutorialRunId: runCounter,
  };
}

let state: DemoSessionState = computeInitialState();
persist(state);
const listeners = new Set<() => void>();

function setState(next: DemoSessionState): void {
  state = next;
  persist(state);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): DemoSessionState {
  return state;
}

/* ---------- Actions ---------- */

/** Valide un code saisi. Renvoie `true` si le club est connu (passe en tutoriel). */
export function submitDemoCode(code: string): boolean {
  if (!isDemoMode) return true;
  const club = findClubByCode(code);
  if (!club) return false;
  runCounter += 1;
  setState({
    active: true,
    status: 'tutorial',
    club,
    expiresAt: null,
    pausedRemainingMs: null,
    tutorialRunId: runCounter,
  });
  return true;
}

/** Démarre les 15 min de démo libre (ou reprend le temps gelé si le tuto a été relancé). */
export function startDemoTimer(): void {
  if (!isDemoMode || !state.club) return;
  const now = Date.now();

  if (state.pausedRemainingMs !== null) {
    if (state.pausedRemainingMs <= 0) {
      expireDemo();
      return;
    }
    setState({
      active: true,
      status: 'demo_active',
      club: state.club,
      expiresAt: now + state.pausedRemainingMs,
      pausedRemainingMs: null,
      tutorialRunId: state.tutorialRunId,
    });
    return;
  }

  if (state.expiresAt !== null) {
    if (state.expiresAt <= now) {
      expireDemo();
      return;
    }
    setState({
      active: true,
      status: 'demo_active',
      club: state.club,
      expiresAt: state.expiresAt,
      pausedRemainingMs: null,
      tutorialRunId: state.tutorialRunId,
    });
    return;
  }

  setState({
    active: true,
    status: 'demo_active',
    club: state.club,
    expiresAt: now + DEMO_DURATION_SECONDS * 1000,
    pausedRemainingMs: null,
    tutorialRunId: state.tutorialRunId,
  });
}

/** Reprend l'essai libre en conservant le temps restant. */
export function resumeDemo(): void {
  startDemoTimer();
}

/** Relance le tutoriel depuis l'étape 1 en mettant en pause le chrono éventuel. */
export function restartTutorial(): void {
  if (!isDemoMode || !state.club) return;
  let paused = state.pausedRemainingMs;
  if (state.expiresAt !== null) {
    const remaining = state.expiresAt - Date.now();
    if (remaining <= 0) {
      expireDemo();
      return;
    }
    paused = remaining;
  }
  runCounter += 1;
  setState({
    active: true,
    status: 'tutorial',
    club: state.club,
    expiresAt: null,
    pausedRemainingMs: paused,
    tutorialRunId: runCounter,
  });
}

export function expireDemo(): void {
  if (!isDemoMode || !state.club || state.status === 'expired') return;
  setState({
    active: true,
    status: 'expired',
    club: state.club,
    expiresAt: state.expiresAt,
    pausedRemainingMs: null,
    tutorialRunId: state.tutorialRunId,
  });
}

/* ---------- Hooks ---------- */

export function useDemoSession(): DemoSessionState {
  const s = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const { active, status, expiresAt } = s;

  useEffect(() => {
    // Le chronomètre ne s'écoule jamais pendant le tutoriel.
    if (!active || status !== 'demo_active' || expiresAt === null) {
      return undefined;
    }
    const check = (): void => {
      if (Date.now() >= expiresAt) expireDemo();
    };
    check();
    const id = window.setInterval(check, 500);
    return () => window.clearInterval(id);
  }, [active, status, expiresAt]);

  return s;
}

/** Secondes restantes, synchronisées sur `expiresAt`. */
export function useRemainingSeconds(expiresAt: number | null): number {
  const subscribeTick = (cb: () => void): (() => void) => {
    const id = window.setInterval(cb, 250);
    return () => window.clearInterval(id);
  };
  const getRemaining = (): number =>
    expiresAt === null ? 0 : Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  return useSyncExternalStore(subscribeTick, getRemaining, getRemaining);
}
