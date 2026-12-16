# Plan d'architecture — Stade Poitevin Rugby (2026-2027)

## 1. Stack & Stockage retenus
- **Frontend :** React 18.3 + TypeScript 5.6 strict (`tsc --noEmit`) + Vite 5.4 + CSS natif par tokens `:root` (zéro framework CSS).
- **Livrables :** PWA (`npm run build` → `dist/`) + démo autonome (`npm run build:demo` → `dist-demo/index.html`).
- **Base de données :** stockage direct dans **Supabase** (`supabase/schema.sql`), zéro Google Sheets. Mode démo autonome en mémoire si `VITE_SUPABASE_*` absent.

## 2. Navigation plate (6 onglets) & Modules conditionnels
1. **Tableau de bord** — Disponibilité, alertes, bilans des 4 équipes actives, staff SPR, météo Poitiers (Stade Paul-Rébeilleau) en panneau coulissant gauche.
2. **Effectif** — 67 joueurs (`many-to-many` via `equipeIds`, 8 passerelles), fiches joueurs, ajout manuel + import/export CSV Oval-e, mention *« Autres catégories prêtes via import CSV Oval-e »*.
3. **Médical** — 1 onglet avec 2 sous-onglets visibles : **Blessés** (taxonomie rugby) + **Carton Bleu FFR 2026-2027** (tranches ≥ 19 / < 19, récidives 12 mois, 6 paliers GRTP).
4. **Tests physiques** — Strictement les **6 tests terrain** (`Bronco 1 200 m`, `30-15 IFT`, `Yo-Yo IR1`, `Sprints 10/20/40 m`, `Test 505 G/D`, `Broad Jump`).
5. **Matchs** — Calendrier & résultats Fédérale 3 Poule 14, Classement Poule 14, Feuille de match / Compo (`15+7` ou `10`, contrôle médical, export PDF A4).
6. **Charge & Wellness** — Indice de Hooper (1–7), sRPE (Borg CR-10 × durée), ACWR (7j/28j).

### Modules conditionnels
- **(a) Wellness Hooper + sRPE / ACWR :** `OUI`
- **(b) Feuille de match / Compo :** `OUI`
- **(c) Bascule Light Mode :** `OUI`
- **(d) Ajout manuel joueur / import CSV :** `OUI`

## 3. Carte des fichiers clés dans `./refs/`
- **Coque, navigation, thème & filtre multi-équipes :**
  - `refs/goth-perform/src/App.tsx`
  - `refs/goth-perform/src/components/ScopePicker.tsx`
  - `refs/asc-performance/src/styles.css`
- **Tableau de bord & Météo :**
  - `refs/rca-suivi/src/views/Home.tsx`
  - `refs/rca-suivi/src/lib/meteo.ts`
- **Effectif, fiches joueurs, ajout manuel & import CSV :**
  - `refs/rca-suivi/src/components/PlayerSheet.tsx`
  - `refs/asc-performance/src/views/Pilot.tsx` (`AddPlayerSheet`)
  - `refs/rca-suivi/src/components/ImportPlayers.tsx`
- **Médical (Blessures rugby + Carton Bleu FFR) :**
  - `refs/rca-suivi/src/components/InjuryFields.tsx` & `refs/rca-suivi/src/constants.ts`
  - `refs/goth-perform/src/views/Medical.tsx` & `refs/goth-perform/src/lib/calc.ts`
- **Tests physiques terrain :**
  - `refs/rca-suivi/src/views/Perf.tsx` & `refs/rca-suivi/src/lib/perf.ts`
  - `refs/goth-perform/src/views/PhysicalTests.tsx`
- **Matchs, Classement & Feuille de match :**
  - `refs/rca-suivi/src/views/Matchs.tsx` & `refs/rca-suivi/src/lib/matchSheet.ts`
  - `refs/goth-perform/src/views/LineupWeek.tsx` & `refs/goth-perform/src/lib/pdf.ts`
- **Charge interne (sRPE / ACWR) & Wellness Hooper :**
  - `refs/rca-suivi/src/lib/load.ts` & `refs/rca-suivi/src/views/RpeQuotidienne.tsx`
  - `refs/asc-performance/src/lib/calc.ts` & `refs/goth-perform/src/views/Forms.tsx`

## 4. Checklist des étapes 1 à 3
- [x] **Étape 1 — Socle, DA, Tableau de bord & Effectif :** socle Vite/React/TS + `supabase/schema.sql`, tokens DA exacts (`GEMINI.md`) + blason inversé blanc sur fond sombre + police blason (*Marcellus* / *Philosopher*), sélecteur persistant 4 équipes (`many-to-many`), pied de page + modale *Infos club & staff* (`560–600+ licenciés`, `600 000 €`, réf. `2026-12-13`, 8 staff), Dashboard par équipe avec filigrane *La Grand'Goule*, météo Poitiers gazon naturel, 4 compteurs cliquables vers Effectif pré-filtré, alertes conditionnelles, Prochain match / mention FFR Oval-e, Effectif & Fiches joueurs null-safe (drapeau conditionnel `codeDrapeau !== null`, stats réelles 2026-2027 sans recalcul).
- [x] **Étape 2 — Modules Médical, Tests physiques, Matchs & Charge :** Blessés (actives/clôturées séparées, ajout/édition/clôture avec Dr Alain Verneau) + Carton Bleu FFR 2026-2027 (inférence d'âge / note Oval-e, 4 scénarios de dates seuils dont J+90–180 + bannière avis neurologue sur 3e+, checklist GRTP 6 paliers interactive, verrouillage strict avant validations), 6 tests terrain uniquement (comparaison Août vs Décembre selon `meilleurSi`, barèmes Avants/Trois-quarts & H/F Bronco, MAS m/s + km/h, Sprint Momentum uniquement si poids renseigné, Asymétrie 505), branchement complet Fiche joueur, Calendrier/Classement Poule 14 (4 zones 1–3 / 4–5 / 1–8 / 9–10, `—` sur dates nulles, mention FFR/Oval-e sur les 3 autres équipes) + Feuille de match/Compo (15+7 / 10 avec blocage visuel automatique), Charge & Wellness (4 curseurs Hooper 1–7 + sRPE/ACWR) en stockage direct Supabase.
- [x] **Étape 3 — Audit final, polish & vérification navigateur :** audit lexical des termes/clubs exclus (0 trace), intégrité `./refs/` (non modifié, présent dans `.gitignore`) et `./data/spr-seed.json` (intact), `tsc --noEmit`, `npm run build` (`dist/`) et `npm run build:demo` (`dist-demo/index.html`) sans erreur, vérification navigateur complète desktop (`1440×900`) et mobile (`390×844`) sur toutes les vues (0 erreur console, 0 image cassée, 0 bouton mort, 0 débordement horizontal mobile, rendu mat `#D9232E` < 5 %, badges démo systématiques) et corrections ciblées vérifiées.
