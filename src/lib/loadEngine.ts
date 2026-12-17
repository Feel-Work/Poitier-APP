// Moteur de charge interne — Stade Poitevin Rugby (2026-2027)
// Charge de Foster = RPE (0–10) × durée (min) en UA.
// Charge aiguë = moyenne des 7 dernières saisies · Chronique = moyenne des 28 dernières saisies (fenêtre 35 j).
// ACWR = aiguë / chronique · Monotonie = moyenne / écart-type (7 saisies) · Contrainte = somme 7 saisies × monotonie.

import { addDays, todayIso } from '../constants'
import type { SrpeEntry } from '../types'

export const fosterUA = (e: Pick<SrpeEntry, 'rpe' | 'dureeMin'>): number =>
  Math.round(e.rpe * e.dureeMin * 10) / 10

/** Arrondi bancaire (au pair le plus proche en cas d'égalité exacte). */
export function pyRound(x: number, nd: number): number {
  const exact = x.toFixed(nd + 24)
  const dot = exact.indexOf('.')
  const rest = dot >= 0 ? exact.slice(dot + 1 + nd) : ''
  if (/^50*$/.test(rest)) {
    const f = 10 ** nd
    const v = Math.trunc(x * f)
    return (v % 2 === 0 ? v : v + Math.sign(x)) / f
  }
  return Number(x.toFixed(nd))
}

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length

const sampleStd = (a: number[]) => {
  const m = mean(a)
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1))
}

export function playerSrpeSorted(entries: SrpeEntry[], playerId: string): SrpeEntry[] {
  return entries
    .filter(e => e.joueurId === playerId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

export interface LoadSnapshot {
  n: number
  acute: number
  chronic: number
  acwr: number | null
  monotony: number | null
  strain: number
  week: number
  last: SrpeEntry | null
}

/** Instantané d'un joueur calculé à partir de ses saisies triées, vu depuis la date `refDate`. */
export function snapshotFromSorted(sorted: SrpeEntry[], refDate: string): LoadSnapshot {
  const since = addDays(refDate, -35)
  const upTo = sorted.filter(e => e.date <= refDate)
  const rows = upTo.filter(e => e.date >= since).map(fosterUA)
  const last = upTo.length ? upTo[upTo.length - 1] : null

  if (!rows.length) {
    return { n: 0, acute: 0, chronic: 0, acwr: null, monotony: null, strain: 0, week: 0, last }
  }

  const t7 = rows.slice(-7)
  const t28 = rows.slice(-28)
  const acute = pyRound(mean(t7), 1)
  const chronic = pyRound(mean(t28), 1)
  // Minimum 7 saisies sur la fenêtre 35 j pour un ratio ACWR significatif
  const acwr = chronic === 0 || rows.length < 7 ? null : pyRound(acute / chronic, 3)

  let monotony: number | null = null
  if (t7.length >= 2) {
    const s = sampleStd(t7)
    monotony = s === 0 ? null : pyRound(mean(t7) / s, 3)
  }

  const week = Math.round(t7.reduce((s, x) => s + x, 0))
  const strain = monotony === null ? 0 : pyRound(week * monotony, 1)

  return { n: rows.length, acute, chronic, acwr, monotony, strain, week, last }
}

export function computeSnapshot(
  entries: SrpeEntry[],
  playerId: string,
  refDate = todayIso()
): LoadSnapshot {
  return snapshotFromSorted(playerSrpeSorted(entries, playerId), refDate)
}

/** Courbes glissantes saisie par saisie (pour la heatmap 14 jours). */
export function computeRolling(entries: SrpeEntry[], playerId: string) {
  const rows = playerSrpeSorted(entries, playerId)
  const loads = rows.map(fosterUA)
  return rows.map((entry, i) => {
    const a = loads.slice(Math.max(0, i - 6), i + 1)
    const c = loads.slice(Math.max(0, i - 27), i + 1)
    const acute = pyRound(mean(a), 1)
    const chronic = i + 1 >= 7 ? pyRound(mean(c), 1) : null
    return {
      entry,
      load: loads[i],
      acute,
      chronic,
      acwr: chronic ? pyRound(acute / chronic, 3) : null
    }
  })
}

export type AcwrZone = 'unknown' | 'under' | 'ok' | 'warn' | 'danger'

export const ZONE_LABEL: Record<AcwrZone, string> = {
  unknown: 'Données insuffisantes',
  under: 'Sous-charge',
  ok: 'Zone optimale',
  warn: 'Vigilance',
  danger: 'Risque élevé'
}

export const ZONE_COLOR: Record<AcwrZone, string> = {
  unknown: 'var(--text-muted)',
  under: 'var(--under)',
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  danger: 'var(--bad)'
}

export function acwrZone(r: number | null): AcwrZone {
  if (r === null) return 'unknown'
  if (r < 0.8) return 'under'
  if (r < 1.3) return 'ok'
  if (r < 1.5) return 'warn'
  return 'danger'
}

export function monotonyZone(m: number | null): AcwrZone {
  if (m === null) return 'unknown'
  if (m < 1.5) return 'ok'
  if (m < 2.0) return 'warn'
  return 'danger'
}

export function strainZone(s: number): AcwrZone {
  if (s < 3000) return 'ok'
  if (s < 6000) return 'warn'
  return 'danger'
}

export function fmtDec(x: number | null, nd = 2): string {
  if (x === null || !Number.isFinite(x)) return '—'
  return x.toLocaleString('fr-FR', { minimumFractionDigits: nd, maximumFractionDigits: nd })
}

export function rpeColorVar(rpe: number): string {
  const clamped = Math.max(0, Math.min(10, Math.round(rpe)))
  return `var(--rpe-${clamped})`
}

// ---------- Option « Jours sans saisie à 0 » (en mémoire uniquement) ----------

export const ZERO_PREFIX = 'zero:'
export const isZeroDay = (e: SrpeEntry): boolean => e.id.startsWith(ZERO_PREFIX)

/**
 * Ajoute une saisie fictive à 0 (RPE 0, 0 min) pour chaque jour sans sRPE d'un joueur suivi
 * (un joueur ayant au moins une vraie saisie dans les 35 jours précédents).
 * Rien n'est jamais enregistré en base.
 */
export function withZeroDays(entries: SrpeEntry[], from: string, refDate: string): SrpeEntry[] {
  const byPlayer = new Map<string, SrpeEntry[]>()
  for (const e of entries) {
    if (e.date > refDate) continue
    const list = byPlayer.get(e.joueurId)
    if (list) list.push(e)
    else byPlayer.set(e.joueurId, [e])
  }

  const out = [...entries]
  byPlayer.forEach((rows, joueurId) => {
    rows.sort((a, b) => a.date.localeCompare(b.date))
    const hasDate = new Set(rows.map(e => e.date))
    let k = 0
    let last: SrpeEntry | null = null
    const start = rows[0].date > from ? rows[0].date : from

    for (let d = start; d <= refDate; d = addDays(d, 1)) {
      while (k < rows.length && rows[k].date < d) {
        last = rows[k++]
      }
      if (hasDate.has(d)) continue
      if (!last || last.date < addDays(d, -35)) continue
      out.push({
        id: `${ZERO_PREFIX}${joueurId}:${d}`,
        joueurId,
        date: d,
        typeSeance: 'Récupération',
        rpe: 0,
        dureeMin: 0,
        chargeUA: 0,
        isDemo: last.isDemo
      })
    }
  })

  return out
}
