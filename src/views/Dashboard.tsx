// Onglet 1 : Tableau de bord par équipe — En-tête filigrane La Grand'Goule, accès météo gazon naturel,
// synthèse sportive réelle, 4 compteurs de disponibilité cliquables → Effectif pré-filtré,
// alertes conditionnelles, carrousel Où en sont-ils et carte Prochain match.

import { useRef } from 'react'
import { WeatherGlyph } from '../components/MeteoCard'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Ring, StatusPill } from '../components/ui'
import { fmtDateShort, nf, PHASES_BLESSURE } from '../constants'
import { emitTourAction } from '../demo/tourEvents'
import { computePlayerLoad, effectiveStatusOf } from '../lib/calc'
import { fmtNull, fmtRang } from '../lib/format'
import {
  CATEGORIES_NON_CHARGEES,
  CLUB_INFO,
  COMPETITION_F3,
  EQUIPES_SEED,
  META_INFO
} from '../lib/seed'
import {
  goToRpe,
  goToSquadWithStatus,
  openPlayerSheet,
  scopedPlayers,
  setMeteoOpen,
  setTab,
  setTeamScope,
  useApp
} from '../store'
import type { MeteoPoitiers, StatutEffectif } from '../types'

const DISPO_DEFS: { key: StatutEffectif; label: string; color: string }[] = [
  { key: 'Apte', label: 'Aptes', color: 'var(--ok)' },
  { key: 'Reprise aménagée', label: 'Reprise aménagée', color: 'var(--warn)' },
  { key: 'Indisponible', label: 'Indisponibles', color: 'var(--bad)' },
  { key: 'Carton Bleu FFR', label: 'Carton Bleu', color: 'var(--blue)' }
]

export default function Dashboard({ meteo }: { meteo: MeteoPoitiers }) {
  const {
    players,
    injuries,
    concussions,
    testResults,
    srpe,
    wellness,
    teamScope,
    meteoOpen,
    demoCreatedPlayerId,
    tourLockedTab
  } = useApp()
  const isDashLocked = tourLockedTab === 'dashboard'
  const carRef = useRef<HTMLDivElement>(null)

  const activeTeam = teamScope === 'all' ? null : EQUIPES_SEED.find(e => e.id === teamScope) ?? null
  const scoped = scopedPlayers(players, teamScope)
  const scopedIds = new Set(scoped.map(p => p.id))
  const playerById = new Map(players.map(p => [p.id, p]))

  const demoCreatedPlayer = demoCreatedPlayerId ? playerById.get(demoCreatedPlayerId) ?? null : null
  const targetDispoKey: StatutEffectif = demoCreatedPlayer
    ? effectiveStatusOf(demoCreatedPlayer, injuries, concussions).statut
    : 'Apte'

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
    c => !c.closed && scopedIds.has(c.joueurId)
  )

  const loadList = scoped.map(player => ({
    player,
    load: computePlayerLoad(player.id, srpe, wellness)
  }))
  const hooperAnswered = loadList.filter(x => x.load.dernierHooper).length
  const srpeTracked = loadList.filter(x => x.load.nbSeances28j > 0).length
  const testedUnique = new Set(testResults.filter(r => scopedIds.has(r.joueurId)).map(r => r.joueurId)).size
  const hooperHasDemo = loadList.some(x => x.load.dernierHooper?.isDemo)
  const srpeHasDemo = loadList.some(x => x.load.nbSeances28j > 0 && x.load.isDemo)
  const testsHasDemo = testResults.some(r => scopedIds.has(r.joueurId) && r.isDemo)
  const loadAlerts = loadList.filter(
    x => x.load.hooperEval?.isAlert || x.load.zone === 'sur_risque' || x.load.zone === 'sous_charge'
  )

  const nextMatchF3 = COMPETITION_F3.calendrierPhaseRetour[0]
  const nextDate = new Date(`${nextMatchF3.date}T12:00:00`)
  const nextDow = nextDate.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
  const nextDay = nextMatchF3.date.slice(8, 10)

  const slideCarousel = (dir: -1 | 1) => {
    carRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }

  const totalAlerts = activeConcussions.length + activeInjuries.length + loadAlerts.length
  const alertPreview = [
    activeConcussions.length ? `${activeConcussions.length} Carton Bleu` : '',
    activeInjuries.length ? `${activeInjuries.length} blessé(s)` : '',
    loadAlerts.length ? `${loadAlerts.length} vigilance charge` : ''
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="stack" style={{ gap: 22 }}>
      {/* En-tête équipe + compétition/poule + filigrane très discret (3.8 %) de La Grand'Goule */}
      <section className="card hero-banner" style={{ gap: 12 }}>
        <div className="page-header" style={{ position: 'relative', zIndex: 1 }}>
          <div>
            <p className="eyebrow">
              {activeTeam
                ? `${activeTeam.competition} · ${activeTeam.poule} · Format ${activeTeam.format}`
                : `${CLUB_INFO.nom} · 4 équipes actives · Saison ${META_INFO.saison}`}
            </p>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <h1 className="page-title">
                {activeTeam ? activeTeam.nom : 'Tableau de bord'}
              </h1>
              {(hooperHasDemo || srpeHasDemo || testsHasDemo || activeConcussions.some(c => c.isDemo) || activeInjuries.some(i => i.isDemo)) && (
                <DemoBadge label="DONNÉES DÉMO" />
              )}
            </div>
          </div>

          <div className="row" style={{ flexWrap: 'wrap' }}>
            {/* Accès rapide météo gazon naturel Stade Paul-Rébeilleau → déplie le tiroir gauche */}
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setMeteoOpen(!meteoOpen)}
              title="Ouvrir le panneau météo Poitiers dans la barre gauche"
            >
              <WeatherGlyph kind={meteo.kind} size={15} />
              <span className="num">{Math.round(meteo.temperatureC)}°C</span>
              <span className="muted">· {meteo.etatTerrain}</span>
            </button>
            <button
              type="button"
              className="btn sm primary"
              data-tour-locked={isDashLocked ? 'Disponible en démo libre' : undefined}
              onClick={() => setTab('matches')}
            >
              <Icon name="trophy" size={15} />
              Feuille de match
            </button>
          </div>
        </div>

        {/* Synthèse sportive réelle si une équipe est sélectionnée */}
        {activeTeam && (
          <div className="form-grid cols-3" style={{ position: 'relative', zIndex: 1 }}>
            <div className="card-elev">
              <div className="small muted">Classement ({activeTeam.bilan.dateReference})</div>
              <div className="kpi-value" style={{ fontSize: 24, marginTop: 2 }}>
                {fmtRang(activeTeam.bilan.rang, activeTeam.genre === 'F')} · {activeTeam.bilan.points} pts
              </div>
              <div className="small muted num">
                {activeTeam.bilan.joues}J · {activeTeam.bilan.victoires}V–{activeTeam.bilan.nuls}N–{activeTeam.bilan.defaites}D
              </div>
            </div>

            <div className="card-elev">
              <div className="small muted">Points marqués / encaissés</div>
              <div className="kpi-value" style={{ fontSize: 24, marginTop: 2 }}>
                {fmtNull(activeTeam.bilan.pointsMarques)} / {fmtNull(activeTeam.bilan.pointsEncaisses)}
              </div>
              <div className="small muted num">
                Différence :{' '}
                {activeTeam.bilan.difference !== null
                  ? `${activeTeam.bilan.difference > 0 ? '+' : ''}${activeTeam.bilan.difference}`
                  : '—'}
              </div>
            </div>

            <div className="card-elev">
              <div className="small muted">Domicile / Extérieur & Repère</div>
              <div style={{ fontWeight: 600, marginTop: 3 }} className="num">
                {activeTeam.bilan.bilanDomicile
                  ? `Dom. ${activeTeam.bilan.bilanDomicile} · Ext. ${fmtNull(activeTeam.bilan.bilanExterieur)}`
                  : `${activeTeam.niveau}`}
              </div>
              <div className="small muted">{fmtNull(activeTeam.bilan.note)}</div>
            </div>
          </div>
        )}
      </section>

      {/* Grille 2 colonnes ergonomique */}
      <div className="d-grid" data-tour="dashboard-pilotage" data-tour-id="dashboard-pilotage">
        {/* Colonne gauche : Prochain match + Disponibilité Hero + Alertes actives conditionnelles */}
        <div className="d-col">
          {/* Carte Prochain match (vraie date pour F3, sinon bilan réel + mention FFR / Oval-e) */}
          {!activeTeam || activeTeam.calendrierDisponible ? (
            <button
              type="button"
              className="card tap"
              data-tour="dashboard-highlights"
              onClick={() => setTab('matches')}
            >
              <div className="next-match">
                <span className="date-box">
                  <small>{nextDow}</small>
                  <b>{nextDay}</b>
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="eyebrow">Prochain match · {COMPETITION_F3.nom}</p>
                  <h3 className="card-title" style={{ marginTop: 2 }}>
                    Stade Poitevin vs {nextMatchF3.adversaire}
                  </h3>
                  <div className="small muted">
                    {fmtDateShort(nextMatchF3.date)} · {nextMatchF3.heureLocale ?? 'Horaire à confirmer'} ·{' '}
                    {nextMatchF3.stade ?? nextMatchF3.lieu}
                  </div>
                </div>
                <Icon name="chevr" size={16} />
              </div>
            </button>
          ) : (
            <section className="card" data-tour="dashboard-highlights">
              <div className="row-between">
                <div>
                  <p className="eyebrow">Prochain match · {activeTeam.nomCourt}</p>
                  <h3 className="card-title">Calendrier à synchroniser via FFR / Oval-e</h3>
                </div>
                <span className="pill ok num">
                  {fmtRang(activeTeam.bilan.rang, activeTeam.genre === 'F')} · {activeTeam.bilan.points} pts
                </span>
              </div>
              <div className="small muted num">
                Dernier bilan réel ({activeTeam.bilan.dateReference}) : {activeTeam.bilan.joues}J ·{' '}
                {activeTeam.bilan.victoires}V–{activeTeam.bilan.nuls}N–{activeTeam.bilan.defaites}D
                {activeTeam.bilan.note ? ` · ${activeTeam.bilan.note}` : ''}
              </div>
            </section>
          )}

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
              <li><i style={{ background: 'var(--bad)' }} />Indispos <b className="num">{indispos.length}</b></li>
              <li><i style={{ background: 'var(--blue)' }} />Carton Bleu <b className="num">{cartonsBleus.length}</b></li>
            </ul>

            <button
              type="button"
              className="btn primary full"
              data-tour-locked={isDashLocked ? 'Disponible en démo libre' : undefined}
              onClick={() => goToSquadWithStatus('all')}
            >
              <Icon name="users" size={17} />
              Ouvrir l’effectif ({scoped.length})
            </button>
          </section>

          {/* Encart d'alertes actives UNIQUEMENT s'il y a au moins un cas dans l'équipe */}
          {totalAlerts > 0 && (
            <Fold
              title="Alertes actives"
              count={totalAlerts}
              preview={alertPreview}
              defaultOpen
            >
              <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
                {activeConcussions.map(cb => {
                  const p = playerById.get(cb.joueurId)
                  if (!p) return null
                  return (
                    <button key={cb.id} type="button" className="li" onClick={() => openPlayerSheet(p.id)}>
                      <Avatar player={p} statut="Carton Bleu FFR" />
                      <span className="li-main">
                        <b>{p.nomComplet}</b>
                        <span>
                          Carton Bleu FFR · Palier {cb.palierActuel}/6 · retour min. {fmtDateShort(cb.datesSeuils.retourMatchMin)}
                        </span>
                      </span>
                      <span className="li-end">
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
                        <span>
                          {inj.zoneAnatomique} · {inj.type} · retour est. {fmtDateShort(inj.dateRetourEstimee)}
                        </span>
                      </span>
                      <span className="li-end">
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
                      <span className={`pill ${load.hooperEval?.isAlert || load.zone === 'sur_risque' ? 'bad' : 'warn'}`}>
                        Charge
                      </span>
                      <Icon name="chevr" size={14} />
                    </span>
                  </button>
                ))}
              </div>
            </Fold>
          )}
        </div>

        {/* Colonne droite : 3 anneaux + 4 compteurs disponibilité cliquables → Effectif + Carrousel Où en sont-ils */}
        <div className="d-col">
          <div className="grid-3">
            <button type="button" className="card tap" style={{ padding: 14, gap: 10 }} onClick={() => goToRpe('wellness')}>
              <div className="row-between" style={{ width: '100%', alignItems: 'flex-start' }}>
                <Ring value={hooperAnswered / Math.max(1, scoped.length)} size={50} stroke={5} color="var(--primary)">
                  <span className="num">{hooperAnswered}</span>
                </Ring>
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Bien-être</div>
                <div className="small muted num">{hooperAnswered}/{scoped.length} Hooper</div>
              </div>
            </button>

            <button type="button" className="card tap" style={{ padding: 14, gap: 10 }} onClick={() => goToRpe('donnees')}>
              <div className="row-between" style={{ width: '100%', alignItems: 'flex-start' }}>
                <Ring value={srpeTracked / Math.max(1, scoped.length)} size={50} stroke={5} color="var(--ok)">
                  <span className="num">{srpeTracked}</span>
                </Ring>
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Charge sRPE</div>
                <div className="small muted num">{srpeTracked} suivis</div>
              </div>
            </button>

            <button type="button" className="card tap" style={{ padding: 14, gap: 10 }} onClick={() => setTab('tests')}>
              <div className="row-between" style={{ width: '100%', alignItems: 'flex-start' }}>
                <Ring value={testedUnique / Math.max(1, scoped.length)} size={50} stroke={5} color="var(--blue)">
                  <span className="num">{testedUnique}</span>
                </Ring>
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Tests terrain</div>
                <div className="small muted num">6 tests SPR</div>
              </div>
            </button>
          </div>

          {/* 4 compteurs de disponibilité cliquables → ouvrent l'Effectif pré-filtré sur ce statut */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Disponibilité</h2>
              <span className="cnt num">{scoped.length} joueurs</span>
              <button
                type="button"
                className="more"
                data-tour-locked={isDashLocked ? 'Disponible en démo libre' : undefined}
                onClick={() => goToSquadWithStatus('all')}
              >
                Ouvrir Effectif ›
              </button>
            </div>

            <div className="dispo-grid">
              {DISPO_DEFS.map(d => {
                const n = countBy(d.key).length
                return (
                  <button
                    key={d.key}
                    type="button"
                    className="dispo-tile"
                    data-tour={d.key === targetDispoKey ? 'dispo-counter' : undefined}
                    style={{ ['--c' as string]: d.color }}
                    onClick={() => {
                      emitTourAction('dispo_filter_clicked')
                      goToSquadWithStatus(d.key)
                    }}
                    title={`Voir les joueurs « ${d.label} » dans l'Effectif`}
                  >
                    <b className="num" style={{ color: n > 0 ? d.color : 'var(--text-muted)' }}>
                      {n}
                    </b>
                    <span>{d.label}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Carrousel « Où en sont-ils » */}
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
                      </div>
                      <div className="small">
                        {inj.zoneAnatomique} · {inj.type}
                      </div>
                      <StatusPill statut={st} />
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

      {/* Les 4 équipes actives (synthèse sportive réelle complète) */}
      <section className="sec">
        <div className="sec-h">
          <h2 className="sec-title">Les 4 équipes actives</h2>
          <span className="cnt">Bilan au {META_INFO.dateReferenceSportive}</span>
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
                    {fmtRang(eq.bilan.rang, eq.genre === 'F')} · {eq.bilan.points} pts
                  </span>
                </div>
                <div className="row-between small muted num">
                  <span>
                    {eq.bilan.joues}J · {eq.bilan.victoires}V–{eq.bilan.nuls}N–{eq.bilan.defaites}D · PM/PE{' '}
                    {fmtNull(eq.bilan.pointsMarques)}/{fmtNull(eq.bilan.pointsEncaisses)} · Diff{' '}
                    {eq.bilan.difference !== null ? `${eq.bilan.difference > 0 ? '+' : ''}${eq.bilan.difference}` : '—'}
                  </span>
                  <span>{count} joueurs</span>
                </div>
                {(eq.bilan.bilanDomicile || eq.bilan.note) && (
                  <div className="small muted">
                    {eq.bilan.bilanDomicile ? `Dom. ${eq.bilan.bilanDomicile} · Ext. ${fmtNull(eq.bilan.bilanExterieur)} · ` : ''}
                    {eq.bilan.note ?? ''}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </section>

      {/* Mention discrète Oval-e + transparence démo */}
      <div className="ovale-footer-note">
        <span>
          <strong>Autres catégories prêtes via import CSV Oval-e :</strong>{' '}
          {CATEGORIES_NON_CHARGEES.liste.join(' · ')}
        </span>
        <button type="button" className="btn sm ghost" onClick={() => setTab('squad')}>
          Import CSV Oval-e
        </button>
      </div>

      <DemoWarningBanner text="Les dossiers portant le badge DONNÉES DÉMO sont purement fictifs et ne reflètent jamais l’état de santé réel d’un joueur." />
    </div>
  )
}
