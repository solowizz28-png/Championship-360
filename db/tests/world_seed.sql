-- Checks that a generated world loaded cleanly into an empty database.
\set ON_ERROR_STOP on
\pset tuples_only on

do $t$
declare
  n integer;
begin
  select count(*) into n from clubs;
  if n <> 80 then raise exception 'expected 80 clubs, got %', n; end if;

  select count(*) into n from club_control where state = 'pool' and controller_profile_id is null;
  if n <> 80 then raise exception 'expected 80 pool clubs, got %', n; end if;

  select count(*) into n from competitions where kind = 'league' and tier between 1 and 4;
  if n <> 4 then raise exception 'expected 4 leagues, got %', n; end if;

  if exists (
    select 1 from competition_entries group by competition_season_id having count(*) <> 20
  ) then raise exception 'every division should have 20 clubs'; end if;

  select count(*) into n from players;
  if n <> 1760 then raise exception 'expected 1760 players, got %', n; end if;
  select count(*) into n from players where role_group = 'gk';
  if n <> 160 then raise exception 'expected 160 goalkeepers, got %', n; end if;
  select count(*) into n from player_skills;
  if n <> 1760 then raise exception 'expected 1760 skill rows, got %', n; end if;
  select count(*) into n from player_traits;
  if n <> 1760 then raise exception 'expected 1760 trait rows, got %', n; end if;

  if exists (select 1 from registrations group by club_id having count(*) <> 22) then
    raise exception 'every club should have 22 registered players';
  end if;
  if exists (select 1 from registrations where to_day is not null) then
    raise exception 'all registrations should be open';
  end if;

  if exists (
    select p.id from players p
    left join player_positions pp on pp.player_id = p.id and pp.slot = 'primary'
    where pp.player_id is null
  ) then raise exception 'every player needs a primary position'; end if;

  select count(*) into n from player_positions where slot = 'secondary';
  if n < 400 or n > 800 then raise exception 'unexpected secondary position count %', n; end if;

  if exists (select 1 from players where bloom_profile is null or appearance_seed is null) then
    raise exception 'every generated player needs a bloom profile and appearance seed';
  end if;
  select count(distinct bloom_profile) into n from players;
  if n <> 3 then raise exception 'expected all three bloom profiles, got %', n; end if;

  if exists (
    select 1 from competition_entries e
    join clubs c on c.id = e.club_id
    group by e.competition_season_id
    having count(distinct c.short_code) <> 20
  ) then raise exception 'short codes must be unique inside a division'; end if;

  if exists (select 1 from player_skills where potential_si < 100 or potential_si > 1000) then
    raise exception 'potential out of range';
  end if;
end
$t$;

select 'WORLD SEED LOADED AND VERIFIED' as result;
