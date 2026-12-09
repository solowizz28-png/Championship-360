
-- Migration 016: manager country selection.
--
-- Each manager selects the country whose football world they want
-- to participate in. Nigeria is the launch default because it is
-- the first generated and active country in C360.

do $$
begin
  if not exists (
    select 1
    from public.countries
    where code = 'NG'
  ) then
    raise exception
      'Nigeria (NG) must exist in countries before applying migration 016.';
  end if;
end;
$$;

-- Existing managers are assigned to Nigeria for the initial launch.
alter table public.profiles
  add column selected_country_code text
    not null default 'NG'
    references public.countries (code);

comment on column public.profiles.selected_country_code is
  'Country selected by the manager for their C360 football world.';

-- Country reference data is safe for unauthenticated registration
-- screens to read. Country records remain managed by the game database.
alter table public.countries enable row level security;

drop policy if exists "Countries are publicly readable"
  on public.countries;

create policy "Countries are publicly readable"
  on public.countries
  for select
  to anon, authenticated
  using (true);

grant select on public.countries to anon, authenticated;

-- Managers may update their own selected country, but not other
-- protected profile fields.
grant update (username, selected_country_code)
  on public.profiles to authenticated;

-- Save the selected country automatically when a new Auth account
-- creates its C360 manager profile.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_country_code text;
begin
  v_username := btrim(
    coalesce(new.raw_user_meta_data ->> 'username', '')
  );

  if char_length(v_username) not between 2 and 30 then
    v_username := 'Manager ' || substr(new.id::text, 1, 8);
  end if;

  v_country_code := upper(
    btrim(
      coalesce(
        new.raw_user_meta_data ->> 'selected_country_code',
        'NG'
      )
    )
  );

  if not exists (
    select 1
    from public.countries
    where code = v_country_code
  ) then
    raise exception 'The selected C360 country is not available.';
  end if;

  insert into public.profiles (
    id,
    username,
    selected_country_code
  )
  values (
    new.id,
    v_username,
    v_country_code
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

comment on function public.handle_new_auth_user() is
  'Creates a C360 manager profile with the username and selected country supplied during registration.';
