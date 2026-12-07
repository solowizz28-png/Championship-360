
-- Migration 011: serialize concurrent competition group insertion.

create schema if not exists private;
revoke all on schema private from public;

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
  v_request record;
  v_request_country_code text;
  v_season_id uuid;
  v_competition_id uuid;
  v_competition_season_id uuid;
  v_next_group_number integer;
  v_maximum_groups integer;
  v_club_count integer;
  v_player_count integer;
begin
  if p_request_id is null
     or p_country_code is null
     or p_season_id is null
     or p_tier is null
     or p_group_number is null then
    raise exception 'All group provisioning parameters are required.';
  end if;

  if p_tier < 2 or p_tier > 4 or p_group_number < 1 then
    raise exception 'Invalid division tier or group number.';
  end if;

  -- Read the request country into a scalar variable.
  select r.country_code
    into v_request_country_code
  from public.manager_allocation_requests r
  where r.request_id = p_request_id;

  if not found then
    raise exception 'Pending manager allocation request does not exist.';
  end if;

  if v_request_country_code is distinct from p_country_code then
    raise exception 'Provisioning country does not match allocation request.';
  end if;

  -- Acquire locks in the same order as manager allocation.
  perform pg_advisory_xact_lock(
    hashtextextended('manager-request:' || p_request_id::text, 0)
  );

  perform pg_advisory_xact_lock(
    hashtextextended('manager-country:' || p_country_code, 0)
  );

  -- Re-read and lock the request.
  select r.*
    into v_request
  from public.manager_allocation_requests r
  where r.request_id = p_request_id
  for update;

  if not found then
    raise exception 'Pending manager allocation request does not exist.';
  end if;

  if v_request.country_code is distinct from p_country_code then
    raise exception 'Allocation request country changed unexpectedly.';
  end if;

  if (v_request.result ->> 'status') is distinct from 'group_required' then
    raise exception 'Manager allocation request is not awaiting group provisioning.';
  end if;

  if (v_request.result ->> 'tier')::integer is distinct from p_tier
     or (v_request.result ->> 'groupNumber')::integer is distinct from p_group_number
     or (v_request.result ->> 'requiredClubCount')::integer is distinct from 20 then
    raise exception 'Provisioning request does not match the requested group.';
  end if;

  -- Lock and validate the active season.
  select s.id
    into v_season_id
  from public.seasons s
  where s.country_code = p_country_code
    and s.status = 'active'
  for update;

  if v_season_id is null then
    raise exception 'No active season exists for this country.';
  end if;

  if v_season_id <> p_season_id then
    raise exception 'Provisioning season does not match the active season.';
  end if;

  -- Check whether another transaction already created this group.
  select c.id
    into v_competition_id
  from public.competitions c
  where c.country_code = p_country_code
    and c.kind = 'league'
    and c.tier = p_tier
    and c.group_number = p_group_number;

  if found then
    select cs.id
      into v_competition_season_id
    from public.competition_seasons cs
    where cs.competition_id = v_competition_id
      and cs.season_id = v_season_id;

    if v_competition_season_id is null then
      raise exception 'Existing group is not associated with the active season.';
    end if;

    select count(*)
      into v_club_count
    from public.competition_entries e
    where e.competition_season_id = v_competition_season_id;

    select count(*)
      into v_player_count
    from public.registrations r
    join public.competition_entries e
      on e.club_id = r.club_id
    where e.competition_season_id = v_competition_season_id
      and r.to_day is null;

    if v_club_count <> 20 or v_player_count <> 440 then
      raise exception
        'Existing group is incomplete: found % clubs and % active registrations.',
        v_club_count,
        v_player_count;
    end if;

    -- A previous transaction completed this group.
    return false;
  end if;

  -- Require the next sequential group number.
  select coalesce(max(c.group_number), 0) + 1
    into v_next_group_number
  from public.competitions c
  where c.country_code = p_country_code
    and c.kind = 'league'
    and c.tier = p_tier;

  if p_group_number <> v_next_group_number then
    raise exception
      'Requested group number % is not the next available group number %.',
      p_group_number,
      v_next_group_number;
  end if;

  -- Enforce division group limits.
  if p_tier = 2 then
    v_maximum_groups := 2;
  elsif p_tier = 3 then
    v_maximum_groups := 3;
  else
    v_maximum_groups := null;
  end if;

  if v_maximum_groups is not null
     and p_group_number > v_maximum_groups then
    raise exception 'Requested division has reached its maximum group limit.';
  end if;

  -- The caller may now insert the group in this transaction.
  return true;
end;
$$;

revoke all on function private.begin_group_provisioning(
  uuid, text, uuid, integer, integer
) from public;

comment on function private.begin_group_provisioning(
  uuid, text, uuid, integer, integer
) is
  'Serializes competition group insertion with manager allocation. Returns false when another transaction has already created and validated the requested group.';
