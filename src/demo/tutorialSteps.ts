import type { DemoPlayerPrefill } from '../store';
import type { TabId } from '../types';
import type { MascotPose } from './DemoMascot';
import type { TourActionName } from './tourEvents';
import type { ArrowSide } from './TourPointerArrow';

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
  { id: 'accueil', order: 1, label: '1. Accueil & Effectif', shortLabel: 'Effectif', targetTab: 'squad' },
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
  /** Un ou plusieurs sélecteurs (union des bounding boxes pour le spotlight SVG). */
  targetSelector: string | readonly string[];
  /** Sélecteur optionnel de l'élément précis mis en évidence par focus / contour pulse. */
  focusSelector?: string;
  /** Sélecteur de l'élément précis pointé par `<TourPointerArrow />` (si cliquable/interactif). */
  pointerSelector?: string;
  /** Côté préféré pour la flèche directionnelle si suffisamment dégagé. */
  preferredArrowSide?: ArrowSide;
  /** Marge de respiration du cadre rouge SVG autour de la cible (défaut : 6 px, 4 px sur nav, 0 px sur tiroir). */
  spotlightPadding?: number;
  interactionMode: TourInteractionMode;
  requiredAction?: TourActionName;
  /** Action facultative affichant un état « Validé » sans bloquer Suivant. */
  optionalAction?: TourActionName;
  /** Événement qui ré-invalide une étape de saisie (ex. champ Bronco vidé). */
  resetAction?: TourActionName;
  /** Bloque les clics à l'intérieur du spotlight (ex. Accueil informatif). */
  lockSpotlightClicks?: boolean;
  /** Conserve les tiroirs/modales déjà ouverts lors de la transition vers cette étape (évite tout flash). */
  keepOverlaysOnEnter?: boolean;
  /** Affiche le bandeau d'astuce de déplacement libre Drag & Drop (étape 1). */
  showDragTip?: boolean;
  /** Pour les étapes `nav` : onglet cible à cliquer dans le menu pour avancer automatiquement. */
  navTargetTab?: TabId;
  /** Pour les étapes `nav` : libellé visible de l'onglet cible (ex. « Effectif »). */
  navTargetLabel?: string;
  /** Pour les étapes `nav` : true si l'onglet vit dans le groupe « + Créer ». */
  navInsideCreateMenu?: boolean;
}

export interface TourIntroCopy {
  pose: MascotPose;
  eyebrow: string;
  title: string;
  paragraphs: readonly string[];
  dragTip: string;
  startLabel: string;
  skipLabel: string;
}

export interface TourConclusionCopy {
  pose: MascotPose;
  title: string;
  description: string;
}

/** Recrue pré-remplie (avec date de naissance réaliste par défaut) pour créer Lucas Moreau en un clic. */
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
    pose: 'ballon',
    eyebrow: 'Visite guidée interactive · ~2 minutes',
    title: 'Bienvenue dans votre espace staff SPR',
    paragraphs: [
      'Je suis la Grand’Goule, votre guide. Vous allez parcourir l’application par vous-même, clic après clic depuis le Tableau de bord : création d’une recrue démo, suivi médical Carton Bleu FFR, charge RPE & Wellness, séances, tests Bronco, feuille de match et chat.',
      'Suivez simplement la flèche rouge sur chaque bouton ou onglet à cliquer : le tour enchaîne automatiquement.',
    ],
    dragTip:
      'Astuce : vous pouvez déplacer librement Grand’Goule et cette bulle où vous voulez sur l’écran (glisser-déposer) pour garder une vue dégagée.',
    startLabel: 'Démarrer la visite depuis le Tableau de bord',
    skipLabel: 'Explorer directement en démo libre',
  };
}

function buildSteps(_clubSlug?: string, createdPlayerName?: string | null): readonly TutorialStep[] {
  const cleanName = createdPlayerName?.trim() || null;
  const recruitLabel = cleanName ?? 'votre recrue';
  const recruitPossessive = cleanName ? `de ${cleanName}` : 'de votre recrue';

  return [
    /* 1a. Démarrage sur le Tableau de bord -> clic guidé sur Effectif */
    {
      id: 'nav-to-squad',
      chapter: 'accueil',
      pose: 'ballon',
      interactionMode: 'nav',
      route: 'dashboard',
      navTargetTab: 'squad',
      navTargetLabel: 'Effectif',
      targetSelector: '[data-tour-id="nav-squad"]',
      focusSelector: '[data-tour-id="nav-squad"]',
      pointerSelector: '[data-tour-id="nav-squad"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_squad_clicked',
      showDragTip: true,
      title: '1re étape : ouvrir l’Effectif',
      description:
        'Nous démarrons sur le Tableau de bord. Pour découvrir la gestion de l’effectif et ajouter votre recrue démo, cliquez sur l’onglet « Effectif » dans le menu à gauche.',
      actionHint: 'Cliquez directement sur « Effectif » pointé par la flèche rouge.',
    },

    /* 1b. Sur Effectif -> clic guidé sur Ajouter un joueur */
    {
      id: 'squad-open-add',
      chapter: 'accueil',
      pose: 'telephone',
      interactionMode: 'click',
      route: 'squad',
      targetSelector: '[data-tour-id="squad-add-player-btn"]',
      focusSelector: '[data-tour-id="squad-add-player-btn"]',
      pointerSelector: '[data-tour-id="squad-add-player-btn"]',
      preferredArrowSide: 'bottom',
      requiredAction: 'squad_add_player_clicked',
      title: 'Créer un nouveau joueur',
      description:
        'L’onglet Effectif rassemble vos 4 équipes actives, les passerelles et l’import CSV Oval-e. Cliquez sur « Ajouter un joueur » pour ouvrir la fiche d’inscription pré-remplie.',
      actionHint: 'Cliquez sur « Ajouter un joueur » pointé par la flèche.',
    },

    /* 1c. Dans le formulaire -> validation en 1 clic de la recrue démo */
    {
      id: 'squad-create-recruit',
      chapter: 'accueil',
      pose: 'telephone',
      interactionMode: 'click',
      route: 'squad',
      targetSelector: '[data-tour-id="squad-create-player"]',
      focusSelector: '[data-tour-id="add-player-submit"]',
      pointerSelector: '[data-tour-id="add-player-submit"]',
      preferredArrowSide: 'bottom',
      spotlightPadding: 0,
      keepOverlaysOnEnter: true,
      requiredAction: 'player_created',
      title: 'Valider votre recrue démo',
      description:
        'Identité, poste, date de naissance et gabarit sont déjà pré-remplis (Lucas Moreau). La validation génère automatiquement 28 jours d’historique RPE & Wellness pour tester toute la plateforme.',
      actionHint: 'Cliquez sur « Ajouter à l’effectif » en bas du tiroir.',
    },

    /* 2a. Retour actif vers le Tableau de bord */
    {
      id: 'nav-to-dashboard',
      chapter: 'accueil',
      pose: 'ballon',
      interactionMode: 'nav',
      route: 'squad',
      navTargetTab: 'dashboard',
      navTargetLabel: 'Tableau de bord',
      targetSelector: '[data-tour-id="nav-dashboard"]',
      focusSelector: '[data-tour-id="nav-dashboard"]',
      pointerSelector: '[data-tour-id="nav-dashboard"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_dashboard_clicked',
      title: 'Revenir au Tableau de bord',
      description: cleanName
        ? `${cleanName} fait désormais partie du club ! Cliquez sur « Tableau de bord » dans le menu pour visualiser son intégration dans le poste de pilotage.`
        : 'Votre recrue est enregistrée ! Cliquez sur « Tableau de bord » dans le menu à gauche pour voir le poste de pilotage.',
      actionHint: 'Cliquez sur « Tableau de bord » dans le menu à gauche.',
    },

    /* 2b. Vue d'ensemble du Tableau de bord */
    {
      id: 'dashboard-pilotage',
      chapter: 'accueil',
      pose: 'ballon',
      interactionMode: 'info',
      route: 'dashboard',
      targetSelector: '[data-tour-id="dashboard-pilotage"]',
      lockSpotlightClicks: true,
      title: 'Poste de pilotage & alertes',
      description: cleanName
        ? `${cleanName} est bien comptabilisé ! Cet accueil synthétise le prochain match de Fédérale 3, la disponibilité des 4 équipes, la météo gazon et les alertes médicales ou de charge.`
        : 'Cet accueil synthétise en un coup d’œil le prochain match de Fédérale 3, la disponibilité des 4 équipes, la météo gazon et les alertes médicales ou de charge.',
      actionHint: 'Consultez la vue d’ensemble puis cliquez sur Suivant.',
    },

    /* 3a. Navigation active -> Médical */
    {
      id: 'nav-to-medical',
      chapter: 'medical',
      pose: 'carton-bleu',
      interactionMode: 'nav',
      route: 'dashboard',
      navTargetTab: 'medical',
      navTargetLabel: 'Médical',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour-id="nav-medical"]',
      focusSelector: '[data-tour-id="nav-medical"]',
      pointerSelector: '[data-tour-id="nav-medical"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_medical_clicked',
      title: 'Ouvrir le suivi Médical',
      description:
        'Dans le groupe « + Créer » du menu à gauche, cliquez sur « Médical » pour accéder au suivi des blessures, cartons disciplinaires et Carton Bleu FFR.',
      actionHint: 'Cliquez sur « Médical » pointé par la flèche.',
    },

    /* 3b. Hub Médical & Protocole Carton Bleu FFR */
    {
      id: 'medical-hub',
      chapter: 'medical',
      pose: 'carton-bleu',
      interactionMode: 'info',
      route: 'medical',
      targetSelector: '[data-tour-id="medical-workspace"]',
      pointerSelector: '[data-tour-id="medical-cartons-tab"]',
      preferredArrowSide: 'bottom',
      title: 'Médical & Carton Bleu FFR',
      description:
        'Suivez les blessures par phase de réathlétisation (critères & douleur EVA), les cartons Jaunes/Rouges et le protocole commotion Carton Bleu FFR avec ses 6 paliers GRTP automatiques.',
      actionHint:
        'Testez l’onglet « Cartons » ou « Carton Bleu FFR », puis cliquez sur Suivant.',
    },

    /* 4a. Navigation active -> RPE / Wellness */
    {
      id: 'nav-to-rpe',
      chapter: 'charge',
      pose: 'calculatrice',
      interactionMode: 'nav',
      route: 'medical',
      navTargetTab: 'rpe',
      navTargetLabel: 'RPE / Wellness',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour-id="nav-rpe"]',
      focusSelector: '[data-tour-id="nav-rpe"]',
      pointerSelector: '[data-tour-id="nav-rpe"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_rpe_clicked',
      title: 'Ouvrir RPE / Wellness',
      description:
        'Cliquez sur « RPE / Wellness » dans le menu à gauche pour découvrir le calcul de la charge d’entraînement interne et le suivi bien-être.',
      actionHint: 'Cliquez sur « RPE / Wellness » pointé par la flèche.',
    },

    /* 4b. Saisie RPE × Durée = Charge interne */
    {
      id: 'rpe-saisie-entry',
      chapter: 'charge',
      pose: 'calculatrice',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour-id="rpe-saisie-zone"]',
      pointerSelector: '[data-tour-id="rpe-wellness-submit"]',
      preferredArrowSide: 'left',
      optionalAction: 'rpe_wellness_submitted',
      title: 'RPE × Durée = Charge interne',
      description:
        'Le RPE (1 à 10) multiplié par la durée (ex. 7 × 75 min = 525 UA) calcule immédiatement la charge interne de séance. L’onglet Wellness (Hooper) surveille sommeil, fatigue, stress et courbatures.',
      actionHint: `Ajustez RPE ou durée pour ${recruitLabel} et cliquez « Enregistrer », ou cliquez sur Suivant.`,
      inputDoneHint: 'Charge enregistrée ! Cliquez sur Suivant pour analyser les courbes.',
    },

    /* 4c. Analyse 28j : 6 KPI & Graphique de charge */
    {
      id: 'rpe-analysis',
      chapter: 'charge',
      pose: 'tableau-courbes',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour-id="rpe-analysis-zone"]',
      pointerSelector: '[data-tour-id="rpe-wellness-analysis"]',
      preferredArrowSide: 'left',
      title: `Courbes 28j & ACWR ${recruitPossessive}`,
      description:
        'L’ACWR compare la charge des 7 derniers jours aux 4 semaines précédentes : vert = joueur prêt, rouge = pic de surcharge. Basculez entre Équipe, Poste et Joueur ou dépliez un KPI.',
      actionHint:
        'Explorez la portée du graphique ou dépliez un KPI, puis cliquez sur Suivant (la page défilera vers la suite).',
    },

    /* 4d. Scroll guidé vers le bas -> Fatigue, Heatmap ACWR 14j & Tableau de risque */
    {
      id: 'rpe-heatmap-risk',
      chapter: 'charge',
      pose: 'essouffle',
      interactionMode: 'info',
      route: 'rpe',
      targetSelector: '[data-tour-id="rpe-heatmap-risk"]',
      title: 'Fatigue (Hooper), Heatmap 14j & Pics de risque',
      description:
        'La Heatmap visualise chaque journée sur 14 jours ; le Tableau de risque classe tout l’effectif par pic d’ACWR et score de fatigue Hooper pour adapter la séance avant blessure.',
      actionHint: 'Cliquez sur une cellule de la heatmap pour lire son détail, puis cliquez sur Suivant.',
    },

    /* 5a. Navigation active -> Séances */
    {
      id: 'nav-to-seances',
      chapter: 'charge',
      pose: 'calendrier',
      interactionMode: 'nav',
      route: 'rpe',
      navTargetTab: 'seances',
      navTargetLabel: 'Séances',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour-id="nav-seances"]',
      focusSelector: '[data-tour-id="nav-seances"]',
      pointerSelector: '[data-tour-id="nav-seances"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_seances_clicked',
      title: 'Ouvrir les Séances terrain',
      description:
        'Cliquez sur « Séances » dans le menu à gauche pour planifier et structurer vos entraînements collectifs au calendrier.',
      actionHint: 'Cliquez sur « Séances » pointé par la flèche.',
    },

    /* 5b. Planification des séances terrain */
    {
      id: 'seances-planning',
      chapter: 'charge',
      pose: 'calendrier',
      interactionMode: 'info',
      route: 'seances',
      targetSelector: '[data-tour-id="seances-overview"]',
      pointerSelector: '[data-tour-id="seances-new-btn"]',
      preferredArrowSide: 'left',
      title: 'Planification d’une séance terrain',
      description:
        'Construisez vos séances par blocs (échauffement, conquête, collectif…) avec calcul automatique de la durée, du RPE cible et de la charge estimée en UA.',
      actionHint: 'Testez « Nouvelle séance » pointé par la flèche, puis cliquez sur Suivant.',
    },

    /* 6a. Navigation active -> Tests physiques */
    {
      id: 'nav-to-tests',
      chapter: 'tests',
      pose: 'montre-gps',
      interactionMode: 'nav',
      route: 'seances',
      navTargetTab: 'tests',
      navTargetLabel: 'Tests physiques',
      navInsideCreateMenu: true,
      targetSelector: '[data-tour-id="nav-tests"]',
      focusSelector: '[data-tour-id="nav-tests"]',
      pointerSelector: '[data-tour-id="nav-tests"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_tests_clicked',
      title: 'Ouvrir les Tests physiques',
      description:
        'Cliquez sur « Tests physiques » dans le menu à gauche pour saisir un chrono Bronco 1 200 m et comparer les campagnes de tests.',
      actionHint: 'Cliquez sur « Tests physiques » pointé par la flèche.',
    },

    /* 6b. Saisie chrono Bronco -> calcul MAS en direct */
    {
      id: 'tests-bronco-entry',
      chapter: 'tests',
      pose: 'montre-gps',
      interactionMode: 'input',
      route: 'tests',
      targetSelector: '[data-tour-id="tests-entry-bronco"]',
      focusSelector: '#te-bronco',
      pointerSelector: '#te-bronco',
      preferredArrowSide: 'right',
      requiredAction: 'tests_bronco_valid',
      resetAction: 'tests_bronco_invalid',
      title: 'Chrono Bronco → MAS en direct',
      description: cleanName
        ? `La fiche est prête sur ${cleanName}. Tapez un chrono Bronco 1 200 m au format m:ss (ex. 5:00) : sa vitesse aérobie (MAS) est calculée instantanément.`
        : 'Tapez un chrono Bronco 1 200 m au format m:ss (ex. 5:00) : la vitesse aérobie (MAS) est calculée instantanément avec le repère du poste.',
      actionHint: 'Tapez un temps valide (ex. 5:00) dans le champ Bronco pour débloquer Suivant.',
      inputDoneHint: 'MAS calculée en direct ! Cliquez sur Suivant pour comparer les campagnes.',
    },

    /* 6c. Comparaison inter-campagnes & Export PDF/CSV */
    {
      id: 'tests-compare',
      chapter: 'tests',
      pose: 'tableau-courbes',
      interactionMode: 'info',
      route: 'tests',
      targetSelector: '[data-tour-id="tests-compare-zone"]',
      pointerSelector: '[data-tour-id="tests-compare-export-pdf"]',
      preferredArrowSide: 'left',
      title: 'Comparaison inter-campagnes',
      description:
        'Comparez Août vs Décembre : progressions Avants vs Trois-quarts, Sprint Momentum (kg·m/s) et écarts individuels prêts à exporter en PDF A4 ou CSV.',
      actionHint: 'Parcourez les écarts ou testez l’export PDF A4, puis cliquez sur Suivant.',
    },

    /* 7a. Navigation active -> Matchs */
    {
      id: 'nav-to-matches',
      chapter: 'matchs',
      pose: 'ballon',
      interactionMode: 'nav',
      route: 'tests',
      navTargetTab: 'matches',
      navTargetLabel: 'Matchs',
      navInsideCreateMenu: false,
      targetSelector: '[data-tour-id="nav-matches"]',
      focusSelector: '[data-tour-id="nav-matches"]',
      pointerSelector: '[data-tour-id="nav-matches"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_matches_clicked',
      title: 'Ouvrir Matchs & Compo',
      description:
        'Cliquez sur « Matchs » dans le menu à gauche pour composer votre feuille de match XV/X et suivre le classement.',
      actionHint: 'Cliquez sur « Matchs » pointé par la flèche.',
    },

    /* 7b. Feuille de match XV & blocage médical */
    {
      id: 'matches-lineup',
      chapter: 'matchs',
      pose: 'ballon',
      interactionMode: 'info',
      route: 'matches',
      targetSelector: '[data-tour-id="matches-lineup-workspace"]',
      pointerSelector: '[data-tour-id="matches-export-pdf"]',
      preferredArrowSide: 'left',
      title: 'Feuille de match XV & blocage médical',
      description:
        'Composez vos feuilles de match (15+7 en XV, 10 en X), gérez les minutes et exportez en PDF A4 : tout joueur Indisponible ou sous Carton Bleu FFR est verrouillé automatiquement.',
      actionHint: 'Consultez la composition XV et les blocages médicaux, puis cliquez sur Suivant.',
    },

    /* 8a. Navigation active -> Chat */
    {
      id: 'nav-to-chat',
      chapter: 'comm',
      pose: 'megaphone',
      interactionMode: 'nav',
      route: 'matches',
      navTargetTab: 'chat',
      navTargetLabel: 'Chat',
      navInsideCreateMenu: false,
      targetSelector: '[data-tour-id="nav-chat"]',
      focusSelector: '[data-tour-id="nav-chat"]',
      pointerSelector: '[data-tour-id="nav-chat"]',
      preferredArrowSide: 'right',
      requiredAction: 'nav_chat_clicked',
      title: 'Ouvrir le Chat & Sondages',
      description:
        'Dernière étape : cliquez sur « Chat » dans le menu à gauche pour découvrir les annonces de groupe et sondages du club.',
      actionHint: 'Cliquez sur « Chat » pointé par la flèche.',
    },

    /* 8b. Annonces, groupes & sondages */
    {
      id: 'chat-hub',
      chapter: 'comm',
      pose: 'megaphone',
      interactionMode: 'info',
      route: 'chat',
      targetSelector: '[data-tour-id="chat-overview"]',
      pointerSelector: '[data-tour-id="chat-new-group-btn"]',
      preferredArrowSide: 'left',
      title: 'Annonces, groupes & sondages',
      description:
        'Diffusez vos consignes par équipe, par ligne ou en message direct, et lancez des sondages rapides (présences, déplacements) pour coordonner tout le groupe.',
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
    pose: 'ballon',
    title: 'Visite terminée — à vous de jouer !',
    description: cleanName
      ? `Vous avez pris en main la plateforme Stade Poitevin Rugby avec ${cleanName} et ses 28 jours de données. Ouvrez un module ci-dessous ou lancez vos 15 minutes de démo libre.`
      : 'Vous avez pris en main l’ensemble de la plateforme Stade Poitevin Rugby. Ouvrez le module de votre choix ci-dessous ou lancez vos 15 minutes de démo libre.',
  };
}

export function getChapterMeta(chapterId: TourChapterId): TourChapter {
  return TOUR_CHAPTERS.find((c) => c.id === chapterId) ?? TOUR_CHAPTERS[0];
}
