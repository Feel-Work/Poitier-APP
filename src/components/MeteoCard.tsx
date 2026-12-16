// Météo Poitiers (Stade Paul-Rébeilleau) :
// - Badge compact silhouette météo dynamique (soleil / nuage / pluie / orage / neige) + température dans l'en-tête gauche
// - Panneau déroulant optionnel sur la barre latérale gauche (4 jours, verdict soirée, 6 métriques, défilement horaire)

import { useEffect, useRef, useState } from 'react'
import { fallbackMeteo, fetchPoitiersMeteo, uvLabel } from '../lib/meteo'
import type { MeteoPoitiers, WeatherKind } from '../types'
import { Icon } from './ui'

export function usePoitiersMeteo() {
  const [meteo, setMeteo] = useState<MeteoPoitiers>(() => fallbackMeteo())
  const [loading, setLoading] = useState(false)

  const refresh = async (force = false) => {
    setLoading(true)
    const data = await fetchPoitiersMeteo(force)
    setMeteo(data)
    setLoading(false)
  }

  useEffect(() => {
    void refresh(false)
  }, [])

  return { meteo, loading, refresh }
}

/** Icône météo au trait (pour les cartes jour & heure). */
export function WeatherGlyph({ kind, size = 18 }: { kind: WeatherKind; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'sun' && (
        <>
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
      {kind === 'partly' && (
        <>
          <path d="M12 3v1.5M6.3 5.3l1.1 1.1M17.7 5.3l-1.1 1.1M4 11h1.5" />
          <path d="M9.5 10a3.5 3.5 0 0 1 6.4-1.2" />
          <path d="M17.5 19H7.2a3.7 3.7 0 0 1-.4-7.4 5 5 0 0 1 9.6-1A3.4 3.4 0 0 1 17.5 19Z" />
        </>
      )}
      {kind === 'cloud' && (
        <path d="M17.5 18.5H7a4.2 4.2 0 0 1-.4-8.4 5.5 5.5 0 0 1 10.6-1.1A3.7 3.7 0 0 1 17.5 18.5Z" />
      )}
      {kind === 'fog' && (
        <>
          <path d="M17.5 14H7a3.8 3.8 0 0 1-.4-7.6 5 5 0 0 1 9.7-.9A3.3 3.3 0 0 1 17.5 14Z" />
          <path d="M5 17.5h14M7 20.5h10" />
        </>
      )}
      {kind === 'rain' && (
        <>
          <path d="M17.5 15H7a3.8 3.8 0 0 1-.4-7.6 5 5 0 0 1 9.7-.9A3.3 3.3 0 0 1 17.5 15Z" />
          <path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5" />
        </>
      )}
      {kind === 'storm' && (
        <>
          <path d="M17.5 14.5H7a3.8 3.8 0 0 1-.4-7.6 5 5 0 0 1 9.7-.9A3.3 3.3 0 0 1 17.5 14.5Z" />
          <path d="M13 14.5 10.5 18h3l-1.5 3.5" />
        </>
      )}
      {kind === 'snow' && (
        <>
          <path d="M17.5 14.5H7a3.8 3.8 0 0 1-.4-7.6 5 5 0 0 1 9.7-.9A3.3 3.3 0 0 1 17.5 14.5Z" />
          <path d="M8.5 18.5h.01M12 19.5h.01M15.5 18.5h.01" strokeWidth={2.8} />
        </>
      )}
    </svg>
  )
}

/**
 * Badge météo silhouette dynamique (dans l'en-tête gauche) :
 * - Soleil plein si beau temps
 * - Nuage plein avec température dedans si couvert / partiellement nuageux / brouillard
 * - Nuage + gouttes si pluie
 * - Nuage + éclair si orage
 * - Nuage + flocons si neige
 */
export function WeatherTrigger({
  meteo,
  open,
  onToggle
}: {
  meteo: MeteoPoitiers
  open: boolean
  onToggle: () => void
}) {
  const { kind, temperatureC, libelle } = meteo
  const tempTxt = `${Math.round(temperatureC)}°`

  return (
    <button
      type="button"
      className={`wx-trigger${open ? ' open' : ''}`}
      aria-expanded={open}
      aria-label={`Météo Poitiers : ${tempTxt}, ${libelle}. Cliquer pour ${open ? 'fermer' : 'ouvrir'} les prévisions`}
      title={`Météo Poitiers · ${tempTxt} (${libelle})`}
      onClick={onToggle}
    >
      {kind === 'sun' ? (
        <span className="wx-shape wx-sun">
          <svg viewBox="0 0 44 36" width="42" height="34" aria-hidden="true">
            <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="22" y1="2" x2="22" y2="5.5" />
              <line x1="22" y1="30.5" x2="22" y2="34" />
              <line x1="6" y1="18" x2="9.5" y2="18" />
              <line x1="34.5" y1="18" x2="38" y2="18" />
              <line x1="10.8" y1="6.8" x2="13.2" y2="9.2" />
              <line x1="30.8" y1="26.8" x2="33.2" y2="29.2" />
              <line x1="33.2" y1="6.8" x2="30.8" y2="9.2" />
              <line x1="13.2" y1="26.8" x2="10.8" y2="29.2" />
            </g>
            <circle cx="22" cy="18" r="10.5" fill="currentColor" />
          </svg>
          <span className="wx-temp-in">{tempTxt}</span>
        </span>
      ) : (
        <span className={`wx-shape wx-${kind}`}>
          <svg viewBox="0 0 48 36" width="46" height="34" aria-hidden="true">
            {kind === 'partly' && (
              <circle cx="34" cy="10" r="6" fill="var(--warn)" opacity="0.9" />
            )}
            <path
              d="M35.5 26.5H12.5a7.5 7.5 0 0 1-.8-14.95A10.2 10.2 0 0 1 31.3 9.4 6.9 6.9 0 0 1 35.5 26.5Z"
              fill="currentColor"
            />
            {kind === 'rain' && (
              <g stroke="var(--blue-ink)" strokeWidth="2.2" strokeLinecap="round">
                <line x1="15" y1="29.5" x2="13.5" y2="33.5" />
                <line x1="23.5" y1="29.5" x2="22" y2="33.5" />
                <line x1="32" y1="29.5" x2="30.5" y2="33.5" />
              </g>
            )}
            {kind === 'storm' && (
              <path
                d="M25 25.5 20.5 31h4l-1.8 4.2 6.8-6.4h-4.1L27 25.5Z"
                fill="var(--warn)"
              />
            )}
            {kind === 'snow' && (
              <g fill="currentColor">
                <circle cx="15" cy="31.5" r="1.7" />
                <circle cx="24" cy="32.5" r="1.7" />
                <circle cx="33" cy="31.5" r="1.7" />
              </g>
            )}
            {kind === 'fog' && (
              <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.75">
                <line x1="11" y1="30.5" x2="37" y2="30.5" />
                <line x1="15" y1="33.5" x2="33" y2="33.5" />
              </g>
            )}
          </svg>
          <span className="wx-temp-in cloud-pos">{tempTxt}</span>
        </span>
      )}
    </button>
  )
}

/**
 * Panneau météo déroulant optionnel (tiroir gauche SPR :
 * en noir & blanc SPR : 4 jours, verdict entraînement/match, 6 tuiles, prévisions horaires).
 */
export function SidebarMeteoPanel({
  meteo,
  loading,
  onRefresh,
  onClose
}: {
  meteo: MeteoPoitiers
  loading: boolean
  onRefresh: () => void
  onClose?: () => void
}) {
  const [dayIdx, setDayIdx] = useState(0)
  const hourlyRef = useRef<HTMLDivElement>(null)

  const day = meteo.days[dayIdx] ?? meteo.days[0]
  const currentHour = new Date().getHours()

  const visibleHours = day
    ? dayIdx === 0
      ? day.hours.filter(h => h.hour >= Math.max(0, currentHour - 1))
      : day.hours.filter(h => h.hour >= 7 && h.hour <= 22)
    : []

  const scrollHours = (dir: -1 | 1) => {
    hourlyRef.current?.scrollBy({ left: dir * 160, behavior: 'smooth' })
  }

  if (!day) return null

  return (
    <section className="wx-drawer" aria-label="Météo Poitiers — Stade Paul-Rébeilleau">
      <div className="wx-head">
        <div>
          <h3 className="wx-title">MÉTÉO · POITIERS</h3>
          <p className="wx-now">
            Maintenant {Math.round(meteo.temperatureC)} °C · {meteo.libelle.toLowerCase()}
          </p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className={`wx-ico-btn${loading ? ' spin' : ''}`}
            onClick={onRefresh}
            aria-label="Actualiser la météo"
            title="Actualiser"
          >
            <Icon name="refresh" size={14} />
          </button>
          {onClose && (
            <button
              type="button"
              className="wx-ico-btn"
              onClick={onClose}
              aria-label="Fermer la météo"
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
      </div>

      {/* 4 jours sélectionnables */}
      <div className="wx-days" role="tablist" aria-label="Prévisions 4 jours">
        {meteo.days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            role="tab"
            aria-selected={dayIdx === i}
            className={`wx-day${dayIdx === i ? ' active' : ''}`}
            onClick={() => setDayIdx(i)}
          >
            <span className="wx-day-lbl">{d.shortLabel}</span>
            <WeatherGlyph kind={d.kind} size={16} />
            <span className="wx-day-mm num">
              {d.tmin}° / {d.tmax}°
            </span>
          </button>
        ))}
      </div>

      {/* Bandeau créneau terrain Stade Paul-Rébeilleau (gazon naturel) */}
      <div className={`wx-slot tone-${day.soireeTone}`}>
        <div className="row-between" style={{ gap: 6 }}>
          <strong>{day.soireeTitre}</strong>
          <span className="pill muted" style={{ fontSize: 10.5, padding: '1px 7px' }}>
            {meteo.etatTerrain}
          </span>
        </div>
        <span>{day.soireeCreneau} · Paul-Rébeilleau (gazon naturel)</span>
        <span style={{ opacity: 0.85, marginTop: 2 }}>{meteo.impactGazon}</span>
      </div>

      {/* 6 métriques clés (2×3) */}
      <div className="wx-grid">
        <div className="wx-cell">
          <span className="wx-k">Température</span>
          <strong className="num">
            {day.tmin}° / {day.tmax}°
          </strong>
        </div>
        <div className="wx-cell">
          <span className="wx-k">Ressenti</span>
          <strong className="num">{day.ressentiC} °C</strong>
        </div>
        <div className="wx-cell">
          <span className="wx-k">Pluie</span>
          <strong className="num">{day.pluieMm < 0.2 ? 'Sec' : `${day.pluieMm} mm`}</strong>
        </div>
        <div className="wx-cell">
          <span className="wx-k">Vent / rafales</span>
          <strong className="num">
            {day.ventKmh} / {day.rafalesKmh} <small>km/h</small>
          </strong>
        </div>
        <div className="wx-cell">
          <span className="wx-k">Humidité</span>
          <strong className="num">{day.humiditePct} %</strong>
        </div>
        <div className="wx-cell">
          <span className="wx-k">UV max</span>
          <strong className="num">{uvLabel(day.uvMax)}</strong>
        </div>
      </div>

      {/* Défilement horaire */}
      {visibleHours.length > 0 && (
        <div className="wx-hourly-wrap">
          <div className="wx-hourly" ref={hourlyRef}>
            {visibleHours.map(h => {
              const isNow = dayIdx === 0 && h.hour === currentHour
              return (
                <div key={h.hour} className={`wx-hour${isNow ? ' now' : ''}`}>
                  <span className="wx-h-lbl num">{h.label}</span>
                  <WeatherGlyph kind={h.kind} size={15} />
                  <strong className="wx-h-temp num">{h.tempC}°</strong>
                  <span className="wx-h-meta num">{h.windKmh} km/h</span>
                  <span className="wx-h-meta num">{h.humidityPct} %</span>
                </div>
              )
            })}
          </div>
          <div className="wx-h-arrows">
            <button type="button" onClick={() => scrollHours(-1)} aria-label="Heures précédentes">
              ◀
            </button>
            <span className="wx-h-dot" />
            <button type="button" onClick={() => scrollHours(1)} aria-label="Heures suivantes">
              ▶
            </button>
          </div>
        </div>
      )}

      <div className="wx-foot">
        Météo-France (AROME / ARPEGE) · Open-Meteo
      </div>
    </section>
  )
}
