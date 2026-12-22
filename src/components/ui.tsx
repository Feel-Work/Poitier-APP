// Composants UI — Style noir & blanc sculpté SPR (zéro emoji système)

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { STATUT_TONE } from '../constants'
import { onCloseOverlays } from '../demo/tourEvents'
import { useApp } from '../store'
import type { Player, StatutEffectif } from '../types'

const PATHS: Record<string, string> = {
  home: 'M3.5 10.5 12 4l8.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5 M16 4.3a3.3 3.3 0 0 1 0 6.4 M18 14.8c2 .6 3.2 2.3 3.5 5.2',
  medical: 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z M7.5 12.5h2.5l1.5-2.5 2 4 1.5-1.5h2',
  shield: 'M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6z M9 12l2 2 4-4.5',
  timer: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z M12 9.5v4l2.5 1.5 M9.5 2.5h5',
  trophy: 'M7.5 4h9v5a4.5 4.5 0 0 1-9 0z M7.5 6H4v1.5A3.5 3.5 0 0 0 7.6 11 M16.5 6H20v1.5a3.5 3.5 0 0 1-3.6 3.5 M12 13.5V17 M8.5 20.5h7',
  activity: 'M3 12h4l2.5-6 4 12 2.5-6H21',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 2.5v2 M12 19.5v2 M4.6 4.6 6 6 M18 18l1.4 1.4 M2.5 12h2 M19.5 12h2 M4.6 19.4 6 18 M18 6l1.4-1.4',
  moon: 'M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z',
  plus: 'M12 5v14 M5 12h14',
  close: 'M6 6l12 12 M18 6 6 18',
  upload: 'M12 15V4 M7.5 8.5 12 4l4.5 4.5 M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15',
  download: 'M12 4v11 M7.5 10.5 12 15l4.5-4.5 M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15',
  file: 'M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z M14 3.5V8h4.5 M9 13h6 M9 16.5h4',
  check: 'M5 12.5 9.5 17 19 7.5',
  alert: 'M12 4 21 19.5H3z M12 10v4.5 M12 17.2v.01',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.8v.01',
  search: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20.5 20.5l-5-5',
  refresh: 'M21 4v5h-5 M3 20v-5h5 M4.6 9A8 8 0 0 1 18.2 6.2L21 9 M19.4 15A8 8 0 0 1 5.8 17.8L3 15',
  database: 'M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3Z M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5 M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3',
  lock: 'M7 10.5V8a5 5 0 0 1 10 0v2.5 M6 10.5h12a1 1 0 0 1 1 1V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7.5a1 1 0 0 1 1-1z M12 14.5v2.5',
  chevr: 'M9 5l7 7-7 7',
  chevl: 'M15 5l-7 7 7 7',
  chevd: 'M5 9l7 7 7-7',
  chevu: 'M5 15l7-7 7 7',
  calendar: 'M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z M8 4v3.5 M16 4v3.5 M4 10.5h16',
  card: 'M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z',
  heart: 'M12 20s-7.5-4.7-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10c0 5.3-7.5 10-7.5 10z',
  sliders: 'M4 7h10 M18 7h2 M14 5v4 M4 12h4 M12 12h8 M8 10v4 M4 17h12 M20 17h0 M16 15v4',
  trash: 'M5 7h14 M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7 M7 7l1 12.5A1.5 1.5 0 0 0 9.5 21h5a1.5 1.5 0 0 0 1.5-1.5L17 7 M10 11v6 M14 11v6',
  edit: 'M15.5 4.5 19.5 8.5 9 19H5v-4z M13.5 6.5l4 4',
  message: 'M4.5 6.5A2 2 0 0 1 6.5 4.5h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4.5 3.5z',
  send: 'M21 3 10 14 M21 3l-7 18-4-7-7-4z',
  poll: 'M5 18V11 M12 18V6 M19 18v-9',
  cloud: 'M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 6.8 9.2 3.8 3.8 0 0 0 7 18z'
}

export function Icon({
  name,
  size = 18,
  strokeWidth = 1.75
}: {
  name: string
  size?: number
  strokeWidth?: number
}) {
  const d = PATHS[name] ?? PATHS.info
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {d.split(' M').map((seg, i) => (
        <path key={i} d={i === 0 ? seg : `M${seg}`} />
      ))}
    </svg>
  )
}

export function playerInitials(p: Pick<Player, 'prenom' | 'nom'>): string {
  const a = (p.prenom.trim()[0] ?? '').toUpperCase()
  const b = (p.nom.trim()[0] ?? '').toUpperCase()
  return `${a}${b}` || '?'
}

export function statusColorVar(statut: StatutEffectif): string {
  if (statut === 'Apte') return 'var(--ok)'
  if (statut === 'Reprise aménagée') return 'var(--warn)'
  if (statut === 'Carton Bleu FFR') return 'var(--blue)'
  return 'var(--bad)'
}

export function Avatar({
  player,
  statut,
  size = 'md'
}: {
  player: Pick<Player, 'prenom' | 'nom'>
  statut?: StatutEffectif
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <span className={`ava ${size}`} aria-hidden="true">
      {playerInitials(player)}
      {statut && <i className="ava-dot" style={{ background: statusColorVar(statut) }} />}
    </span>
  )
}

export function Ring({
  value,
  size = 54,
  stroke = 5.5,
  color = 'var(--text-primary)',
  children
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  children?: ReactNode
}) {
  const clamped = Math.max(0, Math.min(1, value))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--fill)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(.32,.72,0,1)' }}
        />
      </svg>
      <div className="ring-c">{children}</div>
    </div>
  )
}

/** Drapeau SVG minimaliste (affiché uniquement si codeDrapeau !== null, zéro emoji système). */
export function FlagIcon({ code }: { code: string | null | undefined }) {
  if (!code) return null
  const c = code.toUpperCase()
  if (c === 'FR') {
    return (
      <svg className="flag-svg" viewBox="0 0 18 12" width="16" height="11" aria-hidden="true">
        <rect width="6" height="12" fill="#0055A4" />
        <rect x="6" width="6" height="12" fill="#FFFFFF" />
        <rect x="12" width="6" height="12" fill="#EF4135" />
      </svg>
    )
  }
  if (c === 'AR') {
    return (
      <svg className="flag-svg" viewBox="0 0 18 12" width="16" height="11" aria-hidden="true">
        <rect width="18" height="4" fill="#74ACDF" />
        <rect y="4" width="18" height="4" fill="#FFFFFF" />
        <rect y="8" width="18" height="4" fill="#74ACDF" />
        <circle cx="9" cy="6" r="1.4" fill="#F6B40E" />
      </svg>
    )
  }
  if (c === 'ES') {
    return (
      <svg className="flag-svg" viewBox="0 0 18 12" width="16" height="11" aria-hidden="true">
        <rect width="18" height="3" fill="#AA151B" />
        <rect y="3" width="18" height="6" fill="#F1BF00" />
        <rect y="9" width="18" height="3" fill="#AA151B" />
      </svg>
    )
  }
  return <span className="pill muted num" style={{ fontSize: 10, padding: '1px 5px' }}>{c}</span>
}

export function StatusPill({
  statut,
  isDemo = false,
  badge
}: {
  statut: StatutEffectif
  isDemo?: boolean
  badge?: string | null
}) {
  const tone = STATUT_TONE[statut]
  return (
    <span className={`pill ${tone}`}>
      <span className="dot" />
      <span>{statut}</span>
      {isDemo && <span className="pill-demo">{badge || 'DONNÉES DÉMO'}</span>}
    </span>
  )
}

export function DemoBadge({ label = 'DONNÉES DÉMO' }: { label?: string }) {
  return <span className="demo-tag">{label}</span>
}

export function DemoWarningBanner({ text }: { text: string }) {
  return (
    <p className="demo-footnote" role="note">
      <Icon name="info" size={14} />
      <span>{text}</span>
    </p>
  )
}

export function Seg<T extends string>({
  value,
  onChange,
  options,
  ariaLabel
}: {
  value: T
  onChange: (next: T) => void
  options: { value: T; label: string; count?: number; dataTour?: string }[]
  ariaLabel: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null)

  const measure = () => {
    const el = ref.current?.querySelector<HTMLButtonElement>('button[aria-selected="true"]')
    if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth })
  }

  useLayoutEffect(measure, [value, options.length])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return (
    <div className="seg" ref={ref} role="tablist" aria-label={ariaLabel}>
      {thumb && <span className="seg-thumb" style={{ left: thumb.left, width: thumb.width }} />}
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          className="seg-btn"
          data-tour={opt.dataTour}
          data-tour-id={opt.dataTour}
          aria-selected={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          <span>{opt.label}</span>
          {opt.count !== undefined && <span className="seg-cnt num">{opt.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Fold({
  title,
  count,
  preview,
  defaultOpen = false,
  children
}: {
  title: string
  count?: number
  preview?: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  return (
    <details className="fold" open={defaultOpen}>
      <summary>
        <span className="fold-title">
          <b>{title}</b>
          {count !== undefined && <span className="fold-cnt num">{count}</span>}
        </span>
        {preview && <span className="fold-preview">{preview}</span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

export function Sheet({
  title,
  subtitle,
  onClose,
  panelDataTour,
  children
}: {
  title: string
  subtitle?: string
  onClose: () => void
  panelDataTour?: string
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const unsubscribeClose = onCloseOverlays(onClose)
    return () => {
      window.removeEventListener('keydown', onKey)
      unsubscribeClose()
    }
  }, [onClose])

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet-panel" data-tour={panelDataTour} data-tour-id={panelDataTour}>
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="sheet-title">{title}</h3>
            {subtitle && <div className="small muted">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}

export function Toasts() {
  const { toasts } = useApp()
  if (!toasts.length) return null
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <Icon
            name={t.tone === 'ok' ? 'check' : t.tone === 'bad' || t.tone === 'warn' ? 'alert' : 'info'}
            size={15}
          />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  )
}
