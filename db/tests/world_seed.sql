-- Checks that a generated world loaded cleanly into an empty database.
\set ON_ERROR_STOP on
\pset tuples_only on

do $t$
declare
  n integer;
begin
  select count(*) into n from clubs;
  if n <> 80 then raise exception 'expected 80 clubs, got %', n; end if;

  select count(*) into n from club_control where state = 'pool' and controller_profile_id is null;
  if n <> 80 then raise exception 'expected 80 pool clubs, got %', n; end if;

  select count(*) into n from competitions where kind = 'league' and tier between 1 and 4;
  if n <> 4 then raise exception 'expected 4 leagues, got %', n; end if;

  if exists (
    select 1 from competition_entries group by competition_season_id having count(*) <> 20
  ) then raise exception 'every division should have 20 clubs'; end if;

  select count(*) into n from players;
  if n <> 1760 then raise exception 'expected 1760 players, got %', n; end if;
  select count(*) into n from players where role_group = 'gk';
  if n <> 160 then raise exception 'expected 160 goalkeepers, got %', n; end if;
  select count(*) into n from player_skills;
  if n <> 1760 then raise exception 'expected 1760 skill rows, got %', n; end if;
  select count(*) into n from player_traits;
  if n <> 1760 then raise exception 'expected 1760 trait rows, got %', n; end if;

  if exists (select 1 from registrations group by club_id having count(*) <> 22) then
    raise exception 'every club should have 22 registered players';
  end if;
  if exists (select 1 from registrations where to_day is not null) then
    raise exception 'all registrations should be open';
  end if;

  if exists (
    select p.id from players p
    left join player_positions pp on pp.player_id = p.id and pp.slot = 'primary'
    where pp.player_id is null
  ) then raise exception 'every player needs a primary position'; end if;

  select count(*) into n from player_positions where slot = 'secondary';
  if n < 400 or n > 800 then raise exception 'unexpected secondary position count %', n; end if;

  if exists (select 1 from players where bloom_profile is null or appearance_seed is null) then
    raise exception 'every generated player needs a bloom profile and appearance seed';
  end if;
  select count(distinct bloom_profile) into n from players;
  if n <> 3 then raise exception 'expected all three bloom profiles, got %', n; end if;

  if exists (
    select 1 from competition_entries e
    join clubs c on c.id = e.club_id
    group by e.competition_season_id
    having count(distinct c.short_code) <> 20
  ) then raise exception 'short codes must be unique inside a division'; end if;

  if exists (select 1 from player_skills where potential_si < 100 or potential_si > 1000) then
    raise exception 'potential out of range';
  end if;
end
$t$;

-- Manager allocation integration tests -----------------------------------

do $allocation_test$
declare
  i integer;
  v_profile_id uuid;
  v_request_id uuid;
  v_result jsonb;
  v_retry_result jsonb;
  v_first_result jsonb;
  v_expected_tier integer;
  n integer;
begin
  -- The generated world starts in setup. Activate its test season.
  update seasons
  set status = 'active'
  where country_code = 'NG'
    and number = 1;

  if not found then
    raise exception 'Expected generated Nigeria season 1';
  end if;

  -- Create 42 deterministic test profiles.
insert into profiles (id, display_name)
select
  ('10000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
  'Manager ' || g
from generate_series(1, 42) as g;

  -- First 20 managers must enter Premier.
  -- Managers 21-40 must enter Championship Group 1.
  for i in 1..40 loop
    v_profile_id :=
      ('10000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;

    v_request_id :=
      ('20000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;

    v_result := private.allocate_manager(
      v_request_id,
      v_profile_id,
      'NG'
    );

    if v_result ->> 'status' <> 'allocated' then
      raise exception 'Manager % was not allocated: %', i, v_result;
    end if;

        v_expected_tier := case when i <= 20 then 1 else 2 end;

    if (v_result ->> 'tier')::integer <> v_expected_tier then
      raise exception 'Manager % entered the wrong division: %', i, v_result;
    end if;

    if (v_result ->> 'groupNumber')::integer <> 1 then
      raise exception 'Manager % should enter Group 1: %', i, v_result;
    end if;

    -- Retry the first request. It must return the original result.
    if i = 1 then
      v_first_result := v_result;

      v_retry_result := private.allocate_manager(
        v_request_id,
        v_profile_id,
        'NG'
      );

      if v_retry_result <> v_first_result then
        raise exception 'Idempotent retry returned a different result';
      end if;
    end if;
  end loop;

  -- Manager 41 must request Championship Group 2.
  v_profile_id :=
    '10000000-0000-4000-8000-000000000041'::uuid;

  v_request_id :=
    '20000000-0000-4000-8000-000000000041'::uuid;

  v_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_result ->> 'status' <> 'group_required'
     or (v_result ->> 'tier')::integer <> 2
     or (v_result ->> 'groupNumber')::integer <> 2
     or (v_result ->> 'requiredClubCount')::integer <> 20 then
    raise exception 'Manager 41 should require Championship Group 2: %', v_result;
  end if;

  -- Retrying the group request must return the same response.
  v_retry_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_retry_result <> v_result then
    raise exception 'Group-required retry returned a different result';
  end if;
  -- Manager 42 must independently request the same missing group.
  v_profile_id :=
    '10000000-0000-4000-8000-000000000042'::uuid;

  v_request_id :=
    '20000000-0000-4000-8000-000000000042'::uuid;

  v_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_result ->> 'status' <> 'group_required'
     or (v_result ->> 'tier')::integer <> 2
     or (v_result ->> 'groupNumber')::integer <> 2 then
    raise exception 'Manager 42 should also require Championship Group 2: %',
      v_result;
  end if;

  v_retry_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_retry_result <> v_result then
    raise exception 'Manager 42 group-required retry returned a different result';
  end if;

  -- An already allocated manager cannot acquire a second club.
  v_profile_id :=
    '10000000-0000-4000-8000-000000000001'::uuid;

  v_result := private.allocate_manager(
    '30000000-0000-4000-8000-000000000001'::uuid,
    v_profile_id,
    'NG'
  );

  if v_result ->> 'status' <> 'already_managing' then
    raise exception 'An existing manager should be blocked from a second club: %', v_result;
  end if;

  -- Verify the actual database records.
  select count(*) into n
  from club_season_control;

  if n <> 40 then
    raise exception 'Expected 40 club-season controls, got %', n;
  end if;

  select count(*) into n
  from manager_tenures
  where ended_at is null;

  if n <> 40 then
    raise exception 'Expected 40 open manager tenures, got %', n;
  end if;

  select count(*) into n
  from club_control
  where state = 'human_active'
    and controller_profile_id is not null;

  if n <> 40 then
    raise exception 'Expected 40 human-controlled clubs, got %', n;
  end if;

  select count(*) into n
  from audit_log
  where action = 'manager_allocated';

  if n <> 40 then
    raise exception 'Expected 40 allocation audit records, got %', n;
  end if;

  -- Verify the division split.
  select count(*) into n
  from club_season_control csc
  join competition_entries e on e.club_id = csc.club_id
  join competition_seasons cs
    on cs.id = e.competition_season_id
   and cs.season_id = csc.season_id
  join competitions c on c.id = cs.competition_id
  where c.tier = 1;

  if n <> 20 then
    raise exception 'Expected 20 Premier managers, got %', n;
  end if;

  select count(*) into n
  from club_season_control csc
  join competition_entries e on e.club_id = csc.club_id
  join competition_seasons cs
    on cs.id = e.competition_season_id
   and cs.season_id = csc.season_id
  join competitions c on c.id = cs.competition_id
  where c.tier = 2;

  if n <> 20 then
    raise exception 'Expected 20 Championship managers, got %', n;
  end if;
end
$allocation_test$;

select 'MANAGER ALLOCATION TESTS PASSED' as result;

select 'WORLD SEED LOADED AND VERIFIED' as result;
