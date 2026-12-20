import { todayIso } from '../constants';
import {
  ensureDemoPlayerOpen,
  getAppStateSnapshot,
  goToRpe,
  openPlayerSheet,
  openQuickCreate,
  resetAppForTutorial,
  scopedPlayers,
  setMatchesSubTab,
  setRpeAnalysisFocus,
  setSidebarCreateOpen,
  setTab,
  setTeamScope,
  setTestsSubTab,
} from '../store';
import type { TabId } from '../types';
import type { TourActionName } from './tourEvents';

export type TourInteractionMode = 'modal' | 'info' | 'click' | 'input';

export type TourChapterId = 'accueil' | 'effectif' | 'matchs' | 'tests' | 'rpe' | 'comm';

export interface TourChapter {
  id: TourChapterId;
  order: number;
  label: string;
  shortLabel: string;
}

export const TOUR_CHAPTERS: readonly TourChapter[] = [
  { id: 'accueil', order: 1, label: '1. Accueil', shortLabel: 'Accueil' },
  { id: 'effectif', order: 2, label: '2. Effectif & Médical', shortLabel: 'Effectif' },
  { id: 'matchs', order: 3, label: '3. Matchs', shortLabel: 'Matchs' },
  { id: 'tests', order: 4, label: '4. Tests & Saisie', shortLabel: 'Tests' },
  { id: 'rpe', order: 5, label: '5. Charge & RPE', shortLabel: 'RPE' },
  { id: 'comm', order: 6, label: '6. Chat & Action rapide', shortLabel: 'Chat & +' },
];

export interface TutorialStep {
  id: string;
  chapter: TourChapterId;
  title: string;
  description: string;
  actionHint?: string;
  inputDoneHint?: string;
  route?: TabId;
  targetSelector?: string;
  interactionMode: TourInteractionMode;
  requiredAction?: TourActionName;
  modalKind?: 'welcome' | 'conclusion';
  beforeEnter?: () => Promise<void> | void;
}

function isDesktopViewport(): boolean {
  return typeof window === 'undefined' ? true : window.innerWidth >= 960;
}

function nextFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function pickDemoRpePlayerId(): string | null {
  const snap = getAppStateSnapshot();
  const scoped = scopedPlayers(snap.players, 'all');
  const srpeIds = new Set(snap.srpe.map((e) => e.joueurId));
  const wellIds = new Set(snap.wellness.map((w) => w.joueurId));
  const candidate =
    scoped.find((p) => srpeIds.has(p.id) && wellIds.has(p.id)) ??
    scoped.find((p) => srpeIds.has(p.id)) ??
    scoped[0];
  return candidate?.id ?? null;
}

export const SPR_TUTORIAL_STEPS: readonly TutorialStep[] = [
  /* ===================== CHAPITRE 1 — ACCUEIL & NAVIGATION ===================== */
  {
    id: 'welcome',
    chapter: 'accueil',
    modalKind: 'welcome',
    interactionMode: 'modal',
    route: 'dashboard',
    title: 'Bienvenue au Stade Poitevin Rugby',
    description:
      'Je suis la Grand’Goule, votre guide sur la plateforme staff SPR. En moins de 2 minutes, parcourons ensemble tout l’outil : pilotage club, effectif et suivi médical, matchs, tests terrain, RPE & Wellness, chat et accès rapides.',
    beforeEnter: async () => {
      resetAppForTutorial();
      await nextFrame();
    },
  },
  {
    id: 'nav-sidebar',
    chapter: 'accueil',
    interactionMode: 'info',
    route: 'dashboard',
    targetSelector: '[data-tour="nav-sidebar"]',
    title: 'Navigation plate & périmètre club',
    description:
      'Tout le staff retrouve ses vues clés ici : Tableau de bord, Effectif, Matchs, Chat et le bouton + Créer. En haut de chaque page, le sélecteur « Tout le club » filtre instantanément l’une des 4 équipes actives (Fédérale 3, Excellence B, Mandragores F2, Féminines à X).',
    actionHint: 'Cliquez sur Suivant pour explorer le Tableau de bord.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('dashboard');
      await nextFrame();
    },
  },
  {
    id: 'dashboard-overview',
    chapter: 'accueil',
    interactionMode: 'info',
    route: 'dashboard',
    targetSelector: '[data-tour="dashboard-highlights"]',
    title: 'Vue d’ensemble avant séance',
    description:
      'Dès l’ouverture, vous avez le prochain match de Fédérale 3, la météo gazon du Stade Paul-Rébeilleau juste au-dessus, et les alertes actives (blessures, Carton Bleu FFR, vigilance charge) juste en dessous.',
    actionHint: 'Cliquez sur Suivant pour filtrer la disponibilité du groupe.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('dashboard');
      await nextFrame();
    },
  },
  {
    id: 'dispo-filter',
    chapter: 'accueil',
    interactionMode: 'click',
    route: 'dashboard',
    targetSelector: '[data-tour="dispo-counter-apte"]',
    requiredAction: 'dispo_filter_clicked',
    title: 'Disponibilité de l’effectif',
    description:
      'Ces compteurs résument l’état du groupe en temps réel (Aptes, Aménagés, Indisponibles, Carton Bleu). Un clic sur « Aptes » ouvre directement l’Effectif pré-filtré sur ce statut.',
    actionHint: 'Cliquez sur le compteur Aptes pour ouvrir la liste filtrée.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTeamScope('all');
      setTab('dashboard');
      await nextFrame();
    },
  },

  /* ===================== CHAPITRE 2 — EFFECTIF & MÉDICAL ===================== */
  {
    id: 'squad-open-player',
    chapter: 'effectif',
    interactionMode: 'click',
    route: 'squad',
    targetSelector: '[data-tour="squad-player-row"]',
    requiredAction: 'player_sheet_opened',
    title: 'Effectif, filtres & fiche complète',
    description:
      'Filtrez le groupe par ligne, passerelles ou statut, importez vos licenciés via CSV Oval-e ou ajoutez un joueur. Cliquez sur la première ligne pour ouvrir sa fiche individuelle complète.',
    actionHint: 'Cliquez sur le premier joueur de la liste.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('squad');
      await nextFrame();
    },
  },
  {
    id: 'player-medical-tab',
    chapter: 'effectif',
    interactionMode: 'click',
    route: 'squad',
    targetSelector: '[data-tour="player-sheet-medical-tab"]',
    requiredAction: 'player_tab_switched',
    title: 'Accéder au dossier médical',
    description:
      'Chaque fiche réunit identité, stats FFR, tests terrain, charge et suivi médical. Ouvrez l’onglet Blessures pour consulter le suivi directement dans la fiche sans quitter l’effectif.',
    actionHint: 'Cliquez sur l’onglet Blessures (ou Cartons) dans la fiche.',
    beforeEnter: async () => {
      setTab('squad');
      ensureDemoPlayerOpen('profil');
      await nextFrame();
    },
  },
  {
    id: 'player-medical-read',
    chapter: 'effectif',
    interactionMode: 'info',
    route: 'squad',
    targetSelector: '[data-tour="player-sheet-medical-body"]',
    title: 'Suivi médical & Carton Bleu FFR',
    description:
      'Le staff retrouve ici l’historique des blessures, les phases de réathlétisation et le référent médical. L’onglet voisin « Cartons » pilote le protocole commotion Carton Bleu FFR (6 paliers et dates seuils) ainsi que les cartons jaunes et rouges.',
    actionHint: 'Cliquez sur Suivant pour refermer la fiche et passer aux Matchs.',
    beforeEnter: async () => {
      setTab('squad');
      const snap = getAppStateSnapshot();
      const targetTab = snap.playerSheetTab === 'cartons' ? 'cartons' : 'blessures';
      ensureDemoPlayerOpen(targetTab);
      await nextFrame();
    },
  },

  /* ===================== CHAPITRE 3 — MATCHS ===================== */
  {
    id: 'matches-overview',
    chapter: 'matchs',
    interactionMode: 'info',
    route: 'matches',
    targetSelector: '[data-tour="matches-header"]',
    title: 'Matchs, Classement & Feuille de match',
    description:
      'L’onglet Matchs rassemble le calendrier Aller/Retour et les bilans des 4 équipes, le classement Poule 14 avec ses zones réglementaires, et la Feuille de match XV/X avec blocage médical automatique des joueurs indisponibles ou sous Carton Bleu.',
    actionHint: 'Cliquez sur Suivant pour découvrir les Tests physiques.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setMatchesSubTab('calendar');
      setTab('matches');
      await nextFrame();
    },
  },

  /* ===================== CHAPITRE 4 — TESTS PHYSIQUES & SAISIE ===================== */
  {
    id: 'nav-tests',
    chapter: 'tests',
    interactionMode: 'click',
    route: 'tests',
    targetSelector: '[data-tour="nav-tests"]',
    requiredAction: 'nav_tests_clicked',
    title: 'Ouvrir les Tests physiques',
    description:
      'Les 6 tests terrain du protocole SPR (Bronco 1 200 m, 30-15 IFT, Yo-Yo IR1, Sprints 10/20/40 m, Test 505 G/D et Broad Jump) sont accessibles directement depuis le menu + Créer.',
    actionHint: 'Cliquez sur « Tests physiques » pour ouvrir le protocole terrain.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      if (isDesktopViewport()) {
        openQuickCreate(null);
        setSidebarCreateOpen(true);
      } else {
        setSidebarCreateOpen(false);
        openQuickCreate('menu');
      }
      await nextFrame();
    },
  },
  {
    id: 'tests-entry-input',
    chapter: 'tests',
    interactionMode: 'input',
    route: 'tests',
    targetSelector: '[data-tour="tests-entry-bronco"]',
    requiredAction: 'tests_entry_typed',
    title: 'Saisie rapide au bord du terrain',
    description:
      'Dans l’onglet Saisir (ou via + Nouvelle campagne), entrez directement une mesure terrain. Tapez par exemple « 5:12 » dans le Bronco 1 200 m : la MAS (m/s et km/h) se calcule instantanément.',
    actionHint: 'Saisissez un temps (ex. 5:12) dans le champ Bronco, puis cliquez sur Suivant.',
    inputDoneHint: 'Parfait ! La MAS est calculée en direct. Cliquez sur Suivant pour comparer les campagnes.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('tests');
      setTestsSubTab('entry');
      await nextFrame();
    },
  },
  {
    id: 'tests-compare',
    chapter: 'tests',
    interactionMode: 'click',
    route: 'tests',
    targetSelector: '[data-tour="tests-compare-seg"]',
    requiredAction: 'tests_compare_opened',
    title: 'Comparaison Août vs Décembre',
    description:
      'Comparez deux campagnes côte à côte pour suivre la progression Avants vs Trois-quarts et chaque évolution individuelle sur les 6 tests.',
    actionHint: 'Cliquez sur l’onglet Comparaison.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('tests');
      await nextFrame();
    },
  },
  {
    id: 'tests-export',
    chapter: 'tests',
    interactionMode: 'info',
    route: 'tests',
    targetSelector: '[data-tour="tests-export-group"]',
    title: 'Exporter un bilan staff (PDF A4 / CSV)',
    description:
      'Besoin de partager le bilan avant la mise en place ? Les boutons CSV et PDF A4 génèrent immédiatement un rapport prêt à diffuser au staff — vous pouvez cliquer pour tester sans quitter la visite.',
    actionHint: 'Testez un export si vous le souhaitez, puis cliquez sur Suivant.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('tests');
      setTestsSubTab('compare');
      await nextFrame();
    },
  },

  /* ===================== CHAPITRE 5 — RPE & WELLNESS ===================== */
  {
    id: 'rpe-wellness-entry',
    chapter: 'rpe',
    interactionMode: 'click',
    route: 'rpe',
    targetSelector: '[data-tour="rpe-wellness-form"]',
    requiredAction: 'rpe_wellness_submitted',
    title: 'Simuler une saisie RPE & Wellness',
    description:
      'Je calcule la charge interne (sRPE) et le bien-être Hooper autour de chaque séance terrain. Ajuste librement l’effort perçu ou la durée puis clique sur Enregistrer pour simuler une saisie en mémoire.',
    actionHint: 'Ajustez le RPE ou la durée si besoin, puis cliquez sur « Enregistrer ».',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTeamScope('all');
      const demoPlayerId = pickDemoRpePlayerId();
      setRpeAnalysisFocus(demoPlayerId, 'equipe');
      goToRpe('saisie', {
        joueurId: demoPlayerId ?? undefined,
        date: todayIso(),
        typeSeance: 'Terrain',
        dureeMin: 75,
        rpe: 7,
        note: 'Simulation séance démo',
      });
      await nextFrame();
    },
  },
  {
    id: 'rpe-wellness-analysis',
    chapter: 'rpe',
    interactionMode: 'click',
    route: 'rpe',
    targetSelector: '[data-tour="rpe-wellness-analysis"]',
    requiredAction: 'rpe_wellness_analysis_viewed',
    title: 'Analyser la charge RPE & Wellness',
    description:
      'Ta saisie est déjà intégrée sur la courbe RPE, l’ACWR et l’indice Hooper de ce joueur ! Bascule sur « Équipe » ou « Poste » pour comparer sa charge au groupe.',
    actionHint: 'Cliquez sur « Équipe » ou « Poste » dans le sélecteur du graphique.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      const snap = getAppStateSnapshot();
      const focusId = snap.rpeFocusPlayerId ?? pickDemoRpePlayerId();
      setRpeAnalysisFocus(focusId, 'joueur');
      goToRpe('donnees');
      await nextFrame();
    },
  },

  /* ===================== CHAPITRE 6 — CHAT & ACTION RAPIDE ===================== */
  {
    id: 'chat-overview',
    chapter: 'comm',
    interactionMode: 'info',
    route: 'chat',
    targetSelector: '[data-tour="chat-overview"]',
    title: 'Messagerie staff, groupes & sondages',
    description:
      'L’onglet Chat centralise les échanges par équipe ou par ligne, les messages directs et les sondages interactifs (ex. disponibilités d’entraînement) sans quitter la plateforme.',
    actionHint: 'Cliquez sur Suivant pour voir le bouton d’action rapide + Créer.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      setTab('chat');
      await nextFrame();
    },
  },
  {
    id: 'quick-create',
    chapter: 'comm',
    interactionMode: 'info',
    route: 'chat',
    targetSelector: '[data-tour="quick-create-menu"]',
    title: 'Action rapide « + Créer »',
    description:
      'Accessible partout en 2 clics, « + Créer » ouvre directement vos 4 modules de saisie : RPE / Wellness (charge & Hooper), Séances terrain, Tests physiques et Médical (blessures & cartons).',
    actionHint: 'Cliquez sur Suivant pour terminer la visite guidée.',
    beforeEnter: async () => {
      openPlayerSheet(null);
      if (isDesktopViewport()) {
        openQuickCreate(null);
        setSidebarCreateOpen(true);
      } else {
        setSidebarCreateOpen(false);
        openQuickCreate('menu');
      }
      await nextFrame();
    },
  },

  /* ===================== CONCLUSION ===================== */
  {
    id: 'conclusion',
    chapter: 'comm',
    modalKind: 'conclusion',
    interactionMode: 'modal',
    route: 'dashboard',
    title: 'Vous avez exploré toute l’application',
    description:
      'Tableau de bord, Effectif & Médical, Matchs, Tests physiques, RPE & Wellness, Chat et + Créer : vous connaissez tout l’espace staff du Stade Poitevin Rugby. À vous de jouer !',
    beforeEnter: async () => {
      openPlayerSheet(null);
      openQuickCreate(null);
      setSidebarCreateOpen(false);
      await nextFrame();
    },
  },
];

const AMIENS_RPE_OVERRIDES: Readonly<Record<string, Pick<TutorialStep, 'description'>>> = {
  'rpe-wellness-entry': {
    description:
      'Je calcule la charge interne (sRPE) et le bien-être Hooper autour de chaque entraînement. Ajuste librement l’effort perçu ou la durée puis clique sur Enregistrer pour simuler une saisie en mémoire.',
  },
  'rpe-wellness-analysis': {
    description:
      'Ta saisie est déjà intégrée sur la courbe RPE, l’ACWR et l’indice Hooper de ce joueur ! Bascule sur « Équipe » ou « Poste » pour comparer sa charge à l’effectif.',
  },
};

export function getTutorialSteps(clubSlug?: string): readonly TutorialStep[] {
  if (clubSlug !== 'amiens-sc') return SPR_TUTORIAL_STEPS;
  return SPR_TUTORIAL_STEPS.map((step) => {
    const override = AMIENS_RPE_OVERRIDES[step.id];
    return override ? { ...step, ...override } : step;
  });
}

export const getTourSteps = getTutorialSteps;

export function getChapterMeta(chapterId: TourChapterId): TourChapter {
  return TOUR_CHAPTERS.find((c) => c.id === chapterId) ?? TOUR_CHAPTERS[0];
}
