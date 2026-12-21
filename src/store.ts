// Store central unique — Stade Poitevin Rugby (2026-2027)
// Stockage direct dans Supabase quand configuré (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY),
// sinon mode Démo autonome 100 % en mémoire (aucune donnée médicale en localStorage).

import { useSyncExternalStore } from 'react'
import { todayIso } from './constants'
import { isDemoMode } from './demo/demoConfig'
import {
  calcAsymetrie505,
  calcBroncoMas,
  calcSprintMomentum,
  canLiftConcussionLock,
  canValidateGrtpPalier,
  computeConcussionThresholds,
  formatBronco
} from './lib/calc'
import type { OvalePreviewRow } from './lib/csvOvale'
import {
  buildDemoChat,
  buildDemoDisciplineCards,
  buildDemoRecruitHistory,
  buildDemoTrainingSessions,
  buildDemoWellnessAndSrpe,
  buildInitialLineups,
  DEMO_CAMPAIGNS,
  DEMO_CONCUSSIONS,
  DEMO_INJURIES,
  DEMO_TEST_RESULTS,
  PLAYERS_SEED
} from './lib/seed'
import {
  campaignToRow,
  chatChannelToRow,
  chatMessageToRow,
  chatPollToRow,
  concussionToRow,
  disciplineCardToRow,
  enqueueSupabase,
  flushSupabaseQueue,
  injuryToRow,
  lineupToRow,
  loadRemoteSnapshot,
  pendingSyncCount,
  playerToRow,
  srpeToRow,
  supabase,
  SUPABASE_ENABLED,
  testResultToRow,
  trainingSessionToRow,
  uid,
  wellnessToRow
} from './lib/supabase'
import type {
  ChatChannel,
  ChatChannelKind,
  ChatMessage,
  ChatPoll,
  ConcussionRecord,
  ContexteBlessure,
  DisciplineCardRecord,
  Genre,
  GraviteBlessure,
  InjuryRecord,
  LigneRugby,
  MatchLineup,
  PhaseBlessure,
  Player,
  QuickCreateMode,
  RehabLogEntry,
  SrpeEntry,
  StatutBlessure,
  StatutEffectif,
  StatutMedicalBase,
  TabId,
  TeamId,
  TeamScope,
  TestCampaign,
  TestMesures,
  TestResult,
  Theme,
  ToastItem,
  TrainingSession,
  TrancheAgeFFR,
  TypeSeanceSrpe,
  WellnessEntry
} from './types'

export type MedicalSubTab = 'injuries' | 'cartons'
export type RpeSubTab = 'donnees' | 'saisie' | 'wellness'
export type RpeChartLevel = 'equipe' | 'poste' | 'joueur'
export type PlayerSheetTab = 'profil' | 'tests' | 'blessures' | 'cartons' | 'charge'
export type MatchesSubTab = 'calendar' | 'standings' | 'lineup'
export type TestsSubTab = 'board' | 'compare' | 'entry' | 'player'

export interface SrpePrefill {
  joueurId?: string
  date: string
  typeSeance: TypeSeanceSrpe
  dureeMin: number
  rpe: number
  note: string
}

export interface DemoPlayerPrefill {
  prenom: string
  nom: string
  genre: Genre
  equipeIds: TeamId[]
  poste: string
  ligne: LigneRugby
  statutMedicalBase: StatutMedicalBase
  dateNaissance?: string
  tailleCm: string
  poidsKg: string
  provenance: string
  recrue2026: boolean
}

export interface AppState {
  theme: Theme
  tab: TabId
  teamScope: TeamScope
  squadStatutFilter: 'all' | StatutEffectif
  medicalSubTab: MedicalSubTab
  rpeSubTab: RpeSubTab
  rpeChartLevel: RpeChartLevel
  rpeFocusPlayerId: string | null
  squadAddModal: 'manual' | 'csv' | null
  demoAddPlayerPrefill: DemoPlayerPrefill | null
  demoCreatedPlayerId: string | null
  demoCreatedPlayerName: string | null
  tourLockedTab: TabId | null
  tourNavTarget: TabId | null
  lastCreatedSessionId: string | null
  lastCreatedSessionAt: number
  matchesSubTab: MatchesSubTab
  testsSubTab: TestsSubTab
  playerSheetTab: PlayerSheetTab
  sidebarCreateOpen: boolean
  srpePrefill: SrpePrefill | null
  quickCreateMode: QuickCreateMode | null
  selectedPlayerId: string | null
  clubInfoOpen: boolean
  meteoOpen: boolean
  supabaseLive: boolean
  syncStatus: 'demo' | 'idle' | 'syncing' | 'synced' | 'error'
  authEmail: string | null
  pendingSync: number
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
  toasts: ToastItem[]
}

function readInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem('spr.theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* ignore */
  }
  return 'dark'
}

function readInitialScope(): TeamScope {
  try {
    const saved = localStorage.getItem('spr.teamScope')
    if (
      saved === 'all' ||
      saved === 'team-f3' ||
      saved === 'team-exb' ||
      saved === 'team-f2f' ||
      saved === 'team-fregx'
    ) {
      return saved
    }
  } catch {
    /* ignore */
  }
  return 'all'
}

const demoLoad = buildDemoWellnessAndSrpe()
const demoCards = buildDemoDisciplineCards()
const demoSessions = buildDemoTrainingSessions()
const demoChat = buildDemoChat()

let state: AppState = {
  theme: readInitialTheme(),
  tab: 'dashboard',
  teamScope: readInitialScope(),
  squadStatutFilter: 'all',
  medicalSubTab: 'injuries',
  rpeSubTab: 'donnees',
  rpeChartLevel: 'equipe',
  rpeFocusPlayerId: null,
  squadAddModal: null,
  demoAddPlayerPrefill: null,
  demoCreatedPlayerId: null,
  demoCreatedPlayerName: null,
  tourLockedTab: null,
  tourNavTarget: null,
  lastCreatedSessionId: null,
  lastCreatedSessionAt: 0,
  matchesSubTab: 'calendar',
  testsSubTab: 'board',
  playerSheetTab: 'profil',
  sidebarCreateOpen: false,
  srpePrefill: null,
  quickCreateMode: null,
  selectedPlayerId: null,
  clubInfoOpen: false,
  meteoOpen: false,
  supabaseLive: SUPABASE_ENABLED,
  syncStatus: SUPABASE_ENABLED ? 'idle' : 'demo',
  authEmail: null,
  pendingSync: pendingSyncCount(),
  players: PLAYERS_SEED.map(p => ({ ...p, equipeIds: [...p.equipeIds], roles: [...p.roles] })),
  injuries: DEMO_INJURIES.map(i => ({
    ...i,
    reathleEtapes: i.reathleEtapes ? [...i.reathleEtapes] : [],
    suiviReathle: i.suiviReathle ? i.suiviReathle.map(e => ({ ...e })) : []
  })),
  concussions: DEMO_CONCUSSIONS.map(c => ({ ...c, paliersValides: [...c.paliersValides] })),
  disciplineCards: demoCards.map(c => ({ ...c })),
  trainingSessions: demoSessions.map(s => ({ ...s, equipeIds: [...s.equipeIds], blocs: s.blocs.map(b => ({ ...b })) })),
  chatChannels: demoChat.channels.map(c => ({
    ...c,
    memberPlayerIds: [...c.memberPlayerIds],
    memberStaffNames: [...c.memberStaffNames]
  })),
  chatMessages: demoChat.messages.map(m => ({ ...m })),
  chatPolls: demoChat.polls.map(p => ({
    ...p,
    options: p.options.map(o => ({ ...o, voters: [...o.voters] }))
  })),
  campaigns: DEMO_CAMPAIGNS.map(c => ({ ...c })),
  testResults: DEMO_TEST_RESULTS.map(r => ({ ...r })),
  lineups: buildInitialLineups(PLAYERS_SEED),
  wellness: demoLoad.wellness,
  srpe: demoLoad.srpe,
  toasts: []
}

const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) fn()
}

function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch }
  emit()
}

export function useApp(): AppState {
  return useSyncExternalStore(
    fn => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => state
  )
}

export function toast(message: string, tone: ToastItem['tone'] = 'info') {
  const id = uid('t')
  setState({ toasts: [...state.toasts.slice(-2), { id, message, tone }] })
  setTimeout(() => {
    setState({ toasts: state.toasts.filter(t => t.id !== id) })
  }, 3400)
}

// ---------- Navigation, Thème & Scope multi-équipes ----------

let tourAllowedTabs: Set<TabId> | null = null
let tourTransitionDepth = 0

/** Verrouille la navigation sur un ou plusieurs onglets autorisés pendant le tour guidé (null = libre). */
export function setTourRouteLock(tabs: TabId | readonly TabId[] | null) {
  if (tabs === null) {
    tourAllowedTabs = null
    if (state.tourLockedTab !== null) {
      setState({ tourLockedTab: null })
    }
    return
  }
  const list = Array.isArray(tabs) ? tabs : [tabs]
  tourAllowedTabs = new Set(list)
  const primary = list[0] ?? null
  if (state.tourLockedTab !== primary) {
    setState({ tourLockedTab: primary })
  }
}

/** Définit l'onglet cible à mettre en avant dans la sidebar lors d'une étape de clic guidé (null = aucun). */
export function setTourNavTarget(tab: TabId | null) {
  if (state.tourNavTarget !== tab) {
    setState({ tourNavTarget: tab })
  }
}

/** Exécute une transition programmatique du tour guidé en contournant temporairement le verrou. */
export async function runTourTransition<T>(fn: () => T | Promise<T>): Promise<T> {
  tourTransitionDepth += 1
  try {
    return await fn()
  } finally {
    tourTransitionDepth = Math.max(0, tourTransitionDepth - 1)
  }
}

function isRouteBlocked(targetTab: TabId): boolean {
  return tourAllowedTabs !== null && tourTransitionDepth === 0 && !tourAllowedTabs.has(targetTab)
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem('spr.theme', theme)
  } catch {
    /* ignore */
  }
  setState({ theme })
}

export function setTab(tab: TabId) {
  if (isRouteBlocked(tab)) return
  setState({ tab })
}

export function setTeamScope(teamScope: TeamScope) {
  try {
    localStorage.setItem('spr.teamScope', teamScope)
  } catch {
    /* ignore */
  }
  setState({ teamScope })
}

export function setSquadStatutFilter(squadStatutFilter: 'all' | StatutEffectif) {
  setState({ squadStatutFilter })
}

export function goToSquadWithStatus(statut: 'all' | StatutEffectif) {
  if (isRouteBlocked('squad')) return
  setState({ tab: 'squad', squadStatutFilter: statut })
}

export function setMedicalSubTab(medicalSubTab: MedicalSubTab) {
  setState({ medicalSubTab })
}

export function goToMedical(subTab: MedicalSubTab) {
  if (isRouteBlocked('medical')) return
  setState({ tab: 'medical', medicalSubTab: subTab })
}

export function setRpeSubTab(rpeSubTab: RpeSubTab) {
  setState({ rpeSubTab })
}

export function setRpeAnalysisFocus(
  rpeFocusPlayerId: string | null,
  rpeChartLevel?: RpeChartLevel
) {
  setState(
    rpeChartLevel !== undefined
      ? { rpeFocusPlayerId, rpeChartLevel }
      : { rpeFocusPlayerId }
  )
}

export function goToRpe(rpeSubTab: RpeSubTab = 'donnees', prefill: SrpePrefill | null = null) {
  if (isRouteBlocked('rpe')) return
  setState({ tab: 'rpe', rpeSubTab, srpePrefill: prefill })
}

export function clearSrpePrefill() {
  setState({ srpePrefill: null })
}

export function openQuickCreate(quickCreateMode: QuickCreateMode | null) {
  setState({ quickCreateMode })
}

export function setClubInfoOpen(clubInfoOpen: boolean) {
  setState({ clubInfoOpen })
}

export function setMeteoOpen(meteoOpen: boolean) {
  setState({ meteoOpen })
}

export function openPlayerSheet(playerId: string | null, initialTab: PlayerSheetTab = 'profil') {
  setState({ selectedPlayerId: playerId, playerSheetTab: initialTab })
}

export function setPlayerSheetTab(playerSheetTab: PlayerSheetTab) {
  setState({ playerSheetTab })
}

export function setMatchesSubTab(matchesSubTab: MatchesSubTab) {
  setState({ matchesSubTab })
}

export function setTestsSubTab(testsSubTab: TestsSubTab) {
  setState({ testsSubTab })
}

export function setSidebarCreateOpen(sidebarCreateOpen: boolean) {
  setState({ sidebarCreateOpen })
}

export function setSquadAddModal(
  squadAddModal: 'manual' | 'csv' | null,
  demoAddPlayerPrefill: DemoPlayerPrefill | null = null
) {
  setState({ squadAddModal, demoAddPlayerPrefill })
}

export function setDemoCreatedPlayer(player: Pick<Player, 'id' | 'nomComplet'> | null) {
  setState({
    demoCreatedPlayerId: player?.id ?? null,
    demoCreatedPlayerName: player?.nomComplet ?? null
  })
}

/** Réinitialise la navigation et ferme tous les drawers/modales pour (re)lancer le tutoriel sur le Tableau de bord. */
export function resetAppForTutorial() {
  try {
    localStorage.setItem('spr.teamScope', 'all')
  } catch {
    /* ignore */
  }
  setState({
    tab: 'dashboard',
    teamScope: 'all',
    squadStatutFilter: 'all',
    selectedPlayerId: null,
    playerSheetTab: 'profil',
    quickCreateMode: null,
    squadAddModal: null,
    demoAddPlayerPrefill: null,
    clubInfoOpen: false,
    meteoOpen: false,
    sidebarCreateOpen: false,
    rpeSubTab: 'donnees',
    rpeChartLevel: 'equipe',
    rpeFocusPlayerId: null,
    srpePrefill: null,
    lastCreatedSessionId: null,
    lastCreatedSessionAt: 0,
    tourNavTarget: null,
    matchesSubTab: 'calendar',
    testsSubTab: 'board'
  })
}

/** Ouvre un joueur dans la fiche (privilégie la recrue démo créée, sinon un joueur avec dossier médical actif). */
export function ensureDemoPlayerOpen(initialTab?: PlayerSheetTab) {
  if (state.selectedPlayerId) {
    if (initialTab) setState({ playerSheetTab: initialTab })
    return
  }
  const createdExists =
    state.demoCreatedPlayerId && state.players.some(p => p.id === state.demoCreatedPlayerId && !p.archived)
      ? state.demoCreatedPlayerId
      : null
  const targetId =
    createdExists ??
    state.injuries.find(i => !i.closed && i.statut !== 'Clôturée')?.joueurId ??
    state.concussions.find(c => !c.closed)?.joueurId ??
    scopedPlayers(state.players, state.teamScope)[0]?.id ??
    state.players[0]?.id ??
    null
  if (targetId) {
    setState({
      selectedPlayerId: targetId,
      playerSheetTab: initialTab ?? 'profil'
    })
  }
}

export function getAppStateSnapshot(): AppState {
  return state
}

export function scopedPlayers(players: Player[], scope: TeamScope): Player[] {
  const active = players.filter(p => !p.archived)
  if (scope === 'all') return active
  return active.filter(p => p.equipeIds.includes(scope))
}

// ---------- Synchronisation directe Supabase ----------

export async function initSupabaseSync() {
  if (isDemoMode || !SUPABASE_ENABLED || !supabase) return
  try {
    setState({ syncStatus: 'syncing' })
    const { data: userData } = await supabase.auth.getUser()
    const email = userData.user?.email ?? null
    setState({ authEmail: email })

    await flushSupabaseQueue(msg => toast(msg, 'bad'))
    const snap = await loadRemoteSnapshot()
    if (snap && snap.players.length > 0) {
      setState({
        players: snap.players,
        injuries: snap.injuries,
        concussions: snap.concussions,
        disciplineCards: snap.disciplineCards,
        trainingSessions: snap.trainingSessions,
        chatChannels: snap.chatChannels.length ? snap.chatChannels : state.chatChannels,
        chatMessages: snap.chatMessages.length ? snap.chatMessages : state.chatMessages,
        chatPolls: snap.chatPolls.length ? snap.chatPolls : state.chatPolls,
        campaigns: snap.campaigns,
        testResults: snap.testResults,
        lineups: snap.lineups.length ? snap.lineups : buildInitialLineups(snap.players),
        wellness: snap.wellness,
        srpe: snap.srpe,
        syncStatus: 'synced',
        pendingSync: pendingSyncCount()
      })
    } else {
      setState({ syncStatus: 'synced', pendingSync: pendingSyncCount() })
    }
  } catch (err) {
    setState({ syncStatus: 'error', pendingSync: pendingSyncCount() })
    toast(err instanceof Error ? `Synchronisation : ${err.message}` : 'Erreur de lecture distante', 'warn')
  }
}

export async function syncSeedToSupabase() {
  if (isDemoMode || !SUPABASE_ENABLED || !supabase) {
    toast(
      isDemoMode
        ? 'Mode Démo actif : données conservées uniquement pendant votre session.'
        : 'Synchronisation distante prête à être activée pour votre club.',
      'info'
    )
    return
  }
  setState({ syncStatus: 'syncing' })
  try {
    const pRes = await supabase.from('spr_players').upsert(state.players.map(playerToRow))
    if (pRes.error) throw pRes.error
    const lRes = await supabase.from('spr_match_lineups').upsert(state.lineups.map(lineupToRow))
    if (lRes.error) throw lRes.error
    setState({ syncStatus: 'synced', pendingSync: pendingSyncCount() })
    toast('Effectif et feuilles de match synchronisés.', 'ok')
  } catch (err) {
    setState({ syncStatus: 'error' })
    toast(err instanceof Error ? `Synchronisation : ${err.message}` : 'Échec de synchronisation', 'bad')
  }
}

// ---------- Mutations Joueurs & Import CSV Oval-e ----------

export interface NewPlayerInput {
  prenom: string
  nom: string
  genre: Genre
  equipeIds: TeamId[]
  poste: string
  ligne: LigneRugby
  dateNaissance: string | null
  numeroLicence: string | null
  nationaliteCode: string
  nationaliteLibelle: string
  tailleCm: number | null
  poidsKg: number | null
  provenance: string | null
  recrue2026: boolean
  statutMedicalBase?: StatutMedicalBase
}

export function addPlayerManual(input: NewPlayerInput): Player {
  const equipeIds: TeamId[] = input.equipeIds.length ? input.equipeIds : [input.genre === 'F' ? 'team-f2f' : 'team-f3']
  const cleanPrenom = input.prenom.trim()
  const cleanNom = input.nom.trim()
  const fullName = `${cleanPrenom} ${cleanNom}`
  const slug = `${cleanPrenom}-${cleanNom}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')

  // En mode démo, évite les doublons bloquants si le tuto est relancé avec la même recrue
  const existingDemo =
    isDemoMode && state.demoCreatedPlayerId
      ? state.players.find(
          p =>
            p.id === state.demoCreatedPlayerId &&
            p.nomComplet.toLowerCase() === fullName.toLowerCase()
        )
      : undefined

  const player: Player = {
    id: existingDemo?.id ?? `plr-${slug}-${uid('p').slice(-4)}`,
    nomComplet: fullName,
    prenom: cleanPrenom,
    nom: cleanNom,
    genre: input.genre,
    equipePrincipaleId: equipeIds[0],
    equipeIds,
    passerelle: equipeIds.length > 1,
    poste: input.poste,
    ligne: input.ligne,
    roles: existingDemo?.roles ?? [],
    recrue2026: input.recrue2026,
    provenance: input.provenance?.trim() || null,
    nationalite: {
      codeDrapeau: input.nationaliteCode || 'FR',
      libelle: input.nationaliteLibelle || 'France',
      civileConfirmee: true,
      aConfirmerOvale: !input.numeroLicence
    },
    dateNaissance: input.dateNaissance || null,
    numeroLicence: input.numeroLicence?.trim() || null,
    anthropometrie: {
      tailleCm: input.tailleCm,
      poidsKg: input.poidsKg
    },
    statutMedicalBase: input.statutMedicalBase ?? 'Apte',
    stats2026_2027: existingDemo?.stats2026_2027 ?? {
      feuilles: 0,
      essais: null,
      transformations: null,
      penalites: null,
      points: null,
      note: null
    }
  }

  const nextPlayers = existingDemo
    ? state.players.map(p => (p.id === existingDemo.id ? player : p))
    : [...state.players, player]

  if (isDemoMode) {
    const history = buildDemoRecruitHistory(player.id)
    const cleanedSrpe = state.srpe.filter(e => !(e.joueurId === player.id && e.isDemo))
    const cleanedWellness = state.wellness.filter(w => !(w.joueurId === player.id && w.isDemo))
    setState({
      players: nextPlayers,
      srpe: [...history.srpe, ...cleanedSrpe],
      wellness: [...history.wellness, ...cleanedWellness]
    })
  } else {
    setState({ players: nextPlayers })
  }
  enqueueSupabase({ table: 'spr_players', action: 'upsert', payload: [playerToRow(player)] }, m => toast(m, 'bad'))
  toast(`${player.nomComplet} ajouté à l’effectif.`, 'ok')
  return player
}

export function importOvaleRows(rows: OvalePreviewRow[]) {
  const picked = rows.filter(r => r.selected)
  if (!picked.length) return

  const nextPlayers = [...state.players]
  const changed: Player[] = []
  let created = 0
  let enriched = 0

  for (const row of picked) {
    if (row.existingMatch) {
      const idx = nextPlayers.findIndex(p => p.id === row.existingMatch!.id)
      if (idx >= 0) {
        const prev = nextPlayers[idx]
        const mergedTeams = [...new Set([...prev.equipeIds, ...row.equipeIds])] as TeamId[]
        const updated: Player = {
          ...prev,
          equipeIds: mergedTeams,
          passerelle: mergedTeams.length > 1,
          dateNaissance: row.dateNaissance ?? prev.dateNaissance,
          numeroLicence: row.numeroLicence ?? prev.numeroLicence,
          nationalite: row.nationaliteLibelle
            ? {
                codeDrapeau: row.nationaliteCode,
                libelle: row.nationaliteLibelle,
                civileConfirmee: true,
                aConfirmerOvale: false
              }
            : prev.nationalite,
          anthropometrie: {
            tailleCm: row.tailleCm ?? prev.anthropometrie.tailleCm,
            poidsKg: row.poidsKg ?? prev.anthropometrie.poidsKg
          }
        }
        nextPlayers[idx] = updated
        changed.push(updated)
        enriched++
      }
    } else {
      const createdPlayer: Player = {
        id: `plr-ovale-${uid('o')}`,
        nomComplet: `${row.prenom} ${row.nom}`,
        prenom: row.prenom,
        nom: row.nom,
        genre: row.genre,
        equipePrincipaleId: row.equipeIds[0],
        equipeIds: row.equipeIds,
        passerelle: row.equipeIds.length > 1,
        poste: row.poste,
        ligne: row.ligne,
        roles: [],
        recrue2026: false,
        provenance: 'Import CSV Oval-e',
        nationalite: {
          codeDrapeau: row.nationaliteCode,
          libelle: row.nationaliteLibelle,
          civileConfirmee: true,
          aConfirmerOvale: false
        },
        dateNaissance: row.dateNaissance,
        numeroLicence: row.numeroLicence,
        anthropometrie: { tailleCm: row.tailleCm, poidsKg: row.poidsKg },
        statutMedicalBase: 'Apte',
        stats2026_2027: {
          feuilles: null,
          essais: null,
          transformations: null,
          penalites: null,
          points: null,
          note: null
        }
      }
      nextPlayers.push(createdPlayer)
      changed.push(createdPlayer)
      created++
    }
  }

  setState({ players: nextPlayers })
  if (changed.length) {
    enqueueSupabase({ table: 'spr_players', action: 'upsert', payload: changed.map(playerToRow) }, m => toast(m, 'bad'))
  }
  toast(
    `Import Oval-e : ${created} ajouté(s), ${enriched} fiche(s) enrichie(s).`,
    'ok'
  )
}

export function updatePlayerBaseStatus(playerId: string, statutMedicalBase: StatutMedicalBase, motifStatut = '') {
  const next = state.players.map(p =>
    p.id === playerId ? { ...p, statutMedicalBase, motifStatut } : p
  )
  const target = next.find(p => p.id === playerId)
  setState({ players: next })
  if (target) {
    enqueueSupabase({ table: 'spr_players', action: 'upsert', payload: [playerToRow(target)] }, m => toast(m, 'bad'))
  }
  toast(`Statut mis à jour : ${statutMedicalBase}`, 'ok')
}

export function togglePlayerTeam(playerId: string, teamId: TeamId) {
  let updated: Player | null = null
  const next = state.players.map(p => {
    if (p.id !== playerId) return p
    const exists = p.equipeIds.includes(teamId)
    if (exists && p.equipeIds.length <= 1) return p
    const equipeIds = exists ? p.equipeIds.filter(id => id !== teamId) : [...p.equipeIds, teamId]
    updated = {
      ...p,
      equipeIds,
      equipePrincipaleId: equipeIds[0],
      passerelle: equipeIds.length > 1
    }
    return updated
  })
  setState({ players: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_players', action: 'upsert', payload: [playerToRow(updated)] }, m => toast(m, 'bad'))
    toast('Affectation d’équipe enregistrée.', 'ok')
  }
}

// ---------- Mutations Médical : Blessures & Carton Bleu FFR ----------

export function declareInjury(input: {
  joueurId: string
  tissu: string
  zoneAnatomique: string
  cote?: string
  grade?: string
  type: string
  gravite: GraviteBlessure
  contexte: ContexteBlessure
  phase?: PhaseBlessure
  dateDebut: string
  dateRetourEstimee: string | null
  statut: StatutBlessure
  referentMedical?: string
  note: string
  reathleEtapes?: string[]
  douleurEvaInitiale?: number | null
}) {
  const initialPhase: PhaseBlessure =
    input.phase ?? (input.statut === 'Reprise aménagée' ? 'Reprise' : 'Blessure')
  const suiviInitial: RehabLogEntry[] =
    input.douleurEvaInitiale !== undefined && input.douleurEvaInitiale !== null
      ? [
          {
            id: uid('reh'),
            date: input.dateDebut,
            phase: initialPhase,
            douleurEva: input.douleurEvaInitiale,
            note: input.note || 'Bilan initial déclaré.'
          }
        ]
      : []

  const rec: InjuryRecord = {
    id: uid('inj'),
    joueurId: input.joueurId,
    tissu: input.tissu,
    zoneAnatomique: input.zoneAnatomique,
    cote: input.cote || undefined,
    grade: input.grade || undefined,
    type: input.type,
    gravite: input.gravite,
    contexte: input.contexte,
    phase: initialPhase,
    dateDebut: input.dateDebut,
    dateRetourEstimee: input.dateRetourEstimee,
    statut: input.statut,
    referentMedical: input.referentMedical?.trim() || 'Dr Alain Verneau',
    note: input.note,
    reathleEtapes: input.reathleEtapes ? [...input.reathleEtapes] : [],
    suiviReathle: suiviInitial,
    isDemo: false,
    closed: false
  }
  setState({ injuries: [rec, ...state.injuries] })
  enqueueSupabase({ table: 'spr_injuries', action: 'upsert', payload: [injuryToRow(rec)] }, m => toast(m, 'bad'))
  toast('Blessure & suivi réathlétisation enregistrés.', 'ok')
}

export function toggleInjuryReathleStep(injuryId: string, stepId: string) {
  let updated: InjuryRecord | null = null
  const next = state.injuries.map(i => {
    if (i.id !== injuryId) return i
    const prev = i.reathleEtapes ?? []
    const exists = prev.includes(stepId)
    const reathleEtapes = exists ? prev.filter(s => s !== stepId) : [...prev, stepId]
    updated = { ...i, reathleEtapes }
    return updated
  })
  setState({ injuries: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_injuries', action: 'upsert', payload: [injuryToRow(updated)] }, m => toast(m, 'bad'))
  }
}

export function addInjuryRehabLog(injuryId: string, entry: Omit<RehabLogEntry, 'id'>) {
  let updated: InjuryRecord | null = null
  const log: RehabLogEntry = { id: uid('reh'), ...entry }
  const next = state.injuries.map(i => {
    if (i.id !== injuryId) return i
    const nextPhase = entry.phase !== 'Clôturée' ? entry.phase : i.phase
    updated = {
      ...i,
      phase: nextPhase,
      statut: nextPhase === 'Reprise' ? 'Reprise aménagée' : i.statut,
      suiviReathle: [log, ...(i.suiviReathle ?? [])]
    }
    return updated
  })
  setState({ injuries: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_injuries', action: 'upsert', payload: [injuryToRow(updated)] }, m => toast(m, 'bad'))
    toast('Étape de réathlétisation ajoutée.', 'ok')
  }
}

export function deleteInjuryRehabLog(injuryId: string, logId: string) {
  let updated: InjuryRecord | null = null
  const next = state.injuries.map(i => {
    if (i.id !== injuryId) return i
    updated = { ...i, suiviReathle: (i.suiviReathle ?? []).filter(l => l.id !== logId) }
    return updated
  })
  setState({ injuries: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_injuries', action: 'upsert', payload: [injuryToRow(updated)] }, m => toast(m, 'bad'))
    toast('Note de suivi supprimée.', 'info')
  }
}

// ---------- Mutations Cartons disciplinaires (Jaune & Rouge) ----------

export function addDisciplineCard(input: Omit<DisciplineCardRecord, 'id' | 'isDemo'>) {
  const card: DisciplineCardRecord = {
    id: uid('card'),
    ...input,
    isDemo: false
  }
  setState({ disciplineCards: [card, ...state.disciplineCards] })
  enqueueSupabase(
    { table: 'spr_discipline_cards', action: 'upsert', payload: [disciplineCardToRow(card)] },
    m => toast(m, 'bad')
  )
  toast(
    card.couleur === 'rouge'
      ? 'Carton Rouge enregistré · dossier discipline ouvert.'
      : 'Carton Jaune enregistré.',
    card.couleur === 'rouge' ? 'bad' : 'warn'
  )
}

export function updateDisciplineCard(
  id: string,
  patch: Partial<Omit<DisciplineCardRecord, 'id' | 'joueurId'>>
) {
  let updated: DisciplineCardRecord | null = null
  const next = state.disciplineCards.map(c => {
    if (c.id !== id) return c
    updated = { ...c, ...patch }
    return updated
  })
  setState({ disciplineCards: next })
  if (updated) {
    enqueueSupabase(
      { table: 'spr_discipline_cards', action: 'upsert', payload: [disciplineCardToRow(updated)] },
      m => toast(m, 'bad')
    )
    toast('Carton mis à jour.', 'ok')
  }
}

export function deleteDisciplineCard(id: string) {
  setState({ disciplineCards: state.disciplineCards.filter(c => c.id !== id) })
  enqueueSupabase({ table: 'spr_discipline_cards', action: 'delete', match: { id } }, m => toast(m, 'bad'))
  toast('Carton supprimé.', 'info')
}

// ---------- Mutations Séances (Terrain / Physique terrain / Récupération) ----------

export function saveTrainingSession(
  input: Omit<TrainingSession, 'id' | 'isDemo'> & { id?: string }
): TrainingSession {
  const existing = input.id ? state.trainingSessions.find(s => s.id === input.id) : undefined
  const sess: TrainingSession = {
    ...input,
    id: existing?.id ?? uid('sess'),
    isDemo: false
  }
  const next = existing
    ? state.trainingSessions.map(s => (s.id === existing.id ? sess : s))
    : [sess, ...state.trainingSessions]
  setState({
    trainingSessions: next,
    ...(existing
      ? {}
      : { lastCreatedSessionId: sess.id, lastCreatedSessionAt: Date.now() })
  })
  enqueueSupabase(
    { table: 'spr_training_sessions', action: 'upsert', payload: [trainingSessionToRow(sess)] },
    m => toast(m, 'bad')
  )
  toast(existing ? `Séance « ${sess.titre} » mise à jour.` : `Séance « ${sess.titre} » créée.`, 'ok')
  return sess
}

export function toggleTrainingSessionStatus(id: string) {
  const prev = state.trainingSessions.find(s => s.id === id)
  if (!prev) return
  const updated: TrainingSession = {
    ...prev,
    statut: prev.statut === 'Réalisée' ? 'Planifiée' : 'Réalisée'
  }
  setState({
    trainingSessions: state.trainingSessions.map(s => (s.id === id ? updated : s))
  })
  enqueueSupabase(
    { table: 'spr_training_sessions', action: 'upsert', payload: [trainingSessionToRow(updated)] },
    m => toast(m, 'bad')
  )
  toast(
    updated.statut === 'Réalisée' ? 'Séance marquée comme réalisée.' : 'Séance repassée en planifiée.',
    'ok'
  )
}

export function deleteTrainingSession(id: string) {
  setState({
    trainingSessions: state.trainingSessions.filter(s => s.id !== id),
    ...(state.lastCreatedSessionId === id ? { lastCreatedSessionId: null } : {})
  })
  enqueueSupabase({ table: 'spr_training_sessions', action: 'delete', match: { id } }, m => toast(m, 'bad'))
  toast('Séance supprimée.', 'info')
}

export function updateInjury(
  injuryId: string,
  patch: Partial<
    Pick<
      InjuryRecord,
      | 'tissu'
      | 'zoneAnatomique'
      | 'cote'
      | 'grade'
      | 'type'
      | 'gravite'
      | 'contexte'
      | 'phase'
      | 'dateDebut'
      | 'dateRetourEstimee'
      | 'statut'
      | 'referentMedical'
      | 'note'
      | 'closed'
    >
  >
) {
  let updated: InjuryRecord | null = null
  const next = state.injuries.map(i => {
    if (i.id !== injuryId) return i
    const nextStatut = patch.statut ?? i.statut
    const nextPhase = patch.phase ?? i.phase
    const nextClosed = patch.closed ?? (nextStatut === 'Clôturée' || nextPhase === 'Clôturée')
    updated = {
      ...i,
      ...patch,
      statut: nextClosed ? 'Clôturée' : nextStatut,
      phase: nextClosed ? 'Clôturée' : nextPhase,
      closed: nextClosed
    }
    return updated
  })
  setState({ injuries: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_injuries', action: 'upsert', payload: [injuryToRow(updated)] }, m => toast(m, 'bad'))
    toast('Dossier blessure mis à jour.', 'ok')
  }
}

export function updateInjuryProgress(
  injuryId: string,
  patch: Partial<Pick<InjuryRecord, 'phase' | 'statut' | 'dateRetourEstimee' | 'note' | 'closed'>>
) {
  updateInjury(injuryId, patch)
}

export function declareConcussion(input: {
  joueurId: string
  dateIncident: string
  trancheAge: TrancheAgeFFR
  recidiveNumero: number
  note: string
}) {
  const datesSeuils = computeConcussionThresholds(
    input.dateIncident,
    input.trancheAge,
    input.recidiveNumero
  )
  const rec: ConcussionRecord = {
    id: uid('cb'),
    joueurId: input.joueurId,
    dateIncident: input.dateIncident,
    trancheAge: input.trancheAge,
    recidiveNumero: input.recidiveNumero,
    statut: 'Indisponible — Carton Bleu',
    palierActuel: 1,
    datesSeuils,
    paliersValides: [],
    dernierPalierAt: new Date().toISOString(),
    certificatMedicalRecu: false,
    avisNeurologueRecu: false,
    validationCommissionRegionale: false,
    referentMedical: 'Dr Alain Verneau',
    note: input.note,
    isDemo: false,
    closed: false
  }
  setState({ concussions: [rec, ...state.concussions] })
  enqueueSupabase({ table: 'spr_concussions', action: 'upsert', payload: [concussionToRow(rec)] }, m => toast(m, 'bad'))
  toast('Carton Bleu FFR déclaré · verrouillé Indisponible — Carton Bleu.', 'warn')
}

export function toggleConcussionPalier(id: string, palier: number, refDate = todayIso()): boolean {
  const current = state.concussions.find(c => c.id === id)
  if (!current || current.closed) return false

  const alreadyDone = current.paliersValides.includes(palier)
  if (alreadyDone) {
    // Permet uniquement de décocher le dernier palier validé (cohérence séquentielle)
    const maxDone = Math.max(...current.paliersValides)
    if (palier !== maxDone) {
      toast(`Décochez d’abord le palier P${maxDone}.`, 'warn')
      return false
    }
    const nextValides = current.paliersValides.filter(p => p !== palier)
    const nextPalier = palier
    updateConcussion(id, {
      paliersValides: nextValides,
      palierActuel: nextPalier,
      dernierPalierAt: new Date().toISOString()
    })
    return true
  }

  const check = canValidateGrtpPalier(current, palier, refDate)
  if (!check.allowed) {
    toast(check.reason ?? 'Palier verrouillé par le protocole FFR.', 'warn')
    return false
  }

  const nextValides = [...new Set([...current.paliersValides, palier])].sort((a, b) => a - b)
  const nextPalier = Math.min(6, palier + 1)
  updateConcussion(id, {
    paliersValides: nextValides,
    palierActuel: nextPalier,
    dernierPalierAt: new Date().toISOString()
  })
  return true
}

export function liftConcussionLock(id: string, refDate = todayIso()): boolean {
  const current = state.concussions.find(c => c.id === id)
  if (!current || current.closed) return false

  const check = canLiftConcussionLock(current, refDate)
  if (!check.canLift) {
    toast(`Blocage maintenu : ${check.blockers[0]}`, 'bad')
    return false
  }

  const nextValides = [1, 2, 3, 4, 5, 6]
  let updated: ConcussionRecord | null = null
  const next = state.concussions.map(c => {
    if (c.id !== id) return c
    updated = {
      ...c,
      paliersValides: nextValides,
      palierActuel: 6,
      statut: 'Validé FFR — Apte',
      closed: true,
      dernierPalierAt: new Date().toISOString()
    }
    return updated
  })
  setState({ concussions: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_concussions', action: 'upsert', payload: [concussionToRow(updated)] }, m => toast(m, 'bad'))
    toast('Blocage Carton Bleu levé · joueur de nouveau Apte.', 'ok')
  }
  return true
}

export function updateConcussion(
  id: string,
  patch: Partial<
    Pick<
      ConcussionRecord,
      | 'palierActuel'
      | 'paliersValides'
      | 'certificatMedicalRecu'
      | 'avisNeurologueRecu'
      | 'validationCommissionRegionale'
      | 'statut'
      | 'note'
      | 'dernierPalierAt'
    >
  >
) {
  let updated: ConcussionRecord | null = null
  const next = state.concussions.map(c => {
    if (c.id !== id) return c
    updated = { ...c, ...patch }
    return updated
  })
  setState({ concussions: next })
  if (updated) {
    enqueueSupabase({ table: 'spr_concussions', action: 'upsert', payload: [concussionToRow(updated)] }, m => toast(m, 'bad'))
    toast('Protocole Carton Bleu FFR mis à jour.', 'ok')
  }
}

// ---------- Mutations Tests Physiques terrain (6 tests) ----------

export function createTestCampaign(nom: string, date: string, equipeId: TeamId | null = null): TestCampaign {
  const camp: TestCampaign = {
    id: uid('camp'),
    nom: nom.trim(),
    date,
    equipeId,
    isDemo: false
  }
  setState({ campaigns: [camp, ...state.campaigns] })
  enqueueSupabase({ table: 'spr_test_campaigns', action: 'upsert', payload: [campaignToRow(camp)] }, m => toast(m, 'bad'))
  toast(`Campagne « ${camp.nom} » créée.`, 'ok')
  return camp
}

export function upsertTestResult(input: {
  campagneId: string
  joueurId: string
  date: string
  broncoSec?: number | null
  viftKmh?: number | null
  yoyoDistM?: number | null
  yoyoPalier?: string | null
  t10mS?: number | null
  t20mS?: number | null
  t40mS?: number | null
  t505GaucheS?: number | null
  t505DroiteS?: number | null
  broadJumpCm?: number | null
}) {
  const player = state.players.find(p => p.id === input.joueurId)
  const existing = state.testResults.find(
    r => r.campagneId === input.campagneId && r.joueurId === input.joueurId
  )

  const nextT10 = input.t10mS !== undefined ? input.t10mS : existing?.mesures.sprints?.t10mS ?? null
  const nextT20 = input.t20mS !== undefined ? input.t20mS : existing?.mesures.sprints?.t20mS ?? null
  const nextT40 = input.t40mS !== undefined ? input.t40mS : existing?.mesures.sprints?.t40mS ?? null
  const nextG505 = input.t505GaucheS !== undefined ? input.t505GaucheS : existing?.mesures.test505?.gaucheS ?? null
  const nextD505 = input.t505DroiteS !== undefined ? input.t505DroiteS : existing?.mesures.test505?.droiteS ?? null
  const nextYoyoM = input.yoyoDistM !== undefined ? input.yoyoDistM : existing?.mesures.yoyoIr1?.distanceM ?? null
  const nextYoyoPal = input.yoyoPalier !== undefined ? input.yoyoPalier : existing?.mesures.yoyoIr1?.palier ?? null

  const mas = calcBroncoMas(input.broncoSec)
  const momentum = calcSprintMomentum(player?.anthropometrie.poidsKg, nextT10)
  const asym505 = calcAsymetrie505(nextG505, nextD505)

  const mesures: TestMesures = {
    bronco1200:
      input.broncoSec !== undefined
        ? input.broncoSec
          ? {
              tempsSecondes: input.broncoSec,
              tempsFormate: formatBronco(input.broncoSec),
              masMsCalculee: mas?.ms ?? null,
              masKmhCalculee: mas?.kmh ?? null
            }
          : null
        : existing?.mesures.bronco1200 ?? null,
    ift30_15:
      input.viftKmh !== undefined
        ? input.viftKmh
          ? { viftKmh: input.viftKmh }
          : null
        : existing?.mesures.ift30_15 ?? null,
    yoyoIr1:
      input.yoyoDistM !== undefined || input.yoyoPalier !== undefined
        ? nextYoyoM || nextYoyoPal
          ? { distanceM: nextYoyoM, palier: nextYoyoPal }
          : null
        : existing?.mesures.yoyoIr1 ?? null,
    sprints:
      input.t10mS !== undefined || input.t20mS !== undefined || input.t40mS !== undefined
        ? nextT10 || nextT20 || nextT40
          ? {
              t10mS: nextT10,
              t20mS: nextT20,
              t40mS: nextT40,
              sprintMomentum10mKgMs: momentum
            }
          : null
        : existing?.mesures.sprints ?? null,
    test505:
      input.t505GaucheS !== undefined || input.t505DroiteS !== undefined
        ? nextG505 || nextD505
          ? {
              gaucheS: nextG505,
              droiteS: nextD505,
              asymetriePct: asym505
            }
          : null
        : existing?.mesures.test505 ?? null,
    broadJump:
      input.broadJumpCm !== undefined
        ? input.broadJumpCm
          ? { distanceCm: input.broadJumpCm }
          : null
        : existing?.mesures.broadJump ?? null
  }

  const record: TestResult = {
    id: existing?.id ?? uid('res'),
    campagneId: input.campagneId,
    joueurId: input.joueurId,
    date: input.date || todayIso(),
    isDemo: false,
    mesures
  }

  const next = existing
    ? state.testResults.map(r => (r.id === existing.id ? record : r))
    : [record, ...state.testResults]

  setState({ testResults: next })
  enqueueSupabase({ table: 'spr_test_results', action: 'upsert', payload: [testResultToRow(record)] }, m => toast(m, 'bad'))
  toast(`Résultats tests enregistrés (${player?.nomComplet ?? 'athlète'}).`, 'ok')
}

// ---------- Mutations Feuille de match / Compo ----------

export function saveMatchLineup(lineup: MatchLineup) {
  const exists = state.lineups.some(l => l.id === lineup.id)
  const next = exists
    ? state.lineups.map(l => (l.id === lineup.id ? lineup : l))
    : [lineup, ...state.lineups]
  setState({ lineups: next })
  enqueueSupabase({ table: 'spr_match_lineups', action: 'upsert', payload: [lineupToRow(lineup)] }, m => toast(m, 'bad'))
  toast('Feuille de match enregistrée.', 'ok')
}

// ---------- Mutations Charge & Wellness (Hooper + sRPE direct Supabase) ----------

export function recordWellness(input: {
  joueurId: string
  date: string
  sommeil: number
  fatigue: number
  stress: number
  courbatures: number
  note?: string
}) {
  const total = input.sommeil + input.fatigue + input.stress + input.courbatures
  const entry: WellnessEntry = {
    id: uid('well'),
    joueurId: input.joueurId,
    date: input.date,
    sommeil: input.sommeil,
    fatigue: input.fatigue,
    stress: input.stress,
    courbatures: input.courbatures,
    total,
    note: input.note?.trim() || undefined,
    isDemo: false
  }
  // Remplace une saisie existante du même joueur à la même date
  const filtered = state.wellness.filter(
    w => !(w.joueurId === entry.joueurId && w.date === entry.date)
  )
  setState({ wellness: [entry, ...filtered] })
  enqueueSupabase({ table: 'spr_wellness_entries', action: 'upsert', payload: [wellnessToRow(entry)] }, m => toast(m, 'bad'))
  toast(`Hooper enregistré (${total}/28).`, total >= 18 ? 'warn' : 'ok')
}

export function recordSrpe(input: {
  joueurId: string
  date: string
  typeSeance: TypeSeanceSrpe
  rpe: number
  dureeMin: number
  note?: string
}) {
  const chargeUA = Math.round(input.rpe * input.dureeMin)
  const entry: SrpeEntry = {
    id: uid('srpe'),
    joueurId: input.joueurId,
    date: input.date,
    typeSeance: input.typeSeance,
    rpe: input.rpe,
    dureeMin: input.dureeMin,
    chargeUA,
    note: input.note?.trim() || undefined,
    isDemo: false
  }
  setState({ srpe: [entry, ...state.srpe] })
  enqueueSupabase({ table: 'spr_srpe_entries', action: 'upsert', payload: [srpeToRow(entry)] }, m => toast(m, 'bad'))
  toast(`Séance enregistrée · ${chargeUA} UA.`, 'ok')
}

export function deleteSrpeEntry(id: string) {
  setState({ srpe: state.srpe.filter(e => e.id !== id) })
  enqueueSupabase({ table: 'spr_srpe_entries', action: 'delete', match: { id } }, m => toast(m, 'bad'))
  toast('Saisie sRPE supprimée.', 'info')
}

// ---------- Mutations Chat (Groupes, Messages, Sondages) ----------

export function createChatChannel(input: {
  nom: string
  kind: ChatChannelKind
  equipeId?: TeamId | null
  memberPlayerIds: string[]
  memberStaffNames: string[]
}): ChatChannel {
  const ch: ChatChannel = {
    id: uid('chat'),
    nom: input.nom.trim(),
    kind: input.kind,
    equipeId: input.equipeId ?? null,
    memberPlayerIds: input.memberPlayerIds,
    memberStaffNames: input.memberStaffNames,
    lastAt: new Date().toISOString(),
    isDemo: false
  }
  setState({ chatChannels: [ch, ...state.chatChannels] })
  enqueueSupabase(
    { table: 'spr_chat_channels', action: 'upsert', payload: [chatChannelToRow(ch)] },
    m => toast(m, 'bad')
  )
  toast(`Conversation « ${ch.nom} » créée.`, 'ok')
  return ch
}

export function sendChatMessage(input: {
  channelId: string
  body: string
  authorName?: string
  authorRole?: string
}) {
  const clean = input.body.trim()
  if (!clean) return
  const now = new Date().toISOString()
  const msg: ChatMessage = {
    id: uid('msg'),
    channelId: input.channelId,
    authorName: input.authorName?.trim() || state.authEmail || 'Staff SPR',
    authorRole: input.authorRole || 'Staff',
    body: clean,
    createdAt: now,
    reactions: {},
    isDemo: false
  }
  const nextChannels = state.chatChannels.map(c =>
    c.id === input.channelId ? { ...c, lastAt: now } : c
  )
  setState({
    chatMessages: [...state.chatMessages, msg],
    chatChannels: nextChannels
  })
  enqueueSupabase(
    { table: 'spr_chat_messages', action: 'upsert', payload: [chatMessageToRow(msg)] },
    m => toast(m, 'bad')
  )
  const touched = nextChannels.find(c => c.id === input.channelId)
  if (touched) {
    enqueueSupabase(
      { table: 'spr_chat_channels', action: 'upsert', payload: [chatChannelToRow(touched)] },
      m => toast(m, 'bad')
    )
  }
}

export function deleteChatMessage(id: string) {
  setState({ chatMessages: state.chatMessages.filter(m => m.id !== id) })
  enqueueSupabase({ table: 'spr_chat_messages', action: 'delete', match: { id } }, m => toast(m, 'bad'))
  toast('Message supprimé.', 'info')
}

export function toggleMessageReaction(messageId: string, emoji: string, voter = 'Staff SPR') {
  const target = state.chatMessages.find(m => m.id === messageId)
  if (!target) return
  const prev = target.reactions ?? {}
  const list = prev[emoji] ?? []
  const nextList = list.includes(voter) ? list.filter(v => v !== voter) : [...list, voter]
  const nextReactions = { ...prev }
  if (nextList.length) nextReactions[emoji] = nextList
  else delete nextReactions[emoji]
  const updated: ChatMessage = { ...target, reactions: nextReactions }
  setState({
    chatMessages: state.chatMessages.map(m => (m.id === messageId ? updated : m))
  })
  enqueueSupabase(
    { table: 'spr_chat_messages', action: 'upsert', payload: [chatMessageToRow(updated)] },
    m => toast(m, 'bad')
  )
}

export function createChatPoll(input: {
  channelId: string
  question: string
  options: string[]
  multiple: boolean
  dateEcheance?: string | null
  authorName?: string
}) {
  const cleanOpts = input.options.map(o => o.trim()).filter(Boolean)
  if (!input.question.trim() || cleanOpts.length < 2) return
  const now = new Date().toISOString()
  const poll: ChatPoll = {
    id: uid('poll'),
    channelId: input.channelId,
    question: input.question.trim(),
    dateEcheance: input.dateEcheance || null,
    authorName: input.authorName?.trim() || state.authEmail || 'Staff SPR',
    multiple: input.multiple,
    closed: false,
    options: cleanOpts.map(label => ({ id: uid('opt'), label, voters: [] })),
    createdAt: now,
    isDemo: false
  }
  const nextChannels = state.chatChannels.map(c =>
    c.id === input.channelId ? { ...c, lastAt: now } : c
  )
  setState({
    chatPolls: [...state.chatPolls, poll],
    chatChannels: nextChannels
  })
  enqueueSupabase(
    { table: 'spr_chat_polls', action: 'upsert', payload: [chatPollToRow(poll)] },
    m => toast(m, 'bad')
  )
  toast('Sondage publié dans la conversation.', 'ok')
}

export function voteChatPoll(pollId: string, optionId: string, voter = 'Staff SPR') {
  const poll = state.chatPolls.find(p => p.id === pollId)
  if (!poll || poll.closed) return
  const nextOptions = poll.options.map(opt => {
    const has = opt.voters.includes(voter)
    if (opt.id === optionId) {
      return { ...opt, voters: has ? opt.voters.filter(v => v !== voter) : [...opt.voters, voter] }
    }
    if (!poll.multiple && has) {
      return { ...opt, voters: opt.voters.filter(v => v !== voter) }
    }
    return opt
  })
  const updated: ChatPoll = { ...poll, options: nextOptions }
  setState({ chatPolls: state.chatPolls.map(p => (p.id === pollId ? updated : p)) })
  enqueueSupabase(
    { table: 'spr_chat_polls', action: 'upsert', payload: [chatPollToRow(updated)] },
    m => toast(m, 'bad')
  )
}

export function toggleCloseChatPoll(pollId: string) {
  const poll = state.chatPolls.find(p => p.id === pollId)
  if (!poll) return
  const updated: ChatPoll = { ...poll, closed: !poll.closed }
  setState({ chatPolls: state.chatPolls.map(p => (p.id === pollId ? updated : p)) })
  enqueueSupabase(
    { table: 'spr_chat_polls', action: 'upsert', payload: [chatPollToRow(updated)] },
    m => toast(m, 'bad')
  )
  toast(updated.closed ? 'Sondage clôturé.' : 'Sondage rouvert.', 'info')
}

export function deleteChatPoll(pollId: string) {
  setState({ chatPolls: state.chatPolls.filter(p => p.id !== pollId) })
  enqueueSupabase({ table: 'spr_chat_polls', action: 'delete', match: { id: pollId } }, m => toast(m, 'bad'))
  toast('Sondage supprimé.', 'info')
}
