// Fiche individuelle joueur — identité, drapeau null-safe, bio, stats réelles 2026-2027 (sans recalcul),
// multi-équipes many-to-many, et sections Tests terrain / Blessures / Carton Bleu FFR / Charge.

import { calcAge, fmtDateLong, fmtDateShort, nf, REATHLE_CRITERES, TEAM_SHORT } from '../constants'
import { emitTourAction } from '../demo/tourEvents'
import {
  activeConcussionOf,
  activeInjuryOf,
  compareMetric,
  computeConcussionThresholds,
  computePlayerLoad,
  effectiveStatusOf
} from '../lib/calc'
import { fmtNull, fmtToFill, isCaptainRole, passerelleOtherTeamsLabel } from '../lib/format'
import { EQUIPES_SEED, PROTOCOLE_CARTON_BLEU, REFERENTIELS_CONDITIONNELS } from '../lib/seed'
import {
  goToMedical,
  openPlayerSheet,
  setPlayerSheetTab,
  setTab as setAppTab,
  togglePlayerTeam,
  updatePlayerBaseStatus,
  useApp
} from '../store'
import type { StatutMedicalBase } from '../types'
import LoadChart from './LoadChart'
import { Avatar, DemoBadge, FlagIcon, Icon, Seg, Sheet, StatusPill } from './ui'

export default function PlayerSheet({ playerId }: { playerId: string }) {
  const {
    players,
    injuries,
    concussions,
    disciplineCards,
    testResults,
    campaigns,
    srpe,
    wellness,
    teamScope,
    playerSheetTab: tab,
    tourLockedTab
  } = useApp()
  const setTab = setPlayerSheetTab

  const player = players.find(p => p.id === playerId)
  if (!player) return null

  const eff = effectiveStatusOf(player, injuries, concussions)
  const activeInj = activeInjuryOf(player.id, injuries)
  const activeCb = activeConcussionOf(player.id, concussions)
  const allInj = injuries.filter(i => i.joueurId === player.id)
  const allCb = concussions.filter(c => c.joueurId === player.id)
  const allCards = disciplineCards
    .filter(c => c.joueurId === player.id)
    .sort((a, b) => b.dateMatch.localeCompare(a.dateMatch))
  const pTests = testResults
    .filter(r => r.joueurId === player.id)
    .sort((a, b) => b.date.localeCompare(a.date))
  const load = computePlayerLoad(player.id, srpe, wellness)
  const age = calcAge(player.dateNaissance)
  const otherTeams = passerelleOtherTeamsLabel(player, teamScope)
  const campById = new Map(campaigns.map(c => [c.id, c.nom]))
  const st = player.stats2026_2027

  return (
    <Sheet
      title={player.nomComplet}
      subtitle={`${player.poste} · ${player.ligne} · ${player.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}`}
      onClose={() => openPlayerSheet(null)}
    >
      {/* En-tête identité & badges */}
      <div className="row" style={{ gap: 14 }}>
        <Avatar player={player} statut={eff.statut} size="lg" />
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <StatusPill statut={eff.statut} isDemo={eff.isDemoStatus} badge={eff.badge} />
          {player.equipeIds.length > 1 && (
            <span className="pill blue">Passerelle · {otherTeams}</span>
          )}
          {player.roles.map(r => (
            <span key={r} className={`pill ${isCaptainRole(r) ? 'captain' : 'muted'}`}>
              {r}
            </span>
          ))}
          {player.recrue2026 && <span className="pill muted">Recrue 2026</span>}
          <span className="pill muted">
            {player.nationalite.codeDrapeau !== null && (
              <FlagIcon code={player.nationalite.codeDrapeau} />
            )}
            <span>{player.nationalite.libelle}</span>
          </span>
        </div>
      </div>

      <Seg
        ariaLabel="Onglets fiche joueur"
        value={tab}
        onChange={next => {
          setTab(next)
          if (next === 'blessures' || next === 'cartons') {
            emitTourAction('player_tab_switched')
          }
        }}
        options={[
          { value: 'profil', label: 'Profil' },
          { value: 'tests', label: 'Tests terrain', count: pTests.length },
          { value: 'blessures', label: 'Blessures', count: allInj.length, dataTour: 'player-sheet-medical-tab' },
          { value: 'cartons', label: 'Cartons', count: allCb.length + allCards.length },
          { value: 'charge', label: 'Charge' }
        ]}
      />

      {tab === 'profil' && (
        <div className="stack">
          {/* Bio & Identité (champs null affichés « — » ou « À renseigner ») */}
          <div className="form-grid cols-2">
            <div className="card-elev">
              <div className="small muted">Date de naissance</div>
              <div className="num" style={{ fontWeight: 600, marginTop: 3 }}>
                {player.dateNaissance ? fmtDateLong(player.dateNaissance) : '—'}
              </div>
              <div className="small muted num">
                {age !== null ? `${age} ans` : 'À compléter via CSV Oval-e'}
              </div>
            </div>

            <div className="card-elev">
              <div className="small muted">Anthropométrie</div>
              <div className="num" style={{ fontWeight: 600, marginTop: 3 }}>
                Taille : {fmtNull(player.anthropometrie.tailleCm, ' cm')} · Poids :{' '}
                {fmtNull(player.anthropometrie.poidsKg, ' kg')}
              </div>
              <div className="small muted">
                Licence FFR : {fmtToFill(player.numeroLicence)}
              </div>
            </div>

            <div className="card-elev">
              <div className="small muted">Nationalité</div>
              <div className="row" style={{ marginTop: 3, gap: 7 }}>
                {player.nationalite.codeDrapeau !== null && (
                  <FlagIcon code={player.nationalite.codeDrapeau} />
                )}
                <strong>{player.nationalite.libelle}</strong>
              </div>
              <div className="small muted">
                {player.nationalite.civileConfirmee
                  ? 'Civile confirmée'
                  : player.nationalite.libelle.toLowerCase().includes('confirmer')
                  ? 'Nationalité civile non renseignée'
                  : 'À confirmer Oval-e'}
              </div>
            </div>

            <div className="card-elev">
              <div className="small muted">Provenance</div>
              <div style={{ fontWeight: 600, marginTop: 3 }}>
                {fmtNull(player.provenance)}
              </div>
              <div className="small muted">
                {player.recrue2026 ? 'Recrue 2026-2027' : 'Effectif Stade Poitevin Rugby'}
              </div>
            </div>
          </div>

          {/* Statistiques réelles 2026-2027 (strictement sans recalcul des champs null) */}
          <div className="card-elev stack" style={{ gap: 10 }}>
            <div className="row-between">
              <strong style={{ fontSize: 13.5 }}>Statistiques réelles 2026-2027</strong>
              <span className="small muted">Données FFR au 13 déc. 2026</span>
            </div>
            <div className="stats-5">
              {[
                ['Feuilles', st.feuilles],
                ['Essais', st.essais],
                ['Transf.', st.transformations],
                ['Pénalités', st.penalites],
                ['Points', st.points]
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="stats-5-cell">
                  <div className="stats-5-lbl">{lbl}</div>
                  <div className="kpi-value" style={{ fontSize: 20, marginTop: 2 }}>
                    {fmtNull(val as number | null)}
                  </div>
                </div>
              ))}
            </div>
            {st.note && <div className="small muted">{st.note}</div>}
          </div>

          {/* Équipes actives many-to-many */}
          <div className="card-elev stack" style={{ gap: 8 }}>
            <div className="small muted" style={{ fontWeight: 600 }}>
              Équipes actives (relation many-to-many)
            </div>
            <div className="chip-group">
              {EQUIPES_SEED.map(eq => {
                const active = player.equipeIds.includes(eq.id)
                return (
                  <button
                    key={eq.id}
                    type="button"
                    className="chip"
                    aria-pressed={active}
                    onClick={() => togglePlayerTeam(player.id, eq.id)}
                  >
                    {eq.nomCourt}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Statut médical de base */}
          <div className="card-elev stack" style={{ gap: 8 }}>
            <div className="small muted" style={{ fontWeight: 600 }}>
              Statut médical de base
            </div>
            {activeCb || activeInj ? (
              <div className="small muted">
                Piloté par le dossier actif ({eff.statut} : {eff.motif}). Clôturez le dossier dans l’onglet Médical pour revenir au statut de base.
              </div>
            ) : (
              <div className="chip-group">
                {(['Apte', 'Reprise aménagée', 'Indisponible'] as StatutMedicalBase[]).map(s => (
                  <button
                    key={s}
                    type="button"
                    className="chip"
                    aria-pressed={player.statutMedicalBase === s}
                    onClick={() => updatePlayerBaseStatus(player.id, s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'tests' && (
        <div className="stack">
          {pTests.length === 0 ? (
            <div className="empty-state">Aucun test terrain enregistré pour cet athlète.</div>
          ) : (
            <>
              {pTests.length >= 2 && (() => {
                const latest = pTests[0]
                const prev = pTests[1]
                const dBronco = compareMetric(
                  prev.mesures.bronco1200?.tempsSecondes,
                  latest.mesures.bronco1200?.tempsSecondes,
                  'plus_bas',
                  's',
                  0
                )
                const dVift = compareMetric(
                  prev.mesures.ift30_15?.viftKmh,
                  latest.mesures.ift30_15?.viftKmh,
                  'plus_haut',
                  'km/h',
                  1
                )
                const d10 = compareMetric(
                  prev.mesures.sprints?.t10mS,
                  latest.mesures.sprints?.t10mS,
                  'plus_bas',
                  's',
                  2
                )
                const dBroad = compareMetric(
                  prev.mesures.broadJump?.distanceCm,
                  latest.mesures.broadJump?.distanceCm,
                  'plus_haut',
                  'cm',
                  0
                )
                return (
                  <div className="card-elev stack" style={{ gap: 8 }}>
                    <div className="small muted">
                      Évolution ({campById.get(prev.campagneId) ?? prev.campagneId} →{' '}
                      {campById.get(latest.campagneId) ?? latest.campagneId})
                    </div>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                      {dBronco && <span className={`pill ${dBronco.tone} num`}>Bronco {dBronco.label}</span>}
                      {dVift && <span className={`pill ${dVift.tone} num`}>30-15 IFT {dVift.label}</span>}
                      {d10 && <span className={`pill ${d10.tone} num`}>10 m {d10.label}</span>}
                      {dBroad && <span className={`pill ${dBroad.tone} num`}>Broad Jump {dBroad.label}</span>}
                    </div>
                  </div>
                )
              })()}

              {pTests.map(r => (
                <div key={r.id} className="card-elev stack" style={{ gap: 8 }}>
                  <div className="row-between">
                    <strong>{campById.get(r.campagneId) ?? r.campagneId}</strong>
                    <div className="row">
                      {r.isDemo && <DemoBadge label="DONNÉES DÉMO" />}
                      <span className="small muted num">{r.date}</span>
                    </div>
                  </div>
                  <div className="form-grid cols-2 small num">
                    <div>
                      <span className="muted">Bronco 1 200 m : </span>
                      <strong>{fmtNull(r.mesures.bronco1200?.tempsFormate)}</strong>
                      {r.mesures.bronco1200?.masMsCalculee && r.mesures.bronco1200?.masKmhCalculee && (
                        <div className="muted">
                          MAS {nf(r.mesures.bronco1200.masMsCalculee, 2)} m/s ·{' '}
                          {nf(r.mesures.bronco1200.masKmhCalculee, 2)} km/h
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="muted">30-15 IFT : </span>
                      <strong>{fmtNull(r.mesures.ift30_15?.viftKmh, ' km/h')}</strong>
                    </div>
                    <div>
                      <span className="muted">Yo-Yo IR1 : </span>
                      <strong>{fmtNull(r.mesures.yoyoIr1?.distanceM, ' m')}</strong>
                      {r.mesures.yoyoIr1?.palier && (
                        <span className="muted"> (pal. {r.mesures.yoyoIr1.palier})</span>
                      )}
                    </div>
                    <div>
                      <span className="muted">Sprints 10/20/40 : </span>
                      <strong>
                        {fmtNull(r.mesures.sprints?.t10mS)} / {fmtNull(r.mesures.sprints?.t20mS)} /{' '}
                        {fmtNull(r.mesures.sprints?.t40mS)} s
                      </strong>
                      <div className="muted">
                        Momentum 10 m :{' '}
                        {r.mesures.sprints?.sprintMomentum10mKgMs !== null &&
                        r.mesures.sprints?.sprintMomentum10mKgMs !== undefined
                          ? `${nf(r.mesures.sprints.sprintMomentum10mKgMs, 1)} kg·m/s`
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <span className="muted">Test 505 G/D : </span>
                      <strong>
                        {fmtNull(r.mesures.test505?.gaucheS)} / {fmtNull(r.mesures.test505?.droiteS)} s
                      </strong>
                      <div className="muted">
                        Asymétrie :{' '}
                        {r.mesures.test505?.asymetriePct !== null &&
                        r.mesures.test505?.asymetriePct !== undefined
                          ? `${nf(r.mesures.test505.asymetriePct, 2)} %`
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <span className="muted">Broad Jump : </span>
                      <strong>{fmtNull(r.mesures.broadJump?.distanceCm, ' cm')}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn sm ghost"
              data-tour-locked={tourLockedTab && tourLockedTab !== 'tests' ? 'Disponible en démo libre' : undefined}
              onClick={() => {
                openPlayerSheet(null)
                setAppTab('tests')
              }}
            >
              Ouvrir Tests physiques
            </button>
          </div>
        </div>
      )}

      {tab === 'blessures' && (
        <div className="stack" data-tour="player-sheet-medical-body">
          {allInj.length === 0 ? (
            <div className="empty-state">Aucune blessure enregistrée pour cet athlète.</div>
          ) : (
            allInj.map(i => (
              <div key={i.id} className="card-elev stack" style={{ gap: 6 }}>
                <div className="row-between">
                  <strong>
                    {i.tissu} · {i.zoneAnatomique}
                    {i.cote ? ` (${i.cote})` : ''} — {i.type}
                  </strong>
                  <div className="row">
                    {i.isDemo && <DemoBadge label="DONNÉES DÉMO" />}
                    <span
                      className={`pill ${
                        i.statut === 'Indisponible'
                          ? 'bad'
                          : i.statut === 'Reprise aménagée'
                          ? 'warn'
                          : 'ok'
                      }`}
                    >
                      {i.statut}
                    </span>
                  </div>
                </div>
                <div className="small muted num">
                  Gravité {i.gravite} · Début {fmtDateShort(i.dateDebut)} · Retour est.{' '}
                  {i.dateRetourEstimee ? fmtDateShort(i.dateRetourEstimee) : '—'} · Phase {i.phase}
                </div>
                <div className="small muted">Référent médical : {i.referentMedical}</div>
                {i.reathleEtapes && i.reathleEtapes.length > 0 && (
                  <div className="small muted num">
                    Réathlétisation : {i.reathleEtapes.length}/{REATHLE_CRITERES.length} critères validés
                  </div>
                )}
                {i.note && <div className="small">{i.note}</div>}
              </div>
            ))
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn sm ghost"
              data-tour-locked={tourLockedTab && tourLockedTab !== 'medical' ? 'Disponible en démo libre' : undefined}
              onClick={() => {
                openPlayerSheet(null)
                goToMedical('injuries')
              }}
            >
              Gérer Blessures & Réathlé
            </button>
          </div>
        </div>
      )}

      {tab === 'cartons' && (
        <div className="stack" data-tour="player-sheet-medical-body">
          {allCb.length === 0 && allCards.length === 0 ? (
            <div className="empty-state">Aucun carton (Bleu FFR, Jaune ou Rouge) enregistré pour cet athlète.</div>
          ) : (
            <>
              {allCb.map(c => {
                const tranche = PROTOCOLE_CARTON_BLEU.tranchesAge[c.trancheAge]
                const retourMax =
                  c.datesSeuils.retourMatchMax ??
                  (c.recidiveNumero >= 3
                    ? computeConcussionThresholds(c.dateIncident, c.trancheAge, c.recidiveNumero)
                        .retourMatchMax
                    : null)
                return (
                  <div key={c.id} className="card-elev stack" style={{ gap: 8 }}>
                    <div className="row-between">
                      <strong>
                        Carton Bleu FFR · Palier {c.palierActuel}/6 ({tranche.libelle} ·{' '}
                        {c.recidiveNumero === 1
                          ? '1re'
                          : c.recidiveNumero === 2
                          ? '2e'
                          : `${c.recidiveNumero}e+`}
                        )
                      </strong>
                      <div className="row">
                        {c.isDemo && <DemoBadge label="DONNÉES DÉMO" />}
                        <span className={`pill ${c.closed ? 'ok' : 'blue'}`}>
                          {c.closed ? 'Validé FFR — Apte' : 'Indisponible — Carton Bleu'}
                        </span>
                      </div>
                    </div>
                    {c.recidiveNumero >= 3 && (
                      <div
                        className="info-banner"
                        style={{
                          background: 'var(--warn-soft)',
                          color: 'var(--warn-ink)',
                          padding: '8px 10px'
                        }}
                      >
                        <Icon name="alert" size={14} />
                        <span>
                          <strong>Avis neurologue obligatoire</strong> (arrêt J+90 à J+180)
                        </span>
                      </div>
                    )}
                    <div className="track">
                      {[1, 2, 3, 4, 5, 6].map(step => (
                        <span
                          key={step}
                          className={
                            c.paliersValides.includes(step)
                              ? 'done'
                              : c.palierActuel === step && !c.closed
                              ? 'blue'
                              : ''
                          }
                        />
                      ))}
                    </div>
                    <div className="small muted num">
                      Incident {fmtDateShort(c.dateIncident)} · Sans contact{' '}
                      {fmtDateShort(c.datesSeuils.sansContactMin)} · Contact{' '}
                      {fmtDateShort(c.datesSeuils.contactMin)} · Match{' '}
                      {fmtDateShort(c.datesSeuils.retourMatchMin)}
                      {retourMax ? ` → ${fmtDateShort(retourMax)}` : ''}
                    </div>
                    <div className="row small muted" style={{ flexWrap: 'wrap', gap: 10 }}>
                      <span>Certificat médical : {c.certificatMedicalRecu ? 'Reçu' : 'En attente'}</span>
                      <span>Commission FFR : {c.validationCommissionRegionale ? 'Validée' : 'En attente'}</span>
                      <span>Référent : {c.referentMedical}</span>
                    </div>
                    {c.note && <div className="small">{c.note}</div>}
                  </div>
                )
              })}

              {allCards.map(card => (
                <div key={card.id} className="card-elev stack" style={{ gap: 6 }}>
                  <div className="row-between">
                    <strong>
                      {card.couleur === 'rouge' ? 'Carton Rouge' : 'Carton Jaune'} · vs {card.adversaire}
                    </strong>
                    <div className="row">
                      {card.isDemo && <DemoBadge label="DONNÉES DÉMO" />}
                      <span className={`pill ${card.couleur === 'rouge' ? 'bad' : 'warn'}`}>
                        {card.statut}
                      </span>
                    </div>
                  </div>
                  <div className="small muted num">
                    {fmtDateShort(card.dateMatch)} · {TEAM_SHORT[card.equipeId]}
                    {card.minute !== null ? ` · ${card.minute}e min` : ''} · {card.motif}
                  </div>
                  {card.matchsSuspension !== null && card.matchsSuspension > 0 && (
                    <div className="small muted num">
                      Suspension : {card.matchsSuspension} match{card.matchsSuspension > 1 ? 's' : ''}
                      {card.dateFinSuspension ? ` (jusqu’au ${fmtDateShort(card.dateFinSuspension)})` : ''}
                    </div>
                  )}
                  {card.note && <div className="small">{card.note}</div>}
                </div>
              ))}
            </>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn sm ghost"
              data-tour-locked={tourLockedTab && tourLockedTab !== 'medical' ? 'Disponible en démo libre' : undefined}
              onClick={() => {
                openPlayerSheet(null)
                goToMedical('cartons')
              }}
            >
              Ouvrir Cartons dans Médical
            </button>
          </div>
        </div>
      )}

      {tab === 'charge' && (
        <div className="stack">
          {load.isDemo && (
            <div className="row">
              <DemoBadge label="DONNÉES DÉMO" />
              <span className="small muted">Série de démonstration préchargée.</span>
            </div>
          )}
          <div className="form-grid cols-3">
            <div className="card-elev">
              <div className="small muted">Charge 7j</div>
              <div className="kpi-value" style={{ fontSize: 22 }}>
                {nf(load.charge7j)}
              </div>
              <div className="small muted num">Chron. {nf(load.moyenneChronique28j)} UA/s</div>
            </div>
            <div className="card-elev">
              <div className="small muted">ACWR</div>
              <div className="kpi-value" style={{ fontSize: 22 }}>
                {load.acwr !== null ? nf(load.acwr, 2) : '—'}
              </div>
              <span className={`pill ${load.tone}`}>{load.zoneLabel}</span>
            </div>
            <div className="card-elev">
              <div className="small muted">Hooper</div>
              <div className="kpi-value" style={{ fontSize: 22 }}>
                {load.hooperEval ? `${load.hooperEval.total}/28` : '—'}
              </div>
              {load.hooperEval && (
                <span className={`pill ${load.hooperEval.tone}`}>
                  {load.hooperEval.isAlert ? 'Alerte' : load.hooperEval.reason || 'RAS'}
                </span>
              )}
            </div>
          </div>
          {load.dernierHooper && (
            <div className="card-elev small num">
              <strong>Hooper ({fmtDateShort(load.dernierHooper.date)}) :</strong> Sommeil {load.dernierHooper.sommeil}/7 · Fatigue {load.dernierHooper.fatigue}/7 · Stress {load.dernierHooper.stress}/7 · Courbatures {load.dernierHooper.courbatures}/7
            </div>
          )}
          <LoadChart
            id={`player-${player.id}`}
            entries={srpe}
            wellness={wellness}
            players={[player]}
            injuries={allInj}
            period={42}
            scopeLabel={player.nomComplet}
          />
          <div className="info-banner" style={{ padding: '9px 12px' }}>
            <Icon name="info" size={14} />
            <span>{REFERENTIELS_CONDITIONNELS.srpeAcwr.avertissement}</span>
          </div>
        </div>
      )}
    </Sheet>
  )
}
