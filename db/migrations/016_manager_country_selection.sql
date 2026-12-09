

-- Migration 016: manager country selection.
--
-- Country reference data is populated by the generated game world,
-- which is loaded after the standard database migrations.
-- Therefore this migration must not require Nigeria to exist yet.

-- Store each manager's selected football-world country.
-- Nullable until the manager makes a valid selection.
alter table public.profiles
  add column selected_country_code text
    references public.countries (code);

comment on column public.profiles.selected_country_code is
  'Country selected by the manager for their C360 football world.';

-- Preserve existing profiles and assign Nigeria where its country
-- record is already available. Otherwise selection happens later.
update public.profiles
set selected_country_code = 'NG'
where selected_country_code is null
  and exists (
    select 1
    from public.countries
    where code = 'NG'
  );

-- Country reference data can be read by registration screens.
alter table public.countries enable row level security;

drop policy if exists "Countries are publicly readable"
  on public.countries;

create policy "Countries are publicly readable"
  on public.countries
  for select
  to anon, authenticated
  using (true);

grant select on public.countries to anon, authenticated;

-- Managers may update their own username and country preference.
-- The existing profile RLS policy continues to restrict updates
-- to the authenticated manager's own profile.
revoke update on public.profiles from authenticated;

grant update (username, selected_country_code)
  on public.profiles to authenticated;

-- Intentionally preserve public.handle_new_auth_user() from
-- migration 013. Country selection will be saved by the
-- authenticated registration/workspace flow after signup.
