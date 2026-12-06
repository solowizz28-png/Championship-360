-- Integrity tests for migration 004. Run after the migrations.
-- Every rejection is checked against the constraint or message that should
-- cause it, so a test cannot pass for the wrong reason.
\set ON_ERROR_STOP on
\pset tuples_only on

-- Helper: the statement MUST fail, and the error must match the expected pattern
-- (a regular expression tried against the constraint name and the message).
create function pg_temp.expect_error(stmt text, label text, expected text) returns void
language plpgsql as $f$
declare
  msg text;
  cname text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics msg = message_text, cname = constraint_name;
    if (coalesce(cname, '') || ' | ' || msg) ~ expected then
      return;
    end if;
    raise exception 'WRONG ERROR for "%": expected "%", got constraint "%" with message "%"',
      label, expected, cname, msg;
  end;
  raise exception 'EXPECTED AN ERROR BUT NONE HAPPENED: %', label;
end;
$f$;

-- ---------------------------------------------------------------- setup
insert into countries (code, name, timezone) values
  ('GH', 'Ghana', 'Africa/Accra'),
  ('BJ', 'Benin', 'Africa/Porto-Novo');
insert into seasons (id, country_code, number, status)
  values ('b1000000-0000-0000-0000-000000000001', 'GH', 1, 'active');
insert into profiles (id, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'Integrity A'),
  ('a1000000-0000-0000-0000-000000000002', 'Integrity B');
insert into localities (country_code, name, state, zone) values
  ('GH', 'Accra Central', 'Greater Accra', 'South'),
  ('GH', 'Kumasi Central', 'Ashanti', 'Middle'),
  ('BJ', 'Cotonou', 'Littoral', 'South');
insert into elements (category, name, colour_a, colour_b, glyph_code) values
  ('astrology', 'Zenith', '#102030', '#F0C040', 11),
  ('nature', 'Baobab', '#304010', '#E0D0A0', 12);

insert into clubs (id, country_code, locality_id, element_id, name, short_code, founded_year,
                   origin_line, colour_primary, colour_secondary, stadium_name)
values
  ('c1000000-0000-0000-0000-000000000001', 'GH',
   (select id from localities where name = 'Accra Central'),
   (select id from elements where name = 'Zenith'),
   'Accra Zenith', 'ACZ', 1980, 'x', '#102030', '#F0C040', 'Accra Pitch'),
  ('c1000000-0000-0000-0000-000000000002', 'GH',
   (select id from localities where name = 'Kumasi Central'),
   (select id from elements where name = 'Baobab'),
   'Kumasi Baobab', 'KUB', 1981, 'x', '#304010', '#E0D0A0', 'Kumasi Park'),
  ('c1000000-0000-0000-0000-000000000003', 'GH',
   (select id from localities where name = 'Accra Central'),
   (select id from elements where name = 'Baobab'),
   'Accra Baobab', 'ACB', 1982, 'x', '#304010', '#E0D0A0', 'Accra Field'),
  ('c1000000-0000-0000-0000-000000000004', 'GH',
   (select id from localities where name = 'Kumasi Central'),
   (select id from elements where name = 'Zenith'),
   'Kumasi Zenith', 'KUZ', 1983, 'x', '#102030', '#F0C040', 'Kumasi Ground');
insert into clubs (id, country_code, locality_id, element_id, name, short_code, founded_year,
                   origin_line, colour_primary, colour_secondary, stadium_name)
values
  ('c1000000-0000-0000-0000-000000000005', 'BJ',
   (select id from localities where name = 'Cotonou'),
   (select id from elements where name = 'Zenith'),
   'Cotonou Zenith', 'COZ', 1984, 'x', '#102030', '#F0C040', 'Cotonou Pitch');
insert into clubs (id, country_code, locality_id, element_id, name, short_code, founded_year,
                   origin_line, colour_primary, colour_secondary, stadium_name,
                   status, dissolved_at)
values
  ('c1000000-0000-0000-0000-000000000006', 'GH',
   (select id from localities where name = 'Accra Central'),
   (select id from elements where name = 'Zenith'),
   'Accra Dissolved', 'ACD', 1985, 'x', '#102030', '#F0C040', 'Gone Ground',
   'dissolved', now());

-- A club's locality must be in the club's own country
select pg_temp.expect_error($q$
  insert into clubs (country_code, locality_id, element_id, name, short_code, founded_year,
                     origin_line, colour_primary, colour_secondary, stadium_name)
  values ('GH', (select id from localities where name = 'Cotonou'),
          (select id from elements where name = 'Zenith'),
          'Wrong Country Club', 'WCC', 1990, 'x', '#102030', '#F0C040', 'x')
$q$, 'club in another country''s locality', 'clubs_locality_in_country');

-- Only one season per country can be running
select pg_temp.expect_error($q$
  insert into seasons (country_code, number, status) values ('GH', 2, 'active')
$q$, 'second running season', 'seasons_one_running_per_country');
insert into seasons (country_code, number, status) values ('GH', 2, 'setup');

-- ------------------------------------------------------- competitions
insert into competitions (id, country_code, kind, name, tier) values
  ('e1000000-0000-0000-0000-000000000001', 'GH', 'league', 'Ghana Amateur Division', 4),
  ('e1000000-0000-0000-0000-000000000002', 'GH', 'league', 'Ghana Professional Division', 3),
  ('e1000000-0000-0000-0000-000000000003', 'BJ', 'league', 'Benin Amateur Division', 4);
insert into competition_seasons (id, competition_id, season_id) values
  ('f1000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001',
   'b1000000-0000-0000-0000-000000000001'),
  ('f1000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000002',
   'b1000000-0000-0000-0000-000000000001');

select pg_temp.expect_error($q$
  insert into competition_seasons (competition_id, season_id)
  values ('e1000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001')
$q$, 'competition and season in different countries', 'but season');

insert into competition_entries (competition_season_id, club_id, slot) values
  ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1),
  ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 2),
  ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', 3);

select pg_temp.expect_error($q$
  insert into competition_entries (competition_season_id, club_id, slot)
  values ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000005', 9)
$q$, 'club from another country entered', 'belongs to country');
select pg_temp.expect_error($q$
  insert into competition_entries (competition_season_id, club_id, slot)
  values ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000006', 9)
$q$, 'dissolved club entered', 'so it cannot be entered');
select pg_temp.expect_error($q$
  insert into competition_entries (competition_season_id, club_id, slot)
  values ('f1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', 1)
$q$, 'club in two leagues in one season', 'competition_entries_one_league_per_season');
select pg_temp.expect_error($q$
  insert into competition_entries (competition_season_id, club_id, slot)
  values ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000004', 0)
$q$, 'slot below 1', 'competition_entries_slot_positive');
-- A club not yet in a league this season can join one
insert into competition_entries (competition_season_id, club_id, slot)
  values ('f1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000004', 1);

-- ------------------------------------------------------------ fixtures
insert into fixtures (id, competition_season_id, matchday, scheduled_at,
                      home_club_id, away_club_id, seed)
values ('91000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 1, now(),
        'c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 1);

-- Both clubs must be entered in the competition season
select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('f1000000-0000-0000-0000-000000000001', 3, now(),
          'c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000004', 1)
$q$, 'away club not entered', 'fixtures_away_club_entered');
select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('f1000000-0000-0000-0000-000000000001', 3, now(),
          'c1000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000001', 1)
$q$, 'home club not entered', 'fixtures_home_club_entered');

-- A club cannot play twice on a matchday, even once as home and once as away
select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('f1000000-0000-0000-0000-000000000001', 1, now(),
          'c1000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 1)
$q$, 'club away on a matchday it already plays at home', 'fixture_clubs_one_per_matchday');
select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('f1000000-0000-0000-0000-000000000001', 1, now(),
          'c1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000003', 1)
$q$, 'club home on a matchday it already plays away', 'fixture_clubs_one_per_matchday');
-- Different matchday is fine
insert into fixtures (id, competition_season_id, matchday, scheduled_at,
                      home_club_id, away_club_id, seed)
values ('91000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', 2, now(),
        'c1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000003', 2);

-- A void fixture releases its slot, and restoring it is blocked if the slot is taken
insert into fixtures (id, competition_season_id, matchday, scheduled_at,
                      home_club_id, away_club_id, seed)
values ('91000000-0000-0000-0000-000000000005', 'f1000000-0000-0000-0000-000000000001', 5, now(),
        'c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', 5);
select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('f1000000-0000-0000-0000-000000000001', 5, now(),
          'c1000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 6)
$q$, 'reversed duplicate fixture', 'fixture_clubs_one_per_matchday');
update fixtures set status = 'void' where id = '91000000-0000-0000-0000-000000000005';
insert into fixtures (id, competition_season_id, matchday, scheduled_at,
                      home_club_id, away_club_id, seed)
values ('91000000-0000-0000-0000-000000000006', 'f1000000-0000-0000-0000-000000000001', 5, now(),
        'c1000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 6);
select pg_temp.expect_error($q$
  update fixtures set status = 'scheduled' where id = '91000000-0000-0000-0000-000000000005'
$q$, 'restoring a void fixture into a taken slot', 'fixture_clubs_one_per_matchday');

-- ----------------------------------------------- players, squads, contracts
insert into players (id, role_group, given_name, family_name, birth_season, nationality, source)
values
  ('d1000000-0000-0000-0000-000000000001', 'outfield', 'Kojo', 'Mensah', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000002', 'outfield', 'Kwame', 'Owusu', -21, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000003', 'outfield', 'Yaw', 'Boateng', -19, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000004', 'gk', 'Kofi', 'Adjei', -22, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000005', 'outfield', 'Ama', 'Asare', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000006', 'outfield', 'Kojo', 'Quaye', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000007', 'outfield', 'Nii', 'Lamptey', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000008', 'outfield', 'Kojo', 'Annan', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000009', 'outfield', 'Yaw', 'Darko', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000010', 'outfield', 'Kwesi', 'Tetteh', -20, 'GH', 'worldgen'),
  ('d1000000-0000-0000-0000-000000000011', 'outfield', 'Kojo', 'Ofori', -20, 'GH', 'worldgen');
-- 01 A1, 02 A2, 03 A3 (sub), 04 G1, 05 B1 (club 2), 06 C1 (club 3),
-- 07 N1 (no contract), 08 U1 (no registration), 09 R1 (retired), 10 T1 (history), 11 A4 (spare)

insert into registrations (player_id, club_id, squad, from_day) values
  ('d1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 'youth', 0),
  ('d1000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000001', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000005', 'c1000000-0000-0000-0000-000000000002', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000006', 'c1000000-0000-0000-0000-000000000003', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000007', 'c1000000-0000-0000-0000-000000000001', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000009', 'c1000000-0000-0000-0000-000000000001', 'senior', 0),
  ('d1000000-0000-0000-0000-000000000011', 'c1000000-0000-0000-0000-000000000001', 'senior', 0);
insert into contracts (player_id, club_id, wage, start_day, end_day, status) values
  ('d1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000001', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000001', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000005', 'c1000000-0000-0000-0000-000000000002', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000006', 'c1000000-0000-0000-0000-000000000003', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000009', 'c1000000-0000-0000-0000-000000000001', 1000, 0, 91, 'active'),
  ('d1000000-0000-0000-0000-000000000011', 'c1000000-0000-0000-0000-000000000001', 1000, 0, 91, 'active');
update players set status = 'retired' where id = 'd1000000-0000-0000-0000-000000000009';

-- Retired players cannot sign or register
select pg_temp.expect_error($q$
  insert into contracts (player_id, club_id, wage, start_day, end_day)
  values ('d1000000-0000-0000-0000-000000000009', 'c1000000-0000-0000-0000-000000000002', 1000, 0, 91)
$q$, 'contract for a retired player', 'is not active');
select pg_temp.expect_error($q$
  insert into registrations (player_id, club_id, squad, from_day)
  values ('d1000000-0000-0000-0000-000000000009', 'c1000000-0000-0000-0000-000000000002', 'senior', 100)
$q$, 'registration for a retired player', 'is not active');

-- Registration history cannot overlap, but back-to-back stints are fine
insert into registrations (player_id, club_id, squad, from_day, to_day) values
  ('d1000000-0000-0000-0000-000000000010', 'c1000000-0000-0000-0000-000000000001', 'senior', 0, 10);
insert into registrations (player_id, club_id, squad, from_day) values
  ('d1000000-0000-0000-0000-000000000010', 'c1000000-0000-0000-0000-000000000002', 'senior', 10);
select pg_temp.expect_error($q$
  insert into registrations (player_id, club_id, squad, from_day, to_day)
  values ('d1000000-0000-0000-0000-000000000010', 'c1000000-0000-0000-0000-000000000003', 'senior', 5, 8)
$q$, 'overlapping registration history', 'registrations_no_overlap');

-- --------------------------------------------------------------- lineups
-- Valid lineup rows
insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code,
                                    is_starter, sub_order)
values
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
   'd1000000-0000-0000-0000-000000000001', 0, 'DC', true, null),
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
   'd1000000-0000-0000-0000-000000000002', 1, 'DL', true, null),
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
   'd1000000-0000-0000-0000-000000000004', 2, 'GK', true, null),
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
   'd1000000-0000-0000-0000-000000000003', 11, 'ST', false, 1),
  ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002',
   'd1000000-0000-0000-0000-000000000005', 0, 'DC', true, null);

-- Slot and substitute rules
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 11, 'ST', true, null)
$q$, 'starter in a substitute slot', 'lineup_slot_matches_role');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 5, 'ST', false, 1)
$q$, 'substitute in a starter slot', 'lineup_slot_matches_role');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 18, 'ST', false, 8)
$q$, 'an eighth substitute', 'lineup_slot_matches_role');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 12, 'ST', false, 5)
$q$, 'substitute order does not match slot', 'lineup_sub_order_matches_slot');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 5, 'ST', true, 1)
$q$, 'starter with a substitute order', 'lineup_sub_order_matches_slot');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 0, 'ST', true, null)
$q$, 'two players in one slot', 'slot_index');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000001', 5, 'DC', true, null)
$q$, 'same player twice in a fixture',
  'fixture_lineup_players_pkey|lineup_player_club_unique');

-- Eligibility
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000005', 6, 'DC', true, null)
$q$, 'player registered with the other club', 'is not registered with club');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000008', 6, 'DC', true, null)
$q$, 'player with no registration', 'is not registered with club');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000007', 6, 'DC', true, null)
$q$, 'registered player with no active contract', 'has no active contract');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000009', 6, 'DC', true, null)
$q$, 'retired player', 'is not active');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003',
          'd1000000-0000-0000-0000-000000000006', 0, 'DC', true, null)
$q$, 'lineup for a club that is not in the fixture', 'lineup_club_in_fixture');

-- ---------------------------------------------------------------- events
insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id, player_id, x, y)
values ('91000000-0000-0000-0000-000000000001', 1, 5, 0, 'pass',
        'c1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 40, 40);
select pg_temp.expect_error($q$
  insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id)
  values ('91000000-0000-0000-0000-000000000001', 2, 6, 0, 'pass',
          'c1000000-0000-0000-0000-000000000003')
$q$, 'event for a club not in the fixture', 'events_club_in_fixture');
select pg_temp.expect_error($q$
  insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id, player_id)
  values ('91000000-0000-0000-0000-000000000001', 3, 7, 0, 'pass',
          'c1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000005')
$q$, 'event player from the other club', 'events_player_in_lineup');
select pg_temp.expect_error($q$
  insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id, player_id)
  values ('91000000-0000-0000-0000-000000000001', 4, 8, 0, 'pass',
          'c1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000011')
$q$, 'event player not in the lineup', 'events_player_in_lineup');
select pg_temp.expect_error($q$
  insert into fixture_events (fixture_id, seq, match_minute, match_second, type, player_id)
  values ('91000000-0000-0000-0000-000000000001', 5, 9, 0, 'pass',
          'd1000000-0000-0000-0000-000000000001')
$q$, 'event player without a club', 'events_player_has_club');
select pg_temp.expect_error($q$
  insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id, player_id, player2_id)
  values ('91000000-0000-0000-0000-000000000001', 6, 10, 0, 'tackle',
          'c1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011')
$q$, 'second event player not in the lineup', 'events_player2_in_lineup');
-- A tackle on an opponent who is in the lineup is valid
insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id, player_id, player2_id)
values ('91000000-0000-0000-0000-000000000001', 7, 11, 0, 'tackle',
        'c1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001',
        'd1000000-0000-0000-0000-000000000005');

-- -------------------------------------------------------------- standings
insert into standings (competition_season_id, club_id, position) values
  ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1);
select pg_temp.expect_error($q$
  insert into standings (competition_season_id, club_id, position)
  values ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 1)
$q$, 'two clubs in the same position', 'standings_position_unique');
select pg_temp.expect_error($q$
  insert into standings (competition_season_id, club_id, position)
  values ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 0)
$q$, 'position zero', 'standings_position_positive');
insert into standings (competition_season_id, club_id, position) values
  ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 2),
  ('f1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', null);

-- ------------------------------------------- finishing a fixture freezes it
update fixtures
  set status = 'completed', home_goals = 1, away_goals = 0, completed_at = now(),
      engine_version = 'test-1', ruleset_version = 1
  where id = '91000000-0000-0000-0000-000000000001';
select pg_temp.expect_error($q$
  update fixture_lineup_players set is_starter = is_starter
  where fixture_id = '91000000-0000-0000-0000-000000000001'
$q$, 'editing a lineup after the match', 'lineups cannot change');
select pg_temp.expect_error($q$
  delete from fixture_lineup_players
  where fixture_id = '91000000-0000-0000-0000-000000000001'
$q$, 'deleting a lineup after the match', 'lineups cannot change');
select pg_temp.expect_error($q$
  delete from fixtures where id = '91000000-0000-0000-0000-000000000001'
$q$, 'deleting a played fixture', 'cannot be deleted');
select pg_temp.expect_error($q$
  insert into fixture_lineup_players (fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order)
  values ('91000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001',
          'd1000000-0000-0000-0000-000000000011', 6, 'DC', true, null)
$q$, 'adding to a lineup after the match', 'lineups cannot change');

-- ------------------------------ season-bound control, tenures, club control
-- (re-checks the confirmed hard rule D-002 against the exact constraint names)
insert into club_control (club_id) values
  ('c1000000-0000-0000-0000-000000000001'),
  ('c1000000-0000-0000-0000-000000000002');
insert into club_season_control (club_id, season_id, human_profile_id) values
  ('c1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001',
   'a1000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$
  insert into club_season_control (club_id, season_id, human_profile_id) values
    ('c1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001',
     'a1000000-0000-0000-0000-000000000002')
$q$, 'second human on the same club and season', 'club_season_control_pkey');
select pg_temp.expect_error($q$
  insert into manager_tenures (club_id, profile_id, season_id) values
    ('c1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002',
     'b1000000-0000-0000-0000-000000000001')
$q$, 'tenure for a human who is not the season controller', 'tenures_match_season_control');
insert into manager_tenures (club_id, profile_id, season_id) values
  ('c1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001',
   'b1000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$
  insert into manager_tenures (club_id, profile_id, season_id) values
    ('c1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001',
     'b1000000-0000-0000-0000-000000000001')
$q$, 'second open tenure on the same club',
  'manager_tenures_one_open_per_club|manager_tenures_one_open_per_profile');
insert into club_season_control (club_id, season_id, human_profile_id) values
  ('c1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001',
   'a1000000-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$
  insert into manager_tenures (club_id, profile_id, season_id) values
    ('c1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001',
     'b1000000-0000-0000-0000-000000000001')
$q$, 'one person with two open tenures', 'manager_tenures_one_open_per_profile');

-- Club control states still need a controller exactly when a human holds the club
select pg_temp.expect_error($q$
  update club_control set state = 'human_active'
  where club_id = 'c1000000-0000-0000-0000-000000000001'
$q$, 'human_active without a controller', 'violates check constraint "club_control');
select pg_temp.expect_error($q$
  update club_control set state = 'caretaker_held'
  where club_id = 'c1000000-0000-0000-0000-000000000001'
$q$, 'caretaker_held without a controller', 'violates check constraint "club_control');
update club_control
  set state = 'human_active', controller_profile_id = 'a1000000-0000-0000-0000-000000000001'
  where club_id = 'c1000000-0000-0000-0000-000000000001';
select pg_temp.expect_error($q$
  update club_control set state = 'pool'
  where club_id = 'c1000000-0000-0000-0000-000000000001'
$q$, 'pool state that still has a controller', 'violates check constraint "club_control');

select 'ALL INTEGRITY TESTS PASSED' as result;
