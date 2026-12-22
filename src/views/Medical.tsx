// Onglet 3 : Médical & Cartons — 2 sous-onglets visibles :
// 1. Blessés & Réathlétisation (suivi phases, critères de reprise & journal réathlé EVA)
// 2. Cartons : Carton Bleu FFR (protocole commotion temps réel) + Cartons Jaunes & Rouges (discipline)

import { useEffect, useMemo, useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Seg, Sheet } from '../components/ui'
import {
  CONTEXTES_BLESSURE,
  fmtDateShort,
  GRAVITES_BLESSURE,
  MOTIFS_CARTON_JAUNE,
  MOTIFS_CARTON_ROUGE,
  PHASES_BLESSURE,
  REATHLE_CRITERES,
  STATUTS_CARTON_DISCIPLINE,
  TEAM_SHORT,
  TISSUS_RUGBY,
  todayIso,
  ZONES_PAR_TISSU
} from '../constants'
import {
  canLiftConcussionLock,
  canValidateGrtpPalier,
  computeConcussionThresholds,
  inferTrancheAgeFFR,
  suggestedRecidiveNumero
} from '../lib/calc'
import { COMPETITION_F3, EQUIPES_SEED, PROTOCOLE_CARTON_BLEU } from '../lib/seed'
import {
  addDisciplineCard,
  addInjuryRehabLog,
  declareConcussion,
  declareInjury,
  deleteDisciplineCard,
  deleteInjuryRehabLog,
  liftConcussionLock,
  openPlayerSheet,
  scopedPlayers,
  setMedicalSubTab,
  toggleConcussionPalier,
  toggleInjuryReathleStep,
  updateConcussion,
  updateDisciplineCard,
  updateInjury,
  updateInjuryProgress,
  useApp
} from '../store'
import type {
  ConcussionRecord,
  ContexteBlessure,
  DisciplineCardRecord,
  DisciplineCardType,
  GraviteBlessure,
  InjuryRecord,
  PhaseBlessure,
  Player,
  StatutBlessure,
  StatutCartonDiscipline,
  TeamId,
  TrancheAgeFFR
} from '../types'

type DisciplineFilter = 'all' | 'jaune' | 'rouge' | 'sanction'

export default function Medical() {
  const {
    players,
    injuries,
    concussions,
    disciplineCards,
    teamScope,
    medicalSubTab
  } = useApp()

  const [phaseFilter, setPhaseFilter] = useState<'all' | Exclude<PhaseBlessure, 'Clôturée'>>('all')
  const [discFilter, setDiscFilter] = useState<DisciplineFilter>('all')
  const [openModal, setOpenModal] = useState<'add_injury' | 'cb' | 'jaune' | 'rouge' | null>(null)
  const [editingInjury, setEditingInjury] = useState<InjuryRecord | null>(null)
  const [editingCard, setEditingCard] = useState<DisciplineCardRecord | null>(null)

  const scoped = scopedPlayers(players, teamScope)
  const scopedIds = new Set(scoped.map(p => p.id))
  const byId = new Map(players.map(p => [p.id, p]))

  const scopedInjuries = injuries.filter(i => scopedIds.has(i.joueurId))
  const activeInjuries = scopedInjuries.filter(i => !i.closed && i.statut !== 'Clôturée')
  const filteredActiveInjuries =
    phaseFilter === 'all'
      ? activeInjuries
      : activeInjuries.filter(i => i.phase === phaseFilter)
  const closedInjuries = scopedInjuries.filter(i => i.closed || i.statut === 'Clôturée')

  const scopedConcussions = concussions.filter(c => scopedIds.has(c.joueurId))
  const activeConcussions = scopedConcussions.filter(c => !c.closed)
  const closedConcussions = scopedConcussions.filter(c => c.closed)

  const scopedCards = disciplineCards
    .filter(c => scopedIds.has(c.joueurId))
    .sort((a, b) => b.dateMatch.localeCompare(a.dateMatch))

  const yellowCount = scopedCards.filter(c => c.couleur === 'jaune').length
  const redCount = scopedCards.filter(c => c.couleur === 'rouge').length
  const activeSanctionCount = scopedCards.filter(
    c => c.statut === 'Suspendu' || c.statut === 'En commission'
  ).length

  const filteredCards = scopedCards.filter(c => {
    if (discFilter === 'jaune') return c.couleur === 'jaune'
    if (discFilter === 'rouge') return c.couleur === 'rouge'
    if (discFilter === 'sanction') return c.statut === 'Suspendu' || c.statut === 'En commission'
    return true
  })

  // Compte cumul des cartons jaunes par joueur (toutes équipes confondues)
  const yellowsByPlayer = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of disciplineCards) {
      if (c.couleur === 'jaune') {
        map.set(c.joueurId, (map.get(c.joueurId) ?? 0) + 1)
      }
    }
    return map
  }, [disciplineCards])

  const totalCartonsBadge = activeConcussions.length + activeSanctionCount
  const hasDemoMedical =
    scopedInjuries.some(i => i.isDemo) ||
    scopedConcussions.some(c => c.isDemo) ||
    scopedCards.some(c => c.isDemo)

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="stack" style={{ gap: 20 }} data-tour="medical-workspace" data-tour-id="medical-workspace">
      <div className="page-header" data-tour="medical-header" data-tour-id="medical-header">
        <div>
          <p className="eyebrow">Pôle Médical & Discipline · {PROTOCOLE_CARTON_BLEU.referentMedical}</p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">Médical & Cartons</h1>
            {hasDemoMedical && <DemoBadge label="DONNÉES DÉMO" />}
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm" onClick={() => setOpenModal('add_injury')}>
            <Icon name="plus" size={15} />
            Blessure
          </button>
          <button
            type="button"
            className="btn sm"
            data-tour="medical-cb-btn"
            data-tour-id="medical-cb-btn"
            style={{ background: 'var(--blue)', color: '#FFFFFF' }}
            onClick={() => setOpenModal('cb')}
          >
            <Icon name="shield" size={15} />
            Carton Bleu FFR
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn-ink)' }}
            onClick={() => setOpenModal('jaune')}
          >
            <span className="card-dot jaune" aria-hidden="true" />
            Jaune
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)' }}
            onClick={() => setOpenModal('rouge')}
          >
            <span className="card-dot rouge" aria-hidden="true" />
            Rouge
          </button>
        </div>
      </div>

      <div className="row-between">
        <Seg
          ariaLabel="Sous-onglets Médical et Cartons"
          value={medicalSubTab}
          onChange={setMedicalSubTab}
          options={[
            { value: 'injuries', label: 'Blessés & Réathlé', count: activeInjuries.length },
            { value: 'cartons', label: 'Cartons (Bleu · Jaune · Rouge)', count: totalCartonsBadge, dataTour: 'medical-cartons-tab' }
          ]}
        />
        <span className="small muted num">
          Périmètre : {teamScope === 'all' ? 'Tout le club' : TEAM_SHORT[teamScope]} ({scoped.length}{' '}
          joueurs)
        </span>
      </div>

      {medicalSubTab === 'injuries' ? (
        <div className="stack" style={{ gap: 20 }}>
          {/* Filtres de phase de réathlétisation */}
          <div className="row-between" style={{ gap: 10 }}>
            <div className="chip-group" role="group" aria-label="Filtrer par phase de blessure">
              {(
                [
                  ['all', `Toutes (${activeInjuries.length})`],
                  ...PHASES_BLESSURE.filter(p => p !== 'Clôturée').map(p => [
                    p,
                    `${p} (${activeInjuries.filter(i => i.phase === p).length})`
                  ])
                ] as ['all' | Exclude<PhaseBlessure, 'Clôturée'>, string][]
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className="chip"
                  aria-pressed={phaseFilter === val}
                  onClick={() => setPhaseFilter(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Section 1 : Blessures actives & réathlétisation */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Blessures actives & Réathlétisation</h2>
              <span className="cnt num">{filteredActiveInjuries.length}</span>
            </div>

            {filteredActiveInjuries.length === 0 ? (
              <div className="empty-state">
                {activeInjuries.length === 0
                  ? 'Aucune blessure active sur ce périmètre d’équipe.'
                  : 'Aucun dossier actif dans cette phase de réathlétisation.'}
              </div>
            ) : (
              <div className="stack" style={{ gap: 14 }}>
                {filteredActiveInjuries.map(inj => (
                  <InjuryCard
                    key={inj.id}
                    inj={inj}
                    player={byId.get(inj.joueurId)}
                    onEdit={() => setEditingInjury(inj)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Section 2 : Blessures clôturées */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Blessures clôturées</h2>
              <span className="cnt num">{closedInjuries.length}</span>
            </div>

            {closedInjuries.length === 0 ? (
              <div className="empty-state" style={{ padding: '18px 16px' }}>
                Aucun dossier blessure clôturé sur ce périmètre.
              </div>
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                {closedInjuries.map(inj => (
                  <InjuryCard
                    key={inj.id}
                    inj={inj}
                    player={byId.get(inj.joueurId)}
                    onEdit={() => setEditingInjury(inj)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="stack" style={{ gap: 22 }}>
          {/* Synthèse Cartons */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Cartons Bleus actifs</span>
              <span className="kpi-value" style={{ color: activeConcussions.length ? 'var(--blue-ink)' : 'var(--ok-ink)' }}>
                {activeConcussions.length}
              </span>
              <span className="kpi-sub">Protocole commotion FFR</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Cartons Jaunes</span>
              <span className="kpi-value" style={{ color: yellowCount ? 'var(--warn-ink)' : 'var(--text-primary)' }}>
                {yellowCount}
              </span>
              <span className="kpi-sub">Exclusions 10 min · saison</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Cartons Rouges</span>
              <span className="kpi-value" style={{ color: redCount ? 'var(--bad-ink)' : 'var(--text-primary)' }}>
                {redCount}
              </span>
              <span className="kpi-sub">Expulsions · saison</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Suspendus / Commission</span>
              <span className="kpi-value" style={{ color: activeSanctionCount ? 'var(--bad-ink)' : 'var(--ok-ink)' }}>
                {activeSanctionCount}
              </span>
              <span className="kpi-sub">Suivi disciplinaire actif</span>
            </div>
          </div>

          {/* Section 1 : Protocole Carton Bleu FFR (Commotion temps réel) */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Carton Bleu FFR — Protocole Commotion</h2>
              <span className="cnt num">{activeConcussions.length} actif{activeConcussions.length > 1 ? 's' : ''}</span>
              <button type="button" className="more" onClick={() => setOpenModal('cb')}>
                + Déclarer un Carton Bleu ›
              </button>
            </div>

            {activeConcussions.length === 0 ? (
              <div className="empty-state">Aucun protocole Carton Bleu FFR actif sur ce périmètre.</div>
            ) : (
              <div className="stack" style={{ gap: 16 }}>
                {activeConcussions.map(cb => (
                  <ConcussionCard key={cb.id} cb={cb} player={byId.get(cb.joueurId)} />
                ))}
              </div>
            )}
          </section>

          {closedConcussions.length > 0 && (
            <Fold
              title="Protocoles Carton Bleu clôturés (validés FFR)"
              count={closedConcussions.length}
            >
              <div className="stack" style={{ gap: 12 }}>
                {closedConcussions.map(cb => (
                  <ConcussionCard key={cb.id} cb={cb} player={byId.get(cb.joueurId)} />
                ))}
              </div>
            </Fold>
          )}

          <Fold
            title={`Rappel réglementaire · Carton Bleu FFR ${PROTOCOLE_CARTON_BLEU.saison}`}
            preview="J+21 (≥ 19 ans) · J+23 (< 19 ans) · J+42 (2e) · J+90–180 (3e+)"
          >
            <div className="grid-2 small">
              <div className="card-elev">
                <strong>≥ 19 ans (par défaut)</strong>
                <div className="muted num" style={{ marginTop: 3 }}>
                  Sans contact : J+4 · Contact (après certif.) : J+11 · Match : J+21
                </div>
              </div>
              <div className="card-elev">
                <strong>&lt; 19 ans</strong>
                <div className="muted num" style={{ marginTop: 3 }}>
                  Sans contact : J+4 · Contact (après certif.) : J+18 · Match : J+23
                </div>
              </div>
            </div>
            <div className="grid-3 resp small">
              {PROTOCOLE_CARTON_BLEU.recidives12Mois.map(rec => (
                <div key={rec.numero} className="card-elev">
                  <strong>{rec.libelle}</strong>
                  <div className="muted" style={{ marginTop: 3 }}>
                    {'regle' in rec
                      ? rec.regle
                      : 'arretMaxJours' in rec
                      ? `Arrêt ${rec.arretMinJours} à ${rec.arretMaxJours} jours`
                      : `Arrêt minimum ${rec.arretMinJours} jours`}
                  </div>
                  {rec.avisNeurologueObligatoire && (
                    <span className="pill warn" style={{ marginTop: 6 }}>
                      Avis neurologue obligatoire
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="small muted">{PROTOCOLE_CARTON_BLEU.validationFinale}</div>
          </Fold>

          {/* Section 2 : Cartons Jaunes & Rouges (Discipline) */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Cartons Jaunes & Rouges (Discipline)</h2>
              <span className="cnt num">{scopedCards.length}</span>
              <div className="more row" style={{ gap: 8 }}>
                <button type="button" className="btn sm ghost" onClick={() => setOpenModal('jaune')}>
                  <span className="card-dot jaune" aria-hidden="true" />+ Jaune
                </button>
                <button type="button" className="btn sm ghost" onClick={() => setOpenModal('rouge')}>
                  <span className="card-dot rouge" aria-hidden="true" />+ Rouge
                </button>
              </div>
            </div>

            <div className="chip-group" role="group" aria-label="Filtrer les cartons disciplinaires">
              {(
                [
                  ['all', `Tous (${scopedCards.length})`],
                  ['jaune', `Jaunes (${yellowCount})`],
                  ['rouge', `Rouges (${redCount})`],
                  ['sanction', `Commission / Suspendus (${activeSanctionCount})`]
                ] as [DisciplineFilter, string][]
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className="chip"
                  aria-pressed={discFilter === val}
                  onClick={() => setDiscFilter(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {filteredCards.length === 0 ? (
              <div className="empty-state">
                Aucun carton jaune ou rouge enregistré sur ce périmètre.
              </div>
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                {filteredCards.map(card => (
                  <DisciplineCardItem
                    key={card.id}
                    card={card}
                    player={byId.get(card.joueurId)}
                    totalYellows={yellowsByPlayer.get(card.joueurId) ?? 0}
                    onEdit={() => setEditingCard(card)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      </div>

      <DemoWarningBanner text="Les dossiers marqués « DONNÉES DÉMO » sont des exemples fictifs et ne représentent pas l’état de santé ou disciplinaire réel d’un joueur." />

      {openModal === 'add_injury' && <InjuryFormModal onClose={() => setOpenModal(null)} />}
      {editingInjury && (
        <InjuryFormModal existing={editingInjury} onClose={() => setEditingInjury(null)} />
      )}
      {openModal === 'cb' && (
        <DeclareCartonBleuModal
          onClose={() => setOpenModal(null)}
          onDeclared={() => setMedicalSubTab('cartons')}
        />
      )}
      {(openModal === 'jaune' || openModal === 'rouge') && (
        <DisciplineCardModal
          defaultColor={openModal}
          onClose={() => setOpenModal(null)}
          onSaved={() => setMedicalSubTab('cartons')}
        />
      )}
      {editingCard && (
        <DisciplineCardModal
          existing={editingCard}
          onClose={() => setEditingCard(null)}
          onSaved={() => setMedicalSubTab('cartons')}
        />
      )}
    </div>
  )
}

/* ---------- Carte Blessure & Suivi Réathlétisation ---------- */

function InjuryCard({
  inj,
  player,
  onEdit
}: {
  inj: InjuryRecord
  player: Player | undefined
  onEdit: () => void
}) {
  const [logOpen, setLogOpen] = useState(false)
  const [logDate, setLogDate] = useState(todayIso())
  const [logPhase, setLogPhase] = useState<PhaseBlessure>(
    inj.phase === 'Clôturée' ? 'Reprise' : inj.phase
  )
  const [logEva, setLogEva] = useState('2')
  const [logNote, setLogNote] = useState('')

  const isClosed = !!inj.closed || inj.statut === 'Clôturée'
  const st = inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible'
  const phaseIdx = PHASES_BLESSURE.indexOf(inj.phase)
  const checkedSteps = inj.reathleEtapes ?? []
  const logs = inj.suiviReathle ?? []

  return (
    <article className="card" style={isClosed ? { opacity: 0.82 } : undefined}>
      <div className="row-between">
        <div className="row" style={{ gap: 12 }}>
          {player && <Avatar player={player} statut={isClosed ? 'Apte' : st} />}
          <div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pcard-nm"
                onClick={() => player && openPlayerSheet(player.id)}
              >
                {player?.nomComplet ?? inj.joueurId}
              </button>
            </div>
            {player && (
              <div className="small muted">
                {player.poste} · {player.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}
              </div>
            )}
          </div>
        </div>

        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span
            className={`pill ${
              inj.statut === 'Indisponible'
                ? 'bad'
                : inj.statut === 'Reprise aménagée'
                ? 'warn'
                : 'ok'
            }`}
          >
            <span className="dot" />
            {inj.statut}
          </span>
          <span className="pill muted">{inj.gravite}</span>
        </div>
      </div>

      {/* Barre de phase visuelle */}
      <div className="track">
        {[0, 1, 2, 3].map(idx => (
          <span
            key={idx}
            className={isClosed || idx < phaseIdx ? 'done' : idx === phaseIdx ? 'cur' : ''}
          />
        ))}
      </div>

      <div className="form-grid cols-3 small">
        <div className="card-elev">
          <div className="muted">Lésion rugby</div>
          <strong>
            {inj.tissu} · {inj.zoneAnatomique}
            {inj.cote ? ` (${inj.cote})` : ''}
            {inj.grade ? ` · G${inj.grade}` : ''}
          </strong>
          <div className="muted">{inj.type}</div>
        </div>

        <div className="card-elev">
          <div className="muted">Échéance & Référent</div>
          <strong className="num">
            {fmtDateShort(inj.dateDebut)} →{' '}
            {inj.dateRetourEstimee ? fmtDateShort(inj.dateRetourEstimee) : '—'}
          </strong>
          <div className="muted">
            {inj.contexte} · {inj.referentMedical}
          </div>
        </div>

        <div className="card-elev">
          <div className="muted" style={{ marginBottom: 6 }}>
            Phase de reprise
          </div>
          <div className="chip-group">
            {PHASES_BLESSURE.filter(ph => ph !== 'Clôturée').map(ph => (
              <button
                key={ph}
                type="button"
                className="chip"
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                aria-pressed={!isClosed && inj.phase === ph}
                disabled={isClosed}
                onClick={() =>
                  updateInjuryProgress(inj.id, {
                    phase: ph as PhaseBlessure,
                    statut: ph === 'Reprise' ? 'Reprise aménagée' : 'Indisponible'
                  })
                }
              >
                {ph}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Suivi de réathlétisation : checklist critères + journal EVA */}
      <div className="card-elev stack" style={{ gap: 10 }}>
        <div className="row-between">
          <div>
            <strong style={{ fontSize: 13 }}>Suivi Réathlétisation</strong>
            <span className="small muted num" style={{ marginLeft: 8 }}>
              {checkedSteps.length}/{REATHLE_CRITERES.length} critères validés
            </span>
          </div>
          {!isClosed && (
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                setLogPhase(inj.phase === 'Clôturée' ? 'Reprise' : inj.phase)
                setLogOpen(o => !o)
              }}
            >
              <Icon name={logOpen ? 'close' : 'plus'} size={13} />
              {logOpen ? 'Fermer' : 'Ajouter un bilan'}
            </button>
          )}
        </div>

        <div className="reathle-check-grid">
          {REATHLE_CRITERES.map(c => {
            const done = checkedSteps.includes(c.id)
            return (
              <button
                key={c.id}
                type="button"
                className={`reathle-step-btn${done ? ' done' : ''}`}
                disabled={isClosed}
                aria-pressed={done}
                onClick={() => toggleInjuryReathleStep(inj.id, c.id)}
              >
                <span className="reathle-step-ic" aria-hidden="true">
                  {done && <Icon name="check" size={11} />}
                </span>
                <span>{c.label}</span>
              </button>
            )
          })}
        </div>

        {logOpen && !isClosed && (
          <div className="reathle-form stack" style={{ gap: 8 }}>
            <div className="form-grid cols-3">
              <div className="field">
                <label htmlFor={`rl-date-${inj.id}`}>Date</label>
                <input
                  id={`rl-date-${inj.id}`}
                  type="date"
                  className="input"
                  value={logDate}
                  onChange={e => setLogDate(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`rl-phase-${inj.id}`}>Phase</label>
                <select
                  id={`rl-phase-${inj.id}`}
                  className="select"
                  value={logPhase}
                  onChange={e => setLogPhase(e.target.value as PhaseBlessure)}
                >
                  {PHASES_BLESSURE.filter(p => p !== 'Clôturée').map(p => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`rl-eva-${inj.id}`}>Douleur EVA (0–10)</label>
                <input
                  id={`rl-eva-${inj.id}`}
                  type="number"
                  min={0}
                  max={10}
                  className="input num"
                  value={logEva}
                  onChange={e => setLogEva(e.target.value)}
                />
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input"
                placeholder="Séance réathlé terrain, sensations, tolérance aux appuis…"
                value={logNote}
                onChange={e => setLogNote(e.target.value)}
              />
              <button
                type="button"
                className="btn sm primary"
                disabled={!logNote.trim()}
                onClick={() => {
                  addInjuryRehabLog(inj.id, {
                    date: logDate,
                    phase: logPhase,
                    douleurEva: logEva !== '' ? Number(logEva) : null,
                    note: logNote.trim()
                  })
                  setLogNote('')
                  setLogOpen(false)
                }}
              >
                Enregistrer
              </button>
            </div>
          </div>
        )}

        {logs.length > 0 && (
          <div className="reathle-logs">
            {logs.map(l => (
              <div key={l.id} className="reathle-log-item">
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span className="small num muted">{fmtDateShort(l.date)}</span>
                  <span className="pill muted" style={{ fontSize: 11, padding: '1px 7px' }}>
                    {l.phase}
                  </span>
                  {l.douleurEva !== null && (
                    <span
                      className={`pill num ${
                        l.douleurEva >= 5 ? 'bad' : l.douleurEva >= 3 ? 'warn' : 'ok'
                      }`}
                      style={{ fontSize: 11, padding: '1px 7px' }}
                    >
                      EVA {l.douleurEva}/10
                    </span>
                  )}
                </div>
                <span className="small" style={{ flex: 1 }}>
                  {l.note}
                </span>
                {!isClosed && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 24, height: 24 }}
                    aria-label="Supprimer cette étape"
                    onClick={() => deleteInjuryRehabLog(inj.id, l.id)}
                  >
                    <Icon name="trash" size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {inj.note && <div className="small muted">{inj.note}</div>}

      <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button type="button" className="btn sm ghost" onClick={onEdit}>
          Modifier
        </button>

        {!isClosed ? (
          <>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() =>
                updateInjuryProgress(inj.id, {
                  statut: inj.statut === 'Indisponible' ? 'Reprise aménagée' : 'Indisponible',
                  phase: inj.statut === 'Indisponible' ? 'Reprise' : 'Réathlé'
                })
              }
            >
              Passer en {inj.statut === 'Indisponible' ? 'Reprise aménagée' : 'Indisponible'}
            </button>
            <button
              type="button"
              className="btn sm primary"
              onClick={() =>
                updateInjuryProgress(inj.id, {
                  statut: 'Clôturée',
                  phase: 'Clôturée',
                  closed: true
                })
              }
            >
              <Icon name="check" size={14} />
              Clôturer · Retour Apte
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn sm ghost"
            onClick={() =>
              updateInjury(inj.id, {
                statut: 'Reprise aménagée',
                phase: 'Reprise',
                closed: false
              })
            }
          >
            Réouvrir le dossier
          </button>
        )}
      </div>
    </article>
  )
}

/* ---------- Carte Carton Disciplinaire (Jaune / Rouge) ---------- */

function DisciplineCardItem({
  card,
  player,
  totalYellows,
  onEdit
}: {
  card: DisciplineCardRecord
  player: Player | undefined
  totalYellows: number
  onEdit: () => void
}) {
  const isRed = card.couleur === 'rouge'
  const borderColor = isRed ? 'rgba(239, 68, 68, 0.35)' : 'rgba(245, 158, 11, 0.35)'

  return (
    <article className="card" style={{ boxShadow: `inset 0 0 0 1px ${borderColor}`, gap: 12 }}>
      <div className="row-between">
        <div className="row" style={{ gap: 12 }}>
          {player && <Avatar player={player} />}
          <div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pcard-nm"
                onClick={() => player && openPlayerSheet(player.id)}
              >
                {player?.nomComplet ?? card.joueurId}
              </button>
              {!isRed && totalYellows >= 2 && (
                <span className={`pill ${totalYellows >= 3 ? 'bad' : 'warn'} num`}>
                  Cumul {totalYellows} jaunes
                </span>
              )}
            </div>
            <div className="small muted num">
              {TEAM_SHORT[card.equipeId]} · {fmtDateShort(card.dateMatch)} vs {card.adversaire}
              {card.minute !== null ? ` · ${card.minute}e min` : ''}
            </div>
          </div>
        </div>

        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className={`pill ${isRed ? 'bad' : 'warn'}`}>
            <span className={`card-dot ${card.couleur}`} aria-hidden="true" />
            {isRed ? 'Carton Rouge' : 'Carton Jaune'}
          </span>
          <span
            className={`pill ${
              card.statut === 'Suspendu'
                ? 'bad'
                : card.statut === 'En commission'
                ? 'warn'
                : card.statut === 'Purgé'
                ? 'ok'
                : 'muted'
            }`}
          >
            {card.statut}
          </span>
        </div>
      </div>

      <div className="form-grid cols-3 small">
        <div className="card-elev">
          <div className="muted">Motif arbitral</div>
          <strong>{card.motif}</strong>
        </div>

        <div className="card-elev">
          <div className="muted">Sanction / Suspension</div>
          <strong className="num">
            {card.matchsSuspension
              ? `${card.matchsSuspension} match${card.matchsSuspension > 1 ? 's' : ''}`
              : isRed
              ? 'Décision commission'
              : 'Exclusion 10 min'}
          </strong>
          {card.dateFinSuspension && (
            <div className="muted num">Fin : {fmtDateShort(card.dateFinSuspension)}</div>
          )}
        </div>

        <div className="card-elev">
          <div className="muted" style={{ marginBottom: 4 }}>
            Statut discipline
          </div>
          <select
            className="select"
            style={{ minHeight: 34, padding: '4px 10px', fontSize: 12.5 }}
            aria-label="Modifier le statut du carton"
            value={card.statut}
            onChange={e =>
              updateDisciplineCard(card.id, { statut: e.target.value as StatutCartonDiscipline })
            }
          >
            {STATUTS_CARTON_DISCIPLINE.map(s => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {card.note && <div className="small muted">{card.note}</div>}

      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn sm ghost" onClick={onEdit}>
          <Icon name="edit" size={13} />
          Modifier
        </button>
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => deleteDisciplineCard(card.id)}
        >
          <Icon name="trash" size={13} />
          Supprimer
        </button>
      </div>
    </article>
  )
}

/* ---------- Carte Protocole Carton Bleu FFR (Commotion temps réel) ---------- */

function ConcussionCard({
  cb,
  player
}: {
  cb: ConcussionRecord
  player: Player | undefined
}) {
  const tranche = PROTOCOLE_CARTON_BLEU.tranchesAge[cb.trancheAge]
  const needsNeuro = cb.recidiveNumero >= 3
  const liftCheck = canLiftConcussionLock(cb)
  const contactDays = tranche.contactJours
  const retourDaysLabel =
    cb.recidiveNumero >= 3
      ? 'J+90 à J+180'
      : cb.recidiveNumero === 2
      ? 'J+42 min.'
      : `J+${tranche.retourMatchJours}`
  const retourMax =
    cb.datesSeuils.retourMatchMax ??
    (cb.recidiveNumero >= 3
      ? computeConcussionThresholds(cb.dateIncident, cb.trancheAge, cb.recidiveNumero)
          .retourMatchMax
      : null)

  return (
    <article
      className="card"
      style={
        cb.closed
          ? { opacity: 0.82 }
          : { boxShadow: 'inset 0 0 0 1px rgba(37, 99, 235, 0.35)' }
      }
    >
      <div className="row-between">
        <div className="row" style={{ gap: 12 }}>
          {player && <Avatar player={player} statut={cb.closed ? 'Apte' : 'Carton Bleu FFR'} />}
          <div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pcard-nm"
                onClick={() => player && openPlayerSheet(player.id)}
              >
                {player?.nomComplet ?? cb.joueurId}
              </button>
              {cb.isDemo && <DemoBadge label="DONNÉES DÉMO" />}
            </div>
            <div className="small muted">
              Tranche {tranche.libelle} ·{' '}
              {cb.recidiveNumero === 1
                ? '1re'
                : cb.recidiveNumero === 2
                ? '2e'
                : `${cb.recidiveNumero}e+`}{' '}
              commotion (12 mois) · {cb.referentMedical}
            </div>
          </div>
        </div>

        <span className={`pill ${cb.closed ? 'ok' : 'blue'}`}>
          <Icon name={cb.closed ? 'check' : 'shield'} size={12} />
          {cb.closed ? 'Validé FFR — Apte' : 'Indisponible — Carton Bleu'}
        </span>
      </div>

      {needsNeuro && (
        <div
          className="info-banner"
          role="alert"
          style={{ background: 'var(--warn-soft)', color: 'var(--warn-ink)', fontWeight: 600 }}
        >
          <Icon name="alert" size={16} />
          <span>
            <strong>Avis neurologue obligatoire</strong> — 3e+ commotion sur 12 mois glissants :
            arrêt réglementaire J+90 à J+180 et avis spécialisé exigé avant levée du blocage.
          </span>
        </div>
      )}

      <div className="form-grid cols-3 small">
        <div className="card-elev">
          <div className="muted">Sans contact (J+4)</div>
          <strong className="num">{fmtDateShort(cb.datesSeuils.sansContactMin)}</strong>
          <div className="muted">Incident {fmtDateShort(cb.dateIncident)}</div>
        </div>
        <div className="card-elev">
          <div className="muted">Contact autorisé (J+{contactDays})</div>
          <strong className="num">{fmtDateShort(cb.datesSeuils.contactMin)}</strong>
          <div className="muted">Après certificat médical</div>
        </div>
        <div className="card-elev">
          <div className="muted">Retour compétition ({retourDaysLabel})</div>
          <strong className="num">
            {fmtDateShort(cb.datesSeuils.retourMatchMin)}
            {retourMax ? ` → ${fmtDateShort(retourMax)}` : ''}
          </strong>
          <div className="muted">Validation commission régionale FFR</div>
        </div>
      </div>

      <div>
        <div className="row-between" style={{ marginBottom: 8 }}>
          <span className="small muted">
            Checklist interactive GRTP ·{' '}
            <strong>{PROTOCOLE_CARTON_BLEU.delaiEntrePaliersHeures}</strong>
          </span>
          <span className="small num muted">
            {cb.paliersValides.length}/6 validé{cb.paliersValides.length > 1 ? 's' : ''} · Palier
            actif P{cb.palierActuel}
          </span>
        </div>
        <div className="grtp-steps">
          {PROTOCOLE_CARTON_BLEU.paliersGRTP.map(step => {
            const done = cb.paliersValides.includes(step.palier)
            const current = cb.palierActuel === step.palier && !cb.closed
            const check = canValidateGrtpPalier(cb, step.palier)
            const isLastDone =
              done && cb.paliersValides.length > 0 && Math.max(...cb.paliersValides) === step.palier
            const clickable = !cb.closed && (isLastDone || (!done && check.allowed))

            return (
              <button
                key={step.palier}
                type="button"
                className={`grtp-step grtp-btn ${done ? 'done' : current ? 'current' : ''} ${
                  !done && !check.allowed && !cb.closed ? 'locked' : ''
                }`}
                disabled={!clickable}
                title={
                  cb.closed
                    ? 'Protocole clôturé'
                    : done
                    ? isLastDone
                      ? `Cliquer pour décocher P${step.palier}`
                      : `Palier P${step.palier} validé`
                    : check.allowed
                    ? `Valider le palier P${step.palier} (${step.libelle})`
                    : check.reason ?? 'Verrouillé'
                }
                onClick={() => toggleConcussionPalier(cb.id, step.palier)}
              >
                <div className="row-between" style={{ width: '100%' }}>
                  <span className="num" style={{ fontWeight: 700, fontSize: 12 }}>
                    P{step.palier}
                  </span>
                  {done ? (
                    <Icon name="check" size={13} />
                  ) : !check.allowed && !cb.closed ? (
                    <Icon name="lock" size={12} />
                  ) : (
                    <span className="grtp-box" aria-hidden="true" />
                  )}
                </div>
                <strong style={{ fontSize: 12, lineHeight: 1.25, textAlign: 'left' }}>
                  {step.libelle}
                </strong>
                <span className="small muted" style={{ fontSize: 11, textAlign: 'left' }}>
                  {step.description}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="card-elev stack" style={{ gap: 12 }}>
        <div className="row-between" style={{ gap: 12 }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 16 }}>
            <label className="row small" style={{ cursor: cb.closed ? 'default' : 'pointer' }}>
              <input
                type="checkbox"
                checked={cb.certificatMedicalRecu}
                disabled={cb.closed}
                onChange={e =>
                  updateConcussion(cb.id, { certificatMedicalRecu: e.target.checked })
                }
              />
              <span>Certificat médical reçu</span>
            </label>

            {needsNeuro && (
              <label className="row small" style={{ cursor: cb.closed ? 'default' : 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!cb.avisNeurologueRecu}
                  disabled={cb.closed}
                  onChange={e =>
                    updateConcussion(cb.id, { avisNeurologueRecu: e.target.checked })
                  }
                />
                <span>Avis neurologue reçu</span>
              </label>
            )}

            <label className="row small" style={{ cursor: cb.closed ? 'default' : 'pointer' }}>
              <input
                type="checkbox"
                checked={cb.validationCommissionRegionale}
                disabled={cb.closed}
                onChange={e =>
                  updateConcussion(cb.id, {
                    validationCommissionRegionale: e.target.checked
                  })
                }
              />
              <span>Validation commission médicale régionale FFR</span>
            </label>
          </div>

          {!cb.closed && (
            <button
              type="button"
              className="btn sm primary"
              disabled={!liftCheck.canLift}
              onClick={() => liftConcussionLock(cb.id)}
            >
              {liftCheck.canLift ? <Icon name="check" size={14} /> : <Icon name="lock" size={14} />}
              Lever le blocage · Retour Apte
            </button>
          )}
        </div>

        {!cb.closed && liftCheck.blockers.length > 0 && (
          <div className="info-banner" style={{ color: 'var(--warn-ink)', padding: '9px 12px' }}>
            <Icon name="lock" size={15} />
            <span>
              <strong>Blocage maintenu tant que non validé :</strong>{' '}
              {liftCheck.blockers.join(' · ')}
            </span>
          </div>
        )}
      </div>

      {cb.note && <div className="small muted">{cb.note}</div>}
    </article>
  )
}

/* ---------- Modale Blessure (Création / Édition) ---------- */

function InjuryFormModal({
  existing,
  onClose
}: {
  existing?: InjuryRecord
  onClose: () => void
}) {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const existingPlayer = existing ? players.find(p => p.id === existing.joueurId) : undefined

  const initialTissu = existing?.tissu ?? TISSUS_RUGBY[0]
  const initialZones = ZONES_PAR_TISSU[initialTissu] ?? []
  const initialZone = existing?.zoneAnatomique ?? initialZones[0] ?? ''
  const initialIsCustomZone = Boolean(existing && initialZone && !initialZones.includes(initialZone))

  const [joueurId, setJoueurId] = useState(existing?.joueurId ?? pool[0]?.id ?? '')
  const [tissu, setTissu] = useState<string>(initialTissu)
  const [zone, setZone] = useState<string>(initialZone)
  const [customZoneOpen, setCustomZoneOpen] = useState(initialIsCustomZone)
  const [cote, setCote] = useState(existing?.cote ?? 'Droite')
  const [grade, setGrade] = useState(existing?.grade ?? '1')
  const [type, setType] = useState(existing?.type ?? '')
  const [gravite, setGravite] = useState<GraviteBlessure>(existing?.gravite ?? 'Modérée')
  const [contexte, setContexte] = useState<ContexteBlessure>(existing?.contexte ?? 'Match')
  const [dateDebut, setDateDebut] = useState(existing?.dateDebut ?? todayIso())
  const [dateRetour, setDateRetour] = useState(existing?.dateRetourEstimee ?? '')
  const [statut, setStatut] = useState<StatutBlessure>(existing?.statut ?? 'Indisponible')
  const [referentMedical, setReferentMedical] = useState(
    existing?.referentMedical ?? PROTOCOLE_CARTON_BLEU.referentMedical
  )
  const [note, setNote] = useState(existing?.note ?? '')

  const effectiveJoueurId = existing
    ? existing.joueurId
    : pool.some(p => p.id === joueurId)
    ? joueurId
    : pool[0]?.id ?? ''

  const zones = ZONES_PAR_TISSU[tissu] ?? []

  return (
    <Sheet
      title={existing ? 'Modifier le dossier blessure' : 'Déclarer une blessure'}
      subtitle={
        existing
          ? `${existingPlayer?.nomComplet ?? existing.joueurId} · taxonomie rugby`
          : 'Taxonomie rugby · synchronisation immédiate Dashboard & Effectif'
      }
      onClose={onClose}
    >
      <div className="stack">
        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="inj-plr">Athlète *</label>
            {existing ? (
              <input
                id="inj-plr"
                className="input"
                value={existingPlayer?.nomComplet ?? existing.joueurId}
                disabled
              />
            ) : (
              <select
                id="inj-plr"
                className="select"
                value={effectiveJoueurId}
                onChange={e => setJoueurId(e.target.value)}
              >
                {pool.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nomComplet} ({p.poste})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="field">
            <label htmlFor="inj-ctx">Contexte</label>
            <select
              id="inj-ctx"
              className="select"
              value={contexte}
              onChange={e => setContexte(e.target.value as ContexteBlessure)}
            >
              {CONTEXTES_BLESSURE.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <span className="field-label">Tissu lésé</span>
          <div className="chip-group">
            {TISSUS_RUGBY.map(t => (
              <button
                key={t}
                type="button"
                className="chip"
                aria-pressed={tissu === t}
                onClick={() => {
                  setTissu(t)
                  setCustomZoneOpen(false)
                  setZone((ZONES_PAR_TISSU[t] ?? [])[0] ?? '')
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Zone anatomique rugby ({tissu})</span>
          <div className="chip-group">
            {zones.map(z => (
              <button
                key={z}
                type="button"
                className="chip"
                aria-pressed={!customZoneOpen && zone === z}
                onClick={() => {
                  setCustomZoneOpen(false)
                  setZone(z)
                }}
              >
                {z}
              </button>
            ))}
            <button
              type="button"
              className="chip"
              aria-pressed={customZoneOpen}
              onClick={() => {
                setCustomZoneOpen(true)
                if (zones.includes(zone)) setZone('')
              }}
            >
              Autre…
            </button>
          </div>
          {customZoneOpen && (
            <input
              className="input"
              placeholder="Préciser la zone anatomique…"
              value={zone}
              onChange={e => setZone(e.target.value)}
            />
          )}
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <span className="field-label">Côté</span>
            <div className="chip-group">
              {['Gauche', 'Droite', ''].map(c => (
                <button
                  key={c || 'none'}
                  type="button"
                  className="chip"
                  aria-pressed={cote === c}
                  onClick={() => setCote(c)}
                >
                  {c || 'Sans'}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Grade</span>
            <div className="chip-group">
              {['1', '2', '3', ''].map(g => (
                <button
                  key={g || 'none'}
                  type="button"
                  className="chip"
                  aria-pressed={grade === g}
                  onClick={() => setGrade(g)}
                >
                  {g ? `G${g}` : 'N/A'}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="inj-grav">Gravité</label>
            <select
              id="inj-grav"
              className="select"
              value={gravite}
              onChange={e => setGravite(e.target.value as GraviteBlessure)}
            >
              {GRAVITES_BLESSURE.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="inj-type">Type / Diagnostic *</label>
            <input
              id="inj-type"
              className="input"
              placeholder="ex. Entorse LLE, Lésion ischio grade 2…"
              value={type}
              onChange={e => setType(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inj-ref">Référent médical</label>
            <input
              id="inj-ref"
              className="input"
              value={referentMedical}
              onChange={e => setReferentMedical(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <label htmlFor="inj-deb">Date début</label>
            <input
              id="inj-deb"
              type="date"
              className="input"
              value={dateDebut}
              onChange={e => setDateDebut(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inj-ret">Retour estimé</label>
            <input
              id="inj-ret"
              type="date"
              className="input"
              value={dateRetour}
              onChange={e => setDateRetour(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inj-st">Statut</label>
            <select
              id="inj-st"
              className="select"
              value={statut}
              onChange={e => setStatut(e.target.value as StatutBlessure)}
            >
              <option value="Indisponible">Indisponible</option>
              <option value="Reprise aménagée">Reprise aménagée</option>
              {existing && <option value="Clôturée">Clôturée</option>}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="inj-note">Note clinique</label>
          <textarea
            id="inj-note"
            className="textarea"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Consignes terrain / reprise…"
          />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!effectiveJoueurId || !zone.trim() || !type.trim()}
            onClick={() => {
              if (existing) {
                updateInjury(existing.id, {
                  tissu,
                  zoneAnatomique: zone.trim(),
                  cote: cote || undefined,
                  grade: grade || undefined,
                  type: type.trim(),
                  gravite,
                  contexte,
                  dateDebut,
                  dateRetourEstimee: dateRetour || null,
                  statut,
                  phase:
                    statut === 'Clôturée'
                      ? 'Clôturée'
                      : statut === 'Reprise aménagée'
                      ? 'Reprise'
                      : existing.phase === 'Clôturée'
                      ? 'Blessure'
                      : existing.phase,
                  referentMedical: referentMedical.trim() || PROTOCOLE_CARTON_BLEU.referentMedical,
                  note: note.trim(),
                  closed: statut === 'Clôturée'
                })
              } else {
                declareInjury({
                  joueurId: effectiveJoueurId,
                  tissu,
                  zoneAnatomique: zone.trim(),
                  cote,
                  grade,
                  type: type.trim(),
                  gravite,
                  contexte,
                  dateDebut,
                  dateRetourEstimee: dateRetour || null,
                  statut,
                  referentMedical: referentMedical.trim() || PROTOCOLE_CARTON_BLEU.referentMedical,
                  note: note.trim()
                })
              }
              onClose()
            }}
          >
            <Icon name="check" size={16} />
            {existing ? 'Enregistrer les modifications' : 'Enregistrer la blessure'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}

/* ---------- Modale Carton Bleu FFR ---------- */

function DeclareCartonBleuModal({
  onClose,
  onDeclared
}: {
  onClose: () => void
  onDeclared: () => void
}) {
  const { players, concussions, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [dateIncident, setDateIncident] = useState(todayIso())
  const [trancheAge, setTrancheAge] = useState<TrancheAgeFFR>('adulte_19_plus')
  const [recidiveNumero, setRecidiveNumero] = useState(1)
  const [note, setNote] = useState('')

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const selectedPlayer = pool.find(p => p.id === effectiveJoueurId)
  const ageInfo = inferTrancheAgeFFR(selectedPlayer?.dateNaissance, dateIncident)

  useEffect(() => {
    setTrancheAge(ageInfo.trancheAge)
    if (effectiveJoueurId && dateIncident) {
      setRecidiveNumero(suggestedRecidiveNumero(effectiveJoueurId, dateIncident, concussions))
    }
  }, [effectiveJoueurId, dateIncident, ageInfo.trancheAge, concussions])

  const previewDates = computeConcussionThresholds(dateIncident, trancheAge, recidiveNumero)
  const trancheCfg = PROTOCOLE_CARTON_BLEU.tranchesAge[trancheAge]

  return (
    <Sheet
      title="Déclarer un Carton Bleu FFR"
      subtitle={`Protocole ${PROTOCOLE_CARTON_BLEU.saison} · ${PROTOCOLE_CARTON_BLEU.referentMedical}`}
      onClose={onClose}
    >
      <div className="stack">
        <div
          className="info-banner"
          style={{ background: 'var(--blue-soft)', color: 'var(--blue-ink)' }}
        >
          <Icon name="shield" size={16} />
          <span>
            La déclaration verrouille immédiatement l’athlète en{' '}
            <strong>Indisponible — Carton Bleu</strong> sur le Tableau de bord, l’Effectif et la
            Feuille de match.
          </span>
        </div>

        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="cb-plr">Athlète *</label>
            <select
              id="cb-plr"
              className="select"
              value={effectiveJoueurId}
              onChange={e => setJoueurId(e.target.value)}
            >
              {pool.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nomComplet} ({p.poste})
                  {p.dateNaissance ? ` · né(e) ${p.dateNaissance.slice(0, 4)}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cb-date">Date de l’incident *</label>
            <input
              id="cb-date"
              type="date"
              className="input"
              value={dateIncident}
              onChange={e => setDateIncident(e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid cols-2">
          <div className="field">
            <span className="field-label">Tranche d’âge FFR</span>
            <div className="chip-group">
              <button
                type="button"
                className="chip"
                aria-pressed={trancheAge === 'adulte_19_plus'}
                onClick={() => setTrancheAge('adulte_19_plus')}
              >
                ≥ 19 ans (J+21)
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={trancheAge === 'jeune_moins_19'}
                onClick={() => setTrancheAge('jeune_moins_19')}
              >
                &lt; 19 ans (J+23)
              </button>
            </div>
            <div className="small muted" style={{ fontSize: 11.5 }}>
              {ageInfo.isDeduced
                ? `Déduite automatiquement depuis la date de naissance (${ageInfo.age} ans au ${fmtDateShort(dateIncident)}).`
                : 'Date de naissance absente : ≥ 19 ans par défaut (compléter via import CSV Oval-e ou sélectionner < 19 ans).'}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Récidive (12 mois glissants)</span>
            <div className="chip-group">
              {[1, 2, 3].map(n => (
                <button
                  key={n}
                  type="button"
                  className="chip"
                  aria-pressed={recidiveNumero === n}
                  onClick={() => setRecidiveNumero(n)}
                >
                  {n === 1 ? '1re' : n === 2 ? '2e (J+42)' : '3e+ (J+90–180)'}
                </button>
              ))}
            </div>
            <div className="small muted" style={{ fontSize: 11.5 }}>
              Délai réglementaire calculé automatiquement depuis le référentiel FFR 2026-2027.
            </div>
          </div>
        </div>

        {recidiveNumero >= 3 && (
          <div
            className="info-banner"
            role="alert"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn-ink)', fontWeight: 600 }}
          >
            <Icon name="alert" size={16} />
            <span>
              <strong>Avis neurologue obligatoire</strong> — Arrêt J+90 à J+180 et avis spécialisé
              requis avant levée du blocage.
            </span>
          </div>
        )}

        <div className="card-elev small">
          <strong>Dates seuils calculées automatiquement</strong>
          <div className="num muted" style={{ marginTop: 6, display: 'grid', gap: 4 }}>
            <div>
              • Sans contact (J+{trancheCfg.sansContactJours}) :{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {fmtDateShort(previewDates.sansContactMin)}
              </strong>
            </div>
            <div>
              • Contact après certificat (J+{trancheCfg.contactJours}) :{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {fmtDateShort(previewDates.contactMin)}
              </strong>
            </div>
            <div>
              • Retour compétition (
              {recidiveNumero >= 3
                ? 'J+90 à J+180'
                : recidiveNumero === 2
                ? 'J+42 min.'
                : `J+${trancheCfg.retourMatchJours}`}
              ) :{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {fmtDateShort(previewDates.retourMatchMin)}
                {previewDates.retourMatchMax
                  ? ` → ${fmtDateShort(previewDates.retourMatchMax)}`
                  : ''}
              </strong>
            </div>
          </div>
        </div>

        <div className="field">
          <label htmlFor="cb-note">Observations initiales</label>
          <textarea
            id="cb-note"
            className="textarea"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Circonstances du choc, symptômes observés…"
          />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'var(--blue)', color: '#FFFFFF' }}
            disabled={!effectiveJoueurId || !dateIncident}
            onClick={() => {
              declareConcussion({
                joueurId: effectiveJoueurId,
                dateIncident,
                trancheAge,
                recidiveNumero,
                note: note.trim()
              })
              onDeclared()
              onClose()
            }}
          >
            <Icon name="shield" size={16} />
            Verrouiller Indisponible — Carton Bleu
          </button>
        </div>
      </div>
    </Sheet>
  )
}

/* ---------- Modale Carton Jaune / Rouge (Création / Édition) ---------- */

function DisciplineCardModal({
  existing,
  defaultColor = 'jaune',
  onClose,
  onSaved
}: {
  existing?: DisciplineCardRecord
  defaultColor?: DisciplineCardType
  onClose: () => void
  onSaved: () => void
}) {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const existingPlayer = existing ? players.find(p => p.id === existing.joueurId) : undefined

  const [couleur, setCouleur] = useState<DisciplineCardType>(existing?.couleur ?? defaultColor)
  const [joueurId, setJoueurId] = useState(existing?.joueurId ?? pool[0]?.id ?? '')
  const [equipeId, setEquipeId] = useState<TeamId>(
    existing?.equipeId ?? (teamScope === 'all' ? 'team-f3' : teamScope)
  )
  const [dateMatch, setDateMatch] = useState(existing?.dateMatch ?? todayIso())
  const [adversaire, setAdversaire] = useState(existing?.adversaire ?? '')
  const [minute, setMinute] = useState(existing?.minute !== null && existing?.minute !== undefined ? String(existing.minute) : '')
  const [motif, setMotif] = useState(
    existing?.motif ??
      (defaultColor === 'rouge' ? MOTIFS_CARTON_ROUGE[0] : MOTIFS_CARTON_JAUNE[0])
  )
  const [statut, setStatut] = useState<StatutCartonDiscipline>(
    existing?.statut ?? (defaultColor === 'rouge' ? 'En commission' : 'Enregistré')
  )
  const [matchsSuspension, setMatchsSuspension] = useState(
    existing?.matchsSuspension !== null && existing?.matchsSuspension !== undefined
      ? String(existing.matchsSuspension)
      : ''
  )
  const [dateFinSuspension, setDateFinSuspension] = useState(existing?.dateFinSuspension ?? '')
  const [note, setNote] = useState(existing?.note ?? '')

  const effectiveJoueurId = existing
    ? existing.joueurId
    : pool.some(p => p.id === joueurId)
    ? joueurId
    : pool[0]?.id ?? ''

  const adversariesF3 = useMemo(
    () =>
      Array.from(
        new Set([
          ...COMPETITION_F3.calendrierPhaseRetour.map(m => m.adversaire),
          ...COMPETITION_F3.resultatsPhaseAller.map(m => m.adversaire)
        ])
      ),
    []
  )

  const motifOptions = couleur === 'rouge' ? MOTIFS_CARTON_ROUGE : MOTIFS_CARTON_JAUNE

  return (
    <Sheet
      title={
        existing
          ? `Modifier le Carton ${couleur === 'rouge' ? 'Rouge' : 'Jaune'}`
          : `Enregistrer un Carton ${couleur === 'rouge' ? 'Rouge' : 'Jaune'}`
      }
      subtitle="Suivi disciplinaire · Saison 2026-2027"
      onClose={onClose}
    >
      <div className="stack">
        <div className="chip-group">
          <button
            type="button"
            className="chip"
            aria-pressed={couleur === 'jaune'}
            onClick={() => {
              setCouleur('jaune')
              if (!existing) {
                setMotif(MOTIFS_CARTON_JAUNE[0])
                setStatut('Enregistré')
              }
            }}
          >
            Carton Jaune (10 min)
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={couleur === 'rouge'}
            onClick={() => {
              setCouleur('rouge')
              if (!existing) {
                setMotif(MOTIFS_CARTON_ROUGE[0])
                setStatut('En commission')
              }
            }}
          >
            Carton Rouge (Expulsion)
          </button>
        </div>

        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="dc-plr">Athlète *</label>
            {existing ? (
              <input
                id="dc-plr"
                className="input"
                value={existingPlayer?.nomComplet ?? existing.joueurId}
                disabled
              />
            ) : (
              <select
                id="dc-plr"
                className="select"
                value={effectiveJoueurId}
                onChange={e => setJoueurId(e.target.value)}
              >
                {pool.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nomComplet} ({p.poste})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="field">
            <label htmlFor="dc-eq">Équipe</label>
            <select
              id="dc-eq"
              className="select"
              value={equipeId}
              onChange={e => setEquipeId(e.target.value as TeamId)}
            >
              {EQUIPES_SEED.map(eq => (
                <option key={eq.id} value={eq.id}>
                  {eq.nomCourt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <label htmlFor="dc-date">Date du match *</label>
            <input
              id="dc-date"
              type="date"
              className="input"
              value={dateMatch}
              onChange={e => setDateMatch(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="dc-adv">Adversaire *</label>
            <input
              id="dc-adv"
              className="input"
              list="med-adversaires-list"
              placeholder="ex. RC Puilboreau…"
              value={adversaire}
              onChange={e => setAdversaire(e.target.value)}
            />
            <datalist id="med-adversaires-list">
              {adversariesF3.map(a => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="dc-min">Minute</label>
            <input
              id="dc-min"
              type="number"
              min={1}
              max={95}
              className="input num"
              value={minute}
              onChange={e => setMinute(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="dc-motif">Motif</label>
          <input
            id="dc-motif"
            className="input"
            list="med-motif-list"
            value={motif}
            onChange={e => setMotif(e.target.value)}
          />
          <datalist id="med-motif-list">
            {motifOptions.map(m => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <label htmlFor="dc-st">Statut</label>
            <select
              id="dc-st"
              className="select"
              value={statut}
              onChange={e => setStatut(e.target.value as StatutCartonDiscipline)}
            >
              {STATUTS_CARTON_DISCIPLINE.map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dc-susp">Matchs suspension</label>
            <input
              id="dc-susp"
              type="number"
              min={0}
              max={30}
              className="input num"
              value={matchsSuspension}
              onChange={e => setMatchsSuspension(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="dc-fin">Fin suspension</label>
            <input
              id="dc-fin"
              type="date"
              className="input"
              value={dateFinSuspension}
              onChange={e => setDateFinSuspension(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="dc-note">Note / rapport</label>
          <textarea
            id="dc-note"
            className="textarea"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Détails commission, appel, match purgé…"
          />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn"
            style={{
              background: couleur === 'rouge' ? 'var(--bad)' : 'var(--warn)',
              color: couleur === 'rouge' ? '#FFFFFF' : '#0B0C0E'
            }}
            disabled={!effectiveJoueurId || !dateMatch || !adversaire.trim()}
            onClick={() => {
              const payload = {
                equipeId,
                couleur,
                dateMatch,
                adversaire: adversaire.trim(),
                minute: minute ? Number(minute) : null,
                motif: motif.trim() || 'Autre',
                statut,
                matchsSuspension: matchsSuspension ? Number(matchsSuspension) : null,
                dateFinSuspension: dateFinSuspension || null,
                note: note.trim()
              }
              if (existing) {
                updateDisciplineCard(existing.id, payload)
              } else {
                addDisciplineCard({ joueurId: effectiveJoueurId, ...payload })
              }
              onSaved()
              onClose()
            }}
          >
            <Icon name="check" size={16} />
            {existing ? 'Enregistrer' : `Enregistrer Carton ${couleur === 'rouge' ? 'Rouge' : 'Jaune'}`}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
