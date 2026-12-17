// Types métier stricts — Stade Poitevin Rugby (2026-2027)
// Alignés sur ./data/spr-seed.json et le schéma direct Supabase (supabase/schema.sql).

export type Theme = 'dark' | 'light'

export type TabId =
  | 'dashboard'
  | 'squad'
  | 'medical'
  | 'tests'
  | 'matches'
  | 'rpe'
  | 'seances'
  | 'chat'

export type TeamId = 'team-f3' | 'team-exb' | 'team-f2f' | 'team-fregx'
export type TeamScope = 'all' | TeamId

export type Genre = 'M' | 'F'
export type LigneRugby = 'Avant' | 'Trois-quarts'

export type StatutMedicalBase = 'Apte' | 'Reprise aménagée' | 'Indisponible'
export type StatutEffectif = 'Apte' | 'Reprise aménagée' | 'Indisponible' | 'Carton Bleu FFR'

export type TrancheAgeFFR = 'adulte_19_plus' | 'jeune_moins_19'
export type GraviteBlessure = 'Légère' | 'Modérée' | 'Sévère'
export type PhaseBlessure = 'Blessure' | 'Réhab' | 'Réathlé' | 'Reprise' | 'Clôturée'
export type StatutBlessure = 'Indisponible' | 'Reprise aménagée' | 'Clôturée'
export type ContexteBlessure = 'Match' | 'Entraînement' | 'Hors rugby'

export type DisciplineCardType = 'jaune' | 'rouge'
export type StatutCartonDiscipline = 'Enregistré' | 'En commission' | 'Suspendu' | 'Purgé'

export type QuickCreateMode = 'menu' | 'seances'

export type SessionBlockCategory =
  | 'Échauffement'
  | 'Technique'
  | 'Collectif'
  | 'Physique terrain'
  | 'Jeu au pied / Conquête'
  | 'Retour au calme'

export interface SessionBlock {
  id: string
  nom: string
  categorie: SessionBlockCategory
  dureeMin: number
  rpe: number
}

export interface TrainingSession {
  id: string
  titre: string
  date: string
  heure: string
  equipeIds: TeamId[]
  typeSeance: TypeSeanceSrpe
  terrain: string
  dureeMin: number
  rpeCible: number
  chargeEstimeeUA: number
  blocs: SessionBlock[]
  objectif: string
  statut: 'Planifiée' | 'Réalisée'
  isDemo: boolean
}

export interface DisciplineCardRecord {
  id: string
  joueurId: string
  equipeId: TeamId
  couleur: DisciplineCardType
  dateMatch: string
  adversaire: string
  minute: number | null
  motif: string
  statut: StatutCartonDiscipline
  matchsSuspension: number | null
  dateFinSuspension: string | null
  note: string
  isDemo: boolean
}

export interface RehabLogEntry {
  id: string
  date: string
  phase: PhaseBlessure
  douleurEva: number | null
  note: string
}

export type TestId =
  | 'bronco-1200'
  | 'ift-30-15'
  | 'yoyo-ir1'
  | 'sprints-10-20-40'
  | 'test-505'
  | 'broad-jump'

export interface Nationalite {
  codeDrapeau: string | null
  libelle: string
  civileConfirmee: boolean
  aConfirmerOvale: boolean
}

export interface Anthropometrie {
  tailleCm: number | null
  poidsKg: number | null
}

export interface PlayerStats {
  feuilles: number | null
  essais: number | null
  transformations: number | null
  penalites: number | null
  points: number | null
  note: string | null
}

export interface Player {
  id: string
  nomComplet: string
  prenom: string
  nom: string
  genre: Genre
  equipePrincipaleId: TeamId
  equipeIds: TeamId[]
  passerelle: boolean
  poste: string
  ligne: LigneRugby
  roles: string[]
  recrue2026: boolean
  provenance: string | null
  nationalite: Nationalite
  dateNaissance: string | null
  numeroLicence?: string | null
  anthropometrie: Anthropometrie
  statutMedicalBase: StatutMedicalBase
  motifStatut?: string
  stats2026_2027: PlayerStats
  archived?: boolean
}

export interface EquipeBilan {
  dateReference: string
  rang: number
  points: number
  joues: number
  victoires: number
  nuls: number
  defaites: number
  pointsMarques: number | null
  pointsEncaisses: number | null
  difference: number | null
  bilanDomicile?: string
  bilanExterieur?: string
  note?: string | null
}

export interface Equipe {
  id: TeamId
  nom: string
  nomCourt: string
  genre: Genre
  format: 'XV' | 'X'
  competition: string
  niveau: string
  poule: string
  formatCompo: {
    titulaires: number
    finisseurs: number | null
  }
  calendrierDisponible: boolean
  bilan: EquipeBilan
}

export interface StaffMember {
  id: string
  nomComplet: string | null
  role: string
  equipeIds: TeamId[]
  statut: string
}

export interface InjuryRecord {
  id: string
  joueurId: string
  tissu: string
  zoneAnatomique: string
  cote?: string
  grade?: string
  type: string
  gravite: GraviteBlessure
  contexte: ContexteBlessure
  phase: PhaseBlessure
  dateDebut: string
  dateRetourEstimee: string | null
  statut: StatutBlessure
  referentMedical: string
  note: string
  reathleEtapes?: string[]
  suiviReathle?: RehabLogEntry[]
  isDemo: boolean
  badge?: string
  closed?: boolean
}

export interface ConcussionDatesSeuils {
  sansContactMin: string
  contactMin: string
  retourMatchMin: string
  retourMatchMax?: string | null
}

export interface ConcussionRecord {
  id: string
  joueurId: string
  dateIncident: string
  trancheAge: TrancheAgeFFR
  recidiveNumero: number
  statut: string
  palierActuel: number
  datesSeuils: ConcussionDatesSeuils
  paliersValides: number[]
  dernierPalierAt?: string | null
  certificatMedicalRecu: boolean
  avisNeurologueRecu?: boolean
  validationCommissionRegionale: boolean
  referentMedical: string
  note: string
  reathleEtapes?: string[]
  suiviReathle?: RehabLogEntry[]
  isDemo: boolean
  badge?: string
  closed?: boolean
}

export interface TestCatalogueItem {
  id: TestId
  nom: string
  famille: string
  materiel: string
  unite: string
  meilleurSi: 'plus_bas' | 'plus_haut'
  formule: string | null
  reperes: Record<string, unknown> | null
}

export interface TestCampaign {
  id: string
  nom: string
  date: string
  equipeId?: TeamId | null
  isDemo: boolean
  badge?: string
}

export interface TestMesures {
  bronco1200?: {
    tempsSecondes: number | null
    tempsFormate: string | null
    masMsCalculee: number | null
    masKmhCalculee: number | null
  } | null
  ift30_15?: {
    viftKmh: number | null
  } | null
  yoyoIr1?: {
    distanceM: number | null
    palier: string | null
  } | null
  sprints?: {
    t10mS: number | null
    t20mS: number | null
    t40mS: number | null
    sprintMomentum10mKgMs: number | null
  } | null
  test505?: {
    gaucheS: number | null
    droiteS: number | null
    asymetriePct: number | null
  } | null
  broadJump?: {
    distanceCm: number | null
  } | null
}

export interface TestResult {
  id: string
  campagneId: string
  joueurId: string
  date: string
  isDemo: boolean
  badge?: string
  mesures: TestMesures
}

export interface ClassementRow {
  rang: number
  club: string
  points: number
  difference: number | null
  estClubCourant: boolean
}

export interface MatchResultatAller {
  id: string
  date: string | null
  lieu: 'Domicile' | 'Extérieur'
  adversaire: string
  scoreSPR: number
  scoreAdversaire: number
  issue: 'V' | 'N' | 'D'
}

export interface MatchCalendrierRetour {
  id: string
  date: string
  heureLocale: string | null
  fuseau: string
  lieu: 'Domicile' | 'Extérieur'
  adversaire: string
  stade: string | null
}

export interface ZoneReglementaire {
  rangs: number[]
  libelle: string
  code: 'qualif_directe' | 'barrages' | 'promotion_nationale' | 'relegation'
}

export interface LineupSlot {
  numero: number
  poste: string
  joueurId: string | null
}

export interface MatchLineup {
  id: string
  equipeId: TeamId
  matchId: string
  dateMatch: string | null
  adversaire: string
  lieu: 'Domicile' | 'Extérieur'
  titulaires: LineupSlot[]
  finisseurs: LineupSlot[]
  tempsDeJeu: Record<string, number>
  notes: string
}

export interface WellnessEntry {
  id: string
  joueurId: string
  date: string
  sommeil: number
  fatigue: number
  stress: number
  courbatures: number
  total: number
  note?: string
  isDemo: boolean
}

export type TypeSeanceSrpe = 'Terrain' | 'Match' | 'Physique terrain' | 'Récupération'

export interface SrpeEntry {
  id: string
  joueurId: string
  date: string
  typeSeance: TypeSeanceSrpe
  rpe: number
  dureeMin: number
  chargeUA: number
  note?: string
  isDemo: boolean
}

export type WeatherKind = 'sun' | 'partly' | 'cloud' | 'fog' | 'rain' | 'storm' | 'snow'

export interface MeteoHour {
  hour: number
  label: string
  tempC: number
  code: number
  kind: WeatherKind
  windKmh: number
  humidityPct: number
  rainMm: number
}

export interface MeteoDay {
  date: string
  shortLabel: string
  tmin: number
  tmax: number
  ressentiC: number
  pluieMm: number
  ventKmh: number
  rafalesKmh: number
  humiditePct: number
  uvMax: number
  code: number
  kind: WeatherKind
  libelle: string
  soireeTitre: string
  soireeCreneau: string
  soireeTone: 'ok' | 'warn' | 'bad'
  hours: MeteoHour[]
}

export type EtatTerrainGazon = 'Sec / Rapide' | 'Souple' | 'Humide / Lourd' | 'Gel / Vigilance'

export interface MeteoPoitiers {
  source: 'open-meteo' | 'fallback'
  fetchedAt: string
  temperatureC: number
  ressentiC: number
  ventKmh: number
  rafalesKmh: number
  pluieMm: number
  humiditePct: number
  codeMeteo: number
  kind: WeatherKind
  libelle: string
  etatTerrain: EtatTerrainGazon
  impactGazon: string
  days: MeteoDay[]
}

export interface MeteoHistoryDay {
  date: string
  tmin: number
  tmax: number
  tmean: number
  pluieMm: number
  ventKmh: number
  rafalesKmh: number
  code: number
  kind: WeatherKind
  libelle: string
  etatTerrain: EtatTerrainGazon
}

export type ChatChannelKind = 'team' | 'group' | 'direct' | 'staff'

export interface ChatChannel {
  id: string
  nom: string
  kind: ChatChannelKind
  equipeId?: TeamId | null
  memberPlayerIds: string[]
  memberStaffNames: string[]
  lastAt: string
  isDemo: boolean
}

export interface ChatMessage {
  id: string
  channelId: string
  authorName: string
  authorRole: string
  body: string
  createdAt: string
  edited?: boolean
  reactions?: Record<string, string[]>
  isDemo: boolean
}

export interface ChatPollOption {
  id: string
  label: string
  voters: string[]
}

export interface ChatPoll {
  id: string
  channelId: string
  question: string
  dateEcheance?: string | null
  authorName: string
  multiple: boolean
  closed: boolean
  options: ChatPollOption[]
  createdAt: string
  isDemo: boolean
}

export interface ToastItem {
  id: string
  message: string
  tone: 'info' | 'ok' | 'warn' | 'bad'
}
