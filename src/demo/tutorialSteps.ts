import type { DemoPlayerPrefill } from '../store';
import type { TabId } from '../types';
import type { MascotPose } from './DemoMascot';
import type { TourActionName } from './tourEvents';

export type TourInteractionMode = 'modal' | 'info' | 'click' | 'input';

export type TourChapterId = 'recrue' | 'fiche' | 'charge' | 'tests';

export interface TourChapter {
  id: TourChapterId;
  order: number;
  label: string;
  shortLabel: string;
}

export const TOUR_CHAPTERS: readonly TourChapter[] = [
  { id: 'recrue', order: 1, label: '1. Recrue & Dispo', shortLabel: 'Recrue' },
  { id: 'fiche', order: 2, label: '2. Fiche & Médical', shortLabel: 'Fiche' },
  { id: 'charge', order: 3, label: '3. Charge & RPE', shortLabel: 'RPE' },
  { id: 'tests', order: 4, label: '4. Tests & Export', shortLabel: 'Tests' },
];

export interface TutorialStep {
  id: string;
  chapter: TourChapterId;
  pose: MascotPose;
  title: string;
  description: string;
  actionHint?: string;
  inputDoneHint?: string;
  route?: TabId;
  targetSelector?: string;
  interactionMode: TourInteractionMode;
  requiredAction: TourActionName;
}

export interface TourConclusionCopy {
  pose: MascotPose;
  title: string;
  description: string;
}

/** Recrue pré-remplie uniquement pendant l'étape 1 du tutoriel démo. */
export function getDemoRecruitPrefill(clubSlug?: string): DemoPlayerPrefill {
  if (clubSlug === 'amiens-sc') {
    return {
      prenom: 'Théo',
      nom: 'Laurent',
      genre: 'M',
      equipeIds: ['team-f3'],
      poste: 'Milieu relayeur',
      ligne: 'Trois-quarts',
      statutMedicalBase: 'Apte',
      tailleCm: '181',
      poidsKg: '76',
      provenance: 'Centre de formation',
      recrue2026: true,
    };
  }
  return {
    prenom: 'Lucas',
    nom: 'Moreau',
    genre: 'M',
    equipeIds: ['team-f3'],
    poste: 'Centre',
    ligne: 'Trois-quarts',
    statutMedicalBase: 'Apte',
    tailleCm: '184',
    poidsKg: '92',
    provenance: 'Formation SPR',
    recrue2026: true,
  };
}

function buildSteps(clubSlug?: string, createdPlayerName?: string | null): readonly TutorialStep[] {
  const isFoot = clubSlug === 'amiens-sc';
  const cleanName = createdPlayerName?.trim() || null;
  const recruitLabel = cleanName ?? 'ta recrue';
  const recruitPossessive = cleanName ? `de ${cleanName}` : 'de ta recrue';

  return [
    {
      id: 'create-player',
      chapter: 'recrue',
      pose: 'recruit',
      interactionMode: 'click',
      route: 'squad',
      targetSelector: '[data-tour="squad-create-player"]',
      requiredAction: 'player_created',
      title: 'Créer ta recrue en mémoire',
      description: isFoot
        ? 'Je t’accompagne pas à pas autour d’une nouvelle recrue de test. Modifie un champ si tu le souhaites puis clique sur « Ajouter à l’effectif ».'
        : 'Je suis la Grand’Goule, ton guide staff SPR ! Modifie un champ de cette recrue rugby si tu le souhaites puis clique sur « Ajouter à l’effectif ».',
      actionHint: 'Personnalisez un champ si besoin, puis cliquez sur « Ajouter à l’effectif ».',
    },
    {
      id: 'dispo-filter',
      chapter: 'recrue',
      pose: 'guide',
      interactionMode: 'click',
      route: 'dashboard',
      targetSelector: '[data-tour="dispo-counter"]',
      requiredAction: 'dispo_filter_clicked',
      title: 'Disponibilité de l’effectif',
      description: cleanName
        ? `Je viens d’intégrer ${cleanName} aux compteurs du groupe en direct. Clique sur ce compteur pour filtrer l’effectif sur son statut.`
        : 'Je suis l’état du groupe en temps réel avant chaque séance. Clique sur ce compteur de disponibilité pour filtrer l’effectif.',
      actionHint: 'Cliquez sur le compteur surligné pour ouvrir l’Effectif filtré.',
    },
    {
      id: 'squad-open-player',
      chapter: 'fiche',
      pose: 'focus',
      interactionMode: 'click',
      route: 'squad',
      targetSelector: '[data-tour="squad-player-row"]',
      requiredAction: 'player_sheet_opened',
      title: cleanName ? `Ouvrir la fiche ${recruitPossessive}` : 'Ouvrir la fiche joueur',
      description: cleanName
        ? `Retrouve ${cleanName} directement en tête de ton effectif filtré. Clique sur sa ligne pour ouvrir sa fiche complète.`
        : 'Tu retrouves ici les joueurs filtrés par statut. Clique sur la ligne surlignée pour ouvrir sa fiche complète.',
      actionHint: cleanName
        ? `Cliquez sur la ligne de ${cleanName}.`
        : 'Cliquez sur le joueur surligné dans la liste.',
    },
    {
      id: 'player-medical-tab',
      chapter: 'fiche',
      pose: 'medical',
      interactionMode: 'click',
      route: 'squad',
      targetSelector: '[data-tour="player-sheet-medical-tab"]',
      requiredAction: 'player_tab_switched',
      title: isFoot ? 'Suivi médical & protocole' : 'Suivi médical & Carton Bleu FFR',
      description: isFoot
        ? `Je regroupe blessures et indisponibilités ${recruitPossessive} au même endroit. Ouvre l’onglet Blessures ou Cartons pour vérifier son suivi.`
        : `Je rassemble blessures et protocole Carton Bleu FFR ${recruitPossessive} sans quitter la fiche. Clique sur l’onglet Blessures (ou Cartons).`,
      actionHint: 'Cliquez sur l’onglet Blessures (ou Cartons) dans la fiche.',
    },
    {
      id: 'rpe-wellness-entry',
      chapter: 'charge',
      pose: 'effort',
      interactionMode: 'click',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-wellness-form"]',
      requiredAction: 'rpe_wellness_submitted',
      title: 'Simuler une saisie RPE & Wellness',
      description: isFoot
        ? `J’ai pré-sélectionné ${recruitLabel} pour simuler sa charge interne (sRPE) en mémoire. Ajuste l’effort perçu ou la durée puis clique sur Enregistrer.`
        : `J’ai pré-sélectionné ${recruitLabel} pour simuler sa charge de séance terrain en mémoire. Ajuste le RPE ou la durée puis clique sur Enregistrer.`,
      actionHint: 'Ajustez le RPE ou la durée si besoin, puis cliquez sur « Enregistrer ».',
    },
    {
      id: 'rpe-wellness-analysis',
      chapter: 'charge',
      pose: 'analyze',
      interactionMode: 'click',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-wellness-analysis"]',
      requiredAction: 'rpe_wellness_analysis_viewed',
      title: 'Analyser la charge RPE & Wellness',
      description: isFoot
        ? `La saisie ${recruitPossessive} apparaît aussitôt sur sa courbe RPE, ACWR et Hooper ! Bascule sur « Équipe » ou « Poste » pour la comparer à l’effectif.`
        : `La saisie ${recruitPossessive} apparaît aussitôt sur sa courbe RPE, ACWR et Hooper ! Bascule sur « Équipe » ou « Poste » pour la comparer au groupe.`,
      actionHint: 'Cliquez sur « Équipe » ou « Poste » dans le sélecteur du graphique.',
    },
    {
      id: 'tests-compare',
      chapter: 'tests',
      pose: 'guide',
      interactionMode: 'click',
      route: 'tests',
      targetSelector: '[data-tour="tests-compare-seg"]',
      requiredAction: 'tests_compare_opened',
      title: 'Comparaison Août vs Décembre',
      description: isFoot
        ? 'Élargissons maintenant au groupe entier : je compare deux campagnes de bilans physiques côte à côte. Clique sur l’onglet Comparaison.'
        : 'Élargissons au collectif Fédérale 3 : j’oppose deux campagnes des 6 tests terrain SPR en un clic. Clique sur l’onglet Comparaison.',
      actionHint: 'Cliquez sur l’onglet Comparaison.',
    },
    {
      id: 'tests-export',
      chapter: 'tests',
      pose: 'export',
      interactionMode: 'click',
      route: 'tests',
      targetSelector: '[data-tour="export-action"]',
      requiredAction: 'export_triggered',
      title: 'Exporter un bilan staff',
      description: isFoot
        ? 'Besoin de diffuser ces résultats au staff ou à la direction sportive ? Déclenche l’export PDF A4 (ou CSV) pour générer le bilan.'
        : 'Besoin de partager ce bilan avant la mise en place ? Déclenche l’export PDF A4 (ou CSV) pour générer le rapport staff.',
      actionHint: 'Cliquez sur « PDF A4 » (ou « CSV ») pour tester l’export.',
    },
  ];
}

export const SPR_TUTORIAL_STEPS: readonly TutorialStep[] = buildSteps('poitiers-rugby', null);

export function getTutorialSteps(
  clubSlug?: string,
  createdPlayerName?: string | null,
): readonly TutorialStep[] {
  return buildSteps(clubSlug, createdPlayerName);
}

export const getTourSteps = getTutorialSteps;

export function getConclusionCopy(
  clubSlug?: string,
  createdPlayerName?: string | null,
): TourConclusionCopy {
  const cleanName = createdPlayerName?.trim() || null;
  const clubLabel = clubSlug === 'amiens-sc' ? 'du club' : 'du Stade Poitevin Rugby';
  return {
    pose: 'celebrate',
    title: 'Parcours terminé — à toi de jouer',
    description: cleanName
      ? `Bravo ! Profite maintenant de tes 15 minutes de démo libre pour explorer toute l’application avec l’effectif complet ${clubLabel} déjà chargé, ainsi que ${cleanName} ajouté en mémoire.`
      : `Bravo ! Profite maintenant de tes 15 minutes de démo libre pour explorer librement l’application avec tout l’effectif réel ${clubLabel} déjà chargé.`,
  };
}

export function getChapterMeta(chapterId: TourChapterId): TourChapter {
  return TOUR_CHAPTERS.find((c) => c.id === chapterId) ?? TOUR_CHAPTERS[0];
}
