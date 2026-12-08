
-- Migration 014: persistent player lifecycle data.
--
-- Stores hidden individual ageing and retirement traits,
-- accumulated skill-level ageing pressure, and lifecycle history.
--
-- Numerical ageing and retirement rules remain controlled by
-- the application rulesets. This migration does not set those rates.

-- ------------------------------------------------------------
-- 1. Hidden individual lifecycle traits
-- ------------------------------------------------------------

alter table public.player_traits
  add column ageing_resilience smallint not null default 5
    check (ageing_resilience between 1 and 10),
  add column retirement_tendency smallint not null default 5
    check (retirement_tendency between 1 and 10);

-- Existing players receive neutral baseline values.
-- New player generation must explicitly supply independently
-- generated deterministic values for both traits.


-- ------------------------------------------------------------
-- 2. Persistent fractional ageing pressure per player skill
-- ------------------------------------------------------------

create table public.player_skill_ageing (
  player_id uuid not null
    references public.players (id),
  skill_code text not null,
  accumulated_pressure numeric(12, 8) not null default 0
    check (accumulated_pressure >= 0),
  updated_season integer not null
    check (updated_season > 0),
  primary key (player_id, skill_code)
);

comment on table public.player_skill_ageing is
  'Persistent fractional age-related deterioration pressure for each individual player skill.';

comment on column public.player_skill_ageing.accumulated_pressure is
  'Fractional skill-point deterioration pressure retained between season transitions.';


-- ------------------------------------------------------------
-- 3. Permanent player lifecycle event history
-- ------------------------------------------------------------

create table public.player_lifecycle_events (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null
    references public.players (id),
  season_id uuid not null
    references public.seasons (id),
  event_type text not null
    check (event_type in (
      'ageing_applied',
      'retired'
    )),
  player_age smallint not null
    check (player_age between 15 and 100),
  ruleset_version text not null
    check (char_length(btrim(ruleset_version)) > 0),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),

  -- A retry cannot record the same lifecycle event twice.
  unique (player_id, season_id, event_type)
);

create index player_lifecycle_events_player_history
  on public.player_lifecycle_events (player_id, created_at);

create index player_lifecycle_events_season
  on public.player_lifecycle_events (season_id, event_type);

comment on table public.player_lifecycle_events is
  'Permanent, auditable history of player ageing and retirement events.';

comment on column public.player_lifecycle_events.details is
  'Structured event data, including relevant before-and-after values and retirement assessment results where applicable.';


-- ------------------------------------------------------------
-- 4. Restrict direct access to lifecycle records
-- ------------------------------------------------------------

-- PUBLIC exists in every PostgreSQL database.
revoke all on public.player_skill_ageing
  from public;

revoke all on public.player_lifecycle_events
  from public;

-- Supabase roles may not exist in the standalone PostgreSQL
-- test environment. Revoke their access when they are present.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.player_skill_ageing from anon';
    execute 'revoke all on public.player_lifecycle_events from anon';
  end if;

  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on public.player_skill_ageing from authenticated';
    execute 'revoke all on public.player_lifecycle_events from authenticated';
  end if;
end;
$$;
