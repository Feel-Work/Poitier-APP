// Modale discrète « Infos club & staff » — Stade Poitevin Rugby (2026-2027)
// Affiche les indicateurs club (560–600+ licenciés, budget 600 000 €, réf. 2026-12-13),
// fiche club (code FFR 4388V, stades) et les 8 entrées staff (Préparateur physique : À renseigner).

import { TEAM_SHORT } from '../constants'
import { fmtNull, fmtToFill } from '../lib/format'
import { CATEGORIES_NON_CHARGEES, CLUB_INFO, META_INFO, STAFF_SEED } from '../lib/seed'
import { setClubInfoOpen } from '../store'
import { Sheet } from './ui'

export default function ClubInfoModal() {
  return (
    <Sheet
      title="Infos club & staff"
      subtitle={`${CLUB_INFO.nom} · Fondé en ${CLUB_INFO.anneeFondation} · Réf. sportive ${META_INFO.dateReferenceSportive}`}
      onClose={() => setClubInfoOpen(false)}
    >
      {/* Les 8 membres du staff */}
      <div className="stack" style={{ gap: 8 }}>
        <div className="row-between">
          <strong style={{ fontSize: 14 }}>Staff & Dirigeants ({STAFF_SEED.length})</strong>
          <span className="small muted">Saison {META_INFO.saison}</span>
        </div>
        <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
          {STAFF_SEED.map(st => (
            <div key={st.id} className="li noava" style={{ minHeight: 50, paddingBlock: 10 }}>
              <span className="li-main">
                <b style={{ color: st.nomComplet ? 'var(--text-primary)' : 'var(--warn-ink)' }}>
                  {fmtToFill(st.nomComplet)}
                </b>
                <span>
                  {st.role}
                  {st.equipeIds.length
                    ? ` · ${st.equipeIds.map(id => TEAM_SHORT[id]).join(', ')}`
                    : ''}
                </span>
              </span>
              <span className="li-end">
                <span className={`pill ${st.nomComplet ? 'muted' : 'warn'}`}>
                  {fmtNull(st.statut)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="small muted">
        <strong>Autres catégories prêtes via import CSV Oval-e :</strong>{' '}
        {CATEGORIES_NON_CHARGEES.liste.join(' · ')}.
      </div>
    </Sheet>
  )
}
