// Onglet 5 : Matchs & Classement — Fédérale 3 Poule 14 (10 clubs, 4 zones 1–3 / 4–5 / 1–8 / 9–10,
// 8 matchs retour, 10 résultats aller), bilans réels des 3 autres équipes (+ mention FFR / Oval-e),
// et Feuille de match / Compo (15+7 en XV, 10 en X) avec blocage visuel automatique des joueurs Indisponibles ou Carton Bleu.

import { useEffect, useMemo, useState } from 'react'
import { DemoBadge, Icon, Seg, StatusPill } from '../components/ui'
import {
  COMPO_SLOTS_X_TITULAIRES,
  COMPO_SLOTS_XV_FINISSEURS,
  COMPO_SLOTS_XV_TITULAIRES,
  fmtDateShort,
  TEAM_SHORT
} from '../constants'
import { effectiveStatusOf } from '../lib/calc'
import { fmtNull, fmtRang } from '../lib/format'
import { exportLineupPdf } from '../lib/pdf'
import { COMPETITION_F3, EQUIPES_SEED } from '../lib/seed'
import { openPlayerSheet, saveMatchLineup, scopedPlayers, setMatchesSubTab, useApp } from '../store'
import type { Equipe, LineupSlot, MatchLineup, TeamId } from '../types'

const OVALE_SYNC_NOTICE = 'Calendrier détaillé et résultats à synchroniser via FFR / Oval-e'

export default function Matches() {
  const { teamScope, matchesSubTab: subTab, injuries, concussions } = useApp()
  const setSubTab = setMatchesSubTab
  const [lineupTeam, setLineupTeam] = useState<TeamId>(teamScope === 'all' ? 'team-f3' : teamScope)
  const hasDemoMatches =
    injuries.some(i => !i.closed && i.isDemo) || concussions.some(c => !c.closed && c.isDemo)

  useEffect(() => {
    if (teamScope !== 'all') {
      setLineupTeam(teamScope)
    }
  }, [teamScope])

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header" data-tour="matches-header">
        <div>
          <p className="eyebrow">
            {teamScope === 'all' || teamScope === 'team-f3'
              ? COMPETITION_F3.nom
              : `${EQUIPES_SEED.find(e => e.id === teamScope)?.competition ?? ''} · ${
                  EQUIPES_SEED.find(e => e.id === teamScope)?.poule ?? ''
                }`}
          </p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">Matchs & Classement</h1>
            {hasDemoMatches && <DemoBadge label="DONNÉES DÉMO" />}
          </div>
        </div>
        <Seg
          ariaLabel="Sous-onglets Matchs"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'calendar', label: 'Calendrier' },
            { value: 'standings', label: 'Classement Poule 14' },
            { value: 'lineup', label: 'Feuille de match' }
          ]}
        />
      </div>

      {subTab === 'calendar' && (
        <CalendarAndResults
          onOpenCompo={teamId => {
            setLineupTeam(teamId)
            setSubTab('lineup')
          }}
        />
      )}
      {subTab === 'standings' && <StandingsPoule14 />}
      {subTab === 'lineup' && <LineupBuilder teamId={lineupTeam} onChangeTeam={setLineupTeam} />}
    </div>
  )
}

function TeamBilanCard({
  eq,
  highlighted,
  onOpenCompo
}: {
  eq: Equipe
  highlighted?: boolean
  onOpenCompo: (teamId: TeamId) => void
}) {
  return (
    <div
      className="card"
      style={{
        padding: 18,
        gap: 10,
        boxShadow: highlighted ? 'inset 0 0 0 1.5px var(--primary)' : undefined
      }}
    >
      <div className="row-between">
        <div>
          <h3 className="card-title">{eq.nomCourt}</h3>
          <div className="small muted">
            {eq.competition} · {eq.poule} · Format {eq.format}
          </div>
        </div>
        <span className="pill ok num">
          {fmtRang(eq.bilan.rang, eq.genre === 'F')} · {eq.bilan.points} pts
        </span>
      </div>

      <div className="row-between small">
        <span className="num muted">
          {eq.bilan.joues}J · {eq.bilan.victoires}V–{eq.bilan.nuls}N–{eq.bilan.defaites}D · PM/PE{' '}
          {fmtNull(eq.bilan.pointsMarques)}/{fmtNull(eq.bilan.pointsEncaisses)} · Diff{' '}
          {eq.bilan.difference !== null
            ? `${eq.bilan.difference > 0 ? '+' : ''}${eq.bilan.difference}`
            : '—'}
        </span>
        <button type="button" className="btn sm ghost" onClick={() => onOpenCompo(eq.id)}>
          Compo {eq.formatCompo.titulaires}
          {eq.formatCompo.finisseurs ? `+${eq.formatCompo.finisseurs}` : ''}
        </button>
      </div>

      {eq.bilan.note && <div className="small muted">{eq.bilan.note}</div>}

      {!eq.calendrierDisponible && (
        <div className="info-banner" style={{ padding: '8px 11px', fontSize: 12 }}>
          <Icon name="info" size={14} />
          <span>{OVALE_SYNC_NOTICE}</span>
        </div>
      )}
    </div>
  )
}

function CalendarAndResults({ onOpenCompo }: { onOpenCompo: (teamId: TeamId) => void }) {
  const { teamScope } = useApp()
  const selectedNonF3 =
    teamScope !== 'all' && teamScope !== 'team-f3'
      ? EQUIPES_SEED.find(e => e.id === teamScope) ?? null
      : null
  const otherTeams = EQUIPES_SEED.filter(e => !e.calendrierDisponible)

  return (
    <div className="stack" style={{ gap: 22 }}>
      {/* Si une des 3 autres équipes est sélectionnée : carte récapitulative dédiée en premier */}
      {selectedNonF3 ? (
        <section className="sec">
          <div className="sec-h">
            <h2 className="sec-title">{selectedNonF3.nom}</h2>
            <span className="cnt num">Bilan au {selectedNonF3.bilan.dateReference}</span>
          </div>
          <TeamBilanCard eq={selectedNonF3} highlighted onOpenCompo={onOpenCompo} />
        </section>
      ) : (
        <>
          {/* Bilans réels des 3 autres équipes (calendrier non disponible) + Fédérale 3 */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Bilans des équipes actives</h2>
              <span className="cnt">4 équipes SPR</span>
            </div>
            <div className="grid-2">
              {EQUIPES_SEED.filter(eq => teamScope === 'all' || eq.id === teamScope).map(eq => (
                <TeamBilanCard
                  key={eq.id}
                  eq={eq}
                  highlighted={teamScope === eq.id}
                  onOpenCompo={onOpenCompo}
                />
              ))}
            </div>
          </section>
        </>
      )}

      {/* Phase Retour Fédérale 3 (8 matchs) */}
      {(teamScope === 'all' || teamScope === 'team-f3') && (
        <>
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Phase Retour · Fédérale 3 Poule 14</h2>
              <span className="cnt num">{COMPETITION_F3.calendrierPhaseRetour.length} matchs</span>
              <button type="button" className="more" onClick={() => onOpenCompo('team-f3')}>
                Ouvrir la compo ›
              </button>
            </div>

            <div className="list-card">
              {COMPETITION_F3.calendrierPhaseRetour.map((m, idx) => {
                const dt = new Date(`${m.date}T12:00:00`)
                const mon = dt.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')
                const day = m.date.slice(8, 10)
                return (
                  <div key={m.id} className="li noava">
                    <span
                      className="date-box"
                      style={{
                        width: 46,
                        height: 48,
                        borderRadius: 12,
                        background: idx === 0 ? 'var(--primary)' : 'var(--surface-elevated)',
                        color: idx === 0 ? 'var(--primary-ink)' : 'var(--text-primary)'
                      }}
                    >
                      <small>{mon}</small>
                      <b style={{ fontSize: 21 }}>{day}</b>
                    </span>
                    <span className="li-main">
                      <b>
                        {m.lieu === 'Domicile' ? `SPR vs ${m.adversaire}` : `${m.adversaire} vs SPR`}
                      </b>
                      <span>
                        {m.stade ?? '—'} · {m.heureLocale ?? '—'}
                      </span>
                    </span>
                    <span className="li-end">
                      <span className={`pill ${m.lieu === 'Domicile' ? 'ok' : 'muted'}`}>{m.lieu}</span>
                      {idx === 0 && (
                        <button type="button" className="btn sm primary" onClick={() => onOpenCompo('team-f3')}>
                          Compo
                        </button>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Phase Aller Fédérale 3 (10 résultats, affiche « — » si date est null) */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Phase Aller · Fédérale 3 Poule 14</h2>
              <span className="cnt num">
                {COMPETITION_F3.resultatsPhaseAller.length} résultats · 6V–4D (5V–0D à Rébeilleau)
              </span>
            </div>

            <div className="list-card">
              {COMPETITION_F3.resultatsPhaseAller.map(m => (
                <div key={m.id} className="li noava">
                  <span className="li-main">
                    <b>{m.adversaire}</b>
                    <span className="num">
                      {m.lieu} · Date : {m.date ? fmtDateShort(m.date) : '—'}
                    </span>
                  </span>
                  <span className="li-end">
                    <strong className="num" style={{ fontSize: 15 }}>
                      {m.scoreSPR} – {m.scoreAdversaire}
                    </strong>
                    <span
                      className={`pill ${m.issue === 'V' ? 'ok' : m.issue === 'D' ? 'bad' : 'warn'} num`}
                    >
                      {m.issue}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Si teamScope === 'team-f3', rappelle discrètement les 3 autres équipes en bas */}
      {teamScope === 'team-f3' && (
        <section className="sec">
          <div className="sec-h">
            <h2 className="sec-title">Autres équipes SPR</h2>
            <span className="cnt">{otherTeams.length} équipes</span>
          </div>
          <div className="grid-3 resp">
            {otherTeams.map(eq => (
              <TeamBilanCard key={eq.id} eq={eq} onOpenCompo={onOpenCompo} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function StandingsPoule14() {
  const zonesByRank = (rang: number) => {
    return COMPETITION_F3.zonesReglementaires.filter(z => z.rangs.includes(rang))
  }

  const toneForCode = (code: string): 'ok' | 'blue' | 'muted' | 'bad' => {
    if (code === 'qualif_directe') return 'ok'
    if (code === 'barrages') return 'blue'
    if (code === 'relegation') return 'bad'
    return 'muted'
  }

  const rangeLabel = (rangs: number[]) =>
    rangs.length > 1 ? `${rangs[0]}–${rangs[rangs.length - 1]}` : String(rangs[0] ?? '')

  return (
    <div className="stack" style={{ gap: 14 }} data-tour="matches-standings-table">
      {/* Légende complète des 4 zones réglementaires (1–3 / 4–5 / 1–8 / 9–10) */}
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        {COMPETITION_F3.zonesReglementaires.map(z => (
          <span key={z.code} className={`pill ${toneForCode(z.code)}`}>
            {rangeLabel(z.rangs)} : {z.libelle}
          </span>
        ))}
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 52 }}>Rang</th>
              <th>Club ({COMPETITION_F3.classementApresJ10.length})</th>
              <th style={{ textAlign: 'right' }}>Points</th>
              <th style={{ textAlign: 'right' }}>Diff.</th>
              <th>Zones réglementaires</th>
            </tr>
          </thead>
          <tbody>
            {COMPETITION_F3.classementApresJ10.map(row => {
              const rowZones = zonesByRank(row.rang)
              return (
                <tr key={row.club} className={row.estClubCourant ? 'row-highlight' : undefined}>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {row.rang}
                  </td>
                  <td>
                    <strong style={{ fontWeight: row.estClubCourant ? 700 : 500 }}>{row.club}</strong>
                    {row.estClubCourant && (
                      <span className="pill accent" style={{ marginLeft: 8, fontSize: 10.5 }}>
                        SPR
                      </span>
                    )}
                  </td>
                  <td className="td-num" style={{ fontWeight: 700 }}>
                    {row.points}
                  </td>
                  <td className="td-num muted">
                    {row.difference !== null ? `${row.difference > 0 ? '+' : ''}${row.difference}` : '—'}
                  </td>
                  <td>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                      {rowZones.map(z => (
                        <span key={z.code} className={`pill ${toneForCode(z.code)}`} style={{ fontSize: 11.5 }}>
                          {z.libelle}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function LineupBuilder({
  teamId,
  onChangeTeam
}: {
  teamId: TeamId
  onChangeTeam: (t: TeamId) => void
}) {
  const { players, injuries, concussions, disciplineCards, lineups } = useApp()
  const activeSanctionByPlayer = useMemo(() => {
    const map = new Map<string, (typeof disciplineCards)[number]>()
    for (const c of disciplineCards) {
      if (c.statut === 'Suspendu' || c.statut === 'En commission') {
        if (!map.has(c.joueurId) || c.statut === 'Suspendu') {
          map.set(c.joueurId, c)
        }
      }
    }
    return map
  }, [disciplineCards])
  const team = EQUIPES_SEED.find(e => e.id === teamId) ?? EQUIPES_SEED[0]
  const teamPool = useMemo(
    () => scopedPlayers(players, teamId).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamId]
  )
  const byId = useMemo(() => new Map(players.map(p => [p.id, p])), [players])

  const makeBlankLineup = (tId: TeamId): MatchLineup => {
    const eq = EQUIPES_SEED.find(e => e.id === tId) ?? EQUIPES_SEED[0]
    const isX = eq.format === 'X'
    return {
      id: `lineup-${tId}-current`,
      equipeId: tId,
      matchId: `${tId}-match`,
      dateMatch: tId === 'team-f3' ? COMPETITION_F3.calendrierPhaseRetour[0].date : '2027-01-17',
      adversaire: tId === 'team-f3' ? COMPETITION_F3.calendrierPhaseRetour[0].adversaire : 'Prochain adversaire',
      lieu: 'Domicile',
      titulaires: (isX ? COMPO_SLOTS_X_TITULAIRES : COMPO_SLOTS_XV_TITULAIRES).map(s => ({
        numero: s.numero,
        poste: s.poste,
        joueurId: null
      })),
      finisseurs: isX
        ? []
        : COMPO_SLOTS_XV_FINISSEURS.map(s => ({
            numero: s.numero,
            poste: s.poste,
            joueurId: null
          })),
      tempsDeJeu: {},
      notes: ''
    }
  }

  const [draft, setDraft] = useState<MatchLineup>(
    () => lineups.find(l => l.equipeId === teamId) ?? makeBlankLineup(teamId)
  )

  useEffect(() => {
    const found = lineups.find(l => l.equipeId === teamId)
    setDraft(found ?? makeBlankLineup(teamId))
  }, [teamId, lineups])

  const switchTeam = (nextTeam: TeamId) => {
    onChangeTeam(nextTeam)
  }

  // Joueurs automatiquement bloqués sur ce périmètre (Indisponible ou Carton Bleu FFR)
  const blockedInTeam = useMemo(() => {
    return teamPool
      .map(p => ({ player: p, eff: effectiveStatusOf(p, injuries, concussions) }))
      .filter(x => x.eff.statut === 'Indisponible' || x.eff.statut === 'Carton Bleu FFR')
  }, [teamPool, injuries, concussions])

  const allSlots = [...draft.titulaires, ...draft.finisseurs]
  const assignedIds = allSlots.map(s => s.joueurId).filter((id): id is string => !!id)
  const duplicates = assignedIds.filter((id, i) => assignedIds.indexOf(id) !== i)

  const medicalAlerts = assignedIds
    .map(id => {
      const p = byId.get(id)
      if (!p) return null
      const eff = effectiveStatusOf(p, injuries, concussions)
      if (eff.statut === 'Carton Bleu FFR' || eff.statut === 'Indisponible') {
        return { player: p, eff }
      }
      return null
    })
    .filter((x): x is NonNullable<typeof x> => !!x)

  const updateSlot = (kind: 'titulaires' | 'finisseurs', numero: number, joueurId: string | null) => {
    setDraft(cur => ({
      ...cur,
      [kind]: cur[kind].map(s => (s.numero === numero ? { ...s, joueurId } : s))
    }))
  }

  const removeAllBlockedFromDraft = () => {
    const blockedIds = new Set(medicalAlerts.map(a => a.player.id))
    setDraft(cur => ({
      ...cur,
      titulaires: cur.titulaires.map(s => (s.joueurId && blockedIds.has(s.joueurId) ? { ...s, joueurId: null } : s)),
      finisseurs: cur.finisseurs.map(s => (s.joueurId && blockedIds.has(s.joueurId) ? { ...s, joueurId: null } : s))
    }))
  }

  const setMinutes = (joueurId: string, mins: number) => {
    setDraft(cur => ({
      ...cur,
      tempsDeJeu: { ...cur.tempsDeJeu, [joueurId]: Math.max(0, Math.min(80, mins)) }
    }))
  }

  const renderSlotSection = (title: string, kind: 'titulaires' | 'finisseurs', slots: LineupSlot[]) => (
    <section className="sec">
      <div className="sec-h">
        <h2 className="sec-title">{title}</h2>
        <span className="cnt num">
          {slots.filter(s => s.joueurId).length}/{slots.length}
        </span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 44 }}>N°</th>
              <th style={{ width: 165 }}>Poste</th>
              <th>Joueur ({TEAM_SHORT[teamId]})</th>
              <th>Aptitude</th>
              <th style={{ textAlign: 'right', width: 175 }}>Minutes</th>
            </tr>
          </thead>
          <tbody>
            {slots.map(slot => {
              const p = slot.joueurId ? byId.get(slot.joueurId) : undefined
              const eff = p ? effectiveStatusOf(p, injuries, concussions) : null
              const sanction = p ? activeSanctionByPlayer.get(p.id) : undefined
              const isBlocked = eff?.statut === 'Carton Bleu FFR' || eff?.statut === 'Indisponible'
              const isDup = !!(slot.joueurId && duplicates.includes(slot.joueurId))
              const mins = slot.joueurId ? draft.tempsDeJeu[slot.joueurId] ?? 0 : 0

              return (
                <tr
                  key={slot.numero}
                  className={
                    eff?.statut === 'Carton Bleu FFR'
                      ? 'row-blocked-blue'
                      : eff?.statut === 'Indisponible'
                      ? 'row-blocked-bad'
                      : undefined
                  }
                >
                  <td className="num" style={{ fontWeight: 700 }}>
                    {slot.numero}
                  </td>
                  <td className="small muted">{slot.poste}</td>
                  <td>
                    <div className="row" style={{ gap: 8 }}>
                      <select
                        className="select"
                        style={{ minHeight: 36, padding: '5px 10px' }}
                        value={slot.joueurId ?? ''}
                        onChange={e => updateSlot(kind, slot.numero, e.target.value || null)}
                      >
                        <option value="">— Choisir —</option>
                        {teamPool.map(cand => {
                          const st = effectiveStatusOf(cand, injuries, concussions)
                          const candSanction = activeSanctionByPlayer.get(cand.id)
                          const candBlocked =
                            st.statut === 'Indisponible' || st.statut === 'Carton Bleu FFR'
                          return (
                            <option
                              key={cand.id}
                              value={cand.id}
                              disabled={candBlocked && cand.id !== slot.joueurId}
                            >
                              {cand.nomComplet} ({cand.poste})
                              {candBlocked
                                ? ` [BLOQUÉ — ${st.statut}]`
                                : st.statut !== 'Apte'
                                ? ` [${st.statut}]`
                                : ''}
                              {candSanction ? ` [${candSanction.statut}]` : ''}
                            </option>
                          )
                        })}
                      </select>
                      {isBlocked && (
                        <button
                          type="button"
                          className="btn sm danger"
                          onClick={() => updateSlot(kind, slot.numero, null)}
                          title="Retirer ce joueur bloqué de la feuille de match"
                        >
                          Retirer
                        </button>
                      )}
                    </div>
                    {isDup && (
                      <div className="small" style={{ color: 'var(--bad-ink)', marginTop: 2 }}>
                        Doublon sur la feuille
                      </div>
                    )}
                  </td>
                  <td>
                    {eff ? (
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        {isBlocked && (
                          <span className={`pill ${eff.statut === 'Carton Bleu FFR' ? 'blue' : 'bad'}`}>
                            <Icon name="lock" size={11} />
                            BLOQUÉ
                          </span>
                        )}
                        <StatusPill statut={eff.statut} isDemo={eff.isDemoStatus} badge={eff.badge} />
                        {sanction && (
                          <span className={`pill ${sanction.statut === 'Suspendu' ? 'bad' : 'warn'}`}>
                            {sanction.statut}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="small muted">—</span>
                    )}
                  </td>
                  <td className="td-num">
                    {slot.joueurId ? (
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                        {[0, 40, 80].map(m => (
                          <button
                            key={m}
                            type="button"
                            className="chip"
                            style={{ padding: '3px 7px', fontSize: 11.5 }}
                            aria-pressed={mins === m}
                            onClick={() => setMinutes(slot.joueurId!, m)}
                          >
                            {m}'
                          </button>
                        ))}
                        <input
                          type="number"
                          min={0}
                          max={80}
                          className="input num"
                          style={{ width: 54, minHeight: 30, padding: '2px 6px', textAlign: 'right' }}
                          value={mins}
                          onChange={e => setMinutes(slot.joueurId!, Number(e.target.value) || 0)}
                        />
                      </div>
                    ) : (
                      <span className="small muted">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )

  return (
    <div className="stack" style={{ gap: 18 }} data-tour="matches-lineup-workspace" data-tour-id="matches-lineup-workspace">
      <section className="card" data-tour="matches-lineup-card" data-tour-id="matches-lineup-card">
        <div className="row-between">
          <div className="chip-group">
            {EQUIPES_SEED.map(eq => (
              <button
                key={eq.id}
                type="button"
                className="chip"
                aria-pressed={teamId === eq.id}
                onClick={() => switchTeam(eq.id)}
              >
                {eq.nomCourt} ({eq.formatCompo.titulaires}
                {eq.formatCompo.finisseurs ? `+${eq.formatCompo.finisseurs}` : ''})
              </button>
            ))}
          </div>

          <div className="row">
            <button
              type="button"
              className="btn sm ghost"
              data-tour="matches-export-pdf"
              data-tour-id="matches-export-pdf"
              onClick={() => exportLineupPdf(draft, players, injuries, concussions)}
            >
              <Icon name="file" size={14} />
              PDF A4
            </button>
            <button
              type="button"
              className="btn sm primary"
              disabled={medicalAlerts.length > 0}
              title={
                medicalAlerts.length > 0
                  ? 'Retirez les joueurs Indisponibles ou sous Carton Bleu avant d’enregistrer'
                  : 'Enregistrer la feuille de match'
              }
              onClick={() => saveMatchLineup(draft)}
            >
              {medicalAlerts.length > 0 ? <Icon name="lock" size={15} /> : <Icon name="check" size={15} />}
              Enregistrer
            </button>
          </div>
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <label htmlFor="lm-adv">Adversaire</label>
            <input
              id="lm-adv"
              className="input"
              value={draft.adversaire}
              onChange={e => setDraft({ ...draft, adversaire: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="lm-date">Date</label>
            <input
              id="lm-date"
              type="date"
              className="input"
              value={draft.dateMatch ?? ''}
              onChange={e => setDraft({ ...draft, dateMatch: e.target.value || null })}
            />
          </div>
          <div className="field">
            <label htmlFor="lm-lieu">Lieu</label>
            <select
              id="lm-lieu"
              className="select"
              value={draft.lieu}
              onChange={e => setDraft({ ...draft, lieu: e.target.value as 'Domicile' | 'Extérieur' })}
            >
              <option value="Domicile">Domicile · Paul-Rébeilleau</option>
              <option value="Extérieur">Extérieur</option>
            </select>
          </div>
        </div>

        <div className="row-between small muted num">
          <span>
            Format {team.format} ({team.formatCompo.titulaires}
            {team.formatCompo.finisseurs ? `+${team.formatCompo.finisseurs}` : ''}) · Assignés :{' '}
            <strong>{assignedIds.length}</strong> / {allSlots.length}
          </span>
          {duplicates.length > 0 && (
            <span className="pill bad">{duplicates.length} doublon(s)</span>
          )}
        </div>

        {/* Blocage visuel automatique si un joueur assigné est Indisponible ou sous Carton Bleu */}
        {medicalAlerts.length > 0 && (
          <div
            className="info-banner row-between"
            role="alert"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)', alignItems: 'center' }}
          >
            <div className="row" style={{ gap: 10 }}>
              <Icon name="lock" size={16} />
              <span>
                <strong>Blocage médical feuille de match :</strong>{' '}
                {medicalAlerts
                  .map(a => `${a.player.nomComplet} (${a.eff.statut})`)
                  .join(', ')}{' '}
                — retirez ces joueurs pour valider la compo.
              </span>
            </div>
            <button type="button" className="btn sm danger" onClick={removeAllBlockedFromDraft}>
              Retirer ({medicalAlerts.length})
            </button>
          </div>
        )}

        {/* Récapitulatif permanent des joueurs verrouillés médicalement dans cette équipe */}
        {blockedInTeam.length > 0 && (
          <div className="card-elev stack" style={{ gap: 8 }}>
            <div className="row" style={{ gap: 8 }}>
              <Icon name="lock" size={14} />
              <strong className="small">
                Joueurs verrouillés automatiquement ({blockedInTeam.length}) — sélection bloquée sur la feuille
              </strong>
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {blockedInTeam.map(({ player, eff }) => (
                <button
                  key={player.id}
                  type="button"
                  className={`pill ${eff.statut === 'Carton Bleu FFR' ? 'blue' : 'bad'}`}
                  onClick={() => openPlayerSheet(player.id)}
                  title="Voir la fiche joueur"
                >
                  <Icon name="lock" size={11} />
                  <span>{player.nomComplet}</span>
                  <span>· {eff.statut === 'Carton Bleu FFR' ? 'Carton Bleu' : 'Indisponible'}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {renderSlotSection(`Titulaires`, 'titulaires', draft.titulaires)}
      {draft.finisseurs.length > 0 && renderSlotSection(`Finisseurs`, 'finisseurs', draft.finisseurs)}
    </div>
  )
}
