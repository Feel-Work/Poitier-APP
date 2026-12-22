// Modale Ajout manuel joueur + Import CSV Oval-e (prévisualisation + détection doublons)

import { useEffect, useRef, useState } from 'react'
import { POSTES_RUGBY, TEAM_SHORT } from '../constants'
import { isDemoMode } from '../demo/demoConfig'
import { emitTourAction } from '../demo/tourEvents'
import { getDemoRecruitPrefill } from '../demo/tourSteps'
import { downloadCsv, parseOvaleCsv, type OvalePreviewRow } from '../lib/csvOvale'
import { EQUIPES_SEED } from '../lib/seed'
import {
  addPlayerManual,
  importOvaleRows,
  setDemoCreatedPlayer,
  useApp,
  type DemoPlayerPrefill
} from '../store'
import type { Genre, LigneRugby, StatutMedicalBase, TeamId } from '../types'
import { Icon, Seg, Sheet } from './ui'

export default function AddPlayerModal({
  initialMode = 'manual',
  prefill = null,
  isTourActive = false,
  onClose
}: {
  initialMode?: 'manual' | 'csv'
  prefill?: DemoPlayerPrefill | null
  isTourActive?: boolean
  onClose: () => void
}) {
  const { players } = useApp()
  const [mode, setMode] = useState<'manual' | 'csv'>(initialMode)

  // Ajout manuel
  const [prenom, setPrenom] = useState(prefill?.prenom ?? '')
  const [nom, setNom] = useState(prefill?.nom ?? '')
  const [genre, setGenre] = useState<Genre>(prefill?.genre ?? 'M')
  const [equipeIds, setEquipeIds] = useState<TeamId[]>(prefill?.equipeIds ?? ['team-f3'])
  const [poste, setPoste] = useState(prefill?.poste ?? POSTES_RUGBY[0].poste)
  const [ligne, setLigne] = useState<LigneRugby>(prefill?.ligne ?? 'Avant')
  const [statutMedicalBase, setStatutMedicalBase] = useState<StatutMedicalBase>(
    prefill?.statutMedicalBase ?? 'Apte'
  )
  const [dateNaissance, setDateNaissance] = useState(
    prefill?.dateNaissance ?? (isDemoMode ? '2002-05-14' : '')
  )
  const [numeroLicence, setNumeroLicence] = useState('')
  const [nationaliteLibelle, setNationaliteLibelle] = useState('France')
  const [nationaliteCode, setNationaliteCode] = useState('FR')
  const [tailleCm, setTailleCm] = useState(prefill?.tailleCm ?? '')
  const [poidsKg, setPoidsKg] = useState(prefill?.poidsKg ?? '')
  const [provenance, setProvenance] = useState(prefill?.provenance ?? '')
  const [recrue2026, setRecrue2026] = useState(prefill?.recrue2026 ?? false)

  const applyDemoPrefill = (source: DemoPlayerPrefill = getDemoRecruitPrefill()) => {
    setMode('manual')
    setPrenom(source.prenom)
    setNom(source.nom)
    setGenre(source.genre)
    setEquipeIds(source.equipeIds)
    setPoste(source.poste)
    setLigne(source.ligne)
    setStatutMedicalBase(source.statutMedicalBase)
    setDateNaissance(source.dateNaissance ?? '2002-05-14')
    setNationaliteLibelle('France')
    setNationaliteCode('FR')
    setTailleCm(source.tailleCm)
    setPoidsKg(source.poidsKg)
    setProvenance(source.provenance)
    setRecrue2026(source.recrue2026)
  }

  useEffect(() => {
    if (!prefill) return
    applyDemoPrefill(prefill)
  }, [prefill])

  // Import CSV Oval-e
  const [csvText, setCsvText] = useState('')
  const [preview, setPreview] = useState<OvalePreviewRow[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const toggleTeam = (id: TeamId) => {
    setEquipeIds(cur =>
      cur.includes(id) ? (cur.length > 1 ? cur.filter(x => x !== id) : cur) : [...cur, id]
    )
  }

  const handleManualSubmit = () => {
    if (!prenom.trim() || !nom.trim()) return
    const created = addPlayerManual({
      prenom,
      nom,
      genre,
      equipeIds,
      poste,
      ligne,
      statutMedicalBase,
      dateNaissance: dateNaissance || null,
      numeroLicence: numeroLicence.trim() || null,
      nationaliteCode: nationaliteCode.toUpperCase().slice(0, 2) || 'FR',
      nationaliteLibelle: nationaliteLibelle.trim() || 'France',
      tailleCm: tailleCm ? Number(tailleCm) : null,
      poidsKg: poidsKg ? Number(poidsKg) : null,
      provenance: provenance.trim() || null,
      recrue2026
    })
    if (isDemoMode && isTourActive) {
      setDemoCreatedPlayer(created)
      emitTourAction('player_created')
    }
    onClose()
  }

  const handleCsvChange = (text: string) => {
    setCsvText(text)
    setPreview(parseOvaleCsv(text, players))
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    const txt = await file.text()
    handleCsvChange(txt)
  }

  const downloadTemplate = () => {
    downloadCsv(
      'modele-import-ovale-spr.csv',
      ['Nom', 'Prénom', 'Équipe', 'Poste', 'Date naissance', 'Licence', 'Nationalité', 'Genre', 'Taille', 'Poids'],
      [
        ['Tarter', 'Jeremias', 'Fédérale 3', 'Pilier droit', '1997-03-25', '1997032500123', 'Argentine', 'M', '187', '120'],
        ['Dupont', 'Camille', 'Mandragores F2', 'Centre', '2001-05-14', '2001051400456', 'France', 'F', '169', '66']
      ]
    )
  }

  const selectedCount = preview.filter(r => r.selected).length
  const customPosteOption =
    poste && !POSTES_RUGBY.some(x => x.poste === poste) ? poste : null

  return (
    <Sheet
      title="Effectif · Ajout joueur & Import CSV Oval-e"
      subtitle={isDemoMode ? 'Mode Démo · historique 28 jours généré automatiquement' : 'Effectif club · Saison 2026-2027'}
      panelDataTour={mode === 'manual' ? 'squad-create-player' : undefined}
      onClose={onClose}
    >
      <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <Seg
          ariaLabel="Mode d'ajout"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'manual', label: 'Ajout manuel' },
            { value: 'csv', label: 'Import CSV Oval-e' }
          ]}
        />
        {isDemoMode && mode === 'manual' && (
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => applyDemoPrefill()}
          >
            <Icon name="bolt" size={14} />
            Pré-remplir la recrue démo
          </button>
        )}
      </div>

      {mode === 'manual' ? (
        <div className="stack">
          <div className="form-grid cols-2">
            <div className="field">
              <label htmlFor="ap-prenom">Prénom *</label>
              <input id="ap-prenom" className="input" value={prenom} onChange={e => setPrenom(e.target.value)} placeholder="ex. Lucas" />
            </div>
            <div className="field">
              <label htmlFor="ap-nom">Nom *</label>
              <input id="ap-nom" className="input" value={nom} onChange={e => setNom(e.target.value)} placeholder="ex. Martin" />
            </div>
          </div>

          <div className="form-grid cols-2">
            <div className="field">
              <span className="field-label">Genre</span>
              <div className="chip-group">
                {(['M', 'F'] as Genre[]).map(g => (
                  <button
                    key={g}
                    type="button"
                    className="chip"
                    aria-pressed={genre === g}
                    onClick={() => {
                      setGenre(g)
                      setEquipeIds([g === 'F' ? 'team-f2f' : 'team-f3'])
                    }}
                  >
                    {g === 'M' ? 'Masculin' : 'Féminin'}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="ap-poste">Poste</label>
              <select
                id="ap-poste"
                className="select"
                value={poste}
                onChange={e => {
                  const p = e.target.value
                  setPoste(p)
                  const found = POSTES_RUGBY.find(x => x.poste === p)
                  if (found) setLigne(found.ligne)
                }}
              >
                {customPosteOption && (
                  <option value={customPosteOption}>
                    {customPosteOption} ({ligne})
                  </option>
                )}
                {POSTES_RUGBY.map(x => (
                  <option key={x.poste} value={x.poste}>
                    {x.poste} ({x.ligne})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <span className="field-label">Équipes actives (multi-sélection passerelle)</span>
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

          <div className="field">
            <span className="field-label">Statut de disponibilité</span>
            <div className="chip-group">
              {(['Apte', 'Reprise aménagée', 'Indisponible'] as StatutMedicalBase[]).map(st => (
                <button
                  key={st}
                  type="button"
                  className="chip"
                  aria-pressed={statutMedicalBase === st}
                  onClick={() => setStatutMedicalBase(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid cols-3">
            <div className="field">
              <label htmlFor="ap-dob">Date de naissance</label>
              <input id="ap-dob" type="date" className="input" value={dateNaissance} onChange={e => setDateNaissance(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ap-lic">N° licence FFR (optionnel)</label>
              <input id="ap-lic" className="input mono" value={numeroLicence} onChange={e => setNumeroLicence(e.target.value)} placeholder="Oval-e (optionnel)" />
            </div>
            <div className="field">
              <label htmlFor="ap-nat">Nationalité</label>
              <div className="row">
                <input
                  id="ap-nat"
                  className="input"
                  value={nationaliteLibelle}
                  onChange={e => setNationaliteLibelle(e.target.value)}
                />
                <input
                  className="input mono"
                  style={{ width: 64 }}
                  value={nationaliteCode}
                  maxLength={2}
                  aria-label="Code pays"
                  onChange={e => setNationaliteCode(e.target.value.toUpperCase())}
                />
              </div>
            </div>
          </div>

          <div className="form-grid cols-3">
            <div className="field">
              <label htmlFor="ap-taille">Taille (cm)</label>
              <input id="ap-taille" type="number" className="input mono" value={tailleCm} onChange={e => setTailleCm(e.target.value)} placeholder="184" />
            </div>
            <div className="field">
              <label htmlFor="ap-poids">Poids (kg)</label>
              <input id="ap-poids" type="number" className="input mono" value={poidsKg} onChange={e => setPoidsKg(e.target.value)} placeholder="96" />
            </div>
            <div className="field">
              <label htmlFor="ap-prov">Provenance (optionnel)</label>
              <input id="ap-prov" className="input" value={provenance} onChange={e => setProvenance(e.target.value)} placeholder="Club / formation (optionnel)" />
            </div>
          </div>

          <div className="row-between" style={{ marginTop: 6 }}>
            <span className="small muted">* Seuls le prénom et le nom sont obligatoires.</span>
            <div className="row">
              <button type="button" className="btn ghost" onClick={onClose}>
                Annuler
              </button>
              <button
                type="button"
                className="btn accent"
                data-tour="add-player-submit"
                data-tour-id="add-player-submit"
                disabled={!prenom.trim() || !nom.trim()}
                onClick={handleManualSubmit}
              >
                <Icon name="check" size={16} />
                Ajouter à l’effectif
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="stack">
          <div className="info-banner">
            <Icon name="info" size={16} />
            <span>
              Importez un export CSV Oval-e pour compléter les dates de naissance, numéros de licence et nationalités des 67 fiches existantes, ou ajouter de nouveaux joueurs.
            </span>
          </div>

          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={15} />
              Choisir un fichier .csv
            </button>
            <button type="button" className="btn ghost" onClick={downloadTemplate}>
              <Icon name="download" size={15} />
              Modèle CSV Oval-e
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,text/csv"
              hidden
              onChange={e => void handleFile(e.target.files?.[0])}
            />
          </div>

          <div className="field">
            <label htmlFor="csv-paste">Ou coller directement les lignes CSV (séparateur ; , ou tabulation)</label>
            <textarea
              id="csv-paste"
              className="textarea mono"
              style={{ fontSize: 12 }}
              placeholder="Nom;Prénom;Équipe;Poste;Date naissance;Licence;Nationalité"
              value={csvText}
              onChange={e => handleCsvChange(e.target.value)}
            />
          </div>

          {preview.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 32 }}>OK</th>
                    <th>Athlète</th>
                    <th>Équipe(s)</th>
                    <th>Licence / Naiss.</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, idx) => (
                    <tr key={`${row.nom}-${row.prenom}-${idx}`}>
                      <td>
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={e => {
                            const checked = e.target.checked
                            setPreview(list => list.map((r, i) => (i === idx ? { ...r, selected: checked } : r)))
                          }}
                        />
                      </td>
                      <td>
                        <strong>
                          {row.prenom} {row.nom}
                        </strong>
                        <div className="small muted">{row.poste}</div>
                      </td>
                      <td className="small">{row.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}</td>
                      <td className="small mono">
                        {row.numeroLicence || '—'} · {row.dateNaissance || '—'}
                      </td>
                      <td>
                        <span className={`pill ${row.action === 'enrich' ? 'blue' : 'ok'}`}>
                          {row.action === 'enrich' ? 'Enrichir fiche' : 'Créer joueur'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn ghost" onClick={onClose}>
              Annuler
            </button>
            <button
              type="button"
              className="btn accent"
              disabled={selectedCount === 0}
              onClick={() => {
                importOvaleRows(preview)
                onClose()
              }}
            >
              <Icon name="check" size={16} />
              Importer {selectedCount} ligne(s)
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
