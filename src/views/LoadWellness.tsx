// Onglet 6 : Charge & Wellness — Données RPE (filtres multi-critères, 6 KPI cliquables,
// graphique de charge composable Équipe / Poste / Joueur, Heatmap ACWR 14j, tableau de risque + CSV),
// Séances rugby terrain, Saisie Wellness (Hooper) et Saisie sRPE. Stockage direct Supabase.

import { useEffect, useMemo, useRef, useState } from 'react'
import { KpiGrid, type KpiDef } from '../components/KpiInfo'
import LoadChart from '../components/LoadChart'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Ring, Seg } from '../components/ui'
import {
  addDays,
  BORG_CR10,
  fmtDateShort,
  HOOPER_LABELS,
  nf,
  TEAM_SHORT,
  todayIso,
  TYPES_SEANCE_SRPE
} from '../constants'
import { emitTourAction } from '../demo/tourEvents'
import { effectiveStatusOf, evaluateHooper } from '../lib/calc'
import {
  acwrZone,
  computeRolling,
  computeSnapshot,
  fmtDec,
  rpeColorVar,
  withZeroDays,
  ZONE_COLOR,
  ZONE_LABEL,
  type AcwrZone
} from '../lib/loadEngine'
import { REFERENTIELS_CONDITIONNELS } from '../lib/seed'
import {
  clearSrpePrefill,
  deleteSrpeEntry,
  deleteTrainingSession,
  goToRpe,
  openPlayerSheet,
  openQuickCreate,
  recordSrpe,
  recordWellness,
  scopedPlayers,
  setRpeAnalysisFocus,
  setRpeSubTab,
  toast,
  toggleTrainingSessionStatus,
  useApp
} from '../store'
import type { LigneRugby, SrpeEntry, TrainingSession, TypeSeanceSrpe } from '../types'

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length

function heatBg(v: number): string {
  if (v < 0.8) return 'var(--under)'
  if (v < 1.3) return 'var(--ok)'
  if (v < 1.5) return 'var(--warn)'
  return 'var(--bad)'
}

/** Page unifiée « + Créer → RPE / Wellness » : Données RPE (graphique + météo terrain), Saisie RPE et Wellness (Hooper). */
export function RpePage() {
  const {
    players,
    injuries,
    concussions,
    srpe,
    wellness,
    teamScope,
    rpeSubTab,
    rpeChartLevel,
    rpeFocusPlayerId,
    srpePrefill
  } = useApp()

  const [guideOpen, setGuideOpen] = useState(false)

  const scoped = useMemo(() => scopedPlayers(players, teamScope), [players, teamScope])
  const scopedIds = useMemo(() => new Set(scoped.map(p => p.id)), [scoped])

  const trackedCount = useMemo(() => {
    const today = todayIso()
    const since = addDays(today, -35)
    return new Set(
      srpe.filter(e => scopedIds.has(e.joueurId) && e.date >= since).map(e => e.joueurId)
    ).size
  }, [srpe, scopedIds])

  const hasDemoRpe = useMemo(
    () =>
      srpe.some(e => scopedIds.has(e.joueurId) && e.isDemo) ||
      wellness.some(w => scopedIds.has(w.joueurId) && w.isDemo),
    [srpe, wellness, scopedIds]
  )

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Charge interne &amp; Bien-être · Suivi sRPE &amp; Hooper</p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">RPE / Wellness</h1>
            {hasDemoRpe && <DemoBadge label="DONNÉES DÉMO" />}
            <button
              type="button"
              className={`rpe-help-trigger${guideOpen ? ' on' : ''}`}
              aria-expanded={guideOpen}
              aria-controls="rpe-coach-guide"
              title="Comprendre RPE, Wellness et ACWR en 30 secondes"
              onClick={() => setGuideOpen(o => !o)}
            >
              <span className="rpe-help-q" aria-hidden="true">?</span>
              <span>Repères coach</span>
            </button>
          </div>
        </div>
        <Seg
          ariaLabel="Sous-onglets RPE et Wellness"
          value={rpeSubTab}
          onChange={setRpeSubTab}
          options={[
            { value: 'donnees', label: 'Données RPE', count: trackedCount, dataTour: 'rpe-tab-donnees' },
            { value: 'saisie', label: 'Saisie RPE', dataTour: 'rpe-tab-saisie' },
            { value: 'wellness', label: 'Wellness', dataTour: 'rpe-tab-wellness' }
          ]}
        />
      </div>

      {guideOpen && (
        <section id="rpe-coach-guide" className="card rpe-coach-guide" aria-label="Repères RPE, Wellness et ACWR">
          <div className="row-between">
            <strong style={{ fontSize: 14 }}>Comprendre RPE, Wellness &amp; ACWR (langage terrain)</strong>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 26, height: 26 }}
              onClick={() => setGuideOpen(false)}
              aria-label="Fermer les repères coach"
            >
              <Icon name="close" size={13} />
            </button>
          </div>
          <div className="grid-3 resp small">
            <div className="card-elev stack" style={{ gap: 4 }}>
              <strong>1. RPE × Durée = Charge interne</strong>
              <span className="muted">
                Difficulté ressentie par le joueur (1 à 10) × minutes de séance (ex.{' '}
                <strong className="num" style={{ color: 'var(--text-primary)' }}>7 × 75 min = 525 UA</strong>
                ) pour voir qui encaisse trop ou pas assez.
              </span>
            </div>
            <div className="card-elev stack" style={{ gap: 4 }}>
              <strong>2. Wellness (Indice de Hooper)</strong>
              <span className="muted">
                Check-in rapide avant séance (Sommeil, Fatigue, Stress, Courbatures, notés 1 à 7) pour repérer un joueur dans le dur avant qu’il ne se blesse.
              </span>
            </div>
            <div className="card-elev stack" style={{ gap: 4 }}>
              <strong>3. Graphique &amp; ACWR</strong>
              <span className="muted">
                Compare la charge de la semaine aux 4 dernières semaines : en{' '}
                <strong style={{ color: 'var(--ok-ink)' }}>vert</strong> le joueur est prêt, en{' '}
                <strong style={{ color: 'var(--bad-ink)' }}>rouge</strong> un pic de fatigue signale un risque de blessure à adapter sur le terrain.
              </span>
            </div>
          </div>
        </section>
      )}

      {rpeSubTab === 'donnees' && (
        <RpeCollectifOverview
          scoped={scoped}
          injuries={injuries}
          concussions={concussions}
          srpe={srpe}
          wellness={wellness}
          teamScope={teamScope}
          initialChartLevel={rpeChartLevel}
          initialFocusPlayerId={rpeFocusPlayerId}
          onNewRpe={() => setRpeSubTab('saisie')}
        />
      )}

      {rpeSubTab === 'saisie' && (
        <SrpeEntryForm prefill={srpePrefill} onConsumePrefill={clearSrpePrefill} />
      )}

      {rpeSubTab === 'wellness' && <HooperEntryForm />}

      <DemoWarningBanner text="Les séries de démonstration préchargées servent d’exemple ; toute nouvelle saisie RPE ou Hooper est immédiatement intégrée au suivi club." />
    </div>
  )
}

/** Page dédiée « + Créer → Séances » : planification & suivi des séances rugby terrain. */
export function SeancesPage() {
  const { trainingSessions, teamScope, lastCreatedSessionId, lastCreatedSessionAt, tourLockedTab } =
    useApp()

  const scopedSessions = useMemo(
    () =>
      trainingSessions
        .filter(s => teamScope === 'all' || s.equipeIds.includes(teamScope))
        .sort((a, b) => {
          if (lastCreatedSessionId) {
            if (a.id === lastCreatedSessionId) return -1
            if (b.id === lastCreatedSessionId) return 1
          }
          if (a.isDemo !== b.isDemo) return a.isDemo ? 1 : -1
          return b.date.localeCompare(a.date)
        }),
    [trainingSessions, teamScope, lastCreatedSessionId]
  )
  const hasDemoSessions = scopedSessions.some(s => s.isDemo)
  const rpeNavigationLocked = tourLockedTab !== null && tourLockedTab !== 'rpe'

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="stack" style={{ gap: 20 }} data-tour="seances-overview" data-tour-id="seances-overview">
        <div className="page-header">
          <div>
            <p className="eyebrow">Planification terrain · Saison 2026-2027</p>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <h1 className="page-title">Séances</h1>
              {hasDemoSessions && <DemoBadge label="DONNÉES DÉMO" />}
            </div>
          </div>
          <button
            type="button"
            className="btn sm primary"
            data-tour="seances-new-btn"
            data-tour-id="seances-new-btn"
            onClick={() => openQuickCreate('seances')}
          >
            <Icon name="plus" size={14} />
            Nouvelle séance
          </button>
        </div>

        <SessionsPanel
          sessions={scopedSessions}
          hideTopCreate
          highlightedSessionId={lastCreatedSessionId}
          highlightedAt={lastCreatedSessionAt}
          rpeNavigationLocked={rpeNavigationLocked}
          onLogRpeFromSession={sess => {
            goToRpe('saisie', {
              date: sess.date,
              typeSeance: sess.typeSeance,
              dureeMin: sess.dureeMin,
              rpe: Math.round(sess.rpeCible * 2) / 2,
              note: sess.titre
            })
          }}
        />
      </div>

      <DemoWarningBanner text="Les séances préchargées servent d’exemple ; toute nouvelle séance est ajoutée directement au planning terrain du club." />
    </div>
  )
}

/* ---------- 1. Données RPE Collectives & Graphique de Charge Modifiable ---------- */

function RpeCollectifOverview({
  scoped,
  injuries,
  concussions,
  srpe,
  wellness,
  teamScope,
  initialChartLevel,
  initialFocusPlayerId,
  onNewRpe
}: {
  scoped: ReturnType<typeof scopedPlayers>
  injuries: ReturnType<typeof useApp>['injuries']
  concussions: ReturnType<typeof useApp>['concussions']
  srpe: SrpeEntry[]
  wellness: ReturnType<typeof useApp>['wellness']
  teamScope: ReturnType<typeof useApp>['teamScope']
  initialChartLevel: ReturnType<typeof useApp>['rpeChartLevel']
  initialFocusPlayerId: string | null
  onNewRpe: () => void
}) {
  const today = todayIso()
  const since35 = addDays(today, -35)

  // Filtres multi-critères
  const [period, setPeriod] = useState<7 | 14 | 28>(7)
  const [ligneFilter, setLigneFilter] = useState<'all' | LigneRugby>('all')
  const [posteFilter, setPosteFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | TypeSeanceSrpe>('all')
  const [zoneFilter, setZoneFilter] = useState<'all' | Exclude<AcwrZone, 'unknown'>>('all')
  const [statutFilter, setStatutFilter] = useState<'all' | 'apte' | 'amenage' | 'indispo'>('all')
  const [search, setSearch] = useState('')
  const [zero, setZero] = useState<boolean>(() => {
    try {
      return localStorage.getItem('spr-rpe-zero') === '1'
    } catch {
      return false
    }
  })

  // Portée du graphique de charge : Équipe / Poste / Joueur
  const [chartLevel, setChartLevel] = useState<'equipe' | 'poste' | 'joueur'>(initialChartLevel)
  const [chartPoste, setChartPoste] = useState('')
  const [chartJoueur, setChartJoueur] = useState(initialFocusPlayerId ?? '')

  useEffect(() => {
    setChartLevel(initialChartLevel)
  }, [initialChartLevel])

  useEffect(() => {
    if (initialFocusPlayerId) {
      setChartJoueur(initialFocusPlayerId)
    }
  }, [initialFocusPlayerId])

  const heatRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = heatRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [teamScope, ligneFilter, posteFilter, typeFilter, zoneFilter, zero])

  const toggleZero = () => {
    setZero(z => {
      const next = !z
      try {
        localStorage.setItem('spr-rpe-zero', next ? '1' : '0')
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const hasActiveFilter =
    ligneFilter !== 'all' ||
    posteFilter !== 'all' ||
    typeFilter !== 'all' ||
    zoneFilter !== 'all' ||
    statutFilter !== 'all' ||
    search.trim() !== ''

  const resetFilters = () => {
    setLigneFilter('all')
    setPosteFilter('all')
    setTypeFilter('all')
    setZoneFilter('all')
    setStatutFilter('all')
    setSearch('')
  }

  // Postes disponibles dans l'équipe active
  const allPostes = useMemo(
    () => [...new Set(scoped.map(p => p.poste).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')),
    [scoped]
  )

  // Filtrage des joueurs selon ligne, poste, statut médical, recherche
  const filteredSquad = useMemo(() => {
    const q = search.trim().toLowerCase()
    return scoped.filter(p => {
      if (ligneFilter !== 'all' && p.ligne !== ligneFilter) return false
      if (posteFilter !== 'all' && p.poste !== posteFilter) return false
      if (statutFilter !== 'all') {
        const eff = effectiveStatusOf(p, injuries, concussions).statut
        if (statutFilter === 'apte' && eff !== 'Apte') return false
        if (statutFilter === 'amenage' && eff !== 'Reprise aménagée') return false
        if (
          statutFilter === 'indispo' &&
          eff !== 'Indisponible' &&
          eff !== 'Carton Bleu FFR'
        ) {
          return false
        }
      }
      if (q && !p.nomComplet.toLowerCase().includes(q) && !p.poste.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [scoped, ligneFilter, posteFilter, statutFilter, search, injuries, concussions])

  const filteredSquadIds = useMemo(() => new Set(filteredSquad.map(p => p.id)), [filteredSquad])

  // Filtre type de séance appliqué aux saisies sRPE
  const matchType = (e: SrpeEntry) => typeFilter === 'all' || e.typeSeance === typeFilter

  const realWindow = useMemo(
    () =>
      srpe.filter(
        e =>
          filteredSquadIds.has(e.joueurId) &&
          e.date >= since35 &&
          e.date <= today &&
          matchType(e)
      ),
    [srpe, filteredSquadIds, since35, today, typeFilter]
  )

  const effectiveWindow = useMemo(() => {
    if (!zero) return realWindow
    const base = srpe.filter(e => filteredSquadIds.has(e.joueurId) && e.date <= today && matchType(e))
    return withZeroDays(base, since35, today).filter(e => e.date >= since35)
  }, [zero, realWindow, srpe, filteredSquadIds, since35, today, typeFilter])

  const trackedPlayers = useMemo(
    () => filteredSquad.filter(p => realWindow.some(e => e.joueurId === p.id)),
    [filteredSquad, realWindow]
  )

  const withoutRpe = useMemo(
    () =>
      filteredSquad
        .filter(p => !realWindow.some(e => e.joueurId === p.id))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [filteredSquad, realWindow]
  )

  const rpeOk = (e: SrpeEntry) => zero || e.rpe > 0
  const periodSince = addDays(today, -period)

  // Dernier Hooper par joueur
  const latestHooperByPlayer = useMemo(() => {
    const m = new Map<string, ReturnType<typeof evaluateHooper> & { date: string }>()
    const sorted = [...wellness].sort((a, b) => a.date.localeCompare(b.date))
    for (const w of sorted) {
      if (!filteredSquadIds.has(w.joueurId)) continue
      m.set(w.joueurId, { ...evaluateHooper(w), date: w.date })
    }
    return m
  }, [wellness, filteredSquadIds])

  // Instantané de chaque joueur suivi
  const allSnaps = useMemo(() => {
    return trackedPlayers
      .map(p => {
        const snap = computeSnapshot(effectiveWindow, p.id, today)
        const rs = effectiveWindow
          .filter(e => e.joueurId === p.id && e.date >= periodSince && rpeOk(e))
          .map(e => e.rpe)
        const rpeAvg = rs.length ? mean(rs) : null
        const rpeCount = rs.length
        const zone = acwrZone(snap.acwr)
        const hooper = latestHooperByPlayer.get(p.id) ?? null
        return { p, snap, zone, rpeAvg, rpeCount, hooper }
      })
      .sort((a, b) => (b.snap.acwr ?? -1) - (a.snap.acwr ?? -1))
  }, [trackedPlayers, effectiveWindow, today, periodSince, zero, latestHooperByPlayer])

  // Filtre par zone ACWR (appliqué aux tableaux & heatmap, les 6 KPI gardent la vue globale du périmètre filtré)
  const visibleSnaps = useMemo(
    () => (zoneFilter === 'all' ? allSnaps : allSnaps.filter(x => x.zone === zoneFilter)),
    [allSnaps, zoneFilter]
  )

  // Liste RPE par joueur triée par RPE décroissant + moyenne exactement cohérente avec la liste dépliée
  const rpeRanked = useMemo(
    () =>
      allSnaps
        .filter((x): x is typeof x & { rpeAvg: number } => x.rpeAvg !== null)
        .sort((a, b) => b.rpeAvg - a.rpeAvg || a.p.nom.localeCompare(b.p.nom, 'fr')),
    [allSnaps]
  )

  const rpeMeanSquad = rpeRanked.length ? mean(rpeRanked.map(x => x.rpeAvg)) : null
  const rpeMaxVal = rpeRanked.length ? rpeRanked[0].rpeAvg : null
  const rpeMinVal = rpeRanked.length ? rpeRanked[rpeRanked.length - 1].rpeAvg : null

  const countZone = (z: AcwrZone) => allSnaps.filter(x => x.zone === z).length

  // 6 rectangles KPI cliquables
  const ZONE_DESC: Record<Exclude<AcwrZone, 'unknown'>, string> = {
    ok: 'ACWR entre 0,80 et 1,30 : la charge des 7 dernières saisies suit celle des 28 dernières. C’est la zone optimale visée.',
    warn: 'ACWR entre 1,30 et 1,50 : la charge récente augmente plus vite que l’habitude. À surveiller sur la semaine.',
    danger: 'ACWR ≥ 1,50 : pic de charge important par rapport à l’habitude. Risque de blessure accru, ajuster le volume si possible.',
    under: 'ACWR < 0,80 : le joueur s’entraîne moins que son niveau habituel (repos, retour progressif, blessure). Attention à une reprise trop brutale.'
  }

  const makeZoneTile = (z: Exclude<AcwrZone, 'unknown'>): KpiDef => ({
    id: z,
    k: ZONE_LABEL[z],
    val: countZone(z),
    color: ZONE_COLOR[z],
    desc: (
      <>
        <p style={{ margin: '0 0 4px' }}>{ZONE_DESC[z]}</p>
        <p style={{ margin: 0 }}>
          Ratio aiguë / chronique sur les 35 derniers jours
          {teamScope !== 'all' ? ` · ${TEAM_SHORT[teamScope]}` : ''}
          {zero ? ' · jours sans saisie à 0' : ''}.
        </p>
      </>
    ),
    rows: allSnaps
      .filter(x => x.zone === z)
      .map(({ p, snap }) => ({
        player: p,
        sub: `${p.poste} · aiguë ${Math.round(snap.acute)} UA · chronique ${Math.round(snap.chronic)} UA`,
        val: fmtDec(snap.acwr),
        color: ZONE_COLOR[z]
      })),
    empty: 'Aucun joueur dans cette zone sur le périmètre actuel.'
  })

  const kpiTiles: KpiDef[] = [
    {
      id: 'eff',
      k: 'Effectif',
      val: allSnaps.length,
      s: `sur ${filteredSquad.length} filtrés`,
      desc: (
        <p style={{ margin: 0 }}>
          Joueurs avec au moins un RPE saisi sur les 35 derniers jours
          {teamScope !== 'all' ? ` (${TEAM_SHORT[teamScope]})` : ''}.
        </p>
      ),
      rows: [...allSnaps]
        .sort((a, b) => a.p.nom.localeCompare(b.p.nom, 'fr'))
        .map(({ p, snap, zone }) => ({
          player: p,
          sub: `${p.poste} · ${snap.n} saisie${snap.n > 1 ? 's' : ''} · ${ZONE_LABEL[zone].toLowerCase()}`,
          val: fmtDec(snap.acwr),
          color: ZONE_COLOR[zone]
        }))
    },
    {
      id: 'rpe',
      k: 'RPE moyen',
      val: rpeMeanSquad !== null ? fmtDec(rpeMeanSquad, 1) : '—',
      s: `${period} jours`,
      desc: (
        <p style={{ margin: 0 }}>
          {rpeMeanSquad !== null && rpeMinVal !== null && rpeMaxVal !== null ? (
            <>
              Moyenne de <strong>{fmtDec(rpeMeanSquad, 1)} /10</strong> sur{' '}
              <strong>{rpeRanked.length}</strong> joueur{rpeRanked.length > 1 ? 's' : ''} (étendue{' '}
              {fmtDec(rpeMinVal, 1)} à {fmtDec(rpeMaxVal, 1)}) sur {period} jours
              {zero ? ' (jours sans saisie à 0)' : ''}. Trié par RPE décroissant.
            </>
          ) : (
            <>
              Moyenne des notes Borg CR-10 sur les {period} derniers jours. Trié par RPE
              décroissant.
            </>
          )}
        </p>
      ),
      rows: rpeRanked.map(({ p, rpeAvg, rpeCount }) => ({
        player: p,
        sub: `${p.poste} · ${rpeCount} séance${rpeCount > 1 ? 's' : ''}`,
        val: `${fmtDec(rpeAvg, 1)} /10`,
        color: rpeColorVar(rpeAvg)
      }))
    },
    makeZoneTile('ok'),
    makeZoneTile('warn'),
    makeZoneTile('danger'),
    makeZoneTile('under')
  ]

  // Données pour le Graphique de charge (toute l'histoire jusqu'à 84+35 j pour le périmètre)
  const trackedPostes = useMemo(
    () =>
      [...new Set(trackedPlayers.map(p => p.poste).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'fr')
      ),
    [trackedPlayers]
  )

  const activeChartPoste = trackedPostes.includes(chartPoste)
    ? chartPoste
    : trackedPostes[0] ?? ''

  const sortedTrackedForSelect = useMemo(
    () => [...trackedPlayers].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [trackedPlayers]
  )

  const activeChartJoueurId = sortedTrackedForSelect.some(p => p.id === chartJoueur)
    ? chartJoueur
    : sortedTrackedForSelect[0]?.id ?? ''

  const chartPlayers = useMemo(() => {
    if (chartLevel === 'poste') {
      return filteredSquad.filter(p => p.poste === activeChartPoste)
    }
    if (chartLevel === 'joueur') {
      return filteredSquad.filter(p => p.id === activeChartJoueurId)
    }
    return filteredSquad
  }, [chartLevel, activeChartPoste, activeChartJoueurId, filteredSquad])

  const chartSrpe = useMemo(() => {
    const base = srpe.filter(e => filteredSquadIds.has(e.joueurId) && e.date <= today && matchType(e))
    return zero ? withZeroDays(base, addDays(today, -119), today) : base
  }, [srpe, filteredSquadIds, today, zero, typeFilter])

  const chartInjuries =
    chartLevel === 'joueur' && chartPlayers[0]
      ? injuries.filter(i => i.joueurId === chartPlayers[0].id)
      : []

  const chartScopeLabel =
    chartLevel === 'equipe'
      ? teamScope === 'all'
        ? 'tout le club'
        : TEAM_SHORT[teamScope]
      : chartLevel === 'poste'
      ? activeChartPoste || 'poste'
      : chartPlayers[0]?.nomComplet ?? 'joueur'

  // Heatmap 14 derniers jours
  const heatDays = useMemo(
    () => Array.from({ length: 14 }, (_, k) => addDays(today, k - 13)),
    [today]
  )

  const heatRows = useMemo(() => {
    return visibleSnaps.map(({ p }) => {
      const roll = computeRolling(effectiveWindow, p.id)
      return {
        p,
        cells: heatDays.map(day => {
          const hit = roll.filter(x => x.entry.date === day).pop()
          return hit ? hit.acwr : undefined
        })
      }
    })
  }, [visibleSnaps, effectiveWindow, heatDays])

  // Export CSV tableau de risque ou séances
  const exportCsv = (kind: 'snap' | 'all') => {
    const esc = (v: unknown) => {
      const s = String(v ?? '')
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    let lines: string[]
    if (kind === 'snap') {
      lines = [
        [
          'Joueur',
          'Poste',
          'Ligne',
          `RPE moyen (${period}j)`,
          'Risque',
          'ACWR',
          'Aiguë (7 saisies)',
          'Chronique (28 saisies)',
          'Monotonie',
          'Contrainte',
          'Hooper (/28)'
        ].join(';'),
        ...visibleSnaps.map(({ p, snap, zone, rpeAvg, hooper }) =>
          [
            p.nomComplet,
            p.poste,
            p.ligne,
            rpeAvg === null ? '' : fmtDec(rpeAvg, 1),
            ZONE_LABEL[zone],
            fmtDec(snap.acwr),
            Math.round(snap.acute),
            Math.round(snap.chronic),
            fmtDec(snap.monotony),
            Math.round(snap.strain),
            hooper ? hooper.total : ''
          ]
            .map(esc)
            .join(';')
        )
      ]
    } else {
      const byId = new Map(scoped.map(p => [p.id, p]))
      lines = [
        ['Date', 'Joueur', 'Poste', 'Type séance', 'RPE', 'Durée (min)', 'Charge (UA)', 'Note'].join(
          ';'
        ),
        ...[...realWindow]
          .sort((a, b) => b.date.localeCompare(a.date))
          .map(e => {
            const p = byId.get(e.joueurId)
            return [
              e.date,
              p?.nomComplet ?? e.joueurId,
              p?.poste ?? '',
              e.typeSeance,
              e.rpe,
              e.dureeMin,
              e.chargeUA,
              e.note ?? ''
            ]
              .map(esc)
              .join(';')
          })
      ]
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download =
      kind === 'snap' ? `SPR_Instantane_RPE_${today}.csv` : `SPR_Seances_RPE_${today}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast('Export CSV téléchargé.', 'ok')
  }

  return (
    <div className="stack" style={{ gap: 18 }}>
      {/* En-tête Données RPE + Filtres complets */}
      <section className="card" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <h2 className="sec-title">Données RPE</h2>
            </div>
            <div className="small muted">
              Charge interne des 35 derniers jours (Foster · ACWR · monotonie · contrainte) ·{' '}
              {teamScope === 'all' ? 'Tout le club' : TEAM_SHORT[teamScope]}
            </div>
          </div>

          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="zero-tg"
              aria-pressed={zero}
              onClick={toggleZero}
              title="Compter chaque jour sans saisie comme RPE 0 × 0 min"
            >
              <i aria-hidden="true" />
              Jours sans saisie à 0
            </button>
            <button
              type="button"
              className="btn sm primary"
              onClick={onNewRpe}
            >
              <Icon name="plus" size={14} />
              Saisir RPE
            </button>
          </div>
        </div>

        {zero && (
          <div className="info-banner" role="status" style={{ borderLeft: '3px solid var(--captain)' }}>
            <Icon name="info" size={15} />
            <span>
              Un jour sans RPE compte comme <strong>RPE 0 × 0 min</strong> pour chaque joueur suivi
              (au moins une saisie sur 35 j). Aiguë = 7 derniers jours, chronique = 28 jours. Rien
              n’est enregistré en base.
            </span>
          </div>
        )}

        {/* Barre de filtres multi-critères */}
        <div className="rpe-filters stack" style={{ gap: 10 }}>
          <div className="row-between" style={{ gap: 10 }}>
            <Seg
              ariaLabel="Période du RPE moyen"
              value={String(period) as '7' | '14' | '28'}
              onChange={v => setPeriod(Number(v) as 7 | 14 | 28)}
              options={[
                { value: '7', label: '7 jours' },
                { value: '14', label: '14 jours' },
                { value: '28', label: '28 jours' }
              ]}
            />

            <div className="search-box" style={{ flex: 1, minWidth: 200, minHeight: 38 }}>
              <Icon name="search" size={15} />
              <input
                type="search"
                placeholder="Filtrer par joueur ou poste…"
                aria-label="Filtrer les données RPE par joueur ou poste"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  aria-label="Effacer la recherche"
                  onClick={() => setSearch('')}
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="rpe-filter-grid">
            <div className="field">
              <span className="field-label">Ligne</span>
              <div className="chip-group">
                {(
                  [
                    ['all', 'Toutes'],
                    ['Avant', 'Avants'],
                    ['Trois-quarts', 'Trois-quarts']
                  ] as ['all' | LigneRugby, string][]
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    className="chip"
                    aria-pressed={ligneFilter === v}
                    onClick={() => setLigneFilter(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="rpe-flt-poste">Poste</label>
              <select
                id="rpe-flt-poste"
                className="select"
                style={{ minHeight: 36, padding: '5px 11px', fontSize: 13 }}
                value={posteFilter}
                onChange={e => setPosteFilter(e.target.value)}
              >
                <option value="all">Tous les postes ({allPostes.length})</option>
                {allPostes.map(po => (
                  <option key={po} value={po}>
                    {po}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="rpe-flt-type">Type de séance</label>
              <select
                id="rpe-flt-type"
                className="select"
                style={{ minHeight: 36, padding: '5px 11px', fontSize: 13 }}
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value as 'all' | TypeSeanceSrpe)}
              >
                <option value="all">Tous types</option>
                {TYPES_SEANCE_SRPE.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="rpe-flt-statut">Statut médical</label>
              <select
                id="rpe-flt-statut"
                className="select"
                style={{ minHeight: 36, padding: '5px 11px', fontSize: 13 }}
                value={statutFilter}
                onChange={e =>
                  setStatutFilter(e.target.value as 'all' | 'apte' | 'amenage' | 'indispo')
                }
              >
                <option value="all">Tous statuts</option>
                <option value="apte">Aptes uniquement</option>
                <option value="amenage">Reprise aménagée</option>
                <option value="indispo">Indispos / Carton Bleu</option>
              </select>
            </div>
          </div>

          {/* Filtre rapide par zone ACWR */}
          <div className="row-between" style={{ gap: 8 }}>
            <div className="chip-group" role="group" aria-label="Filtrer par zone ACWR">
              <button
                type="button"
                className="chip"
                aria-pressed={zoneFilter === 'all'}
                onClick={() => setZoneFilter('all')}
              >
                Toutes zones
              </button>
              {(['ok', 'warn', 'danger', 'under'] as Exclude<AcwrZone, 'unknown'>[]).map(z => (
                <button
                  key={z}
                  type="button"
                  className="chip"
                  aria-pressed={zoneFilter === z}
                  onClick={() => setZoneFilter(cur => (cur === z ? 'all' : z))}
                >
                  {ZONE_LABEL[z]} ({countZone(z)})
                </button>
              ))}
            </div>

            {hasActiveFilter && (
              <button type="button" className="btn sm ghost" onClick={resetFilters}>
                Réinitialiser filtres
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Bloc Analyse : 6 KPI cliquables + Graphique de charge multi-courbes */}
      <div className="stack" style={{ gap: 18 }} data-tour="rpe-analysis-zone" data-tour-id="rpe-analysis-zone">
      {/* Les 6 rectangles KPI cliquables */}
      <section className="sec" data-tour="rpe-kpi-grid" data-tour-id="rpe-kpi-grid">
        <KpiGrid className="kpi-6" items={kpiTiles} />
        {countZone('danger') > 0 && (
          <div
            className="info-banner"
            role="status"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)', fontWeight: 600 }}
          >
            <Icon name="alert" size={16} />
            <span>
              <strong>Zone rouge (ACWR ≥ 1,50) :</strong>{' '}
              {allSnaps
                .filter(x => x.zone === 'danger')
                .map(x => x.p.nomComplet)
                .join(', ')}
            </span>
          </div>
        )}
      </section>

      {/* Graphique de charge modifiable avec 3 onglets Équipe · Poste · Joueur */}
      <section className="card" style={{ gap: 14 }} data-tour="rpe-chart-card" data-tour-id="rpe-chart-card">
        <div className="row-between" style={{ gap: 10 }}>
          <div>
            <h2 className="sec-title">Graphique de charge</h2>
            <div className="small muted">
              Filtre modifiable · {chartScopeLabel} · touchez ou survolez pour lire chaque journée
            </div>
          </div>

          <div data-tour="rpe-wellness-analysis" data-tour-id="rpe-wellness-analysis">
            <Seg
              ariaLabel="Portée du graphique de charge"
              value={chartLevel}
              onChange={next => {
                setChartLevel(next)
                setRpeAnalysisFocus(activeChartJoueurId || null, next)
                emitTourAction('rpe_wellness_analysis_viewed')
              }}
              options={[
                { value: 'equipe', label: 'Équipe' },
                { value: 'poste', label: 'Poste' },
                { value: 'joueur', label: 'Joueur' }
              ]}
            />
          </div>
        </div>

        {chartLevel === 'poste' && (
          <div className="field" style={{ maxWidth: 340 }}>
            <label htmlFor="lc-poste-pick">Choisir un poste</label>
            <select
              id="lc-poste-pick"
              className="select"
              value={activeChartPoste}
              onChange={e => setChartPoste(e.target.value)}
            >
              {trackedPostes.map(po => (
                <option key={po} value={po}>
                  {po} ({filteredSquad.filter(p => p.poste === po).length} joueurs)
                </option>
              ))}
            </select>
          </div>
        )}

        {chartLevel === 'joueur' && (
          <div className="field" style={{ maxWidth: 360 }}>
            <label htmlFor="lc-player-pick">Choisir un joueur</label>
            <select
              id="lc-player-pick"
              className="select"
              value={activeChartJoueurId}
              onChange={e => {
                setChartJoueur(e.target.value)
                setRpeAnalysisFocus(e.target.value || null, chartLevel)
              }}
            >
              {sortedTrackedForSelect.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nomComplet} · {p.poste}
                </option>
              ))}
            </select>
          </div>
        )}

        <LoadChart
          id="collectif"
          entries={chartSrpe}
          wellness={wellness}
          players={chartPlayers}
          injuries={chartInjuries}
          scopeLabel={chartScopeLabel}
          zero={zero}
          refDate={today}
        />
      </section>
      </div>

      {/* Heatmap ACWR 14j & Tableau de risque regroupés pour le suivi collectif */}
      <div className="stack" style={{ gap: 16 }} data-tour="rpe-heatmap-risk" data-tour-id="rpe-heatmap-risk">
      {/* Heatmap ACWR — 14 derniers jours */}
      {visibleSnaps.length > 0 && (
        <Fold
          title="Heatmap ACWR — 14 derniers jours"
          count={visibleSnaps.length}
          preview="un carré par jour de séance"
          defaultOpen
        >
          <div ref={heatRef} className="heat-wrap" role="region" aria-label="Heatmap ACWR" tabIndex={0}>
            <table className="heat">
              <thead>
                <tr>
                  <th scope="col">Joueur</th>
                  {heatDays.map(dd => (
                    <th key={dd} scope="col" className="num">
                      {dd.slice(8, 10)}/{dd.slice(5, 7)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heatRows.map(({ p, cells }) => (
                  <tr key={p.id}>
                    <th scope="row">
                      <button
                        type="button"
                        className="heat-name"
                        onClick={() => openPlayerSheet(p.id)}
                      >
                        {p.nom} {p.prenom[0]}.
                      </button>
                    </th>
                    {cells.map((v, k) => (
                      <td
                        key={k}
                        onClick={() =>
                          toast(
                            `${p.nomComplet} · ${fmtDateShort(heatDays[k])} : ${
                              v === undefined
                                ? 'repos'
                                : v === null
                                ? 'moins de 7 saisies (pas de ratio)'
                                : `ACWR ${fmtDec(v)} · ${ZONE_LABEL[acwrZone(v)].toLowerCase()}`
                            }`
                          )
                        }
                        title={
                          v === undefined
                            ? 'Repos'
                            : v === null
                            ? 'Moins de 7 saisies'
                            : `ACWR ${fmtDec(v)}`
                        }
                        style={v ? { background: heatBg(v) } : undefined}
                        className={v === undefined ? 'rest' : v === null ? 'na' : 'num'}
                      >
                        {v === undefined ? '' : v === null ? '·' : fmtDec(v, 1)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="heat-leg small muted">
            <span>
              <i style={{ background: 'var(--under)' }} /> &lt; 0,80
            </span>
            <span>
              <i style={{ background: 'var(--ok)' }} /> 0,80–1,30
            </span>
            <span>
              <i style={{ background: 'var(--warn)' }} /> 1,30–1,50
            </span>
            <span>
              <i style={{ background: 'var(--bad)' }} /> ≥ 1,50
            </span>
            <span>· case vide = repos · point = &lt; 7 saisies</span>
          </div>
        </Fold>
      )}

      {/* Tableau de risque complet + Export CSV */}
      <div data-tour="rpe-risk-table" data-tour-id="rpe-risk-table">
        <Fold
          title="Tableau de risque"
          count={visibleSnaps.length}
          preview="effectif filtré, trié par ACWR décroissant"
          defaultOpen
        >
        {visibleSnaps.length === 0 ? (
          <div className="empty-state">Aucun joueur suivi ne correspond aux filtres actifs.</div>
        ) : (
          <>
            <div className="table-wrap" style={{ padding: 0 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Joueur</th>
                    <th>Poste</th>
                    <th className="td-num">RPE {period}j</th>
                    <th>Risque</th>
                    <th className="td-num">ACWR</th>
                    <th className="td-num">Aiguë</th>
                    <th className="td-num">Chronique</th>
                    <th className="td-num">Monotonie</th>
                    <th className="td-num">Contrainte</th>
                    <th className="td-num">Hooper</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSnaps.map(({ p, snap, zone, rpeAvg, hooper }) => (
                    <tr
                      key={p.id}
                      className="clickable"
                      onClick={() => openPlayerSheet(p.id)}
                    >
                      <td>
                        <strong>{p.nomComplet}</strong>
                      </td>
                      <td className="small muted">{p.poste}</td>
                      <td className="td-num">{rpeAvg === null ? '—' : fmtDec(rpeAvg, 1)}</td>
                      <td>
                        <span style={{ color: ZONE_COLOR[zone], fontWeight: 600, fontSize: 12.5 }}>
                          {ZONE_LABEL[zone]}
                        </span>
                      </td>
                      <td className="td-num" style={{ fontWeight: 700 }}>
                        {fmtDec(snap.acwr)}
                      </td>
                      <td className="td-num">{nf(Math.round(snap.acute))} UA</td>
                      <td className="td-num">{nf(Math.round(snap.chronic))} UA</td>
                      <td className="td-num">{fmtDec(snap.monotony)}</td>
                      <td className="td-num">{nf(Math.round(snap.strain))} UA</td>
                      <td className="td-num">
                        {hooper ? (
                          <span className={`pill ${hooper.tone} num`} style={{ fontSize: 11.5 }}>
                            {hooper.total}/28
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn sm ghost" onClick={() => exportCsv('snap')}>
                <Icon name="download" size={14} />
                Export instantané (CSV)
              </button>
              <button type="button" className="btn sm ghost" onClick={() => exportCsv('all')}>
                <Icon name="download" size={14} />
                Toutes les séances 35j (CSV)
              </button>
            </div>
          </>
        )}
        </Fold>
      </div>
      </div>

      {/* Vue par poste */}
      {trackedPostes.length > 0 && (
        <Fold
          title="Vue par poste"
          count={trackedPostes.length}
          preview={`RPE moyen (${period}j) & statut par poste rugby`}
        >
          <div className="stack" style={{ gap: 14 }}>
            {trackedPostes.map(po => {
              const rows = visibleSnaps.filter(x => x.p.poste === po)
              if (!rows.length) return null
              const ids = new Set(rows.map(x => x.p.id))
              const rs = effectiveWindow
                .filter(e => ids.has(e.joueurId) && e.date >= periodSince && rpeOk(e))
                .map(e => e.rpe)
              return (
                <div key={po} className="stack" style={{ gap: 6 }}>
                  <div className="row-between small">
                    <strong>{po}</strong>
                    <span className="muted num">
                      RPE moyen ({period}j) : <strong>{rs.length ? fmtDec(mean(rs), 1) : '—'}</strong>
                    </span>
                  </div>
                  <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
                    {rows.map(({ p, snap, zone }) => (
                      <button
                        key={p.id}
                        type="button"
                        className="li"
                        onClick={() => openPlayerSheet(p.id)}
                      >
                        <Avatar player={p} size="sm" />
                        <span className="li-main">
                          <b>{p.nomComplet}</b>
                          <span className="num">
                            ACWR {fmtDec(snap.acwr)} · aiguë {Math.round(snap.acute)} UA · chronique{' '}
                            {Math.round(snap.chronic)} UA
                          </span>
                        </span>
                        <span className="li-end">
                          <span style={{ color: ZONE_COLOR[zone], fontWeight: 600, fontSize: 12.5 }}>
                            {ZONE_LABEL[zone]}
                          </span>
                          <Icon name="chevr" size={14} />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </Fold>
      )}

      {/* Joueurs sans RPE sur 35 jours */}
      {withoutRpe.length > 0 && (
        <Fold
          title="Joueurs de l’effectif sans RPE sur 35 jours"
          count={withoutRpe.length}
          preview="suivi manquant sur le périmètre"
        >
          <div className="small muted">
            {withoutRpe.map(p => p.nomComplet).join(', ')}.
          </div>
        </Fold>
      )}

      <div className="info-banner">
        <Icon name="info" size={16} />
        <span>
          <strong>Repère clinique :</strong> {REFERENTIELS_CONDITIONNELS.srpeAcwr.avertissement}
        </span>
      </div>
    </div>
  )
}

/* ---------- 2. Onglet Séances (Rugby Terrain) ---------- */

function SessionsPanel({
  sessions,
  hideTopCreate = false,
  highlightedSessionId = null,
  highlightedAt = 0,
  rpeNavigationLocked = false,
  onLogRpeFromSession
}: {
  sessions: TrainingSession[]
  hideTopCreate?: boolean
  highlightedSessionId?: string | null
  highlightedAt?: number
  rpeNavigationLocked?: boolean
  onLogRpeFromSession: (s: TrainingSession) => void
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'Planifiée' | 'Réalisée'>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | TypeSeanceSrpe>('all')
  const [flashId, setFlashId] = useState<string | null>(null)
  const highlightedCardRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!highlightedSessionId || !highlightedAt) return
    setStatusFilter('all')
    setTypeFilter('all')
    setFlashId(highlightedSessionId)
    const raf = window.requestAnimationFrame(() => {
      highlightedCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
    const timer = window.setTimeout(() => {
      setFlashId(cur => (cur === highlightedSessionId ? null : cur))
    }, 3200)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer)
    }
  }, [highlightedSessionId, highlightedAt])

  const filtered = sessions.filter(s => {
    if (statusFilter !== 'all' && s.statut !== statusFilter) return false
    if (typeFilter !== 'all' && s.typeSeance !== typeFilter) return false
    return true
  })

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row-between" style={{ gap: 10 }}>
        <div className="chip-group">
          {(['all', 'Planifiée', 'Réalisée'] as const).map(st => (
            <button
              key={st}
              type="button"
              className="chip"
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? `Toutes (${sessions.length})` : st}
            </button>
          ))}
          {TYPES_SEANCE_SRPE.map(t => (
            <button
              key={t}
              type="button"
              className="chip"
              aria-pressed={typeFilter === t}
              onClick={() => setTypeFilter(cur => (cur === t ? 'all' : t))}
            >
              {t}
            </button>
          ))}
        </div>

        {!hideTopCreate && (
          <button
            type="button"
            className="btn sm primary"
            onClick={() => openQuickCreate('seances')}
          >
            <Icon name="plus" size={14} />
            Nouvelle séance
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          Aucune séance planifiée ou réalisée sur ce périmètre. Utilisez « + Créer » → Séances.
        </div>
      ) : (
        <div className="stack" style={{ gap: 14 }}>
          {filtered.map(sess => {
            const isRecent = sess.id === highlightedSessionId
            const isFlashing = sess.id === flashId
            return (
            <article
              key={sess.id}
              ref={isRecent ? highlightedCardRef : undefined}
              className={`card${isFlashing ? ' session-created-flash' : ''}`}
              style={{ gap: 12 }}
            >
              <div className="row-between">
                <div>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <h3 className="card-title">{sess.titre}</h3>
                    {isRecent && <span className="pill ok">Nouvelle</span>}
                  </div>
                  <div className="small muted num">
                    {fmtDateShort(sess.date)} à {sess.heure.replace(':', 'h')} · {sess.terrain} ·{' '}
                    {sess.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}
                  </div>
                </div>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <span className="pill muted">{sess.typeSeance}</span>
                  <span className={`pill ${sess.statut === 'Réalisée' ? 'ok' : 'blue'}`}>
                    {sess.statut}
                  </span>
                </div>
              </div>

              <div className="form-grid cols-3 small">
                <div className="card-elev">
                  <div className="muted">Durée totale</div>
                  <strong className="num">{sess.dureeMin} min</strong>
                </div>
                <div className="card-elev">
                  <div className="muted">RPE cible pondéré</div>
                  <strong className="num">{fmtDec(sess.rpeCible, 1)} / 10</strong>
                </div>
                <div className="card-elev">
                  <div className="muted">Charge estimée</div>
                  <strong className="num">{nf(sess.chargeEstimeeUA)} UA</strong>
                </div>
              </div>

              {sess.blocs.length > 0 && (
                <div className="card-elev stack" style={{ gap: 6 }}>
                  <span className="small muted" style={{ fontWeight: 600 }}>
                    Déroulé ({sess.blocs.length} bloc{sess.blocs.length > 1 ? 's' : ''})
                  </span>
                  {sess.blocs.map(b => (
                    <div key={b.id} className="row-between small">
                      <span>
                        <strong>{b.nom}</strong>{' '}
                        <span className="muted">({b.categorie})</span>
                      </span>
                      <span className="num muted">
                        {b.dureeMin} min · RPE {b.rpe} · {Math.round(b.dureeMin * b.rpe)} UA
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {sess.objectif && <div className="small muted">{sess.objectif}</div>}

              <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => toggleTrainingSessionStatus(sess.id)}
                >
                  <Icon name="check" size={14} />
                  {sess.statut === 'Réalisée' ? 'Repasser Planifiée' : 'Marquer Réalisée'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  data-tour-locked={rpeNavigationLocked ? 'Disponible en démo libre' : undefined}
                  onClick={() => onLogRpeFromSession(sess)}
                >
                  <Icon name="activity" size={14} />
                  Saisir les RPE
                </button>
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => deleteTrainingSession(sess.id)}
                >
                  <Icon name="trash" size={13} />
                  Supprimer
                </button>
              </div>
            </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ---------- 3. Saisie & Suivi Wellness (Hooper 1–7) ---------- */

function HooperEntryForm() {
  const { players, wellness, teamScope, demoCreatedPlayerId } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const poolIds = new Set(pool.map(p => p.id))
  const byId = new Map(players.map(p => [p.id, p]))

  const [joueurId, setJoueurId] = useState(() =>
    demoCreatedPlayerId && pool.some(p => p.id === demoCreatedPlayerId)
      ? demoCreatedPlayerId
      : pool[0]?.id ?? ''
  )
  useEffect(() => {
    if (demoCreatedPlayerId && pool.some(p => p.id === demoCreatedPlayerId)) {
      setJoueurId(demoCreatedPlayerId)
    }
  }, [demoCreatedPlayerId, players, teamScope])
  const [date, setDate] = useState(todayIso())
  const [vals, setVals] = useState({ sommeil: 2, fatigue: 2, stress: 2, courbatures: 2 })
  const [note, setNote] = useState('')

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const evalRes = evaluateHooper(vals)

  const recentWellness = useMemo(
    () =>
      wellness
        .filter(w => poolIds.has(w.joueurId))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 15),
    [wellness, teamScope, players]
  )

  return (
    <div className="stack" style={{ gap: 18 }}>
      <section className="card">
        <div className="row-between">
          <div>
            <h3 className="card-title">Indice de Hooper (4 curseurs · 1–7)</h3>
            <div className="small muted">
              Total 4–28 · 1 = Optimal → 7 = Très dégradé · alerte dès total ≥ 18 ou item ≥ 6
            </div>
          </div>
          <Ring
            value={evalRes.total / 28}
            size={54}
            stroke={5.5}
            color={
              evalRes.tone === 'bad'
                ? 'var(--bad)'
                : evalRes.tone === 'warn'
                ? 'var(--warn)'
                : 'var(--ok)'
            }
          >
            <span className="num">{evalRes.total}</span>
          </Ring>
        </div>

        {evalRes.isAlert && (
          <div
            className="info-banner"
            role="alert"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)', fontWeight: 600 }}
          >
            <Icon name="alert" size={16} />
            <span>
              <strong>Alerte Hooper :</strong> {evalRes.reason} — adapter la séance et croiser avec
              l’ACWR.
            </span>
          </div>
        )}

        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="hp-plr">Athlète</label>
            <select
              id="hp-plr"
              className="select"
              value={effectiveJoueurId}
              onChange={e => setJoueurId(e.target.value)}
            >
              {pool.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nomComplet} · {p.poste}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="hp-date">Date</label>
            <input
              id="hp-date"
              type="date"
              className="input"
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-2">
          {HOOPER_LABELS.map(item => (
            <div key={item.key} className="card-elev stack" style={{ gap: 8 }}>
              <div className="row-between">
                <strong>
                  {item.label}{' '}
                  <span
                    className={`pill ${vals[item.key] >= 6 ? 'bad' : 'muted'} num`}
                    style={{ marginLeft: 4, fontSize: 11 }}
                  >
                    {vals[item.key]}/7
                  </span>
                </strong>
                <span className="small muted">
                  {item.minText} → {item.maxText}
                </span>
              </div>
              <input
                type="range"
                aria-label={`Curseur ${item.label}`}
                className="hooper-slider"
                min={1}
                max={7}
                step={1}
                value={vals[item.key]}
                onChange={e => setVals(cur => ({ ...cur, [item.key]: Number(e.target.value) }))}
              />
              <div className="scale-row">
                {[1, 2, 3, 4, 5, 6, 7].map(n => (
                  <button
                    key={n}
                    type="button"
                    className={`scale-btn ${n >= 6 ? 'danger' : ''}`}
                    aria-pressed={vals[item.key] === n}
                    onClick={() => setVals(cur => ({ ...cur, [item.key]: n }))}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="field">
          <label htmlFor="hp-note">Note facultative</label>
          <input
            id="hp-note"
            className="input"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Fatigue pro, sommeil court, raideur…"
          />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn primary"
            data-tour="rpe-wellness-submit"
            disabled={!effectiveJoueurId}
            onClick={() => {
              recordWellness({ joueurId: effectiveJoueurId, date, ...vals, note })
              setRpeAnalysisFocus(effectiveJoueurId, 'joueur')
              emitTourAction('rpe_wellness_submitted')
              setNote('')
            }}
          >
            <Icon name="check" size={16} />
            Enregistrer ({evalRes.total}/28)
          </button>
        </div>
      </section>

      {/* Dernières saisies Hooper */}
      {recentWellness.length > 0 && (
        <Fold title="Dernières saisies Wellness" count={recentWellness.length}>
          <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
            {recentWellness.map(w => {
              const p = byId.get(w.joueurId)
              if (!p) return null
              const ev = evaluateHooper(w)
              return (
                <button
                  key={w.id}
                  type="button"
                  className="li"
                  onClick={() => openPlayerSheet(p.id)}
                >
                  <Avatar player={p} size="sm" />
                  <span className="li-main">
                    <span className="row" style={{ gap: 6 }}>
                      <b>{p.nomComplet}</b>
                    </span>
                    <span className="num">
                      {fmtDateShort(w.date)} · Som {w.sommeil} · Fat {w.fatigue} · Str {w.stress} ·
                      Courb {w.courbatures}
                    </span>
                  </span>
                  <span className="li-end">
                    <span className={`pill ${ev.tone} num`}>{ev.total}/28</span>
                    <Icon name="chevr" size={14} />
                  </span>
                </button>
              )
            })}
          </div>
        </Fold>
      )}
    </div>
  )
}

/* ---------- 4. Saisie sRPE & Historique récent ---------- */

function SrpeEntryForm({
  prefill,
  onConsumePrefill
}: {
  prefill: ReturnType<typeof useApp>['srpePrefill']
  onConsumePrefill: () => void
}) {
  const { players, srpe, teamScope, demoCreatedPlayerId } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const poolIds = new Set(pool.map(p => p.id))
  const byId = new Map(players.map(p => [p.id, p]))

  const [joueurId, setJoueurId] = useState(() =>
    demoCreatedPlayerId && pool.some(p => p.id === demoCreatedPlayerId)
      ? demoCreatedPlayerId
      : pool[0]?.id ?? ''
  )
  useEffect(() => {
    if (demoCreatedPlayerId && pool.some(p => p.id === demoCreatedPlayerId)) {
      setJoueurId(demoCreatedPlayerId)
    }
  }, [demoCreatedPlayerId, players, teamScope])
  const [date, setDate] = useState(todayIso())
  const [typeSeance, setTypeSeance] = useState<TypeSeanceSrpe>('Terrain')
  const [rpe, setRpe] = useState(7)
  const [dureeMin, setDureeMin] = useState(75)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!prefill) return
    if (prefill.joueurId) setJoueurId(prefill.joueurId)
    setDate(prefill.date)
    setTypeSeance(prefill.typeSeance)
    setDureeMin(prefill.dureeMin)
    setRpe(prefill.rpe)
    setNote(prefill.note)
    onConsumePrefill()
  }, [prefill, onConsumePrefill])

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const chargeUA = Math.round(rpe * dureeMin)

  const recentEntries = useMemo(
    () =>
      srpe
        .filter(e => poolIds.has(e.joueurId))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 18),
    [srpe, teamScope, players]
  )

  return (
    <div className="stack" style={{ gap: 18 }}>
      <section className="card" data-tour="rpe-saisie-zone" data-tour-id="rpe-saisie-zone">
        <div className="row-between">
          <div>
            <h3 className="card-title">Saisie RPE &amp; Durée · Charge de séance</h3>
            <div className="small muted">
              Effort ressenti par le joueur (1–10) × durée en minutes = charge interne en Unités Arbitraires (UA)
            </div>
          </div>
          <span className="pill ok num rpe-formula-pill" style={{ fontSize: 13.5 }}>
            {fmtDec(rpe, rpe % 1 === 0 ? 0 : 1)} × {dureeMin} min = <strong>{chargeUA} UA</strong>
          </span>
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <label htmlFor="sr-plr">Athlète</label>
            <select
              id="sr-plr"
              className="select"
              value={effectiveJoueurId}
              onChange={e => setJoueurId(e.target.value)}
            >
              {pool.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nomComplet} · {p.poste}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="sr-date">Date</label>
            <input
              id="sr-date"
              type="date"
              className="input"
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sr-type">Type de séance</label>
            <select
              id="sr-type"
              className="select"
              value={typeSeance}
              onChange={e => setTypeSeance(e.target.value as TypeSeanceSrpe)}
            >
              {TYPES_SEANCE_SRPE.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="stack" style={{ gap: 14 }} data-tour="rpe-wellness-form">
          <div className="grid-2">
            <div className="card-elev stack" style={{ gap: 10 }}>
              <div className="row-between">
                <strong>Effort perçu (Borg CR-10)</strong>
                <span className="num" style={{ fontWeight: 700, color: rpeColorVar(rpe) }}>
                  {rpe}/10 · {BORG_CR10.find(b => b.valeur === Math.round(rpe))?.libelle ?? ''}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={rpe}
                className="hooper-slider"
                onChange={e => setRpe(Number(e.target.value))}
              />
              <div className="rpe-quick-row">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                  <button
                    key={n}
                    type="button"
                    className="rpe-num-btn num"
                    aria-pressed={Math.round(rpe) === n}
                    style={{ ['--rc' as string]: rpeColorVar(n) }}
                    onClick={() => setRpe(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="card-elev stack" style={{ gap: 10 }}>
              <div className="row-between">
                <strong>Durée (minutes)</strong>
                <span className="num" style={{ fontWeight: 700 }}>
                  {dureeMin} min
                </span>
              </div>
              <div className="chip-group">
                {[45, 60, 75, 80, 90].map(m => (
                  <button
                    key={m}
                    type="button"
                    className="chip num"
                    aria-pressed={dureeMin === m}
                    onClick={() => setDureeMin(m)}
                  >
                    {m}'
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={0}
                max={240}
                className="input num"
                value={dureeMin}
                onChange={e => setDureeMin(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="sr-note">Note facultative</label>
            <input
              id="sr-note"
              className="input"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Opposition collective, travail vitesse…"
            />
          </div>

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn primary"
              data-tour="rpe-wellness-submit"
              data-tour-id="rpe-wellness-submit"
              disabled={!effectiveJoueurId}
              onClick={() => {
                recordSrpe({ joueurId: effectiveJoueurId, date, typeSeance, rpe, dureeMin, note })
                setRpeAnalysisFocus(effectiveJoueurId, 'joueur')
                emitTourAction('rpe_wellness_submitted')
                setNote('')
              }}
            >
              <Icon name="check" size={16} />
              Enregistrer ({chargeUA} UA)
            </button>
          </div>
        </div>
      </section>

      {recentEntries.length > 0 && (
        <Fold title="Dernières saisies sRPE" count={recentEntries.length}>
          <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
            {recentEntries.map(e => {
              const p = byId.get(e.joueurId)
              if (!p) return null
              return (
                <div key={e.id} className="li">
                  <Avatar player={p} size="sm" />
                  <span className="li-main">
                    <span className="row" style={{ gap: 6 }}>
                      <b>{p.nomComplet}</b>
                    </span>
                    <span className="num">
                      {fmtDateShort(e.date)} · {e.typeSeance} · RPE {e.rpe} × {e.dureeMin} min
                    </span>
                  </span>
                  <span className="li-end">
                    <span className="pill muted num">{e.chargeUA} UA</span>
                    {!e.isDemo && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28 }}
                        aria-label="Supprimer cette saisie"
                        onClick={() => deleteSrpeEntry(e.id)}
                      >
                        <Icon name="trash" size={13} />
                      </button>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </Fold>
      )}
    </div>
  )
}
