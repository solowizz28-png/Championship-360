
-- C360 Supabase Auth and identity contract tests.
-- Run after migrations 001-013 in the isolated test database.

-- Create two test Auth users. Migration 012's trigger creates
-- their C360 profiles automatically.
insert into auth.users (id, raw_user_meta_data)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '{"username":"Manager Alpha"}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '{"username":"Manager Beta"}');

do $$
begin
  if (select count(*) from public.profiles) <> 2 then
    raise exception 'Auth signup did not create exactly two profiles.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and username = 'Manager Alpha'
  ) then
    raise exception 'Signup did not preserve the submitted username.';
  end if;
end;
$$;

-- Minimal country and club fixtures.
insert into public.countries (code, name, timezone)
values ('NG', 'Nigeria', 'Africa/Lagos');

insert into public.localities (country_code, name, state, zone)
values ('NG', 'Test Locality', 'Test State', 'South');

insert into public.elements (
  category, name, colour_a, colour_b, glyph_code
)
values ('nature', 'Test Element', '#667744', '#333333', 1);

insert into public.clubs (
  id, country_code, locality_id, element_id, name,
  short_code, founded_year, origin_line,
  colour_primary, colour_secondary, stadium_name
)
select
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'NG',
  l.id,
  e.id,
  'Original Club',
  'TST',
  2026,
  'Test origin',
  '#667744',
  '#333333',
  'Test Ground'
from public.localities l
cross join public.elements e
where l.name = 'Test Locality'
  and e.name = 'Test Element';

insert into public.club_control (
  club_id, state, controller_profile_id
)
values (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'human_active',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

-- Manager Alpha can read and edit their own username.
set role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  false
);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.profiles;

  if v_count <> 1 then
    raise exception 'RLS did not restrict profile reads to the owner.';
  end if;

  update public.profiles
  set username = 'Alpha Updated'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  get diagnostics v_count = row_count;

  if v_count <> 1 then
    raise exception 'Manager could not update their own username.';
  end if;

  update public.profiles
  set username = 'Unauthorised Change'
  where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  get diagnostics v_count = row_count;

  if v_count <> 0 then
    raise exception 'Manager updated another manager profile.';
  end if;

  begin
    update public.profiles
    set created_at = now()
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    raise exception 'Protected profile timestamp was editable.';
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.profiles (id, username)
    values (
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'Direct Insert'
    );

    raise exception 'Direct profile insertion was allowed.';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform private.allocate_manager(
      gen_random_uuid(),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'NG'
    );

    raise exception 'Private allocation engine was directly callable.';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

-- Authenticated allocation uses the session identity, not a supplied ID.
select public.request_manager_allocation(
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'NG'
);

-- The test country has no active season, so the expected result is
-- no_active_season. The request must nevertheless belong to Alpha.
reset role;

do $$
begin
  if not exists (
    select 1
    from public.manager_allocation_requests
    where request_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
      and profile_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ) then
    raise exception 'Allocation did not use the authenticated profile ID.';
  end if;
end;
$$;

-- Manager Alpha can rename their club once.
set role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  false
);

select public.rename_my_club('Alpha Football Club');

-- The second free rename must fail.
do $$
begin
  begin
    perform public.rename_my_club('Another Club Name');
    raise exception 'A second free club rename was allowed.';
  exception
    when sqlstate '55000' then null;
  end;
end;
$$;

reset role;

-- Verify permanent name history.
do $$
begin
  if not exists (
    select 1
    from public.club_name_changes
    where club_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      and old_name = 'Original Club'
      and new_name = 'Alpha Football Club'
      and change_source = 'free'
      and changed_by_profile_id =
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ) then
    raise exception 'Club name history was not recorded correctly.';
  end if;

  if (
    select count(*)
    from public.club_name_changes
    where club_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      and change_source = 'free'
  ) <> 1 then
    raise exception 'Lifetime free rename entitlement was not enforced.';
  end if;
end;
$$;

-- Manager Beta cannot rename Alpha's club.
set role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  false
);

do $$
begin
  begin
    perform public.rename_my_club('Stolen Club');
    raise exception 'A manager renamed another manager club.';
  exception
    when no_data_found then null;
  end;
end;
$$;

reset role;

-- Anonymous users cannot execute the allocation or rename functions.
set role anon;

do $$
begin
  begin
    perform public.request_manager_allocation(
      gen_random_uuid(), 'NG'
    );
    raise exception 'Anonymous allocation was allowed.';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.rename_my_club('Anonymous Rename');
    raise exception 'Anonymous club rename was allowed.';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

reset role;

-- Unauthenticated calls must not pass the identity check.
select set_config('request.jwt.claim.sub', '', false);
do $$
begin
  begin
    perform public.request_manager_allocation(
      gen_random_uuid(), 'NG'
    );
    raise exception 'Unauthenticated allocation was allowed.';
  exception
    when sqlstate '28000' then null;
  end;
end;
$$;

select 'Supabase Auth and identity contract tests passed.' as result;
