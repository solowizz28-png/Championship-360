
-- Migration 010: serialize group provisioning with manager allocation.
--
-- Use the same advisory-lock order as private.allocate_manager:
-- 1. Request lock
-- 2. Country lock
--
-- This prevents provisioning and allocation retries from racing.

create or replace function private.complete_group_provisioning(
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_request record;
  v_country_code text;
  v_season_id uuid;
  v_competition_season_id uuid;
  v_tier integer;
  v_group_number integer;
  v_club_count integer;
  v_player_count integer;
begin
  if p_request_id is null then
    raise exception 'Request ID is required.';
  end if;

  -- Read the country needed for the country-level lock.
  select r.country_code
    into v_country_code
  from public.manager_allocation_requests r
  where r.request_id = p_request_id;

  if not found then
    raise exception 'Pending allocation request does not exist.';
  end if;

  -- Match allocate_manager's lock order exactly.
  perform pg_advisory_xact_lock(
    hashtextextended('manager-request:' || p_request_id::text, 0)
  );

  perform pg_advisory_xact_lock(
    hashtextextended('manager-country:' || v_country_code, 0)
  );

  -- Lock and re-read the request after acquiring both advisory locks.
  select r.*
    into v_request
  from public.manager_allocation_requests r
  where r.request_id = p_request_id
  for update;

  if not found then
    raise exception 'Pending allocation request does not exist.';
  end if;

  if v_request.country_code <> v_country_code then
    raise exception 'Allocation request country changed unexpectedly.';
  end if;

  if v_request.result ->> 'status' <> 'group_required' then
    raise exception 'Allocation request is not waiting for a group.';
  end if;

  v_tier := (v_request.result ->> 'tier')::integer;
  v_group_number := (v_request.result ->> 'groupNumber')::integer;

  -- Lock the active season after the advisory locks.
  select s.id
    into v_season_id
  from public.seasons s
  where s.country_code = v_request.country_code
    and s.status = 'active'
  for update;

  if v_season_id is null then
    raise exception 'No active season exists for this country.';
  end if;

  select cs.id
    into v_competition_season_id
  from public.competitions c
  join public.competition_seasons cs
    on cs.competition_id = c.id
  where c.country_code = v_request.country_code
    and c.kind = 'league'
    and c.tier = v_tier
    and c.group_number = v_group_number
    and cs.season_id = v_season_id;

  if v_competition_season_id is null then
    raise exception 'The requested competition group has not been provisioned.';
  end if;

  select count(*)
    into v_club_count
  from public.competition_entries e
  where e.competition_season_id = v_competition_season_id;

  if v_club_count <> 20 then
    raise exception 'Provisioned group must contain exactly 20 clubs; found %.',
      v_club_count;
  end if;

  select count(*)
    into v_player_count
  from public.registrations r
  join public.competition_entries e
    on e.club_id = r.club_id
  where e.competition_season_id = v_competition_season_id
    and r.to_day is null;

  if v_player_count <> 440 then
    raise exception 'Provisioned group must have 440 active player registrations; found %.',
      v_player_count;
  end if;

  delete from public.manager_allocation_requests
  where request_id = p_request_id
    and result ->> 'status' = 'group_required';

  if not found then
    raise exception 'Could not complete the pending allocation request.';
  end if;

  return jsonb_build_object(
    'status', 'group_provisioned',
    'requestId', p_request_id,
    'tier', v_tier,
    'groupNumber', v_group_number,
    'clubCount', v_club_count,
    'playerCount', v_player_count
  );
end;
$$;

revoke all on function private.complete_group_provisioning(uuid)
from public;

comment on function private.complete_group_provisioning(uuid) is
  'Validates a newly generated competition group and releases its pending manager allocation request for retry, using the same advisory-lock order as manager allocation.';
