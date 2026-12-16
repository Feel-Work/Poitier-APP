// Menu global « Je travaille sur… » persistant :
// Un grand sélecteur propre en haut de vue qui filtre tout le club ou l'une des 4 équipes actives (many-to-many).

import { useEffect, useRef, useState } from 'react'
import { effectiveStatusOf } from '../lib/calc'
import { fmtRang } from '../lib/format'
import { EQUIPES_SEED } from '../lib/seed'
import { scopedPlayers, setTeamScope, useApp } from '../store'
import type { TeamScope } from '../types'
import { Icon } from './ui'

export default function ScopeBar() {
  const { players, injuries, concussions, teamScope } = useApp()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const statsOf = (scope: TeamScope) => {
    const list = scopedPlayers(players, scope)
    let apte = 0
    let amenage = 0
    let indispo = 0
    let cb = 0
    for (const p of list) {
      const st = effectiveStatusOf(p, injuries, concussions).statut
      if (st === 'Apte') apte++
      else if (st === 'Reprise aménagée') amenage++
      else if (st === 'Carton Bleu FFR') cb++
      else indispo++
    }
    return { total: list.length, apte, amenage, indispo, cb }
  }

  const currentEq = EQUIPES_SEED.find(e => e.id === teamScope)
  const currentLabel = currentEq ? currentEq.nomCourt : 'Tout le club'
  const currentStats = statsOf(teamScope)
  const passerellesCount = players.filter(p => !p.archived && p.equipeIds.length > 1).length

  const choices: { id: TeamScope; label: string; sub: string }[] = [
    {
      id: 'all',
      label: 'Tout le club',
      sub: `4 équipes actives · ${passerellesCount} passerelles`
    },
    ...EQUIPES_SEED.map(eq => ({
      id: eq.id as TeamScope,
      label: eq.nomCourt,
      sub: `${eq.competition} · ${fmtRang(eq.bilan.rang, eq.genre === 'F')} (${eq.bilan.points} pts)`
    }))
  ]

  return (
    <div className="hg-wrap" ref={wrapRef}>
      <button
        type="button"
        className="hg-pick"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >
        <span className="hg-pick-main">
          <span className="hg-pick-title">{currentLabel}</span>
          <span className="hg-pick-meta num">
            {currentStats.total} joueurs · {currentStats.apte} aptes
          </span>
        </span>
        <span className="hg-pick-bar" aria-hidden="true">
          {currentStats.apte > 0 && <i style={{ flex: currentStats.apte, background: 'var(--ok)' }} />}
          {currentStats.amenage > 0 && <i style={{ flex: currentStats.amenage, background: 'var(--warn)' }} />}
          {currentStats.indispo > 0 && <i style={{ flex: currentStats.indispo, background: 'var(--bad)' }} />}
          {currentStats.cb > 0 && <i style={{ flex: currentStats.cb, background: 'var(--blue)' }} />}
        </span>
        <Icon name={open ? 'chevu' : 'chevd'} size={16} />
      </button>

      {open && (
        <div className="hg-menu" role="menu" aria-label="Je travaille sur…">
          <span className="hg-menu-h">Je travaille sur…</span>
          {choices.map(ch => {
            const st = statsOf(ch.id)
            const active = teamScope === ch.id
            return (
              <button
                key={ch.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`hg-item${active ? ' on' : ''}`}
                onClick={() => {
                  setTeamScope(ch.id)
                  setOpen(false)
                }}
              >
                <i className="hg-radio" aria-hidden="true" />
                <span className="hg-item-txt">
                  <b>{ch.label}</b>
                  <small>{ch.sub}</small>
                </span>
                <span className="hg-item-right">
                  <span className="num">{st.total}</span>
                  <span className="hg-mini-bar" aria-hidden="true">
                    {st.apte > 0 && <i style={{ flex: st.apte, background: 'var(--ok)' }} />}
                    {st.amenage > 0 && <i style={{ flex: st.amenage, background: 'var(--warn)' }} />}
                    {st.indispo > 0 && <i style={{ flex: st.indispo, background: 'var(--bad)' }} />}
                    {st.cb > 0 && <i style={{ flex: st.cb, background: 'var(--blue)' }} />}
                  </span>
                </span>
              </button>
            )
          })}
          <div className="hg-menu-foot">
            Autres catégories prêtes via import CSV Oval-e
          </div>
        </div>
      )}
    </div>
  )
}
