-- Stade Poitevin Rugby (2026-2027) — Schéma Supabase direct (PostgreSQL / RLS)
-- Stockage 100 % direct dans Supabase (aucun Google Sheets).
-- Script idempotent : exécutable plusieurs fois sans erreur dans l'éditeur SQL Supabase.
-- Note RGPD (art. 9) : ne jamais présenter Supabase comme certifié HDS ; hébergement Europe recommandé.

create table if not exists public.spr_players (
  id text primary key,
  nom_complet text not null,
  prenom text not null,
  nom text not null,
  genre text not null check (genre in ('M', 'F')),
  equipe_principale_id text not null,
  equipe_ids text[] not null default '{}',
  passerelle boolean not null default false,
  poste text not null,
  ligne text not null check (ligne in ('Avant', 'Trois-quarts')),
  roles text[] not null default '{}',
  recrue_2026 boolean not null default false,
  provenance text,
  nationalite jsonb not null default '{}'::jsonb,
  date_naissance date,
  numero_licence text,
  anthropometrie jsonb not null default '{}'::jsonb,
  statut_medical_base text not null default 'Apte',
  motif_statut text,
  stats_2026_2027 jsonb not null default '{}'::jsonb,
  archived boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_injuries (
  id text primary key,
  joueur_id text not null references public.spr_players(id) on delete cascade,
  tissu text not null default 'Muscle',
  zone_anatomique text not null,
  cote text,
  grade text,
  type text not null,
  gravite text not null check (gravite in ('Légère', 'Modérée', 'Sévère')),
  contexte text not null default 'Match',
  phase text not null default 'Blessure' check (phase in ('Blessure', 'Réhab', 'Réathlé', 'Reprise', 'Clôturée')),
  date_debut date not null,
  date_retour_estimee date,
  statut text not null check (statut in ('Indisponible', 'Reprise aménagée', 'Clôturée')),
  referent_medical text not null default 'Dr Alain Verneau',
  note text,
  reathle_etapes text[] not null default '{}',
  suivi_reathle jsonb not null default '[]'::jsonb,
  is_demo boolean not null default false,
  closed boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.spr_injuries add column if not exists reathle_etapes text[] not null default '{}';
alter table public.spr_injuries add column if not exists suivi_reathle jsonb not null default '[]'::jsonb;

create table if not exists public.spr_concussions (
  id text primary key,
  joueur_id text not null references public.spr_players(id) on delete cascade,
  date_incident date not null,
  tranche_age text not null check (tranche_age in ('adulte_19_plus', 'jeune_moins_19')),
  recidive_numero integer not null default 1 check (recidive_numero >= 1),
  statut text not null,
  palier_actuel integer not null default 1 check (palier_actuel between 1 and 6),
  paliers_valides integer[] not null default '{}',
  dates_seuils jsonb not null default '{}'::jsonb,
  dernier_palier_at timestamptz,
  certificat_medical_recu boolean not null default false,
  avis_neurologue_recu boolean not null default false,
  validation_commission_regionale boolean not null default false,
  referent_medical text not null default 'Dr Alain Verneau',
  note text,
  reathle_etapes text[] not null default '{}',
  suivi_reathle jsonb not null default '[]'::jsonb,
  is_demo boolean not null default false,
  closed boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.spr_injuries add column if not exists reathle_etapes text[] not null default '{}';
alter table public.spr_injuries add column if not exists suivi_reathle jsonb not null default '[]'::jsonb;

create table if not exists public.spr_test_campaigns (
  id text primary key,
  nom text not null,
  date date not null,
  equipe_id text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_test_results (
  id text primary key,
  campagne_id text not null references public.spr_test_campaigns(id) on delete cascade,
  joueur_id text not null references public.spr_players(id) on delete cascade,
  date date not null,
  mesures jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_match_lineups (
  id text primary key,
  equipe_id text not null,
  match_id text not null,
  date_match date,
  adversaire text not null,
  lieu text not null,
  titulaires jsonb not null default '[]'::jsonb,
  finisseurs jsonb not null default '[]'::jsonb,
  temps_de_jeu jsonb not null default '{}'::jsonb,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_wellness_entries (
  id text primary key,
  joueur_id text not null references public.spr_players(id) on delete cascade,
  date date not null,
  sommeil integer not null check (sommeil between 1 and 7),
  fatigue integer not null check (fatigue between 1 and 7),
  stress integer not null check (stress between 1 and 7),
  courbatures integer not null check (courbatures between 1 and 7),
  total integer generated always as (sommeil + fatigue + stress + courbatures) stored,
  note text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_srpe_entries (
  id text primary key,
  joueur_id text not null references public.spr_players(id) on delete cascade,
  date date not null,
  type_seance text not null check (type_seance in ('Terrain', 'Match', 'Physique terrain', 'Récupération')),
  rpe numeric(3,1) not null check (rpe between 0 and 10),
  duree_min integer not null check (duree_min >= 0),
  charge_ua numeric(8,1) generated always as (rpe * duree_min) stored,
  note text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_discipline_cards (
  id text primary key,
  joueur_id text not null references public.spr_players(id) on delete cascade,
  equipe_id text not null,
  couleur text not null check (couleur in ('jaune', 'rouge')),
  date_match date not null,
  adversaire text not null,
  minute integer,
  motif text not null,
  statut text not null default 'Enregistré' check (statut in ('Enregistré', 'En commission', 'Suspendu', 'Purgé')),
  matchs_suspension integer,
  date_fin_suspension date,
  note text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_training_sessions (
  id text primary key,
  titre text not null,
  date date not null,
  heure text not null default '19:30',
  equipe_ids text[] not null default '{}',
  type_seance text not null check (type_seance in ('Terrain', 'Match', 'Physique terrain', 'Récupération')),
  terrain text not null,
  duree_min integer not null default 75 check (duree_min >= 0),
  rpe_cible numeric(3,1) not null default 6 check (rpe_cible between 0 and 10),
  charge_estimee_ua numeric(8,1) not null default 450,
  blocs jsonb not null default '[]'::jsonb,
  objectif text,
  statut text not null default 'Planifiée' check (statut in ('Planifiée', 'Réalisée')),
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_chat_channels (
  id text primary key,
  nom text not null,
  kind text not null check (kind in ('team', 'group', 'direct', 'staff')),
  equipe_id text,
  member_player_ids text[] not null default '{}',
  member_staff_names text[] not null default '{}',
  last_at timestamptz not null default now(),
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.spr_chat_messages (
  id text primary key,
  channel_id text not null references public.spr_chat_channels(id) on delete cascade,
  author_name text not null,
  author_role text not null default 'Staff',
  body text not null,
  created_at timestamptz not null default now(),
  edited boolean not null default false,
  reactions jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false
);

create table if not exists public.spr_chat_polls (
  id text primary key,
  channel_id text not null references public.spr_chat_channels(id) on delete cascade,
  question text not null,
  date_echeance text,
  author_name text not null,
  multiple boolean not null default false,
  closed boolean not null default false,
  options jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  is_demo boolean not null default false
);

-- Index opérationnels
create index if not exists idx_spr_injuries_joueur on public.spr_injuries(joueur_id);
create index if not exists idx_spr_concussions_joueur on public.spr_concussions(joueur_id);
create index if not exists idx_spr_discipline_cards_joueur on public.spr_discipline_cards(joueur_id, date_match desc);
create index if not exists idx_spr_training_sessions_date on public.spr_training_sessions(date desc);
create index if not exists idx_spr_chat_messages_channel on public.spr_chat_messages(channel_id, created_at);
create index if not exists idx_spr_chat_polls_channel on public.spr_chat_polls(channel_id, created_at);
create index if not exists idx_spr_test_results_campagne on public.spr_test_results(campagne_id);
create index if not exists idx_spr_test_results_joueur on public.spr_test_results(joueur_id);
create index if not exists idx_spr_wellness_joueur_date on public.spr_wellness_entries(joueur_id, date desc);
create index if not exists idx_spr_srpe_joueur_date on public.spr_srpe_entries(joueur_id, date desc);

-- Sécurité RLS simple (accès staff authentifié Supabase, sans matrice complexe de droits)
alter table public.spr_players enable row level security;
alter table public.spr_injuries enable row level security;
alter table public.spr_concussions enable row level security;
alter table public.spr_discipline_cards enable row level security;
alter table public.spr_training_sessions enable row level security;
alter table public.spr_chat_channels enable row level security;
alter table public.spr_chat_messages enable row level security;
alter table public.spr_chat_polls enable row level security;
alter table public.spr_test_campaigns enable row level security;
alter table public.spr_test_results enable row level security;
alter table public.spr_match_lineups enable row level security;
alter table public.spr_wellness_entries enable row level security;
alter table public.spr_srpe_entries enable row level security;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'spr_players',
    'spr_injuries',
    'spr_concussions',
    'spr_discipline_cards',
    'spr_training_sessions',
    'spr_chat_channels',
    'spr_chat_messages',
    'spr_chat_polls',
    'spr_test_campaigns',
    'spr_test_results',
    'spr_match_lineups',
    'spr_wellness_entries',
    'spr_srpe_entries'
  ]
  loop
    execute format('drop policy if exists "staff_all_%I" on public.%I', tbl, tbl);
    execute format(
      'create policy "staff_all_%I" on public.%I for all to authenticated using (true) with check (true)',
      tbl,
      tbl
    );
  end loop;
end $$;
