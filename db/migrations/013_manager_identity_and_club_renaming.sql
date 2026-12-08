
-- Migration 013: manager identity and lifetime club-name entitlement.

-- ------------------------------------------------------------
-- 1. Make username the official manager identity.
-- ------------------------------------------------------------

alter table public.profiles
  rename column display_name to username;

alter table public.profiles
  drop constraint if exists profiles_display_name_check;

alter table public.profiles
  add constraint profiles_username_check
  check (
    char_length(btrim(username)) between 2 and 30
    and username = btrim(username)
  );

do $$
begin
  if exists (
    select 1
    from public.profiles
    group by lower(username)
    having count(*) > 1
  ) then
    raise exception
      'Duplicate manager usernames exist. Resolve them before applying migration 013.';
  end if;
end;
$$;

create unique index profiles_username_unique
  on public.profiles (lower(username));

-- Replace the signup trigger so the submitted username becomes
-- the manager's public identity in the C360 game universe.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
begin
  v_username := btrim(
    coalesce(new.raw_user_meta_data ->> 'username', '')
  );

  if char_length(v_username) not between 2 and 30 then
    v_username := 'Manager ' || substr(new.id::text, 1, 8);
  end if;

  insert into public.profiles (id, username)
  values (new.id, v_username)
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Only the manager's username is editable directly.
revoke update on public.profiles from authenticated;
grant update (username) on public.profiles to authenticated;

comment on column public.profiles.username is
  'Public manager identity displayed throughout the C360 game universe.';


-- ------------------------------------------------------------
-- 2. Record club-name changes permanently.
-- ------------------------------------------------------------

create table public.club_name_changes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id),
  old_name text not null,
  new_name text not null,
  changed_by_profile_id uuid not null references public.profiles (id),
  change_source text not null default 'free'
    check (change_source in ('free', 'token', 'admin')),
  changed_at timestamptz not null default now(),
  check (old_name <> new_name)
);

-- A club can only ever receive one free name change.
create unique index club_one_free_name_change
  on public.club_name_changes (club_id)
  where change_source = 'free';

revoke all on public.club_name_changes
  from public, anon, authenticated;

comment on table public.club_name_changes is
  'Permanent club-name change history. One free rename is permitted per club lifetime; future token changes use a separate change source.';


-- ------------------------------------------------------------
-- 3. Secure manager-facing club rename operation.
-- ------------------------------------------------------------

create or replace function public.rename_my_club(
  p_new_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_club_id uuid;
  v_old_name text;
  v_country_code text;
  v_new_name text;
  v_changed_at timestamptz;
begin
  v_profile_id := auth.uid();

  if v_profile_id is null then
    raise exception 'Authentication is required.'
      using errcode = '28000';
  end if;

  v_new_name := btrim(coalesce(p_new_name, ''));

  if char_length(v_new_name) not between 2 and 40 then
    raise exception 'Club name must contain between 2 and 40 characters.'
      using errcode = '22023';
  end if;

  -- Find and lock the authenticated manager's active club.
  -- STRICT prevents silently selecting one if ownership is inconsistent.
  select
    cl.id,
    cl.name,
    cl.country_code
  into strict
    v_club_id,
    v_old_name,
    v_country_code
  from public.club_control cc
  join public.clubs cl
    on cl.id = cc.club_id
  where cc.controller_profile_id = v_profile_id
    and cc.state = 'human_active'
    and cl.status = 'active'
  for update of cc, cl;

  if v_old_name = v_new_name then
    return jsonb_build_object(
      'status', 'unchanged',
      'clubId', v_club_id,
      'clubName', v_old_name
    );
  end if;

  if exists (
    select 1
    from public.club_name_changes cnc
    where cnc.club_id = v_club_id
      and cnc.change_source = 'free'
  ) then
    raise exception
      'This club has already used its lifetime free name change.'
      using errcode = '55000';
  end if;

  -- The existing clubs_active_name_unique index also prevents
  -- two active clubs in the same country having the same name.
  update public.clubs
  set name = v_new_name
  where id = v_club_id;

  v_changed_at := now();

  insert into public.club_name_changes (
    club_id,
    old_name,
    new_name,
    changed_by_profile_id,
    change_source,
    changed_at
  )
  values (
    v_club_id,
    v_old_name,
    v_new_name,
    v_profile_id,
    'free',
    v_changed_at
  );

  insert into public.audit_log (
    actor,
    action,
    entity,
    entity_id,
    details
  )
  values (
    v_profile_id::text,
    'club_name_changed',
    'club',
    v_club_id::text,
    jsonb_build_object(
      'oldName', v_old_name,
      'newName', v_new_name,
      'changeSource', 'free'
    )
  );

  return jsonb_build_object(
    'status', 'renamed',
    'clubId', v_club_id,
    'oldName', v_old_name,
    'newName', v_new_name,
    'changedAt', v_changed_at
  );
end;
$$;

revoke all on function public.rename_my_club(text)
  from public, anon;

grant execute on function public.rename_my_club(text)
  to authenticated;

comment on function public.rename_my_club(text) is
  'Renames the authenticated manager’s active club once for free during the club’s lifetime. Subsequent changes require a separately authorised token-based operation.';


-- ------------------------------------------------------------
-- 4. Authenticated manager allocation entry point.
-- ------------------------------------------------------------

create or replace function public.request_manager_allocation(
  p_request_id uuid,
  p_country_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
begin
  v_profile_id := auth.uid();

  if v_profile_id is null then
    raise exception 'Authentication is required to request manager allocation.'
      using errcode = '28000';
  end if;

  if p_request_id is null or p_country_code is null then
    raise exception 'Request ID and country code are required.'
      using errcode = '22004';
  end if;

  return private.allocate_manager(
    p_request_id,
    v_profile_id,
    p_country_code
  );
end;
$$;

revoke all on function public.request_manager_allocation(uuid, text)
  from public, anon;

grant execute on function public.request_manager_allocation(uuid, text)
  to authenticated;
