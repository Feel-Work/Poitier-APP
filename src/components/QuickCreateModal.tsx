// Menu « + » Créer & création rapide de séance — Stade Poitevin Rugby (2026-2027)
// Options unifiées sous « + Créer » : RPE (Données & Saisie), Séances, Wellness, Tests physiques et Médical (Blessures & Cartons).

import { useMemo, useState } from 'react'
import {
  SESSION_BLOCK_CATEGORIES,
  TERRAINS_SPR,
  todayIso,
  TYPES_SEANCE_SRPE
} from '../constants'
import { emitTourAction } from '../demo/tourEvents'
import { EQUIPES_SEED } from '../lib/seed'
import { uid } from '../lib/supabase'
import {
  goToMedical,
  goToRpe,
  openQuickCreate,
  saveTrainingSession,
  setTab,
  setTestsSubTab,
  useApp
} from '../store'
import type {
  SessionBlock,
  SessionBlockCategory,
  TabId,
  TeamId,
  TypeSeanceSrpe
} from '../types'
import { Icon, Seg, Sheet } from './ui'

export const CREATE_MENU_OPTIONS: {
  id: 'rpe' | 'seances' | 'tests' | 'medical'
  tab: TabId
  label: string
  shortDesc: string
  icon: string
  open: () => void
}[] = [
  {
    id: 'rpe',
    tab: 'rpe',
    label: 'RPE / Wellness',
    shortDesc: 'Données RPE (6 KPI, graphique + météo terrain), saisie sRPE & Indice de Hooper',
    icon: 'activity',
    open: () => goToRpe('donnees')
  },
  {
    id: 'seances',
    tab: 'seances',
    label: 'Séances',
    shortDesc: 'Planifier et suivre les séances terrain, physique terrain & récupération',
    icon: 'calendar',
    open: () => setTab('seances')
  },
  {
    id: 'tests',
    tab: 'tests',
    label: 'Tests physiques',
    shortDesc: 'Bronco 1 200 m, 30-15 IFT, Yo-Yo IR1, Sprints 10/20/40, 505 & Broad Jump',
    icon: 'timer',
    open: () => setTab('tests')
  },
  {
    id: 'medical',
    tab: 'medical',
    label: 'Médical',
    shortDesc: 'Blessures & réathlétisation, Carton Bleu FFR (commotion), Jaunes & Rouges',
    icon: 'medical',
    open: () => goToMedical('injuries')
  }
]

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

export default function QuickCreateModal() {
  const { quickCreateMode, tourNavTarget } = useApp()
  if (!quickCreateMode) return null

  const close = () => openQuickCreate(null)

  if (quickCreateMode === 'menu') {
    return (
      <Sheet
        title="Créer"
        subtitle="RPE / Wellness, Séances, Tests physiques & Médical"
        onClose={close}
      >
        <div className="qc-menu-list" data-tour="quick-create-menu">
          {CREATE_MENU_OPTIONS.map(opt => {
            const isTarget = tourNavTarget === opt.tab
            const isLocked = tourNavTarget !== null && !isTarget
            return (
              <button
                key={opt.id}
                type="button"
                className={`qc-menu-item${isTarget ? ' demo-tour-nav-target' : ''}`}
                data-tour={`nav-${opt.id}`}
                data-tour-id={`nav-${opt.id}`}
                data-tour-locked={isLocked ? 'Cliquez sur l’onglet mis en avant' : undefined}
                onClick={() => {
                  close()
                  if (opt.id === 'medical') {
                    goToMedical('injuries')
                    emitTourAction('nav_medical_clicked')
                  } else if (opt.id === 'rpe') {
                    goToRpe(tourNavTarget === 'rpe' ? 'saisie' : 'donnees')
                    emitTourAction('nav_rpe_clicked')
                  } else if (opt.id === 'seances') {
                    setTab('seances')
                    emitTourAction('nav_seances_clicked')
                  } else if (opt.id === 'tests') {
                    if (tourNavTarget === 'tests') setTestsSubTab('entry')
                    setTab('tests')
                    emitTourAction('nav_tests_clicked')
                  } else {
                    opt.open()
                  }
                }}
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
            )
          })}
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      title="Nouvelle séance"
      subtitle="Séance rugby terrain · blocs, durée & charge estimée"
      onClose={close}
    >
      <QuickSessionForm onClose={close} />
    </Sheet>
  )
}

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

      <div className="row" style={{ justifyContent: 'flex-end' }}>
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
            setTab('seances')
          }}
        >
          <Icon name="check" size={15} />
          Enregistrer la séance
        </button>
      </div>
    </div>
  )
}
