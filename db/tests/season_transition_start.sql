
-- Season transition start/resume database tests.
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

-- Each season uses its own country because the game permits
-- only one running season per country.

insert into countries (code, name, timezone)
values
  ('ST', 'Season Transition Test Country', 'Africa/Lagos'),
  ('SU', 'Season Transition Setup Test Country', 'Africa/Lagos'),
  ('SV', 'Season Transition Intermission Test Country', 'Africa/Lagos'),
  ('SW', 'Season Transition Resume Test Country', 'Africa/Lagos');

insert into seasons (id, country_code, number, status)
values
  ('15000000-0000-4000-8000-000000000001', 'ST', 1, 'active'),
  ('15000000-0000-4000-8000-000000000002', 'SU', 1, 'setup'),
  ('15000000-0000-4000-8000-000000000003', 'SV', 1, 'intermission'),
  ('15000000-0000-4000-8000-000000000004', 'SW', 1, 'transition');


-- ------------------------------------------------------------
-- 2. Starting an active season
-- ------------------------------------------------------------

do $$
declare
  v_result jsonb;
begin
  v_result := private.begin_season_transition(
    '15000000-0000-4000-8000-000000000001'
  );

  if v_result ->> 'status' <> 'started' then
    raise exception 'An active season should return started.';
  end if;

  if (v_result ->> 'stepCount')::integer <> 9 then
    raise exception 'Starting should create exactly nine steps.';
  end if;

  if (v_result ->> 'completedStepCount')::integer <> 0 then
    raise exception 'A new transition should have zero completed steps.';
  end if;

  if (
    select status
    from seasons
    where id = '15000000-0000-4000-8000-000000000001'
  ) <> 'transition' then
    raise exception 'The season should enter transition status.';
  end if;

  if (
    select count(*)
    from season_transition_steps
    where season_id = '15000000-0000-4000-8000-000000000001'
  ) <> 9 then
    raise exception 'All nine transition tracking rows should exist.';
  end if;
end;
$$;


-- ------------------------------------------------------------
-- 3. Verify all approved step names
-- ------------------------------------------------------------

do $$
declare
  v_actual text[];
  v_expected text[] := array[
    'finalise_competition',
    'promotion_relegation',
    'player_lifecycle',
    'review_human_clubs',
    'standardise_returned_clubs',
    'process_dissolved_clubs',
    'create_replacement_clubs',
    'prepare_allocation_pool',
    'generate_next_season_fixtures'
  ];
  v_expected_sorted text[];
begin
  select array_agg(step order by step)
  into v_actual
  from season_transition_steps
  where season_id = '15000000-0000-4000-8000-000000000001';

  select array_agg(step_name order by step_name)
  into v_expected_sorted
  from unnest(v_expected) as expected_steps(step_name);

  if v_actual is distinct from v_expected_sorted then
    raise exception 'The transition step names do not match the approved list.';
  end if;
end;
$$;


-- ------------------------------------------------------------
-- 4. Resuming an interrupted transition
-- ------------------------------------------------------------

-- Mark two steps as completed before retrying.
update season_transition_steps
set status = 'done',
    started_at = now(),
    finished_at = now()
where season_id = '15000000-0000-4000-8000-000000000001'
  and step in (
    'finalise_competition',
    'promotion_relegation'
  );

do $$
declare
  v_result jsonb;
begin
  v_result := private.begin_season_transition(
    '15000000-0000-4000-8000-000000000001'
  );

  if v_result ->> 'status' <> 'resumed' then
    raise exception 'An interrupted transition should return resumed.';
  end if;

  if (v_result ->> 'stepCount')::integer <> 9 then
    raise exception 'Resuming must retain exactly nine steps.';
  end if;

  if (v_result ->> 'completedStepCount')::integer <> 2 then
    raise exception 'Resuming should preserve the two completed steps.';
  end if;

  if (
    select count(*)
    from season_transition_steps
    where season_id = '15000000-0000-4000-8000-000000000001'
  ) <> 9 then
    raise exception 'Resuming must not create duplicate step records.';
  end if;

  if (
    select count(*)
    from season_transition_steps
    where season_id = '15000000-0000-4000-8000-000000000001'
      and status = 'done'
  ) <> 2 then
    raise exception 'Completed steps must not be reset.';
  end if;
end;
$$;


-- ------------------------------------------------------------
-- 5. Reject invalid season states
-- ------------------------------------------------------------

select pg_temp.expect_sqlstate(
  $$select private.begin_season_transition(
    '15000000-0000-4000-8000-000000000002'
  )$$,
  'season in setup cannot transition',
  'P0001'
);

select pg_temp.expect_sqlstate(
  $$select private.begin_season_transition(
    '15000000-0000-4000-8000-000000000003'
  )$$,
  'season in intermission cannot transition again',
  'P0001'
);

select pg_temp.expect_sqlstate(
  $$select private.begin_season_transition(
    '15000000-0000-4000-8000-000000000099'
  )$$,
  'unknown season cannot transition',
  'P0001'
);

select pg_temp.expect_sqlstate(
  $$select private.begin_season_transition(null)$$,
  'null season identifier',
  'P0001'
);


-- ------------------------------------------------------------
-- 6. Invalid season states remain unchanged
-- ------------------------------------------------------------

do $$
begin
  if (
    select status
    from seasons
    where id = '15000000-0000-4000-8000-000000000002'
  ) <> 'setup' then
    raise exception 'Rejected setup season must remain unchanged.';
  end if;

  if (
    select status
    from seasons
    where id = '15000000-0000-4000-8000-000000000003'
  ) <> 'intermission' then
    raise exception 'Rejected intermission season must remain unchanged.';
  end if;

  if exists (
    select 1
    from season_transition_steps
    where season_id in (
      '15000000-0000-4000-8000-000000000002',
      '15000000-0000-4000-8000-000000000003'
    )
  ) then
    raise exception 'Rejected seasons must not receive transition steps.';
  end if;
end;
$$;


-- ------------------------------------------------------------
-- 7. Reject unexpected extra transition steps safely
-- ------------------------------------------------------------

-- The existing table permits arbitrary step names. The coordinator
-- must reject a season containing an unexpected extra step.

insert into season_transition_steps (
  season_id,
  step,
  status
)
values (
  '15000000-0000-4000-8000-000000000004',
  'unexpected_step',
  'pending'
);

select pg_temp.expect_sqlstate(
  $$select private.begin_season_transition(
    '15000000-0000-4000-8000-000000000004'
  )$$,
  'unexpected transition step must be rejected',
  'P0001'
);

do $$
begin
  if (
    select status
    from seasons
    where id = '15000000-0000-4000-8000-000000000004'
  ) <> 'transition' then
    raise exception 'Failed transition attempt must roll back season changes.';
  end if;

  if (
    select count(*)
    from season_transition_steps
    where season_id = '15000000-0000-4000-8000-000000000004'
  ) <> 1 then
    raise exception 'Failed transition attempt must not leave partial step records.';
  end if;
end;
$$;


-- ------------------------------------------------------------
-- 8. Completion
-- ------------------------------------------------------------

select 'SEASON TRANSITION START TESTS PASSED' as result;

