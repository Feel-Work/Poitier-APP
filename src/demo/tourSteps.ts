import type { TourActionName } from './tourEvents';

export interface TourStep {
  id: string;
  selector: string;
  requiredAction: TourActionName;
  title: string;
  message: string;
  hint: string;
}

const POITIERS_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'dispo-filter',
    selector: '[data-tour="dispo-counter"]',
    requiredAction: 'dispo_filter_clicked',
    title: 'Disponibilité de l’effectif',
    message:
      'Je surveille l’état du groupe avant chaque entraînement. Clique sur un compteur de disponibilité pour filtrer directement les joueurs concernés.',
    hint: 'Clique sur un compteur (Apte, Aménagé, Indisponible ou Carton Bleu).',
  },
  {
    id: 'squad-player',
    selector: '[data-tour="squad-player-row"]',
    requiredAction: 'player_sheet_opened',
    title: 'Ouvrir une fiche joueur',
    message:
      'Tu retrouves ici l’effectif filtré par statut. Clique sur une ligne joueur pour ouvrir sa fiche complète.',
    hint: 'Clique sur un joueur dans la liste.',
  },
  {
    id: 'player-medical',
    selector: '[data-tour="player-sheet-medical-tab"]',
    requiredAction: 'player_tab_switched',
    title: 'Suivi médical & Carton Bleu FFR',
    message:
      'Je rassemble les blessures et le protocole Carton Bleu FFR au même endroit pour le staff. Passe sur l’onglet Blessures ou Cartons pour voir le suivi.',
    hint: 'Clique sur l’onglet Blessures ou Cartons.',
  },
  {
    id: 'tests-compare',
    selector: '[data-tour="tests-compare-seg"]',
    requiredAction: 'tests_compare_opened',
    title: 'Comparaison Août vs Décembre',
    message:
      'Pour piloter le bloc de Fédérale 3, j’aime opposer deux campagnes de tests en un clin d’œil. Active la vue Comparaison Août vs Décembre.',
    hint: 'Clique sur l’onglet Comparaison.',
  },
  {
    id: 'export-report',
    selector: '[data-tour="export-action"]',
    requiredAction: 'export_triggered',
    title: 'Exporter un bilan staff',
    message:
      'Besoin de partager ces chiffres avant la mise en place ? Déclenche un export PDF ou CSV pour générer le rapport prêt à diffuser.',
    hint: 'Clique sur Export PDF ou Export CSV.',
  },
];

const AMIENS_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'dispo-filter',
    selector: '[data-tour="dispo-counter"]',
    requiredAction: 'dispo_filter_clicked',
    title: 'Disponibilité du groupe',
    message:
      'Je centralise l’état de l’effectif avant chaque séance. Clique sur un compteur de disponibilité pour filtrer immédiatement les joueurs concernés.',
    hint: 'Clique sur un compteur de disponibilité.',
  },
  {
    id: 'squad-player',
    selector: '[data-tour="squad-player-row"]',
    requiredAction: 'player_sheet_opened',
    title: 'Ouvrir une fiche joueur',
    message:
      'Ton groupe est filtré selon le statut sélectionné. Clique sur une ligne joueur pour consulter sa fiche complète.',
    hint: 'Clique sur un joueur dans la liste.',
  },
  {
    id: 'player-medical',
    selector: '[data-tour="player-sheet-medical-tab"]',
    requiredAction: 'player_tab_switched',
    title: 'Suivi médical & protocole',
    message:
      'Je regroupe les blessures et indisponibilités au même endroit pour le staff technique et médical. Ouvre l’onglet Blessures ou Cartons pour consulter le détail.',
    hint: 'Clique sur l’onglet Blessures ou Cartons.',
  },
  {
    id: 'tests-compare',
    selector: '[data-tour="tests-compare-seg"]',
    requiredAction: 'tests_compare_opened',
    title: 'Comparaison Août vs Décembre',
    message:
      'Pour mesurer la progression entre la reprise et la trêve, je compare deux séries de bilans côte à côte. Active la vue Comparaison.',
    hint: 'Clique sur l’onglet Comparaison.',
  },
  {
    id: 'export-report',
    selector: '[data-tour="export-action"]',
    requiredAction: 'export_triggered',
    title: 'Exporter un bilan staff',
    message:
      'Prêt à transmettre les résultats au staff ou à la direction sportive ? Lance un export PDF ou CSV en un clic.',
    hint: 'Clique sur Export PDF ou Export CSV.',
  },
];

/** Retourne les 5 étapes du tutoriel adaptées au club sélectionné. */
export function getTourSteps(clubSlug: string): readonly TourStep[] {
  if (clubSlug === 'amiens-sc') return AMIENS_TOUR_STEPS;
  return POITIERS_TOUR_STEPS;
}
