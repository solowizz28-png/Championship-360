-- Migration 004: integrity hardening.
-- Additive constraints only. No confirmed game rule is changed.
--
-- Assumptions:
-- 1. A club plays at most once per competition matchday, home or away.
--    A void fixture releases its slot.
-- 2. A club is entered in at most one league per season (cups are not limited).
-- 3. New competition entries need an active club from the competition's country.
-- 4. A player can be selected only while the fixture is scheduled, lineup_locked or
--    postponed, and only if the player is active, has an open registration (senior or
--    youth) with the club, and an active contract with the club.
--    Injuries and suspensions are enforced from Phase 2.
-- 5. Matchday shape (D-010): starters in slots 0-10, substitutes in slots 11-17.
--    "Exactly 11 starters" is a lock-time check in the service, not here.
-- 6. A manager tenure must match the human recorded in club_season_control (D-002).
-- 7. Only active players can receive new contracts or registrations.

create extension if not exists btree_gist;

-- 1. One fixture per club per matchday ------------------------------------

create table fixture_clubs (
  fixture_id uuid not null references fixtures (id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  club_id uuid not null references clubs (id),
  competition_season_id uuid not null,
  matchday integer not null,
  counts_for_matchday boolean not null,
  primary key (fixture_id, side),
  unique (fixture_id, club_id)
);

create unique index fixture_clubs_one_per_matchday
  on fixture_clubs (competition_season_id, matchday, club_id)
  where counts_for_matchday;

insert into fixture_clubs
  (fixture_id, side, club_id, competition_season_id, matchday, counts_for_matchday)
select id, 'home', home_club_id, competition_season_id, matchday, status <> 'void' from fixtures
union all
select id, 'away', away_club_id, competition_season_id, matchday, status <> 'void' from fixtures;

create function sync_fixture_clubs() returns trigger
language plpgsql as $$
begin
  insert into fixture_clubs
    (fixture_id, side, club_id, competition_season_id, matchday, counts_for_matchday)
  values
    (new.id, 'home', new.home_club_id, new.competition_season_id, new.matchday, new.status <> 'void'),
    (new.id, 'away', new.away_club_id, new.competition_season_id, new.matchday, new.status <> 'void')
  on conflict (fixture_id, side) do update set
    club_id = excluded.club_id,
    competition_season_id = excluded.competition_season_id,
    matchday = excluded.matchday,
    counts_for_matchday = excluded.counts_for_matchday;
  return null;
end;
$$;

create trigger fixtures_sync_clubs
  after insert or update on fixtures
  for each row execute function sync_fixture_clubs();

-- Played fixtures are history and cannot be deleted.
create function forbid_played_fixture_delete() returns trigger
language plpgsql as $$
begin
  if old.status in ('simulating', 'completed') then
    raise exception 'fixture % is % and cannot be deleted', old.id, old.status;
  end if;
  return old;
end;
$$;

create trigger fixtures_no_delete_after_play
  before delete on fixtures
  for each row execute function forbid_played_fixture_delete();

-- 2. Fixture clubs must be entered in the competition season ---------------

alter table fixtures
  add constraint fixtures_home_club_entered
    foreign key (competition_season_id, home_club_id)
    references competition_entries (competition_season_id, club_id),
  add constraint fixtures_away_club_entered
    foreign key (competition_season_id, away_club_id)
    references competition_entries (competition_season_id, club_id);

alter table competition_entries
  add column season_id uuid,
  add column competition_kind text;

update competition_entries e
  set season_id = cs.season_id, competition_kind = c.kind
  from competition_seasons cs
  join competitions c on c.id = cs.competition_id
  where cs.id = e.competition_season_id;

alter table competition_entries
  alter column season_id set not null,
  alter column competition_kind set not null,
  add constraint competition_entries_slot_positive check (slot > 0);

create unique index competition_entries_one_league_per_season
  on competition_entries (club_id, season_id) where competition_kind = 'league';

create function enforce_competition_entry() returns trigger
language plpgsql as $$
declare
  comp_country text;
  comp_kind text;
  comp_season uuid;
  club_country text;
  club_status text;
begin
  select c.country_code, c.kind, cs.season_id
    into comp_country, comp_kind, comp_season
  from competition_seasons cs
  join competitions c on c.id = cs.competition_id
  where cs.id = new.competition_season_id;

  select country_code, status into club_country, club_status
  from clubs where id = new.club_id;

  if club_country is distinct from comp_country then
    raise exception 'club % belongs to country %, the competition is in %',
      new.club_id, club_country, comp_country;
  end if;
  if tg_op = 'INSERT' and club_status is distinct from 'active' then
    raise exception 'club % is %, so it cannot be entered', new.club_id, club_status;
  end if;
  new.season_id := comp_season;
  new.competition_kind := comp_kind;
  return new;
end;
$$;

create trigger competition_entries_check
  before insert or update on competition_entries
  for each row execute function enforce_competition_entry();

create function enforce_competition_season_country() returns trigger
language plpgsql as $$
declare
  comp_country text;
  season_country text;
begin
  select country_code into comp_country from competitions where id = new.competition_id;
  select country_code into season_country from seasons where id = new.season_id;
  if comp_country is distinct from season_country then
    raise exception 'competition % is in country %, but season % is in country %',
      new.competition_id, comp_country, new.season_id, season_country;
  end if;
  return new;
end;
$$;

create trigger competition_seasons_country_check
  before insert or update on competition_seasons
  for each row execute function enforce_competition_season_country();

-- 3. Lineup integrity ------------------------------------------------------

alter table fixture_lineup_players
  add constraint lineup_club_in_fixture
    foreign key (fixture_id, club_id) references fixture_clubs (fixture_id, club_id),
  add constraint lineup_player_club_unique unique (fixture_id, club_id, player_id),
  add constraint lineup_slot_matches_role
    check ((is_starter and slot_index between 0 and 10)
        or ((not is_starter) and slot_index between 11 and 17)),
  add constraint lineup_sub_order_matches_slot
    check ((is_starter and sub_order is null)
        or ((not is_starter) and sub_order = slot_index - 10));

create function enforce_lineup_eligibility() returns trigger
language plpgsql as $$
declare
  f_status text;
  p_status text;
begin
  select status into f_status from fixtures where id = new.fixture_id;
  if f_status is null or f_status not in ('scheduled', 'lineup_locked', 'postponed') then
    raise exception 'lineups cannot change once a fixture is %', coalesce(f_status, 'missing');
  end if;

  select status into p_status from players where id = new.player_id;
  if p_status is distinct from 'active' then
    raise exception 'player % is not active (status: %)', new.player_id, coalesce(p_status, 'missing');
  end if;

  if not exists (
    select 1 from registrations r
    where r.player_id = new.player_id and r.club_id = new.club_id and r.to_day is null
  ) then
    raise exception 'player % is not registered with club %', new.player_id, new.club_id;
  end if;

  if not exists (
    select 1 from contracts c
    where c.player_id = new.player_id and c.club_id = new.club_id and c.status = 'active'
  ) then
    raise exception 'player % has no active contract with club %', new.player_id, new.club_id;
  end if;
  return new;
end;
$$;

create trigger lineup_eligibility_check
  before insert or update on fixture_lineup_players
  for each row execute function enforce_lineup_eligibility();

create function forbid_lineup_delete_after_play() returns trigger
language plpgsql as $$
declare
  f_status text;
begin
  select status into f_status from fixtures where id = old.fixture_id;
  if f_status in ('simulating', 'completed') then
    raise exception 'lineups cannot change once a fixture is %', f_status;
  end if;
  return old;
end;
$$;

create trigger lineup_no_delete_after_play
  before delete on fixture_lineup_players
  for each row execute function forbid_lineup_delete_after_play();

-- 4. Match events must involve the fixture's own clubs and lineup players ---

alter table fixture_events
  add constraint events_player_has_club check (player_id is null or club_id is not null),
  add constraint events_club_in_fixture
    foreign key (fixture_id, club_id) references fixture_clubs (fixture_id, club_id),
  add constraint events_player_in_lineup
    foreign key (fixture_id, club_id, player_id)
    references fixture_lineup_players (fixture_id, club_id, player_id),
  add constraint events_player2_in_lineup
    foreign key (fixture_id, player2_id)
    references fixture_lineup_players (fixture_id, player_id);

-- 5. Other relational constraints -----------------------------------------

-- Standings positions are unique per competition season. Deferrable, so a
-- recompute can reorder rows inside one transaction.
alter table standings
  add constraint standings_position_positive check (position is null or position >= 1),
  add constraint standings_position_unique
    unique (competition_season_id, position) deferrable initially immediate;

-- A club's locality must be in the club's own country.
alter table localities
  add constraint localities_id_country_unique unique (id, country_code);
alter table clubs
  add constraint clubs_locality_in_country
    foreign key (locality_id, country_code) references localities (id, country_code);

-- Only one season per country is running (active or in transition).
create unique index seasons_one_running_per_country
  on seasons (country_code) where status in ('active', 'transition');

-- A player cannot be registered with two clubs on overlapping days.
alter table registrations
  add constraint registrations_no_overlap
  exclude using gist (
    player_id with =,
    int4range(from_day, coalesce(to_day, 2147483647), '[)') with &&
  );

-- A tenure must match the human recorded for that club and season (D-002).
alter table club_season_control
  add constraint club_season_control_human_unique unique (club_id, season_id, human_profile_id);
alter table manager_tenures
  add constraint tenures_match_season_control
    foreign key (club_id, season_id, profile_id)
    references club_season_control (club_id, season_id, human_profile_id);

-- Only active players can receive new contracts or registrations.
create function require_active_player() returns trigger
language plpgsql as $$
declare
  p_status text;
begin
  select status into p_status from players where id = new.player_id;
  if p_status is distinct from 'active' then
    raise exception 'player % is not active (status: %)', new.player_id, coalesce(p_status, 'missing');
  end if;
  return new;
end;
$$;

create trigger contracts_active_player
  before insert on contracts
  for each row execute function require_active_player();
create trigger registrations_active_player
  before insert on registrations
  for each row execute function require_active_player();
