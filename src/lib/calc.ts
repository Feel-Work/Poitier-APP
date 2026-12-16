// Moteur de calcul sport-science transparent — Stade Poitevin Rugby (2026-2027)
// Formules strictement alignées sur ./data/spr-seed.json (tests terrain, Carton Bleu FFR, Hooper, sRPE/ACWR).

import { addDays, diffDays, todayIso } from '../constants'
import type {
  ConcussionDatesSeuils,
  ConcussionRecord,
  InjuryRecord,
  Player,
  SrpeEntry,
  StatutEffectif,
  TrancheAgeFFR,
  WellnessEntry
} from '../types'
import { PROTOCOLE_CARTON_BLEU, REFERENTIELS_CONDITIONNELS } from './seed'

// ---------- 1. Statut effectif consolidé (Carton Bleu > Blessure > Base) ----------

export function activeConcussionOf(
  playerId: string,
  concussions: ConcussionRecord[]
): ConcussionRecord | undefined {
  return concussions.find(c => c.joueurId === playerId && !c.closed && c.palierActuel <= 6 && !c.validationCommissionRegionale)
}

export function activeInjuryOf(playerId: string, injuries: InjuryRecord[]): InjuryRecord | undefined {
  return injuries.find(i => i.joueurId === playerId && !i.closed && i.statut !== 'Clôturée')
}

export function effectiveStatusOf(
  player: Player,
  injuries: InjuryRecord[],
  concussions: ConcussionRecord[]
): { statut: StatutEffectif; isDemoStatus: boolean; motif: string } {
  const cb = activeConcussionOf(player.id, concussions)
  if (cb) {
    return {
      statut: 'Carton Bleu FFR',
      isDemoStatus: cb.isDemo,
      motif: `GRTP Palier ${cb.palierActuel}/6 · retour min. ${cb.datesSeuils.retourMatchMin}`
    }
  }
  const inj = activeInjuryOf(player.id, injuries)
  if (inj) {
    return {
      statut: inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible',
      isDemoStatus: inj.isDemo,
      motif: `${inj.zoneAnatomique} · ${inj.type}`
    }
  }
  return {
    statut: player.statutMedicalBase,
    isDemoStatus: false,
    motif: player.motifStatut ?? ''
  }
}

// ---------- 2. Protocole Carton Bleu FFR (2026-2027) ----------

export function computeConcussionThresholds(
  dateIncident: string,
  trancheAge: TrancheAgeFFR,
  recidiveNumero: number
): ConcussionDatesSeuils {
  const tranche = PROTOCOLE_CARTON_BLEU.tranchesAge[trancheAge]
  let retourJours = tranche.retourMatchJours
  if (recidiveNumero === 2) retourJours = Math.max(retourJours, 42)
  if (recidiveNumero >= 3) retourJours = Math.max(retourJours, 90)
  return {
    sansContactMin: addDays(dateIncident, tranche.sansContactJours),
    contactMin: addDays(dateIncident, tranche.contactJours),
    retourMatchMin: addDays(dateIncident, retourJours)
  }
}

export function concussionStageLock(
  c: ConcussionRecord,
  refDate = todayIso()
): { canAdvance: boolean; reason: string | null } {
  if (c.closed || c.validationCommissionRegionale) {
    return { canAdvance: false, reason: 'Protocole clôturé et validé par la commission FFR.' }
  }
  const nextPalier = c.palierActuel + 1
  if (nextPalier > 6) {
    if (!c.certificatMedicalRecu) {
      return { canAdvance: false, reason: 'Certificat médical obligatoire avant clôture.' }
    }
    if (c.recidiveNumero >= 3 && !c.avisNeurologueRecu) {
      return { canAdvance: false, reason: 'Avis neurologue obligatoire (3e+ commotion en 12 mois).' }
    }
    if (refDate < c.datesSeuils.retourMatchMin) {
      return {
        canAdvance: false,
        reason: `Retour compétition bloqué jusqu'au ${c.datesSeuils.retourMatchMin}.`
      }
    }
    if (!c.validationCommissionRegionale) {
      return {
        canAdvance: false,
        reason: 'Attente de validation par la commission médicale régionale FFR.'
      }
    }
    return { canAdvance: true, reason: null }
  }

  if (nextPalier === 4 && refDate < c.datesSeuils.sansContactMin) {
    return {
      canAdvance: false,
      reason: `Palier 4 (sans contact) accessible à partir du ${c.datesSeuils.sansContactMin} (J+4).`
    }
  }
  if (nextPalier === 5) {
    if (!c.certificatMedicalRecu) {
      return { canAdvance: false, reason: 'Certificat médical obligatoire avant passage au contact (Palier 5).' }
    }
    if (refDate < c.datesSeuils.contactMin) {
      return {
        canAdvance: false,
        reason: `Palier 5 (contact) bloqué jusqu'au ${c.datesSeuils.contactMin}.`
      }
    }
  }
  if (nextPalier === 6) {
    if (!c.certificatMedicalRecu) {
      return { canAdvance: false, reason: 'Certificat médical requis.' }
    }
    if (c.recidiveNumero >= 3 && !c.avisNeurologueRecu) {
      return { canAdvance: false, reason: 'Avis neurologue obligatoire (3e+ commotion en 12 mois).' }
    }
    if (refDate < c.datesSeuils.retourMatchMin) {
      return {
        canAdvance: false,
        reason: `Palier 6 (compétition) bloqué jusqu'au ${c.datesSeuils.retourMatchMin}.`
      }
    }
  }
  return { canAdvance: true, reason: null }
}

// ---------- 3. Calculs Tests physiques terrain (6 tests uniquement) ----------

export function formatBronco(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return '—'
  const total = Math.round(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function parseBroncoInput(raw: string): number | null {
  const clean = raw.trim()
  if (!clean) return null
  if (clean.includes(':')) {
    const [mStr, sStr] = clean.split(':')
    const m = Number(mStr)
    const s = Number(sStr)
    if (!Number.isFinite(m) || !Number.isFinite(s)) return null
    return Math.round(m * 60 + s)
  }
  const n = Number(clean.replace(',', '.'))
  return Number.isFinite(n) && n > 60 ? Math.round(n) : null
}

/** MAS (m/s) = 1200 / (temps_s - 20.3) */
export function calcBroncoMas(seconds: number | null | undefined): { ms: number; kmh: number } | null {
  if (!seconds || seconds <= 25) return null
  const ms = 1200 / (seconds - 20.3)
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
  const pSrpe = srpeList.filter(e => e.joueurId === playerId).sort((a, b) => a.date.localeCompare(b.date))
  const pWell = wellnessList.filter(e => e.joueurId === playerId).sort((a, b) => a.date.localeCompare(b.date))

  const latestDate =
    refDate ??
    pSrpe[pSrpe.length - 1]?.date ??
    pWell[pWell.length - 1]?.date ??
    todayIso()

  const last28 = pSrpe.filter(e => {
    const delta = diffDays(e.date, latestDate)
    return delta >= 0 && delta < 28
  })
  const last7 = last28.filter(e => diffDays(e.date, latestDate) < 7)

  const charge7j = Math.round(last7.reduce((sum, e) => sum + e.chargeUA, 0))
  const charge28j = last28.reduce((sum, e) => sum + e.chargeUA, 0)
  // Fenêtre calendaire 7j vs moyenne hebdomadaire sur 28j (= charge28j / 4)
  const moyenneAigue7j = Math.round(charge7j)
  const moyenneChronique28j = Math.round(charge28j / 4)

  const acwr =
    moyenneChronique28j >= 100 && last28.length >= 3
      ? Math.round((moyenneAigue7j / moyenneChronique28j) * 100) / 100
      : null

  let zone: AcwrZoneCode = 'insuffisant'
  let zoneLabel = 'Données insuffisantes'
  let tone: PlayerLoadSummary['tone'] = 'muted'

  if (acwr !== null) {
    if (acwr < 0.8) {
      zone = 'sous_charge'
      zoneLabel = 'Sous-charge (< 0,8)'
      tone = 'warn'
    } else if (acwr <= 1.3) {
      zone = 'optimal'
      zoneLabel = 'Optimal (0,8–1,3)'
      tone = 'ok'
    } else if (acwr <= 1.5) {
      zone = 'vigilance'
      zoneLabel = 'Vigilance (1,3–1,5)'
      tone = 'warn'
    } else {
      zone = 'sur_risque'
      zoneLabel = 'Sur-risque (> 1,5)'
      tone = 'bad'
    }
  }

  const dernierHooper = pWell.length ? pWell[pWell.length - 1] : null
  const hooperEval = dernierHooper ? evaluateHooper(dernierHooper) : null
  const isDemo =
    (last28.length > 0 && last28.every(e => e.isDemo)) ||
    (last28.length === 0 && !!dernierHooper?.isDemo)

  return {
    charge7j,
    moyenneAigue7j,
    moyenneChronique28j,
    acwr,
    zone,
    zoneLabel,
    tone,
    nbSeances28j: last28.length,
    derniereSeance: pSrpe.length ? pSrpe[pSrpe.length - 1] : null,
    dernierHooper,
    hooperEval,
    isDemo
  }
}
