
-- Migration 015: safe season-transition start and resume.
--
-- Moves an active season into transition and ensures that all
-- nine approved transition steps have persistent tracking rows.
--
-- The operation is transactional. Existing completed steps are
-- preserved so a retry cannot reset or repeat completed work.

create function private.begin_season_transition(
  p_season_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_season public.seasons%rowtype;
  v_step_count integer;
  v_done_count integer;
  v_result_status text;
begin
  if p_season_id is null then
    raise exception 'Season ID is required.';
  end if;

  -- Lock the season so two callers cannot start it simultaneously.
  select s.*
    into v_season
  from public.seasons s
  where s.id = p_season_id
  for update;

  if not found then
    raise exception 'Season does not exist.';
  end if;

  if v_season.status = 'intermission' then
    raise exception 'This season has already completed its transition.';
  end if;

  if v_season.status = 'setup' then
    raise exception 'A season in setup cannot enter transition.';
  end if;

  if v_season.status = 'active' then
    update public.seasons
    set status = 'transition'
    where id = p_season_id;

    v_result_status := 'started';
  else
    v_result_status := 'resumed';
  end if;

  -- Create missing tracking rows without resetting existing progress.
  insert into public.season_transition_steps (
    season_id,
    step,
    status
  )
  values
    (p_season_id, 'finalise_competition', 'pending'),
    (p_season_id, 'promotion_relegation', 'pending'),
    (p_season_id, 'player_lifecycle', 'pending'),
    (p_season_id, 'review_human_clubs', 'pending'),
    (p_season_id, 'standardise_returned_clubs', 'pending'),
    (p_season_id, 'process_dissolved_clubs', 'pending'),
    (p_season_id, 'create_replacement_clubs', 'pending'),
    (p_season_id, 'prepare_allocation_pool', 'pending'),
    (p_season_id, 'generate_next_season_fixtures', 'pending')
  on conflict (season_id, step) do nothing;

  -- Validate that the season has exactly the nine approved steps.
  select
    count(*),
    count(*) filter (where status = 'done')
  into
    v_step_count,
    v_done_count
  from public.season_transition_steps
  where season_id = p_season_id;

  if v_step_count <> 9 then
    raise exception
      'Season transition must contain exactly nine approved steps; found %.',
      v_step_count;
  end if;

  return jsonb_build_object(
    'status', v_result_status,
    'seasonId', p_season_id,
    'stepCount', v_step_count,
    'completedStepCount', v_done_count
  );
end;
$$;

-- This function is private server-side infrastructure.
-- It must never be callable by browser-facing roles.
revoke all on function private.begin_season_transition(uuid)
  from public;

comment on function private.begin_season_transition(uuid) is
  'Privately starts or resumes a season transition and ensures all nine approved transition steps have persistent tracking records.';
