\set ON_ERROR_STOP on

do $test$
declare
  n integer;
begin
  select count(*)
  into n
  from competitions
  where country_code = 'NG'
    and kind = 'league'
    and tier = 2
    and group_number = 2;

  if n <> 1 then
    raise exception 'Expected one Championship Group 2 competition, got %', n;
  end if;

  select count(*)
  into n
  from competition_entries e
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions c on c.id = cs.competition_id
  where c.country_code = 'NG'
    and c.tier = 2
    and c.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 20 then
    raise exception 'Expected 20 clubs in Championship Group 2, got %', n;
  end if;

  select count(*)
  into n
  from clubs c
  join competition_entries e on e.club_id = c.id
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions comp on comp.id = cs.competition_id
  where comp.tier = 2
    and comp.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 20 then
    raise exception 'Expected 20 distinct clubs in Group 2, got %', n;
  end if;

  select count(*)
  into n
  from registrations r
  join competition_entries e on e.club_id = r.club_id
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions comp on comp.id = cs.competition_id
  where comp.tier = 2
    and comp.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 440 then
    raise exception 'Expected 440 registered players in Group 2, got %', n;
  end if;

  select count(*)
  into n
  from player_condition pc
  join registrations r on r.player_id = pc.player_id
  join competition_entries e on e.club_id = r.club_id
  join competition_seasons cs on cs.id = e.competition_season_id
  join competitions comp on comp.id = cs.competition_id
  where comp.tier = 2
    and comp.group_number = 2
    and cs.season_id = (
      select id from seasons
      where country_code = 'NG' and number = 1
    );

  if n <> 440 then
    raise exception 'Expected 440 player condition records, got %', n;
  end if;

  raise notice 'ADDITIONAL GROUP DATABASE TESTS PASSED';
end
$test$;
