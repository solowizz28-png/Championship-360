
-- Migration 017: manager country selection during Supabase signup.
--
-- Runs after migrations 012, 013 and 016.
-- Preserves the existing manager username and Auth trigger behaviour.

-- Allow registration screens to read the available country list.
alter table public.countries enable row level security;

drop policy if exists "Countries are publicly readable"
  on public.countries;

create policy "Countries are publicly readable"
  on public.countries
  for select
  to anon, authenticated
  using (true);

grant select on public.countries to anon, authenticated;

-- Keep username editable and add the selected country as the
-- only additional profile field managers can update directly.
revoke update on public.profiles from authenticated;

grant update (username, selected_country_code)
  on public.profiles to authenticated;

-- Preserve the official manager identity while recording the
-- country submitted during registration.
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
    nullif(
      btrim(
        coalesce(
          new.raw_user_meta_data ->> 'selected_country_code',
          ''
        )
      ),
      ''
    )
  );

  -- Backward compatibility for registrations made before
  -- country selection is available.
  if v_country_code is null and exists (
    select 1
    from public.countries
    where code = 'NG'
  ) then
    v_country_code := 'NG';
  end if;

  if v_country_code is not null and not exists (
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
  'Creates a C360 manager profile with the submitted username and selected football-world country.';
