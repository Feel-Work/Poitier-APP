// Exports PDF A4 — Stade Poitevin Rugby (Feuille de match / Compo & Bilan Tests Physiques terrain)
// Utilise jsPDF + jspdf-autotable avec la charte SPR (Noir/Blanc + micro-accent #D9232E).

import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { ConcussionRecord, InjuryRecord, MatchLineup, Player, TestResult } from '../types'
import { fmtDateShort, TEAM_SHORT } from '../constants'
import { effectiveStatusOf } from './calc'

const DARK: [number, number, number] = [11, 12, 14]
const ACCENT: [number, number, number] = [217, 35, 46]
const MUTED: [number, number, number] = [100, 110, 125]

function drawHeader(doc: jsPDF, title: string, subtitle: string, demoNotice?: string) {
  doc.setFillColor(...DARK)
  doc.rect(0, 0, 210, 26, 'F')
  doc.setFillColor(...ACCENT)
  doc.rect(0, 25, 210, 1.2, 'F')

  doc.setTextColor(248, 249, 250)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('STADE POITEVIN RUGBY · 2026-2027', 14, 11)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(`${title} — ${subtitle}`, 14, 18.5)

  if (demoNotice) {
    doc.setFontSize(8)
    doc.setTextColor(255, 210, 130)
    doc.text(demoNotice, 196, 11, { align: 'right' })
  }
}

export function exportLineupPdf(
  lineup: MatchLineup,
  players: Player[],
  injuries: InjuryRecord[],
  concussions: ConcussionRecord[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const byId = new Map(players.map(p => [p.id, p]))
  const teamLabel = TEAM_SHORT[lineup.equipeId]

  drawHeader(
    doc,
    `Feuille de match · ${teamLabel}`,
    `${lineup.lieu} vs ${lineup.adversaire} (${fmtDateShort(lineup.dateMatch)})`
  )

  const allSlots = [...lineup.titulaires, ...lineup.finisseurs]
  const rows = allSlots.map(slot => {
    const p = slot.joueurId ? byId.get(slot.joueurId) : undefined
    const eff = p ? effectiveStatusOf(p, injuries, concussions) : null
    const mins = slot.joueurId ? lineup.tempsDeJeu[slot.joueurId] ?? 0 : 0
    return [
      String(slot.numero),
      slot.poste,
      p ? p.nomComplet : '— Non assigné —',
      p ? p.poste : '—',
      eff ? `${eff.statut}${eff.isDemoStatus ? ' (Démo)' : ''}` : '—',
      mins > 0 ? `${mins} min` : '—'
    ]
  })

  autoTable(doc, {
    startY: 32,
    head: [['N°', 'Rôle', 'Joueur / Joueuse', 'Poste habituel', 'Statut médical', 'Temps de jeu']],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2, textColor: [20, 22, 28] },
    headStyles: { fillColor: DARK, textColor: [248, 249, 250], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 246, 248] },
    columnStyles: { 0: { halign: 'center', cellWidth: 11 }, 5: { halign: 'right', cellWidth: 22 } }
  })

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260
  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text(
    `Stade Paul-Rébeilleau · 53 Av. Jacques Cœur, 86000 Poitiers · Code FFR 4388V · ${lineup.notes || ''}`,
    14,
    Math.min(286, finalY + 9)
  )

  doc.save(`spr-compo-${lineup.equipeId}-${lineup.dateMatch ?? 'match'}.pdf`)
}

export function exportTestsPdf(results: TestResult[], players: Player[], campaignName: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const byId = new Map(players.map(p => [p.id, p]))
  const hasDemo = results.some(r => r.isDemo)

  drawHeader(
    doc,
    `Tests physiques terrain · ${campaignName}`,
    `${results.length} athlètes évalués (6 tests terrain uniquement)`,
    hasDemo ? 'CONTIENT DES DONNÉES DÉMO SIMULÉES' : undefined
  )

  const body = results.map(r => {
    const p = byId.get(r.joueurId)
    return [
      p?.nomComplet ?? r.joueurId,
      p?.ligne ?? '—',
      r.mesures.bronco1200?.tempsFormate ?? '—',
      r.mesures.bronco1200?.masKmhCalculee ? `${r.mesures.bronco1200.masKmhCalculee}` : '—',
      r.mesures.ift30_15?.viftKmh ? `${r.mesures.ift30_15.viftKmh}` : '—',
      r.mesures.yoyoIr1?.distanceM ? `${r.mesures.yoyoIr1.distanceM} m` : '—',
      r.mesures.sprints?.t10mS ? `${r.mesures.sprints.t10mS} s` : '—',
      r.mesures.sprints?.t40mS ? `${r.mesures.sprints.t40mS} s` : '—',
      r.mesures.test505?.asymetriePct !== null && r.mesures.test505?.asymetriePct !== undefined
        ? `${r.mesures.test505.asymetriePct} %`
        : '—',
      r.mesures.broadJump?.distanceCm ? `${r.mesures.broadJump.distanceCm} cm` : '—',
      r.isDemo ? 'DÉMO' : 'Terrain'
    ]
  })

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'Athlète',
        'Ligne',
        'Bronco',
        'MAS (km/h)',
        '30-15 IFT',
        'Yo-Yo IR1',
        '10 m',
        '40 m',
        '505 Asym.',
        'Broad Jump',
        'Type'
      ]
    ],
    body,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, textColor: [20, 22, 28] },
    headStyles: { fillColor: DARK, textColor: [248, 249, 250], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 246, 248] }
  })

  doc.save(`spr-tests-terrain-${campaignName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`)
}
