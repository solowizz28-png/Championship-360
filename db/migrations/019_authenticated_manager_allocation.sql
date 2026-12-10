
-- Migration 019: authenticated manager allocation entry point.
--
-- The browser may request an allocation, but it cannot choose
-- another manager's profile ID or override the selected country.
-- Both values are derived from the verified Supabase session.

create or replace function public.request_manager_allocation(
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_profile_id uuid;
  v_country_code text;
begin
  -- Identify the manager from the verified Supabase JWT.
  v_profile_id := auth.uid();

  if v_profile_id is null then
    raise exception 'You must be signed in to request a club allocation.';
  end if;

  if p_request_id is null then
    raise exception 'An allocation request ID is required.';
  end if;

  -- The country is taken from the manager's own profile.
  select p.selected_country_code
    into v_country_code
  from public.profiles p
  where p.id = v_profile_id;

  if not found then
    raise exception 'Your manager profile could not be found.';
  end if;

  if v_country_code is null then
    raise exception 'Your manager profile has no selected football-world country.';
  end if;

  -- Call the existing private, transactional allocation engine.
  return private.allocate_manager(
    p_request_id,
    v_profile_id,
    v_country_code
  );
end;
$$;

-- Only authenticated Supabase users may call this entry point.
revoke all on function public.request_manager_allocation(uuid)
  from public;

revoke all on function public.request_manager_allocation(uuid)
  from anon;

grant execute on function public.request_manager_allocation(uuid)
  to authenticated;

comment on function public.request_manager_allocation(uuid) is
  'Authenticated browser entry point for transactional manager allocation. Profile ID and country are derived from the verified session and manager profile.';
