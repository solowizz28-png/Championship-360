\set ON_ERROR_STOP on

do $test$
declare
  n integer;
begin
  select count(*)
  into n
  from competitions
  where country_code = 'NG'
    and kind = 'league'
    and tier = 2
    and group_number = 2;

  if n <> 1 then
    raise exception 'Expected one Championship Group 2 competition, got %', n;
  end if;

  select count(*)
  into n
  from competition_entries e
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions c on c.id = cs.competition_id
  where c.country_code = 'NG'
    and c.tier = 2
    and c.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 20 then
    raise exception 'Expected 20 clubs in Championship Group 2, got %', n;
  end if;

  select count(*)
  into n
  from clubs c
  join competition_entries e on e.club_id = c.id
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions comp on comp.id = cs.competition_id
  where comp.tier = 2
    and comp.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 20 then
    raise exception 'Expected 20 distinct clubs in Group 2, got %', n;
  end if;

  select count(*)
  into n
  from registrations r
  join competition_entries e on e.club_id = r.club_id
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions comp on comp.id = cs.competition_id
  where comp.tier = 2
    and comp.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 440 then
    raise exception 'Expected 440 registered players in Group 2, got %', n;
  end if;

  select count(*)
  into n
  from player_condition pc
  join registrations r on r.player_id = pc.player_id
  join competition_entries e on e.club_id = r.club_id
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions comp on comp.id = cs.competition_id
  where comp.tier = 2
    and comp.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 440 then
    raise exception 'Expected 440 player condition records, got %', n;
  end if;

  raise notice 'ADDITIONAL GROUP DATABASE TESTS PASSED';
end
$test$;
-- Complete provisioning and retry Manager 41's original request.

do $provisioning_test$
declare
  v_request_id uuid := '20000000-0000-4000-8000-000000000041';
  v_profile_id uuid := '10000000-0000-4000-8000-000000000041';
  v_result jsonb;
  v_retry_result jsonb;
  n integer;
begin
  v_result := private.complete_group_provisioning(v_request_id);

  if v_result ->> 'status' <> 'group_provisioned' then
    raise exception 'Group provisioning did not complete: %', v_result;
  end if;

  if (v_result ->> 'tier')::integer <> 2
     or (v_result ->> 'groupNumber')::integer <> 2
     or (v_result ->> 'clubCount')::integer <> 20
     or (v_result ->> 'playerCount')::integer <> 440 then
    raise exception 'Provisioning returned incorrect group details: %', v_result;
  end if;

  v_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_result ->> 'status' <> 'allocated'
     or (v_result ->> 'tier')::integer <> 2
     or (v_result ->> 'groupNumber')::integer <> 2 then
    raise exception 'Manager 41 was not allocated to Championship Group 2: %',
      v_result;
  end if;

  v_retry_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_retry_result <> v_result then
    raise exception 'Successful allocation retry returned a different result';
  end if;

  select count(*)
    into n
  from club_season_control csc
  join competition_entries e on e.club_id = csc.club_id
  join competition_seasons cs
    on cs.id = e.competition_season_id
   and cs.season_id = csc.season_id
  join competitions c on c.id = cs.competition_id
  where csc.human_profile_id = v_profile_id
    and c.tier = 2
    and c.group_number = 2;

  if n <> 1 then
    raise exception 'Expected Manager 41 to control one Group 2 club, got %', n;
  end if;
  -- Manager 42 completes the same group provisioning handoff.
  v_request_id :=
    '20000000-0000-4000-8000-000000000042'::uuid;

  v_profile_id :=
    '10000000-0000-4000-8000-000000000042'::uuid;

  v_result := private.complete_group_provisioning(v_request_id);

  if v_result ->> 'status' <> 'group_provisioned'
     or (v_result ->> 'tier')::integer <> 2
     or (v_result ->> 'groupNumber')::integer <> 2 then
    raise exception 'Manager 42 provisioning did not complete: %', v_result;
  end if;

  v_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_result ->> 'status' <> 'allocated'
     or (v_result ->> 'tier')::integer <> 2
     or (v_result ->> 'groupNumber')::integer <> 2 then
    raise exception 'Manager 42 was not allocated to Championship Group 2: %',
      v_result;
  end if;

  v_retry_result := private.allocate_manager(
    v_request_id,
    v_profile_id,
    'NG'
  );

  if v_retry_result <> v_result then
    raise exception 'Manager 42 allocation retry returned a different result';
  end if;

  select count(*)
    into n
  from club_season_control csc
  join competition_entries e on e.club_id = csc.club_id
  join competition_seasons cs
    on cs.id = e.competition_season_id
   and cs.season_id = csc.season_id
  join competitions c on c.id = cs.competition_id
  where csc.human_profile_id = v_profile_id
    and c.tier = 2
    and c.group_number = 2;

  if n <> 1 then
    raise exception 'Expected Manager 42 to control one Group 2 club, got %', n;
  end if;

  raise notice 'GROUP PROVISIONING AND MANAGER ALLOCATION TESTS PASSED';
end
$provisioning_test$;
