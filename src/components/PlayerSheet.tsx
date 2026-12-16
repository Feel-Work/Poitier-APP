// Fiche individuelle joueur — tiroir latéral épuré Noir & Blanc

import { useState } from 'react'
import { calcAge, fmtDateShort, nf, TEAM_SHORT } from '../constants'
import { activeConcussionOf, activeInjuryOf, computePlayerLoad, effectiveStatusOf } from '../lib/calc'
import { EQUIPES_SEED } from '../lib/seed'
import {
  openPlayerSheet,
  togglePlayerTeam,
  updatePlayerBaseStatus,
  useApp
} from '../store'
import type { StatutMedicalBase } from '../types'
import { Avatar, DemoBadge, Seg, Sheet, StatusPill } from './ui'

type SheetTab = 'profil' | 'medical' | 'tests' | 'charge'

export default function PlayerSheet({ playerId }: { playerId: string }) {
  const { players, injuries, concussions, testResults, campaigns, srpe, wellness } = useApp()
  const [tab, setTab] = useState<SheetTab>('profil')

  const player = players.find(p => p.id === playerId)
  if (!player) return null

  const eff = effectiveStatusOf(player, injuries, concussions)
  const activeInj = activeInjuryOf(player.id, injuries)
  const activeCb = activeConcussionOf(player.id, concussions)
  const allInj = injuries.filter(i => i.joueurId === player.id)
  const allCb = concussions.filter(c => c.joueurId === player.id)
  const pTests = testResults
    .filter(r => r.joueurId === player.id)
    .sort((a, b) => b.date.localeCompare(a.date))
  const load = computePlayerLoad(player.id, srpe, wellness)
  const age = calcAge(player.dateNaissance)
  const campById = new Map(campaigns.map(c => [c.id, c.nom]))

  return (
    <Sheet
      title={player.nomComplet}
      subtitle={`${player.poste} · ${player.ligne} · ${player.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}`}
      onClose={() => openPlayerSheet(null)}
    >
      <div className="row" style={{ gap: 14 }}>
        <Avatar player={player} statut={eff.statut} size="lg" />
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <StatusPill statut={eff.statut} isDemo={eff.isDemoStatus} />
          {player.equipeIds.length > 1 && <span className="pill blue">Passerelle</span>}
          {player.roles.map(r => (
            <span key={r} className="pill captain">
              {r}
            </span>
          ))}
          {player.recrue2026 && <span className="pill muted">Recrue 2026</span>}
          <span className="pill muted num">
            {player.nationalite.codeDrapeau} · {player.nationalite.libelle}
          </span>
        </div>
      </div>

      <Seg
        ariaLabel="Onglets fiche joueur"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'profil', label: 'Profil' },
          { value: 'medical', label: 'Médical', count: allInj.length + allCb.length },
          { value: 'tests', label: 'Tests', count: pTests.length },
          { value: 'charge', label: 'Charge' }
        ]}
      />

      {tab === 'profil' && (
        <div className="stack">
          <div className="form-grid cols-3">
            <div className="card-elev">
              <div className="small muted">Âge / Naissance</div>
              <div className="num" style={{ fontWeight: 600, marginTop: 3 }}>
                {age !== null ? `${age} ans` : 'À compléter Oval-e'}
              </div>
              <div className="small muted">{player.dateNaissance ?? 'Non renseignée'}</div>
            </div>
            <div className="card-elev">
              <div className="small muted">Anthropométrie</div>
              <div className="num" style={{ fontWeight: 600, marginTop: 3 }}>
                {player.anthropometrie.tailleCm ? `${player.anthropometrie.tailleCm} cm` : '—'} ·{' '}
                {player.anthropometrie.poidsKg ? `${player.anthropometrie.poidsKg} kg` : '—'}
              </div>
              <div className="small muted">Licence : {player.numeroLicence || 'Via CSV Oval-e'}</div>
            </div>
            <div className="card-elev">
              <div className="small muted">Saison 2026-2027</div>
              <div className="num" style={{ fontWeight: 600, marginTop: 3 }}>
                {player.stats2026_2027.feuilles ?? '—'} f. · {player.stats2026_2027.points ?? '—'} pts
              </div>
              <div className="small muted">{player.provenance || 'Effectif SPR'}</div>
            </div>
          </div>

          <div className="card-elev stack" style={{ gap: 8 }}>
            <div className="small muted" style={{ fontWeight: 600 }}>
              Équipes actives (multi-affectation passerelle)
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
                {(['Apte', 'Reprise aménagée', 'Indisponible'] as StatutMedicalBase[]).map(st => (
                  <button
                    key={st}
                    type="button"
                    className="chip"
                    aria-pressed={player.statutMedicalBase === st}
                    onClick={() => updatePlayerBaseStatus(player.id, st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'medical' && (
        <div className="stack">
          {allCb.map(c => (
            <div key={c.id} className="card-elev stack" style={{ gap: 6 }}>
              <div className="row-between">
                <strong>Carton Bleu FFR · Palier {c.palierActuel}/6</strong>
                <div className="row">
                  {c.isDemo && <DemoBadge />}
                  <span className="pill blue">{c.statut}</span>
                </div>
              </div>
              <div className="small muted num">
                Incident {fmtDateShort(c.dateIncident)} · Contact min. {fmtDateShort(c.datesSeuils.contactMin)} · Retour match min. {fmtDateShort(c.datesSeuils.retourMatchMin)}
              </div>
              {c.note && <div className="small">{c.note}</div>}
            </div>
          ))}

          {allInj.map(i => (
            <div key={i.id} className="card-elev stack" style={{ gap: 6 }}>
              <div className="row-between">
                <strong>
                  {i.zoneAnatomique} — {i.type}
                </strong>
                <div className="row">
                  {i.isDemo && <DemoBadge />}
                  <span className={`pill ${i.statut === 'Indisponible' ? 'bad' : i.statut === 'Reprise aménagée' ? 'warn' : 'ok'}`}>
                    {i.statut}
                  </span>
                </div>
              </div>
              <div className="small muted num">
                Début {fmtDateShort(i.dateDebut)} · Retour est. {fmtDateShort(i.dateRetourEstimee)} · Phase {i.phase}
              </div>
              {i.note && <div className="small">{i.note}</div>}
            </div>
          ))}

          {!allCb.length && !allInj.length && (
            <div className="empty-state">Aucun dossier blessure ou Carton Bleu enregistré.</div>
          )}
        </div>
      )}

      {tab === 'tests' && (
        <div className="stack">
          {pTests.length === 0 ? (
            <div className="empty-state">Aucun test terrain enregistré pour cet athlète.</div>
          ) : (
            pTests.map(r => (
              <div key={r.id} className="card-elev stack" style={{ gap: 8 }}>
                <div className="row-between">
                  <strong>{campById.get(r.campagneId) ?? r.campagneId}</strong>
                  <div className="row">
                    {r.isDemo && <DemoBadge />}
                    <span className="small muted num">{r.date}</span>
                  </div>
                </div>
                <div className="form-grid cols-2 small num">
                  <div>
                    <span className="muted">Bronco : </span>
                    <strong>{r.mesures.bronco1200?.tempsFormate ?? '—'}</strong>
                    {r.mesures.bronco1200?.masKmhCalculee && (
                      <span className="muted"> ({r.mesures.bronco1200.masKmhCalculee} km/h)</span>
                    )}
                  </div>
                  <div>
                    <span className="muted">30-15 IFT : </span>
                    <strong>{r.mesures.ift30_15?.viftKmh ? `${r.mesures.ift30_15.viftKmh} km/h` : '—'}</strong>
                  </div>
                  <div>
                    <span className="muted">Yo-Yo IR1 : </span>
                    <strong>{r.mesures.yoyoIr1?.distanceM ? `${r.mesures.yoyoIr1.distanceM} m` : '—'}</strong>
                  </div>
                  <div>
                    <span className="muted">Sprints 10/20/40 : </span>
                    <strong>
                      {r.mesures.sprints?.t10mS ?? '—'} / {r.mesures.sprints?.t20mS ?? '—'} / {r.mesures.sprints?.t40mS ?? '—'} s
                    </strong>
                  </div>
                  <div>
                    <span className="muted">505 G/D : </span>
                    <strong>
                      {r.mesures.test505?.gaucheS ?? '—'} / {r.mesures.test505?.droiteS ?? '—'} s
                    </strong>
                  </div>
                  <div>
                    <span className="muted">Broad Jump : </span>
                    <strong>{r.mesures.broadJump?.distanceCm ? `${r.mesures.broadJump.distanceCm} cm` : '—'}</strong>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'charge' && (
        <div className="stack">
          {load.isDemo && (
            <div className="row">
              <DemoBadge label="Simulation démo" />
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
        </div>
      )}
    </Sheet>
  )
}
