// Stockage direct dans Supabase (PostgreSQL) — aucun Google Sheets.
// Si VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY ne sont pas définies (ou mode démo / ?demo),
// l'application fonctionne 100 % en mémoire sans rien persister de sensible en localStorage.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isDemoMode } from '../demo/demoConfig'
import type {
  ChatChannel,
  ChatMessage,
  ChatPoll,
  ChatPollOption,
  ConcussionRecord,
  DisciplineCardRecord,
  InjuryRecord,
  MatchLineup,
  Player,
  RehabLogEntry,
  SessionBlock,
  SrpeEntry,
  TeamId,
  TestCampaign,
  TestResult,
  TrainingSession,
  WellnessEntry
} from '../types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const IS_QUERY_DEMO =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')

export const SUPABASE_ENABLED =
  !!(SUPABASE_URL && SUPABASE_KEY) && !IS_QUERY_DEMO && !isDemoMode && import.meta.env.MODE !== 'demo'

export const supabase: SupabaseClient | null = SUPABASE_ENABLED
  ? createClient(SUPABASE_URL!, SUPABASE_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true }
    })
  : null

type Row = Record<string, unknown>

export interface QueuedMutation {
  table: string
  action: 'upsert' | 'delete'
  payload?: Row | Row[]
  match?: Row
}

const QUEUE_KEY = 'spr.supabase.queue.v1'

function readQueue(): QueuedMutation[] {
  if (!SUPABASE_ENABLED) return []
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as QueuedMutation[]
  } catch {
    return []
  }
}

function writeQueue(q: QueuedMutation[]) {
  if (!SUPABASE_ENABLED) return
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q))
  } catch {
    /* ignore */
  }
}

let queue: QueuedMutation[] = readQueue()
let flushing = false

export function pendingSyncCount(): number {
  return queue.length
}

export function enqueueSupabase(mutation: QueuedMutation, onError?: (msg: string) => void) {
  if (!SUPABASE_ENABLED || !supabase) return
  queue = [...queue, mutation]
  writeQueue(queue)
  void flushSupabaseQueue(onError)
}

export async function flushSupabaseQueue(onError?: (msg: string) => void): Promise<void> {
  if (!SUPABASE_ENABLED || !supabase || flushing || !queue.length) return
  if (typeof navigator !== 'undefined' && !navigator.onLine) return
  flushing = true
  try {
    while (queue.length) {
      const op = queue[0]
      const tb = supabase.from(op.table)
      let error: { message: string; code?: string } | null = null

      if (op.action === 'upsert') {
        const res = await tb.upsert(op.payload as Row[])
        error = res.error
      } else {
        const res = await tb.delete().match(op.match ?? {})
        error = res.error
      }

      if (error) {
        if (!error.code && /fetch|network|Failed/i.test(error.message)) {
          return
        }
        queue = queue.slice(1)
        writeQueue(queue)
        onError?.(`Synchronisation (${op.table}) : ${error.message}`)
      } else {
        queue = queue.slice(1)
        writeQueue(queue)
      }
    }
  } finally {
    flushing = false
  }
}

// ---------- Mappers camelCase <-> snake_case (supabase/schema.sql) ----------

export function playerToRow(p: Player): Row {
  return {
    id: p.id,
    nom_complet: p.nomComplet,
    prenom: p.prenom,
    nom: p.nom,
    genre: p.genre,
    equipe_principale_id: p.equipePrincipaleId,
    equipe_ids: p.equipeIds,
    passerelle: p.equipeIds.length > 1,
    poste: p.poste,
    ligne: p.ligne,
    roles: p.roles,
    recrue_2026: p.recrue2026,
    provenance: p.provenance,
    nationalite: p.nationalite,
    date_naissance: p.dateNaissance,
    numero_licence: p.numeroLicence ?? null,
    anthropometrie: p.anthropometrie,
    statut_medical_base: p.statutMedicalBase,
    motif_statut: p.motifStatut ?? null,
    stats_2026_2027: p.stats2026_2027,
    archived: !!p.archived,
    updated_at: new Date().toISOString()
  }
}

export function rowToPlayer(r: Row): Player {
  const equipeIds = (Array.isArray(r.equipe_ids) ? r.equipe_ids : [r.equipe_principale_id]) as Player['equipeIds']
  return {
    id: String(r.id),
    nomComplet: String(r.nom_complet),
    prenom: String(r.prenom),
    nom: String(r.nom),
    genre: (r.genre as Player['genre']) || 'M',
    equipePrincipaleId: (r.equipe_principale_id as Player['equipePrincipaleId']) || equipeIds[0] || 'team-f3',
    equipeIds,
    passerelle: equipeIds.length > 1,
    poste: String(r.poste || 'Centre'),
    ligne: (r.ligne as Player['ligne']) || 'Avant',
    roles: Array.isArray(r.roles) ? (r.roles as string[]) : [],
    recrue2026: Boolean(r.recrue_2026),
    provenance: r.provenance ? String(r.provenance) : null,
    nationalite: (r.nationalite as Player['nationalite']) ?? {
      codeDrapeau: 'FR',
      libelle: 'France',
      civileConfirmee: false,
      aConfirmerOvale: true
    },
    dateNaissance: r.date_naissance ? String(r.date_naissance) : null,
    numeroLicence: r.numero_licence ? String(r.numero_licence) : null,
    anthropometrie: (r.anthropometrie as Player['anthropometrie']) ?? { tailleCm: null, poidsKg: null },
    statutMedicalBase: (r.statut_medical_base as Player['statutMedicalBase']) || 'Apte',
    motifStatut: r.motif_statut ? String(r.motif_statut) : '',
    stats2026_2027: (r.stats_2026_2027 as Player['stats2026_2027']) ?? {
      feuilles: null,
      essais: null,
      transformations: null,
      penalites: null,
      points: null,
      note: null
    },
    archived: Boolean(r.archived)
  }
}

export function injuryToRow(i: InjuryRecord): Row {
  return {
    id: i.id,
    joueur_id: i.joueurId,
    tissu: i.tissu,
    zone_anatomique: i.zoneAnatomique,
    cote: i.cote ?? null,
    grade: i.grade ?? null,
    type: i.type,
    gravite: i.gravite,
    contexte: i.contexte,
    phase: i.phase,
    date_debut: i.dateDebut,
    date_retour_estimee: i.dateRetourEstimee,
    statut: i.statut,
    referent_medical: i.referentMedical,
    note: i.note,
    reathle_etapes: i.reathleEtapes ?? [],
    suivi_reathle: i.suiviReathle ?? [],
    is_demo: i.isDemo,
    closed: !!i.closed,
    updated_at: new Date().toISOString()
  }
}

export function rowToInjury(r: Row): InjuryRecord {
  return {
    id: String(r.id),
    joueurId: String(r.joueur_id),
    tissu: String(r.tissu || 'Muscle'),
    zoneAnatomique: String(r.zone_anatomique || ''),
    cote: r.cote ? String(r.cote) : undefined,
    grade: r.grade ? String(r.grade) : undefined,
    type: String(r.type || ''),
    gravite: (r.gravite as InjuryRecord['gravite']) || 'Modérée',
    contexte: (r.contexte as InjuryRecord['contexte']) || 'Match',
    phase: (r.phase as InjuryRecord['phase']) || 'Blessure',
    dateDebut: String(r.date_debut),
    dateRetourEstimee: r.date_retour_estimee ? String(r.date_retour_estimee) : null,
    statut: (r.statut as InjuryRecord['statut']) || 'Indisponible',
    referentMedical: String(r.referent_medical || 'Dr Alain Verneau'),
    note: String(r.note || ''),
    reathleEtapes: Array.isArray(r.reathle_etapes) ? (r.reathle_etapes as string[]) : [],
    suiviReathle: Array.isArray(r.suivi_reathle) ? (r.suivi_reathle as RehabLogEntry[]) : [],
    isDemo: Boolean(r.is_demo),
    badge: r.is_demo ? 'DONNÉE DÉMO' : undefined,
    closed: Boolean(r.closed)
  }
}

export function concussionToRow(c: ConcussionRecord): Row {
  return {
    id: c.id,
    joueur_id: c.joueurId,
    date_incident: c.dateIncident,
    tranche_age: c.trancheAge,
    recidive_numero: c.recidiveNumero,
    statut: c.statut,
    palier_actuel: c.palierActuel,
    paliers_valides: c.paliersValides,
    dates_seuils: c.datesSeuils,
    dernier_palier_at: c.dernierPalierAt ?? null,
    certificat_medical_recu: c.certificatMedicalRecu,
    avis_neurologue_recu: !!c.avisNeurologueRecu,
    validation_commission_regionale: c.validationCommissionRegionale,
    referent_medical: c.referentMedical,
    note: c.note,
    is_demo: c.isDemo,
    closed: !!c.closed,
    updated_at: new Date().toISOString()
  }
}

export function rowToConcussion(r: Row): ConcussionRecord {
  return {
    id: String(r.id),
    joueurId: String(r.joueur_id),
    dateIncident: String(r.date_incident),
    trancheAge: (r.tranche_age as ConcussionRecord['trancheAge']) || 'adulte_19_plus',
    recidiveNumero: Number(r.recidive_numero || 1),
    statut: String(r.statut || 'En cours — Bloqué match'),
    palierActuel: Number(r.palier_actuel || 1),
    paliersValides: Array.isArray(r.paliers_valides) ? (r.paliers_valides as number[]) : [],
    datesSeuils: r.dates_seuils as ConcussionRecord['datesSeuils'],
    dernierPalierAt: r.dernier_palier_at ? String(r.dernier_palier_at) : null,
    certificatMedicalRecu: Boolean(r.certificat_medical_recu),
    avisNeurologueRecu: Boolean(r.avis_neurologue_recu),
    validationCommissionRegionale: Boolean(r.validation_commission_regionale),
    referentMedical: String(r.referent_medical || 'Dr Alain Verneau'),
    note: String(r.note || ''),
    isDemo: Boolean(r.is_demo),
    badge: r.is_demo ? 'SIMULATION DÉMO' : undefined,
    closed: Boolean(r.closed)
  }
}

export function campaignToRow(c: TestCampaign): Row {
  return {
    id: c.id,
    nom: c.nom,
    date: c.date,
    equipe_id: c.equipeId ?? null,
    is_demo: c.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToCampaign(r: Row): TestCampaign {
  return {
    id: String(r.id),
    nom: String(r.nom),
    date: String(r.date),
    equipeId: (r.equipe_id as TestCampaign['equipeId']) ?? null,
    isDemo: Boolean(r.is_demo),
    badge: r.is_demo ? 'DONNÉES DÉMO' : undefined
  }
}

export function testResultToRow(t: TestResult): Row {
  return {
    id: t.id,
    campagne_id: t.campagneId,
    joueur_id: t.joueurId,
    date: t.date,
    mesures: t.mesures,
    is_demo: t.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToTestResult(r: Row): TestResult {
  return {
    id: String(r.id),
    campagneId: String(r.campagne_id),
    joueurId: String(r.joueur_id),
    date: String(r.date),
    mesures: (r.mesures as TestResult['mesures']) ?? {},
    isDemo: Boolean(r.is_demo),
    badge: r.is_demo ? 'DONNÉE DÉMO' : undefined
  }
}

export function lineupToRow(l: MatchLineup): Row {
  return {
    id: l.id,
    equipe_id: l.equipeId,
    match_id: l.matchId,
    date_match: l.dateMatch,
    adversaire: l.adversaire,
    lieu: l.lieu,
    titulaires: l.titulaires,
    finisseurs: l.finisseurs,
    temps_de_jeu: l.tempsDeJeu,
    notes: l.notes,
    updated_at: new Date().toISOString()
  }
}

export function rowToLineup(r: Row): MatchLineup {
  return {
    id: String(r.id),
    equipeId: r.equipe_id as MatchLineup['equipeId'],
    matchId: String(r.match_id),
    dateMatch: r.date_match ? String(r.date_match) : null,
    adversaire: String(r.adversaire || ''),
    lieu: (r.lieu as MatchLineup['lieu']) || 'Domicile',
    titulaires: (r.titulaires as MatchLineup['titulaires']) ?? [],
    finisseurs: (r.finisseurs as MatchLineup['finisseurs']) ?? [],
    tempsDeJeu: (r.temps_de_jeu as Record<string, number>) ?? {},
    notes: String(r.notes || '')
  }
}

export function wellnessToRow(w: WellnessEntry): Row {
  return {
    id: w.id,
    joueur_id: w.joueurId,
    date: w.date,
    sommeil: w.sommeil,
    fatigue: w.fatigue,
    stress: w.stress,
    courbatures: w.courbatures,
    note: w.note ?? null,
    is_demo: w.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToWellness(r: Row): WellnessEntry {
  const sommeil = Number(r.sommeil || 3)
  const fatigue = Number(r.fatigue || 3)
  const stress = Number(r.stress || 3)
  const courbatures = Number(r.courbatures || 3)
  return {
    id: String(r.id),
    joueurId: String(r.joueur_id),
    date: String(r.date),
    sommeil,
    fatigue,
    stress,
    courbatures,
    total: Number(r.total ?? sommeil + fatigue + stress + courbatures),
    note: r.note ? String(r.note) : undefined,
    isDemo: Boolean(r.is_demo)
  }
}

export function srpeToRow(s: SrpeEntry): Row {
  return {
    id: s.id,
    joueur_id: s.joueurId,
    date: s.date,
    type_seance: s.typeSeance,
    rpe: s.rpe,
    duree_min: s.dureeMin,
    note: s.note ?? null,
    is_demo: s.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToSrpe(r: Row): SrpeEntry {
  const rpe = Number(r.rpe || 0)
  const dureeMin = Number(r.duree_min || 0)
  return {
    id: String(r.id),
    joueurId: String(r.joueur_id),
    date: String(r.date),
    typeSeance: (r.type_seance as SrpeEntry['typeSeance']) || 'Terrain',
    rpe,
    dureeMin,
    chargeUA: Number(r.charge_ua ?? Math.round(rpe * dureeMin)),
    note: r.note ? String(r.note) : undefined,
    isDemo: Boolean(r.is_demo)
  }
}

export function disciplineCardToRow(c: DisciplineCardRecord): Row {
  return {
    id: c.id,
    joueur_id: c.joueurId,
    equipe_id: c.equipeId,
    couleur: c.couleur,
    date_match: c.dateMatch,
    adversaire: c.adversaire,
    minute: c.minute,
    motif: c.motif,
    statut: c.statut,
    matchs_suspension: c.matchsSuspension,
    date_fin_suspension: c.dateFinSuspension,
    note: c.note,
    is_demo: c.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToDisciplineCard(r: Row): DisciplineCardRecord {
  return {
    id: String(r.id),
    joueurId: String(r.joueur_id),
    equipeId: (r.equipe_id as TeamId) || 'team-f3',
    couleur: r.couleur === 'rouge' ? 'rouge' : 'jaune',
    dateMatch: String(r.date_match),
    adversaire: String(r.adversaire || ''),
    minute: r.minute !== null && r.minute !== undefined ? Number(r.minute) : null,
    motif: String(r.motif || ''),
    statut: (r.statut as DisciplineCardRecord['statut']) || 'Enregistré',
    matchsSuspension:
      r.matchs_suspension !== null && r.matchs_suspension !== undefined
        ? Number(r.matchs_suspension)
        : null,
    dateFinSuspension: r.date_fin_suspension ? String(r.date_fin_suspension) : null,
    note: String(r.note || ''),
    isDemo: Boolean(r.is_demo)
  }
}

export function trainingSessionToRow(s: TrainingSession): Row {
  return {
    id: s.id,
    titre: s.titre,
    date: s.date,
    heure: s.heure,
    equipe_ids: s.equipeIds,
    type_seance: s.typeSeance,
    terrain: s.terrain,
    duree_min: s.dureeMin,
    rpe_cible: s.rpeCible,
    charge_estimee_ua: s.chargeEstimeeUA,
    blocs: s.blocs,
    objectif: s.objectif,
    statut: s.statut,
    is_demo: s.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToTrainingSession(r: Row): TrainingSession {
  return {
    id: String(r.id),
    titre: String(r.titre || 'Séance'),
    date: String(r.date),
    heure: String(r.heure || '19:30'),
    equipeIds: Array.isArray(r.equipe_ids) ? (r.equipe_ids as TeamId[]) : ['team-f3'],
    typeSeance: (r.type_seance as TrainingSession['typeSeance']) || 'Terrain',
    terrain: String(r.terrain || 'Stade Paul-Rébeilleau'),
    dureeMin: Number(r.duree_min || 75),
    rpeCible: Number(r.rpe_cible || 6),
    chargeEstimeeUA: Number(r.charge_estimee_ua || 450),
    blocs: Array.isArray(r.blocs) ? (r.blocs as SessionBlock[]) : [],
    objectif: String(r.objectif || ''),
    statut: r.statut === 'Réalisée' ? 'Réalisée' : 'Planifiée',
    isDemo: Boolean(r.is_demo)
  }
}

export function chatChannelToRow(c: ChatChannel): Row {
  return {
    id: c.id,
    nom: c.nom,
    kind: c.kind,
    equipe_id: c.equipeId ?? null,
    member_player_ids: c.memberPlayerIds,
    member_staff_names: c.memberStaffNames,
    last_at: c.lastAt,
    is_demo: c.isDemo,
    updated_at: new Date().toISOString()
  }
}

export function rowToChatChannel(r: Row): ChatChannel {
  return {
    id: String(r.id),
    nom: String(r.nom || 'Groupe'),
    kind: (r.kind as ChatChannel['kind']) || 'group',
    equipeId: (r.equipe_id as TeamId) ?? null,
    memberPlayerIds: Array.isArray(r.member_player_ids) ? (r.member_player_ids as string[]) : [],
    memberStaffNames: Array.isArray(r.member_staff_names) ? (r.member_staff_names as string[]) : [],
    lastAt: String(r.last_at || new Date().toISOString()),
    isDemo: Boolean(r.is_demo)
  }
}

export function chatMessageToRow(m: ChatMessage): Row {
  return {
    id: m.id,
    channel_id: m.channelId,
    author_name: m.authorName,
    author_role: m.authorRole,
    body: m.body,
    created_at: m.createdAt,
    edited: !!m.edited,
    reactions: m.reactions ?? {},
    is_demo: m.isDemo
  }
}

export function rowToChatMessage(r: Row): ChatMessage {
  return {
    id: String(r.id),
    channelId: String(r.channel_id),
    authorName: String(r.author_name || 'Staff'),
    authorRole: String(r.author_role || 'Staff'),
    body: String(r.body || ''),
    createdAt: String(r.created_at || new Date().toISOString()),
    edited: Boolean(r.edited),
    reactions: (r.reactions as Record<string, string[]>) ?? {},
    isDemo: Boolean(r.is_demo)
  }
}

export function chatPollToRow(p: ChatPoll): Row {
  return {
    id: p.id,
    channel_id: p.channelId,
    question: p.question,
    date_echeance: p.dateEcheance ?? null,
    author_name: p.authorName,
    multiple: p.multiple,
    closed: p.closed,
    options: p.options,
    created_at: p.createdAt,
    is_demo: p.isDemo
  }
}

export function rowToChatPoll(r: Row): ChatPoll {
  return {
    id: String(r.id),
    channelId: String(r.channel_id),
    question: String(r.question || ''),
    dateEcheance: r.date_echeance ? String(r.date_echeance) : null,
    authorName: String(r.author_name || 'Staff'),
    multiple: Boolean(r.multiple),
    closed: Boolean(r.closed),
    options: Array.isArray(r.options) ? (r.options as ChatPollOption[]) : [],
    createdAt: String(r.created_at || new Date().toISOString()),
    isDemo: Boolean(r.is_demo)
  }
}

export interface RemoteSnapshot {
  players: Player[]
  injuries: InjuryRecord[]
  concussions: ConcussionRecord[]
  disciplineCards: DisciplineCardRecord[]
  trainingSessions: TrainingSession[]
  chatChannels: ChatChannel[]
  chatMessages: ChatMessage[]
  chatPolls: ChatPoll[]
  campaigns: TestCampaign[]
  testResults: TestResult[]
  lineups: MatchLineup[]
  wellness: WellnessEntry[]
  srpe: SrpeEntry[]
}

export async function loadRemoteSnapshot(): Promise<RemoteSnapshot | null> {
  if (!SUPABASE_ENABLED || !supabase) return null
  const [p, inj, cb, dc, ts, ch, cm, cp, camp, res, lin, well, srpe] = await Promise.all([
    supabase.from('spr_players').select('*'),
    supabase.from('spr_injuries').select('*'),
    supabase.from('spr_concussions').select('*'),
    supabase.from('spr_discipline_cards').select('*'),
    supabase.from('spr_training_sessions').select('*'),
    supabase.from('spr_chat_channels').select('*'),
    supabase.from('spr_chat_messages').select('*'),
    supabase.from('spr_chat_polls').select('*'),
    supabase.from('spr_test_campaigns').select('*'),
    supabase.from('spr_test_results').select('*'),
    supabase.from('spr_match_lineups').select('*'),
    supabase.from('spr_wellness_entries').select('*'),
    supabase.from('spr_srpe_entries').select('*')
  ])

  if (p.error || inj.error || cb.error) {
    throw new Error(p.error?.message || inj.error?.message || cb.error?.message || 'Erreur Supabase')
  }

  return {
    players: (p.data ?? []).map(r => rowToPlayer(r as Row)),
    injuries: (inj.data ?? []).map(r => rowToInjury(r as Row)),
    concussions: (cb.data ?? []).map(r => rowToConcussion(r as Row)),
    disciplineCards: dc.error ? [] : (dc.data ?? []).map(r => rowToDisciplineCard(r as Row)),
    trainingSessions: ts.error ? [] : (ts.data ?? []).map(r => rowToTrainingSession(r as Row)),
    chatChannels: ch.error ? [] : (ch.data ?? []).map(r => rowToChatChannel(r as Row)),
    chatMessages: cm.error ? [] : (cm.data ?? []).map(r => rowToChatMessage(r as Row)),
    chatPolls: cp.error ? [] : (cp.data ?? []).map(r => rowToChatPoll(r as Row)),
    campaigns: (camp.data ?? []).map(r => rowToCampaign(r as Row)),
    testResults: (res.data ?? []).map(r => rowToTestResult(r as Row)),
    lineups: (lin.data ?? []).map(r => rowToLineup(r as Row)),
    wellness: (well.data ?? []).map(r => rowToWellness(r as Row)),
    srpe: (srpe.data ?? []).map(r => rowToSrpe(r as Row))
  }
}

export function uid(prefix = 'spr'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}
