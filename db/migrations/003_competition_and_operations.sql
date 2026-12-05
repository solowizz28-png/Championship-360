-- Migration 003: competitions, fixtures, events, standings, tactics, operations.

create table competitions (
  id uuid primary key default gen_random_uuid(),
  country_code text not null references countries (code),
  kind text not null check (kind in ('league', 'cup')),
  name text not null,
  tier smallint check (tier between 1 and 4),
  unique (country_code, name),
  check ((kind = 'league') = (tier is not null))
);

create table competition_seasons (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions (id),
  season_id uuid not null references seasons (id),
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'completed')),
  unique (competition_id, season_id)
);

create table competition_entries (
  competition_season_id uuid not null references competition_seasons (id),
  club_id uuid not null references clubs (id),
  slot smallint not null,
  primary key (competition_season_id, club_id),
  unique (competition_season_id, slot)
);

create table fixtures (
  id uuid primary key default gen_random_uuid(),
  competition_season_id uuid not null references competition_seasons (id),
  matchday integer not null check (matchday > 0),
  scheduled_at timestamptz not null,
  home_club_id uuid not null references clubs (id),
  away_club_id uuid not null references clubs (id),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'lineup_locked', 'simulating', 'completed', 'postponed', 'void')),
  home_goals smallint check (home_goals >= 0),
  away_goals smallint check (away_goals >= 0),
  seed bigint not null,
  engine_version text,
  ruleset_version integer,
  completed_at timestamptz,
  check (home_club_id <> away_club_id),
  check ((status = 'completed')
    = (home_goals is not null and away_goals is not null and completed_at is not null)),
  unique (competition_season_id, matchday, home_club_id),
  unique (competition_season_id, matchday, away_club_id)
);

create table fixture_lineup_players (
  fixture_id uuid not null references fixtures (id) on delete cascade,
  club_id uuid not null references clubs (id),
  player_id uuid not null references players (id),
  slot_index smallint not null check (slot_index >= 0),
  position_code text not null references positions (code),
  is_starter boolean not null,
  sub_order smallint,
  primary key (fixture_id, player_id),
  unique (fixture_id, club_id, slot_index)
);

-- Not partitioned yet. We partition by season when volumes require it.
create table fixture_events (
  fixture_id uuid not null references fixtures (id) on delete cascade,
  seq integer not null check (seq >= 0),
  match_minute smallint not null check (match_minute between 0 and 130),
  match_second smallint not null check (match_second between 0 and 59),
  type text not null,
  club_id uuid references clubs (id),
  player_id uuid references players (id),
  player2_id uuid references players (id),
  x smallint check (x between 0 and 100),
  y smallint check (y between 0 and 100),
  zone smallint,
  outcome text,
  primary key (fixture_id, seq)
);

create table standings (
  competition_season_id uuid not null,
  club_id uuid not null,
  played integer not null default 0 check (played >= 0),
  won integer not null default 0 check (won >= 0),
  drawn integer not null default 0 check (drawn >= 0),
  lost integer not null default 0 check (lost >= 0),
  goals_for integer not null default 0 check (goals_for >= 0),
  goals_against integer not null default 0 check (goals_against >= 0),
  points integer not null default 0 check (points >= 0),
  position smallint,
  primary key (competition_season_id, club_id),
  foreign key (competition_season_id, club_id)
    references competition_entries (competition_season_id, club_id),
  check (won + drawn + lost = played),
  check (points = won * 3 + drawn)
);

create table club_tactics (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs (id),
  version integer not null check (version > 0),
  formation_code text not null,
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (club_id, version)
);

create table player_season_stats (
  player_id uuid not null references players (id),
  competition_season_id uuid not null references competition_seasons (id),
  appearances integer not null default 0 check (appearances >= 0),
  minutes integer not null default 0 check (minutes >= 0),
  goals integer not null default 0 check (goals >= 0),
  assists integer not null default 0 check (assists >= 0),
  yellow_cards integer not null default 0 check (yellow_cards >= 0),
  red_cards integer not null default 0 check (red_cards >= 0),
  primary key (player_id, competition_season_id)
);

create table season_transition_steps (
  season_id uuid not null references seasons (id),
  step text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'done')),
  started_at timestamptz,
  finished_at timestamptz,
  primary key (season_id, step)
);

create table audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'
);

create function forbid_audit_change() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

create trigger audit_log_append_only
  before update or delete on audit_log
  for each row execute function forbid_audit_change();
