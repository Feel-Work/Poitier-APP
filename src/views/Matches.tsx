// Onglet 5 : Matchs & Classement — Calendrier F3 Poule 14, bilans des 4 équipes,
// Classement officiel et Feuille de match / Compo (15+7 ou 10) dans la finition Noir & Blanc sculptée.

import { useMemo, useState } from 'react'
import { Icon, Seg, StatusPill } from '../components/ui'
import {
  COMPO_SLOTS_X_TITULAIRES,
  COMPO_SLOTS_XV_FINISSEURS,
  COMPO_SLOTS_XV_TITULAIRES,
  fmtDateShort,
  TEAM_SHORT
} from '../constants'
import { effectiveStatusOf } from '../lib/calc'
import { exportLineupPdf } from '../lib/pdf'
import { COMPETITION_F3, EQUIPES_SEED } from '../lib/seed'
import { saveMatchLineup, scopedPlayers, useApp } from '../store'
import type { LineupSlot, MatchLineup, TeamId } from '../types'

type SubTab = 'calendar' | 'standings' | 'lineup'

export default function Matches() {
  const { teamScope } = useApp()
  const [subTab, setSubTab] = useState<SubTab>('calendar')
  const [lineupTeam, setLineupTeam] = useState<TeamId>(teamScope === 'all' ? 'team-f3' : teamScope)

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">{COMPETITION_F3.nom}</p>
          <h1 className="page-title">Matchs & Classement</h1>
        </div>
        <Seg
          ariaLabel="Sous-onglets Matchs"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'calendar', label: 'Calendrier' },
            { value: 'standings', label: 'Classement' },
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

function CalendarAndResults({ onOpenCompo }: { onOpenCompo: (teamId: TeamId) => void }) {
  return (
    <div className="stack" style={{ gap: 22 }}>
      {/* Bilans des 4 équipes actives */}
      <div className="grid-2">
        {EQUIPES_SEED.map(eq => (
          <div key={eq.id} className="card" style={{ padding: 18, gap: 10 }}>
            <div className="row-between">
              <div>
                <h3 className="card-title">{eq.nomCourt}</h3>
                <div className="small muted">
                  {eq.competition} · {eq.poule}
                </div>
              </div>
              <span className="pill ok num">
                {eq.bilan.rang}e · {eq.bilan.points} pts
              </span>
            </div>
            <div className="row-between small">
              <span className="num muted">
                {eq.bilan.joues}J · {eq.bilan.victoires}V–{eq.bilan.nuls}N–{eq.bilan.defaites}D
                {eq.bilan.pointsMarques !== null ? ` · ${eq.bilan.pointsMarques}/${eq.bilan.pointsEncaisses}` : ''}
              </span>
              <button type="button" className="btn sm ghost" onClick={() => onOpenCompo(eq.id)}>
                Compo {eq.formatCompo.titulaires}
                {eq.formatCompo.finisseurs ? `+${eq.formatCompo.finisseurs}` : ''}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Phase Retour Fédérale 3 */}
      <section className="sec">
        <div className="sec-h">
          <h2 className="sec-title">Phase Retour · Fédérale 3</h2>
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
                    {m.stade ?? 'Terrain adverse'} · {m.heureLocale ?? 'Horaire à confirmer'}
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

      {/* Phase Aller Fédérale 3 */}
      <section className="sec">
        <div className="sec-h">
          <h2 className="sec-title">Phase Aller · Résultats</h2>
          <span className="cnt">6V–4D · 5V–0D à Rébeilleau</span>
        </div>

        <div className="list-card">
          {COMPETITION_F3.resultatsPhaseAller.map(m => (
            <div key={m.id} className="li noava">
              <span className="li-main">
                <b>{m.adversaire}</b>
                <span>
                  {m.lieu} {m.date ? `· ${fmtDateShort(m.date)}` : '· Phase aller'}
                </span>
              </span>
              <span className="li-end">
                <strong className="num" style={{ fontSize: 15 }}>
                  {m.scoreSPR} – {m.scoreAdversaire}
                </strong>
                <span className={`pill ${m.issue === 'V' ? 'ok' : m.issue === 'D' ? 'bad' : 'warn'} num`}>
                  {m.issue}
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function StandingsPoule14() {
  const zoneForRank = (rang: number) => {
    if (rang <= 3) return { label: '32es directs', tone: 'ok' as const }
    if (rang <= 5) return { label: 'Barrages', tone: 'blue' as const }
    if (rang >= 9) return { label: 'Relégation R1', tone: 'bad' as const }
    return { label: 'Maintien / Promo Nat.', tone: 'muted' as const }
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <span className="pill ok">1–3 : 32es directs</span>
        <span className="pill blue">4–5 : Barrages</span>
        <span className="pill bad">9–10 : Relégation R1</span>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 52 }}>Rang</th>
              <th>Club</th>
              <th style={{ textAlign: 'right' }}>Points</th>
              <th style={{ textAlign: 'right' }}>Diff.</th>
              <th>Zone</th>
            </tr>
          </thead>
          <tbody>
            {COMPETITION_F3.classementApresJ10.map(row => {
              const zone = zoneForRank(row.rang)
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
                    <span className={`pill ${zone.tone}`}>{zone.label}</span>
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
  const { players, injuries, concussions, lineups } = useApp()
  const team = EQUIPES_SEED.find(e => e.id === teamId) ?? EQUIPES_SEED[0]
  const teamPool = useMemo(
    () => scopedPlayers(players, teamId).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamId]
  )
  const byId = useMemo(() => new Map(players.map(p => [p.id, p])), [players])
  const existing = lineups.find(l => l.equipeId === teamId)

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

  const [draft, setDraft] = useState<MatchLineup>(() => existing ?? makeBlankLineup(teamId))

  const switchTeam = (nextTeam: TeamId) => {
    onChangeTeam(nextTeam)
    const found = lineups.find(l => l.equipeId === nextTeam)
    setDraft(found ?? makeBlankLineup(nextTeam))
  }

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
        <span className="cnt num">{slots.filter(s => s.joueurId).length}/{slots.length}</span>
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
              const isDup = !!(slot.joueurId && duplicates.includes(slot.joueurId))
              const mins = slot.joueurId ? draft.tempsDeJeu[slot.joueurId] ?? 0 : 0

              return (
                <tr
                  key={slot.numero}
                  className={
                    eff?.statut === 'Carton Bleu FFR' || eff?.statut === 'Indisponible'
                      ? 'row-highlight'
                      : undefined
                  }
                >
                  <td className="num" style={{ fontWeight: 700 }}>
                    {slot.numero}
                  </td>
                  <td className="small muted">{slot.poste}</td>
                  <td>
                    <select
                      className="select"
                      style={{ minHeight: 36, padding: '5px 10px' }}
                      value={slot.joueurId ?? ''}
                      onChange={e => updateSlot(kind, slot.numero, e.target.value || null)}
                    >
                      <option value="">— Choisir —</option>
                      {teamPool.map(cand => {
                        const st = effectiveStatusOf(cand, injuries, concussions)
                        return (
                          <option key={cand.id} value={cand.id}>
                            {cand.nomComplet} ({cand.poste})
                            {st.statut !== 'Apte' ? ` [${st.statut}]` : ''}
                          </option>
                        )
                      })}
                    </select>
                    {isDup && (
                      <div className="small" style={{ color: 'var(--bad-ink)', marginTop: 2 }}>
                        Doublon sur la feuille
                      </div>
                    )}
                  </td>
                  <td>
                    {eff ? <StatusPill statut={eff.statut} isDemo={eff.isDemoStatus} /> : <span className="small muted">—</span>}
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
    <div className="stack" style={{ gap: 18 }}>
      <section className="card">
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
              onClick={() => exportLineupPdf(draft, players, injuries, concussions)}
            >
              <Icon name="file" size={14} />
              PDF A4
            </button>
            <button
              type="button"
              className="btn sm primary"
              onClick={() => saveMatchLineup(draft)}
            >
              <Icon name="check" size={15} />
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
            Assignés : <strong>{assignedIds.length}</strong> / {allSlots.length} ({team.format})
          </span>
          {duplicates.length > 0 && (
            <span className="pill bad">{duplicates.length} doublon(s)</span>
          )}
        </div>

        {medicalAlerts.length > 0 && (
          <div className="info-banner" style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)' }}>
            <Icon name="alert" size={16} />
            <span>
              <strong>Contrôle médical :</strong>{' '}
              {medicalAlerts
                .map(a => `${a.player.nomComplet} (${a.eff.statut}${a.eff.isDemoStatus ? ' Démo' : ''})`)
                .join(', ')}
            </span>
          </div>
        )}
      </section>

      {renderSlotSection(`Titulaires`, 'titulaires', draft.titulaires)}
      {draft.finisseurs.length > 0 && renderSlotSection(`Finisseurs`, 'finisseurs', draft.finisseurs)}
    </div>
  )
}
