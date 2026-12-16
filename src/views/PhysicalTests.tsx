// Onglet 4 : Tests physiques — 6 tests terrain SPR (Bronco, 30-15 IFT, Yo-Yo IR1, Sprints 10/20/40, 505 G/D, Broad Jump)
// Ergonomie inspirée de RCA Suivi (Perf.tsx) : Tableau / Saisir / Par joueur + finition Noir & Blanc sculptée.

import { useMemo, useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Seg, Sheet } from '../components/ui'
import { fmtDateShort, nf, todayIso } from '../constants'
import { calcAsymetrie505, calcBroncoMas, calcSprintMomentum, formatBronco, parseBroncoInput } from '../lib/calc'
import { exportTestsCsv } from '../lib/csvOvale'
import { exportTestsPdf } from '../lib/pdf'
import { TESTS_CATALOGUE } from '../lib/seed'
import {
  createTestCampaign,
  openPlayerSheet,
  scopedPlayers,
  upsertTestResult,
  useApp
} from '../store'

type SubTab = 'board' | 'entry' | 'player'
type SortKey = 'bronco' | 'vift' | 'yoyo' | 's10' | 's40' | 'asym505' | 'broad'

export default function PhysicalTests() {
  const { players, campaigns, testResults, teamScope } = useApp()
  const [subTab, setSubTab] = useState<SubTab>('board')
  const [campaignId, setCampaignId] = useState<string>(() => campaigns[campaigns.length - 1]?.id ?? campaigns[0]?.id ?? '')
  const [sortBy, setSortBy] = useState<SortKey>('bronco')
  const [selectedPid, setSelectedPid] = useState<string>('')
  const [newCampOpen, setNewCampOpen] = useState(false)

  const scoped = useMemo(() => scopedPlayers(players, teamScope), [players, teamScope])
  const scopedIds = useMemo(() => new Set(scoped.map(p => p.id)), [scoped])
  const byId = useMemo(() => new Map(players.map(p => [p.id, p])), [players])

  const activeCampaign = campaigns.find(c => c.id === campaignId) ?? campaigns[0]
  const effectiveCampId = activeCampaign?.id ?? ''

  const campResults = useMemo(() => {
    const list = testResults.filter(r => r.campagneId === effectiveCampId && scopedIds.has(r.joueurId))
    const valOf = (r: (typeof list)[number]): number => {
      switch (sortBy) {
        case 'bronco': return r.mesures.bronco1200?.tempsSecondes ?? 9999
        case 'vift': return -(r.mesures.ift30_15?.viftKmh ?? -1)
        case 'yoyo': return -(r.mesures.yoyoIr1?.distanceM ?? -1)
        case 's10': return r.mesures.sprints?.t10mS ?? 99
        case 's40': return r.mesures.sprints?.t40mS ?? 99
        case 'asym505': return r.mesures.test505?.asymetriePct ?? 99
        case 'broad': return -(r.mesures.broadJump?.distanceCm ?? -1)
      }
    }
    return [...list].sort((a, b) => valOf(a) - valOf(b))
  }, [testResults, effectiveCampId, scopedIds, sortBy])

  const testedPlayers = useMemo(() => {
    const ids = new Set(testResults.filter(r => scopedIds.has(r.joueurId)).map(r => r.joueurId))
    return scoped.filter(p => ids.has(p.id)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [testResults, scoped, scopedIds])

  const evolutionPid = selectedPid && scopedIds.has(selectedPid) ? selectedPid : testedPlayers[0]?.id ?? scoped[0]?.id ?? ''

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Protocole terrain · 6 tests de terrain uniquement</p>
          <h1 className="page-title">Tests physiques</h1>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => exportTestsCsv(campResults, players, activeCampaign?.nom ?? 'campagne')}
            disabled={!campResults.length}
          >
            <Icon name="download" size={14} />
            CSV
          </button>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => exportTestsPdf(campResults, players, activeCampaign?.nom ?? 'Campagne')}
            disabled={!campResults.length}
          >
            <Icon name="file" size={14} />
            PDF A4
          </button>
          <button type="button" className="btn sm primary" onClick={() => setNewCampOpen(true)}>
            <Icon name="plus" size={15} />
            Nouvelle campagne
          </button>
        </div>
      </div>

      <div className="row-between">
        <Seg
          ariaLabel="Vues tests physiques"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'board', label: 'Tableau', count: campResults.length },
            { value: 'entry', label: 'Saisir' },
            { value: 'player', label: 'Par joueur' }
          ]}
        />

        {subTab !== 'player' && (
          <select
            aria-label="Choisir une campagne"
            className="select"
            style={{ width: 'auto', minHeight: 36, borderRadius: 999, padding: '4px 14px' }}
            value={effectiveCampId}
            onChange={e => setCampaignId(e.target.value)}
          >
            {campaigns.map(c => (
              <option key={c.id} value={c.id}>
                {c.nom} · {fmtDateShort(c.date)}{c.isDemo ? ' (Démo)' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {subTab === 'board' && (
        <div className="stack" style={{ gap: 16 }}>
          <div className="chip-group">
            {(
              [
                ['bronco', 'Bronco 1 200 m'],
                ['vift', '30-15 IFT'],
                ['yoyo', 'Yo-Yo IR1'],
                ['s10', 'Sprint 10 m'],
                ['s40', 'Sprint 40 m'],
                ['asym505', '505 Asym.'],
                ['broad', 'Broad Jump']
              ] as [SortKey, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className="chip"
                aria-pressed={sortBy === k}
                onClick={() => setSortBy(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {campResults.length === 0 ? (
            <div className="empty-state">
              Aucun résultat sur cette campagne pour ce périmètre. Basculez sur « Saisir » pour entrer des mesures terrain.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Athlète</th>
                    <th style={{ textAlign: 'right' }}>Bronco / MAS</th>
                    <th style={{ textAlign: 'right' }}>30-15 IFT</th>
                    <th style={{ textAlign: 'right' }}>Yo-Yo IR1</th>
                    <th style={{ textAlign: 'right' }}>10 / 20 / 40 m</th>
                    <th style={{ textAlign: 'right' }}>Momentum</th>
                    <th style={{ textAlign: 'right' }}>505 G/D</th>
                    <th style={{ textAlign: 'right' }}>Broad Jump</th>
                  </tr>
                </thead>
                <tbody>
                  {campResults.map(r => {
                    const p = byId.get(r.joueurId)
                    const asym = r.mesures.test505?.asymetriePct
                    return (
                      <tr
                        key={r.id}
                        className="clickable"
                        onClick={() => {
                          setSelectedPid(r.joueurId)
                          setSubTab('player')
                        }}
                      >
                        <td>
                          <div className="row" style={{ gap: 10 }}>
                            {p && <Avatar player={p} size="sm" />}
                            <div>
                              <div className="row" style={{ gap: 6 }}>
                                <strong>{p?.nomComplet ?? r.joueurId}</strong>
                                {r.isDemo && <DemoBadge />}
                              </div>
                              <div className="small muted">{p?.poste ?? ''}</div>
                            </div>
                          </div>
                        </td>
                        <td className="td-num">
                          <strong>{r.mesures.bronco1200?.tempsFormate ?? '—'}</strong>
                          {r.mesures.bronco1200?.masKmhCalculee && (
                            <div className="small muted">{r.mesures.bronco1200.masKmhCalculee} km/h</div>
                          )}
                        </td>
                        <td className="td-num">
                          {r.mesures.ift30_15?.viftKmh ? `${nf(r.mesures.ift30_15.viftKmh, 1)} km/h` : '—'}
                        </td>
                        <td className="td-num">
                          {r.mesures.yoyoIr1?.distanceM ? (
                            <>
                              <strong>{r.mesures.yoyoIr1.distanceM} m</strong>
                              {r.mesures.yoyoIr1.palier && (
                                <div className="small muted">pal. {r.mesures.yoyoIr1.palier}</div>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="td-num small">
                          {r.mesures.sprints?.t10mS ?? '—'} / {r.mesures.sprints?.t20mS ?? '—'} /{' '}
                          {r.mesures.sprints?.t40mS ?? '—'} s
                        </td>
                        <td className="td-num small">
                          {r.mesures.sprints?.sprintMomentum10mKgMs
                            ? `${nf(r.mesures.sprints.sprintMomentum10mKgMs, 1)}`
                            : '—'}
                        </td>
                        <td className="td-num small">
                          <div>
                            {r.mesures.test505?.gaucheS ?? '—'} / {r.mesures.test505?.droiteS ?? '—'} s
                          </div>
                          {asym !== null && asym !== undefined && (
                            <span className={`pill ${asym >= 5 ? 'warn' : 'ok'}`} style={{ fontSize: 10.5 }}>
                              {nf(asym, 1)} %
                            </span>
                          )}
                        </td>
                        <td className="td-num">
                          <strong>
                            {r.mesures.broadJump?.distanceCm ? `${r.mesures.broadJump.distanceCm} cm` : '—'}
                          </strong>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Fold title="Catalogue des 6 tests terrain SPR" count={TESTS_CATALOGUE.length} preview="Bronco · 30-15 IFT · Yo-Yo IR1 · Sprints · 505 · Broad Jump">
            <div className="grid-3 resp">
              {TESTS_CATALOGUE.map(t => (
                <div key={t.id} className="card-elev stack" style={{ gap: 4 }}>
                  <div className="row-between">
                    <strong>{t.nom}</strong>
                    <span className="pill muted">{t.famille}</span>
                  </div>
                  <div className="small muted">{t.materiel} · {t.unite}</div>
                  {t.formule && <div className="small num">{t.formule}</div>}
                </div>
              ))}
            </div>
          </Fold>
        </div>
      )}

      {subTab === 'entry' && (
        <TestEntryForm campaignId={effectiveCampId} campaignDate={activeCampaign?.date ?? todayIso()} />
      )}

      {subTab === 'player' && (
        <PlayerEvolutionView
          playerId={evolutionPid}
          onChangePlayer={setSelectedPid}
          pool={scoped}
        />
      )}

      <DemoWarningBanner text="Les campagnes Août et Décembre 2026 marquées « Démo » contiennent des résultats simulés ; toute nouvelle saisie est enregistrée directement dans Supabase." />

      {newCampOpen && (
        <NewCampaignModal
          onClose={() => setNewCampOpen(false)}
          onCreated={id => {
            setCampaignId(id)
            setSubTab('entry')
          }}
        />
      )}
    </div>
  )
}

function TestEntryForm({ campaignId, campaignDate }: { campaignId: string; campaignDate: string }) {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [date, setDate] = useState(campaignDate || todayIso())
  const [broncoStr, setBroncoStr] = useState('')
  const [vift, setVift] = useState('')
  const [yoyoM, setYoyoM] = useState('')
  const [yoyoPal, setYoyoPal] = useState('')
  const [t10, setT10] = useState('')
  const [t20, setT20] = useState('')
  const [t40, setT40] = useState('')
  const [g505, setG505] = useState('')
  const [d505, setD505] = useState('')
  const [broad, setBroad] = useState('')

  const selectedPlayer = pool.find(p => p.id === joueurId)
  const broncoSec = parseBroncoInput(broncoStr)
  const mas = calcBroncoMas(broncoSec)
  const num = (v: string) => {
    const n = Number(v.replace(',', '.'))
    return v.trim() && Number.isFinite(n) ? n : null
  }
  const momentum = calcSprintMomentum(selectedPlayer?.anthropometrie.poidsKg, num(t10))
  const asym = calcAsymetrie505(num(g505), num(d505))

  const handleSave = () => {
    if (!campaignId || !joueurId) return
    upsertTestResult({
      campagneId: campaignId,
      joueurId,
      date,
      broncoSec,
      viftKmh: num(vift),
      yoyoDistM: num(yoyoM),
      yoyoPalier: yoyoPal.trim() || null,
      t10mS: num(t10),
      t20mS: num(t20),
      t40mS: num(t40),
      t505GaucheS: num(g505),
      t505DroiteS: num(d505),
      broadJumpCm: num(broad)
    })
    setBroncoStr('')
    setVift('')
    setYoyoM('')
    setYoyoPal('')
    setT10('')
    setT20('')
    setT40('')
    setG505('')
    setD505('')
    setBroad('')
  }

  return (
    <section className="card">
      <div>
        <h3 className="card-title">Saisie terrain · 6 tests SPR</h3>
        <div className="small muted">Enregistrement direct Supabase · calculs MAS, Momentum 10 m et Asymétrie 505 automatiques.</div>
      </div>

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="te-plr">Athlète</label>
          <select id="te-plr" className="select" value={joueurId} onChange={e => setJoueurId(e.target.value)}>
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {p.nomComplet} · {p.poste}{p.anthropometrie.poidsKg ? ` (${p.anthropometrie.poidsKg} kg)` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="te-date">Date de mesure</label>
          <input id="te-date" type="date" className="input" value={date} onChange={e => setDate(e.target.value)} />
        </div>
      </div>

      <div className="form-grid cols-3">
        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>1. Bronco 1 200 m</strong>
          <div className="field">
            <label htmlFor="te-bronco">Temps (mm:ss ou sec.)</label>
            <input id="te-bronco" className="input num" placeholder="5:18" value={broncoStr} onChange={e => setBroncoStr(e.target.value)} />
          </div>
          <div className="small muted num">
            {mas ? `MAS : ${mas.ms} m/s (${mas.kmh} km/h)` : 'MAS calculée automatiquement'}
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>2. 30-15 IFT</strong>
          <div className="field">
            <label htmlFor="te-vift">VIFT (km/h)</label>
            <input id="te-vift" className="input num" placeholder="19.5" value={vift} onChange={e => setVift(e.target.value)} />
          </div>
          <div className="small muted">Repère : 20,1–21,1 km/h</div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>3. Yo-Yo IR1</strong>
          <div className="form-grid cols-2">
            <div className="field">
              <label htmlFor="te-yoyo-m">Distance (m)</label>
              <input id="te-yoyo-m" className="input num" placeholder="1560" value={yoyoM} onChange={e => setYoyoM(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="te-yoyo-p">Palier</label>
              <input id="te-yoyo-p" className="input num" placeholder="17.4" value={yoyoPal} onChange={e => setYoyoPal(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>4. Sprints 10 / 20 / 40 m</strong>
          <div className="form-grid cols-3">
            <div className="field">
              <label htmlFor="te-10">10 m (s)</label>
              <input id="te-10" className="input num" placeholder="1.78" value={t10} onChange={e => setT10(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="te-20">20 m (s)</label>
              <input id="te-20" className="input num" placeholder="3.05" value={t20} onChange={e => setT20(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="te-40">40 m (s)</label>
              <input id="te-40" className="input num" placeholder="5.42" value={t40} onChange={e => setT40(e.target.value)} />
            </div>
          </div>
          <div className="small muted num">
            {momentum
              ? `Momentum 10 m : ${momentum} kg·m/s`
              : selectedPlayer?.anthropometrie.poidsKg
              ? `Poids ${selectedPlayer.anthropometrie.poidsKg} kg prêt`
              : 'Poids non renseigné'}
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>5. Test 505 (G/D)</strong>
          <div className="form-grid cols-2">
            <div className="field">
              <label htmlFor="te-505g">Gauche (s)</label>
              <input id="te-505g" className="input num" placeholder="2.46" value={g505} onChange={e => setG505(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="te-505d">Droite (s)</label>
              <input id="te-505d" className="input num" placeholder="2.49" value={d505} onChange={e => setD505(e.target.value)} />
            </div>
          </div>
          <div className="small muted num">
            {asym !== null ? `Asymétrie : ${asym} %` : 'Asymétrie calculée en %'}
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>6. Broad Jump</strong>
          <div className="field">
            <label htmlFor="te-broad">Distance (cm)</label>
            <input id="te-broad" className="input num" placeholder="224" value={broad} onChange={e => setBroad(e.target.value)} />
          </div>
          <div className="small muted">Repère : 209–216 cm</div>
        </div>
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn primary" onClick={handleSave}>
          <Icon name="check" size={16} />
          Enregistrer les mesures
        </button>
      </div>
    </section>
  )
}

function PlayerEvolutionView({
  playerId,
  onChangePlayer,
  pool
}: {
  playerId: string
  onChangePlayer: (id: string) => void
  pool: ReturnType<typeof scopedPlayers>
}) {
  const { testResults, campaigns } = useApp()
  const campById = new Map(campaigns.map(c => [c.id, c.nom]))
  const player = pool.find(p => p.id === playerId)
  const history = testResults
    .filter(r => r.joueurId === playerId)
    .sort((a, b) => a.date.localeCompare(b.date))

  const prev = history.length >= 2 ? history[history.length - 2] : null
  const curr = history.length >= 1 ? history[history.length - 1] : null

  const deltaFmt = (a: number | null | undefined, b: number | null | undefined, lowerBetter: boolean, unit: string) => {
    if (a === null || a === undefined || b === null || b === undefined) return null
    const d = Math.round((b - a) * 100) / 100
    if (d === 0) return { label: `= 0 ${unit}`, tone: 'muted' as const }
    const improved = lowerBetter ? d < 0 : d > 0
    return {
      label: `${d > 0 ? '+' : ''}${d} ${unit}`,
      tone: improved ? ('ok' as const) : ('warn' as const)
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card row-between">
        <div className="row" style={{ flex: 1, gap: 12 }}>
          {player && <Avatar player={player} />}
          <select
            aria-label="Choisir un athlète"
            className="select"
            style={{ maxWidth: 340 }}
            value={playerId}
            onChange={e => onChangePlayer(e.target.value)}
          >
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {p.nomComplet} · {p.poste}
              </option>
            ))}
          </select>
        </div>
        {player && (
          <button type="button" className="btn sm ghost" onClick={() => openPlayerSheet(player.id)}>
            Fiche joueur
          </button>
        )}
      </div>

      {!curr ? (
        <div className="empty-state">Aucun test terrain enregistré pour cet athlète.</div>
      ) : (
        <>
          <div className="grid-3 resp">
            {[
              {
                title: 'Bronco 1 200 m',
                val: curr.mesures.bronco1200?.tempsFormate ?? '—',
                sub: curr.mesures.bronco1200?.masKmhCalculee
                  ? `MAS ${curr.mesures.bronco1200.masKmhCalculee} km/h`
                  : '',
                delta: deltaFmt(prev?.mesures.bronco1200?.tempsSecondes, curr.mesures.bronco1200?.tempsSecondes, true, 's')
              },
              {
                title: '30-15 IFT',
                val: curr.mesures.ift30_15?.viftKmh ? `${curr.mesures.ift30_15.viftKmh} km/h` : '—',
                sub: 'Vitesse intermittente',
                delta: deltaFmt(prev?.mesures.ift30_15?.viftKmh, curr.mesures.ift30_15?.viftKmh, false, 'km/h')
              },
              {
                title: 'Yo-Yo IR1',
                val: curr.mesures.yoyoIr1?.distanceM ? `${curr.mesures.yoyoIr1.distanceM} m` : '—',
                sub: curr.mesures.yoyoIr1?.palier ? `Palier ${curr.mesures.yoyoIr1.palier}` : '',
                delta: deltaFmt(prev?.mesures.yoyoIr1?.distanceM, curr.mesures.yoyoIr1?.distanceM, false, 'm')
              },
              {
                title: 'Sprint 10 / 40 m',
                val: `${curr.mesures.sprints?.t10mS ?? '—'} / ${curr.mesures.sprints?.t40mS ?? '—'} s`,
                sub: curr.mesures.sprints?.sprintMomentum10mKgMs
                  ? `Momentum ${curr.mesures.sprints.sprintMomentum10mKgMs} kg·m/s`
                  : 'Accélération & vitesse',
                delta: deltaFmt(prev?.mesures.sprints?.t10mS, curr.mesures.sprints?.t10mS, true, 's')
              },
              {
                title: 'Test 505 (G/D)',
                val: `${curr.mesures.test505?.gaucheS ?? '—'} / ${curr.mesures.test505?.droiteS ?? '—'} s`,
                sub:
                  curr.mesures.test505?.asymetriePct !== null && curr.mesures.test505?.asymetriePct !== undefined
                    ? `Asymétrie ${curr.mesures.test505.asymetriePct} %`
                    : '',
                delta: deltaFmt(prev?.mesures.test505?.asymetriePct, curr.mesures.test505?.asymetriePct, true, '%')
              },
              {
                title: 'Broad Jump',
                val: curr.mesures.broadJump?.distanceCm ? `${curr.mesures.broadJump.distanceCm} cm` : '—',
                sub: 'Puissance horizontale',
                delta: deltaFmt(prev?.mesures.broadJump?.distanceCm, curr.mesures.broadJump?.distanceCm, false, 'cm')
              }
            ].map(item => (
              <div key={item.title} className="card" style={{ gap: 6 }}>
                <div className="row-between">
                  <span className="kpi-label">{item.title}</span>
                  {item.delta && <span className={`pill ${item.delta.tone} num`}>{item.delta.label}</span>}
                </div>
                <div className="kpi-value">{item.val}</div>
                <div className="small muted">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Campagne</th>
                  <th>Date</th>
                  <th style={{ textAlign: 'right' }}>Bronco</th>
                  <th style={{ textAlign: 'right' }}>30-15 IFT</th>
                  <th style={{ textAlign: 'right' }}>Yo-Yo IR1</th>
                  <th style={{ textAlign: 'right' }}>10 m</th>
                  <th style={{ textAlign: 'right' }}>505 Asym.</th>
                  <th style={{ textAlign: 'right' }}>Broad Jump</th>
                </tr>
              </thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.id}>
                    <td>
                      <strong>{campById.get(h.campagneId) ?? h.campagneId}</strong>{' '}
                      {h.isDemo && <DemoBadge />}
                    </td>
                    <td className="num small muted">{h.date}</td>
                    <td className="td-num">{formatBronco(h.mesures.bronco1200?.tempsSecondes)}</td>
                    <td className="td-num">{h.mesures.ift30_15?.viftKmh ?? '—'}</td>
                    <td className="td-num">{h.mesures.yoyoIr1?.distanceM ? `${h.mesures.yoyoIr1.distanceM} m` : '—'}</td>
                    <td className="td-num">{h.mesures.sprints?.t10mS ? `${h.mesures.sprints.t10mS} s` : '—'}</td>
                    <td className="td-num">
                      {h.mesures.test505?.asymetriePct !== null && h.mesures.test505?.asymetriePct !== undefined
                        ? `${h.mesures.test505.asymetriePct} %`
                        : '—'}
                    </td>
                    <td className="td-num">{h.mesures.broadJump?.distanceCm ? `${h.mesures.broadJump.distanceCm} cm` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function NewCampaignModal({
  onClose,
  onCreated
}: {
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [nom, setNom] = useState('Reprise Janvier 2027')
  const [date, setDate] = useState(todayIso())

  return (
    <Sheet title="Nouvelle campagne terrain" subtitle="Stockage direct dans Supabase" onClose={onClose}>
      <div className="stack">
        <div className="field">
          <label htmlFor="nc-nom">Nom de la campagne *</label>
          <input id="nc-nom" className="input" value={nom} onChange={e => setNom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="nc-date">Date</label>
          <input id="nc-date" type="date" className="input" value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!nom.trim()}
            onClick={() => {
              const created = createTestCampaign(nom, date)
              onCreated(created.id)
              onClose()
            }}
          >
            Créer la campagne
          </button>
        </div>
      </div>
    </Sheet>
  )
}
