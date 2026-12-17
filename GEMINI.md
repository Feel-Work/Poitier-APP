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
  - **Seule exception (demandée par le propriétaire) :** le dragon du rafraîchissement animé (`src/components/PullRefresh.tsx`, planche `src/assets/dragon/`). Il n'apparaît que dans la bande qui s'ouvre en tirant vers le bas (téléphone) ou en appuyant sur F5 (PC). Ne pas le supprimer, ne pas ajouter d'autre mascotte ailleurs.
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

## Rafraîchissement animé (dragon)
- Téléphone : en haut de page, tirer vers le bas ouvre une bande de 120 px ; au-delà de 78 px, lâcher lance le rafraîchissement. Pas dans un champ, une fenêtre ouverte ou une liste défilée.
- PC : F5 (ou Ctrl+R) rafraîchit les données avec l'animation au lieu de recharger la page ; Maj+F5 et Ctrl+F5 restent un vrai rechargement.
- Le rafraîchissement relance `initSupabaseSync()` et la météo.
- Ciel de nuit mat (pas de glow) ; le dragon (vidéo fournie, fond gris retiré, 24 images/s) entre par la droite, attrape le ballon venu de la gauche et sort à gauche, une seule fois. Si le rechargement n'est pas fini, la bande reste ouverte sur le ciel seul. « Moins d'animations » demandé par l'appareil : dragon immobile.
- Planche régénérable depuis la vidéo avec `scripts/dragon-atlas.py`.
