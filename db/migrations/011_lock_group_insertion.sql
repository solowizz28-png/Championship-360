
-- Migration 011: hold the allocation country lock throughout group insertion.
--
-- The generated group SQL calls this function inside its own transaction.
-- The advisory locks remain held until that transaction commits or rolls back.
--
-- Lock order matches allocate_manager and complete_group_provisioning:
-- 1. Request lock
-- 2. Country lock
-- 3. Active season row

create function private.begin_group_provisioning(
  p_request_id uuid,
  p_country_code text,
  p_season_id uuid,
  p_tier integer,
  p_group_number integer
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_country_code text;
  v_request record;
  v_season_id uuid;
  v_existing_competition_id uuid;
  v_existing_competition_season_id uuid;
  v_club_count integer;
  v_player_count integer;
  v_next_group_number integer;
begin
  if p_request_id is null
     or p_country_code is null
     or p_season_id is null
     or p_tier is null
     or p_group_number is null then
    raise exception 'Request, country, season, tier and group number are required.';
  end if;

  if p_tier not between 2 and 4 or p_group_number < 2 then
    raise exception 'Only additional groups in tiers 2-4 can be provisioned.';
  end if;

  -- Read the country needed for the country-level advisory lock.
  select r.country_code
    into v_country_code
  from public.manager_allocation_requests r
  where r.request_id = p_request_id;

  if not found then
    raise exception 'Pending allocation request does not exist.';
  end if;

  -- Match the lock order used by manager allocation and completion.
  perform pg_advisory_xact_lock(
    hashtextextended('manager-request:' || p_request_id::text, 0)
  );

  perform pg_advisory_xact_lock(
    hashtextextended('manager-country:' || v_country_code, 0)
  );

  -- Re-read and lock the request after acquiring both advisory locks.
  select r.*
    into v_request
  from public.manager_allocation_requests r
  where r.request_id = p_request_id
  for update;

  if not found then
    raise exception 'Pending allocation request does not exist.';
  end if;

  if v_request.country_code <> v_country_code
     or v_request.country_code <> p_country_code then
    raise exception 'Provisioning country does not match the allocation request.';
  end if;

  if v_request.result ->> 'status' <> 'group_required' then
    raise exception 'Allocation request is not waiting for a group.';
  end if;

  if (v_request.result ->> 'tier')::integer <> p_tier
     or (v_request.result ->> 'groupNumber')::integer <> p_group_number
     or (v_request.result ->> 'requiredClubCount')::integer <> 20 then
    raise exception 'Provisioning details do not match the pending allocation request.';
  end if;

  -- Lock and verify the active season.
  select s.id
    into v_season_id
  from public.seasons s
  where s.country_code = v_request.country_code
    and s.status = 'active'
  for update;

  if v_season_id is null then
    raise exception 'No active season exists for this country.';
  end if;

  if v_season_id <> p_season_id then
    raise exception 'Provisioning season does not match the active season.';
  end if;

  -- If another request already created this group, do not insert it again.
  select c.id
    into v_existing_competition_id
  from public.competitions c
  where c.country_code = p_country_code
    and c.kind = 'league'
    and c.tier = p_tier
    and c.group_number = p_group_number;

  if found then
    select cs.id
      into v_existing_competition_season_id
    from public.competition_seasons cs
    where cs.competition_id = v_existing_competition_id
      and cs.season_id = v_season_id;

    if not found then
      raise exception 'The requested group exists but is not linked to the active season.';
    end if;

    select count(*)
      into v_club_count
    from public.competition_entries e
    where e.competition_season_id = v_existing_competition_season_id;

    select count(*)
      into v_player_count
    from public.registrations r
    join public.competition_entries e
      on e.club_id = r.club_id
    where e.competition_season_id = v_existing_competition_season_id
      and r.to_day is null;

    if v_club_count <> 20 or v_player_count <> 440 then
      raise exception
        'An existing target group is incomplete: found % clubs and % active registrations.',
        v_club_count,
        v_player_count;
    end if;

    -- Existing complete group: the caller should skip all inserts.
    return false;
  end if;

  -- The requested group must be the next group in this division.
  select coalesce(max(c.group_number), 0) + 1
    into v_next_group_number
  from public.competitions c
  where c.country_code = p_country_code
    and c.kind = 'league'
    and c.tier = p_tier;

  if p_group_number <> v_next_group_number then
    raise exception
      'Requested group % is not the next group number; expected %.',
      p_group_number,
      v_next_group_number;
  end if;

  if p_tier = 2 and p_group_number > 2 then
    raise exception 'Championship Division cannot exceed two groups.';
  end if;

  if p_tier = 3 and p_group_number > 3 then
    raise exception 'Professional Division cannot exceed three groups.';
  end if;

  -- The caller may now insert the group while this transaction
  -- continues to hold both advisory locks.
  return true;
end;
$$;

revoke all on function private.begin_group_provisioning(
  uuid, text, uuid, integer, integer
) from public;

comment on function private.begin_group_provisioning(
  uuid, text, uuid, integer, integer
) is
  'Acquires the allocation request and country advisory locks for the full group insertion transaction. Returns false when the complete target group already exists.';
