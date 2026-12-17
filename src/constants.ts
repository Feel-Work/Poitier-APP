// Constantes métier rugby & référentiels SPR (alignés sur spr-seed.json)

import type {
  ContexteBlessure,
  GraviteBlessure,
  LigneRugby,
  PhaseBlessure,
  SessionBlockCategory,
  StatutCartonDiscipline,
  StatutEffectif,
  TabId,
  TeamId,
  TypeSeanceSrpe
} from './types'

export const NAV_TABS: { id: TabId; label: string; shortLabel: string; icon: string }[] = [
  { id: 'dashboard', label: 'Tableau de bord', shortLabel: 'Accueil', icon: 'home' },
  { id: 'squad', label: 'Effectif', shortLabel: 'Effectif', icon: 'users' },
  { id: 'medical', label: 'Médical', shortLabel: 'Médical', icon: 'medical' },
  { id: 'tests', label: 'Tests physiques', shortLabel: 'Tests', icon: 'timer' },
  { id: 'matches', label: 'Matchs', shortLabel: 'Matchs', icon: 'trophy' },
  { id: 'load', label: 'Charge & Wellness', shortLabel: 'Charge', icon: 'activity' }
]

export const POSTES_RUGBY: { poste: string; ligne: LigneRugby }[] = [
  { poste: 'Pilier gauche', ligne: 'Avant' },
  { poste: 'Talonneur', ligne: 'Avant' },
  { poste: 'Pilier droit', ligne: 'Avant' },
  { poste: '2e ligne', ligne: 'Avant' },
  { poste: '3e ligne aile', ligne: 'Avant' },
  { poste: '3e ligne centre', ligne: 'Avant' },
  { poste: 'Demi de mêlée', ligne: 'Trois-quarts' },
  { poste: "Demi d'ouverture", ligne: 'Trois-quarts' },
  { poste: 'Centre', ligne: 'Trois-quarts' },
  { poste: 'Ailier', ligne: 'Trois-quarts' },
  { poste: 'Arrière', ligne: 'Trois-quarts' }
]

// Postes numérotés pour la feuille de match XV (1..15 + 16..22) et X (1..10)
export const COMPO_SLOTS_XV_TITULAIRES: { numero: number; poste: string }[] = [
  { numero: 1, poste: 'Pilier gauche' },
  { numero: 2, poste: 'Talonneur' },
  { numero: 3, poste: 'Pilier droit' },
  { numero: 4, poste: '2e ligne' },
  { numero: 5, poste: '2e ligne' },
  { numero: 6, poste: '3e ligne aile' },
  { numero: 7, poste: '3e ligne aile' },
  { numero: 8, poste: '3e ligne centre' },
  { numero: 9, poste: 'Demi de mêlée' },
  { numero: 10, poste: "Demi d'ouverture" },
  { numero: 11, poste: 'Ailier gauche' },
  { numero: 12, poste: 'Premier centre' },
  { numero: 13, poste: 'Second centre' },
  { numero: 14, poste: 'Ailier droit' },
  { numero: 15, poste: 'Arrière' }
]

export const COMPO_SLOTS_XV_FINISSEURS: { numero: number; poste: string }[] = [
  { numero: 16, poste: 'Finisseur (1re ligne)' },
  { numero: 17, poste: 'Finisseur (1re ligne)' },
  { numero: 18, poste: 'Finisseur (1re ligne)' },
  { numero: 19, poste: 'Finisseur (Avant)' },
  { numero: 20, poste: 'Finisseur (Avant)' },
  { numero: 21, poste: 'Finisseur (Charnière)' },
  { numero: 22, poste: 'Finisseur (Trois-quarts)' }
]

export const COMPO_SLOTS_X_TITULAIRES: { numero: number; poste: string }[] = [
  { numero: 1, poste: 'Pilier gauche' },
  { numero: 2, poste: 'Talonneur' },
  { numero: 3, poste: 'Pilier droit' },
  { numero: 4, poste: '2e ligne' },
  { numero: 5, poste: '3e ligne' },
  { numero: 6, poste: 'Demi de mêlée' },
  { numero: 7, poste: "Demi d'ouverture" },
  { numero: 8, poste: 'Centre' },
  { numero: 9, poste: 'Ailière' },
  { numero: 10, poste: 'Arrière' }
]

// Taxonomie blessures rugby (tissus & localisations prioritaires rugby)
export const TISSUS_RUGBY = ['Muscle', 'Articulation', 'Tendon', 'Os'] as const

export const ZONES_PAR_TISSU: Record<string, string[]> = {
  Muscle: [
    'Ischio-jambiers',
    'Quadriceps',
    'Adducteur',
    'Mollet',
    'Fessier',
    'Psoas',
    'Pectoral',
    'Abdominaux',
    'Lombaires',
    'Trapèze'
  ],
  Articulation: [
    'Cheville',
    'Genou',
    'Épaule',
    'Acromio-claviculaire',
    'Doigt',
    'Poignet',
    'Hanche',
    'Coude',
    'Cervicales',
    'Lombaires'
  ],
  Tendon: [
    'Achille',
    'Rotulien',
    'Ischio-jambiers',
    'Adducteur',
    'Pubis',
    'Coiffe des rotateurs',
    'Fascia plantaire'
  ],
  Os: ['Clavicule', 'Côtes', 'Nez / Visage', 'Main / Doigt', 'Poignet', 'Pied', 'Cheville', 'Tibia / Péroné']
}

export const PHASES_BLESSURE: PhaseBlessure[] = ['Blessure', 'Réhab', 'Réathlé', 'Reprise', 'Clôturée']
export const GRAVITES_BLESSURE: GraviteBlessure[] = ['Légère', 'Modérée', 'Sévère']
export const CONTEXTES_BLESSURE: ContexteBlessure[] = ['Match', 'Entraînement', 'Hors rugby']
export const TYPES_SEANCE_SRPE: TypeSeanceSrpe[] = ['Terrain', 'Match', 'Physique terrain', 'Récupération']

export const TERRAINS_SPR = [
  'Stade Paul-Rébeilleau',
  'Plaine de Jeux des Sablons (Terrain 1)',
  'Plaine de Jeux des Sablons (Terrain 2)',
  'Autre terrain'
] as const

export const SESSION_BLOCK_CATEGORIES: SessionBlockCategory[] = [
  'Échauffement',
  'Technique',
  'Collectif',
  'Physique terrain',
  'Jeu au pied / Conquête',
  'Retour au calme'
]

export const MOTIFS_CARTON_JAUNE = [
  'Fautes répétées (équipe / joueur)',
  'Plaquage haut / dangereux',
  'Hors-jeu / Antijeu en zone de marque',
  'En-avant volontaire',
  'Faute en mêlée / maul écroulé',
  'Contestation arbitrale',
  'Autre'
] as const

export const MOTIFS_CARTON_ROUGE = [
  'Plaquage dangereux / contact tête',
  'Double carton jaune',
  'Jeu déloyal / brutalité',
  'Déblayage dangereux',
  'Contestation / comportement antisportif',
  'Autre'
] as const

export const STATUTS_CARTON_DISCIPLINE: StatutCartonDiscipline[] = [
  'Enregistré',
  'En commission',
  'Suspendu',
  'Purgé'
]

export const REATHLE_CRITERES: { id: string; label: string; phaseMin: PhaseBlessure }[] = [
  { id: 'sans_douleur', label: 'Sans douleur au repos & marche', phaseMin: 'Blessure' },
  { id: 'mobilite', label: 'Mobilité articulaire & souplesse', phaseMin: 'Réhab' },
  { id: 'course', label: 'Course en ligne sans compensation', phaseMin: 'Réathlé' },
  { id: 'appuis_cod', label: 'Appuis, accélérations & changements de direction', phaseMin: 'Réathlé' },
  { id: 'contact_partiel', label: 'Reprise collective / contact progressif', phaseMin: 'Reprise' },
  { id: 'feu_vert_medical', label: 'Feu vert médical retour match', phaseMin: 'Reprise' }
]

export const BORG_CR10: { valeur: number; libelle: string }[] = [
  { valeur: 0, libelle: 'Repos' },
  { valeur: 1, libelle: 'Très très facile' },
  { valeur: 2, libelle: 'Facile' },
  { valeur: 3, libelle: 'Modéré' },
  { valeur: 4, libelle: 'Un peu dur' },
  { valeur: 5, libelle: 'Dur' },
  { valeur: 6, libelle: 'Dur +' },
  { valeur: 7, libelle: 'Très dur' },
  { valeur: 8, libelle: 'Très dur +' },
  { valeur: 9, libelle: 'Quasi maximal' },
  { valeur: 10, libelle: 'Maximal' }
]

export const HOOPER_LABELS = [
  { key: 'sommeil' as const, label: 'Sommeil', minText: 'Très bon', maxText: 'Très mauvais' },
  { key: 'fatigue' as const, label: 'Fatigue', minText: 'Très frais', maxText: 'Épuisé' },
  { key: 'stress' as const, label: 'Stress', minText: 'Serein', maxText: 'Très stressé' },
  { key: 'courbatures' as const, label: 'Courbatures', minText: 'Aucune', maxText: 'Intenses' }
]

export const STATUT_TONE: Record<StatutEffectif, 'ok' | 'warn' | 'bad' | 'blue'> = {
  Apte: 'ok',
  'Reprise aménagée': 'warn',
  Indisponible: 'bad',
  'Carton Bleu FFR': 'blue'
}

export const TEAM_SHORT: Record<TeamId, string> = {
  'team-f3': 'Fédérale 3',
  'team-exb': 'Excellence B',
  'team-f2f': 'Mandragores F2',
  'team-fregx': 'Féminines à X'
}

// Dates utilitaires (Europe/Paris, ISO YYYY-MM-DD)
export function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(iso: string, days: number): string {
  const dt = new Date(`${iso}T12:00:00`)
  dt.setDate(dt.getDate() + days)
  return dt.toISOString().slice(0, 10)
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00`).getTime()
  const b = new Date(`${toIso}T12:00:00`).getTime()
  return Math.round((b - a) / 86_400_000)
}

export function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return 'Date à confirmer'
  const dt = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
}

export function fmtDateLong(iso: string | null | undefined): string {
  if (!iso) return 'Non renseignée'
  const dt = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(dt.getTime())) return iso
  return dt.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
}

export function calcAge(dobIso: string | null | undefined, refIso = todayIso()): number | null {
  if (!dobIso) return null
  const dob = new Date(`${dobIso}T12:00:00`)
  const ref = new Date(`${refIso}T12:00:00`)
  if (Number.isNaN(dob.getTime())) return null
  let age = ref.getFullYear() - dob.getFullYear()
  const m = ref.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && ref.getDate() < dob.getDate())) age--
  return age
}

export function nf(n: number | null | undefined, decimals = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return n.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}
