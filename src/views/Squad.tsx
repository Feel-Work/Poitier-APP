// Onglet 2 : Effectif & fiches joueurs — Filtre many-to-many sur equipeIds, badges Passerelle (autre équipe),
// Recrue 2026, Capitaine (#C8A96A), drapeau null-safe et statut médical synchronisé avec le Dashboard.

import { useEffect, useMemo, useState } from 'react'
import AddPlayerModal from '../components/AddPlayerModal'
import { Avatar, FlagIcon, Icon, Seg, StatusPill } from '../components/ui'
import { calcAge, nf, TEAM_SHORT } from '../constants'
import { isDemoMode } from '../demo/demoConfig'
import { useDemoSession } from '../demo/demoSession'
import { emitTourAction } from '../demo/tourEvents'
import { getDemoRecruitPrefill } from '../demo/tourSteps'
import { computePlayerLoad, effectiveStatusOf } from '../lib/calc'
import { exportSquadCsv } from '../lib/csvOvale'
import { isCaptainRole, passerelleOtherTeamsLabel } from '../lib/format'
import { CATEGORIES_NON_CHARGEES } from '../lib/seed'
import {
  openPlayerSheet,
  scopedPlayers,
  setSquadAddModal,
  setSquadStatutFilter,
  useApp
} from '../store'
import type { LigneRugby, StatutEffectif } from '../types'

export default function Squad() {
  const {
    players,
    injuries,
    concussions,
    srpe,
    wellness,
    teamScope,
    squadStatutFilter,
    squadAddModal,
    demoAddPlayerPrefill,
    demoCreatedPlayerId
  } = useApp()
  const demoSession = useDemoSession()
  const isTourActive = isDemoMode && demoSession.active && demoSession.status === 'tutorial'
  const [search, setSearch] = useState('')
  const [ligneFilter, setLigneFilter] = useState<'all' | LigneRugby>('all')
  const [onlyPasserelles, setOnlyPasserelles] = useState(false)

  useEffect(() => {
    if (!isTourActive || !demoCreatedPlayerId) return
    setSearch('')
    setLigneFilter('all')
    setOnlyPasserelles(false)
  }, [isTourActive, demoCreatedPlayerId])

  const scoped = useMemo(() => scopedPlayers(players, teamScope), [players, teamScope])

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase()
    return scoped
      .map(p => ({
        player: p,
        eff: effectiveStatusOf(p, injuries, concussions),
        load: computePlayerLoad(p.id, srpe, wellness)
      }))
      .filter(({ player, eff }) => {
        if (ligneFilter !== 'all' && player.ligne !== ligneFilter) return false
        if (squadStatutFilter !== 'all' && eff.statut !== squadStatutFilter) return false
        if (onlyPasserelles && player.equipeIds.length <= 1) return false
        if (!q) return true
        return (
          player.nomComplet.toLowerCase().includes(q) ||
          player.poste.toLowerCase().includes(q) ||
          (player.provenance ?? '').toLowerCase().includes(q) ||
          player.nationalite.libelle.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        if (isTourActive && demoCreatedPlayerId) {
          if (a.player.id === demoCreatedPlayerId) return -1
          if (b.player.id === demoCreatedPlayerId) return 1
        }
        return a.player.nom.localeCompare(b.player.nom, 'fr')
      })
  }, [
    scoped,
    injuries,
    concussions,
    srpe,
    wellness,
    search,
    ligneFilter,
    squadStatutFilter,
    onlyPasserelles,
    isTourActive,
    demoCreatedPlayerId
  ])

  const hasCreatedInList =
    isTourActive &&
    demoCreatedPlayerId !== null &&
    enriched.some(x => x.player.id === demoCreatedPlayerId)

  const passerellesCount = scoped.filter(p => p.equipeIds.length > 1).length

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Effectif 2026-2027 · {scoped.length} licenciés actifs</p>
          <h1 className="page-title">
            Effectif{' '}
            <span className="num muted" style={{ fontSize: 22 }}>
              ({enriched.length})
            </span>
          </h1>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm ghost" onClick={() => exportSquadCsv(enriched.map(x => x.player))}>
            <Icon name="download" size={15} />
            Export CSV
          </button>
          <button type="button" className="btn sm" onClick={() => setSquadAddModal('csv')}>
            <Icon name="upload" size={15} />
            Import CSV Oval-e
          </button>
          <button
            type="button"
            className="btn sm primary"
            data-tour="squad-add-player-btn"
            data-tour-id="squad-add-player-btn"
            onClick={() => {
              if (isTourActive) {
                setSquadAddModal('manual', getDemoRecruitPrefill(demoSession.club?.slug))
                emitTourAction('squad_add_player_clicked')
              } else {
                setSquadAddModal('manual')
              }
            }}
          >
            <Icon name="plus" size={15} />
            Ajouter un joueur
          </button>
        </div>
      </div>

      {/* Barre recherche + filtres synchronisés avec le Dashboard */}
      <div className="stack" style={{ gap: 12 }}>
        <div className="search-box">
          <Icon name="search" size={17} />
          <input
            type="search"
            placeholder="Chercher un joueur, un poste, une provenance…"
            aria-label="Chercher un joueur"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setSearch('')} aria-label="Effacer">
              <Icon name="close" size={13} />
            </button>
          )}
        </div>

        <div className="row-between" style={{ gap: 10 }}>
          <Seg
            ariaLabel="Filtrer par ligne"
            value={ligneFilter}
            onChange={setLigneFilter}
            options={[
              { value: 'all', label: 'Tous', count: scoped.length },
              { value: 'Avant', label: 'Avant', count: scoped.filter(p => p.ligne === 'Avant').length },
              { value: 'Trois-quarts', label: 'Trois-quarts', count: scoped.filter(p => p.ligne === 'Trois-quarts').length }
            ]}
          />

          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="chip"
              aria-pressed={onlyPasserelles}
              onClick={() => setOnlyPasserelles(v => !v)}
            >
              Passerelles ({passerellesCount})
            </button>
            <select
              aria-label="Filtrer par statut médical effectif"
              className="select"
              style={{ width: 'auto', minHeight: 34, padding: '4px 12px', borderRadius: 999 }}
              value={squadStatutFilter}
              onChange={e => setSquadStatutFilter(e.target.value as 'all' | StatutEffectif)}
            >
              <option value="all">Tous statuts</option>
              <option value="Apte">Apte</option>
              <option value="Reprise aménagée">Reprise aménagée</option>
              <option value="Indisponible">Indisponible</option>
              <option value="Carton Bleu FFR">Carton Bleu FFR</option>
            </select>
            {squadStatutFilter !== 'all' && (
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setSquadStatutFilter('all')}
              >
                Réinitialiser statut
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Liste joueurs groupée */}
      {enriched.length === 0 ? (
        <div className="empty-state">Aucun joueur ne correspond aux critères sélectionnés.</div>
      ) : (
        <div className="list-card">
          {enriched.map(({ player, eff, load }, idx) => {
            const age = calcAge(player.dateNaissance)
            const otherTeams = passerelleOtherTeamsLabel(player, teamScope)
            const gabarit = [
              player.anthropometrie.tailleCm ? `${player.anthropometrie.tailleCm} cm` : null,
              player.anthropometrie.poidsKg ? `${player.anthropometrie.poidsKg} kg` : null,
              age !== null ? `${age} ans` : null
            ]
              .filter(Boolean)
              .join(' · ')
            const isTourRow = hasCreatedInList
              ? player.id === demoCreatedPlayerId
              : idx === 0

            return (
              <button
                key={player.id}
                type="button"
                className="li"
                data-tour={isTourRow ? 'squad-player-row' : undefined}
                onClick={() => {
                  emitTourAction('player_sheet_opened')
                  openPlayerSheet(player.id)
                }}
              >
                <Avatar player={player} statut={eff.statut} />
                <span className="li-main">
                  <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <b>{player.nomComplet}</b>
                    {player.nationalite.codeDrapeau !== null && (
                      <FlagIcon code={player.nationalite.codeDrapeau} />
                    )}
                    {player.roles.map(r => (
                      <span
                        key={r}
                        className={`pill ${isCaptainRole(r) ? 'captain' : 'muted'}`}
                        style={{ fontSize: 10.5, padding: '1px 7px' }}
                      >
                        {r}
                      </span>
                    ))}
                    {player.recrue2026 && (
                      <span className="pill muted" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                        Recrue 2026
                      </span>
                    )}
                    {player.equipeIds.length > 1 && (
                      <span className="pill blue" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                        Passerelle · {otherTeams}
                      </span>
                    )}
                  </span>
                  <span>
                    {player.poste} · {player.equipeIds.map(id => TEAM_SHORT[id]).join(' / ')}
                    {gabarit ? ` · ${gabarit}` : ''}
                    {load.acwr !== null ? ` · ACWR ${nf(load.acwr, 2)}` : ''}
                  </span>
                </span>
                <span className="li-end">
                  <StatusPill statut={eff.statut} isDemo={eff.isDemoStatus} badge={eff.badge} />
                  <Icon name="chevr" size={14} />
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Mention discrète obligatoire sans page active */}
      <div className="ovale-footer-note">
        <div>
          <strong>Autres catégories prêtes via import CSV Oval-e</strong>
          <div className="small muted" style={{ marginTop: 2 }}>
            {CATEGORIES_NON_CHARGEES.liste.join(' · ')}
          </div>
        </div>
        <button type="button" className="btn sm ghost" onClick={() => setSquadAddModal('csv')}>
          <Icon name="upload" size={14} />
          Importer CSV Oval-e
        </button>
      </div>

      {squadAddModal && (
        <AddPlayerModal
          initialMode={squadAddModal}
          prefill={isTourActive ? demoAddPlayerPrefill : null}
          isTourActive={isTourActive}
          onClose={() => setSquadAddModal(null)}
        />
      )}
    </div>
  )
}
