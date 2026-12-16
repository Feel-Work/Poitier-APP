// Modale discrète « Infos club & staff » — Stade Poitevin Rugby (2026-2027)
// Affiche les indicateurs club (560–600+ licenciés, budget 600 000 €, réf. 2026-12-13),
// fiche club (code FFR 4388V, stades) et les 8 entrées staff (Préparateur physique : À renseigner).

import { TEAM_SHORT } from '../constants'
import { fmtEuros, fmtNull, fmtToFill } from '../lib/format'
import { CATEGORIES_NON_CHARGEES, CLUB_INFO, META_INFO, STAFF_SEED } from '../lib/seed'
import { setClubInfoOpen } from '../store'
import { Sheet } from './ui'

export default function ClubInfoModal() {
  const ind = CLUB_INFO.indicateurs
  const stade = CLUB_INFO.stadePrincipal

  return (
    <Sheet
      title="Infos club & staff"
      subtitle={`${CLUB_INFO.nom} · Fondé en ${CLUB_INFO.anneeFondation} · Réf. sportive ${META_INFO.dateReferenceSportive}`}
      onClose={() => setClubInfoOpen(false)}
    >
      {/* Indicateurs clés club */}
      <div className="form-grid cols-3">
        <div className="card-elev">
          <div className="small muted">Licenciés</div>
          <div className="kpi-value" style={{ fontSize: 22, marginTop: 3 }}>
            {ind.licenciesAffiche}
          </div>
          <div className="small muted num">FFR 24/25 : {ind.licenciesFFR2024_2025}</div>
        </div>
        <div className="card-elev">
          <div className="small muted">Budget club</div>
          <div className="kpi-value" style={{ fontSize: 22, marginTop: 3 }}>
            {fmtEuros(ind.budgetEuros2025_2026)}
          </div>
          <div className="small muted">Saison 2025-2026</div>
        </div>
        <div className="card-elev">
          <div className="small muted">Affiliation FFR</div>
          <div className="kpi-value" style={{ fontSize: 22, marginTop: 3 }}>
            {CLUB_INFO.codeFFR}
          </div>
          <div className="small muted num">ID fédéral {CLUB_INFO.idFederalFFR}</div>
        </div>
      </div>

      {/* Fiche administrative & coordonnées */}
      <div className="card-elev stack" style={{ gap: 6 }}>
        <strong style={{ fontSize: 13.5 }}>Identité & Coordonnées</strong>
        <div className="form-grid cols-2 small">
          <div>
            <span className="muted">Ligue / Comité : </span>
            <strong>
              {CLUB_INFO.ligue} · {CLUB_INFO.comite}
            </strong>
          </div>
          <div>
            <span className="muted">Date de référence : </span>
            <strong className="num">{META_INFO.dateReferenceSportive}</strong>
          </div>
          <div>
            <span className="muted">Adresse : </span>
            <strong>{CLUB_INFO.adresse}</strong>
          </div>
          <div>
            <span className="muted">Téléphone : </span>
            <strong className="num">{CLUB_INFO.telephone}</strong>
          </div>
          <div>
            <span className="muted">Email : </span>
            <strong>{CLUB_INFO.email}</strong>
          </div>
          <div>
            <span className="muted">Emblème : </span>
            <strong>{CLUB_INFO.embleme.nom}</strong>
          </div>
        </div>
      </div>

      {/* Stades & Installations */}
      <div className="card-elev stack" style={{ gap: 8 }}>
        <strong style={{ fontSize: 13.5 }}>Installations & Terrains (gazon naturel)</strong>
        <div className="small">
          <div>
            <strong>{stade.nom}</strong> — {stade.adresse}
          </div>
          <div className="muted">
            {stade.surface} · {stade.eclaire ? 'Éclairé' : 'Non éclairé'} · Tribunes{' '}
            {stade.capaciteTribunes.toLocaleString('fr-FR')} places (capacité globale historique{' '}
            {stade.capaciteGlobaleHistorique.toLocaleString('fr-FR')})
          </div>
        </div>
        {CLUB_INFO.terrainsAnnexes.map(t => (
          <div key={t.nom} className="small" style={{ paddingTop: 6, borderTop: '0.5px solid var(--sep)' }}>
            <div>
              <strong>{t.nom}</strong> — {t.adresse}
            </div>
            <div className="muted">
              {t.surface} · {t.nombreTerrains} terrains · {t.eclaire ? 'Éclairés' : 'Non éclairés'}
            </div>
          </div>
        ))}
      </div>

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
