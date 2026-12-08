
-- Migration 012: link C360 profiles to Supabase Auth.
-- Each profile belongs to exactly one authenticated Supabase user.

do $$
begin
  if to_regclass('auth.users') is null then
    raise exception 'Supabase Auth is unavailable. This migration must run on the Supabase database.';
  end if;

  -- Existing independent profiles cannot safely be assigned to Auth users.
  -- Stop rather than silently orphaning or reassigning them.
  if exists (select 1 from public.profiles) then
    raise exception 'Profiles already exist. Resolve profile ownership before linking profiles to Supabase Auth.';
  end if;
end;
$$;

alter table public.profiles
  alter column id drop default;

alter table public.profiles
  add constraint profiles_id_auth_users_fkey
  foreign key (id)
  references auth.users (id)
  on delete cascade;

-- Create the C360 profile automatically when a Supabase Auth user signs up.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := btrim(
    coalesce(new.raw_user_meta_data ->> 'display_name', '')
  );

  if char_length(v_display_name) not between 2 and 30 then
    v_display_name := 'New Manager';
  end if;

  insert into public.profiles (id, display_name)
  values (new.id, v_display_name)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_auth_user();

-- Users can read and update their own profile only.
alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile"
  on public.profiles;

create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile"
  on public.profiles;

create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke all on public.profiles from public, anon, authenticated;
grant select, update on public.profiles to authenticated;

comment on table public.profiles is
  'C360 manager profiles. Each profile ID references its Supabase Auth user ID.';
