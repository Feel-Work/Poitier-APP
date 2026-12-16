// Helpers partagés — formatage null (« — » / « À renseigner ») et passerelles many-to-many

import { TEAM_SHORT } from '../constants'
import type { Player, TeamId, TeamScope } from '../types'

/** Affiche « — » si la valeur est null, undefined ou chaîne vide. */
export function fmtNull(val: string | number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || val === '') return '—'
  return suffix ? `${val}${suffix}` : String(val)
}

/** Affiche « À renseigner » si le champ texte attendu est null ou vide. */
export function fmtToFill(val: string | null | undefined): string {
  if (!val || !val.trim()) return 'À renseigner'
  return val
}

/** Formate un montant en euros (ex. 600 000 €). */
export function fmtEuros(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  return `${val.toLocaleString('fr-FR')} €`
}

/**
 * Pour un joueur passerelle (equipeIds.length > 1), renvoie le libellé de l'autre équipe
 * par rapport au scope actif (ou les équipes secondaires si scope === 'all').
 */
export function passerelleOtherTeamsLabel(player: Player, scope: TeamScope): string {
  if (player.equipeIds.length <= 1) return ''
  const others: TeamId[] =
    scope === 'all'
      ? player.equipeIds.filter(id => id !== player.equipePrincipaleId)
      : player.equipeIds.filter(id => id !== scope)
  const list = others.length ? others : player.equipeIds
  return list.map(id => TEAM_SHORT[id]).join(' / ')
}

/** Indique si le rôle correspond à un capitanat (accent or mat #C8A96A). */
export function isCaptainRole(role: string): boolean {
  return /capitaine/i.test(role)
}

/** Formate un rang de classement en français (1er / 1re, 2e, 4e…). */
export function fmtRang(rang: number, feminin = false): string {
  if (rang === 1) return feminin ? '1re' : '1er'
  return `${rang}e`
}
