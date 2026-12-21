// Grille de rectangles KPI cliquables — Stade Poitevin Rugby (2026-2027)
// Cliquer sur un rectangle déplie son descriptif, les seuils et la liste des joueurs concernés.

import { useState, type CSSProperties, type ReactNode } from 'react'
import { openPlayerSheet } from '../store'
import type { Player } from '../types'
import { Avatar, Icon } from './ui'

export interface KpiPlayerRow {
  player: Player
  sub?: ReactNode
  val?: ReactNode
  color?: string
}

export interface KpiDef {
  id: string
  k: string
  val: ReactNode
  s?: ReactNode
  color?: string
  title?: string
  desc?: ReactNode
  rows?: KpiPlayerRow[]
  empty?: string
  disabled?: boolean
}

export function KpiGrid({ items, className = '' }: { items: KpiDef[]; className?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const cur = items.find(x => x.id === open)

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className={`kpi-row ${className}`}>
        {items.map(x => (
          <button
            key={x.id}
            type="button"
            className={`kpi-tile kpi-btn${open === x.id ? ' on' : ''}`}
            style={{ ['--kc' as string]: x.color || 'var(--primary)' } as CSSProperties}
            disabled={x.disabled}
            aria-expanded={open === x.id}
            onClick={() => setOpen(o => (o === x.id ? null : x.id))}
          >
            <span className="k">{x.k}</span>
            <b className="num" style={x.color ? { color: x.color } : undefined}>
              {x.val}
            </b>
            {x.s !== undefined && <span className="s">{x.s}</span>}
          </button>
        ))}
      </div>

      {cur && <KpiPanel d={cur} onClose={() => setOpen(null)} />}
    </div>
  )
}

function KpiPanel({ d, onClose }: { d: KpiDef; onClose: () => void }) {
  const rows = d.rows
  return (
    <div
      className="kpi-info"
      style={{ ['--kc' as string]: d.color || 'var(--primary)' } as CSSProperties}
      role="region"
      aria-label={d.title || d.k}
    >
      <div className="kpi-info-head row-between">
        <strong>
          {d.title || d.k}
          {rows ? ` · ${rows.length}` : ''}
        </strong>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={onClose}
          aria-label="Fermer le descriptif"
        >
          <Icon name="close" size={14} />
        </button>
      </div>

      {d.desc && <div className="kpi-desc small muted">{d.desc}</div>}

      {rows && rows.length === 0 && (
        <div className="small muted">{d.empty ?? 'Aucun joueur dans cette catégorie.'}</div>
      )}

      {rows && rows.length > 0 && (
        <div className="kpi-info-list list-card" style={{ background: 'var(--surface-elevated)' }}>
          {rows.map(r => (
            <button
              key={r.player.id}
              type="button"
              className="li"
              onClick={() => openPlayerSheet(r.player.id)}
            >
              <Avatar player={r.player} size="sm" />
              <span className="li-main">
                <b>{r.player.nomComplet}</b>
                {r.sub && <span>{r.sub}</span>}
              </span>
              <span className="li-end">
                {r.val !== undefined && (
                  <span
                    className="num"
                    style={{
                      fontWeight: 700,
                      fontSize: 13.5,
                      color: r.color || 'var(--text-primary)'
                    }}
                  >
                    {r.val}
                  </span>
                )}
                <Icon name="chevr" size={14} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
