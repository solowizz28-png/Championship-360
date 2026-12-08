
-- Player lifecycle database tests.
-- Run after all standard migrations.
-- Any failure stops the script with an error.

\set ON_ERROR_STOP on
\pset tuples_only on

-- Helper: verify that a statement fails with the expected SQLSTATE.
create function pg_temp.expect_sqlstate(
  stmt text,
  label text,
  expected_state text
) returns void
language plpgsql as $f$
declare
  actual_state text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics actual_state = returned_sqlstate;

    if actual_state = expected_state then
      return;
    end if;

    raise exception
      'WRONG ERROR for "%": expected SQLSTATE %, received %',
      label, expected_state, actual_state;
  end;

  raise exception 'EXPECTED AN ERROR BUT NONE HAPPENED: %', label;
end;
$f$;


-- ------------------------------------------------------------
-- 1. Test fixtures
-- ------------------------------------------------------------

insert into countries (code, name, timezone)
values ('LC', 'Lifecycle Test Country', 'Africa/Lagos');

insert into seasons (id, country_code, number, status)
values (
  '14000000-0000-4000-8000-000000000001',
  'LC',
  1,
  'active'
);

insert into players (
  id,
  role_group,
  given_name,
  family_name,
  birth_season,
  nationality,
  source
)
values (
  '14000000-0000-4000-8000-000000000002',
  'outfield',
  'Lifecycle',
  'Testplayer',
  -20,
  'LC',
  'worldgen'
);


-- ------------------------------------------------------------
-- 2. Hidden lifecycle traits
-- ------------------------------------------------------------

-- Existing trait columns remain required.
-- The two new lifecycle traits must default to neutral values.
insert into player_traits (
  player_id,
  natural_fitness,
  injury_proneness,
  consistency,
  professionalism,
  ambition,
  leadership,
  temperament
)
values (
  '14000000-0000-4000-8000-000000000002',
  5, 5, 5, 5, 5, 5, 5
);

do $$
begin
  if (
    select ageing_resilience
    from player_traits
    where player_id = '14000000-0000-4000-8000-000000000002'
  ) <> 5 then
    raise exception 'ageing_resilience should default to 5';
  end if;

  if (
    select retirement_tendency
    from player_traits
    where player_id = '14000000-0000-4000-8000-000000000002'
  ) <> 5 then
    raise exception 'retirement_tendency should default to 5';
  end if;
end;
$$;

select pg_temp.expect_sqlstate(
  $q$
    update player_traits
    set ageing_resilience = 0
    where player_id = '14000000-0000-4000-8000-000000000002'
  $q$,
  'ageing resilience below minimum',
  '23514'
);

select pg_temp.expect_sqlstate(
  $q$
    update player_traits
    set retirement_tendency = 11
    where player_id = '14000000-0000-4000-8000-000000000002'
  $q$,
  'retirement tendency above maximum',
  '23514'
);

-- Valid individual values can be stored.
update player_traits
set ageing_resilience = 8,
    retirement_tendency = 3
where player_id = '14000000-0000-4000-8000-000000000002';


-- ------------------------------------------------------------
-- 3. Persistent fractional skill ageing pressure
-- ------------------------------------------------------------

insert into player_skill_ageing (
  player_id,
  skill_code,
  accumulated_pressure,
  updated_season
)
values (
  '14000000-0000-4000-8000-000000000002',
  'pace',
  0.37500000,
  1
);

-- Multiple skills for the same player are allowed.
insert into player_skill_ageing (
  player_id,
  skill_code,
  accumulated_pressure,
  updated_season
)
values (
  '14000000-0000-4000-8000-000000000002',
  'stamina',
  0.62500000,
  1
);

do $$
begin
  if (
    select accumulated_pressure
    from player_skill_ageing
    where player_id = '14000000-0000-4000-8000-000000000002'
      and skill_code = 'pace'
  ) <> 0.37500000 then
    raise exception 'fractional pace pressure was not preserved';
  end if;

  if (
    select count(*)
    from player_skill_ageing
    where player_id = '14000000-0000-4000-8000-000000000002'
  ) <> 2 then
    raise exception 'separate skill pressure records were not preserved';
  end if;
end;
$$;

select pg_temp.expect_sqlstate(
  $q$
    insert into player_skill_ageing (
      player_id, skill_code, accumulated_pressure, updated_season
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      'finishing',
      -0.1,
      1
    )
  $q$,
  'negative ageing pressure',
  '23514'
);

select pg_temp.expect_sqlstate(
  $q$
    insert into player_skill_ageing (
      player_id, skill_code, accumulated_pressure, updated_season
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      'finishing',
      0.1,
      0
    )
  $q$,
  'non-positive updated season',
  '23514'
);

select pg_temp.expect_sqlstate(
  $q$
    insert into player_skill_ageing (
      player_id, skill_code, accumulated_pressure, updated_season
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      'pace',
      0.5,
      1
    )
  $q$,
  'duplicate player and skill pressure record',
  '23505'
);


-- ------------------------------------------------------------
-- 4. Permanent lifecycle event history
-- ------------------------------------------------------------

insert into player_lifecycle_events (
  player_id,
  season_id,
  event_type,
  player_age,
  ruleset_version,
  details
)
values (
  '14000000-0000-4000-8000-000000000002',
  '14000000-0000-4000-8000-000000000001',
  'ageing_applied',
  21,
  'lifecycle-test-v1',
  '{"test": true, "skills_processed": 2}'::jsonb
);

-- Different event types for the same player and season are allowed.
insert into player_lifecycle_events (
  player_id,
  season_id,
  event_type,
  player_age,
  ruleset_version,
  details
)
values (
  '14000000-0000-4000-8000-000000000002',
  '14000000-0000-4000-8000-000000000001',
  'retired',
  21,
  'lifecycle-test-v1',
  '{"test": true}'::jsonb
);

do $$
begin
  if (
    select count(*)
    from player_lifecycle_events
    where player_id = '14000000-0000-4000-8000-000000000002'
      and season_id = '14000000-0000-4000-8000-000000000001'
  ) <> 2 then
    raise exception 'both distinct lifecycle event types should be recorded';
  end if;

  if (
    select details ->> 'skills_processed'
    from player_lifecycle_events
    where player_id = '14000000-0000-4000-8000-000000000002'
      and event_type = 'ageing_applied'
  ) <> '2' then
    raise exception 'lifecycle event JSON details were not preserved';
  end if;
end;
$$;

select pg_temp.expect_sqlstate(
  $q$
    insert into player_lifecycle_events (
      player_id,
      season_id,
      event_type,
      player_age,
      ruleset_version
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      '14000000-0000-4000-8000-000000000001',
      'ageing_applied',
      21,
      'lifecycle-test-v1'
    )
  $q$,
  'duplicate lifecycle event',
  '23505'
);

select pg_temp.expect_sqlstate(
  $q$
    insert into player_lifecycle_events (
      player_id,
      season_id,
      event_type,
      player_age,
      ruleset_version
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      '14000000-0000-4000-8000-000000000001',
      'unknown_event',
      21,
      'lifecycle-test-v1'
    )
  $q$,
  'unsupported lifecycle event type',
  '23514'
);

select pg_temp.expect_sqlstate(
  $q$
    insert into player_lifecycle_events (
      player_id,
      season_id,
      event_type,
      player_age,
      ruleset_version
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      '14000000-0000-4000-8000-000000000001',
      'ageing_applied',
      14,
      'lifecycle-test-v1'
    )
  $q$,
  'player age below minimum',
  '23514'
);

select pg_temp.expect_sqlstate(
  $q$
    insert into player_lifecycle_events (
      player_id,
      season_id,
      event_type,
      player_age,
      ruleset_version
    )
    values (
      '14000000-0000-4000-8000-000000000002',
      '14000000-0000-4000-8000-000000000001',
      'ageing_applied',
      21,
      '   '
    )
  $q$,
  'blank lifecycle ruleset version',
  '23514'
);


-- ------------------------------------------------------------
-- 5. Completion
-- ------------------------------------------------------------

select 'PLAYER LIFECYCLE DATABASE TESTS PASSED' as result;
