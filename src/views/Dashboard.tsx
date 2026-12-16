// Onglet 1 : Tableau de bord — Ergonomie RCA Suivi (Disponibilité cliquable, carrousel Où en sont-ils,
// Alertes repliables) + finition Noir & Blanc sculptée. La météo est désormais optionnelle à gauche !

import { useRef, useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Ring, StatusPill } from '../components/ui'
import { fmtDateShort, nf, PHASES_BLESSURE, TEAM_SHORT } from '../constants'
import { computePlayerLoad, effectiveStatusOf } from '../lib/calc'
import {
  CATEGORIES_NON_CHARGEES,
  COMPETITION_F3,
  EQUIPES_SEED,
  META_INFO,
  STAFF_SEED
} from '../lib/seed'
import {
  openPlayerSheet,
  scopedPlayers,
  setTab,
  setTeamScope,
  useApp
} from '../store'
import type { StatutEffectif } from '../types'

const DISPO_DEFS: { key: StatutEffectif; label: string; color: string }[] = [
  { key: 'Apte', label: 'Aptes', color: 'var(--ok)' },
  { key: 'Reprise aménagée', label: 'Aménagés', color: 'var(--warn)' },
  { key: 'Indisponible', label: 'Indispos', color: 'var(--bad)' },
  { key: 'Carton Bleu FFR', label: 'Carton Bleu', color: 'var(--blue)' }
]

export default function Dashboard() {
  const { players, injuries, concussions, testResults, srpe, wellness, teamScope } = useApp()
  const [openDispo, setOpenDispo] = useState<StatutEffectif | null>(null)
  const carRef = useRef<HTMLDivElement>(null)

  const scoped = scopedPlayers(players, teamScope)
  const scopedIds = new Set(scoped.map(p => p.id))
  const playerById = new Map(players.map(p => [p.id, p]))

  const enriched = scoped.map(player => ({
    player,
    eff: effectiveStatusOf(player, injuries, concussions)
  }))

  const countBy = (st: StatutEffectif) => enriched.filter(x => x.eff.statut === st)
  const aptes = countBy('Apte')
  const amenages = countBy('Reprise aménagée')
  const indispos = countBy('Indisponible')
  const cartonsBleus = countBy('Carton Bleu FFR')

  const activeInjuries = injuries.filter(
    i => !i.closed && i.statut !== 'Clôturée' && scopedIds.has(i.joueurId)
  )
  const activeConcussions = concussions.filter(
    c => !c.closed && !c.validationCommissionRegionale && scopedIds.has(c.joueurId)
  )

  const loadList = scoped.map(player => ({
    player,
    load: computePlayerLoad(player.id, srpe, wellness)
  }))
  const hooperAnswered = loadList.filter(x => x.load.dernierHooper).length
  const srpeTracked = loadList.filter(x => x.load.nbSeances28j > 0).length
  const testedUnique = new Set(testResults.filter(r => scopedIds.has(r.joueurId)).map(r => r.joueurId)).size
  const loadAlerts = loadList.filter(
    x => x.load.hooperEval?.isAlert || x.load.zone === 'sur_risque' || x.load.zone === 'sous_charge'
  )

  const nextMatchF3 = COMPETITION_F3.calendrierPhaseRetour[0]
  const nextDate = new Date(`${nextMatchF3.date}T12:00:00`)
  const nextDow = nextDate.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
  const nextDay = nextMatchF3.date.slice(8, 10)
  const todayLabel = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  })

  const slideCarousel = (dir: -1 | 1) => {
    const el = carRef.current
    if (!el) return
    el.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }

  const totalAlerts = activeConcussions.length + activeInjuries.length + loadAlerts.length
  const alertPreview = [
    activeConcussions.length ? `${activeConcussions.length} Carton Bleu` : '',
    activeInjuries.length ? `${activeInjuries.length} blessé(s)` : '',
    loadAlerts.length ? `${loadAlerts.length} vigilance charge` : ''
  ]
    .filter(Boolean)
    .join(' · ')

  const openedDispoList = openDispo ? countBy(openDispo) : []

  return (
    <div className="stack" style={{ gap: 24 }}>
      {/* En-tête éditorial sobre */}
      <div className="page-header">
        <div>
          <p className="eyebrow">
            {todayLabel} · Saison {META_INFO.saison}
          </p>
          <h1 className="page-title">Tableau de bord</h1>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm ghost" onClick={() => setTab('medical')}>
            <Icon name="medical" size={15} />
            Médical
          </button>
          <button type="button" className="btn sm primary" onClick={() => setTab('matches')}>
            <Icon name="trophy" size={15} />
            Feuille de match
          </button>
        </div>
      </div>

      {/* Grille 2 colonnes ergonomique */}
      <div className="d-grid">
        {/* Colonne gauche : Prochain match + Disponibilité Hero + Alertes */}
        <div className="d-col">
          {/* Prochain match */}
          <button type="button" className="card tap" onClick={() => setTab('matches')}>
            <div className="next-match">
              <span className="date-box">
                <small>{nextDow}</small>
                <b>{nextDay}</b>
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p className="eyebrow">Prochain match · Fédérale 3 Poule 14</p>
                <h3 className="card-title" style={{ marginTop: 2 }}>
                  Stade Poitevin vs {nextMatchF3.adversaire}
                </h3>
                <div className="small muted">
                  {nextMatchF3.stade ?? nextMatchF3.lieu} · {nextMatchF3.heureLocale ?? '15:15'} · 5V–0D à domicile
                </div>
              </div>
              <Icon name="chevr" size={16} />
            </div>
          </button>

          {/* Hero Disponibilité sculpté */}
          <section className="card" aria-label="Disponibilité de l’effectif">
            <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
              <span className="hero-num">{aptes.length}</span>
              <span className="hero-of">/{scoped.length}</span>
              <div style={{ marginLeft: 'auto', textAlign: 'right', paddingBottom: 6 }}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>aptes</div>
                <div className="small muted">
                  {amenages.length} aménagé{amenages.length > 1 ? 's' : ''} · {indispos.length + cartonsBleus.length} indispo{indispos.length + cartonsBleus.length > 1 ? 's' : ''}
                </div>
              </div>
            </div>

            <div className="stack-bar" role="img" aria-label="Répartition disponibilité">
              {aptes.length > 0 && <span style={{ width: `${(aptes.length / Math.max(1, scoped.length)) * 100}%`, background: 'var(--ok)' }} />}
              {amenages.length > 0 && <span style={{ width: `${(amenages.length / Math.max(1, scoped.length)) * 100}%`, background: 'var(--warn)' }} />}
              {indispos.length > 0 && <span style={{ width: `${(indispos.length / Math.max(1, scoped.length)) * 100}%`, background: 'var(--bad)' }} />}
              {cartonsBleus.length > 0 && <span style={{ width: `${(cartonsBleus.length / Math.max(1, scoped.length)) * 100}%`, background: 'var(--blue)' }} />}
            </div>

            <ul className="legend">
              <li><i style={{ background: 'var(--ok)' }} />Aptes <b className="num">{aptes.length}</b></li>
              <li><i style={{ background: 'var(--warn)' }} />Aménagés <b className="num">{amenages.length}</b></li>
              <li><i style={{ background: 'var(--bad)' }} />Blessés <b className="num">{indispos.length}</b></li>
              <li><i style={{ background: 'var(--blue)' }} />Carton Bleu <b className="num">{cartonsBleus.length}</b></li>
            </ul>

            <button type="button" className="btn primary full" onClick={() => setTab('matches')}>
              <Icon name="trophy" size={17} />
              Préparer la feuille de match
            </button>
          </section>

          {/* Alertes repliables façon RCA Suivi */}
          <Fold
            title="À surveiller"
            count={totalAlerts}
            preview={alertPreview || 'Aucun signal actif'}
            defaultOpen={totalAlerts > 0}
          >
            {totalAlerts === 0 ? (
              <div className="small muted">Aucun signal médical ou charge actif sur ce périmètre.</div>
            ) : (
              <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
                {activeConcussions.map(cb => {
                  const p = playerById.get(cb.joueurId)
                  if (!p) return null
                  return (
                    <button key={cb.id} type="button" className="li" onClick={() => openPlayerSheet(p.id)}>
                      <Avatar player={p} statut="Carton Bleu FFR" />
                      <span className="li-main">
                        <b>{p.nomComplet}</b>
                        <span>Carton Bleu FFR · Palier {cb.palierActuel}/6 · retour min. {fmtDateShort(cb.datesSeuils.retourMatchMin)}</span>
                      </span>
                      <span className="li-end">
                        {cb.isDemo && <DemoBadge />}
                        <span className="pill blue">P{cb.palierActuel}/6</span>
                        <Icon name="chevr" size={14} />
                      </span>
                    </button>
                  )
                })}

                {activeInjuries.map(inj => {
                  const p = playerById.get(inj.joueurId)
                  if (!p) return null
                  const st: StatutEffectif = inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible'
                  return (
                    <button key={inj.id} type="button" className="li" onClick={() => openPlayerSheet(p.id)}>
                      <Avatar player={p} statut={st} />
                      <span className="li-main">
                        <b>{p.nomComplet}</b>
                        <span>{inj.zoneAnatomique} · {inj.type} · retour est. {fmtDateShort(inj.dateRetourEstimee)}</span>
                      </span>
                      <span className="li-end">
                        {inj.isDemo && <DemoBadge />}
                        <span className={`pill ${st === 'Reprise aménagée' ? 'warn' : 'bad'}`}>{inj.phase}</span>
                        <Icon name="chevr" size={14} />
                      </span>
                    </button>
                  )
                })}

                {loadAlerts.slice(0, 4).map(({ player, load }) => (
                  <button key={player.id} type="button" className="li" onClick={() => openPlayerSheet(player.id)}>
                    <Avatar player={player} statut={effectiveStatusOf(player, injuries, concussions).statut} />
                    <span className="li-main">
                      <b>{player.nomComplet}</b>
                      <span>
                        {load.hooperEval?.isAlert ? `Hooper ${load.hooperEval.total}/28` : ''}
                        {load.hooperEval?.isAlert && load.acwr !== null ? ' · ' : ''}
                        {load.acwr !== null ? `ACWR ${nf(load.acwr, 2)} (${load.zoneLabel})` : ''}
                      </span>
                    </span>
                    <span className="li-end">
                      {load.isDemo && <DemoBadge />}
                      <span className={`pill ${load.hooperEval?.isAlert || load.zone === 'sur_risque' ? 'bad' : 'warn'}`}>
                        Charge
                      </span>
                      <Icon name="chevr" size={14} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Fold>
        </div>

        {/* Colonne droite : 3 anneaux + Disponibilité interactive + Carrousel Où en sont-ils */}
        <div className="d-col">
          {/* 3 anneaux de suivi (sans GPS) */}
          <div className="grid-3">
            <button type="button" className="card tap" style={{ padding: 14, gap: 10 }} onClick={() => setTab('load')}>
              <Ring value={hooperAnswered / Math.max(1, scoped.length)} size={50} stroke={5} color="var(--primary)">
                <span className="num">{hooperAnswered}</span>
              </Ring>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Bien-être</div>
                <div className="small muted num">{hooperAnswered}/{scoped.length} Hooper</div>
              </div>
            </button>

            <button type="button" className="card tap" style={{ padding: 14, gap: 10 }} onClick={() => setTab('load')}>
              <Ring value={srpeTracked / Math.max(1, scoped.length)} size={50} stroke={5} color="var(--ok)">
                <span className="num">{srpeTracked}</span>
              </Ring>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Charge sRPE</div>
                <div className="small muted num">{srpeTracked} suivis</div>
              </div>
            </button>

            <button type="button" className="card tap" style={{ padding: 14, gap: 10 }} onClick={() => setTab('tests')}>
              <Ring value={testedUnique / Math.max(1, scoped.length)} size={50} stroke={5} color="var(--blue)">
                <span className="num">{testedUnique}</span>
              </Ring>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Tests terrain</div>
                <div className="small muted num">6 tests SPR</div>
              </div>
            </button>
          </div>

          {/* Disponibilité interactive cliquable (signature RCA Suivi) */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Disponibilité</h2>
              <span className="cnt num">{scoped.length} joueurs</span>
              <span className="more">Cliquer un statut</span>
            </div>

            <div className="dispo-grid">
              {DISPO_DEFS.map(d => {
                const n = countBy(d.key).length
                const active = openDispo === d.key
                return (
                  <button
                    key={d.key}
                    type="button"
                    className={`dispo-tile${active ? ' on' : ''}`}
                    style={{ ['--c' as string]: d.color }}
                    disabled={n === 0}
                    aria-expanded={active}
                    onClick={() => setOpenDispo(cur => (cur === d.key ? null : d.key))}
                  >
                    <b className="num" style={{ color: n > 0 ? d.color : 'var(--text-muted)' }}>
                      {n}
                    </b>
                    <span>{d.label}</span>
                  </button>
                )
              })}
            </div>

            {openDispo && openedDispoList.length > 0 && (
              <div className="list-card">
                <div className="li noava" style={{ minHeight: 42, paddingBlock: 8 }}>
                  <span className="small muted" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
                    {openDispo} ({openedDispoList.length})
                  </span>
                  <button
                    type="button"
                    className="small muted"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => setOpenDispo(null)}
                  >
                    Fermer
                  </button>
                </div>
                {openedDispoList.slice(0, 12).map(({ player, eff }) => (
                  <button key={player.id} type="button" className="li" onClick={() => openPlayerSheet(player.id)}>
                    <Avatar player={player} statut={eff.statut} size="sm" />
                    <span className="li-main">
                      <b>{player.nomComplet}</b>
                      <span>{eff.motif || `${player.poste} · ${player.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}`}</span>
                    </span>
                    <span className="li-end">
                      {eff.isDemoStatus && <DemoBadge />}
                      <Icon name="chevr" size={14} />
                    </span>
                  </button>
                ))}
                {openedDispoList.length > 12 && (
                  <button type="button" className="li noava" onClick={() => setTab('squad')}>
                    <span className="small muted">Voir les {openedDispoList.length} joueurs dans l’Effectif</span>
                    <Icon name="chevr" size={14} />
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Carrousel « Où en sont-ils » façon RCA Suivi */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Où en sont-ils</h2>
              <span className="cnt num">{activeConcussions.length + activeInjuries.length}</span>
              {activeConcussions.length + activeInjuries.length > 1 && (
                <span className="more row" style={{ gap: 6 }}>
                  <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => slideCarousel(-1)} aria-label="Précédent">
                    <Icon name="chevl" size={13} />
                  </button>
                  <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => slideCarousel(1)} aria-label="Suivant">
                    <Icon name="chevr" size={13} />
                  </button>
                </span>
              )}
            </div>

            {activeConcussions.length + activeInjuries.length === 0 ? (
              <div className="empty-state">Aucun joueur en soins ou sous Carton Bleu sur ce périmètre.</div>
            ) : (
              <div className="carousel" ref={carRef}>
                {activeConcussions.map(cb => {
                  const p = playerById.get(cb.joueurId)
                  if (!p) return null
                  return (
                    <button key={cb.id} type="button" className="pcard" onClick={() => openPlayerSheet(p.id)}>
                      <div className="row" style={{ gap: 12 }}>
                        <Avatar player={p} statut="Carton Bleu FFR" />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="pcard-nm">{p.nomComplet}</div>
                          <div className="small muted">{p.poste}</div>
                        </div>
                        {cb.isDemo && <DemoBadge />}
                      </div>
                      <div className="small">Protocole Carton Bleu FFR · Palier {cb.palierActuel}/6</div>
                      <div className="track">
                        {[1, 2, 3, 4, 5, 6].map(step => (
                          <span
                            key={step}
                            className={cb.paliersValides.includes(step) ? 'done' : cb.palierActuel === step ? 'blue' : ''}
                          />
                        ))}
                      </div>
                      <div className="row-between small muted num">
                        <span>Contact min. {fmtDateShort(cb.datesSeuils.contactMin)}</span>
                        <span>Match {fmtDateShort(cb.datesSeuils.retourMatchMin)}</span>
                      </div>
                    </button>
                  )
                })}

                {activeInjuries.map(inj => {
                  const p = playerById.get(inj.joueurId)
                  if (!p) return null
                  const st: StatutEffectif = inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible'
                  const phaseIdx = PHASES_BLESSURE.indexOf(inj.phase)
                  return (
                    <button key={inj.id} type="button" className="pcard" onClick={() => openPlayerSheet(p.id)}>
                      <div className="row" style={{ gap: 12 }}>
                        <Avatar player={p} statut={st} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="pcard-nm">{p.nomComplet}</div>
                          <div className="small muted">{p.poste}</div>
                        </div>
                        {inj.isDemo && <DemoBadge />}
                      </div>
                      <div className="small">
                        {inj.zoneAnatomique} · {inj.type}
                      </div>
                      <StatusPill statut={st} isDemo={inj.isDemo} />
                      <div className="track">
                        {[0, 1, 2, 3].map(idx => (
                          <span key={idx} className={idx < phaseIdx ? 'done' : idx === phaseIdx ? 'cur' : ''} />
                        ))}
                      </div>
                      <div className="row-between small muted num">
                        <span>Début {fmtDateShort(inj.dateDebut)}</span>
                        <span>Retour est. {fmtDateShort(inj.dateRetourEstimee)}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Bilans des 4 équipes actives (vue globale) */}
      <section className="sec">
        <div className="sec-h">
          <h2 className="sec-title">Les 4 équipes actives</h2>
          <span className="cnt">Saison {META_INFO.saison}</span>
        </div>
        <div className="grid-2">
          {EQUIPES_SEED.map(eq => {
            const count = players.filter(p => !p.archived && p.equipeIds.includes(eq.id)).length
            const selected = teamScope === eq.id
            return (
              <button
                key={eq.id}
                type="button"
                className="card tap"
                style={{
                  boxShadow: selected ? 'inset 0 0 0 1.5px var(--primary)' : undefined,
                  padding: 16,
                  gap: 8
                }}
                onClick={() => setTeamScope(selected ? 'all' : eq.id)}
              >
                <div className="row-between">
                  <div>
                    <h3 className="card-title" style={{ fontSize: 17 }}>{eq.nomCourt}</h3>
                    <div className="small muted">{eq.competition} · {eq.poule}</div>
                  </div>
                  <span className="pill ok num">
                    {eq.bilan.rang}e · {eq.bilan.points} pts
                  </span>
                </div>
                <div className="row-between small muted num">
                  <span>
                    {eq.bilan.joues}J · {eq.bilan.victoires}V–{eq.bilan.nuls}N–{eq.bilan.defaites}D
                    {eq.bilan.difference !== null ? ` (${eq.bilan.difference > 0 ? '+' : ''}${eq.bilan.difference})` : ''}
                  </span>
                  <span>{count} joueurs · {eq.format}</span>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Staff repliable pour garder le cockpit ultra aéré */}
      <Fold title="Staff & Référents SPR" count={STAFF_SEED.length} preview="Dr Alain Verneau · Renaud Gourdon · Ivan Kitutu…">
        <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
          {STAFF_SEED.map(st => (
            <div key={st.id} className="li noava">
              <span className="li-main">
                <b>{st.nomComplet ?? 'Poste à renseigner'}</b>
                <span>
                  {st.role}
                  {st.equipeIds.length ? ` · ${st.equipeIds.map(id => TEAM_SHORT[id]).join(', ')}` : ''}
                </span>
              </span>
              <span className="li-end">
                <span className={`pill ${st.nomComplet ? 'muted' : 'warn'}`}>{st.statut}</span>
              </span>
            </div>
          ))}
        </div>
      </Fold>

      {/* Mention discrète Oval-e + transparence démo sobre */}
      <div className="ovale-footer-note">
        <span>
          <strong>Autres catégories prêtes via import CSV Oval-e :</strong>{' '}
          {CATEGORIES_NON_CHARGEES.liste.join(' · ')}
        </span>
        <button type="button" className="btn sm ghost" onClick={() => setTab('squad')}>
          Import CSV Oval-e
        </button>
      </div>

      <DemoWarningBanner text="Les dossiers portant la mention « Démo » (blessures, Carton Bleu, tests et séries de charge préchargés) sont des simulations fictives et ne reflètent pas l’état de santé réel des joueurs." />
    </div>
  )
}
