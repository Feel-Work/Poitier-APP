# Règles permanentes — Stade Poitevin Rugby (2026-2027)

## Workspace & Fichiers
- **Workspace :** racine `./`. Tout code généré va à la racine `./`, **jamais** dans `./refs/`.
- **`./refs/` :** lecture seule. Ignorer `node_modules`, `.venv`, `venv`, `.git`, `.next`, `dist`, `dist-demo`, `build`, `__pycache__`.
- **`./data/spr-seed.json` :** jamais écrasé ni affiché en entier (lecture ciblée).
- **Stockage :** direct dans **Supabase** (`supabase/schema.sql`), zéro Google Sheets.

## Stack
- Vite 5 + React 18 + TypeScript strict (`tsc --noEmit`) + CSS natif via tokens `:root` (aucun framework CSS).
- `npm run build` (PWA `dist/`) et `npm run build:demo` (singlefile `dist-demo/index.html`).

## Direction Artistique (SPR)
- **Dark-First mat** sans néon ni glow, sans mascotte cartoon.
- **Tokens :**
  - Fonds : `#0B0C0E` (canvasDark), `#15171C` (surface), `#1E2129` (surfaceElevated), `#2A2F3A` (border)
  - Textes : `#F8F9FA` (textPrimary), `#9CA3AF` (textSecondary), `#FFFFFF` (primaryOnDark), `#0B0C0E` (primaryOnLight)
  - Micro-accent : `#D9232E` (**< 5 %** de la surface UI) · Capitaine : `#C8A96A`
  - Statuts : `#22C55E` (Apte), `#F59E0B` (Aménagé), `#EF4444` (Indisponible), `#2563EB` (Carton Bleu FFR)

## Règles produit & Exclusions
- **Navigation plate :** 6 onglets maximum, zéro sous-menu caché.
- **4 équipes actives uniquement** (`many-to-many` via `equipeIds`). Aucune page pour `categoriesNonChargees` (mention : *« Autres catégories prêtes via import CSV Oval-e »*).
- **Exclusions strictes :** musculation, calculateur 1RM, GPS/capteurs, tests labo (NordBord, IMTP, force cervicale, plis cutanés), catégories jeunes/loisir vides, chat, fil social, boutique, billetterie, finance, vidéo, matrice complexe de droits.
- **Champs `null` :** affichés `—` ou `À renseigner`.
- **Transparence démo :** badge `DONNÉE DÉMO` / `SIMULATION DÉMO` obligatoire sur tout `isDemo: true`.
- **Zéro trace** des clubs d'Amiens ni des autres clubs de Poitiers (RCPO, PEC, ASC Poitiers).
