import type { DemoPlayerPrefill } from '../store';
import type { TabId } from '../types';
import type { MascotPose } from './DemoMascot';
import type { TourActionName } from './tourEvents';

export type TourInteractionMode = 'modal' | 'info' | 'click' | 'input';

export type TourChapterId = 'accueil' | 'medical' | 'charge' | 'tests' | 'matchs' | 'comm';

export interface TourChapter {
  id: TourChapterId;
  order: number;
  label: string;
  shortLabel: string;
  targetTab: TabId;
}

export const TOUR_CHAPTERS: readonly TourChapter[] = [
  { id: 'accueil', order: 1, label: '1. Accueil & Recrue', shortLabel: 'Accueil', targetTab: 'dashboard' },
  { id: 'medical', order: 2, label: '2. Médical & Carton Bleu', shortLabel: 'Médical', targetTab: 'medical' },
  { id: 'charge', order: 3, label: '3. Charge & Séances', shortLabel: 'Analyse RPE', targetTab: 'rpe' },
  { id: 'tests', order: 4, label: '4. Tests terrain', shortLabel: 'Tests', targetTab: 'tests' },
  { id: 'matchs', order: 5, label: '5. Matchs & Compo', shortLabel: 'Matchs', targetTab: 'matches' },
  { id: 'comm', order: 6, label: '6. Chat & Sondages', shortLabel: 'Chat', targetTab: 'chat' },
];

export interface TutorialStep {
  id: string;
  chapter: TourChapterId;
  pose: MascotPose;
  title: string;
  description: string;
  actionHint?: string;
  inputDoneHint?: string;
  route: TabId;
  targetSelector: string;
  /** Sélecteur optionnel de l'élément précis à mettre visuellement en évidence quand une action est requise. */
  focusSelector?: string;
  interactionMode: TourInteractionMode;
  requiredAction?: TourActionName;
  /** Événement qui ré-invalide une étape de saisie (ex. champ Bronco effacé ou incomplet). */
  resetAction?: TourActionName;
  /** Bloque les clics à l'intérieur du spotlight (ex. carte « Prochain match » purement informative). */
  lockSpotlightClicks?: boolean;
}

export interface TourConclusionCopy {
  pose: MascotPose;
  title: string;
  description: string;
}

/** Recrue pré-remplie (avec date de naissance réaliste par défaut) pour valider l'étape 1 en un clic. */
export function getDemoRecruitPrefill(_clubSlug?: string): DemoPlayerPrefill {
  return {
    prenom: 'Lucas',
    nom: 'Moreau',
    genre: 'M',
    equipeIds: ['team-f3'],
    poste: 'Centre',
    ligne: 'Trois-quarts',
    statutMedicalBase: 'Apte',
    dateNaissance: '2002-05-14',
    tailleCm: '184',
    poidsKg: '92',
    provenance: 'Formation SPR',
    recrue2026: true,
  };
}

function buildSteps(_clubSlug?: string, createdPlayerName?: string | null): readonly TutorialStep[] {
  const cleanName = createdPlayerName?.trim() || null;
  const recruitLabel = cleanName ?? 'votre recrue';
  const recruitPossessive = cleanName ? `de ${cleanName}` : 'de votre recrue';

  return [
    /* 1. Création rapide de la recrue */
    {
      id: 'create-recruit',
      chapter: 'accueil',
      pose: 'recruit',
      interactionMode: 'click',
      route: 'squad',
      targetSelector: '[data-tour="squad-create-player"]',
      focusSelector: '[data-tour="add-player-submit"]',
      requiredAction: 'player_created',
      title: 'Création rapide de votre recrue',
      description:
        'Je suis la Grand’Goule, votre guide staff SPR. La fiche recrue est déjà pré-remplie (identité, poste, date de naissance et gabarit) et génère automatiquement 28 jours d’historique sRPE & Hooper.',
      actionHint: 'Vérifiez ou ajustez un champ, puis cliquez sur « Ajouter à l’effectif ».',
    },

    /* 2. Poste de pilotage & alertes (Accueil) */
    {
      id: 'dashboard-pilotage',
      chapter: 'accueil',
      pose: 'welcome',
      interactionMode: 'info',
      route: 'dashboard',
      targetSelector: '[data-tour="dashboard-pilotage"]',
      lockSpotlightClicks: true,
      title: 'Poste de pilotage & alertes avant séance',
      description: cleanName
        ? `${cleanName} est immédiatement intégré au club ! Cet accueil réunit le prochain match de Fédérale 3, la disponibilité des 4 équipes actives, la météo gazon et les alertes médicales ou de charge.`
        : 'Cet accueil réunit en un coup d’œil le prochain match de Fédérale 3, la disponibilité des 4 équipes actives, la météo gazon et les alertes médicales ou de charge.',
      actionHint: 'Consultez la vue d’ensemble puis cliquez sur Suivant.',
    },

    /* 3. Suivi médical & protocole Carton Bleu FFR */
    {
      id: 'medical-hub',
      chapter: 'medical',
      pose: 'medical',
      interactionMode: 'info',
      route: 'medical',
      targetSelector: '[data-tour="medical-workspace"]',
      title: 'Suivi médical & protocole Carton Bleu FFR',
      description:
        'Centralisez les blessures par phase de réathlétisation (critères de reprise & journal EVA), les cartons disciplinaires et le protocole commotion Carton Bleu FFR (6 paliers GRTP et dates seuils automatiques).',
      actionHint:
        'Vous pouvez basculer sur « Cartons » ou ouvrir « Carton Bleu FFR », puis cliquez sur Suivant.',
    },

    /* 4. Analyse de charge (sRPE, Hooper, graphique multi-courbes) */
    {
      id: 'rpe-analysis',
      chapter: 'charge',
      pose: 'analyze',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-analysis-zone"]',
      title: `Analyse de charge 28j & Hooper ${recruitPossessive}`,
      description: `Les 6 KPI se déplient au clic pour identifier chaque joueur en surcharge. Le graphique affiche déjà les 28 jours complets de ${recruitLabel} : charge sRPE, ACWR, bien-être Hooper et météo terrain.`,
      actionHint:
        'Testez un KPI (Effectif, Risque élevé) ou activez Sommeil, Fatigue, Stress, Courbatures et Pluie.',
    },

    /* 5. Heatmap ACWR 14j & Tableau de risque */
    {
      id: 'rpe-heatmap-risk',
      chapter: 'charge',
      pose: 'analyze',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-heatmap-risk"]',
      title: 'Heatmap ACWR 14j & Tableau de risque',
      description:
        'La Heatmap ACWR suit chaque séance sur 14 jours ; le tableau de risque classe instantanément tout l’effectif par ACWR, charge aiguë/chronique, monotonie, contrainte et Hooper, avec export CSV en 1 clic.',
      actionHint: 'Cliquez sur une cellule de la heatmap pour lire le détail d’une journée, puis Suivant.',
    },

    /* 6. Planification d'une séance terrain */
    {
      id: 'seances-planning',
      chapter: 'charge',
      pose: 'effort',
      interactionMode: 'info',
      route: 'seances',
      targetSelector: '[data-tour="seances-overview"]',
      title: 'Planification d’une séance terrain',
      description:
        'Structurez vos entraînements par blocs (échauffement, conquête, collectif…) avec calcul automatique de la durée, du RPE cible pondéré et de la charge estimée en UA.',
      actionHint: 'Vous pouvez ouvrir « Nouvelle séance » pour tester un modèle, puis cliquez sur Suivant.',
    },

    /* 7. Tests physiques : saisie Bronco -> calcul MAS en direct */
    {
      id: 'tests-bronco-entry',
      chapter: 'tests',
      pose: 'effort',
      interactionMode: 'input',
      route: 'tests',
      targetSelector: '[data-tour="tests-entry-bronco"]',
      focusSelector: '#te-bronco',
      requiredAction: 'tests_bronco_valid',
      resetAction: 'tests_bronco_invalid',
      title: `Saisie Bronco → calcul MAS en direct`,
      description: cleanName
        ? `La saisie est déjà calée sur ${cleanName}. Tapez un chrono Bronco 1 200 m au format m:ss (ex. 5:00 ou 4:45) : sa MAS en m/s et km/h est calculée instantanément avec le repère du poste.`
        : 'Au bord du terrain, tapez un chrono Bronco 1 200 m au format m:ss (ex. 5:00 ou 4:45) : la MAS en m/s et km/h est calculée instantanément avec le repère du poste.',
      actionHint: 'Tapez un temps valide au format m:ss (ex. 5:00) dans le champ Bronco pour débloquer Suivant.',
      inputDoneHint: 'MAS calculée en direct ! Cliquez sur Suivant pour voir les écarts inter-campagnes.',
    },

    /* 8. Écarts inter-campagnes & Export PDF / CSV */
    {
      id: 'tests-compare',
      chapter: 'tests',
      pose: 'export',
      interactionMode: 'info',
      route: 'tests',
      targetSelector: '[data-tour="tests-compare-zone"]',
      title: 'Écarts inter-campagnes & Export PDF / CSV',
      description:
        'Comparez deux campagnes côte à côte (Août vs Décembre) : progressions Avants vs Trois-quarts et écarts Δ individuels en vert/rouge sur les 6 tests terrain, prêts à exporter en PDF A4 ou CSV.',
      actionHint: 'Parcourez les progressions ou testez les exports, puis cliquez sur Suivant.',
    },

    /* 9. Feuille de match & composition XV */
    {
      id: 'matches-lineup',
      chapter: 'matchs',
      pose: 'focus',
      interactionMode: 'info',
      route: 'matches',
      targetSelector: '[data-tour="matches-lineup-workspace"]',
      title: 'Feuille de match XV/X & blocage médical',
      description:
        'Composez vos feuilles de match (15+7 en XV, 10 en X), gérez les temps de jeu et exportez en PDF A4 : tout joueur Indisponible ou sous Carton Bleu FFR est verrouillé automatiquement.',
      actionHint: 'Consultez la composition XV et les joueurs verrouillés, puis cliquez sur Suivant.',
    },

    /* 10. Communication staff / joueurs (Chat & sondages) */
    {
      id: 'chat-hub',
      chapter: 'comm',
      pose: 'celebrate',
      interactionMode: 'info',
      route: 'chat',
      targetSelector: '[data-tour="chat-overview"]',
      title: 'Communication staff / joueurs & sondages',
      description:
        'Échangez par équipe, par ligne ou en message direct, et créez des sondages rapides (présences entraînement, déplacements) pour coordonner tout le groupe en un seul outil.',
      actionHint: 'Testez un vote de sondage ou « Nouveau groupe », puis cliquez sur Terminer.',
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
  _clubSlug?: string,
  createdPlayerName?: string | null,
): TourConclusionCopy {
  const cleanName = createdPlayerName?.trim() || null;
  return {
    pose: 'celebrate',
    title: 'Visite terminée — à vous de jouer !',
    description: cleanName
      ? `Vous avez découvert l’essentiel de la plateforme Stade Poitevin Rugby avec ${cleanName} et ses 28 jours de données. Cliquez sur un module ci-dessous ou lancez vos 15 minutes de démo libre.`
      : 'Vous avez découvert l’essentiel de la plateforme Stade Poitevin Rugby. Cliquez sur le module de votre choix ci-dessous ou lancez vos 15 minutes de démo libre.',
  };
}

export function getChapterMeta(chapterId: TourChapterId): TourChapter {
  return TOUR_CHAPTERS.find((c) => c.id === chapterId) ?? TOUR_CHAPTERS[0];
}
