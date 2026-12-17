// Menu « + » Créer & formulaires rapides — Stade Poitevin Rugby (2026-2027)
// Déroule les 5 actions : RPE, Séances, Wellness, Cartons (Bleu FFR commotion temps réel, Jaune, Rouge) et Blessure & Réathlé.

import { useEffect, useMemo, useState } from 'react'
import {
  BORG_CR10,
  CONTEXTES_BLESSURE,
  fmtDateShort,
  GRAVITES_BLESSURE,
  HOOPER_LABELS,
  MOTIFS_CARTON_JAUNE,
  MOTIFS_CARTON_ROUGE,
  PHASES_BLESSURE,
  REATHLE_CRITERES,
  SESSION_BLOCK_CATEGORIES,
  STATUTS_CARTON_DISCIPLINE,
  TEAM_SHORT,
  TERRAINS_SPR,
  TISSUS_RUGBY,
  todayIso,
  TYPES_SEANCE_SRPE,
  ZONES_PAR_TISSU
} from '../constants'
import {
  computeConcussionThresholds,
  evaluateHooper,
  inferTrancheAgeFFR,
  suggestedRecidiveNumero
} from '../lib/calc'
import { rpeColorVar } from '../lib/loadEngine'
import { COMPETITION_F3, EQUIPES_SEED, PROTOCOLE_CARTON_BLEU } from '../lib/seed'
import { uid } from '../lib/supabase'
import {
  addDisciplineCard,
  declareConcussion,
  declareInjury,
  goToLoad,
  goToMedical,
  openQuickCreate,
  recordSrpe,
  recordWellness,
  saveTrainingSession,
  scopedPlayers,
  useApp
} from '../store'
import type {
  ContexteBlessure,
  GraviteBlessure,
  PhaseBlessure,
  QuickCreateMode,
  SessionBlock,
  SessionBlockCategory,
  StatutBlessure,
  StatutCartonDiscipline,
  TeamId,
  TrancheAgeFFR,
  TypeSeanceSrpe
} from '../types'
import { Icon, Ring, Seg, Sheet } from './ui'

export const QUICK_CREATE_OPTIONS: {
  mode: Exclude<QuickCreateMode, 'menu'>
  label: string
  shortDesc: string
  icon: string
}[] = [
  {
    mode: 'rpe',
    label: 'RPE',
    shortDesc: 'Saisie rapide sRPE (Borg CR-10 × durée) & charge Foster',
    icon: 'activity'
  },
  {
    mode: 'seances',
    label: 'Séances',
    shortDesc: 'Planifier une séance terrain, physique terrain ou récupération',
    icon: 'calendar'
  },
  {
    mode: 'wellness',
    label: 'Wellness',
    shortDesc: 'Saisie Indice de Hooper (sommeil, fatigue, stress, courbatures)',
    icon: 'heart'
  },
  {
    mode: 'cartons',
    label: 'Cartons',
    shortDesc: 'Carton Bleu FFR (protocole commotion temps réel), Carton Jaune & Rouge',
    icon: 'card'
  },
  {
    mode: 'blessure',
    label: 'Blessure',
    shortDesc: 'Déclarer une blessure rugby & lancer le suivi de réathlétisation',
    icon: 'medical'
  }
]

const MODE_TITLES: Record<QuickCreateMode, { title: string; subtitle: string }> = {
  menu: {
    title: 'Créer',
    subtitle: 'Saisie rapide · synchronisation immédiate Stade Poitevin Rugby'
  },
  rpe: {
    title: 'Créer · RPE',
    subtitle: 'Effort perçu Borg CR-10 × durée · stockage direct Supabase'
  },
  seances: {
    title: 'Créer · Séance',
    subtitle: 'Séance rugby terrain · blocs, durée & charge estimée'
  },
  wellness: {
    title: 'Créer · Wellness',
    subtitle: 'Indice de Hooper (4 items 1–7) · alerte automatique'
  },
  cartons: {
    title: 'Créer · Cartons',
    subtitle: 'Carton Bleu FFR commotion temps réel · Cartons Jaunes & Rouges'
  },
  blessure: {
    title: 'Créer · Blessure & Réathlé',
    subtitle: 'Taxonomie rugby · synchronisation Dashboard, Effectif & Médical'
  }
}

export default function QuickCreateModal() {
  const { quickCreateMode } = useApp()
  if (!quickCreateMode) return null

  const meta = MODE_TITLES[quickCreateMode]
  const close = () => openQuickCreate(null)

  return (
    <Sheet title={meta.title} subtitle={meta.subtitle} onClose={close}>
      {quickCreateMode !== 'menu' && (
        <div className="qc-switcher" role="tablist" aria-label="Changer de type de création">
          {QUICK_CREATE_OPTIONS.map(opt => (
            <button
              key={opt.mode}
              type="button"
              role="tab"
              aria-selected={quickCreateMode === opt.mode}
              className="qc-pill"
              onClick={() => openQuickCreate(opt.mode)}
            >
              <Icon name={opt.icon} size={14} />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      )}

      {quickCreateMode === 'menu' && (
        <div className="qc-menu-list">
          {QUICK_CREATE_OPTIONS.map(opt => (
            <button
              key={opt.mode}
              type="button"
              className="qc-menu-item"
              onClick={() => openQuickCreate(opt.mode)}
            >
              <span className="qc-menu-ic">
                <Icon name={opt.icon} size={20} />
              </span>
              <span className="qc-menu-txt">
                <strong>{opt.label}</strong>
                <small>{opt.shortDesc}</small>
              </span>
              <Icon name="chevr" size={16} />
            </button>
          ))}
        </div>
      )}

      {quickCreateMode === 'rpe' && <QuickRpeForm onClose={close} />}
      {quickCreateMode === 'seances' && <QuickSessionForm onClose={close} />}
      {quickCreateMode === 'wellness' && <QuickWellnessForm onClose={close} />}
      {quickCreateMode === 'cartons' && <QuickCartonsForm onClose={close} />}
      {quickCreateMode === 'blessure' && <QuickInjuryForm onClose={close} />}
    </Sheet>
  )
}

/* ---------- 1. Formulaire rapide RPE ---------- */

function QuickRpeForm({ onClose }: { onClose: () => void }) {
  const { players, srpe, teamScope } = useApp()
  const pool = useMemo(
    () => scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamScope]
  )

  const [date, setDate] = useState(todayIso())
  const [search, setSearch] = useState('')
  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [typeSeance, setTypeSeance] = useState<TypeSeanceSrpe>('Terrain')
  const [rpe, setRpe] = useState(6)
  const [dureeMin, setDureeMin] = useState(75)
  const [note, setNote] = useState('')

  const loggedTodayIds = useMemo(
    () => new Set(srpe.filter(e => e.date === date && !e.isDemo).map(e => e.joueurId)),
    [srpe, date]
  )

  const filteredPool = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return pool
    return pool.filter(
      p => p.nomComplet.toLowerCase().includes(q) || p.poste.toLowerCase().includes(q)
    )
  }, [pool, search])

  const effectiveJoueurId = filteredPool.some(p => p.id === joueurId)
    ? joueurId
    : filteredPool.find(p => !loggedTodayIds.has(p.id))?.id ?? filteredPool[0]?.id ?? ''

  const chargeUA = Math.round(rpe * dureeMin)
  const borgLabel = BORG_CR10.find(b => b.valeur === Math.round(rpe))?.libelle ?? ''

  const handleSave = (keepOpen: boolean) => {
    if (!effectiveJoueurId) return
    recordSrpe({ joueurId: effectiveJoueurId, date, typeSeance, rpe, dureeMin, note })
    setNote('')
    if (keepOpen) {
      const next = filteredPool.find(
        p => p.id !== effectiveJoueurId && !loggedTodayIds.has(p.id)
      )
      if (next) setJoueurId(next.id)
    } else {
      onClose()
    }
  }

  return (
    <div className="stack">
      <div className="row-between">
        <span className="small muted num">
          {loggedTodayIds.size} saisi{loggedTodayIds.size > 1 ? 's' : ''} le {fmtDateShort(date)} ·{' '}
          {pool.length} joueurs actifs
        </span>
        <span className="pill ok num" style={{ fontSize: 13.5 }}>
          {chargeUA} UA
        </span>
      </div>

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="qc-rpe-search">Filtrer joueur</label>
          <input
            id="qc-rpe-search"
            type="search"
            className="input"
            placeholder="Nom, prénom ou poste…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qc-rpe-date">Date</label>
          <input
            id="qc-rpe-date"
            type="date"
            className="input"
            value={date}
            onChange={e => setDate(e.target.value)}
          />
        </div>
      </div>

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="qc-rpe-plr">Athlète *</label>
          <select
            id="qc-rpe-plr"
            className="select"
            value={effectiveJoueurId}
            onChange={e => setJoueurId(e.target.value)}
          >
            {filteredPool.map(p => (
              <option key={p.id} value={p.id}>
                {loggedTodayIds.has(p.id) ? '✓ ' : ''}
                {p.nomComplet} · {p.poste}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="qc-rpe-type">Type de séance</label>
          <select
            id="qc-rpe-type"
            className="select"
            value={typeSeance}
            onChange={e => setTypeSeance(e.target.value as TypeSeanceSrpe)}
          >
            {TYPES_SEANCE_SRPE.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card-elev stack" style={{ gap: 10 }}>
        <div className="row-between">
          <strong>Effort perçu (Borg CR-10)</strong>
          <span className="pill num" style={{ color: rpeColorVar(rpe) }}>
            {rpe}/10 · {borgLabel}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={10}
          step={0.5}
          value={rpe}
          className="hooper-slider"
          aria-label="RPE Borg CR-10"
          onChange={e => setRpe(Number(e.target.value))}
        />
        <div className="rpe-quick-row">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
            <button
              key={n}
              type="button"
              className="rpe-num-btn num"
              aria-pressed={Math.round(rpe) === n}
              style={{ ['--rc' as string]: rpeColorVar(n) }}
              onClick={() => setRpe(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="card-elev stack" style={{ gap: 10 }}>
        <div className="row-between">
          <strong>Durée (minutes)</strong>
          <span className="num" style={{ fontWeight: 700 }}>
            {dureeMin} min
          </span>
        </div>
        <div className="chip-group">
          {[30, 45, 60, 75, 80, 90].map(m => (
            <button
              key={m}
              type="button"
              className="chip num"
              aria-pressed={dureeMin === m}
              onClick={() => setDureeMin(m)}
            >
              {m}'
            </button>
          ))}
        </div>
        <div className="row">
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => setDureeMin(d => Math.max(0, d - 5))}
          >
            −5 min
          </button>
          <input
            type="number"
            min={0}
            max={240}
            className="input num"
            aria-label="Durée en minutes"
            value={dureeMin}
            onChange={e => setDureeMin(Math.max(0, Number(e.target.value) || 0))}
          />
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => setDureeMin(d => Math.min(240, d + 5))}
          >
            +5 min
          </button>
        </div>
      </div>

      <div className="field">
        <label htmlFor="qc-rpe-note">Note facultative</label>
        <input
          id="qc-rpe-note"
          className="input"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Opposition dirigée, match complet, sensations…"
        />
      </div>

      <div className="row-between" style={{ marginTop: 4 }}>
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            onClose()
            goToLoad('overview')
          }}
        >
          Ouvrir Données RPE →
        </button>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn sm"
            disabled={!effectiveJoueurId}
            onClick={() => handleSave(true)}
          >
            Enregistrer & suivant
          </button>
          <button
            type="button"
            className="btn sm primary"
            disabled={!effectiveJoueurId}
            onClick={() => handleSave(false)}
          >
            <Icon name="check" size={15} />
            Enregistrer ({chargeUA} UA)
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- 2. Formulaire rapide Séances ---------- */

const SESSION_TEMPLATES: {
  label: string
  type: TypeSeanceSrpe
  blocs: Omit<SessionBlock, 'id'>[]
}[] = [
  {
    label: 'Collectif 75 min',
    type: 'Terrain',
    blocs: [
      { nom: 'Échauffement & passes', categorie: 'Échauffement', dureeMin: 15, rpe: 4 },
      { nom: 'Conquête / lancements', categorie: 'Jeu au pied / Conquête', dureeMin: 20, rpe: 6 },
      { nom: 'Opposition collective', categorie: 'Collectif', dureeMin: 30, rpe: 8 },
      { nom: 'Retour au calme', categorie: 'Retour au calme', dureeMin: 10, rpe: 3 }
    ]
  },
  {
    label: 'Mise en place J-2',
    type: 'Terrain',
    blocs: [
      { nom: 'Activation vitesse & appuis', categorie: 'Échauffement', dureeMin: 15, rpe: 4 },
      { nom: 'Répétitions jeu / touches', categorie: 'Technique', dureeMin: 25, rpe: 5.5 },
      { nom: 'Jeu au pied & précision', categorie: 'Jeu au pied / Conquête', dureeMin: 15, rpe: 4.5 }
    ]
  },
  {
    label: 'Récupération 45 min',
    type: 'Récupération',
    blocs: [
      { nom: 'Footing léger & mobilité', categorie: 'Échauffement', dureeMin: 20, rpe: 2.5 },
      { nom: 'Manipulations sans contact', categorie: 'Technique', dureeMin: 15, rpe: 3.5 },
      { nom: 'Étirements & débriefing', categorie: 'Retour au calme', dureeMin: 10, rpe: 2 }
    ]
  }
]

function QuickSessionForm({ onClose }: { onClose: () => void }) {
  const { teamScope } = useApp()
  const initialTeams: TeamId[] = teamScope === 'all' ? ['team-f3'] : [teamScope]

  const [titre, setTitre] = useState('')
  const [date, setDate] = useState(todayIso())
  const [heure, setHeure] = useState('19:30')
  const [equipeIds, setEquipeIds] = useState<TeamId[]>(initialTeams)
  const [typeSeance, setTypeSeance] = useState<TypeSeanceSrpe>('Terrain')
  const [terrain, setTerrain] = useState<string>(TERRAINS_SPR[0])
  const [objectif, setObjectif] = useState('')
  const [statut, setStatut] = useState<'Planifiée' | 'Réalisée'>('Planifiée')
  const [blocs, setBlocs] = useState<SessionBlock[]>([
    { id: uid('blk'), nom: 'Échauffement & manipulation', categorie: 'Échauffement', dureeMin: 15, rpe: 4 },
    { id: uid('blk'), nom: 'Travail collectif terrain', categorie: 'Collectif', dureeMin: 45, rpe: 7 },
    { id: uid('blk'), nom: 'Retour au calme', categorie: 'Retour au calme', dureeMin: 15, rpe: 3 }
  ])

  const totals = useMemo(() => {
    const dureeMin = blocs.reduce((s, b) => s + (Number(b.dureeMin) || 0), 0)
    const chargeEstimeeUA = Math.round(
      blocs.reduce((s, b) => s + (Number(b.dureeMin) || 0) * (Number(b.rpe) || 0), 0)
    )
    const rpeCible = dureeMin > 0 ? Math.round((chargeEstimeeUA / dureeMin) * 10) / 10 : 0
    return { dureeMin, rpeCible, chargeEstimeeUA }
  }, [blocs])

  const toggleTeam = (id: TeamId) => {
    setEquipeIds(cur => {
      if (cur.includes(id)) {
        return cur.length > 1 ? cur.filter(x => x !== id) : cur
      }
      return [...cur, id]
    })
  }

  const applyTemplate = (tpl: (typeof SESSION_TEMPLATES)[number]) => {
    setTypeSeance(tpl.type)
    if (!titre.trim()) setTitre(tpl.label)
    setBlocs(tpl.blocs.map(b => ({ ...b, id: uid('blk') })))
  }

  const updateBloc = (id: string, patch: Partial<SessionBlock>) => {
    setBlocs(cur => cur.map(b => (b.id === id ? { ...b, ...patch } : b)))
  }

  const removeBloc = (id: string) => {
    setBlocs(cur => (cur.length > 1 ? cur.filter(b => b.id !== id) : cur))
  }

  const addBloc = () => {
    setBlocs(cur => [
      ...cur,
      { id: uid('blk'), nom: '', categorie: 'Technique', dureeMin: 15, rpe: 6 }
    ])
  }

  return (
    <div className="stack">
      <div className="row-between">
        <div className="chip-group">
          {SESSION_TEMPLATES.map(tpl => (
            <button
              key={tpl.label}
              type="button"
              className="chip"
              onClick={() => applyTemplate(tpl)}
            >
              Modèle : {tpl.label}
            </button>
          ))}
        </div>
        <span className="pill ok num">
          {totals.dureeMin} min · RPE {totals.rpeCible} · {totals.chargeEstimeeUA} UA
        </span>
      </div>

      <div className="field">
        <label htmlFor="qc-se-title">Titre de la séance *</label>
        <input
          id="qc-se-title"
          className="input"
          value={titre}
          onChange={e => setTitre(e.target.value)}
          placeholder="ex. Entraînement collectif — Conquête & défense"
        />
      </div>

      <div className="form-grid cols-3">
        <div className="field">
          <label htmlFor="qc-se-date">Date *</label>
          <input
            id="qc-se-date"
            type="date"
            className="input"
            value={date}
            onChange={e => setDate(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qc-se-hr">Heure</label>
          <input
            id="qc-se-hr"
            type="time"
            className="input"
            value={heure}
            onChange={e => setHeure(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qc-se-type">Type</label>
          <select
            id="qc-se-type"
            className="select"
            value={typeSeance}
            onChange={e => setTypeSeance(e.target.value as TypeSeanceSrpe)}
          >
            {TYPES_SEANCE_SRPE.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <span className="field-label">Équipes concernées</span>
        <div className="chip-group">
          {EQUIPES_SEED.map(eq => (
            <button
              key={eq.id}
              type="button"
              className="chip"
              aria-pressed={equipeIds.includes(eq.id)}
              onClick={() => toggleTeam(eq.id)}
            >
              {eq.nomCourt}
            </button>
          ))}
        </div>
      </div>

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="qc-se-terr">Terrain / Installation</label>
          <select
            id="qc-se-terr"
            className="select"
            value={terrain}
            onChange={e => setTerrain(e.target.value)}
          >
            {TERRAINS_SPR.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="field-label">Statut</span>
          <Seg
            ariaLabel="Statut de la séance"
            value={statut}
            onChange={setStatut}
            options={[
              { value: 'Planifiée', label: 'Planifiée' },
              { value: 'Réalisée', label: 'Réalisée' }
            ]}
          />
        </div>
      </div>

      {/* Blocs de séance */}
      <div className="card-elev stack" style={{ gap: 10 }}>
        <div className="row-between">
          <strong>Blocs de séance ({blocs.length})</strong>
          <button type="button" className="btn sm ghost" onClick={addBloc}>
            <Icon name="plus" size={14} />
            Ajouter un bloc
          </button>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          {blocs.map((b, idx) => (
            <div key={b.id} className="sess-block-row">
              <div className="row-between" style={{ gap: 8 }}>
                <input
                  className="input"
                  style={{ minHeight: 36, fontSize: 13 }}
                  placeholder={`Bloc ${idx + 1} (ex. Touches, jeu dirigé…)`}
                  value={b.nom}
                  onChange={e => updateBloc(b.id, { nom: e.target.value })}
                />
                {blocs.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 30, height: 30 }}
                    aria-label="Retirer ce bloc"
                    onClick={() => removeBloc(b.id)}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                )}
              </div>
              <div className="form-grid cols-3" style={{ gap: 8 }}>
                <select
                  className="select"
                  style={{ minHeight: 34, fontSize: 12.5, padding: '4px 10px' }}
                  aria-label="Catégorie du bloc"
                  value={b.categorie}
                  onChange={e =>
                    updateBloc(b.id, { categorie: e.target.value as SessionBlockCategory })
                  }
                >
                  {SESSION_BLOCK_CATEGORIES.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="row" style={{ gap: 4 }}>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    className="input num"
                    style={{ minHeight: 34, fontSize: 12.5, padding: '4px 10px' }}
                    aria-label="Durée du bloc en minutes"
                    value={b.dureeMin}
                    onChange={e =>
                      updateBloc(b.id, { dureeMin: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                  <span className="small muted">min</span>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <span className="small muted">RPE</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    className="input num"
                    style={{ minHeight: 34, fontSize: 12.5, padding: '4px 10px' }}
                    aria-label="RPE cible du bloc"
                    value={b.rpe}
                    onChange={e =>
                      updateBloc(b.id, {
                        rpe: Math.max(0, Math.min(10, Number(e.target.value) || 0))
                      })
                    }
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="qc-se-obj">Objectif & consignes terrain</label>
        <textarea
          id="qc-se-obj"
          className="textarea"
          style={{ minHeight: 68 }}
          value={objectif}
          onChange={e => setObjectif(e.target.value)}
          placeholder="Thème collectif, intensité attendue, aménagements prévus…"
        />
      </div>

      <div className="row-between">
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            onClose()
            goToLoad('seances')
          }}
        >
          Voir les séances →
        </button>
        <div className="row">
          <button type="button" className="btn sm ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn sm primary"
            disabled={!titre.trim() || !date}
            onClick={() => {
              saveTrainingSession({
                titre: titre.trim(),
                date,
                heure,
                equipeIds,
                typeSeance,
                terrain,
                dureeMin: totals.dureeMin,
                rpeCible: totals.rpeCible,
                chargeEstimeeUA: totals.chargeEstimeeUA,
                blocs: blocs.map((b, i) => ({ ...b, nom: b.nom.trim() || `Bloc ${i + 1}` })),
                objectif: objectif.trim(),
                statut
              })
              onClose()
              goToLoad('seances')
            }}
          >
            <Icon name="check" size={15} />
            Enregistrer la séance
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- 3. Formulaire rapide Wellness (Hooper) ---------- */

function QuickWellnessForm({ onClose }: { onClose: () => void }) {
  const { players, wellness, teamScope } = useApp()
  const pool = useMemo(
    () => scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamScope]
  )

  const [date, setDate] = useState(todayIso())
  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [vals, setVals] = useState({ sommeil: 2, fatigue: 2, stress: 2, courbatures: 2 })
  const [note, setNote] = useState('')

  const loggedIds = useMemo(
    () => new Set(wellness.filter(w => w.date === date && !w.isDemo).map(w => w.joueurId)),
    [wellness, date]
  )

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const evalRes = evaluateHooper(vals)

  const handleSave = (keepOpen: boolean) => {
    if (!effectiveJoueurId) return
    recordWellness({ joueurId: effectiveJoueurId, date, ...vals, note })
    setNote('')
    if (keepOpen) {
      const next = pool.find(p => p.id !== effectiveJoueurId && !loggedIds.has(p.id))
      if (next) setJoueurId(next.id)
    } else {
      onClose()
    }
  }

  return (
    <div className="stack">
      <div className="row-between">
        <div>
          <strong style={{ fontSize: 15 }}>Indice de Hooper (1–7)</strong>
          <div className="small muted">
            1 = Optimal → 7 = Très dégradé · alerte dès total ≥ 18 ou item ≥ 6
          </div>
        </div>
        <Ring
          value={evalRes.total / 28}
          size={52}
          stroke={5}
          color={
            evalRes.tone === 'bad'
              ? 'var(--bad)'
              : evalRes.tone === 'warn'
              ? 'var(--warn)'
              : 'var(--ok)'
          }
        >
          <span className="num">{evalRes.total}</span>
        </Ring>
      </div>

      {evalRes.isAlert && (
        <div
          className="info-banner"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)', fontWeight: 600 }}
        >
          <Icon name="alert" size={16} />
          <span>
            <strong>Alerte Hooper :</strong> {evalRes.reason} — adapter la séance et croiser avec l’ACWR.
          </span>
        </div>
      )}

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="qc-hp-plr">Athlète *</label>
          <select
            id="qc-hp-plr"
            className="select"
            value={effectiveJoueurId}
            onChange={e => setJoueurId(e.target.value)}
          >
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {loggedIds.has(p.id) ? '✓ ' : ''}
                {p.nomComplet} · {p.poste}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="qc-hp-date">Date</label>
          <input
            id="qc-hp-date"
            type="date"
            className="input"
            value={date}
            onChange={e => setDate(e.target.value)}
          />
        </div>
      </div>

      <div className="stack" style={{ gap: 10 }}>
        {HOOPER_LABELS.map(item => (
          <div key={item.key} className="card-elev stack" style={{ gap: 8 }}>
            <div className="row-between">
              <strong>
                {item.label}{' '}
                <span
                  className={`pill ${vals[item.key] >= 6 ? 'bad' : 'muted'} num`}
                  style={{ marginLeft: 4, fontSize: 11 }}
                >
                  {vals[item.key]}/7
                </span>
              </strong>
              <span className="small muted">
                {item.minText} → {item.maxText}
              </span>
            </div>
            <div className="scale-row">
              {[1, 2, 3, 4, 5, 6, 7].map(n => (
                <button
                  key={n}
                  type="button"
                  className={`scale-btn ${n >= 6 ? 'danger' : ''}`}
                  aria-pressed={vals[item.key] === n}
                  onClick={() => setVals(cur => ({ ...cur, [item.key]: n }))}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="field">
        <label htmlFor="qc-hp-note">Note facultative</label>
        <input
          id="qc-hp-note"
          className="input"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Sommeil court, raideur musculaire, fatigue pro…"
        />
      </div>

      <div className="row-between">
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            onClose()
            goToLoad('hooper')
          }}
        >
          Ouvrir Wellness →
        </button>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn sm"
            disabled={!effectiveJoueurId}
            onClick={() => handleSave(true)}
          >
            Enregistrer & suivant
          </button>
          <button
            type="button"
            className="btn sm primary"
            disabled={!effectiveJoueurId}
            onClick={() => handleSave(false)}
          >
            <Icon name="check" size={15} />
            Enregistrer ({evalRes.total}/28)
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- 4. Formulaire rapide Cartons (Bleu FFR Commotion temps réel, Jaune, Rouge) ---------- */

type CardKind = 'bleu' | 'jaune' | 'rouge'

function QuickCartonsForm({ onClose }: { onClose: () => void }) {
  const { players, concussions, disciplineCards, teamScope } = useApp()
  const pool = useMemo(
    () => scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamScope]
  )

  const [kind, setKind] = useState<CardKind>('bleu')
  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const selectedPlayer = pool.find(p => p.id === effectiveJoueurId)

  // États Carton Bleu FFR (protocole commotion temps réel)
  const [dateIncident, setDateIncident] = useState(todayIso())
  const [trancheAge, setTrancheAge] = useState<TrancheAgeFFR>('adulte_19_plus')
  const [recidiveNumero, setRecidiveNumero] = useState(1)
  const [cbNote, setCbNote] = useState('')

  const ageInfo = inferTrancheAgeFFR(selectedPlayer?.dateNaissance, dateIncident)

  useEffect(() => {
    setTrancheAge(ageInfo.trancheAge)
    if (effectiveJoueurId && dateIncident) {
      setRecidiveNumero(suggestedRecidiveNumero(effectiveJoueurId, dateIncident, concussions))
    }
  }, [effectiveJoueurId, dateIncident, ageInfo.trancheAge, concussions])

  const previewDates = computeConcussionThresholds(dateIncident, trancheAge, recidiveNumero)
  const trancheCfg = PROTOCOLE_CARTON_BLEU.tranchesAge[trancheAge]

  // États Cartons Jaune / Rouge
  const [equipeId, setEquipeId] = useState<TeamId>(
    selectedPlayer?.equipePrincipaleId ?? (teamScope === 'all' ? 'team-f3' : teamScope)
  )
  const [dateMatch, setDateMatch] = useState(todayIso())
  const [adversaire, setAdversaire] = useState('')
  const [minute, setMinute] = useState('')
  const [motif, setMotif] = useState<string>(MOTIFS_CARTON_JAUNE[0])
  const [customMotif, setCustomMotif] = useState('')
  const [statut, setStatut] = useState<StatutCartonDiscipline>('Enregistré')
  const [matchsSuspension, setMatchsSuspension] = useState('')
  const [dateFinSuspension, setDateFinSuspension] = useState('')
  const [discNote, setDiscNote] = useState('')

  useEffect(() => {
    if (selectedPlayer) {
      setEquipeId(
        teamScope !== 'all' && selectedPlayer.equipeIds.includes(teamScope)
          ? teamScope
          : selectedPlayer.equipePrincipaleId
      )
    }
  }, [selectedPlayer, teamScope])

  const switchKind = (next: CardKind) => {
    setKind(next)
    if (next === 'jaune') {
      setMotif(MOTIFS_CARTON_JAUNE[0])
      setStatut('Enregistré')
    } else if (next === 'rouge') {
      setMotif(MOTIFS_CARTON_ROUGE[0])
      setStatut('En commission')
    }
  }

  const playerYellows = useMemo(
    () =>
      disciplineCards.filter(c => c.joueurId === effectiveJoueurId && c.couleur === 'jaune').length,
    [disciplineCards, effectiveJoueurId]
  )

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

  const motifOptions = kind === 'rouge' ? MOTIFS_CARTON_ROUGE : MOTIFS_CARTON_JAUNE
  const finalMotif = motif === 'Autre' ? customMotif.trim() || 'Autre' : motif

  return (
    <div className="stack">
      {/* Sélecteur de type de carton */}
      <div className="card-kind-grid" role="tablist" aria-label="Type de carton">
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'bleu'}
          className="card-kind-btn bleu"
          onClick={() => switchKind('bleu')}
        >
          <span className="card-swatch bleu" aria-hidden="true" />
          <strong>Carton Bleu FFR</strong>
          <small>Commotion temps réel</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'jaune'}
          className="card-kind-btn jaune"
          onClick={() => switchKind('jaune')}
        >
          <span className="card-swatch jaune" aria-hidden="true" />
          <strong>Carton Jaune</strong>
          <small>Exclusion 10 min</small>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'rouge'}
          className="card-kind-btn rouge"
          onClick={() => switchKind('rouge')}
        >
          <span className="card-swatch rouge" aria-hidden="true" />
          <strong>Carton Rouge</strong>
          <small>Expulsion / commission</small>
        </button>
      </div>

      {kind === 'bleu' ? (
        <div className="stack">
          <div
            className="info-banner"
            style={{ background: 'var(--blue-soft)', color: 'var(--blue-ink)' }}
          >
            <Icon name="shield" size={16} />
            <span>
              Protocole FFR {PROTOCOLE_CARTON_BLEU.saison} actif en temps réel : verrouille
              immédiatement le joueur en <strong>Indisponible — Carton Bleu</strong> sur le
              Tableau de bord, l’Effectif et la Feuille de match.
            </span>
          </div>

          <div className="form-grid cols-2">
            <div className="field">
              <label htmlFor="qc-cb-plr">Athlète *</label>
              <select
                id="qc-cb-plr"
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
              <label htmlFor="qc-cb-date">Date de l’incident *</label>
              <input
                id="qc-cb-date"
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
                  ? `Déduite automatiquement (${ageInfo.age} ans au ${fmtDateShort(dateIncident)}).`
                  : 'Date de naissance absente : ≥ 19 ans par défaut.'}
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
                <strong>Avis neurologue obligatoire</strong> — Arrêt J+90 à J+180 exigé avant levée
                du blocage.
              </span>
            </div>
          )}

          <div className="card-elev small">
            <strong>Dates seuils calculées en temps réel</strong>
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
                • Retour match (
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
            <label htmlFor="qc-cb-note">Observations initiales</label>
            <textarea
              id="qc-cb-note"
              className="textarea"
              style={{ minHeight: 68 }}
              value={cbNote}
              onChange={e => setCbNote(e.target.value)}
              placeholder="Circonstances du choc, symptômes observés…"
            />
          </div>

          <div className="row-between">
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                onClose()
                goToMedical('cartons')
              }}
            >
              Voir les Cartons →
            </button>
            <button
              type="button"
              className="btn sm"
              style={{ background: 'var(--blue)', color: '#FFFFFF' }}
              disabled={!effectiveJoueurId || !dateIncident}
              onClick={() => {
                declareConcussion({
                  joueurId: effectiveJoueurId,
                  dateIncident,
                  trancheAge,
                  recidiveNumero,
                  note: cbNote.trim()
                })
                onClose()
                goToMedical('cartons')
              }}
            >
              <Icon name="shield" size={15} />
              Déclarer & ouvrir le protocole
            </button>
          </div>
        </div>
      ) : (
        <div className="stack">
          {kind === 'jaune' && playerYellows >= 2 && (
            <div
              className="info-banner"
              role="alert"
              style={{ background: 'var(--warn-soft)', color: 'var(--warn-ink)', fontWeight: 600 }}
            >
              <Icon name="alert" size={16} />
              <span>
                <strong>Cumul cartons jaunes :</strong> ce joueur compte déjà {playerYellows}{' '}
                carton{playerYellows > 1 ? 's' : ''} jaune{playerYellows > 1 ? 's' : ''} sur la
                saison (seuil 3 jaunes = suspension FFR à vérifier).
              </span>
            </div>
          )}

          <div className="form-grid cols-2">
            <div className="field">
              <label htmlFor="qc-dc-plr">Athlète *</label>
              <select
                id="qc-dc-plr"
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
            </div>
            <div className="field">
              <label htmlFor="qc-dc-eq">Équipe</label>
              <select
                id="qc-dc-eq"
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
              <label htmlFor="qc-dc-date">Date du match *</label>
              <input
                id="qc-dc-date"
                type="date"
                className="input"
                value={dateMatch}
                onChange={e => setDateMatch(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="qc-dc-adv">Adversaire *</label>
              <input
                id="qc-dc-adv"
                className="input"
                list="spr-adversaires-list"
                placeholder="ex. RC Puilboreau…"
                value={adversaire}
                onChange={e => setAdversaire(e.target.value)}
              />
              <datalist id="spr-adversaires-list">
                {adversariesF3.map(a => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="qc-dc-min">Minute</label>
              <input
                id="qc-dc-min"
                type="number"
                min={1}
                max={95}
                className="input num"
                placeholder="ex. 52"
                value={minute}
                onChange={e => setMinute(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="qc-dc-motif">Motif arbitral</label>
            <select
              id="qc-dc-motif"
              className="select"
              value={motif}
              onChange={e => setMotif(e.target.value)}
            >
              {motifOptions.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            {motif === 'Autre' && (
              <input
                className="input"
                placeholder="Préciser le motif…"
                value={customMotif}
                onChange={e => setCustomMotif(e.target.value)}
              />
            )}
          </div>

          <div className="form-grid cols-3">
            <div className="field">
              <label htmlFor="qc-dc-st">Statut discipline</label>
              <select
                id="qc-dc-st"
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
              <label htmlFor="qc-dc-susp">Matchs de suspension</label>
              <input
                id="qc-dc-susp"
                type="number"
                min={0}
                max={30}
                className="input num"
                placeholder={kind === 'rouge' ? 'ex. 2' : '0'}
                value={matchsSuspension}
                onChange={e => setMatchsSuspension(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="qc-dc-fin">Fin de suspension</label>
              <input
                id="qc-dc-fin"
                type="date"
                className="input"
                value={dateFinSuspension}
                onChange={e => setDateFinSuspension(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="qc-dc-note">Note / rapport arbitre</label>
            <textarea
              id="qc-dc-note"
              className="textarea"
              style={{ minHeight: 68 }}
              value={discNote}
              onChange={e => setDiscNote(e.target.value)}
              placeholder="Contexte de la faute, convocation commission, remarques…"
            />
          </div>

          <div className="row-between">
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                onClose()
                goToMedical('cartons')
              }}
            >
              Voir les Cartons →
            </button>
            <button
              type="button"
              className="btn sm"
              style={{
                background: kind === 'rouge' ? 'var(--bad)' : 'var(--warn)',
                color: kind === 'rouge' ? '#FFFFFF' : '#0B0C0E'
              }}
              disabled={!effectiveJoueurId || !dateMatch || !adversaire.trim()}
              onClick={() => {
                addDisciplineCard({
                  joueurId: effectiveJoueurId,
                  equipeId,
                  couleur: kind,
                  dateMatch,
                  adversaire: adversaire.trim(),
                  minute: minute ? Number(minute) : null,
                  motif: finalMotif,
                  statut,
                  matchsSuspension: matchsSuspension ? Number(matchsSuspension) : null,
                  dateFinSuspension: dateFinSuspension || null,
                  note: discNote.trim()
                })
                onClose()
                goToMedical('cartons')
              }}
            >
              <Icon name="check" size={15} />
              Enregistrer le Carton {kind === 'rouge' ? 'Rouge' : 'Jaune'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- 5. Formulaire rapide Blessure & Réathlétisation ---------- */

function QuickInjuryForm({ onClose }: { onClose: () => void }) {
  const { players, teamScope } = useApp()
  const pool = useMemo(
    () => scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, teamScope]
  )

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [tissu, setTissu] = useState<string>(TISSUS_RUGBY[0])
  const [zone, setZone] = useState<string>(ZONES_PAR_TISSU[TISSUS_RUGBY[0]][0] ?? '')
  const [customZone, setCustomZone] = useState(false)
  const [cote, setCote] = useState('Droite')
  const [grade, setGrade] = useState('1')
  const [type, setType] = useState('')
  const [gravite, setGravite] = useState<GraviteBlessure>('Modérée')
  const [contexte, setContexte] = useState<ContexteBlessure>('Match')
  const [phase, setPhase] = useState<PhaseBlessure>('Blessure')
  const [statut, setStatut] = useState<StatutBlessure>('Indisponible')
  const [dateDebut, setDateDebut] = useState(todayIso())
  const [dateRetour, setDateRetour] = useState('')
  const [douleurEva, setDouleurEva] = useState<string>('4')
  const [referentMedical, setReferentMedical] = useState(PROTOCOLE_CARTON_BLEU.referentMedical)
  const [reathleEtapes, setReathleEtapes] = useState<string[]>([])
  const [note, setNote] = useState('')

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const zones = ZONES_PAR_TISSU[tissu] ?? []

  const toggleEtape = (id: string) => {
    setReathleEtapes(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))
  }

  return (
    <div className="stack">
      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="qc-inj-plr">Athlète *</label>
          <select
            id="qc-inj-plr"
            className="select"
            value={effectiveJoueurId}
            onChange={e => setJoueurId(e.target.value)}
          >
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {p.nomComplet} ({p.poste} · {TEAM_SHORT[p.equipePrincipaleId]})
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="qc-inj-ctx">Contexte</label>
          <select
            id="qc-inj-ctx"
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
                setCustomZone(false)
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
              aria-pressed={!customZone && zone === z}
              onClick={() => {
                setCustomZone(false)
                setZone(z)
              }}
            >
              {z}
            </button>
          ))}
          <button
            type="button"
            className="chip"
            aria-pressed={customZone}
            onClick={() => {
              setCustomZone(true)
              if (zones.includes(zone)) setZone('')
            }}
          >
            Autre…
          </button>
        </div>
        {customZone && (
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
          <label htmlFor="qc-inj-grav">Gravité</label>
          <select
            id="qc-inj-grav"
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
          <label htmlFor="qc-inj-type">Diagnostic / Type *</label>
          <input
            id="qc-inj-type"
            className="input"
            placeholder="ex. Entorse LLE, Lésion ischio grade 2…"
            value={type}
            onChange={e => setType(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qc-inj-ref">Référent médical</label>
          <input
            id="qc-inj-ref"
            className="input"
            value={referentMedical}
            onChange={e => setReferentMedical(e.target.value)}
          />
        </div>
      </div>

      <div className="form-grid cols-3">
        <div className="field">
          <label htmlFor="qc-inj-deb">Date début</label>
          <input
            id="qc-inj-deb"
            type="date"
            className="input"
            value={dateDebut}
            onChange={e => setDateDebut(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qc-inj-ret">Retour estimé</label>
          <input
            id="qc-inj-ret"
            type="date"
            className="input"
            value={dateRetour}
            onChange={e => setDateRetour(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qc-inj-eva">Douleur EVA (0–10)</label>
          <input
            id="qc-inj-eva"
            type="number"
            min={0}
            max={10}
            className="input num"
            value={douleurEva}
            onChange={e => setDouleurEva(e.target.value)}
          />
        </div>
      </div>

      <div className="form-grid cols-2">
        <div className="field">
          <span className="field-label">Phase initiale</span>
          <div className="chip-group">
            {PHASES_BLESSURE.filter(ph => ph !== 'Clôturée').map(ph => (
              <button
                key={ph}
                type="button"
                className="chip"
                aria-pressed={phase === ph}
                onClick={() => {
                  setPhase(ph)
                  if (ph === 'Reprise') setStatut('Reprise aménagée')
                }}
              >
                {ph}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="qc-inj-st">Statut effectif</label>
          <select
            id="qc-inj-st"
            className="select"
            value={statut}
            onChange={e => setStatut(e.target.value as StatutBlessure)}
          >
            <option value="Indisponible">Indisponible</option>
            <option value="Reprise aménagée">Reprise aménagée</option>
          </select>
        </div>
      </div>

      <div className="card-elev stack" style={{ gap: 8 }}>
        <span className="small muted" style={{ fontWeight: 600 }}>
          Critères de réathlétisation déjà acquis (facultatif)
        </span>
        <div className="reathle-check-grid">
          {REATHLE_CRITERES.map(c => (
            <label key={c.id} className="reathle-check small">
              <input
                type="checkbox"
                checked={reathleEtapes.includes(c.id)}
                onChange={() => toggleEtape(c.id)}
              />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="qc-inj-note">Note clinique / protocole réathlé</label>
        <textarea
          id="qc-inj-note"
          className="textarea"
          style={{ minHeight: 68 }}
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Consignes kiné, reprise course, restrictions contact…"
        />
      </div>

      <div className="row-between">
        <button
          type="button"
          className="btn sm ghost"
          onClick={() => {
            onClose()
            goToMedical('injuries')
          }}
        >
          Ouvrir Blessés & Réathlé →
        </button>
        <button
          type="button"
          className="btn sm primary"
          disabled={!effectiveJoueurId || !zone.trim() || !type.trim()}
          onClick={() => {
            declareInjury({
              joueurId: effectiveJoueurId,
              tissu,
              zoneAnatomique: zone.trim(),
              cote,
              grade,
              type: type.trim(),
              gravite,
              contexte,
              phase,
              dateDebut,
              dateRetourEstimee: dateRetour || null,
              statut,
              referentMedical: referentMedical.trim() || PROTOCOLE_CARTON_BLEU.referentMedical,
              note: note.trim(),
              reathleEtapes,
              douleurEvaInitiale: douleurEva !== '' ? Number(douleurEva) : null
            })
            onClose()
            goToMedical('injuries')
          }}
        >
          <Icon name="check" size={15} />
          Enregistrer & lancer le suivi
        </button>
      </div>
    </div>
  )
}
