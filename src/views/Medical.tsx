// Onglet 3 : Médical — 1 onglet plat avec 2 sous-onglets visibles : Blessés + Carton Bleu FFR (2026-2027)

import { useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Fold, Icon, Seg, Sheet } from '../components/ui'
import {
  CONTEXTES_BLESSURE,
  fmtDateShort,
  GRAVITES_BLESSURE,
  PHASES_BLESSURE,
  TEAM_SHORT,
  TISSUS_RUGBY,
  todayIso,
  ZONES_PAR_TISSU
} from '../constants'
import { computeConcussionThresholds, concussionStageLock } from '../lib/calc'
import { PROTOCOLE_CARTON_BLEU } from '../lib/seed'
import {
  declareConcussion,
  declareInjury,
  openPlayerSheet,
  scopedPlayers,
  updateConcussion,
  updateInjuryProgress,
  useApp
} from '../store'
import type {
  ContexteBlessure,
  GraviteBlessure,
  PhaseBlessure,
  StatutBlessure,
  TrancheAgeFFR
} from '../types'

export default function Medical() {
  const { players, injuries, concussions, teamScope } = useApp()
  const [subTab, setSubTab] = useState<'injuries' | 'carton_bleu'>('injuries')
  const [showClosed, setShowClosed] = useState(false)
  const [openModal, setOpenModal] = useState<'injury' | 'cb' | null>(null)

  const scoped = scopedPlayers(players, teamScope)
  const scopedIds = new Set(scoped.map(p => p.id))
  const byId = new Map(players.map(p => [p.id, p]))

  const filteredInjuries = injuries.filter(
    i => scopedIds.has(i.joueurId) && (showClosed || (!i.closed && i.statut !== 'Clôturée'))
  )
  const activeInjCount = injuries.filter(
    i => scopedIds.has(i.joueurId) && !i.closed && i.statut !== 'Clôturée'
  ).length

  const filteredCb = concussions.filter(
    c => scopedIds.has(c.joueurId) && (showClosed || (!c.closed && !c.validationCommissionRegionale))
  )
  const activeCbCount = concussions.filter(
    c => scopedIds.has(c.joueurId) && !c.closed && !c.validationCommissionRegionale
  ).length

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Pôle Médical · {PROTOCOLE_CARTON_BLEU.referentMedical}</p>
          <h1 className="page-title">Médical & Carton Bleu FFR</h1>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm" onClick={() => setOpenModal('injury')}>
            <Icon name="plus" size={15} />
            Déclarer blessure
          </button>
          <button type="button" className="btn sm primary" onClick={() => setOpenModal('cb')}>
            <Icon name="shield" size={15} />
            Carton Bleu FFR
          </button>
        </div>
      </div>

      <div className="row-between">
        <Seg
          ariaLabel="Sous-onglets Médical"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'injuries', label: 'Blessés', count: activeInjCount },
            { value: 'carton_bleu', label: 'Carton Bleu FFR', count: activeCbCount }
          ]}
        />
        <button
          type="button"
          className="chip"
          aria-pressed={showClosed}
          onClick={() => setShowClosed(v => !v)}
        >
          Inclure dossiers clôturés
        </button>
      </div>

      {subTab === 'injuries' ? (
        <div className="stack" style={{ gap: 14 }}>
          {filteredInjuries.length === 0 ? (
            <div className="empty-state">Aucune blessure active sur ce périmètre d’équipe.</div>
          ) : (
            filteredInjuries.map(inj => {
              const p = byId.get(inj.joueurId)
              const st = inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible'
              const phaseIdx = PHASES_BLESSURE.indexOf(inj.phase)

              return (
                <article key={inj.id} className="card">
                  <div className="row-between">
                    <div className="row" style={{ gap: 12 }}>
                      {p && <Avatar player={p} statut={inj.closed ? 'Apte' : st} />}
                      <div>
                        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="pcard-nm"
                            onClick={() => p && openPlayerSheet(p.id)}
                          >
                            {p?.nomComplet ?? inj.joueurId}
                          </button>
                          {inj.isDemo && <DemoBadge label="Démo" />}
                        </div>
                        {p && (
                          <div className="small muted">
                            {p.poste} · {p.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="row">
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
                      <span key={idx} className={idx < phaseIdx ? 'done' : idx === phaseIdx ? 'cur' : ''} />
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
                      <div className="muted">Échéance</div>
                      <strong className="num">
                        {fmtDateShort(inj.dateDebut)} → {fmtDateShort(inj.dateRetourEstimee)}
                      </strong>
                      <div className="muted">
                        {inj.contexte} · {inj.referentMedical}
                      </div>
                    </div>

                    <div className="card-elev">
                      <div className="muted" style={{ marginBottom: 6 }}>Phase de reprise</div>
                      <div className="chip-group">
                        {PHASES_BLESSURE.filter(ph => ph !== 'Clôturée').map(ph => (
                          <button
                            key={ph}
                            type="button"
                            className="chip"
                            style={{ padding: '4px 10px', fontSize: 11.5 }}
                            aria-pressed={inj.phase === ph}
                            disabled={inj.closed}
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

                  {inj.note && <div className="small muted">{inj.note}</div>}

                  {!inj.closed && (
                    <div className="row" style={{ justifyContent: 'flex-end' }}>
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
                    </div>
                  )}
                </article>
              )
            })
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {filteredCb.length === 0 ? (
            <div className="empty-state">Aucun protocole Carton Bleu FFR actif sur ce périmètre.</div>
          ) : (
            filteredCb.map(cb => {
              const p = byId.get(cb.joueurId)
              const lock = concussionStageLock(cb)
              const tranche = PROTOCOLE_CARTON_BLEU.tranchesAge[cb.trancheAge]
              const needsNeuro = cb.recidiveNumero >= 3

              return (
                <article key={cb.id} className="card">
                  <div className="row-between">
                    <div className="row" style={{ gap: 12 }}>
                      {p && <Avatar player={p} statut={cb.closed ? 'Apte' : 'Carton Bleu FFR'} />}
                      <div>
                        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="pcard-nm"
                            onClick={() => p && openPlayerSheet(p.id)}
                          >
                            {p?.nomComplet ?? cb.joueurId}
                          </button>
                          {cb.isDemo && <DemoBadge label="Simulation démo" />}
                        </div>
                        <div className="small muted">
                          Tranche {tranche.libelle} · {cb.recidiveNumero}e commotion (12 mois) · {cb.referentMedical}
                        </div>
                      </div>
                    </div>

                    <span className="pill blue">
                      <Icon name="shield" size={12} />
                      {cb.statut}
                    </span>
                  </div>

                  {/* 3 seuils réglementaires */}
                  <div className="form-grid cols-3 small">
                    <div className="card-elev">
                      <div className="muted">Sans contact (J+4)</div>
                      <strong className="num">{fmtDateShort(cb.datesSeuils.sansContactMin)}</strong>
                      <div className="muted">Incident {fmtDateShort(cb.dateIncident)}</div>
                    </div>
                    <div className="card-elev">
                      <div className="muted">Contact autorisé (min.)</div>
                      <strong className="num">{fmtDateShort(cb.datesSeuils.contactMin)}</strong>
                      <div className="muted">Certificat médical requis</div>
                    </div>
                    <div className="card-elev">
                      <div className="muted">Retour compétition (min.)</div>
                      <strong className="num">{fmtDateShort(cb.datesSeuils.retourMatchMin)}</strong>
                      <div className="muted">Commission régionale FFR</div>
                    </div>
                  </div>

                  {/* Stepper 6 paliers GRTP */}
                  <div>
                    <div className="small muted" style={{ marginBottom: 8 }}>
                      Protocole GRTP ({PROTOCOLE_CARTON_BLEU.delaiEntrePaliersHeures})
                    </div>
                    <div className="grtp-steps">
                      {PROTOCOLE_CARTON_BLEU.paliersGRTP.map(step => {
                        const done = cb.paliersValides.includes(step.palier)
                        const current = cb.palierActuel === step.palier && !cb.closed
                        return (
                          <div
                            key={step.palier}
                            className={`grtp-step ${done ? 'done' : current ? 'current' : ''}`}
                          >
                            <div className="row-between">
                              <span className="num" style={{ fontWeight: 700, fontSize: 12 }}>
                                P{step.palier}
                              </span>
                              {done && <Icon name="check" size={13} />}
                            </div>
                            <strong style={{ fontSize: 12, lineHeight: 1.25 }}>{step.libelle}</strong>
                            <span className="small muted" style={{ fontSize: 11 }}>
                              {step.description}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Contrôles réglementaires */}
                  <div className="card-elev row-between" style={{ gap: 12 }}>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 16 }}>
                      <label className="row small" style={{ cursor: 'pointer' }}>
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
                        <label className="row small" style={{ cursor: 'pointer' }}>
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

                      <label className="row small" style={{ cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={cb.validationCommissionRegionale}
                          disabled={
                            cb.closed || !cb.certificatMedicalRecu || (needsNeuro && !cb.avisNeurologueRecu)
                          }
                          onChange={e =>
                            updateConcussion(cb.id, {
                              validationCommissionRegionale: e.target.checked,
                              statut: e.target.checked ? 'Validé FFR — Apte' : 'En cours — Bloqué match',
                              closed: e.target.checked
                            })
                          }
                        />
                        <span>Validation commission régionale FFR</span>
                      </label>
                    </div>

                    {!cb.closed && (
                      <button
                        type="button"
                        className="btn sm primary"
                        disabled={!lock.canAdvance || cb.palierActuel >= 6}
                        onClick={() => {
                          const nextValides = [...new Set([...cb.paliersValides, cb.palierActuel])]
                          const nextPalier = Math.min(6, cb.palierActuel + 1)
                          updateConcussion(cb.id, {
                            paliersValides: nextValides,
                            palierActuel: nextPalier,
                            dernierPalierAt: new Date().toISOString()
                          })
                        }}
                      >
                        {lock.canAdvance ? <Icon name="check" size={14} /> : <Icon name="lock" size={14} />}
                        Valider P{cb.palierActuel} → P{Math.min(6, cb.palierActuel + 1)}
                      </button>
                    )}
                  </div>

                  {lock.reason && !cb.closed && (
                    <div className="info-banner" style={{ color: 'var(--warn-ink)' }}>
                      <Icon name="lock" size={15} />
                      <span>{lock.reason}</span>
                    </div>
                  )}
                  {cb.note && <div className="small muted">{cb.note}</div>}
                </article>
              )
            })
          )}

          <Fold title={`Rappel réglementaire · Carton Bleu FFR ${PROTOCOLE_CARTON_BLEU.saison}`} preview="21 j / 23 j · récidives 12 mois">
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
        </div>
      )}

      <DemoWarningBanner text="Les dossiers marqués « Démo » sont des simulations fictives et ne représentent pas l’état de santé réel d’un joueur." />

      {openModal === 'injury' && <DeclareInjuryModal onClose={() => setOpenModal(null)} />}
      {openModal === 'cb' && <DeclareCartonBleuModal onClose={() => setOpenModal(null)} />}
    </div>
  )
}

function DeclareInjuryModal({ onClose }: { onClose: () => void }) {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [tissu, setTissu] = useState<string>(TISSUS_RUGBY[0])
  const [zone, setZone] = useState<string>(ZONES_PAR_TISSU[TISSUS_RUGBY[0]][0])
  const [cote, setCote] = useState('Droite')
  const [grade, setGrade] = useState('1')
  const [type, setType] = useState('')
  const [gravite, setGravite] = useState<GraviteBlessure>('Modérée')
  const [contexte, setContexte] = useState<ContexteBlessure>('Match')
  const [dateDebut, setDateDebut] = useState(todayIso())
  const [dateRetour, setDateRetour] = useState('')
  const [statut, setStatut] = useState<StatutBlessure>('Indisponible')
  const [note, setNote] = useState('')

  const zones = ZONES_PAR_TISSU[tissu] ?? []

  return (
    <Sheet title="Déclarer une blessure" subtitle="Taxonomie rugby · stockage direct Supabase" onClose={onClose}>
      <div className="stack">
        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="inj-plr">Athlète *</label>
            <select id="inj-plr" className="select" value={joueurId} onChange={e => setJoueurId(e.target.value)}>
              {pool.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nomComplet} ({p.poste})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="inj-ctx">Contexte</label>
            <select id="inj-ctx" className="select" value={contexte} onChange={e => setContexte(e.target.value as ContexteBlessure)}>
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
                  setZone((ZONES_PAR_TISSU[t] ?? [])[0] ?? '')
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Localisation ({tissu})</span>
          <div className="chip-group">
            {zones.map(z => (
              <button key={z} type="button" className="chip" aria-pressed={zone === z} onClick={() => setZone(z)}>
                {z}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <span className="field-label">Côté</span>
            <div className="chip-group">
              {['Gauche', 'Droite', ''].map(c => (
                <button key={c || 'none'} type="button" className="chip" aria-pressed={cote === c} onClick={() => setCote(c)}>
                  {c || 'Sans'}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Grade</span>
            <div className="chip-group">
              {['1', '2', '3', ''].map(g => (
                <button key={g || 'none'} type="button" className="chip" aria-pressed={grade === g} onClick={() => setGrade(g)}>
                  {g ? `G${g}` : 'N/A'}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="inj-grav">Gravité</label>
            <select id="inj-grav" className="select" value={gravite} onChange={e => setGravite(e.target.value as GraviteBlessure)}>
              {GRAVITES_BLESSURE.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="inj-type">Diagnostic / précision *</label>
          <input
            id="inj-type"
            className="input"
            placeholder="ex. Entorse LLE, Lésion ischio grade 2…"
            value={type}
            onChange={e => setType(e.target.value)}
          />
        </div>

        <div className="form-grid cols-3">
          <div className="field">
            <label htmlFor="inj-deb">Date début</label>
            <input id="inj-deb" type="date" className="input" value={dateDebut} onChange={e => setDateDebut(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="inj-ret">Retour estimé</label>
            <input id="inj-ret" type="date" className="input" value={dateRetour} onChange={e => setDateRetour(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="inj-st">Statut initial</label>
            <select id="inj-st" className="select" value={statut} onChange={e => setStatut(e.target.value as StatutBlessure)}>
              <option value="Indisponible">Indisponible</option>
              <option value="Reprise aménagée">Reprise aménagée</option>
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="inj-note">Note clinique</label>
          <textarea id="inj-note" className="textarea" value={note} onChange={e => setNote(e.target.value)} placeholder="Consignes terrain / reprise…" />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!joueurId || !zone || !type.trim()}
            onClick={() => {
              declareInjury({
                joueurId,
                tissu,
                zoneAnatomique: zone,
                cote,
                grade,
                type: type.trim(),
                gravite,
                contexte,
                dateDebut,
                dateRetourEstimee: dateRetour || null,
                statut,
                note: note.trim()
              })
              onClose()
            }}
          >
            <Icon name="check" size={16} />
            Enregistrer la blessure
          </button>
        </div>
      </div>
    </Sheet>
  )
}

function DeclareCartonBleuModal({ onClose }: { onClose: () => void }) {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [dateIncident, setDateIncident] = useState(todayIso())
  const [trancheAge, setTrancheAge] = useState<TrancheAgeFFR>('adulte_19_plus')
  const [recidiveNumero, setRecidiveNumero] = useState(1)
  const [note, setNote] = useState('')

  const previewDates = computeConcussionThresholds(dateIncident, trancheAge, recidiveNumero)

  return (
    <Sheet
      title="Déclarer un Carton Bleu FFR"
      subtitle={`Protocole ${PROTOCOLE_CARTON_BLEU.saison} · ${PROTOCOLE_CARTON_BLEU.referentMedical}`}
      onClose={onClose}
    >
      <div className="stack">
        <div className="form-grid cols-2">
          <div className="field">
            <label htmlFor="cb-plr">Athlète *</label>
            <select id="cb-plr" className="select" value={joueurId} onChange={e => setJoueurId(e.target.value)}>
              {pool.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nomComplet} ({p.poste})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cb-date">Date de l’incident *</label>
            <input id="cb-date" type="date" className="input" value={dateIncident} onChange={e => setDateIncident(e.target.value)} />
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
                ≥ 19 ans (21 j)
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={trancheAge === 'jeune_moins_19'}
                onClick={() => setTrancheAge('jeune_moins_19')}
              >
                &lt; 19 ans (23 j)
              </button>
            </div>
          </div>

          <div className="field">
            <span className="field-label">Récidive (12 mois)</span>
            <div className="chip-group">
              {[1, 2, 3].map(n => (
                <button
                  key={n}
                  type="button"
                  className="chip"
                  aria-pressed={recidiveNumero === n}
                  onClick={() => setRecidiveNumero(n)}
                >
                  {n === 1 ? '1re' : n === 2 ? '2e (42 j)' : '3e+ (90-180 j)'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="card-elev small">
          <strong>Dates seuils calculées automatiquement</strong>
          <div className="num muted" style={{ marginTop: 4 }}>
            Sans contact min. {fmtDateShort(previewDates.sansContactMin)} · Contact min.{' '}
            {fmtDateShort(previewDates.contactMin)} · Retour match min.{' '}
            {fmtDateShort(previewDates.retourMatchMin)}
          </div>
          {recidiveNumero >= 3 && (
            <div style={{ color: 'var(--warn-ink)', marginTop: 4 }}>
              Avis neurologue obligatoire avant levée du blocage.
            </div>
          )}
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
            className="btn primary"
            disabled={!joueurId || !dateIncident}
            onClick={() => {
              declareConcussion({
                joueurId,
                dateIncident,
                trancheAge,
                recidiveNumero,
                note: note.trim()
              })
              onClose()
            }}
          >
            <Icon name="shield" size={16} />
            Activer le protocole Carton Bleu
          </button>
        </div>
      </div>
    </Sheet>
  )
}
