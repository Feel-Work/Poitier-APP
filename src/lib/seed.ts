// Chargement typé de ./data/spr-seed.json + génération transparente de séries démo Hooper & sRPE
// Toutes les données simulées portent isDemo: true et un badge explicite.

import rawSeed from '../../data/spr-seed.json'
import {
  addDays,
  COMPO_SLOTS_X_TITULAIRES,
  COMPO_SLOTS_XV_FINISSEURS,
  COMPO_SLOTS_XV_TITULAIRES,
  todayIso
} from '../constants'
import type {
  ChatChannel,
  ChatMessage,
  ChatPoll,
  ClassementRow,
  ConcussionRecord,
  DisciplineCardRecord,
  Equipe,
  InjuryRecord,
  MatchCalendrierRetour,
  MatchLineup,
  MatchResultatAller,
  Player,
  SrpeEntry,
  StaffMember,
  TeamId,
  TestCampaign,
  TestCatalogueItem,
  TestResult,
  TrainingSession,
  TypeSeanceSrpe,
  WellnessEntry,
  ZoneReglementaire
} from '../types'

export const SEED = rawSeed

export const CLUB_INFO = rawSeed.club
export const META_INFO = rawSeed.meta
export const CATEGORIES_NON_CHARGEES = rawSeed.categoriesNonChargees
export const PROTOCOLE_CARTON_BLEU = rawSeed.protocoleCartonBleuFFR
export const REFERENTIELS_CONDITIONNELS = rawSeed.referentielsConditionnels

export const EQUIPES_SEED: Equipe[] = rawSeed.equipes as Equipe[]
export const STAFF_SEED: StaffMember[] = rawSeed.staff as StaffMember[]
export const PLAYERS_SEED: Player[] = rawSeed.joueurs as Player[]
export const TESTS_CATALOGUE: TestCatalogueItem[] = rawSeed.testsPhysiquesCatalogue as TestCatalogueItem[]

export const COMPETITION_F3 = {
  equipeId: rawSeed.competitions.federale3_poule14.equipeId as TeamId,
  nom: rawSeed.competitions.federale3_poule14.nom,
  zonesReglementaires: rawSeed.competitions.federale3_poule14.zonesReglementaires as ZoneReglementaire[],
  classementApresJ10: rawSeed.competitions.federale3_poule14.classementApresJ10 as ClassementRow[],
  resultatsPhaseAller: rawSeed.competitions.federale3_poule14.resultatsPhaseAller as MatchResultatAller[],
  calendrierPhaseRetour: rawSeed.competitions.federale3_poule14.calendrierPhaseRetour as MatchCalendrierRetour[]
}

export const DEMO_INJURIES: InjuryRecord[] = rawSeed.demoData.blessures.map(b => ({
  id: b.id,
  joueurId: b.joueurId,
  tissu: b.zoneAnatomique.toLowerCase().includes('cheville') ? 'Articulation' : 'Muscle',
  zoneAnatomique: b.zoneAnatomique,
  cote: b.id === 'demo-inj-01' ? 'Droite' : 'Gauche',
  grade: b.id === 'demo-inj-01' ? '2' : '1',
  type: b.type,
  gravite: b.gravite as InjuryRecord['gravite'],
  contexte: 'Match',
  phase: b.statut === 'Indisponible' ? 'Réathlé' : 'Reprise',
  dateDebut: b.dateDebut,
  dateRetourEstimee: b.dateRetourEstimee,
  statut: b.statut as InjuryRecord['statut'],
  referentMedical: b.referentMedical,
  note: b.note,
  reathleEtapes:
    b.statut === 'Indisponible'
      ? ['sans_douleur', 'mobilite', 'course']
      : ['sans_douleur', 'mobilite', 'course', 'appuis_cod', 'contact_partiel'],
  suiviReathle:
    b.statut === 'Indisponible'
      ? [
          {
            id: `${b.id}-log-1`,
            date: addDays(b.dateDebut, 6),
            phase: 'Réhab',
            douleurEva: 3,
            note: 'Reprise mobilité complète et renforcement excentrique terrain progressif.'
          },
          {
            id: `${b.id}-log-2`,
            date: addDays(b.dateDebut, 13),
            phase: 'Réathlé',
            douleurEva: 1,
            note: 'Course en ligne 20 min à 70 % VMA sans gêne.'
          }
        ]
      : [
          {
            id: `${b.id}-log-1`,
            date: addDays(b.dateDebut, 8),
            phase: 'Reprise',
            douleurEva: 1,
            note: 'Appuis multi-directionnels et rugby adapté validés sans compensation.'
          }
        ],
  isDemo: true,
  badge: 'DONNÉES DÉMO',
  closed: false
}))

export const DEMO_CONCUSSIONS: ConcussionRecord[] = rawSeed.demoData.commotions.map(c => ({
  id: c.id,
  joueurId: c.joueurId,
  dateIncident: c.dateIncident,
  trancheAge: c.trancheAge as ConcussionRecord['trancheAge'],
  recidiveNumero: c.recidiveNumero,
  statut: c.statut,
  palierActuel: c.palierActuel,
  datesSeuils: { ...c.datesSeuils, retourMatchMax: null },
  paliersValides: [...c.paliersValides],
  dernierPalierAt: `${c.datesSeuils.sansContactMin}T18:00:00Z`,
  certificatMedicalRecu: c.certificatMedicalRecu,
  avisNeurologueRecu: false,
  validationCommissionRegionale: c.validationCommissionRegionale,
  referentMedical: c.referentMedical,
  note: c.note,
  isDemo: true,
  badge: 'DONNÉES DÉMO',
  closed: false
}))

export const DEMO_CAMPAIGNS: TestCampaign[] = rawSeed.demoData.campagnesTests.map(c => ({
  id: c.id,
  nom: c.nom,
  date: c.date,
  equipeId: null,
  isDemo: true,
  badge: 'DONNÉES DÉMO'
}))

// Génère des séries démo déterministes (isDemo: true) de Hooper et sRPE sur 56 jours jusqu'à aujourd'hui
// pour illustrer Données RPE, Heatmap ACWR et Graphique de charge sans jamais les présenter comme des mesures réelles.
function deterministicHash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

/** Masse de référence démo réaliste par poste/ligne (utilisée uniquement pour calculer le Sprint Momentum démo quand poidsKg est null). */
function estimateDemoMassKg(player: Player | undefined): number {
  if (player?.anthropometrie.poidsKg) return player.anthropometrie.poidsKg
  if (!player) return 92
  const h = deterministicHash(player.id)
  const jitter = (h % 5) - 2 // -2..+2 kg
  const poste = player.poste.toLowerCase()
  if (player.genre === 'F') {
    if (player.ligne === 'Avant') {
      if (poste.includes('pilier')) return 82 + jitter
      if (poste.includes('talonneur') || poste.includes('2e')) return 78 + jitter
      return 74 + jitter
    }
    if (poste.includes('centre')) return 68 + jitter
    return 64 + jitter
  }
  if (player.ligne === 'Avant') {
    if (poste.includes('pilier') && !poste.includes('talonneur')) return 115 + jitter
    if (poste.includes('talonneur')) return 104 + jitter
    if (poste.includes('2e')) return 111 + jitter
    if (poste.includes('centre') || poste.includes('8')) return 102 + jitter
    return 98 + jitter
  }
  if (poste.includes('centre') && !poste.includes('ailier')) return 91 + jitter
  if (poste.includes('ailier') && poste.includes('centre')) return 87 + jitter
  if (poste.includes('ouverture') || poste.includes('mêlée')) return 83 + jitter
  return 84 + jitter
}

const PLAYERS_BY_ID = new Map(PLAYERS_SEED.map(p => [p.id, p]))

export const DEMO_TEST_RESULTS: TestResult[] = rawSeed.demoData.resultatsTests.map(r => {
  const player = PLAYERS_BY_ID.get(r.joueurId)
  const sprints = r.mesures.sprints
    ? {
        ...r.mesures.sprints,
        sprintMomentum10mKgMs:
          r.mesures.sprints.sprintMomentum10mKgMs ??
          (r.mesures.sprints.t10mS && r.mesures.sprints.t10mS > 0
            ? Math.round(estimateDemoMassKg(player) * (10 / r.mesures.sprints.t10mS) * 10) / 10
            : null)
      }
    : null

  return {
    id: r.id,
    campagneId: r.campagneId,
    joueurId: r.joueurId,
    date: r.date,
    isDemo: true,
    badge: 'DONNÉES DÉMO',
    mesures: {
      ...r.mesures,
      sprints
    }
  }
})

export function buildDemoWellnessAndSrpe(): { wellness: WellnessEntry[]; srpe: SrpeEntry[] } {
  const refDate = todayIso()
  // Sélectionne jusqu'à 6 joueurs par équipe (24 max) répartis entre Avants et Trois-quarts
  const sampleIds: string[] = []
  const seen = new Set<string>()
  for (const eq of EQUIPES_SEED) {
    const teamPlayers = PLAYERS_SEED.filter(p => p.equipePrincipaleId === eq.id)
    const avants = teamPlayers.filter(p => p.ligne === 'Avant').slice(0, 3)
    const tq = teamPlayers.filter(p => p.ligne === 'Trois-quarts').slice(0, 3)
    for (const p of [...avants, ...tq]) {
      if (!seen.has(p.id)) {
        seen.add(p.id)
        sampleIds.push(p.id)
      }
    }
  }

  const wellness: WellnessEntry[] = []
  const srpe: SrpeEntry[] = []

  // Rythme type rugby fédéral : mardi terrain, jeudi terrain, vendredi physique terrain / récup, dimanche match
  const trainingDays: { dow: number; type: TypeSeanceSrpe; baseRpe: number; baseMin: number }[] = [
    { dow: 2, type: 'Terrain', baseRpe: 6, baseMin: 80 },
    { dow: 4, type: 'Terrain', baseRpe: 6.5, baseMin: 75 },
    { dow: 5, type: 'Physique terrain', baseRpe: 4.5, baseMin: 50 },
    { dow: 0, type: 'Match', baseRpe: 8, baseMin: 75 }
  ]

  sampleIds.forEach((pid, idx) => {
    // Répartition volontaire sur les 4 zones ACWR pour chaque équipe (6 joueurs par équipe)
    const slotInTeam = idx % 6
    const profile: 'ok' | 'warn' | 'danger' | 'under' =
      slotInTeam === 1
        ? 'danger'
        : slotInTeam === 2
        ? 'warn'
        : slotInTeam === 4
        ? 'under'
        : 'ok'
    const isHooperAlert = slotInTeam === 1

    const recentWindow = 13 // ~7 dernières saisies

    for (let offset = 55; offset >= 0; offset--) {
      const d = addDays(refDate, -offset)
      const dow = new Date(`${d}T12:00:00`).getDay()
      const seed = deterministicHash(`${pid}-${d}`)

      const slot = trainingDays.find(t => t.dow === dow)
      if (slot) {
        let rpe = slot.baseRpe + ((seed % 3) - 1) * 0.5
        let duree = slot.baseMin + ((seed % 5) - 2) * 5

        if (profile === 'danger') {
          if (offset > recentWindow) {
            rpe = Math.max(3, rpe - 1.5)
            duree = Math.max(40, duree - 20)
          } else {
            rpe = Math.min(9.5, rpe + 2)
            duree = duree + 20
          }
        } else if (profile === 'warn') {
          if (offset > recentWindow) {
            rpe = Math.max(3.5, rpe - 1)
            duree = Math.max(45, duree - 10)
          } else {
            rpe = Math.min(9, rpe + 1.5)
            duree = duree + 12
          }
        } else if (profile === 'under') {
          if (offset <= recentWindow) {
            rpe = Math.max(2, rpe - 3)
            duree = Math.max(25, duree - 35)
          }
        }

        rpe = Math.round(Math.max(1, Math.min(10, rpe)) * 2) / 2
        const chargeUA = Math.round(rpe * duree)
        srpe.push({
          id: `demo-srpe-${pid}-${d}`,
          joueurId: pid,
          date: d,
          typeSeance: slot.type,
          rpe,
          dureeMin: duree,
          chargeUA,
          note: 'Simulation démo (rythme fédéral type)',
          isDemo: true
        })
      }

      // Hooper sur les 42 derniers jours (jours d'entraînement et de match)
      if (offset <= 41 && (dow === 2 || dow === 4 || dow === 5 || dow === 0)) {
        const high = isHooperAlert && offset <= 5
        const mod = profile === 'warn' && offset <= 5
        const base = high ? 5 : mod ? 3 : 2
        const sommeil = Math.min(7, Math.max(1, base + (seed % 2)))
        const fatigue = Math.min(7, Math.max(1, base + ((seed >> 2) % 3) - (high ? 0 : 1)))
        const stress = Math.min(7, Math.max(1, (high ? 4 : 2) + ((seed >> 4) % 2)))
        const courbatures = Math.min(7, Math.max(1, base + ((seed >> 6) % 2)))
        const total = sommeil + fatigue + stress + courbatures
        wellness.push({
          id: `demo-well-${pid}-${d}`,
          joueurId: pid,
          date: d,
          sommeil,
          fatigue,
          stress,
          courbatures,
          total,
          note: 'Simulation démo',
          isDemo: true
        })
      }
    }
  })

  return { wellness, srpe }
}

/**
 * Génère un historique réaliste et cohérent (28 jours complets + amorce 7 jours pour stabiliser l'ACWR)
 * pour une recrue créée en mode démo : séances sRPE (Terrain / Physique / Match / Récupération)
 * et bien-être Hooper (Sommeil, Fatigue, Stress, Courbatures) prêts pour le graphique multi-courbes.
 */
export function buildDemoRecruitHistory(
  playerId: string,
  refDate = todayIso()
): { wellness: WellnessEntry[]; srpe: SrpeEntry[] } {
  const srpe: SrpeEntry[] = []
  const wellness: WellnessEntry[] = []

  const schedule: Record<number, { type: TypeSeanceSrpe; baseRpe: number; baseMin: number; note: string }> = {
    2: { type: 'Terrain', baseRpe: 6.5, baseMin: 80, note: 'Entraînement collectif terrain' },
    4: { type: 'Terrain', baseRpe: 7, baseMin: 75, note: 'Opposition dirigée & conquête' },
    5: { type: 'Physique terrain', baseRpe: 5.5, baseMin: 55, note: 'Vitesse & mise en place' },
    0: { type: 'Match', baseRpe: 8, baseMin: 75, note: 'Match de championnat' }
  }

  // 35 jours (offset 34 → 0) : 7 jours d'amorce + 28 jours affichés complets avec ACWR, monotonie et contrainte continus
  for (let offset = 34; offset >= 0; offset--) {
    const d = addDays(refDate, -offset)
    const dow = new Date(`${d}T12:00:00`).getDay()
    const seed = deterministicHash(`recruit-${playerId}-${d}`)
    const weekFactor = offset <= 6 ? 1.06 : offset <= 13 ? 1.0 : offset <= 20 ? 0.96 : 1.02

    const slot =
      schedule[dow] ??
      (dow === 1 && offset % 14 < 7
        ? { type: 'Récupération' as TypeSeanceSrpe, baseRpe: 3, baseMin: 40, note: 'Récupération active post-match' }
        : offset === 0
        ? { type: 'Terrain' as TypeSeanceSrpe, baseRpe: 6.5, baseMin: 70, note: 'Séance terrain du jour' }
        : null)

    if (slot) {
      const rpeJitter = ((seed % 3) - 1) * 0.5
      const minJitter = ((seed % 5) - 2) * 5
      const rpe = Math.round(Math.max(2, Math.min(9.5, (slot.baseRpe + rpeJitter) * weekFactor)) * 2) / 2
      const dureeMin = Math.max(30, Math.min(100, slot.baseMin + minJitter))
      const chargeUA = Math.round(rpe * dureeMin)
      srpe.push({
        id: `demo-recruit-srpe-${playerId}-${d}`,
        joueurId: playerId,
        date: d,
        typeSeance: slot.type,
        rpe,
        dureeMin,
        chargeUA,
        note: slot.note,
        isDemo: true
      })
    }

    // Indice de Hooper cohérent sur les 28 derniers jours (5 jours / semaine + aujourd'hui)
    if (offset <= 27 && (dow === 0 || dow === 1 || dow === 2 || dow === 4 || dow === 5 || offset === 0)) {
      const postMatch = dow === 1
      const preMatch = dow === 5
      const matchDay = dow === 0

      const clamp7 = (v: number) => Math.max(1, Math.min(7, Math.round(v)))
      const j1 = (seed % 3) - 1 // -1, 0, +1
      const j2 = ((seed >> 3) % 3) - 1
      const j3 = ((seed >> 6) % 2) // 0, +1

      const sommeil = clamp7((postMatch ? 3 : matchDay ? 3 : 2) + j1)
      const fatigue = clamp7((postMatch ? 5 : dow === 4 ? 4 : matchDay ? 3 : 2) + j2)
      const stress = clamp7((matchDay ? 4 : preMatch ? 3 : 2) + j3)
      const courbatures = clamp7((postMatch ? 5 : dow === 2 ? 3 : dow === 4 ? 3 : 2) + j1)
      const total = sommeil + fatigue + stress + courbatures

      wellness.push({
        id: `demo-recruit-well-${playerId}-${d}`,
        joueurId: playerId,
        date: d,
        sommeil,
        fatigue,
        stress,
        courbatures,
        total,
        note: 'Suivi bien-être pré-séance',
        isDemo: true
      })
    }
  }

  return { wellness, srpe }
}

export function buildDemoDisciplineCards(): DisciplineCardRecord[] {
  const f3Players = PLAYERS_SEED.filter(p => p.equipePrincipaleId === 'team-f3')
  const f2fPlayers = PLAYERS_SEED.filter(p => p.equipePrincipaleId === 'team-f2f')
  const today = todayIso()
  const out: DisciplineCardRecord[] = []

  if (f3Players[2]) {
    out.push({
      id: 'demo-card-01',
      joueurId: f3Players[2].id,
      equipeId: 'team-f3',
      couleur: 'jaune',
      dateMatch: addDays(today, -14),
      adversaire: 'RC Puilboreau',
      minute: 54,
      motif: 'Fautes répétées (équipe / joueur)',
      statut: 'Enregistré',
      matchsSuspension: null,
      dateFinSuspension: null,
      note: 'Exclusion temporaire 10 min · à surveiller sur le cumul saison.',
      isDemo: true
    })
  }
  if (f3Players[5]) {
    out.push({
      id: 'demo-card-02',
      joueurId: f3Players[5].id,
      equipeId: 'team-f3',
      couleur: 'rouge',
      dateMatch: addDays(today, -7),
      adversaire: 'SC Chinon',
      minute: 68,
      motif: 'Plaquage dangereux / contact tête',
      statut: 'En commission',
      matchsSuspension: 2,
      dateFinSuspension: addDays(today, 21),
      note: 'Dossier discipline en attente de décision de commission régionale FFR.',
      isDemo: true
    })
  }
  if (f2fPlayers[1]) {
    out.push({
      id: 'demo-card-03',
      joueurId: f2fPlayers[1].id,
      equipeId: 'team-f2f',
      couleur: 'jaune',
      dateMatch: addDays(today, -10),
      adversaire: 'Stade Rochelais (F2)',
      minute: 39,
      motif: 'Hors-jeu / Antijeu en zone de marque',
      statut: 'Enregistré',
      matchsSuspension: null,
      dateFinSuspension: null,
      note: '1er carton jaune de la saison.',
      isDemo: true
    })
  }

  return out
}

export function buildDemoTrainingSessions(): TrainingSession[] {
  const today = todayIso()
  return [
    {
      id: 'demo-sess-01',
      titre: 'Séance collective — Conquête & jeu au large',
      date: addDays(today, 1),
      heure: '19:30',
      equipeIds: ['team-f3', 'team-exb'],
      typeSeance: 'Terrain',
      terrain: 'Stade Paul-Rébeilleau',
      dureeMin: 80,
      rpeCible: 6.5,
      chargeEstimeeUA: 520,
      blocs: [
        { id: 'b1', nom: 'Activation & passe courte', categorie: 'Échauffement', dureeMin: 15, rpe: 4 },
        { id: 'b2', nom: 'Touches / mêlées & lancements', categorie: 'Jeu au pied / Conquête', dureeMin: 25, rpe: 6 },
        { id: 'b3', nom: 'Opposition dirigée haute intensité', categorie: 'Collectif', dureeMin: 30, rpe: 8.5 },
        { id: 'b4', nom: 'Mobilité & retour au calme', categorie: 'Retour au calme', dureeMin: 10, rpe: 3 }
      ],
      objectif: 'Stabiliser les lancements en touche et le replacement défensif sur 3 temps de jeu.',
      statut: 'Planifiée',
      isDemo: true
    },
    {
      id: 'demo-sess-02',
      titre: 'Mise en place & vitesse terrain — Mandragores',
      date: addDays(today, 2),
      heure: '19:15',
      equipeIds: ['team-f2f', 'team-fregx'],
      typeSeance: 'Physique terrain',
      terrain: 'Plaine de Jeux des Sablons (Terrain 1)',
      dureeMin: 65,
      rpeCible: 6,
      chargeEstimeeUA: 390,
      blocs: [
        { id: 'b5', nom: 'Échauffement appuis & réactivité', categorie: 'Échauffement', dureeMin: 15, rpe: 4 },
        { id: 'b6', nom: 'Répétitions vitesse 20–40 m', categorie: 'Physique terrain', dureeMin: 20, rpe: 7.5 },
        { id: 'b7', nom: 'Jeu à effectif réduit sur largeur', categorie: 'Collectif', dureeMin: 20, rpe: 7 },
        { id: 'b8', nom: 'Étirements & débriefing', categorie: 'Retour au calme', dureeMin: 10, rpe: 3 }
      ],
      objectif: 'Maintenir la fraîcheur et la vitesse d’exécution avant la journée du week-end.',
      statut: 'Planifiée',
      isDemo: true
    },
    {
      id: 'demo-sess-03',
      titre: 'Récupération active post-match',
      date: addDays(today, -2),
      heure: '19:00',
      equipeIds: ['team-f3', 'team-exb'],
      typeSeance: 'Récupération',
      terrain: 'Plaine de Jeux des Sablons (Terrain 2)',
      dureeMin: 45,
      rpeCible: 3,
      chargeEstimeeUA: 135,
      blocs: [
        { id: 'b9', nom: 'Footing léger & mobilité hanche/cheville', categorie: 'Échauffement', dureeMin: 20, rpe: 2.5 },
        { id: 'b10', nom: 'Jeu de passes sans contact', categorie: 'Technique', dureeMin: 15, rpe: 3.5 },
        { id: 'b11', nom: 'Auto-massages & respiration', categorie: 'Retour au calme', dureeMin: 10, rpe: 2 }
      ],
      objectif: 'Relancer la récupération et contrôler l’indice de Hooper.',
      statut: 'Réalisée',
      isDemo: true
    }
  ]
}

export function buildDemoChat(): {
  channels: ChatChannel[]
  messages: ChatMessage[]
  polls: ChatPoll[]
} {
  const now = Date.now()
  const isoAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString()

  const f3Ids = PLAYERS_SEED.filter(p => p.equipeIds.includes('team-f3')).map(p => p.id)
  const exbIds = PLAYERS_SEED.filter(p => p.equipeIds.includes('team-exb')).map(p => p.id)
  const f2fIds = PLAYERS_SEED.filter(p => p.equipeIds.includes('team-f2f')).map(p => p.id)
  const fregxIds = PLAYERS_SEED.filter(p => p.equipeIds.includes('team-fregx')).map(p => p.id)
  const staffNames = STAFF_SEED.filter(s => s.nomComplet).map(s => s.nomComplet as string)

  const channels: ChatChannel[] = [
    {
      id: 'chat-team-f3',
      nom: 'Fédérale 3 · Groupe Senior',
      kind: 'team',
      equipeId: 'team-f3',
      memberPlayerIds: f3Ids,
      memberStaffNames: staffNames.slice(0, 4),
      lastAt: isoAgo(18),
      isDemo: true
    },
    {
      id: 'chat-staff',
      nom: 'Staff SPR · Coordination',
      kind: 'staff',
      equipeId: null,
      memberPlayerIds: [],
      memberStaffNames: staffNames,
      lastAt: isoAgo(52),
      isDemo: true
    },
    {
      id: 'chat-team-f2f',
      nom: 'Mandragores F2',
      kind: 'team',
      equipeId: 'team-f2f',
      memberPlayerIds: f2fIds,
      memberStaffNames: staffNames.slice(0, 3),
      lastAt: isoAgo(140),
      isDemo: true
    },
    {
      id: 'chat-team-exb',
      nom: 'Excellence B',
      kind: 'team',
      equipeId: 'team-exb',
      memberPlayerIds: exbIds,
      memberStaffNames: staffNames.slice(0, 3),
      lastAt: isoAgo(320),
      isDemo: true
    },
    {
      id: 'chat-team-fregx',
      nom: 'Féminines à X',
      kind: 'team',
      equipeId: 'team-fregx',
      memberPlayerIds: fregxIds,
      memberStaffNames: staffNames.slice(0, 2),
      lastAt: isoAgo(480),
      isDemo: true
    }
  ]

  const messages: ChatMessage[] = [
    {
      id: 'demo-msg-1',
      channelId: 'chat-team-f3',
      authorName: 'Staff SPR',
      authorRole: 'Staff',
      body: 'Rendez-vous demain 19h15 au Stade Paul-Rébeilleau. Pensez aux crampons vissés, le gazon risque d’être souple.',
      createdAt: isoAgo(95),
      reactions: { '👍': ['Staff SPR', 'Capitaine'] },
      isDemo: true
    },
    {
      id: 'demo-msg-2',
      channelId: 'chat-team-f3',
      authorName: 'Staff SPR',
      authorRole: 'Prépa',
      body: 'Pensez à valider votre Hooper + RPE juste après la séance pour suivre la charge avant Puilboreau.',
      createdAt: isoAgo(18),
      isDemo: true
    },
    {
      id: 'demo-msg-3',
      channelId: 'chat-staff',
      authorName: 'Dr Alain Verneau',
      authorRole: 'Médical',
      body: 'Point médical mis à jour dans l’onglet Médical : 2 joueurs en réathlé terrain, protocoles suivis.',
      createdAt: isoAgo(52),
      isDemo: true
    },
    {
      id: 'demo-msg-4',
      channelId: 'chat-team-f2f',
      authorName: 'Staff SPR',
      authorRole: 'Staff',
      body: 'Séance vitesse & jeu à effectif réduit prévue à la Plaine de Jeux des Sablons (Terrain 1).',
      createdAt: isoAgo(140),
      isDemo: true
    }
  ]

  const polls: ChatPoll[] = [
    {
      id: 'demo-poll-1',
      channelId: 'chat-team-f3',
      question: 'Présence entraînement collectif — demain 19h30 (Stade Paul-Rébeilleau)',
      dateEcheance: addDays(todayIso(), 1),
      authorName: 'Staff SPR',
      multiple: false,
      closed: false,
      options: [
        { id: 'opt-1', label: 'Présent', voters: ['Staff SPR', 'Capitaine', 'Vice-capitaine'] },
        { id: 'opt-2', label: 'Absent', voters: [] },
        { id: 'opt-3', label: 'Incertain / Retard', voters: ['Joueur démo'] }
      ],
      createdAt: isoAgo(40),
      isDemo: true
    }
  ]

  return { channels, messages, polls }
}

// Prépare une feuille de match initiale (ex. prochain match Fédérale 3 Poule 14 : 10/01/2027 vs RC Puilboreau)
// Exclut automatiquement les joueurs Indisponibles ou sous Carton Bleu FFR des titulaires/finisseurs initiaux.
export function buildInitialLineups(players: Player[]): MatchLineup[] {
  const nextF3 = COMPETITION_F3.calendrierPhaseRetour[0]
  const blockedDemoIds = new Set<string>([
    ...DEMO_INJURIES.filter(i => !i.closed && i.statut === 'Indisponible').map(i => i.joueurId),
    ...DEMO_CONCUSSIONS.filter(c => !c.closed).map(c => c.joueurId)
  ])
  const f3Players = players.filter(p => p.equipeIds.includes('team-f3') && !blockedDemoIds.has(p.id))
  const avants = f3Players.filter(p => p.ligne === 'Avant')
  const troisQuarts = f3Players.filter(p => p.ligne === 'Trois-quarts')

  const used = new Set<string>()
  const pick = (pool: Player[], keyword?: string): string | null => {
    const match =
      (keyword
        ? pool.find(p => !used.has(p.id) && p.poste.toLowerCase().includes(keyword.toLowerCase()))
        : undefined) ?? pool.find(p => !used.has(p.id))
    if (!match) return null
    used.add(match.id)
    return match.id
  }

  const titF3 = COMPO_SLOTS_XV_TITULAIRES.map(slot => {
    const isAvant = slot.numero <= 8
    const kw =
      slot.numero === 1 || slot.numero === 3
        ? 'pilier'
        : slot.numero === 2
        ? 'talonneur'
        : slot.numero === 4 || slot.numero === 5
        ? '2e'
        : slot.numero <= 8
        ? '3e'
        : slot.numero === 9
        ? 'mêlée'
        : slot.numero === 10
        ? 'ouverture'
        : slot.numero === 12 || slot.numero === 13
        ? 'centre'
        : slot.numero === 15
        ? 'arrière'
        : 'ailier'
    return {
      numero: slot.numero,
      poste: slot.poste,
      joueurId: pick(isAvant ? avants : troisQuarts, kw)
    }
  })

  const finF3 = COMPO_SLOTS_XV_FINISSEURS.map(slot => ({
    numero: slot.numero,
    poste: slot.poste,
    joueurId: pick(slot.numero <= 20 ? avants : troisQuarts)
  }))

  // Feuille type Féminines à X (format 10 joueuses)
  const fxPlayers = players.filter(p => p.equipeIds.includes('team-fregx'))
  const usedX = new Set<string>()
  const titX = COMPO_SLOTS_X_TITULAIRES.map(slot => {
    const p = fxPlayers.find(x => !usedX.has(x.id))
    if (p) usedX.add(p.id)
    return { numero: slot.numero, poste: slot.poste, joueurId: p?.id ?? null }
  })

  return [
    {
      id: `lineup-${nextF3.id}`,
      equipeId: 'team-f3',
      matchId: nextF3.id,
      dateMatch: nextF3.date,
      adversaire: nextF3.adversaire,
      lieu: nextF3.lieu,
      titulaires: titF3,
      finisseurs: finF3,
      tempsDeJeu: Object.fromEntries(titF3.filter(s => s.joueurId).map(s => [s.joueurId!, 80])),
      notes: 'Compo préparatoire J11 · Stade Paul-Rébeilleau (15h15)'
    },
    {
      id: 'lineup-fregx-next',
      equipeId: 'team-fregx',
      matchId: 'fregx-j6',
      dateMatch: '2027-01-17',
      adversaire: 'Prochaine journée Poule 1 NA',
      lieu: 'Domicile',
      titulaires: titX,
      finisseurs: [],
      tempsDeJeu: {},
      notes: 'Format Régionales à X (10 titulaires)'
    }
  ]
}
