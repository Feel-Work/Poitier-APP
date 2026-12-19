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
}

export interface DemoSessionState {
  /** `false` en mode bypass (app finale) : aucun verrouillage, chrono ni stockage. */
  active: boolean;
  status: DemoStatus;
  club: ClubDemoConfig | null;
  expiresAt: number | null;
}

const STORAGE_KEY = 'spr_demo_session_v1';

const BYPASS_STATE: DemoSessionState = {
  active: false,
  status: 'demo_active',
  club: null,
  expiresAt: null,
};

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
    return { code: o.code, clubSlug: o.clubSlug, status: o.status, expiresAt };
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
    return { active: true, status: 'tutorial', club: urlClub, expiresAt: null };
  }
  if (stored && storedClub) {
    if (stored.status === 'expired') {
      return { active: true, status: 'expired', club: storedClub, expiresAt: stored.expiresAt };
    }
    if (stored.status === 'demo_active') {
      const end = stored.expiresAt;
      if (end === null || end <= Date.now()) {
        return { active: true, status: 'expired', club: storedClub, expiresAt: end };
      }
      return { active: true, status: 'demo_active', club: storedClub, expiresAt: end };
    }
    if (stored.status === 'tutorial') {
      const end = stored.expiresAt;
      if (end !== null && end <= Date.now()) {
        return { active: true, status: 'expired', club: storedClub, expiresAt: end };
      }
      return { active: true, status: 'tutorial', club: storedClub, expiresAt: end };
    }
    if (sameStoredCode && urlClub) {
      return { active: true, status: 'tutorial', club: urlClub, expiresAt: null };
    }
  }
  return { active: true, status: 'locked', club: null, expiresAt: null };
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
  setState({ active: true, status: 'tutorial', club, expiresAt: null });
  return true;
}

/** Démarre le chrono s'il n'existe pas encore ; sinon reprend sans réinitialiser `expiresAt`. */
export function startDemoTimer(): void {
  if (!isDemoMode || !state.club) return;
  const now = Date.now();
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
    });
    return;
  }
  setState({
    active: true,
    status: 'demo_active',
    club: state.club,
    expiresAt: now + DEMO_DURATION_SECONDS * 1000,
  });
}

/** Reprend l'essai libre en conservant l'`expiresAt` existant. */
export function resumeDemo(): void {
  startDemoTimer();
}

/** Revient au tutoriel sans effacer ni réinitialiser un chrono déjà actif. */
export function restartTutorial(): void {
  if (!isDemoMode || !state.club) return;
  if (state.expiresAt !== null && state.expiresAt <= Date.now()) {
    expireDemo();
    return;
  }
  setState({
    active: true,
    status: 'tutorial',
    club: state.club,
    expiresAt: state.expiresAt,
  });
}

export function expireDemo(): void {
  if (!isDemoMode || !state.club || state.status === 'expired') return;
  setState({ active: true, status: 'expired', club: state.club, expiresAt: state.expiresAt });
}

/* ---------- Hooks ---------- */

export function useDemoSession(): DemoSessionState {
  const s = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const { active, status, expiresAt } = s;

  useEffect(() => {
    if (!active || (status !== 'demo_active' && status !== 'tutorial') || expiresAt === null) {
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
