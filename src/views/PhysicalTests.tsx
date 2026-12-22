// Onglet 4 : Tests physiques — Strictement les 6 tests terrain SPR (testsPhysiquesCatalogue)
// Bronco 1 200 m, 30-15 IFT, Yo-Yo IR1, Sprints 10/20/40 m, Test 505 G/D, Broad Jump.
// Vues : Tableau / Comparaison (Août vs Décembre) / Saisir / Par joueur + barèmes Avants vs Trois-quarts & H/F.

import { useEffect, useMemo, useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Seg, Sheet } from '../components/ui'
import { fmtDateShort, nf, TEAM_SHORT, todayIso } from '../constants'
import { isDemoMode } from '../demo/demoConfig'
import { useDemoSession } from '../demo/demoSession'
import { emitTourAction } from '../demo/tourEvents'
import {
  broncoTargetFor,
  calcAsymetrie505,
  calcBroncoMas,
  calcSprintMomentum,
  compareMetric,
  formatBronco,
  getBroncoBenchmarks,
  isValidBroncoFormat,
  parseBroncoInput,
  sprint10mTargetFor
} from '../lib/calc'
import { exportTestsCsv } from '../lib/csvOvale'
import { exportTestsPdf } from '../lib/pdf'
import { TESTS_CATALOGUE } from '../lib/seed'
import {
  createTestCampaign,
  openPlayerSheet,
  scopedPlayers,
  setTestsSubTab,
  upsertTestResult,
  useApp
} from '../store'
import type { LigneRugby, TestResult } from '../types'

type SortKey = 'bronco' | 'vift' | 'yoyo' | 's10' | 's40' | 'asym505' | 'broad'

const meilleurSiOf = (testId: string): 'plus_bas' | 'plus_haut' =>
  TESTS_CATALOGUE.find(t => t.id === testId)?.meilleurSi ?? 'plus_haut'

function avgOf(values: (number | null | undefined)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v))
  if (!valid.length) return null
  return valid.reduce((a, b) => a + b, 0) / valid.length
}

export default function PhysicalTests() {
  const { players, campaigns, testResults, teamScope, testsSubTab: subTab } = useApp()
  const setSubTab = setTestsSubTab
  const [campaignId, setCampaignId] = useState<string>(
    () => campaigns[campaigns.length - 1]?.id ?? campaigns[0]?.id ?? ''
  )
  const [ligneFilter, setLigneFilter] = useState<'all' | LigneRugby>('all')
  const [sortBy, setSortBy] = useState<SortKey>('bronco')
  const [selectedPid, setSelectedPid] = useState<string>('')
  const [newCampOpen, setNewCampOpen] = useState(false)

  const scoped = useMemo(() => scopedPlayers(players, teamScope), [players, teamScope])
  const scopedIds = useMemo(() => new Set(scoped.map(p => p.id)), [scoped])
  const byId = useMemo(() => new Map(players.map(p => [p.id, p])), [players])

  const activeCampaign = campaigns.find(c => c.id === campaignId) ?? campaigns[0]
  const effectiveCampId = activeCampaign?.id ?? ''

  const allCampResults = useMemo(
    () => testResults.filter(r => r.campagneId === effectiveCampId && scopedIds.has(r.joueurId)),
    [testResults, effectiveCampId, scopedIds]
  )

  const campResults = useMemo(() => {
    const list = allCampResults.filter(r => {
      if (ligneFilter === 'all') return true
      return byId.get(r.joueurId)?.ligne === ligneFilter
    })
    const valOf = (r: TestResult): number => {
      switch (sortBy) {
        case 'bronco':
          return r.mesures.bronco1200?.tempsSecondes ?? 9999
        case 'vift':
          return -(r.mesures.ift30_15?.viftKmh ?? -1)
        case 'yoyo':
          return -(r.mesures.yoyoIr1?.distanceM ?? -1)
        case 's10':
          return r.mesures.sprints?.t10mS ?? 99
        case 's40':
          return r.mesures.sprints?.t40mS ?? 99
        case 'asym505':
          return r.mesures.test505?.asymetriePct ?? 99
        case 'broad':
          return -(r.mesures.broadJump?.distanceCm ?? -1)
      }
    }
    return [...list].sort((a, b) => valOf(a) - valOf(b))
  }, [allCampResults, ligneFilter, byId, sortBy])

  const testedPlayers = useMemo(() => {
    const ids = new Set(testResults.filter(r => scopedIds.has(r.joueurId)).map(r => r.joueurId))
    return scoped.filter(p => ids.has(p.id)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [testResults, scoped, scopedIds])

  const avantsRes = useMemo(
    () => allCampResults.filter(r => byId.get(r.joueurId)?.ligne === 'Avant'),
    [allCampResults, byId]
  )
  const backsRes = useMemo(
    () => allCampResults.filter(r => byId.get(r.joueurId)?.ligne === 'Trois-quarts'),
    [allCampResults, byId]
  )

  const evolutionPid =
    selectedPid && scopedIds.has(selectedPid)
      ? selectedPid
      : testedPlayers[0]?.id ?? scoped[0]?.id ?? ''

  const scopeLabel = teamScope === 'all' ? 'Tout le club' : TEAM_SHORT[teamScope]
  const isWomenScope = teamScope === 'team-f2f' || teamScope === 'team-fregx'
  const demoSession = useDemoSession()
  const isTourActive = isDemoMode && demoSession.active && demoSession.status === 'tutorial'
  const hasDemoTests = useMemo(
    () => campaigns.some(c => c.isDemo) || allCampResults.some(r => r.isDemo),
    [campaigns, allCampResults]
  )

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Protocole terrain SPR · 6 tests terrain uniquement</p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">Tests physiques</h1>
            {hasDemoTests && <DemoBadge label="DONNÉES DÉMO" />}
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <div className="row" data-tour="tests-export-group" data-tour-id="tests-export-group" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                emitTourAction('export_triggered')
                exportTestsCsv(campResults, players, activeCampaign?.nom ?? 'campagne')
              }}
              disabled={!campResults.length}
            >
              <Icon name="download" size={14} />
              CSV
            </button>
            <button
              type="button"
              className="btn sm ghost"
              data-tour="export-action"
              data-tour-id="export-action"
              onClick={() => {
                emitTourAction('export_triggered')
                exportTestsPdf(campResults, players, activeCampaign?.nom ?? 'Campagne')
              }}
              disabled={!campResults.length}
            >
              <Icon name="file" size={14} />
              PDF A4
            </button>
          </div>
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
          onChange={next => {
            setSubTab(next)
            if (next === 'compare') {
              emitTourAction('tests_compare_opened')
            } else if (next === 'entry') {
              emitTourAction('tests_entry_opened')
            }
          }}
          options={[
            { value: 'board', label: 'Tableau', count: campResults.length },
            { value: 'compare', label: 'Comparaison', dataTour: 'tests-compare-seg' },
            { value: 'entry', label: 'Saisir', dataTour: 'tests-entry-seg' },
            { value: 'player', label: 'Par joueur' }
          ]}
        />

        {(subTab === 'board' || subTab === 'entry') && (
          <select
            aria-label="Choisir une campagne"
            className="select"
            style={{ width: 'auto', maxWidth: '100%', minWidth: 0, minHeight: 36, borderRadius: 999, padding: '4px 14px' }}
            value={effectiveCampId}
            onChange={e => setCampaignId(e.target.value)}
          >
            {campaigns.map(c => (
              <option key={c.id} value={c.id}>
                {c.nom} · {fmtDateShort(c.date)}
              </option>
            ))}
          </select>
        )}
      </div>

      {subTab === 'board' && (
        <div className="stack" style={{ gap: 16 }}>
          {/* Filtre Avants / Trois-quarts + tri */}
          <div className="row-between" style={{ gap: 10 }}>
            <div className="chip-group">
              {(
                [
                  ['all', `Tous (${allCampResults.length})`],
                  ['Avant', `Avants (${avantsRes.length})`],
                  ['Trois-quarts', `Trois-quarts (${backsRes.length})`]
                ] as ['all' | LigneRugby, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className="chip"
                  aria-pressed={ligneFilter === k}
                  onClick={() => setLigneFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="chip-group">
              {(
                [
                  ['bronco', 'Bronco'],
                  ['vift', '30-15 IFT'],
                  ['yoyo', 'Yo-Yo IR1'],
                  ['s10', '10 m'],
                  ['s40', '40 m'],
                  ['asym505', '505 Asym.'],
                  ['broad', 'Broad Jump']
                ] as [SortKey, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className="chip"
                  style={{ fontSize: 12, padding: '5px 10px' }}
                  aria-pressed={sortBy === k}
                  onClick={() => setSortBy(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Synthèse Avants vs Trois-quarts si résultats présents */}
          {allCampResults.length > 0 && (
            <div className="grid-2">
              <LineSummaryCard
                title="Moyenne Avants"
                results={avantsRes}
                broncoBench={
                  isWomenScope
                    ? getBroncoBenchmarks().litteratureFemmes.Avant
                    : getBroncoBenchmarks().clubHommes.Avant
                }
                sprint10Bench={sprint10mTargetFor('Avant')}
              />
              <LineSummaryCard
                title="Moyenne Trois-quarts"
                results={backsRes}
                broncoBench={
                  isWomenScope
                    ? getBroncoBenchmarks().litteratureFemmes['Trois-quarts']
                    : getBroncoBenchmarks().clubHommes['Trois-quarts']
                }
                sprint10Bench={sprint10mTargetFor('Trois-quarts')}
              />
            </div>
          )}

          {campResults.length === 0 ? (
            <div className="empty-state">
              <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                Aucun résultat terrain enregistré — {scopeLabel}
              </div>
              <div>
                Les mesures terrain pour cette équipe seront affichées ici dès la première saisie (onglet « Saisir »).
              </div>
            </div>
          ) : (
            <div className="table-wrap" data-tour="tests-board-table">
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
                    const masMs = r.mesures.bronco1200?.masMsCalculee
                    const masKmh = r.mesures.bronco1200?.masKmhCalculee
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
                              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                                <strong>{p?.nomComplet ?? r.joueurId}</strong>
                              </div>
                              <div className="small muted">
                                {p ? `${p.ligne} · ${p.poste}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="td-num">
                          <strong>{r.mesures.bronco1200?.tempsFormate ?? '—'}</strong>
                          {(masMs || masKmh) && (
                            <div className="small muted">
                              {masMs ? `${nf(masMs, 2)} m/s` : '—'} · {masKmh ? `${nf(masKmh, 2)} km/h` : '—'}
                            </div>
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
                          {r.mesures.sprints?.sprintMomentum10mKgMs !== null &&
                          r.mesures.sprints?.sprintMomentum10mKgMs !== undefined ? (
                            <strong>{nf(r.mesures.sprints.sprintMomentum10mKgMs, 1)} kg·m/s</strong>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td className="td-num small">
                          <div>
                            {r.mesures.test505?.gaucheS ?? '—'} / {r.mesures.test505?.droiteS ?? '—'} s
                          </div>
                          {asym !== null && asym !== undefined && (
                            <span className={`pill ${asym >= 5 ? 'warn' : 'ok'}`} style={{ fontSize: 10.5 }}>
                              {nf(asym, 2)} %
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

          {/* Barèmes de référence terrain Avants vs Trois-quarts & H/F sur le Bronco */}
          <BenchmarksSection highlightWomen={isWomenScope} />
        </div>
      )}

      {subTab === 'compare' && (
        <CampaignComparisonView
          scopeLabel={scopeLabel}
          isWomenScope={isWomenScope}
          disableRowNavigate={isTourActive}
          onExportCsv={() => {
            emitTourAction('export_triggered')
            exportTestsCsv(campResults, players, activeCampaign?.nom ?? 'campagne')
          }}
          onExportPdf={() => {
            emitTourAction('export_triggered')
            exportTestsPdf(campResults, players, activeCampaign?.nom ?? 'Campagne')
          }}
          onSelectPlayer={pid => {
            setSelectedPid(pid)
            setSubTab('player')
          }}
        />
      )}

      {subTab === 'entry' && (
        <TestEntryForm campaignId={effectiveCampId} campaignDate={activeCampaign?.date ?? todayIso()} />
      )}

      {subTab === 'player' && (
        <PlayerEvolutionView
          playerId={evolutionPid}
          onChangePlayer={setSelectedPid}
          pool={scoped}
          scopeLabel={scopeLabel}
        />
      )}

      <DemoWarningBanner text="Les campagnes Pré-saison Août 2026 et Mi-saison Décembre 2026 contiennent des résultats de démonstration ; toute nouvelle saisie est intégrée au suivi terrain du club." />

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

function LineSummaryCard({
  title,
  results,
  broncoBench,
  sprint10Bench
}: {
  title: string
  results: TestResult[]
  broncoBench: string
  sprint10Bench: string
}) {
  const avgBronco = avgOf(results.map(r => r.mesures.bronco1200?.tempsSecondes))
  const avgVift = avgOf(results.map(r => r.mesures.ift30_15?.viftKmh))
  const avg10m = avgOf(results.map(r => r.mesures.sprints?.t10mS))
  const avgBroad = avgOf(results.map(r => r.mesures.broadJump?.distanceCm))

  return (
    <div className="card" style={{ padding: 16, gap: 10 }}>
      <div className="row-between">
        <strong>
          {title} <span className="muted num">({results.length})</span>
        </strong>
      </div>
      <div className="form-grid cols-2 small num">
        <div className="card-elev">
          <div className="muted">Bronco moy. · Repère {broncoBench}</div>
          <strong>{formatBronco(avgBronco)}</strong>
        </div>
        <div className="card-elev">
          <div className="muted">10 m moy. · {sprint10Bench}</div>
          <strong>{avg10m !== null ? `${nf(avg10m, 2)} s` : '—'}</strong>
        </div>
        <div className="card-elev">
          <div className="muted">30-15 IFT moy.</div>
          <strong>{avgVift !== null ? `${nf(avgVift, 1)} km/h` : '—'}</strong>
        </div>
        <div className="card-elev">
          <div className="muted">Broad Jump moy.</div>
          <strong>{avgBroad !== null ? `${Math.round(avgBroad)} cm` : '—'}</strong>
        </div>
      </div>
    </div>
  )
}

function BenchmarksSection({ highlightWomen }: { highlightWomen: boolean }) {
  const bronco = getBroncoBenchmarks()
  const iftItem = TESTS_CATALOGUE.find(t => t.id === 'ift-30-15')
  const sprintItem = TESTS_CATALOGUE.find(t => t.id === 'sprints-10-20-40')
  const broadItem = TESTS_CATALOGUE.find(t => t.id === 'broad-jump')
  const iftRep = iftItem?.reperes as { adultesEntraines?: string; note?: string } | null
  const sprintRep = sprintItem?.reperes as { subElite10m?: { Avant: string; 'Trois-quarts': string } } | null
  const broadRep = broadItem?.reperes as { clubDeveloppement?: string } | null

  return (
    <Fold
      title="Barèmes Avants vs Trois-quarts & Catalogue (6 tests terrain)"
      count={TESTS_CATALOGUE.length}
      preview="Bronco H/F · 30-15 IFT · Yo-Yo IR1 · Sprints · 505 · Broad Jump"
      defaultOpen={highlightWomen}
    >
      <div className="grid-2 small">
        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>Bronco 1 200 m — Barèmes Hommes / Femmes</strong>
          <table className="data-table" style={{ fontSize: 12.5 }}>
            <thead>
              <tr>
                <th>Référentiel</th>
                <th style={{ textAlign: 'right' }}>Avants</th>
                <th style={{ textAlign: 'right' }}>Trois-quarts</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Club Hommes (SPR)</td>
                <td className="td-num"><strong>{bronco.clubHommes.Avant}</strong></td>
                <td className="td-num"><strong>{bronco.clubHommes['Trois-quarts']}</strong></td>
              </tr>
              <tr>
                <td>Littérature Hommes</td>
                <td className="td-num">{bronco.litteratureHommes.Avant}</td>
                <td className="td-num">{bronco.litteratureHommes['Trois-quarts']}</td>
              </tr>
              <tr className={highlightWomen ? 'row-highlight' : undefined}>
                <td><strong>Littérature Femmes</strong></td>
                <td className="td-num"><strong>{bronco.litteratureFemmes.Avant}</strong></td>
                <td className="td-num"><strong>{bronco.litteratureFemmes['Trois-quarts']}</strong></td>
              </tr>
            </tbody>
          </table>
          <div className="muted num">Formule : MAS (m/s) = 1200 / (temps_s − 20,3) · km/h = MAS × 3,6</div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>Repères Vitesse, Endurance & Puissance terrain</strong>
          <div className="stack" style={{ gap: 6 }}>
            <div>
              <strong>Sprints 10 m (sub-élite) :</strong>{' '}
              <span className="num">
                Avants {sprintRep?.subElite10m?.Avant ?? '1,78 ± 0,07 s'} · Trois-quarts{' '}
                {sprintRep?.subElite10m?.['Trois-quarts'] ?? '1,68 ± 0,06 s'}
              </span>
              <div className="muted">
                Sprint Momentum = poidsKg × (10 / temps10mS) — calculé uniquement si poids renseigné.
              </div>
            </div>
            <div>
              <strong>30-15 IFT :</strong>{' '}
              <span className="num">{iftRep?.adultesEntraines ?? '20,1–21,1 km/h'}</span>
              {iftRep?.note && <div className="muted">{iftRep.note}</div>}
            </div>
            <div>
              <strong>Broad Jump :</strong>{' '}
              <span className="num">{broadRep?.clubDeveloppement ?? '209–216 cm'}</span>
            </div>
            <div>
              <strong>Test 505 (G/D) :</strong>{' '}
              <span className="muted num">Asymétrie (%) = |G − D| / max(G, D) × 100</span>
            </div>
            <div>
              <strong>Yo-Yo IR1 :</strong> <span className="muted">Distance (m) + palier (2×20 m)</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid-3 resp">
        {TESTS_CATALOGUE.map(t => (
          <div key={t.id} className="card-elev stack" style={{ gap: 4 }}>
            <div className="row-between">
              <strong>{t.nom}</strong>
              <span className="pill muted">{t.famille}</span>
            </div>
            <div className="small muted">
              {t.materiel} · {t.unite}
            </div>
            <div className="small muted">
              Meilleur si : <strong>{t.meilleurSi === 'plus_bas' ? 'plus bas ↓' : 'plus haut ↑'}</strong>
            </div>
            {t.formule && <div className="small num">{t.formule}</div>}
          </div>
        ))}
      </div>
    </Fold>
  )
}

function CampaignComparisonView({
  scopeLabel,
  isWomenScope,
  disableRowNavigate = false,
  onExportCsv,
  onExportPdf,
  onSelectPlayer
}: {
  scopeLabel: string
  isWomenScope: boolean
  disableRowNavigate?: boolean
  onExportCsv: () => void
  onExportPdf: () => void
  onSelectPlayer: (pid: string) => void
}) {
  const { players, campaigns, testResults, teamScope } = useApp()
  const sortedCamps = useMemo(
    () => [...campaigns].sort((a, b) => a.date.localeCompare(b.date)),
    [campaigns]
  )
  const [campAId, setCampAId] = useState<string>(() => sortedCamps[0]?.id ?? '')
  const [campBId, setCampBId] = useState<string>(
    () => sortedCamps[sortedCamps.length - 1]?.id ?? sortedCamps[0]?.id ?? ''
  )
  const [ligneFilter, setLigneFilter] = useState<'all' | LigneRugby>('all')

  const scoped = useMemo(() => scopedPlayers(players, teamScope), [players, teamScope])
  const scopedIds = useMemo(() => new Set(scoped.map(p => p.id)), [scoped])

  const campA = sortedCamps.find(c => c.id === campAId) ?? sortedCamps[0]
  const campB = sortedCamps.find(c => c.id === campBId) ?? sortedCamps[sortedCamps.length - 1]

  const mapA = useMemo(() => {
    const m = new Map<string, TestResult>()
    if (!campA) return m
    for (const r of testResults) {
      if (r.campagneId === campA.id && scopedIds.has(r.joueurId)) m.set(r.joueurId, r)
    }
    return m
  }, [testResults, campA, scopedIds])

  const mapB = useMemo(() => {
    const m = new Map<string, TestResult>()
    if (!campB) return m
    for (const r of testResults) {
      if (r.campagneId === campB.id && scopedIds.has(r.joueurId)) m.set(r.joueurId, r)
    }
    return m
  }, [testResults, campB, scopedIds])

  const rows = useMemo(() => {
    const ids = new Set<string>([...mapA.keys(), ...mapB.keys()])
    return scoped
      .filter(p => ids.has(p.id) && (ligneFilter === 'all' || p.ligne === ligneFilter))
      .map(p => ({ player: p, a: mapA.get(p.id) ?? null, b: mapB.get(p.id) ?? null }))
      .sort((x, y) => x.player.nom.localeCompare(y.player.nom, 'fr'))
  }, [scoped, mapA, mapB, ligneFilter])

  const avgSummary = (ligne: LigneRugby | 'all') => {
    const sub = rows.filter(r => ligne === 'all' || r.player.ligne === ligne)
    return {
      count: sub.length,
      broncoA: avgOf(sub.map(r => r.a?.mesures.bronco1200?.tempsSecondes)),
      broncoB: avgOf(sub.map(r => r.b?.mesures.bronco1200?.tempsSecondes)),
      viftA: avgOf(sub.map(r => r.a?.mesures.ift30_15?.viftKmh)),
      viftB: avgOf(sub.map(r => r.b?.mesures.ift30_15?.viftKmh)),
      s10A: avgOf(sub.map(r => r.a?.mesures.sprints?.t10mS)),
      s10B: avgOf(sub.map(r => r.b?.mesures.sprints?.t10mS)),
      broadA: avgOf(sub.map(r => r.a?.mesures.broadJump?.distanceCm)),
      broadB: avgOf(sub.map(r => r.b?.mesures.broadJump?.distanceCm))
    }
  }

  const av = avgSummary('Avant')
  const tq = avgSummary('Trois-quarts')

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="stack" style={{ gap: 16 }} data-tour="tests-compare-zone" data-tour-id="tests-compare-zone">
      <div className="card">
        <div className="row-between" style={{ gap: 12 }}>
          <div>
            <h3 className="card-title">Comparaison entre campagnes</h3>
            <div className="small muted">
              Évolution en vert (progrès) et orange (baisse) sur les 6 tests terrain.
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn sm ghost" onClick={onExportCsv}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button
              type="button"
              className="btn sm ghost"
              data-tour="tests-compare-export-pdf"
              data-tour-id="tests-compare-export-pdf"
              onClick={onExportPdf}
            >
              <Icon name="file" size={14} />
              PDF A4
            </button>
          </div>
        </div>

        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="cmp-a">Campagne de référence (A)</label>
            <select
              id="cmp-a"
              className="select"
              value={campA?.id ?? ''}
              onChange={e => setCampAId(e.target.value)}
            >
              {sortedCamps.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nom} ({fmtDateShort(c.date)})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cmp-b">Campagne comparée (B)</label>
            <select
              id="cmp-b"
              className="select"
              value={campB?.id ?? ''}
              onChange={e => setCampBId(e.target.value)}
            >
              {sortedCamps.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nom} ({fmtDateShort(c.date)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="chip-group">
          {(['all', 'Avant', 'Trois-quarts'] as const).map(l => (
            <button
              key={l}
              type="button"
              className="chip"
              aria-pressed={ligneFilter === l}
              onClick={() => setLigneFilter(l)}
            >
              {l === 'all' ? 'Tout le groupe' : l === 'Avant' ? 'Avants' : 'Trois-quarts'}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
            Aucune donnée à comparer — {scopeLabel}
          </div>
          <div>Saisissez des tests sur deux campagnes pour visualiser les évolutions.</div>
        </div>
      ) : (
        <>
          {/* Évolution moyenne Avants vs Trois-quarts */}
          <div className="grid-2">
            {[
              { label: 'Évolution Avants', data: av },
              { label: 'Évolution Trois-quarts', data: tq }
            ]
              .filter(x => x.data.count > 0)
              .map(({ label, data }) => {
                const dBronco = compareMetric(data.broncoA, data.broncoB, meilleurSiOf('bronco-1200'), 's', 1)
                const dVift = compareMetric(data.viftA, data.viftB, meilleurSiOf('ift-30-15'), 'km/h', 2)
                const d10 = compareMetric(data.s10A, data.s10B, meilleurSiOf('sprints-10-20-40'), 's', 2)
                const dBroad = compareMetric(data.broadA, data.broadB, meilleurSiOf('broad-jump'), 'cm', 1)
                return (
                  <div key={label} className="card" style={{ padding: 16, gap: 10 }}>
                    <strong>
                      {label} <span className="muted num">({data.count})</span>
                    </strong>
                    <div className="form-grid cols-2 small num">
                      <div className="card-elev row-between">
                        <span>Bronco</span>
                        {dBronco ? <span className={`pill ${dBronco.tone}`}>{dBronco.label}</span> : '—'}
                      </div>
                      <div className="card-elev row-between">
                        <span>30-15 IFT</span>
                        {dVift ? <span className={`pill ${dVift.tone}`}>{dVift.label}</span> : '—'}
                      </div>
                      <div className="card-elev row-between">
                        <span>Sprint 10 m</span>
                        {d10 ? <span className={`pill ${d10.tone}`}>{d10.label}</span> : '—'}
                      </div>
                      <div className="card-elev row-between">
                        <span>Broad Jump</span>
                        {dBroad ? <span className={`pill ${dBroad.tone}`}>{dBroad.label}</span> : '—'}
                      </div>
                    </div>
                  </div>
                )
              })}
          </div>

          {/* Tableau individuel A vs B */}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Athlète</th>
                  <th style={{ textAlign: 'right' }}>Bronco (Δ)</th>
                  <th style={{ textAlign: 'right' }}>30-15 IFT (Δ)</th>
                  <th style={{ textAlign: 'right' }}>Yo-Yo IR1 (Δ)</th>
                  <th style={{ textAlign: 'right' }}>10 m (Δ)</th>
                  <th style={{ textAlign: 'right' }}>Momentum</th>
                  <th style={{ textAlign: 'right' }}>505 Asym. (Δ)</th>
                  <th style={{ textAlign: 'right' }}>Broad Jump (Δ)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ player, a, b }) => {
                  const dBronco = compareMetric(
                    a?.mesures.bronco1200?.tempsSecondes,
                    b?.mesures.bronco1200?.tempsSecondes,
                    meilleurSiOf('bronco-1200'),
                    's',
                    0
                  )
                  const dVift = compareMetric(
                    a?.mesures.ift30_15?.viftKmh,
                    b?.mesures.ift30_15?.viftKmh,
                    meilleurSiOf('ift-30-15'),
                    'km/h',
                    1
                  )
                  const dYoyo = compareMetric(
                    a?.mesures.yoyoIr1?.distanceM,
                    b?.mesures.yoyoIr1?.distanceM,
                    meilleurSiOf('yoyo-ir1'),
                    'm',
                    0
                  )
                  const d10 = compareMetric(
                    a?.mesures.sprints?.t10mS,
                    b?.mesures.sprints?.t10mS,
                    meilleurSiOf('sprints-10-20-40'),
                    's',
                    2
                  )
                  const dAsym = compareMetric(
                    a?.mesures.test505?.asymetriePct,
                    b?.mesures.test505?.asymetriePct,
                    meilleurSiOf('test-505'),
                    '%',
                    2
                  )
                  const dBroad = compareMetric(
                    a?.mesures.broadJump?.distanceCm,
                    b?.mesures.broadJump?.distanceCm,
                    meilleurSiOf('broad-jump'),
                    'cm',
                    0
                  )
                  const momA = a?.mesures.sprints?.sprintMomentum10mKgMs
                  const momB = b?.mesures.sprints?.sprintMomentum10mKgMs
                  const dMom = compareMetric(momA, momB, 'plus_haut', '', 1)

                  return (
                    <tr
                      key={player.id}
                      className={disableRowNavigate ? undefined : 'clickable'}
                      onClick={() => {
                        if (!disableRowNavigate) onSelectPlayer(player.id)
                      }}
                    >
                      <td>
                        <div className="row" style={{ gap: 8 }}>
                          <Avatar player={player} size="sm" />
                          <div>
                            <div className="row" style={{ gap: 6 }}>
                              <strong>{player.nomComplet}</strong>
                            </div>
                            <div className="small muted">{player.ligne} · {player.poste}</div>
                          </div>
                        </div>
                      </td>
                      <td className="td-num">
                        <div>
                          <span className="muted">{a?.mesures.bronco1200?.tempsFormate ?? '—'}</span> →{' '}
                          <strong>{b?.mesures.bronco1200?.tempsFormate ?? '—'}</strong>
                        </div>
                        {dBronco && <span className={`pill ${dBronco.tone}`} style={{ fontSize: 10.5 }}>{dBronco.label}</span>}
                      </td>
                      <td className="td-num">
                        <div>
                          <span className="muted">{a?.mesures.ift30_15?.viftKmh ?? '—'}</span> →{' '}
                          <strong>{b?.mesures.ift30_15?.viftKmh ?? '—'}</strong>
                        </div>
                        {dVift && <span className={`pill ${dVift.tone}`} style={{ fontSize: 10.5 }}>{dVift.label}</span>}
                      </td>
                      <td className="td-num">
                        <div>
                          <span className="muted">{a?.mesures.yoyoIr1?.distanceM ?? '—'}</span> →{' '}
                          <strong>{b?.mesures.yoyoIr1?.distanceM ?? '—'} m</strong>
                        </div>
                        {dYoyo && <span className={`pill ${dYoyo.tone}`} style={{ fontSize: 10.5 }}>{dYoyo.label}</span>}
                      </td>
                      <td className="td-num">
                        <div>
                          <span className="muted">{a?.mesures.sprints?.t10mS ?? '—'}</span> →{' '}
                          <strong>{b?.mesures.sprints?.t10mS ?? '—'} s</strong>
                        </div>
                        {d10 && <span className={`pill ${d10.tone}`} style={{ fontSize: 10.5 }}>{d10.label}</span>}
                      </td>
                      <td className="td-num small">
                        {momB !== null && momB !== undefined ? (
                          <>
                            <div>
                              <strong>{nf(momB, 1)} kg·m/s</strong>
                            </div>
                            {dMom && (
                              <span className={`pill ${dMom.tone}`} style={{ fontSize: 10.5 }}>
                                {dMom.label.trim()}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="td-num">
                        <div>
                          <span className="muted">
                            {a?.mesures.test505?.asymetriePct !== null && a?.mesures.test505?.asymetriePct !== undefined
                              ? `${nf(a.mesures.test505.asymetriePct, 2)}%`
                              : '—'}
                          </span>{' '}
                          →{' '}
                          <strong>
                            {b?.mesures.test505?.asymetriePct !== null && b?.mesures.test505?.asymetriePct !== undefined
                              ? `${nf(b.mesures.test505.asymetriePct, 2)}%`
                              : '—'}
                          </strong>
                        </div>
                        {dAsym && <span className={`pill ${dAsym.tone}`} style={{ fontSize: 10.5 }}>{dAsym.label}</span>}
                      </td>
                      <td className="td-num">
                        <div>
                          <span className="muted">{a?.mesures.broadJump?.distanceCm ?? '—'}</span> →{' '}
                          <strong>{b?.mesures.broadJump?.distanceCm ?? '—'} cm</strong>
                        </div>
                        {dBroad && <span className={`pill ${dBroad.tone}`} style={{ fontSize: 10.5 }}>{dBroad.label}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      </div>

      <BenchmarksSection highlightWomen={isWomenScope} />
    </div>
  )
}

function TestEntryForm({ campaignId, campaignDate }: { campaignId: string; campaignDate: string }) {
  const { players, teamScope, demoCreatedPlayerId } = useApp()
  const pool = useMemo(
    () => scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamScope]
  )

  const [joueurId, setJoueurId] = useState<string>(() => {
    if (demoCreatedPlayerId && pool.some(p => p.id === demoCreatedPlayerId)) {
      return demoCreatedPlayerId
    }
    return pool[0]?.id ?? ''
  })

  useEffect(() => {
    if (demoCreatedPlayerId && pool.some(p => p.id === demoCreatedPlayerId)) {
      setJoueurId(demoCreatedPlayerId)
    }
  }, [demoCreatedPlayerId, pool])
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

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const selectedPlayer = pool.find(p => p.id === effectiveJoueurId)
  const broncoTrim = broncoStr.trim()
  const broncoSec = parseBroncoInput(broncoStr)
  const mas = calcBroncoMas(broncoSec)
  const broncoValid = isValidBroncoFormat(broncoStr) && mas !== null && mas.ms > 0
  const broncoInvalid = broncoTrim.length > 0 && !broncoValid
  const num = (v: string) => {
    const n = Number(v.replace(',', '.'))
    return v.trim() && Number.isFinite(n) ? n : null
  }
  const momentum = calcSprintMomentum(selectedPlayer?.anthropometrie.poidsKg, num(t10))
  const asym = calcAsymetrie505(num(g505), num(d505))

  const hasAnyValue =
    !broncoInvalid &&
    Boolean(
      broncoValid ||
        num(vift) !== null ||
        num(yoyoM) !== null ||
        yoyoPal.trim() ||
        num(t10) !== null ||
        num(t20) !== null ||
        num(t40) !== null ||
        num(g505) !== null ||
        num(d505) !== null ||
        num(broad) !== null
    )

  const handleSave = () => {
    if (!campaignId || !effectiveJoueurId || !hasAnyValue) return
    upsertTestResult({
      campagneId: campaignId,
      joueurId: effectiveJoueurId,
      date,
      broncoSec: broncoValid ? broncoSec : undefined,
      viftKmh: vift.trim() ? num(vift) : undefined,
      yoyoDistM: yoyoM.trim() ? num(yoyoM) : undefined,
      yoyoPalier: yoyoPal.trim() ? yoyoPal.trim() : undefined,
      t10mS: t10.trim() ? num(t10) : undefined,
      t20mS: t20.trim() ? num(t20) : undefined,
      t40mS: t40.trim() ? num(t40) : undefined,
      t505GaucheS: g505.trim() ? num(g505) : undefined,
      t505DroiteS: d505.trim() ? num(d505) : undefined,
      broadJumpCm: broad.trim() ? num(broad) : undefined
    })
    if (broncoValid) {
      emitTourAction('tests_bronco_valid')
    }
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
        <h3 className="card-title">Saisie terrain · 6 tests SPR (champs optionnels)</h3>
        <div className="small muted">
          Calculs automatiques MAS (m/s &amp; km/h), Sprint Momentum (si poids renseigné) et Asymétrie 505 (%).
        </div>
      </div>

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="te-plr">Athlète</label>
          <select
            id="te-plr"
            className="select"
            value={effectiveJoueurId}
            onChange={e => setJoueurId(e.target.value)}
          >
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {p.nomComplet} · {p.ligne} ({p.poste})
                {p.anthropometrie.poidsKg ? ` · ${p.anthropometrie.poidsKg} kg` : ''}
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
        <div className="card-elev stack" style={{ gap: 8 }} data-tour="tests-entry-bronco" data-tour-id="tests-entry-bronco">
          <strong>1. Bronco 1 200 m</strong>
          <div className="field">
            <label htmlFor="te-bronco">Temps (format m:ss)</label>
            <input
              id="te-bronco"
              data-tour="tests-bronco-input"
              data-tour-id="tests-bronco-input"
              className="input num bronco-input"
              placeholder="ex. 5:12"
              inputMode="text"
              aria-invalid={broncoInvalid || undefined}
              value={broncoStr}
              onChange={e => {
                const next = e.target.value
                setBroncoStr(next)
                const sec = parseBroncoInput(next)
                const nextMas = calcBroncoMas(sec)
                if (isValidBroncoFormat(next) && nextMas !== null && nextMas.ms > 0) {
                  emitTourAction('tests_bronco_valid')
                } else {
                  emitTourAction('tests_bronco_invalid')
                }
              }}
            />
          </div>
          <div className="small muted num">
            {broncoValid && mas ? (
              <strong style={{ color: 'var(--ok-ink)' }}>
                MAS : {nf(mas.ms, 2)} m/s ({nf(mas.kmh, 2)} km/h)
              </strong>
            ) : broncoInvalid ? (
              <span style={{ color: 'var(--warn-ink)' }}>
                Format attendu : m:ss (ex. 5:00 ou 4:45)
              </span>
            ) : (
              'Format m:ss (ex. 5:00) · MAS calculée en direct'
            )}
          </div>
          {selectedPlayer && (
            <div className="small muted" style={{ fontSize: 11.5 }}>
              Repère {broncoTargetFor(selectedPlayer.genre, selectedPlayer.ligne)}
            </div>
          )}
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>2. 30-15 IFT</strong>
          <div className="field">
            <label htmlFor="te-vift">VIFT (km/h)</label>
            <input
              id="te-vift"
              className="input num"
              placeholder="19.5"
              value={vift}
              onChange={e => setVift(e.target.value)}
            />
          </div>
          <div className="small muted">Repère : 20,1–21,1 km/h</div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>3. Yo-Yo IR1</strong>
          <div className="form-grid cols-2">
            <div className="field">
              <label htmlFor="te-yoyo-m">Distance (m)</label>
              <input
                id="te-yoyo-m"
                className="input num"
                placeholder="1560"
                value={yoyoM}
                onChange={e => setYoyoM(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="te-yoyo-p">Palier</label>
              <input
                id="te-yoyo-p"
                className="input num"
                placeholder="17.4"
                value={yoyoPal}
                onChange={e => setYoyoPal(e.target.value)}
              />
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
            {momentum !== null ? (
              <strong style={{ color: 'var(--text-primary)' }}>
                Sprint Momentum : {nf(momentum, 1)} kg·m/s ({selectedPlayer?.anthropometrie.poidsKg} kg)
              </strong>
            ) : selectedPlayer?.anthropometrie.poidsKg ? (
              `Poids ${selectedPlayer.anthropometrie.poidsKg} kg · renseigner 10 m pour le Momentum`
            ) : (
              'Sprint Momentum : — (poids non renseigné)'
            )}
          </div>
          {selectedPlayer && (
            <div className="small muted" style={{ fontSize: 11.5 }}>
              Repère 10 m {sprint10mTargetFor(selectedPlayer.ligne)}
            </div>
          )}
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
            {asym !== null ? (
              <strong style={{ color: 'var(--text-primary)' }}>Asymétrie : {nf(asym, 2)} %</strong>
            ) : (
              'Asymétrie (%) = |G − D| / max(G, D) × 100'
            )}
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <strong>6. Broad Jump</strong>
          <div className="field">
            <label htmlFor="te-broad">Distance (cm)</label>
            <input
              id="te-broad"
              className="input num"
              placeholder="224"
              value={broad}
              onChange={e => setBroad(e.target.value)}
            />
          </div>
          <div className="small muted">Repère : 209–216 cm</div>
        </div>
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn primary" disabled={!hasAnyValue || !effectiveJoueurId} onClick={handleSave}>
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
  pool,
  scopeLabel
}: {
  playerId: string
  onChangePlayer: (id: string) => void
  pool: ReturnType<typeof scopedPlayers>
  scopeLabel: string
}) {
  const { testResults, campaigns } = useApp()
  const campById = new Map(campaigns.map(c => [c.id, c.nom]))
  const player = pool.find(p => p.id === playerId)
  const history = testResults
    .filter(r => r.joueurId === playerId)
    .sort((a, b) => a.date.localeCompare(b.date))

  const prev = history.length >= 2 ? history[history.length - 2] : null
  const curr = history.length >= 1 ? history[history.length - 1] : null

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
                {p.nomComplet} · {p.ligne} ({p.poste})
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
        <div className="empty-state">
          Aucun test terrain enregistré pour {player?.nomComplet ?? scopeLabel}.
        </div>
      ) : (
        <>
          <div className="grid-3 resp">
            {[
              {
                title: 'Bronco 1 200 m',
                val: curr.mesures.bronco1200?.tempsFormate ?? '—',
                sub:
                  curr.mesures.bronco1200?.masMsCalculee && curr.mesures.bronco1200?.masKmhCalculee
                    ? `MAS ${nf(curr.mesures.bronco1200.masMsCalculee, 2)} m/s (${nf(curr.mesures.bronco1200.masKmhCalculee, 2)} km/h)`
                    : player
                    ? broncoTargetFor(player.genre, player.ligne)
                    : '',
                delta: compareMetric(
                  prev?.mesures.bronco1200?.tempsSecondes,
                  curr.mesures.bronco1200?.tempsSecondes,
                  meilleurSiOf('bronco-1200'),
                  's',
                  0
                )
              },
              {
                title: '30-15 IFT',
                val: curr.mesures.ift30_15?.viftKmh ? `${nf(curr.mesures.ift30_15.viftKmh, 1)} km/h` : '—',
                sub: 'Repère 20,1–21,1 km/h',
                delta: compareMetric(
                  prev?.mesures.ift30_15?.viftKmh,
                  curr.mesures.ift30_15?.viftKmh,
                  meilleurSiOf('ift-30-15'),
                  'km/h',
                  1
                )
              },
              {
                title: 'Yo-Yo IR1',
                val: curr.mesures.yoyoIr1?.distanceM ? `${curr.mesures.yoyoIr1.distanceM} m` : '—',
                sub: curr.mesures.yoyoIr1?.palier ? `Palier ${curr.mesures.yoyoIr1.palier}` : '',
                delta: compareMetric(
                  prev?.mesures.yoyoIr1?.distanceM,
                  curr.mesures.yoyoIr1?.distanceM,
                  meilleurSiOf('yoyo-ir1'),
                  'm',
                  0
                )
              },
              {
                title: 'Sprints 10 / 20 / 40 m',
                val: `${curr.mesures.sprints?.t10mS ?? '—'} / ${curr.mesures.sprints?.t20mS ?? '—'} / ${curr.mesures.sprints?.t40mS ?? '—'} s`,
                sub:
                  curr.mesures.sprints?.sprintMomentum10mKgMs !== null &&
                  curr.mesures.sprints?.sprintMomentum10mKgMs !== undefined
                    ? `Momentum 10 m : ${nf(curr.mesures.sprints.sprintMomentum10mKgMs, 1)} kg·m/s`
                    : 'Momentum 10 m : — (poids non renseigné)',
                delta: compareMetric(
                  prev?.mesures.sprints?.t10mS,
                  curr.mesures.sprints?.t10mS,
                  meilleurSiOf('sprints-10-20-40'),
                  's',
                  2
                )
              },
              {
                title: 'Test 505 (G/D)',
                val: `${curr.mesures.test505?.gaucheS ?? '—'} / ${curr.mesures.test505?.droiteS ?? '—'} s`,
                sub:
                  curr.mesures.test505?.asymetriePct !== null && curr.mesures.test505?.asymetriePct !== undefined
                    ? `Asymétrie : ${nf(curr.mesures.test505.asymetriePct, 2)} %`
                    : 'Asymétrie : —',
                delta: compareMetric(
                  prev?.mesures.test505?.asymetriePct,
                  curr.mesures.test505?.asymetriePct,
                  meilleurSiOf('test-505'),
                  '%',
                  2
                )
              },
              {
                title: 'Broad Jump',
                val: curr.mesures.broadJump?.distanceCm ? `${curr.mesures.broadJump.distanceCm} cm` : '—',
                sub: 'Repère 209–216 cm',
                delta: compareMetric(
                  prev?.mesures.broadJump?.distanceCm,
                  curr.mesures.broadJump?.distanceCm,
                  meilleurSiOf('broad-jump'),
                  'cm',
                  0
                )
              }
            ].map(item => (
              <div key={item.title} className="card" style={{ gap: 6 }}>
                <div className="row-between">
                  <span className="kpi-label">{item.title}</span>
                  {item.delta && <span className={`pill ${item.delta.tone} num`}>{item.delta.label}</span>}
                </div>
                <div className="kpi-value" style={{ fontSize: 22 }}>{item.val}</div>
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
                  <th style={{ textAlign: 'right' }}>Bronco / MAS</th>
                  <th style={{ textAlign: 'right' }}>30-15 IFT</th>
                  <th style={{ textAlign: 'right' }}>Yo-Yo IR1</th>
                  <th style={{ textAlign: 'right' }}>10 m / Mom.</th>
                  <th style={{ textAlign: 'right' }}>505 Asym.</th>
                  <th style={{ textAlign: 'right' }}>Broad Jump</th>
                </tr>
              </thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.id}>
                    <td>
                      <strong>{campById.get(h.campagneId) ?? h.campagneId}</strong>
                    </td>
                    <td className="num small muted">{h.date}</td>
                    <td className="td-num">
                      {formatBronco(h.mesures.bronco1200?.tempsSecondes)}
                      {h.mesures.bronco1200?.masMsCalculee && (
                        <div className="small muted">
                          {nf(h.mesures.bronco1200.masMsCalculee, 2)} m/s · {nf(h.mesures.bronco1200.masKmhCalculee, 2)} km/h
                        </div>
                      )}
                    </td>
                    <td className="td-num">{h.mesures.ift30_15?.viftKmh ? `${nf(h.mesures.ift30_15.viftKmh, 1)} km/h` : '—'}</td>
                    <td className="td-num">{h.mesures.yoyoIr1?.distanceM ? `${h.mesures.yoyoIr1.distanceM} m` : '—'}</td>
                    <td className="td-num">
                      <div>{h.mesures.sprints?.t10mS ? `${h.mesures.sprints.t10mS} s` : '—'}</div>
                      <div className="small muted">
                        {h.mesures.sprints?.sprintMomentum10mKgMs !== null &&
                        h.mesures.sprints?.sprintMomentum10mKgMs !== undefined
                          ? `${nf(h.mesures.sprints.sprintMomentum10mKgMs, 1)} kg·m/s`
                          : '—'}
                      </div>
                    </td>
                    <td className="td-num">
                      {h.mesures.test505?.asymetriePct !== null && h.mesures.test505?.asymetriePct !== undefined
                        ? `${nf(h.mesures.test505.asymetriePct, 2)} %`
                        : '—'}
                    </td>
                    <td className="td-num">
                      {h.mesures.broadJump?.distanceCm ? `${h.mesures.broadJump.distanceCm} cm` : '—'}
                    </td>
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
    <Sheet title="Nouvelle campagne terrain" subtitle="Campagne terrain · Saison 2026-2027" onClose={onClose}>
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
