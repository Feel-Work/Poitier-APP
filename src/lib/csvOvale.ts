// Import CSV Oval-e (FFR) avec prévisualisation, détection des doublons et enrichissement,
// + Exports CSV UTF-8 BOM propres (aucun Google Sheets).

import type { Genre, LigneRugby, Player, TeamId, TestResult } from '../types'
import { TEAM_SHORT } from '../constants'

function normKey(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export interface OvalePreviewRow {
  prenom: string
  nom: string
  genre: Genre
  equipeIds: TeamId[]
  poste: string
  ligne: LigneRugby
  dateNaissance: string | null
  numeroLicence: string | null
  nationaliteCode: string
  nationaliteLibelle: string
  tailleCm: number | null
  poidsKg: number | null
  existingMatch: Player | null
  action: 'create' | 'enrich'
  selected: boolean
}

function detectTeamIds(raw: string, genre: Genre): TeamId[] {
  const n = normKey(raw)
  const out = new Set<TeamId>()
  if (/f3|federale 3|senior.*1|equipe 1|premiere/.test(n)) out.add('team-f3')
  if (/exb|excellence b|reserve|senior.*b|equipe b/.test(n)) out.add('team-exb')
  if (/f2|mandragore|federale 2/.test(n)) out.add('team-f2f')
  if (/a x|reg.*x|feminine.*x|developpement/.test(n)) out.add('team-fregx')
  if (!out.size) {
    out.add(genre === 'F' ? 'team-f2f' : 'team-f3')
  }
  return [...out]
}

function detectLigne(poste: string): LigneRugby {
  const n = normKey(poste)
  if (/pilier|talonneur|ligne|avant|flanker|numero 8|n 8/.test(n)) return 'Avant'
  return 'Trois-quarts'
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const fr = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (fr) {
    return `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}`
  }
  return null
}

function parseCsvLine(line: string, sep: string): string[] {
  const res: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === sep && !inQuotes) {
      res.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  res.push(cur.trim())
  return res
}

export function parseOvaleCsv(text: string, existingPlayers: Player[]): OvalePreviewRow[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
  if (!lines.length) return []

  const first = lines[0]
  const sep = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ','
  const firstCols = parseCsvLine(first, sep).map(normKey)

  const hasHeader = firstCols.some(c =>
    /^(nom|prenom|licence|equipe|categorie|poste|naissance|date)/.test(c)
  )

  const colIdx = (patterns: RegExp[], fallback: number): number => {
    if (!hasHeader) return fallback
    const i = firstCols.findIndex(h => patterns.some(rx => rx.test(h)))
    return i >= 0 ? i : -1
  }

  const iNom = colIdx([/^nom$/, /nom de famille/, /patronyme/], 0)
  const iPrenom = colIdx([/^prenom/, /first/], 1)
  const iEquipe = colIdx([/equipe/, /categorie/, /groupe/, /team/], 2)
  const iPoste = colIdx([/poste/, /position/], 3)
  const iDob = colIdx([/naissance/, /dob/, /date.*naiss/], 4)
  const iLic = colIdx([/licence/, /id.*ffr/, /numero/], 5)
  const iNat = colIdx([/nationalite/, /pays/, /nat/], 6)
  const iGenre = colIdx([/genre/, /sexe/, /civilite/], -1)
  const iTaille = colIdx([/taille/], -1)
  const iPoids = colIdx([/poids/], -1)

  const dataLines = hasHeader ? lines.slice(1) : lines
  const rows: OvalePreviewRow[] = []

  for (const line of dataLines) {
    const c = parseCsvLine(line, sep)
    const nom = (iNom >= 0 ? c[iNom] : '')?.trim() ?? ''
    const prenom = (iPrenom >= 0 ? c[iPrenom] : '')?.trim() ?? ''
    if (!nom || !prenom) continue

    const rawGenre = (iGenre >= 0 ? c[iGenre] : '')?.trim().toUpperCase() ?? ''
    const rawEquipe = (iEquipe >= 0 ? c[iEquipe] : '') ?? ''
    const genre: Genre =
      rawGenre.startsWith('F') || rawGenre.includes('MME') || /mandragore|feminine|f2|a x/i.test(rawEquipe)
        ? 'F'
        : 'M'

    const equipeIds = detectTeamIds(rawEquipe, genre)
    const poste = (iPoste >= 0 ? c[iPoste] : '')?.trim() || 'Centre'
    const ligne = detectLigne(poste)
    const dateNaissance = normalizeDate(iDob >= 0 ? c[iDob] ?? '' : '')
    const numeroLicence = (iLic >= 0 ? c[iLic] : '')?.trim() || null
    const rawNat = (iNat >= 0 ? c[iNat] : '')?.trim() || 'France'
    const nationaliteCode = rawNat.length === 2 ? rawNat.toUpperCase() : rawNat.slice(0, 2).toUpperCase() || 'FR'

    const tailleRaw = iTaille >= 0 ? Number((c[iTaille] ?? '').replace(',', '.')) : NaN
    const poidsRaw = iPoids >= 0 ? Number((c[iPoids] ?? '').replace(',', '.')) : NaN

    const key = `${normKey(prenom)} ${normKey(nom)}`
    const existingMatch =
      existingPlayers.find(
        p => `${normKey(p.prenom)} ${normKey(p.nom)}` === key || normKey(p.nomComplet) === key
      ) ?? null

    rows.push({
      prenom,
      nom,
      genre,
      equipeIds,
      poste,
      ligne,
      dateNaissance,
      numeroLicence,
      nationaliteCode,
      nationaliteLibelle: rawNat.length === 2 ? rawNat.toUpperCase() : rawNat,
      tailleCm: Number.isFinite(tailleRaw) && tailleRaw > 120 ? Math.round(tailleRaw) : null,
      poidsKg: Number.isFinite(poidsRaw) && poidsRaw > 35 ? Math.round(poidsRaw) : null,
      existingMatch,
      action: existingMatch ? 'enrich' : 'create',
      selected: true
    })
  }

  return rows
}

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val)
  if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const content =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(';'), ...rows.map(r => r.map(escapeCsvCell).join(';'))].join('\r\n')
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportSquadCsv(players: Player[]) {
  const headers = [
    'Prénom',
    'Nom',
    'Genre',
    'Équipes',
    'Passerelle',
    'Ligne',
    'Poste',
    'Date naissance',
    'Licence FFR',
    'Nationalité',
    'Taille (cm)',
    'Poids (kg)',
    'Statut base'
  ]
  const rows = players.map(p => [
    p.prenom,
    p.nom,
    p.genre,
    p.equipeIds.map(id => TEAM_SHORT[id]).join(' / '),
    p.equipeIds.length > 1 ? 'Oui' : 'Non',
    p.ligne,
    p.poste,
    p.dateNaissance ?? '',
    p.numeroLicence ?? '',
    p.nationalite.libelle,
    p.anthropometrie.tailleCm ?? '',
    p.anthropometrie.poidsKg ?? '',
    p.statutMedicalBase
  ])
  downloadCsv('spr-effectif-2026-2027.csv', headers, rows)
}

export function exportTestsCsv(results: TestResult[], players: Player[], campaignName: string) {
  const byId = new Map(players.map(p => [p.id, p]))
  const headers = [
    'Campagne',
    'Date',
    'Joueur',
    'Ligne',
    'Bronco (mm:ss)',
    'MAS Bronco (km/h)',
    '30-15 IFT (km/h)',
    'Yo-Yo IR1 (m)',
    'Yo-Yo Palier',
    '10 m (s)',
    '20 m (s)',
    '40 m (s)',
    'Momentum 10m (kg.m/s)',
    '505 G (s)',
    '505 D (s)',
    '505 Asym (%)',
    'Broad Jump (cm)',
    'Source'
  ]
  const rows = results.map(r => {
    const p = byId.get(r.joueurId)
    return [
      campaignName,
      r.date,
      p?.nomComplet ?? r.joueurId,
      p?.ligne ?? '',
      r.mesures.bronco1200?.tempsFormate ?? '',
      r.mesures.bronco1200?.masKmhCalculee ?? '',
      r.mesures.ift30_15?.viftKmh ?? '',
      r.mesures.yoyoIr1?.distanceM ?? '',
      r.mesures.yoyoIr1?.palier ?? '',
      r.mesures.sprints?.t10mS ?? '',
      r.mesures.sprints?.t20mS ?? '',
      r.mesures.sprints?.t40mS ?? '',
      r.mesures.sprints?.sprintMomentum10mKgMs ?? '',
      r.mesures.test505?.gaucheS ?? '',
      r.mesures.test505?.droiteS ?? '',
      r.mesures.test505?.asymetriePct ?? '',
      r.mesures.broadJump?.distanceCm ?? '',
      r.isDemo ? 'DONNÉES DÉMO' : 'Terrain'
    ]
  })
  downloadCsv(`spr-tests-terrain-${campaignName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, headers, rows)
}
