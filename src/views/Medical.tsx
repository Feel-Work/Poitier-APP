// Onglet 3 : Médical — 1 onglet plat avec 2 sous-onglets visibles : Blessés + Carton Bleu FFR (2026-2027)
// Synchronisation immédiate avec le Tableau de bord, l'Effectif, la Fiche joueur et la Feuille de match.

import { useEffect, useState } from 'react'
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
import {
  canLiftConcussionLock,
  canValidateGrtpPalier,
  computeConcussionThresholds,
  inferTrancheAgeFFR,
  suggestedRecidiveNumero
} from '../lib/calc'
import { PROTOCOLE_CARTON_BLEU } from '../lib/seed'
import {
  declareConcussion,
  declareInjury,
  liftConcussionLock,
  openPlayerSheet,
  scopedPlayers,
  toggleConcussionPalier,
  updateConcussion,
  updateInjury,
  updateInjuryProgress,
  useApp
} from '../store'
import type {
  ConcussionRecord,
  ContexteBlessure,
  GraviteBlessure,
  InjuryRecord,
  PhaseBlessure,
  Player,
  StatutBlessure,
  TrancheAgeFFR
} from '../types'

export default function Medical() {
  const { players, injuries, concussions, teamScope } = useApp()
  const [subTab, setSubTab] = useState<'injuries' | 'carton_bleu'>('injuries')
  const [openModal, setOpenModal] = useState<'add_injury' | 'cb' | null>(null)
  const [editingInjury, setEditingInjury] = useState<InjuryRecord | null>(null)

  const scoped = scopedPlayers(players, teamScope)
  const scopedIds = new Set(scoped.map(p => p.id))
  const byId = new Map(players.map(p => [p.id, p]))

  const scopedInjuries = injuries.filter(i => scopedIds.has(i.joueurId))
  const activeInjuries = scopedInjuries.filter(i => !i.closed && i.statut !== 'Clôturée')
  const closedInjuries = scopedInjuries.filter(i => i.closed || i.statut === 'Clôturée')

  const scopedConcussions = concussions.filter(c => scopedIds.has(c.joueurId))
  const activeConcussions = scopedConcussions.filter(c => !c.closed)
  const closedConcussions = scopedConcussions.filter(c => c.closed)

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Pôle Médical · {PROTOCOLE_CARTON_BLEU.referentMedical}</p>
          <h1 className="page-title">Médical & Carton Bleu FFR</h1>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm" onClick={() => setOpenModal('add_injury')}>
            <Icon name="plus" size={15} />
            Déclarer une blessure
          </button>
          <button
            type="button"
            className="btn sm"
            style={{ background: 'var(--blue)', color: '#FFFFFF' }}
            onClick={() => setOpenModal('cb')}
          >
            <Icon name="shield" size={15} />
            Déclarer un Carton Bleu
          </button>
        </div>
      </div>

      <div className="row-between">
        <Seg
          ariaLabel="Sous-onglets Médical"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'injuries', label: 'Blessés', count: activeInjuries.length },
            { value: 'carton_bleu', label: 'Carton Bleu FFR', count: activeConcussions.length }
          ]}
        />
        <span className="small muted num">
          Périmètre : {teamScope === 'all' ? 'Tout le club' : TEAM_SHORT[teamScope]} ({scoped.length} joueurs)
        </span>
      </div>

      {subTab === 'injuries' ? (
        <div className="stack" style={{ gap: 20 }}>
          {/* Section 1 : Blessures actives */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Blessures actives</h2>
              <span className="cnt num">{activeInjuries.length}</span>
            </div>

            {activeInjuries.length === 0 ? (
              <div className="empty-state">Aucune blessure active sur ce périmètre d’équipe.</div>
            ) : (
              <div className="stack" style={{ gap: 14 }}>
                {activeInjuries.map(inj => (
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

          {/* Section 2 : Blessures clôturées (séparée explicitement) */}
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
        <div className="stack" style={{ gap: 20 }}>
          {/* Section 1 : Protocoles Carton Bleu FFR actifs */}
          <section className="sec">
            <div className="sec-h">
              <h2 className="sec-title">Protocoles Carton Bleu actifs</h2>
              <span className="cnt num">{activeConcussions.length}</span>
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

          {/* Section 2 : Protocoles clôturés */}
          {closedConcussions.length > 0 && (
            <section className="sec">
              <div className="sec-h">
                <h2 className="sec-title">Protocoles clôturés (validés FFR)</h2>
                <span className="cnt num">{closedConcussions.length}</span>
              </div>
              <div className="stack" style={{ gap: 12 }}>
                {closedConcussions.map(cb => (
                  <ConcussionCard key={cb.id} cb={cb} player={byId.get(cb.joueurId)} />
                ))}
              </div>
            </section>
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
        </div>
      )}

      <DemoWarningBanner text="Les dossiers marqués « DONNÉE DÉMO » ou « SIMULATION DÉMO » sont des exemples fictifs et ne représentent pas l’état de santé réel d’un joueur." />

      {openModal === 'add_injury' && (
        <InjuryFormModal onClose={() => setOpenModal(null)} />
      )}
      {editingInjury && (
        <InjuryFormModal
          existing={editingInjury}
          onClose={() => setEditingInjury(null)}
        />
      )}
      {openModal === 'cb' && (
        <DeclareCartonBleuModal
          onClose={() => setOpenModal(null)}
          onDeclared={() => setSubTab('carton_bleu')}
        />
      )}
    </div>
  )
}

function InjuryCard({
  inj,
  player,
  onEdit
}: {
  inj: InjuryRecord
  player: Player | undefined
  onEdit: () => void
}) {
  const isClosed = !!inj.closed || inj.statut === 'Clôturée'
  const st = inj.statut === 'Reprise aménagée' ? 'Reprise aménagée' : 'Indisponible'
  const phaseIdx = PHASES_BLESSURE.indexOf(inj.phase)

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
              {inj.isDemo && <DemoBadge label={inj.badge || 'DONNÉE DÉMO'} />}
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
            {fmtDateShort(inj.dateDebut)} → {inj.dateRetourEstimee ? fmtDateShort(inj.dateRetourEstimee) : '—'}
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
      ? computeConcussionThresholds(cb.dateIncident, cb.trancheAge, cb.recidiveNumero).retourMatchMax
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
              {cb.isDemo && <DemoBadge label={cb.badge || 'SIMULATION DÉMO'} />}
            </div>
            <div className="small muted">
              Tranche {tranche.libelle} · {cb.recidiveNumero === 1 ? '1re' : cb.recidiveNumero === 2 ? '2e' : `${cb.recidiveNumero}e+`} commotion (12 mois) · {cb.referentMedical}
            </div>
          </div>
        </div>

        <span className={`pill ${cb.closed ? 'ok' : 'blue'}`}>
          <Icon name={cb.closed ? 'check' : 'shield'} size={12} />
          {cb.closed ? 'Validé FFR — Apte' : 'Indisponible — Carton Bleu'}
        </span>
      </div>

      {/* Bannière obligatoire Avis neurologue pour 3e+ commotion */}
      {needsNeuro && (
        <div
          className="info-banner"
          role="alert"
          style={{ background: 'var(--warn-soft)', color: 'var(--warn-ink)', fontWeight: 600 }}
        >
          <Icon name="alert" size={16} />
          <span>
            <strong>Avis neurologue obligatoire</strong> — 3e+ commotion sur 12 mois glissants : arrêt réglementaire J+90 à J+180 et avis spécialisé exigé avant levée du blocage.
          </span>
        </div>
      )}

      {/* 3 seuils réglementaires */}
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

      {/* Checklist interactive des 6 paliers GRTP */}
      <div>
        <div className="row-between" style={{ marginBottom: 8 }}>
          <span className="small muted">
            Checklist interactive GRTP · <strong>{PROTOCOLE_CARTON_BLEU.delaiEntrePaliersHeures}</strong>
          </span>
          <span className="small num muted">
            {cb.paliersValides.length}/6 validé{cb.paliersValides.length > 1 ? 's' : ''} · Palier actif P{cb.palierActuel}
          </span>
        </div>
        <div className="grtp-steps">
          {PROTOCOLE_CARTON_BLEU.paliersGRTP.map(step => {
            const done = cb.paliersValides.includes(step.palier)
            const current = cb.palierActuel === step.palier && !cb.closed
            const check = canValidateGrtpPalier(cb, step.palier)
            const isLastDone = done && cb.paliersValides.length > 0 && Math.max(...cb.paliersValides) === step.palier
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

      {/* Validations réglementaires + bouton strict de levée du blocage */}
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
              <strong>Blocage maintenu tant que non validé :</strong> {liftCheck.blockers.join(' · ')}
            </span>
          </div>
        )}
      </div>

      {cb.note && <div className="small muted">{cb.note}</div>}
    </article>
  )
}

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

  // Déduit automatiquement la tranche d'âge (si dateNaissance connue) et la récidive 12 mois glissants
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
            La déclaration verrouille immédiatement l’athlète en <strong>Indisponible — Carton Bleu</strong> sur le Tableau de bord, l’Effectif et la Feuille de match.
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
              <strong>Avis neurologue obligatoire</strong> — Arrêt J+90 à J+180 et avis spécialisé requis avant levée du blocage.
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
