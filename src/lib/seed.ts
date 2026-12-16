// Chargement typé de ./data/spr-seed.json + génération transparente de séries démo Hooper & sRPE
// Toutes les données simulées portent isDemo: true et un badge explicite.

import rawSeed from '../../data/spr-seed.json'
import { addDays, COMPO_SLOTS_X_TITULAIRES, COMPO_SLOTS_XV_FINISSEURS, COMPO_SLOTS_XV_TITULAIRES } from '../constants'
import type {
  ClassementRow,
  ConcussionRecord,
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
  phase: b.statut === 'Indisponible' ? 'Réhab' : 'Reprise',
  dateDebut: b.dateDebut,
  dateRetourEstimee: b.dateRetourEstimee,
  statut: b.statut as InjuryRecord['statut'],
  referentMedical: b.referentMedical,
  note: b.note,
  isDemo: true,
  badge: b.badge,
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
  badge: c.badge,
  closed: false
}))

export const DEMO_CAMPAIGNS: TestCampaign[] = rawSeed.demoData.campagnesTests.map(c => ({
  id: c.id,
  nom: c.nom,
  date: c.date,
  equipeId: null,
  isDemo: true,
  badge: c.badge
}))

export const DEMO_TEST_RESULTS: TestResult[] = rawSeed.demoData.resultatsTests.map(r => ({
  id: r.id,
  campagneId: r.campagneId,
  joueurId: r.joueurId,
  date: r.date,
  isDemo: true,
  badge: r.badge,
  mesures: r.mesures
}))

// Génère des séries démo déterministes (isDemo: true) de Hooper et sRPE sur 28 jours jusqu'au 2026-12-13
// pour illustrer le module Charge & Wellness sans jamais les présenter comme des mesures réelles.
function deterministicHash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export function buildDemoWellnessAndSrpe(): { wellness: WellnessEntry[]; srpe: SrpeEntry[] } {
  const refDate = rawSeed.meta.dateReferenceSportive // 2026-12-13
  // Sélectionne 16 joueurs répartis sur les 4 équipes actives (dont 2 profils en vigilance/alerte)
  const sampleIds: string[] = []
  for (const eq of EQUIPES_SEED) {
    const teamPlayers = PLAYERS_SEED.filter(p => p.equipePrincipaleId === eq.id).slice(0, 4)
    for (const p of teamPlayers) sampleIds.push(p.id)
  }

  const wellness: WellnessEntry[] = []
  const srpe: SrpeEntry[] = []

  // Rythme type rugby amateur/fédéral : mardi terrain, jeudi terrain, dimanche match, mercredi récup légère
  const trainingDays = [
    { dow: 2, type: 'Terrain' as TypeSeanceSrpe, baseRpe: 6, baseMin: 80 },
    { dow: 4, type: 'Terrain' as TypeSeanceSrpe, baseRpe: 5.5, baseMin: 75 },
    { dow: 0, type: 'Match' as TypeSeanceSrpe, baseRpe: 8, baseMin: 75 }
  ]

  sampleIds.forEach((pid, idx) => {
    const isHighLoad = idx === 1 || idx === 6
    const isUnderLoad = idx === 4 || idx === 11
    const isHooperAlert = idx === 1 || idx === 9

    for (let offset = 27; offset >= 0; offset--) {
      const d = addDays(refDate, -offset)
      const dow = new Date(`${d}T12:00:00`).getDay()
      const seed = deterministicHash(`${pid}-${d}`)

      // sRPE sur les jours de séance / match
      const slot = trainingDays.find(t => t.dow === dow)
      if (slot) {
        let rpe = slot.baseRpe + ((seed % 3) - 1) * 0.5
        let duree = slot.baseMin + ((seed % 5) - 2) * 5
        if (isHighLoad && offset <= 6) {
          rpe = Math.min(9.5, rpe + 1.5)
          duree += 15
        } else if (isUnderLoad && offset <= 6) {
          rpe = Math.max(2.5, rpe - 2)
          duree = Math.max(30, duree - 25)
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

      // Hooper sur les 7 derniers jours (mardi, jeudi, samedi, dimanche)
      if (offset <= 6 && (dow === 2 || dow === 4 || dow === 6 || dow === 0)) {
        const base = isHooperAlert && offset <= 1 ? 5 : 2
        const sommeil = Math.min(7, Math.max(1, base + (seed % 2)))
        const fatigue = Math.min(7, Math.max(1, base + ((seed >> 2) % 3) - (isHooperAlert && offset <= 1 ? 0 : 1)))
        const stress = Math.min(7, Math.max(1, (isHooperAlert && offset <= 1 ? 4 : 2) + ((seed >> 4) % 2)))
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
