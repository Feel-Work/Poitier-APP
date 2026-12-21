// Graphique de charge modifiable — Stade Poitevin Rugby (2026-2027)
// Courbes composables : charge du jour, aiguë, chronique, ratio ACWR, RPE, durée,
// monotonie, contrainte, bien-être Hooper (sommeil, fatigue, stress, courbatures)
// + Météo & État du terrain par jour (Poitiers / Stade Paul-Rébeilleau : température, pluie, gazon).

import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, fmtDateShort, todayIso } from '../constants'
import { fmtDec, fosterUA, snapshotFromSorted } from '../lib/loadEngine'
import { fallbackMeteoHistory, fetchPoitiersMeteoHistory } from '../lib/meteo'
import type {
  EtatTerrainGazon,
  InjuryRecord,
  MeteoHistoryDay,
  Player,
  SrpeEntry,
  WellnessEntry
} from '../types'
import { Seg } from './ui'

type SeriesKey =
  | 'load'
  | 'acute'
  | 'chronic'
  | 'acwr'
  | 'rpe'
  | 'duree'
  | 'monotony'
  | 'strain'
  | 'sommeil'
  | 'fatigue'
  | 'stress'
  | 'courbatures'
  | 'temp'
  | 'pluie'

type AxisKind = 'ua' | 'ratio' | 'rpe' | 'strain' | 'min' | 'well' | 'temp' | 'rain'

type SeriesGroup = 'charge' | 'hooper' | 'meteo'

interface SeriesDef {
  k: SeriesKey
  group: SeriesGroup
  label: string
  color: string
  ax: AxisKind
  unit: string
  nd: number
  desc: string
  bar?: boolean
  dash?: string
}

export const LOAD_SERIES: SeriesDef[] = [
  {
    k: 'load',
    group: 'charge',
    label: 'Charge du jour',
    color: 'var(--text-secondary)',
    ax: 'ua',
    unit: 'UA',
    nd: 0,
    bar: true,
    desc: 'RPE × durée, toutes les séances du jour'
  },
  {
    k: 'acute',
    group: 'charge',
    label: 'Aiguë',
    color: 'var(--captain)',
    ax: 'ua',
    unit: 'UA',
    nd: 0,
    desc: 'Moyenne des 7 dernières saisies'
  },
  {
    k: 'chronic',
    group: 'charge',
    label: 'Chronique',
    color: 'var(--under)',
    ax: 'ua',
    unit: 'UA',
    nd: 0,
    desc: 'Moyenne des 28 dernières saisies'
  },
  {
    k: 'acwr',
    group: 'charge',
    label: 'Ratio ACWR',
    color: 'var(--ok)',
    ax: 'ratio',
    unit: '',
    nd: 2,
    desc: 'ACWR : 0,80–1,30 zone optimale, ≥ 1,50 risque élevé'
  },
  {
    k: 'rpe',
    group: 'charge',
    label: 'RPE',
    color: 'var(--warn)',
    ax: 'rpe',
    unit: '/10',
    nd: 1,
    desc: 'Note Borg CR-10 moyenne du jour'
  },
  {
    k: 'duree',
    group: 'charge',
    label: 'Durée',
    color: 'var(--text-secondary)',
    ax: 'min',
    unit: 'min',
    nd: 0,
    dash: '5 4',
    desc: 'Minutes de séance du jour'
  },
  {
    k: 'monotony',
    group: 'charge',
    label: 'Monotonie',
    color: 'var(--blue-ink)',
    ax: 'ratio',
    unit: '',
    nd: 2,
    desc: 'Moyenne / écart-type des 7 dernières saisies (> 2 = peu de variété)'
  },
  {
    k: 'strain',
    group: 'charge',
    label: 'Contrainte',
    color: 'var(--bad)',
    ax: 'strain',
    unit: 'UA',
    nd: 0,
    desc: 'Somme des 7 dernières saisies × monotonie'
  },
  {
    k: 'sommeil',
    group: 'hooper',
    label: 'Sommeil',
    color: 'var(--under)',
    ax: 'well',
    unit: '/7',
    nd: 1,
    dash: '2 3',
    desc: 'Hooper Sommeil (1 = très bon → 7 = très mauvais)'
  },
  {
    k: 'fatigue',
    group: 'hooper',
    label: 'Fatigue',
    color: 'var(--primary)',
    ax: 'well',
    unit: '/7',
    nd: 1,
    dash: '2 3',
    desc: 'Hooper Fatigue (1 = très frais → 7 = épuisé)'
  },
  {
    k: 'stress',
    group: 'hooper',
    label: 'Stress',
    color: 'var(--captain)',
    ax: 'well',
    unit: '/7',
    nd: 1,
    dash: '2 3',
    desc: 'Hooper Stress (1 = serein → 7 = très stressé)'
  },
  {
    k: 'courbatures',
    group: 'hooper',
    label: 'Courbatures',
    color: 'var(--warn)',
    ax: 'well',
    unit: '/7',
    nd: 1,
    dash: '2 3',
    desc: 'Hooper Courbatures (1 = aucune → 7 = intenses)'
  },
  {
    k: 'temp',
    group: 'meteo',
    label: 'Température',
    color: '#F97316',
    ax: 'temp',
    unit: '°C',
    nd: 1,
    dash: '4 3',
    desc: 'Température moyenne quotidienne à Poitiers (°C)'
  },
  {
    k: 'pluie',
    group: 'meteo',
    label: 'Pluie',
    color: 'var(--blue-ink)',
    ax: 'rain',
    unit: 'mm',
    nd: 1,
    desc: 'Précipitations quotidiennes à Poitiers (mm)'
  }
]

const SERIES_GROUPS: { id: SeriesGroup; label: string }[] = [
  { id: 'charge', label: 'Charge' },
  { id: 'hooper', label: 'Bien-être / Hooper' },
  { id: 'meteo', label: 'Contexte / Météo' }
]

const AX_ORDER: AxisKind[] = ['ua', 'ratio', 'rpe', 'temp', 'rain', 'strain', 'min', 'well']

const PRESETS: [string, SeriesKey[], boolean][] = [
  ['Aiguë / chronique', ['load', 'acute', 'chronic', 'acwr'], false],
  ['RPE', ['rpe', 'load'], false],
  ['Météo & Charge', ['load', 'rpe', 'temp', 'pluie'], true],
  ['Monotonie', ['load', 'monotony', 'strain'], false],
  ['Bien-être (Hooper)', ['rpe', 'sommeil', 'fatigue', 'stress', 'courbatures'], false]
]

const DEFAULT_SERIES: SeriesKey[] = PRESETS[0][1]

const PERIODS = [28, 42, 56, 84]

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length

function storeLocal(k: string, v?: string): string | null {
  try {
    if (v === undefined) return localStorage.getItem(k)
    localStorage.setItem(k, v)
  } catch {
    /* mode privé */
  }
  return null
}

function niceMax(m: number): number {
  if (m <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(m))
  const f = m / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

function fmtVal(x: number, nd: number): string {
  return nd === 0 ? Math.round(x).toLocaleString('fr-FR') : fmtDec(x, nd)
}

function terrainColor(etat: EtatTerrainGazon): string {
  if (etat === 'Gel / Vigilance') return 'var(--under)'
  if (etat === 'Humide / Lourd') return 'var(--blue)'
  if (etat === 'Souple') return 'var(--warn)'
  return 'var(--ok)'
}

function computePoints(
  entries: SrpeEntry[],
  wellness: WellnessEntry[],
  players: Player[],
  days: string[],
  zero: boolean,
  meteoByDate: Record<string, MeteoHistoryDay>
) {
  const ids = new Set(players.map(p => p.id))
  const srpeByPlayer = new Map<string, SrpeEntry[]>()
  for (const e of entries) {
    if (!ids.has(e.joueurId)) continue
    const list = srpeByPlayer.get(e.joueurId)
    if (list) list.push(e)
    else srpeByPlayer.set(e.joueurId, [e])
  }
  srpeByPlayer.forEach(l => l.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)))

  const wellByDate = new Map<string, WellnessEntry[]>()
  for (const w of wellness) {
    if (!ids.has(w.joueurId)) continue
    const list = wellByDate.get(w.date)
    if (list) list.push(w)
    else wellByDate.set(w.date, [w])
  }

  return days.map(day => {
    const v: Partial<Record<SeriesKey, number>> = {}
    const acc: Record<Exclude<SeriesKey, 'temp' | 'pluie'>, number[]> = {
      load: [],
      acute: [],
      chronic: [],
      acwr: [],
      rpe: [],
      duree: [],
      monotony: [],
      strain: [],
      sommeil: [],
      fatigue: [],
      stress: [],
      courbatures: []
    }

    const wx = meteoByDate[day] ?? null
    if (wx) {
      v.temp = wx.tmean
      v.pluie = wx.pluieMm
    }

    let anySrpe = false
    srpeByPlayer.forEach(rows => {
      const todayRows = rows.filter(e => e.date === day)
      if (todayRows.length) {
        anySrpe = true
        acc.load.push(todayRows.reduce((t, e) => t + fosterUA(e), 0))
        acc.duree.push(todayRows.reduce((t, e) => t + e.dureeMin, 0))
        todayRows.filter(e => zero || e.rpe > 0).forEach(e => acc.rpe.push(e.rpe))
      }
    })

    const wDay = wellByDate.get(day) ?? []
    for (const w of wDay) {
      acc.sommeil.push(w.sommeil)
      acc.fatigue.push(w.fatigue)
      acc.stress.push(w.stress)
      acc.courbatures.push(w.courbatures)
    }

    if (anySrpe) {
      srpeByPlayer.forEach(rows => {
        const s = snapshotFromSorted(rows, day)
        if (!s.n) return
        acc.acute.push(s.acute)
        acc.chronic.push(s.chronic)
        if (s.acwr !== null) acc.acwr.push(s.acwr)
        if (s.monotony !== null) {
          acc.monotony.push(s.monotony)
          acc.strain.push(s.strain)
        }
      })
    }

    for (const k of Object.keys(acc) as (keyof typeof acc)[]) {
      if (acc[k].length) v[k] = mean(acc[k])
    }

    return { day, v, n: Math.max(acc.load.length, wDay.length), wx }
  })
}

export default function LoadChart({
  id,
  entries,
  wellness = [],
  players,
  injuries = [],
  period,
  scopeLabel,
  zero = false,
  refDate = todayIso()
}: {
  id: string
  entries: SrpeEntry[]
  wellness?: WellnessEntry[]
  players: Player[]
  injuries?: InjuryRecord[]
  period?: number
  scopeLabel?: string
  zero?: boolean
  refDate?: string
}) {
  const storageKey = `spr-loadchart-${id}`
  const [on, setOn] = useState<SeriesKey[]>(() => {
    try {
      const saved = JSON.parse(storeLocal(storageKey) || 'null')
      if (Array.isArray(saved) && saved.length) {
        const valid = saved.filter((k: string) => LOAD_SERIES.some(s => s.k === k)) as SeriesKey[]
        if (valid.length) return valid
      }
    } catch {
      /* ignore */
    }
    return PRESETS[0][1]
  })

  const [showMeteo, setShowMeteo] = useState<boolean>(() => {
    const saved = storeLocal(`${storageKey}-wx`)
    return saved === null ? true : saved === '1'
  })

  const [ownPeriod, setOwnPeriod] = useState(() => Number(storeLocal(`${storageKey}-j`)) || 28)
  const nDays = period ?? ownPeriod

  // Historique météo Poitiers (fallback immédiat puis mise à jour Open-Meteo)
  const [meteoByDate, setMeteoByDate] = useState<Record<string, MeteoHistoryDay>>(() =>
    fallbackMeteoHistory(refDate, 92)
  )

  useEffect(() => {
    let active = true
    void fetchPoitiersMeteoHistory(refDate, 92).then(data => {
      if (active) setMeteoByDate(data)
    })
    return () => {
      active = false
    }
  }, [refDate])

  useEffect(() => {
    storeLocal(storageKey, JSON.stringify(on))
  }, [storageKey, on])

  useEffect(() => {
    storeLocal(`${storageKey}-wx`, showMeteo ? '1' : '0')
  }, [storageKey, showMeteo])

  const toggle = (k: SeriesKey) => {
    setOn(list =>
      list.includes(k)
        ? list.filter(x => x !== k)
        : LOAD_SERIES.filter(s => s.k === k || list.includes(s.k)).map(s => s.k)
    )
  }

  const days = useMemo(
    () => Array.from({ length: nDays }, (_, k) => addDays(refDate, k - nDays + 1)),
    [refDate, nDays]
  )

  const pts = useMemo(
    () => computePoints(entries, wellness, players, days, zero, meteoByDate),
    [entries, wellness, players, days, zero, meteoByDate]
  )

  const seriesAvailability = useMemo(() => {
    const avail = {} as Record<SeriesKey, boolean>
    for (const s of LOAD_SERIES) {
      avail[s.k] = pts.some(x => x.v[s.k] !== undefined)
    }
    return avail
  }, [pts])

  const hasMeteoData = useMemo(() => pts.some(x => x.wx !== null), [pts])

  const hasData = pts.some(x => x.n > 0)

  const wrapRef = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(560)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => setW(Math.max(280, Math.round(el.clientWidth)))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasData])

  const H = W >= 640 ? 296 : 242
  const [hi, setHi] = useState<number | null>(null)
  const [hoveredSeries, setHoveredSeries] = useState<SeriesKey | null>(null)

  const activeSeries = LOAD_SERIES.filter(s => on.includes(s.k) && seriesAvailability[s.k])
  const isDefaultSeries =
    on.length === DEFAULT_SERIES.length && DEFAULT_SERIES.every(k => on.includes(k))
  const extraSeriesCount = on.filter(k => !DEFAULT_SERIES.includes(k)).length
  const showResetBtn = extraSeriesCount >= 2 || on.length > DEFAULT_SERIES.length || !isDefaultSeries

  const resetToDefault = () => {
    setOn([...DEFAULT_SERIES])
    setShowMeteo(true)
    setHoveredSeries(null)
  }
  const axes = AX_ORDER.filter(a => activeSeries.some(s => s.ax === a))
  const leftAxis = axes[0]
  const rightAxis = axes[1]

  const scales = new Map<AxisKind, { min: number; max: number }>()
  for (const a of axes) {
    const vals = pts.flatMap(x =>
      activeSeries
        .filter(s => s.ax === a)
        .map(s => x.v[s.k])
        .filter((y): y is number => y !== undefined)
    )
    const maxVal = vals.length ? Math.max(...vals) : 1
    const minVal = vals.length ? Math.min(...vals) : 0
    if (a === 'rpe') {
      scales.set(a, { min: 0, max: 10 })
    } else if (a === 'well') {
      scales.set(a, { min: 1, max: 7 })
    } else if (a === 'ratio') {
      scales.set(a, { min: 0, max: Math.max(2, Math.ceil(maxVal * 2) / 2) })
    } else if (a === 'temp') {
      scales.set(a, {
        min: Math.min(0, Math.floor(minVal - 2)),
        max: Math.max(15, Math.ceil(maxVal + 3))
      })
    } else if (a === 'rain') {
      scales.set(a, { min: 0, max: Math.max(10, niceMax(maxVal * 1.15)) })
    } else {
      scales.set(a, { min: 0, max: niceMax(maxVal * 1.1) })
    }
  }

  const L = leftAxis ? 42 : 12
  const R = rightAxis ? 40 : 12
  const T = showMeteo ? 24 : 16
  const B = 26
  const bw = (W - L - R) / Math.max(1, days.length)
  const X = (i: number) => L + (i + 0.5) * bw
  const Y = (a: AxisKind, v: number) => {
    const sc = scales.get(a)!
    return T + (1 - (v - sc.min) / (sc.max - sc.min || 1)) * (H - T - B)
  }

  const tickFmt = (a: AxisKind, v: number) => {
    if (a === 'ratio') return fmtDec(v, 1)
    if (a === 'temp') return `${Math.round(v)}°`
    if (a === 'rain') return `${Math.round(v)}mm`
    if (a === 'strain' || a === 'ua') {
      return v >= 1000 ? `${fmtDec(v / 1000, v % 1000 ? 1 : 0)}k` : String(Math.round(v))
    }
    return String(Math.round(v * 10) / 10).replace('.', ',')
  }

  const labelStep = Math.max(1, Math.ceil(days.length / (W < 480 ? 5 : 8)))

  // Bandes de blessure si un joueur seul est affiché
  const injuryBands = injuries.flatMap(inj => {
    const end = inj.closed ? inj.dateRetourEstimee || inj.dateDebut : refDate
    if (end < days[0] || inj.dateDebut > refDate) return []
    const a = Math.max(0, days.indexOf(inj.dateDebut < days[0] ? days[0] : inj.dateDebut))
    const b = Math.max(a, days.indexOf(end > refDate ? refDate : end))
    return [{ x: L + a * bw, w: (b - a + 1) * bw, title: `${inj.zoneAnatomique} · ${inj.type}` }]
  })

  const pickPoint = (clientX: number, el: SVGSVGElement) => {
    const rect = el.getBoundingClientRect()
    const x = (clientX - rect.left) * (W / rect.width)
    let i = Math.max(0, Math.min(days.length - 1, Math.floor((x - L) / bw)))
    // Si météo active, chaque jour est lisible même sans séance (sinon on accroche au jour de séance le plus proche)
    if (!showMeteo && !pts[i]?.n) {
      for (let d = 1; d < days.length; d++) {
        if (pts[i - d]?.n) {
          i -= d
          break
        }
        if (pts[i + d]?.n) {
          i += d
          break
        }
      }
    }
    setHi(showMeteo || pts[i]?.n ? i : null)
  }

  const cur = hi !== null ? pts[hi] : null

  return (
    <div className="lc">
      {/* Presets rapides */}
      <div className="row-between" style={{ gap: 10 }}>
        <div className="chip-group" role="group" aria-label="Graphiques prêts à l’emploi">
          {PRESETS.map(([lbl, ks, wxOn]) => {
            const active = ks.length === on.length && ks.every(k => on.includes(k))
            return (
              <button
                key={lbl}
                type="button"
                className="chip"
                aria-pressed={active}
                onClick={() => {
                  setOn(LOAD_SERIES.filter(s => ks.includes(s.k)).map(s => s.k))
                  if (wxOn) setShowMeteo(true)
                }}
              >
                {lbl}
              </button>
            )
          })}
        </div>

        {period === undefined && (
          <Seg
            ariaLabel="Période du graphique"
            value={String(ownPeriod)}
            onChange={v => {
              setOwnPeriod(Number(v))
              storeLocal(`${storageKey}-j`, v)
            }}
            options={PERIODS.map(n => ({ value: String(n), label: `${n} j` }))}
          />
        )}
      </div>

      {/* Sélecteur composable des courbes regroupé par catégorie (Charge, Bien-être / Hooper, Contexte / Météo) */}
      <details className="lc-pick" open>
        <summary>
          <span>Compose ton graphique</span>
          <span className="lc-pick-meta">
            <small className="num">
              {activeSeries.length} courbe{activeSeries.length > 1 ? 's' : ''}
              {showMeteo && hasMeteoData ? ' · Météo terrain ON' : ''}
            </small>
            {showResetBtn && (
              <button
                type="button"
                className="lc-reset-btn"
                onClick={e => {
                  e.preventDefault()
                  e.stopPropagation()
                  resetToDefault()
                }}
                title="Revenir à la vue par défaut (Charge du jour, Aiguë, Chronique, Ratio ACWR)"
              >
                Réinitialiser
              </button>
            )}
          </span>
        </summary>
        <div className="lc-groups" role="group" aria-label="Courbes et filtres affichés">
          {SERIES_GROUPS.map(grp => {
            const groupSeries = LOAD_SERIES.filter(s => s.group === grp.id)
            return (
              <div key={grp.id} className="lc-group">
                <span className="lc-group-label">{grp.label}</span>
                <div className="lc-series">
                  {grp.id === 'meteo' && (
                    <button
                      type="button"
                      className={`lc-chip${!hasMeteoData ? ' is-empty' : ''}`}
                      disabled={!hasMeteoData}
                      aria-disabled={!hasMeteoData || undefined}
                      aria-pressed={hasMeteoData && showMeteo}
                      title={
                        hasMeteoData
                          ? 'Affiche l’état du terrain (sec, souple, humide/lourd, gel) et la météo quotidienne Poitiers sur chaque jour'
                          : 'Météo & État terrain — Pas de données sur la période'
                      }
                      onClick={() => hasMeteoData && setShowMeteo(m => !m)}
                    >
                      <i style={{ background: 'var(--blue-ink)', borderRadius: 3, height: 8 }} />
                      <span>État terrain</span>
                      {!hasMeteoData && <small className="lc-empty-tag">Pas de données</small>}
                    </button>
                  )}

                  {groupSeries.map(s => {
                    const available = seriesAvailability[s.k]
                    const pressed = available && on.includes(s.k)
                    const isHovered = hoveredSeries === s.k
                    const isDimmed = hoveredSeries !== null && pressed && !isHovered
                    return (
                      <button
                        key={s.k}
                        type="button"
                        className={`lc-chip${!available ? ' is-empty' : ''}${
                          isHovered ? ' is-hovered' : isDimmed ? ' is-dimmed' : ''
                        }`}
                        disabled={!available}
                        aria-disabled={!available || undefined}
                        aria-pressed={pressed}
                        title={
                          available
                            ? s.desc
                            : `${s.label} — Pas de données sur les ${nDays} derniers jours`
                        }
                        onMouseEnter={() => pressed && setHoveredSeries(s.k)}
                        onMouseLeave={() => setHoveredSeries(cur => (cur === s.k ? null : cur))}
                        onFocus={() => pressed && setHoveredSeries(s.k)}
                        onBlur={() => setHoveredSeries(cur => (cur === s.k ? null : cur))}
                        onClick={() => {
                          if (!available) return
                          if (pressed && hoveredSeries === s.k) setHoveredSeries(null)
                          toggle(s.k)
                        }}
                      >
                        <i
                          style={{
                            background: s.color,
                            borderRadius: s.bar ? 2 : 3,
                            height: s.bar ? 10 : 3
                          }}
                        />
                        <span>{s.label}</span>
                        {!available && <small className="lc-empty-tag">Pas de données</small>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </details>

      {/* Zone graphique SVG */}
      {!hasData && !showMeteo ? (
        <div className="empty-state">
          Aucune donnée RPE ou Hooper sur les {nDays} derniers jours
          {scopeLabel ? ` (${scopeLabel})` : ''}.
        </div>
      ) : activeSeries.length === 0 && !showMeteo ? (
        <div className="empty-state">Sélectionnez au moins une courbe ci-dessus.</div>
      ) : (
        <div className="lc-box" ref={wrapRef}>
          <svg
            className="lc-svg"
            width="100%"
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Graphique ${activeSeries.map(s => s.label).join(', ')} sur ${nDays} jours${
              scopeLabel ? `, ${scopeLabel}` : ''
            }`}
            onPointerDown={e => pickPoint(e.clientX, e.currentTarget)}
            onPointerMove={e =>
              e.pointerType !== 'mouse' && e.buttons === 0
                ? undefined
                : pickPoint(e.clientX, e.currentTarget)
            }
            onPointerLeave={e => {
              if (e.pointerType === 'mouse') {
                setHi(null)
                setHoveredSeries(null)
              }
            }}
          >
            {/* Bandeau Météo & État du terrain par jour (en haut + léger voile sur jours lourds/gel) */}
            {showMeteo &&
              pts.map((pt, i) => {
                if (!pt.wx) return null
                const c = terrainColor(pt.wx.etatTerrain)
                const heavy =
                  pt.wx.etatTerrain === 'Humide / Lourd' || pt.wx.etatTerrain === 'Gel / Vigilance'
                return (
                  <g key={`wx-${pt.day}`}>
                    {heavy && (
                      <rect
                        x={L + i * bw}
                        y={T}
                        width={bw}
                        height={H - T - B}
                        fill={c}
                        opacity={0.075}
                      />
                    )}
                    <rect
                      x={L + i * bw + 0.5}
                      y={6}
                      width={Math.max(1.5, bw - 1)}
                      height={7}
                      rx={2}
                      fill={c}
                      opacity={hi === i ? 1 : 0.72}
                    />
                  </g>
                )
              })}

            {/* Bandes blessures */}
            {injuryBands.map((b, k) => (
              <g key={k}>
                <rect x={b.x} y={T} width={b.w} height={H - T - B} className="lc-band" />
                <text x={b.x + 4} y={T + 11} className="lc-bt">
                  {b.title}
                </text>
              </g>
            ))}

            {/* Zone optimale ACWR (0,80–1,30) */}
            {on.includes('acwr') && scales.has('ratio') && (
              <rect
                x={L}
                width={W - L - R}
                y={Y('ratio', 1.3)}
                height={Math.max(0, Y('ratio', 0.8) - Y('ratio', 1.3))}
                className="lc-opt"
              />
            )}

            {/* Grille horizontale + graduations */}
            {[0, 0.25, 0.5, 0.75, 1].map(f => {
              const y = T + (1 - f) * (H - T - B)
              return (
                <g key={f}>
                  <line x1={L} x2={W - R} y1={y} y2={y} className="lc-gl" />
                  {leftAxis && (
                    <text x={L - 6} y={y + 3} textAnchor="end" className="lc-t">
                      {tickFmt(
                        leftAxis,
                        scales.get(leftAxis)!.min +
                          f * (scales.get(leftAxis)!.max - scales.get(leftAxis)!.min)
                      )}
                    </text>
                  )}
                  {rightAxis && (
                    <text x={W - R + 6} y={y + 3} className="lc-t">
                      {tickFmt(
                        rightAxis,
                        scales.get(rightAxis)!.min +
                          f * (scales.get(rightAxis)!.max - scales.get(rightAxis)!.min)
                      )}
                    </text>
                  )}
                </g>
              )
            })}

            {/* Dates axe X */}
            {days.map(
              (d, i) =>
                (days.length - 1 - i) % labelStep === 0 && (
                  <text key={d} x={X(i)} y={H - 7} textAnchor="middle" className="lc-t">
                    {fmtDateShort(d).replace('.', '')}
                  </text>
                )
            )}

            {/* Barres (Charge du jour) */}
            {activeSeries
              .filter(s => s.bar)
              .map(s => {
                const isDimmed = hoveredSeries !== null && hoveredSeries !== s.k
                return (
                  <g
                    key={s.k}
                    className={`lc-series-g${isDimmed ? ' is-dimmed' : ''}`}
                    onPointerEnter={() => setHoveredSeries(s.k)}
                    onPointerLeave={() => setHoveredSeries(cur => (cur === s.k ? null : cur))}
                  >
                    {pts.map((x, i) =>
                      x.v[s.k] === undefined ? null : (
                        <rect
                          key={`${s.k}-${i}`}
                          x={X(i) - Math.max(1.5, bw * 0.32)}
                          width={Math.max(3, bw * 0.64)}
                          y={Y(s.ax, x.v[s.k]!)}
                          height={Math.max(0, H - B - Y(s.ax, x.v[s.k]!))}
                          rx={Math.min(3, bw * 0.2)}
                          className={`lc-bar${hi === i || hoveredSeries === s.k ? ' on' : ''}`}
                        />
                      )
                    )}
                  </g>
                )
              })}

            {/* Courbes */}
            {activeSeries
              .filter(s => !s.bar)
              .map(s => {
                const coords = pts
                  .map((x, i) =>
                    x.v[s.k] === undefined
                      ? null
                      : `${X(i).toFixed(1)},${Y(s.ax, x.v[s.k]!).toFixed(1)}`
                  )
                  .filter(Boolean)
                const isHovered = hoveredSeries === s.k
                const isDimmed = hoveredSeries !== null && !isHovered
                return (
                  <g
                    key={s.k}
                    className={`lc-series-g${isHovered ? ' is-hovered' : isDimmed ? ' is-dimmed' : ''}`}
                    onPointerEnter={() => setHoveredSeries(s.k)}
                    onPointerLeave={() => setHoveredSeries(cur => (cur === s.k ? null : cur))}
                  >
                    <polyline
                      points={coords.join(' ')}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={12}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <polyline
                      points={coords.join(' ')}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={isHovered ? 3.1 : 2.2}
                      strokeDasharray={s.dash}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    {bw >= 7 &&
                      pts.map((x, i) =>
                        x.v[s.k] === undefined ? null : (
                          <circle
                            key={i}
                            cx={X(i)}
                            cy={Y(s.ax, x.v[s.k]!)}
                            r={hi === i || isHovered ? 4 : 2.1}
                            fill={s.color}
                          />
                        )
                      )}
                  </g>
                )
              })}

            {/* Repère vertical de survol */}
            {cur && hi !== null && <line x1={X(hi)} x2={X(hi)} y1={T} y2={H - B} className="lc-x" />}
          </svg>

          {/* Infobulle au survol / toucher */}
          {cur && hi !== null && (
            <div
              className="lc-tip"
              style={
                X(hi) > W / 2
                  ? { right: `${((W - X(hi) + 10) / W) * 100}%` }
                  : { left: `${((X(hi) + 10) / W) * 100}%` }
              }
            >
              <b>
                {(s => s.charAt(0).toUpperCase() + s.slice(1))(
                  new Date(`${cur.day}T12:00:00`).toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short'
                  })
                )}
              </b>

              {showMeteo && cur.wx && (
                <div className="lc-tip-wx">
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    <i style={{ background: terrainColor(cur.wx.etatTerrain) }} />
                    {cur.wx.libelle} · {cur.wx.tmin}°/{cur.wx.tmax}°C
                  </span>
                  <small className="num">
                    Terrain : <strong style={{ color: terrainColor(cur.wx.etatTerrain) }}>{cur.wx.etatTerrain}</strong>
                    {' · '}Précipitations {fmtDec(cur.wx.pluieMm, 1)} mm · Vent {cur.wx.ventKmh} km/h
                  </small>
                </div>
              )}

              {players.length > 1 && cur.n > 0 && (
                <small className="num">
                  {cur.n} joueur{cur.n > 1 ? 's' : ''} · moyenne
                </small>
              )}

              {activeSeries.map(s =>
                cur.v[s.k] === undefined ? null : (
                  <span
                    key={s.k}
                    style={
                      hoveredSeries && hoveredSeries !== s.k
                        ? { opacity: 0.42 }
                        : hoveredSeries === s.k
                        ? { color: 'var(--text-primary)', fontWeight: 600 }
                        : undefined
                    }
                  >
                    <i style={{ background: s.color }} />
                    {s.label}
                    <b className="num">
                      {fmtVal(cur.v[s.k]!, s.nd)}
                      {s.unit ? ` ${s.unit}` : ''}
                    </b>
                  </span>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Légende météo terrain + axes */}
      <div className="stack" style={{ gap: 6 }}>
        {showMeteo && (
          <div className="heat-leg small muted">
            <span>
              <strong>Terrain (bande haut) :</strong>
            </span>
            <span>
              <i style={{ background: 'var(--ok)' }} /> Sec / Rapide
            </span>
            <span>
              <i style={{ background: 'var(--warn)' }} /> Souple
            </span>
            <span>
              <i style={{ background: 'var(--blue)' }} /> Humide / Lourd
            </span>
            <span>
              <i style={{ background: 'var(--under)' }} /> Gel / Vigilance
            </span>
          </div>
        )}

        {activeSeries.length > 0 && (
          <p className="small muted" style={{ margin: 0 }}>
            {leftAxis && (
              <>
                À gauche :{' '}
                {activeSeries
                  .filter(s => s.ax === leftAxis)
                  .map(s => s.label.toLowerCase())
                  .join(', ')}
                {leftAxis === 'ua' || leftAxis === 'strain' ? ' (UA)' : ''}.{' '}
              </>
            )}
            {rightAxis && (
              <>
                À droite :{' '}
                {activeSeries
                  .filter(s => s.ax === rightAxis)
                  .map(s => s.label.toLowerCase())
                  .join(', ')}
                {rightAxis === 'ua' || rightAxis === 'strain' ? ' (UA)' : ''}.{' '}
              </>
            )}
            {axes.length > 2 && (
              <>Les autres courbes ont leur propre échelle : survolez ou touchez le graphique. </>
            )}
            {on.includes('acwr') && <>Bande verte : ACWR optimal (0,80–1,30). </>}
            {injuryBands.length > 0 && <>Bande rouge : période de blessure. </>}
            {zero && <>Jours sans saisie comptés à 0. </>}
          </p>
        )}
      </div>
    </div>
  )
}
