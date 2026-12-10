-- Migration 020: backfill football-world country for existing managers.

update public.profiles as p
set selected_country_code = coalesce(
  (
    select c.code
    from public.countries as c
    where c.code = upper(
      nullif(
        btrim(u.raw_user_meta_data ->> 'selected_country_code'),
        ''
      )
    )
  ),
  (
    select c.code
    from public.countries as c
    where c.code = 'NG'
  )
)
from auth.users as u
where p.id = u.id
  and p.selected_country_code is null
  and (
    exists (
      select 1
      from public.countries as c
      where c.code = upper(
        nullif(
          btrim(u.raw_user_meta_data ->> 'selected_country_code'),
          ''
        )
      )
    )
    or exists (
      select 1
      from public.countries as c
      where c.code = 'NG'
    )
  );

comment on column public.profiles.selected_country_code is
  'Country selected by the manager for their C360 football world.';
