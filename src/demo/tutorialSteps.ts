import type { DemoPlayerPrefill } from '../store';
import type { TabId } from '../types';
import type { MascotPose } from './DemoMascot';
import type { TourActionName } from './tourEvents';

export type TourInteractionMode = 'modal' | 'info' | 'click' | 'input' | 'nav';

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
  { id: 'charge', order: 3, label: '3. Charge, RPE & Séances', shortLabel: 'RPE / Séances', targetTab: 'rpe' },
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
  /** Route active pendant cette étape (pour les étapes `nav`, route de départ avant le clic). */
  route: TabId;
  targetSelector: string;
  /** Sélecteur optionnel de l'élément précis à mettre visuellement en évidence quand une action est requise. */
  focusSelector?: string;
  interactionMode: TourInteractionMode;
  requiredAction?: TourActionName;
  /** Action facultative qui affiche un état « Validé » sans verrouiller Suivant (ex. saisie RPE). */
  optionalAction?: TourActionName;
  /** Événement qui ré-invalide une étape de saisie (ex. champ Bronco effacé ou incomplet). */
  resetAction?: TourActionName;
  /** Bloque les clics à l'intérieur du spotlight (ex. Accueil purement informatif). */
  lockSpotlightClicks?: boolean;
  /** Pour les étapes `nav` : onglet cible dans la sidebar/menu à cliquer pour avancer immédiatement. */
  navTargetTab?: TabId;
  /** Pour les étapes `nav` : libellé visible de l'onglet cible (ex. « Médical »). */
  navTargetLabel?: string;
  /** Pour les étapes `nav` : si l'onglet cible vit dans le groupe déroulant « + Créer ». */
  navInsideCreateMenu?: boolean;
}

export interface TourIntroCopy {
  pose: MascotPose;
  eyebrow: string;
  title: string;
  paragraphs: readonly string[];
  startLabel: string;
  skipLabel: string;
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

export function getIntroCopy(_clubSlug?: string): TourIntroCopy {
  return {
    pose: 'welcome',
    eyebrow: 'Visite guidée interactive · ~2 minutes',
    title: 'Bienvenue dans votre espace staff SPR',
    paragraphs: [
      'Je suis la Grand’Goule, votre guide. En ~2 minutes, nous allons parcourir en conditions réelles comment piloter l’effectif, la charge d’entraînement (RPE & Wellness), le suivi médical, les tests physiques et la vie du groupe.',
      'Vous apprendrez aussi où trouver chaque module dans le menu à gauche, avec une recrue démo prête à l’emploi.',
    ],
    startLabel: 'Démarrer la visite guidée',
    skipLabel: 'Explorer directement en démo libre',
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
        'La fiche recrue est déjà pré-remplie (identité, poste, date de naissance et gabarit) et génère automatiquement 28 jours d’historique RPE & Wellness.',
      actionHint: 'Cliquez sur « Ajouter à l’effectif » pour lancer le parcours.',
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
      title: 'Poste de pilotage & alertes',
      description: cleanName
        ? `${cleanName} est intégré au club ! Cet accueil réunit le prochain match de Fédérale 3, la disponibilité des 4 équipes, la météo gazon et les alertes médicales ou de charge.`
        : 'Cet accueil réunit en un coup d’œil le prochain match de Fédérale 3, la disponibilité des 4 équipes, la météo gazon et les alertes médicales ou de charge.',
      actionHint: 'Consultez la vue d’ensemble puis cliquez sur Suivant.',
    },

    /* 3. Navigation guidée -> Médical */
    {
      id: 'nav-to-medical',
      chapter: 'medical',
      pose: 'guide',
      interactionMode: 'nav',
      route: 'dashboard',
      navTargetTab: 'medical',
      navTargetLabel: 'Médical',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour="nav-medical"]',
      focusSelector: '[data-tour="nav-medical"]',
      requiredAction: 'nav_medical_clicked',
      title: 'Ouvrir le suivi Médical',
      description:
        'Clique sur « Médical » dans le menu à gauche pour accéder au suivi des blessures, cartons disciplinaires et Carton Bleu FFR.',
      actionHint: 'Clique directement sur « Médical » en surbrillance dans le menu.',
    },

    /* 4. Suivi médical & protocole Carton Bleu FFR */
    {
      id: 'medical-hub',
      chapter: 'medical',
      pose: 'medical',
      interactionMode: 'info',
      route: 'medical',
      targetSelector: '[data-tour="medical-workspace"]',
      title: 'Médical & Carton Bleu FFR',
      description:
        'Centralisez les blessures par phase de réathlétisation (critères & douleur EVA), les cartons Jaunes/Rouges et le protocole commotion Carton Bleu FFR (6 paliers GRTP automatiques).',
      actionHint:
        'Testez « Cartons » ou ouvrez « + Carton Bleu FFR », puis cliquez sur Suivant.',
    },

    /* 5. Navigation guidée -> RPE / Wellness */
    {
      id: 'nav-to-rpe',
      chapter: 'charge',
      pose: 'guide',
      interactionMode: 'nav',
      route: 'medical',
      navTargetTab: 'rpe',
      navTargetLabel: 'RPE / Wellness',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour="nav-rpe"]',
      focusSelector: '[data-tour="nav-rpe"]',
      requiredAction: 'nav_rpe_clicked',
      title: 'Ouvrir RPE / Wellness',
      description:
        'Clique sur « RPE / Wellness » dans le menu à gauche pour découvrir la saisie de charge d’entraînement et le suivi bien-être.',
      actionHint: 'Clique directement sur « RPE / Wellness » en surbrillance dans le menu.',
    },

    /* 6. Pédagogie terrain : Saisie RPE × Durée & Wellness */
    {
      id: 'rpe-saisie-entry',
      chapter: 'charge',
      pose: 'effort',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-saisie-zone"]',
      optionalAction: 'rpe_wellness_submitted',
      title: 'RPE × Durée = Charge de séance',
      description:
        'Le RPE (1 à 10) mesure la difficulté ressentie × la durée (ex. 7 × 75 min = 525 UA) pour savoir qui encaisse trop ou pas assez. L’onglet Wellness (Hooper : Sommeil, Fatigue, Stress, Courbatures) repère un joueur dans le dur avant blessure.',
      actionHint: `Ajustez RPE ou durée pour ${recruitLabel} et cliquez « Enregistrer », ou passez à Suivant.`,
      inputDoneHint: 'Charge enregistrée ! Cliquez sur Suivant pour lire les courbes.',
    },

    /* 7. Lecture des courbes, Wellness & ACWR */
    {
      id: 'rpe-analysis',
      chapter: 'charge',
      pose: 'analyze',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-analysis-zone"]',
      title: `Courbes, Wellness & ACWR ${recruitPossessive}`,
      description:
        'L’ACWR compare la charge de la semaine aux 4 dernières : en vert le joueur est prêt, en rouge un pic de fatigue signale un risque de blessure à adapter sur le terrain. Activez Hooper et Météo sur le graphique.',
      actionHint:
        'Dépliez « RPE moyen » ou survolez une courbe (bouton « ? » disponible en haut), puis Suivant.',
    },

    /* 8. Heatmap ACWR 14j & Tableau de risque */
    {
      id: 'rpe-heatmap-risk',
      chapter: 'charge',
      pose: 'analyze',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour="rpe-heatmap-risk"]',
      title: 'Heatmap 14j & Tableau de risque',
      description:
        'La Heatmap visualise chaque journée sur 14 jours ; le tableau classe tout l’effectif par risque de fatigue, charge et Hooper, avec export CSV en 1 clic.',
      actionHint: 'Cliquez sur une cellule de la heatmap pour lire le détail, puis Suivant.',
    },

    /* 9. Navigation guidée -> Séances */
    {
      id: 'nav-to-seances',
      chapter: 'charge',
      pose: 'guide',
      interactionMode: 'nav',
      route: 'rpe',
      navTargetTab: 'seances',
      navTargetLabel: 'Séances',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour="nav-seances"]',
      focusSelector: '[data-tour="nav-seances"]',
      requiredAction: 'nav_seances_clicked',
      title: 'Ouvrir les Séances terrain',
      description:
        'Clique sur « Séances » dans le menu à gauche pour planifier et suivre les entraînements collectifs.',
      actionHint: 'Clique directement sur « Séances » en surbrillance dans le menu.',
    },

    /* 10. Planification d'une séance terrain */
    {
      id: 'seances-planning',
      chapter: 'charge',
      pose: 'effort',
      interactionMode: 'info',
      route: 'seances',
      targetSelector: '[data-tour="seances-overview"]',
      title: 'Planification d’une séance terrain',
      description:
        'Structurez vos séances par blocs (échauffement, conquête, collectif…) avec calcul automatique de la durée, du RPE cible et de la charge estimée en UA.',
      actionHint: 'Testez « Nouvelle séance » (elle apparaît en tête de liste), puis cliquez sur Suivant.',
    },

    /* 11. Navigation guidée -> Tests physiques */
    {
      id: 'nav-to-tests',
      chapter: 'tests',
      pose: 'guide',
      interactionMode: 'nav',
      route: 'seances',
      navTargetTab: 'tests',
      navTargetLabel: 'Tests physiques',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour="nav-tests"]',
      focusSelector: '[data-tour="nav-tests"]',
      requiredAction: 'nav_tests_clicked',
      title: 'Ouvrir les Tests physiques',
      description:
        'Clique sur « Tests physiques » dans le menu à gauche pour saisir un test Bronco et comparer les campagnes.',
      actionHint: 'Clique directement sur « Tests physiques » en surbrillance dans le menu.',
    },

    /* 12. Tests physiques : saisie Bronco -> calcul MAS en direct */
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
      title: 'Saisie Bronco → MAS en direct',
      description: cleanName
        ? `La saisie est pré-ouverte sur ${cleanName}. Tapez un chrono Bronco 1 200 m au format m:ss (ex. 5:00) : sa vitesse aérobie (MAS) est calculée instantanément.`
        : 'Tapez un chrono Bronco 1 200 m au format m:ss (ex. 5:00) : la vitesse aérobie (MAS) est calculée instantanément avec le repère du poste.',
      actionHint: 'Tapez un temps valide (ex. 5:00) dans le champ Bronco pour débloquer Suivant.',
      inputDoneHint: 'MAS calculée en direct ! Cliquez sur Suivant pour comparer les campagnes.',
    },

    /* 13. Écarts inter-campagnes & Export PDF / CSV */
    {
      id: 'tests-compare',
      chapter: 'tests',
      pose: 'export',
      interactionMode: 'info',
      route: 'tests',
      targetSelector: '[data-tour="tests-compare-zone"]',
      title: 'Comparaison inter-campagnes',
      description:
        'Comparez Août vs Décembre : progressions Avants vs Trois-quarts, Sprint Momentum (kg·m/s) et écarts individuels en vert/orange, prêts à exporter en PDF A4 ou CSV.',
      actionHint: 'Parcourez les écarts ou testez les exports, puis cliquez sur Suivant.',
    },

    /* 14. Navigation guidée -> Matchs */
    {
      id: 'nav-to-matches',
      chapter: 'matchs',
      pose: 'guide',
      interactionMode: 'nav',
      route: 'tests',
      navTargetTab: 'matches',
      navTargetLabel: 'Matchs',
      navInsideCreateMenu: false,
      targetSelector: '[data-tour="nav-matches"]',
      focusSelector: '[data-tour="nav-matches"]',
      requiredAction: 'nav_matches_clicked',
      title: 'Ouvrir Matchs & Compo',
      description:
        'Clique sur « Matchs » dans le menu à gauche pour composer la feuille de match XV/X et voir le classement.',
      actionHint: 'Clique directement sur « Matchs » en surbrillance dans le menu.',
    },

    /* 15. Feuille de match & composition XV */
    {
      id: 'matches-lineup',
      chapter: 'matchs',
      pose: 'focus',
      interactionMode: 'info',
      route: 'matches',
      targetSelector: '[data-tour="matches-lineup-workspace"]',
      title: 'Feuille de match & blocage médical',
      description:
        'Composez vos feuilles de match (15+7 en XV, 10 en X), gérez les minutes et exportez en PDF A4 : tout joueur Indisponible ou sous Carton Bleu FFR est verrouillé automatiquement.',
      actionHint: 'Consultez la composition XV et les joueurs verrouillés, puis cliquez sur Suivant.',
    },

    /* 16. Navigation guidée -> Chat */
    {
      id: 'nav-to-chat',
      chapter: 'comm',
      pose: 'guide',
      interactionMode: 'nav',
      route: 'matches',
      navTargetTab: 'chat',
      navTargetLabel: 'Chat',
      navInsideCreateMenu: false,
      targetSelector: '[data-tour="nav-chat"]',
      focusSelector: '[data-tour="nav-chat"]',
      requiredAction: 'nav_chat_clicked',
      title: 'Ouvrir le Chat & Sondages',
      description:
        'Dernière étape : clique sur « Chat » dans le menu à gauche pour découvrir les groupes et sondages du club.',
      actionHint: 'Clique directement sur « Chat » en surbrillance dans le menu.',
    },

    /* 17. Communication staff / joueurs (Chat & sondages) */
    {
      id: 'chat-hub',
      chapter: 'comm',
      pose: 'celebrate',
      interactionMode: 'info',
      route: 'chat',
      targetSelector: '[data-tour="chat-overview"]',
      title: 'Chat staff / joueurs & sondages',
      description:
        'Échangez par équipe, par ligne ou en message direct, et créez des sondages rapides (présences, déplacements) pour coordonner tout le groupe.',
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
