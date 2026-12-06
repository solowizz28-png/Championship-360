
-- Migration 007: transactional, server-side manager allocation.
--
-- The authenticated backend supplies the verified profile ID.
-- This function is private and is not executable by PUBLIC.
-- Group provisioning is deliberately separate: when a new group is
-- needed, this function returns group_required without making changes.

create schema if not exists private;
revoke all on schema private from public;

create table public.manager_allocation_requests (
  request_id uuid primary key,
  profile_id uuid not null references public.profiles (id),
  country_code text not null references public.countries (code),
  result jsonb not null,
  created_at timestamptz not null default now()
);

revoke all on public.manager_allocation_requests from public;

create function private.allocate_manager(
  p_request_id uuid,
  p_profile_id uuid,
  p_country_code text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_season_id uuid;
  v_result jsonb;
  v_group record;
  v_group_count integer;
  v_human_count integer;
  v_has_human_capacity boolean;
  v_candidate_club_id uuid;
  v_selected_club_id uuid;
  v_selected_competition_id uuid;
  v_selected_competition_season_id uuid;
  v_selected_tier integer;
  v_selected_group_number integer;
  v_next_group_number integer;
  v_maximum_groups integer;
  v_tier integer;
  v_existing_profile_id uuid;
  v_existing_country_code text;
begin
  if p_request_id is null or p_profile_id is null or p_country_code is null then
    raise exception 'Request ID, profile ID and country code are required.';
  end if;

  -- Serialize retries of the same request, even if they arrive through
  -- different backend workers.
  perform pg_advisory_xact_lock(
    hashtextextended('manager-request:' || p_request_id::text, 0)
  );

  -- Serialize all manager allocations in the same country.
  perform pg_advisory_xact_lock(
    hashtextextended('manager-country:' || p_country_code, 0)
  );

  -- Return the original result if this request was already processed.
  select r.result, r.profile_id, r.country_code
    into v_result, v_existing_profile_id, v_existing_country_code
  from public.manager_allocation_requests r
  where r.request_id = p_request_id;

  if found then
    if v_existing_profile_id <> p_profile_id
       or v_existing_country_code <> p_country_code then
      raise exception 'Request ID has already been used for different allocation details.';
    end if;

    return v_result;
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = p_profile_id
  ) then
    raise exception 'Manager profile does not exist.';
  end if;

  if not exists (
    select 1 from public.countries c where c.code = p_country_code
  ) then
    raise exception 'Country does not exist.';
  end if;

  -- Lock the active season row as an additional protection against
  -- season transition overlapping a new allocation.
  select s.id
    into v_season_id
  from public.seasons s
  where s.country_code = p_country_code
    and s.status = 'active'
  for update;

  if v_season_id is null then
    v_result := jsonb_build_object('status', 'no_active_season');

    insert into public.manager_allocation_requests
      (request_id, profile_id, country_code, result)
    values
      (p_request_id, p_profile_id, p_country_code, v_result);

    return v_result;
  end if;

  -- A person may not acquire another club while already managing one,
  -- or acquire a second club in the same season after ending a tenure.
  if exists (
    select 1
    from public.manager_tenures mt
    where mt.profile_id = p_profile_id
      and mt.ended_at is null
  ) or exists (
    select 1
    from public.club_season_control csc
    where csc.human_profile_id = p_profile_id
      and csc.season_id = v_season_id
  ) then
    v_result := jsonb_build_object(
      'status', 'already_managing',
      'seasonId', v_season_id
    );

    insert into public.manager_allocation_requests
      (request_id, profile_id, country_code, result)
    values
      (p_request_id, p_profile_id, p_country_code, v_result);

    return v_result;
  end if;

  -- Search the pyramid from Premier down to Amateur.
  for v_tier in 1..4 loop
    select count(*)
      into v_group_count
    from public.competitions c
    join public.competition_seasons cs
      on cs.competition_id = c.id
    where c.country_code = p_country_code
      and c.kind = 'league'
      and c.tier = v_tier
      and cs.season_id = v_season_id;

    if v_tier = 1 and v_group_count <> 1 then
      raise exception 'Premier Division must have exactly one active-season group.';
    end if;

    if v_tier = 2 and v_group_count > 2 then
      raise exception 'Championship exceeds its two-group limit.';
    end if;

    if v_tier = 3 and v_group_count > 3 then
      raise exception 'Professional exceeds its three-group limit.';
    end if;

    v_has_human_capacity := false;
    v_selected_club_id := null;

    for v_group in
      select
        c.id as competition_id,
        cs.id as competition_season_id,
        c.group_number
      from public.competitions c
      join public.competition_seasons cs
        on cs.competition_id = c.id
      where c.country_code = p_country_code
        and c.kind = 'league'
        and c.tier = v_tier
        and cs.season_id = v_season_id
      order by c.group_number
    loop
      select count(*)
        into v_human_count
      from public.competition_entries e
      join public.club_season_control csc
        on csc.club_id = e.club_id
       and csc.season_id = v_season_id
      where e.competition_season_id = v_group.competition_season_id;

      if v_human_count < 20 then
        v_has_human_capacity := true;

        -- Select and lock the first eligible pool club in this group.
        v_candidate_club_id := null;

        select e.club_id
          into v_candidate_club_id
        from public.competition_entries e
        join public.clubs cl
          on cl.id = e.club_id
        join public.club_control cc
          on cc.club_id = e.club_id
        where e.competition_season_id = v_group.competition_season_id
          and cl.status = 'active'
          and cc.state = 'pool'
          and cc.controller_profile_id is null
        order by e.slot, e.club_id
        limit 1
        for update of cc;

        if v_candidate_club_id is not null then
          v_selected_club_id := v_candidate_club_id;
          v_selected_competition_id := v_group.competition_id;
          v_selected_competition_season_id := v_group.competition_season_id;
          v_selected_tier := v_tier;
          v_selected_group_number := v_group.group_number;
          exit;
        end if;
      end if;
    end loop;

    if v_selected_club_id is not null then
      exit;
    end if;

    -- A group has human capacity but no eligible pool club.
    -- Do not silently skip it and place the manager elsewhere.
    if v_has_human_capacity then
      v_result := jsonb_build_object(
        'status', 'blocked',
        'tier', v_tier,
        'reason', 'no_available_club'
      );

      insert into public.manager_allocation_requests
        (request_id, profile_id, country_code, result)
      values
        (p_request_id, p_profile_id, p_country_code, v_result);

      return v_result;
    end if;

    -- Missing lower-tier group or an exhausted tier that may expand.
    if v_group_count = 0 then
      if v_tier = 1 then
        raise exception 'Premier Group 1 is missing.';
      end if;

      v_next_group_number := 1;
      v_result := jsonb_build_object(
        'status', 'group_required',
        'tier', v_tier,
        'groupNumber', v_next_group_number,
        'requiredClubCount', 20
      );

      insert into public.manager_allocation_requests
        (request_id, profile_id, country_code, result)
      values
        (p_request_id, p_profile_id, p_country_code, v_result);

      return v_result;
    end if;

    if v_tier = 2 then
      v_maximum_groups := 2;
    elsif v_tier = 3 then
      v_maximum_groups := 3;
    else
      v_maximum_groups := null;
    end if;

    if v_tier > 1
       and (v_maximum_groups is null or v_group_count < v_maximum_groups) then
      select coalesce(max(c.group_number), 0) + 1
        into v_next_group_number
      from public.competitions c
      where c.country_code = p_country_code
        and c.kind = 'league'
        and c.tier = v_tier;

      v_result := jsonb_build_object(
        'status', 'group_required',
        'tier', v_tier,
        'groupNumber', v_next_group_number,
        'requiredClubCount', 20
      );

      insert into public.manager_allocation_requests
        (request_id, profile_id, country_code, result)
      values
        (p_request_id, p_profile_id, p_country_code, v_result);

      return v_result;
    end if;

    -- This tier is full and has reached its group limit.
    -- Continue to the next tier.
  end loop;

  if v_selected_club_id is null then
    v_result := jsonb_build_object(
      'status', 'pyramid_full',
      'reason', 'amateur_capacity_reached'
    );

    insert into public.manager_allocation_requests
      (request_id, profile_id, country_code, result)
    values
      (p_request_id, p_profile_id, p_country_code, v_result);

    return v_result;
  end if;

  -- Claim the club. The conditional update is a final guard against
  -- another process changing its control state.
  update public.club_control
    set state = 'human_active',
        controller_profile_id = p_profile_id,
        state_since = now()
  where club_id = v_selected_club_id
    and state = 'pool'
    and controller_profile_id is null;

  if not found then
    raise exception 'Selected club is no longer available.';
  end if;

  insert into public.club_season_control
    (club_id, season_id, human_profile_id)
  values
    (v_selected_club_id, v_season_id, p_profile_id);

  insert into public.manager_tenures
    (club_id, profile_id, season_id)
  values
    (v_selected_club_id, p_profile_id, v_season_id);

  insert into public.audit_log
    (actor, action, entity, entity_id, details)
  values
    (
      p_profile_id::text,
      'manager_allocated',
      'club',
      v_selected_club_id::text,
      jsonb_build_object(
        'countryCode', p_country_code,
        'seasonId', v_season_id,
        'tier', v_selected_tier,
        'groupNumber', v_selected_group_number,
        'competitionId', v_selected_competition_id,
        'competitionSeasonId', v_selected_competition_season_id,
        'requestId', p_request_id
      )
    );

  v_result := jsonb_build_object(
    'status', 'allocated',
    'profileId', p_profile_id,
    'countryCode', p_country_code,
    'seasonId', v_season_id,
    'clubId', v_selected_club_id,
    'tier', v_selected_tier,
    'groupNumber', v_selected_group_number,
    'competitionId', v_selected_competition_id,
    'competitionSeasonId', v_selected_competition_season_id
  );

  insert into public.manager_allocation_requests
    (request_id, profile_id, country_code, result)
  values
    (p_request_id, p_profile_id, p_country_code, v_result);

  return v_result;
end;
$$;

-- Do not expose this function to browser-facing database roles.
revoke all on function private.allocate_manager(uuid, uuid, text) from public;

comment on function private.allocate_manager(uuid, uuid, text) is
  'Server-only transactional manager allocation. The backend must supply the authenticated profile ID. Group provisioning is handled separately.';
