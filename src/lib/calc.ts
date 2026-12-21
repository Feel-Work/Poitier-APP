// Moteur de calcul sport-science transparent — Stade Poitevin Rugby (2026-2027)
// Formules strictement alignées sur ./data/spr-seed.json (tests terrain, Carton Bleu FFR, Hooper, sRPE/ACWR).

import { addDays, calcAge, diffDays, todayIso } from '../constants'
import { acwrZone, snapshotFromSorted } from './loadEngine'
import type {
  ConcussionDatesSeuils,
  ConcussionRecord,
  Genre,
  InjuryRecord,
  LigneRugby,
  Player,
  SrpeEntry,
  StatutEffectif,
  TrancheAgeFFR,
  WellnessEntry
} from '../types'
import { PROTOCOLE_CARTON_BLEU, REFERENTIELS_CONDITIONNELS, TESTS_CATALOGUE } from './seed'

// ---------- 1. Statut effectif consolidé (Carton Bleu > Blessure > Base) ----------

export function activeConcussionOf(
  playerId: string,
  concussions: ConcussionRecord[]
): ConcussionRecord | undefined {
  return concussions.find(c => c.joueurId === playerId && !c.closed)
}

export function activeInjuryOf(playerId: string, injuries: InjuryRecord[]): InjuryRecord | undefined {
  return injuries.find(i => i.joueurId === playerId && !i.closed && i.statut !== 'Clôturée')
}

export function effectiveStatusOf(
  player: Player,
  injuries: InjuryRecord[],
  concussions: ConcussionRecord[]
): { statut: StatutEffectif; isDemoStatus: boolean; badge: string | null; motif: string } {
  const cb = activeConcussionOf(player.id, concussions)
  if (cb) {
    return {
      statut: 'Carton Bleu FFR',
      isDemoStatus: cb.isDemo,
      badge: cb.isDemo ? cb.badge || 'SIMULATION DÉMO' : null,
      motif: `Indisponible — Carton Bleu · GRTP Palier ${cb.palierActuel}/6 · retour min. ${cb.datesSeuils.retourMatchMin}`
    }
  }
  const inj = activeInjuryOf(player.id, injuries)
  if (inj) {
    return {
      statut: inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible',
      isDemoStatus: inj.isDemo,
      badge: inj.isDemo ? inj.badge || 'DONNÉE DÉMO' : null,
      motif: `${inj.zoneAnatomique} · ${inj.type}`
    }
  }
  return {
    statut: player.statutMedicalBase,
    isDemoStatus: false,
    badge: null,
    motif: player.motifStatut ?? ''
  }
}

// ---------- 2. Protocole Carton Bleu FFR (2026-2027) ----------

/** Déduit la tranche d'âge FFR depuis dateNaissance à la date de l'incident (sinon ≥ 19 ans par défaut). */
export function inferTrancheAgeFFR(
  dateNaissance: string | null | undefined,
  dateIncident = todayIso()
): { trancheAge: TrancheAgeFFR; age: number | null; isDeduced: boolean } {
  const age = calcAge(dateNaissance, dateIncident)
  if (age === null) {
    return { trancheAge: 'adulte_19_plus', age: null, isDeduced: false }
  }
  return {
    trancheAge: age < 19 ? 'jeune_moins_19' : 'adulte_19_plus',
    age,
    isDeduced: true
  }
}

/** Compte les commotions du joueur sur 12 mois glissants (365 jours) avant une nouvelle déclaration. */
export function suggestedRecidiveNumero(
  playerId: string,
  dateIncident: string,
  concussions: ConcussionRecord[]
): number {
  const prior = concussions.filter(c => {
    if (c.joueurId !== playerId) return false
    const delta = diffDays(c.dateIncident, dateIncident)
    return delta >= 0 && delta <= 365
  })
  return Math.min(3, prior.length + 1)
}

export function computeConcussionThresholds(
  dateIncident: string,
  trancheAge: TrancheAgeFFR,
  recidiveNumero: number
): ConcussionDatesSeuils {
  const tranche = PROTOCOLE_CARTON_BLEU.tranchesAge[trancheAge]
  const rec2 = PROTOCOLE_CARTON_BLEU.recidives12Mois.find(r => r.numero === 2)
  const rec3 = PROTOCOLE_CARTON_BLEU.recidives12Mois.find(r => r.numero === 3)

  let retourJours = tranche.retourMatchJours
  let retourMaxJours: number | null = null

  if (recidiveNumero === 2) {
    const min2 = rec2 && 'arretMinJours' in rec2 && typeof rec2.arretMinJours === 'number' ? rec2.arretMinJours : 42
    retourJours = Math.max(retourJours, min2)
  } else if (recidiveNumero >= 3) {
    const min3 = rec3 && 'arretMinJours' in rec3 && typeof rec3.arretMinJours === 'number' ? rec3.arretMinJours : 90
    const max3 = rec3 && 'arretMaxJours' in rec3 && typeof rec3.arretMaxJours === 'number' ? rec3.arretMaxJours : 180
    retourJours = Math.max(retourJours, min3)
    retourMaxJours = max3
  }

  return {
    sansContactMin: addDays(dateIncident, tranche.sansContactJours),
    contactMin: addDays(dateIncident, tranche.contactJours),
    retourMatchMin: addDays(dateIncident, retourJours),
    retourMatchMax: retourMaxJours ? addDays(dateIncident, retourMaxJours) : null
  }
}

/** Vérifie si un palier GRTP (1..6) peut être validé dans la checklist interactive. */
export function canValidateGrtpPalier(
  c: ConcussionRecord,
  palier: number,
  refDate = todayIso()
): { allowed: boolean; reason: string | null } {
  if (c.closed) {
    return { allowed: false, reason: 'Protocole déjà clôturé.' }
  }
  // Vérifie que tous les paliers précédents sont validés
  for (let prev = 1; prev < palier; prev++) {
    if (!c.paliersValides.includes(prev)) {
      return { allowed: false, reason: `Validez d’abord le palier P${prev} (24–48 h sans symptôme).` }
    }
  }
  if (palier === 4 && refDate < c.datesSeuils.sansContactMin) {
    return {
      allowed: false,
      reason: `Palier 4 (sans contact) verrouillé jusqu’au ${c.datesSeuils.sansContactMin} (J+4).`
    }
  }
  if (palier === 5) {
    if (!c.certificatMedicalRecu) {
      return {
        allowed: false,
        reason: 'Certificat médical reçu obligatoire avant le palier 5 (contact).'
      }
    }
    if (refDate < c.datesSeuils.contactMin) {
      return {
        allowed: false,
        reason: `Palier 5 (contact) verrouillé jusqu’au ${c.datesSeuils.contactMin} (${
          c.trancheAge === 'jeune_moins_19' ? 'J+18 < 19 ans' : 'J+11 ≥ 19 ans'
        }).`
      }
    }
  }
  if (palier === 6) {
    if (!c.certificatMedicalRecu) {
      return { allowed: false, reason: 'Certificat médical reçu obligatoire.' }
    }
    if (c.recidiveNumero >= 3 && !c.avisNeurologueRecu) {
      return { allowed: false, reason: 'Avis neurologue obligatoire (3e+ commotion sur 12 mois).' }
    }
    if (!c.validationCommissionRegionale) {
      return {
        allowed: false,
        reason: 'Validation de la commission médicale régionale FFR requise avant le retour compétition.'
      }
    }
    if (refDate < c.datesSeuils.retourMatchMin) {
      return {
        allowed: false,
        reason: `Palier 6 (compétition) verrouillé jusqu’au ${c.datesSeuils.retourMatchMin}.`
      }
    }
  }
  return { allowed: true, reason: null }
}

/** Contrôle strict avant levée du blocage Carton Bleu FFR : impossible sans toutes les validations. */
export function canLiftConcussionLock(
  c: ConcussionRecord,
  refDate = todayIso()
): { canLift: boolean; blockers: string[] } {
  if (c.closed) return { canLift: false, blockers: ['Protocole déjà clôturé.'] }
  const blockers: string[] = []
  const missingPaliers = [1, 2, 3, 4, 5].filter(p => !c.paliersValides.includes(p))
  if (missingPaliers.length > 0) {
    blockers.push(`Paliers GRTP à valider : ${missingPaliers.map(p => `P${p}`).join(', ')}`)
  }
  if (!c.certificatMedicalRecu) {
    blockers.push('Certificat médical reçu requis')
  }
  if (c.recidiveNumero >= 3 && !c.avisNeurologueRecu) {
    blockers.push('Avis neurologue obligatoire (3e+ commotion en 12 mois)')
  }
  if (!c.validationCommissionRegionale) {
    blockers.push('Validation commission médicale régionale FFR requise')
  }
  if (refDate < c.datesSeuils.retourMatchMin) {
    blockers.push(`Arrêt réglementaire minimum jusqu’au ${c.datesSeuils.retourMatchMin}`)
  }
  return { canLift: blockers.length === 0, blockers }
}

export function concussionStageLock(
  c: ConcussionRecord,
  refDate = todayIso()
): { canAdvance: boolean; reason: string | null } {
  if (c.closed) {
    return { canAdvance: false, reason: 'Protocole clôturé et validé par la commission FFR.' }
  }
  const nextPalier = [1, 2, 3, 4, 5, 6].find(p => !c.paliersValides.includes(p))
  if (!nextPalier) {
    const lift = canLiftConcussionLock(c, refDate)
    return { canAdvance: lift.canLift, reason: lift.blockers[0] ?? null }
  }
  const check = canValidateGrtpPalier(c, nextPalier, refDate)
  return { canAdvance: check.allowed, reason: check.reason }
}

// ---------- 3. Calculs & Barèmes Tests physiques terrain (6 tests uniquement) ----------

export function compareMetric(
  prev: number | null | undefined,
  curr: number | null | undefined,
  meilleurSi: 'plus_bas' | 'plus_haut',
  unit: string,
  decimals = 2
): { delta: number; label: string; improved: boolean; tone: 'ok' | 'warn' | 'muted' } | null {
  if (prev === null || prev === undefined || curr === null || curr === undefined) return null
  const factor = Math.pow(10, decimals)
  const delta = Math.round((curr - prev) * factor) / factor
  if (delta === 0) {
    return { delta: 0, label: `= 0 ${unit}`, improved: false, tone: 'muted' }
  }
  const improved = meilleurSi === 'plus_bas' ? delta < 0 : delta > 0
  const formatted = `${delta > 0 ? '+' : ''}${delta.toLocaleString('fr-FR', {
    maximumFractionDigits: decimals
  })} ${unit}`
  return {
    delta,
    label: formatted,
    improved,
    tone: improved ? 'ok' : 'warn'
  }
}

export interface BroncoBenchmarks {
  clubHommes: { Avant: string; 'Trois-quarts': string }
  litteratureHommes: { Avant: string; 'Trois-quarts': string }
  litteratureFemmes: { Avant: string; 'Trois-quarts': string }
}

export function getBroncoBenchmarks(): BroncoBenchmarks {
  const item = TESTS_CATALOGUE.find(t => t.id === 'bronco-1200')
  const rep = item?.reperes as BroncoBenchmarks | null
  return (
    rep ?? {
      clubHommes: { Avant: '5:15–5:45', 'Trois-quarts': '4:45–5:15' },
      litteratureHommes: { Avant: '5:21', 'Trois-quarts': '4:57' },
      litteratureFemmes: { Avant: '6:38', 'Trois-quarts': '5:52' }
    }
  )
}

export function broncoTargetFor(genre: Genre, ligne: LigneRugby): string {
  const b = getBroncoBenchmarks()
  if (genre === 'F') {
    return `Femmes ${ligne} : ${b.litteratureFemmes[ligne]}`
  }
  return `Hommes ${ligne} : club ${b.clubHommes[ligne]} (litt. ${b.litteratureHommes[ligne]})`
}

export function sprint10mTargetFor(ligne: LigneRugby): string {
  const item = TESTS_CATALOGUE.find(t => t.id === 'sprints-10-20-40')
  const rep = item?.reperes as { subElite10m?: { Avant: string; 'Trois-quarts': string } } | null
  const val = rep?.subElite10m?.[ligne] ?? (ligne === 'Avant' ? '1,78 ± 0,07 s' : '1,68 ± 0,06 s')
  return `${ligne} : ${val}`
}

export function formatBronco(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return '—'
  const total = Math.round(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

const BRONCO_STRICT_RE = /^(\d{1,2}):([0-5]\d)$/

export function isValidBroncoFormat(raw: string): boolean {
  return BRONCO_STRICT_RE.test(raw.trim())
}

/**
 * Parse strict au format temps `m:ss` (ex. `5:00`, `4:45`, `10:15`).
 * Rejette toute valeur incomplète (`5`, `5:`, `5:0`) ou hors bornes (`5:65`).
 */
export function parseBroncoInput(raw: string): number | null {
  const clean = raw.trim()
  const match = BRONCO_STRICT_RE.exec(clean)
  if (!match) return null
  const m = Number(match[1])
  const s = Number(match[2])
  const totalSec = m * 60 + s
  // Temps Bronco 1 200 m réaliste (> 25 s afin que MAS = 1200 / (t - 20.3) soit strictement > 0)
  if (!Number.isFinite(totalSec) || totalSec <= 25) return null
  return totalSec
}

/** MAS (m/s) = 1200 / (temps_s - 20.3) */
export function calcBroncoMas(seconds: number | null | undefined): { ms: number; kmh: number } | null {
  if (!seconds || seconds <= 25) return null
  const ms = 1200 / (seconds - 20.3)
  if (!Number.isFinite(ms) || ms <= 0) return null
  return {
    ms: Math.round(ms * 100) / 100,
    kmh: Math.round(ms * 3.6 * 100) / 100
  }
}

/** Sprint Momentum (kg·m/s) = poidsKg * (10 / temps10mS) — uniquement si poids renseigné */
export function calcSprintMomentum(poidsKg: number | null | undefined, t10mS: number | null | undefined): number | null {
  if (!poidsKg || !t10mS || t10mS <= 0) return null
  return Math.round(poidsKg * (10 / t10mS) * 10) / 10
}

/** Asymétrie 505 (%) = |gauche - droite| / max(gauche, droite) * 100 */
export function calcAsymetrie505(gaucheS: number | null | undefined, droiteS: number | null | undefined): number | null {
  if (!gaucheS || !droiteS || Math.max(gaucheS, droiteS) <= 0) return null
  return Math.round((Math.abs(gaucheS - droiteS) / Math.max(gaucheS, droiteS)) * 10000) / 100
}

// ---------- 4. Wellness Hooper (4 items 1–7) & sRPE / ACWR (7j / 28j) ----------

export interface HooperStatus {
  total: number
  isAlert: boolean
  reason: string | null
  tone: 'ok' | 'warn' | 'bad'
}

export function evaluateHooper(entry: Pick<WellnessEntry, 'sommeil' | 'fatigue' | 'stress' | 'courbatures'>): HooperStatus {
  const total = entry.sommeil + entry.fatigue + entry.stress + entry.courbatures
  const cfg = REFERENTIELS_CONDITIONNELS.hooper.alerte
  const highItems: string[] = []
  if (entry.sommeil >= cfg.itemIsolMin) highItems.push(`Sommeil ${entry.sommeil}/7`)
  if (entry.fatigue >= cfg.itemIsolMin) highItems.push(`Fatigue ${entry.fatigue}/7`)
  if (entry.stress >= cfg.itemIsolMin) highItems.push(`Stress ${entry.stress}/7`)
  if (entry.courbatures >= cfg.itemIsolMin) highItems.push(`Courbatures ${entry.courbatures}/7`)

  if (total >= cfg.totalMin || highItems.length > 0) {
    const reasons: string[] = []
    if (total >= cfg.totalMin) reasons.push(`Total ${total}/28 (≥ ${cfg.totalMin})`)
    if (highItems.length) reasons.push(highItems.join(', '))
    return { total, isAlert: true, reason: reasons.join(' · '), tone: 'bad' }
  }
  if (total >= 14) {
    return { total, isAlert: false, reason: 'Vigilance modérée', tone: 'warn' }
  }
  return { total, isAlert: false, reason: null, tone: 'ok' }
}

export type AcwrZoneCode = 'sous_charge' | 'optimal' | 'vigilance' | 'sur_risque' | 'insuffisant'

export interface PlayerLoadSummary {
  charge7j: number
  moyenneAigue7j: number
  moyenneChronique28j: number
  acwr: number | null
  monotony: number | null
  strain: number
  zone: AcwrZoneCode
  zoneLabel: string
  tone: 'ok' | 'warn' | 'bad' | 'muted'
  nbSeances28j: number
  derniereSeance: SrpeEntry | null
  dernierHooper: WellnessEntry | null
  hooperEval: HooperStatus | null
  isDemo: boolean
}

export function computePlayerLoad(
  playerId: string,
  srpeList: SrpeEntry[],
  wellnessList: WellnessEntry[],
  refDate?: string
): PlayerLoadSummary {
  const pSrpe = srpeList
    .filter(e => e.joueurId === playerId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const pWell = wellnessList
    .filter(e => e.joueurId === playerId)
    .sort((a, b) => a.date.localeCompare(b.date))

  const latestDate =
    refDate ??
    pSrpe[pSrpe.length - 1]?.date ??
    pWell[pWell.length - 1]?.date ??
    todayIso()

  const snap = snapshotFromSorted(pSrpe, latestDate)
  const charge7j = Math.round(snap.week)
  const moyenneAigue7j = Math.round(snap.acute)
  const moyenneChronique28j = Math.round(snap.chronic)
  const acwr = snap.acwr !== null ? Math.round(snap.acwr * 100) / 100 : null

  const z = acwrZone(snap.acwr)
  let zone: AcwrZoneCode = 'insuffisant'
  let zoneLabel = 'Données insuffisantes'
  let tone: PlayerLoadSummary['tone'] = 'muted'

  if (z === 'under') {
    zone = 'sous_charge'
    zoneLabel = 'Sous-charge (< 0,8)'
    tone = 'warn'
  } else if (z === 'ok') {
    zone = 'optimal'
    zoneLabel = 'Zone optimale (0,8–1,3)'
    tone = 'ok'
  } else if (z === 'warn') {
    zone = 'vigilance'
    zoneLabel = 'Vigilance (1,3–1,5)'
    tone = 'warn'
  } else if (z === 'danger') {
    zone = 'sur_risque'
    zoneLabel = 'Risque élevé (≥ 1,5)'
    tone = 'bad'
  }

  const dernierHooper = pWell.length ? pWell[pWell.length - 1] : null
  const hooperEval = dernierHooper ? evaluateHooper(dernierHooper) : null
  const recentSrpe = pSrpe.filter(e => {
    const delta = diffDays(e.date, latestDate)
    return delta >= 0 && delta <= 35
  })
  const isDemo =
    (recentSrpe.length > 0 && recentSrpe.every(e => e.isDemo)) ||
    (recentSrpe.length === 0 && !!dernierHooper?.isDemo)

  return {
    charge7j,
    moyenneAigue7j,
    moyenneChronique28j,
    acwr,
    monotony: snap.monotony,
    strain: Math.round(snap.strain),
    zone,
    zoneLabel,
    tone,
    nbSeances28j: snap.n,
    derniereSeance: snap.last,
    dernierHooper,
    hooperEval,
    isDemo
  }
}
