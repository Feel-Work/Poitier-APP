// Météo Poitiers (Stade Paul-Rébeilleau — 46.5802° N, 0.3404° E)
// Modèle Open-Meteo / Météo-France (AROME / ARPEGE) avec prévisions 4 jours + horaire
// pour le panneau météo coulissant optionnel dans la barre latérale gauche.

import { addDays, todayIso } from '../constants'
import type {
  EtatTerrainGazon,
  MeteoDay,
  MeteoHistoryDay,
  MeteoHour,
  MeteoPoitiers,
  WeatherKind
} from '../types'
import { CLUB_INFO } from './seed'

function evaluateGazonNaturel(
  tempC: number,
  pluieMm: number,
  ventKmh: number,
  rafalesKmh: number
): { etatTerrain: EtatTerrainGazon; impactGazon: string } {
  if (tempC <= 1) {
    return {
      etatTerrain: 'Gel / Vigilance',
      impactGazon: 'Gazon naturel potentiellement gelé : vérifier l’état de surface avant mêlées et contacts.'
    }
  }
  if (pluieMm >= 3) {
    return {
      etatTerrain: 'Humide / Lourd',
      impactGazon: 'Terrain gras, ballon glissant : crampons vissés conseillés, attention aux appuis en mêlée.'
    }
  }
  if (pluieMm > 0.2 || rafalesKmh >= 42 || ventKmh >= 28) {
    return {
      etatTerrain: 'Souple',
      impactGazon:
        rafalesKmh >= 40
          ? `Rafales ${Math.round(rafalesKmh)} km/h : fort impact sur le jeu au pied et les lancers en touche.`
          : 'Gazon naturel souple : légère humidité en surface, bonnes conditions d’appuis.'
    }
  }
  return {
    etatTerrain: 'Sec / Rapide',
    impactGazon: 'Gazon naturel sec et rapide : conditions optimales pour le jeu de mouvement et les tests terrain.'
  }
}

const CODES: [number[], string, WeatherKind][] = [
  [[0], 'Ciel dégagé', 'sun'],
  [[1], 'Plutôt dégagé', 'sun'],
  [[2], 'Partiellement nuageux', 'partly'],
  [[3], 'Couvert', 'cloud'],
  [[45, 48], 'Brouillard', 'fog'],
  [[51, 53, 55, 56, 57], 'Bruine', 'rain'],
  [[61], 'Pluie faible', 'rain'],
  [[63], 'Pluie', 'rain'],
  [[65, 66, 67], 'Forte pluie', 'rain'],
  [[71, 73, 75, 77, 85, 86], 'Neige', 'snow'],
  [[80, 81, 82], 'Averses', 'rain'],
  [[95, 96, 99], 'Orage', 'storm']
]

export function meteoInfo(code: number): { libelle: string; kind: WeatherKind } {
  const hit = CODES.find(([codes]) => codes.includes(code))
  return hit ? { libelle: hit[1], kind: hit[2] } : { libelle: 'Variable', kind: 'partly' }
}

export function uvLabel(uv: number): string {
  if (uv < 3) return `${Math.round(uv)} · faible`
  if (uv < 6) return `${Math.round(uv)} · modéré`
  if (uv < 8) return `${Math.round(uv)} · élevé`
  return `${Math.round(uv)} · très élevé`
}

function dayShortLabel(iso: string, index: number): string {
  if (index === 0) return 'Auj.'
  const dt = new Date(`${iso}T12:00:00`)
  const dow = dt.toLocaleDateString('fr-FR', { weekday: 'short' })
  const capDow = dow.charAt(0).toUpperCase() + dow.slice(1)
  return `${capDow} ${dt.getDate()}`
}

function evaluateEveningSlot(hours: MeteoHour[], dateIso: string): {
  soireeTitre: string
  soireeCreneau: string
  soireeTone: 'ok' | 'warn' | 'bad'
} {
  const dow = new Date(`${dateIso}T12:00:00`).getDay()
  const isSunday = dow === 0
  const slotHours = isSunday
    ? hours.filter(h => h.hour >= 14 && h.hour <= 17)
    : hours.filter(h => h.hour >= 18 && h.hour <= 20)
  const creneau = isSunday ? '15h00–17h00 · Match' : '18h30–20h30 · Entraînement'

  const maxRain = Math.max(0, ...slotHours.map(h => h.rainMm))
  const maxWind = Math.max(0, ...slotHours.map(h => h.windKmh))
  const minTemp = slotHours.length ? Math.min(...slotHours.map(h => h.tempC)) : 10
  const hasStorm = slotHours.some(h => h.kind === 'storm')

  if (hasStorm || maxRain >= 3.5 || minTemp <= 0) {
    return {
      soireeTitre: hasStorm
        ? 'Orage prévu sur le créneau'
        : minTemp <= 0
        ? 'Risque de gel sur le terrain'
        : 'Pluie soutenue prévue',
      soireeCreneau: creneau,
      soireeTone: 'bad'
    }
  }
  if (maxRain >= 0.4 || maxWind >= 32) {
    return {
      soireeTitre:
        maxRain >= 0.4
          ? 'Pluie légère · crampons vissés'
          : `Vent soutenu (${Math.round(maxWind)} km/h)`,
      soireeCreneau: creneau,
      soireeTone: 'warn'
    }
  }
  return {
    soireeTitre: isSunday ? 'Bonnes conditions match' : 'Bonne météo ce soir',
    soireeCreneau: creneau,
    soireeTone: 'ok'
  }
}

const CACHE_KEY = 'spr.meteo.poitiers.v3'

function isWetKind(kind: WeatherKind): boolean {
  return kind === 'rain' || kind === 'storm' || kind === 'snow'
}

/**
 * Garantit une cohérence stricte entre le libellé météo et les précipitations :
 * - Tout libellé annonçant de la pluie / averses / bruine / orage a strictement pluieMm > 0.0 mm.
 * - Inversement, 0,0 mm ne correspond qu'à un temps sec (Ciel dégagé, Nuageux, Couvert, Brouillard).
 */
function normalizeWeatherCoherence(
  rawCode: number,
  rawPluieMm: number
): { code: number; pluieMm: number; libelle: string; kind: WeatherKind } {
  const safeRain = Number.isFinite(rawPluieMm) ? Math.max(0, rawPluieMm) : 0
  const roundedRain = Math.round(safeRain * 10) / 10
  const rawInfo = meteoInfo(rawCode)

  if (roundedRain <= 0) {
    // Aucun cumul mesurable : force un libellé strictement sec (jamais « Pluie faible » à 0,0 mm).
    const dryCode = isWetKind(rawInfo.kind) ? 3 : rawCode
    const dryInfo = meteoInfo(dryCode)
    return { code: dryCode, pluieMm: 0, libelle: dryInfo.libelle, kind: dryInfo.kind }
  }

  // Précipitations > 0,0 mm : garantit un libellé pluvieux cohérent.
  if (!isWetKind(rawInfo.kind)) {
    const wetCode = roundedRain >= 4 ? 63 : roundedRain >= 1.2 ? 61 : 51
    const wetInfo = meteoInfo(wetCode)
    return { code: wetCode, pluieMm: roundedRain, libelle: wetInfo.libelle, kind: wetInfo.kind }
  }

  return { code: rawCode, pluieMm: roundedRain, libelle: rawInfo.libelle, kind: rawInfo.kind }
}

export function fallbackMeteo(): MeteoPoitiers {
  const base = todayIso()
  const presets = [
    { code: 2, tmin: 7, tmax: 12, rain: 0, wind: 14, gust: 26, hum: 74, uv: 1 },
    { code: 61, tmin: 6, tmax: 11, rain: 2.1, wind: 18, gust: 34, hum: 82, uv: 1 },
    { code: 3, tmin: 6, tmax: 10, rain: 0, wind: 16, gust: 28, hum: 79, uv: 1 },
    { code: 0, tmin: 5, tmax: 12, rain: 0, wind: 11, gust: 21, hum: 68, uv: 2 }
  ]

  const days: MeteoDay[] = presets.map((p, idx) => {
    const date = addDays(base, idx)
    const info = meteoInfo(p.code)
    const hours: MeteoHour[] = Array.from({ length: 24 }, (_, h) => {
      const wave = Math.sin(((h - 6) / 18) * Math.PI)
      const tempC = Math.round(p.tmin + Math.max(0, wave) * (p.tmax - p.tmin))
      return {
        hour: h,
        label: `${h}h`,
        tempC,
        code: p.code,
        kind: info.kind,
        windKmh: p.wind,
        humidityPct: p.hum,
        rainMm: p.rain > 0 && h >= 14 && h <= 19 ? Math.round((p.rain / 5) * 10) / 10 : 0
      }
    })
    const ev = evaluateEveningSlot(hours, date)
    return {
      date,
      shortLabel: dayShortLabel(date, idx),
      tmin: p.tmin,
      tmax: p.tmax,
      ressentiC: p.tmax - 2,
      pluieMm: p.rain,
      ventKmh: p.wind,
      rafalesKmh: p.gust,
      humiditePct: p.hum,
      uvMax: p.uv,
      code: p.code,
      kind: info.kind,
      libelle: info.libelle,
      ...ev,
      hours
    }
  })

  const curInfo = meteoInfo(presets[0].code)
  const gazon = evaluateGazonNaturel(11, 0, 14, 26)
  return {
    source: 'fallback',
    fetchedAt: new Date().toISOString(),
    temperatureC: 11,
    ressentiC: 9,
    ventKmh: 14,
    rafalesKmh: 26,
    pluieMm: 0,
    humiditePct: 74,
    codeMeteo: presets[0].code,
    kind: curInfo.kind,
    libelle: curInfo.libelle,
    ...gazon,
    days
  }
}

export async function fetchPoitiersMeteo(force = false): Promise<MeteoPoitiers> {
  if (!force) {
    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY)
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as MeteoPoitiers
        if (cached.days?.length === 4 && Date.now() - new Date(cached.fetchedAt).getTime() < 20 * 60 * 1000) {
          return cached
        }
      }
    } catch {
      /* ignore */
    }
  }

  const { latitude, longitude } = CLUB_INFO.stadePrincipal.meteo
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max` +
    `&timezone=Europe%2FParis&forecast_days=4`

  try {
    const res = await fetch(url)
    if (!res.ok) return fallbackMeteo()
    const json = await res.json()
    const cur = json?.current
    const daily = json?.daily
    const hourly = json?.hourly
    if (!cur || !daily?.time?.length) return fallbackMeteo()

    const curCode = Number(cur.weather_code ?? 0)

    // Regroupe les heures par date YYYY-MM-DD
    const hoursByDate = new Map<string, MeteoHour[]>()
    if (Array.isArray(hourly?.time)) {
      for (let i = 0; i < hourly.time.length; i++) {
        const ts = String(hourly.time[i])
        const d = ts.slice(0, 10)
        const h = Number(ts.slice(11, 13))
        const code = Number(hourly.weather_code?.[i] ?? 0)
        const info = meteoInfo(code)
        const list = hoursByDate.get(d) ?? []
        list.push({
          hour: h,
          label: `${h}h`,
          tempC: Math.round(Number(hourly.temperature_2m?.[i] ?? 0)),
          code,
          kind: info.kind,
          windKmh: Math.round(Number(hourly.wind_speed_10m?.[i] ?? 0)),
          humidityPct: Math.round(Number(hourly.relative_humidity_2m?.[i] ?? 0)),
          rainMm: Math.round(Number(hourly.precipitation?.[i] ?? 0) * 10) / 10
        })
        hoursByDate.set(d, list)
      }
    }

    const days: MeteoDay[] = (daily.time as string[]).slice(0, 4).map((date, idx) => {
      const rawCode = Number(daily.weather_code?.[idx] ?? 0)
      const rawRain = Number(daily.precipitation_sum?.[idx] ?? 0)
      const norm = normalizeWeatherCoherence(rawCode, rawRain)
      const hours = hoursByDate.get(date) ?? []
      const avgHum = hours.length
        ? Math.round(hours.reduce((s, h) => s + h.humidityPct, 0) / hours.length)
        : Math.round(Number(cur.relative_humidity_2m ?? 75))
      const ev = evaluateEveningSlot(hours, date)
      return {
        date,
        shortLabel: dayShortLabel(date, idx),
        tmin: Math.round(Number(daily.temperature_2m_min?.[idx] ?? 0)),
        tmax: Math.round(Number(daily.temperature_2m_max?.[idx] ?? 0)),
        ressentiC:
          idx === 0
            ? Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0))
            : Math.round(Number(daily.apparent_temperature_max?.[idx] ?? daily.temperature_2m_max?.[idx] ?? 0)),
        pluieMm: norm.pluieMm,
        ventKmh: Math.round(Number(daily.wind_speed_10m_max?.[idx] ?? 0)),
        rafalesKmh: Math.round(Number(daily.wind_gusts_10m_max?.[idx] ?? 0)),
        humiditePct: idx === 0 ? Math.round(Number(cur.relative_humidity_2m ?? avgHum)) : avgHum,
        uvMax: Math.round(Number(daily.uv_index_max?.[idx] ?? 1) * 10) / 10,
        code: norm.code,
        kind: norm.kind,
        libelle: norm.libelle,
        ...ev,
        hours
      }
    })

    const curTemp = Math.round(Number(cur.temperature_2m ?? 0))
    const curNorm = normalizeWeatherCoherence(curCode, Number(cur.precipitation ?? 0))
    const curPluie = curNorm.pluieMm
    const curVent = Math.round(Number(cur.wind_speed_10m ?? 0))
    const curRaf = Math.round(Number(cur.wind_gusts_10m ?? 0))
    const gazon = evaluateGazonNaturel(curTemp, curPluie, curVent, curRaf)

    const result: MeteoPoitiers = {
      source: 'open-meteo',
      fetchedAt: new Date().toISOString(),
      temperatureC: curTemp,
      ressentiC: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0)),
      ventKmh: curVent,
      rafalesKmh: curRaf,
      pluieMm: curPluie,
      humiditePct: Math.round(Number(cur.relative_humidity_2m ?? 0)),
      codeMeteo: curNorm.code,
      kind: curNorm.kind,
      libelle: curNorm.libelle,
      ...gazon,
      days
    }

    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(result))
    } catch {
      /* ignore */
    }
    return result
  } catch {
    return fallbackMeteo()
  }
}

// ---------- Historique météo quotidien Poitiers (90 derniers jours) pour le Graphique de charge ----------

const HISTORY_CACHE_KEY = 'spr.meteo.history.poitiers.v2'

function dateHash(iso: string): number {
  let h = 2166136261
  for (let i = 0; i < iso.length; i++) {
    h ^= iso.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

/** Fallback saisonnier réaliste pour Poitiers (Vienne) si Open-Meteo est indisponible. */
export function fallbackMeteoHistory(refDate = todayIso(), pastDays = 92): Record<string, MeteoHistoryDay> {
  const map: Record<string, MeteoHistoryDay> = {}
  // Moyennes mensuelles Poitiers (°C min / max)
  const monthTemps: [number, number][] = [
    [2, 8], [2, 10], [4, 13], [6, 16], [10, 20], [13, 24],
    [15, 26], [15, 26], [12, 22], [9, 17], [5, 12], [3, 9]
  ]

  for (let i = pastDays; i >= 0; i--) {
    const date = addDays(refDate, -i)
    const m = Math.max(0, Math.min(11, Number(date.slice(5, 7)) - 1))
    const h = dateHash(date)
    const [bMin, bMax] = monthTemps[m]
    const shift = (h % 7) - 3
    const tmin = Math.round(bMin + shift)
    const tmax = Math.max(tmin + 3, Math.round(bMax + shift))
    const tmean = Math.round(((tmin + tmax) / 2) * 10) / 10

    const rainRoll = (h >> 4) % 10
    const isWinter = m <= 2 || m >= 10
    let rawCode = 2
    let rawPluieMm = 0
    if (rainRoll === 0 || (isWinter && rainRoll === 1)) {
      rawCode = 63
      rawPluieMm = Math.round((4.0 + ((h >> 8) % 46) / 10) * 10) / 10 // 4,0 à 8,5 mm
    } else if (rainRoll === 2) {
      rawCode = 80
      rawPluieMm = Math.round((2.2 + ((h >> 8) % 34) / 10) * 10) / 10 // 2,2 à 5,5 mm
    } else if (rainRoll === 3) {
      rawCode = 61
      rawPluieMm = Math.round((1.4 + ((h >> 8) % 18) / 10) * 10) / 10 // 1,4 à 3,1 mm
    } else if (rainRoll <= 5) {
      rawCode = 3
    } else if (rainRoll === 6 && isWinter) {
      rawCode = 45
    } else {
      rawCode = 1
    }

    const norm = normalizeWeatherCoherence(rawCode, rawPluieMm)
    const ventKmh = 10 + ((h >> 12) % 24)
    const rafalesKmh = ventKmh + 10 + ((h >> 16) % 16)
    const gazon = evaluateGazonNaturel(tmin <= 1 ? tmin : tmean, norm.pluieMm, ventKmh, rafalesKmh)

    map[date] = {
      date,
      tmin,
      tmax,
      tmean,
      pluieMm: norm.pluieMm,
      ventKmh,
      rafalesKmh,
      code: norm.code,
      kind: norm.kind,
      libelle: norm.libelle,
      etatTerrain: gazon.etatTerrain
    }
  }
  return map
}

export async function fetchPoitiersMeteoHistory(
  refDate = todayIso(),
  pastDays = 92
): Promise<Record<string, MeteoHistoryDay>> {
  try {
    const cachedRaw = sessionStorage.getItem(HISTORY_CACHE_KEY)
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as { fetchedAt: number; data: Record<string, MeteoHistoryDay> }
      if (Date.now() - cached.fetchedAt < 30 * 60 * 1000 && Object.keys(cached.data).length >= 30) {
        return cached.data
      }
    }
  } catch {
    /* ignore */
  }

  const { latitude, longitude } = CLUB_INFO.stadePrincipal.meteo
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max` +
    `&timezone=Europe%2FParis&past_days=${Math.min(92, pastDays)}&forecast_days=1`

  try {
    const res = await fetch(url)
    if (!res.ok) return fallbackMeteoHistory(refDate, pastDays)
    const json = await res.json()
    const daily = json?.daily
    if (!Array.isArray(daily?.time) || !daily.time.length) {
      return fallbackMeteoHistory(refDate, pastDays)
    }

    const map: Record<string, MeteoHistoryDay> = fallbackMeteoHistory(refDate, pastDays)
    for (let i = 0; i < daily.time.length; i++) {
      const date = String(daily.time[i])
      const rawCode = Number(daily.weather_code?.[i] ?? 2)
      const tmin = Math.round(Number(daily.temperature_2m_min?.[i] ?? 5))
      const tmax = Math.round(Number(daily.temperature_2m_max?.[i] ?? 12))
      const tmean = Math.round(((tmin + tmax) / 2) * 10) / 10
      const rawRain = Number(daily.precipitation_sum?.[i] ?? 0)
      const norm = normalizeWeatherCoherence(rawCode, rawRain)
      const ventKmh = Math.round(Number(daily.wind_speed_10m_max?.[i] ?? 14))
      const rafalesKmh = Math.round(Number(daily.wind_gusts_10m_max?.[i] ?? 24))
      const gazon = evaluateGazonNaturel(tmin <= 1 ? tmin : tmean, norm.pluieMm, ventKmh, rafalesKmh)

      map[date] = {
        date,
        tmin,
        tmax,
        tmean,
        pluieMm: norm.pluieMm,
        ventKmh,
        rafalesKmh,
        code: norm.code,
        kind: norm.kind,
        libelle: norm.libelle,
        etatTerrain: gazon.etatTerrain
      }
    }

    try {
      sessionStorage.setItem(HISTORY_CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), data: map }))
    } catch {
      /* ignore */
    }
    return map
  } catch {
    return fallbackMeteoHistory(refDate, pastDays)
  }
}
