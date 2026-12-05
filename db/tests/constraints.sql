-- Database tests. Run after the migrations on an empty database.
-- Any failure stops the script with an error.
\set ON_ERROR_STOP on
\pset tuples_only on

-- Helper: the statement MUST fail, otherwise the test fails.
create function pg_temp.expect_error(stmt text, label text) returns void
language plpgsql as $f$
begin
  begin
    execute stmt;
  exception when others then
    return;
  end;
  raise exception 'EXPECTED AN ERROR BUT NONE HAPPENED: %', label;
end;
$f$;

-- Reference data
do $t$
begin
  if (select count(*) from positions) <> 12 then
    raise exception 'expected 12 positions';
  end if;
  if (select count(*) from position_adjacency) <> 19 then
    raise exception 'expected 19 adjacency pairs';
  end if;
  if not positions_adjacent('DC', 'DL') or not positions_adjacent('DL', 'DC') then
    raise exception 'DC/DL should be adjacent both ways';
  end if;
  if positions_adjacent('DC', 'ST') then
    raise exception 'DC/ST should not be adjacent';
  end if;
end
$t$;

-- Seed data with fixed ids
insert into countries (code, name, timezone) values ('NG', 'Nigeria', 'Africa/Lagos');
insert into seasons (id, country_code, number, status)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'NG', 1, 'active');
insert into profiles (id, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Manager A'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Manager B');
insert into localities (country_code, name, state, zone) values
  ('NG', 'Surulere', 'Lagos', 'South West'),
  ('NG', 'Mushin', 'Lagos', 'South West');
insert into elements (category, name, colour_a, colour_b, glyph_code) values
  ('astrology', 'Eclipse', '#1B1F23', '#E0A526', 1),
  ('culture', 'Highlife', '#2E7D32', '#F2E8CF', 2);
insert into clubs (id, country_code, locality_id, element_id, name, short_code,
                   founded_year, origin_line, colour_primary, colour_secondary, stadium_name)
values
  ('cccccccc-0000-0000-0000-000000000001', 'NG',
   (select id from localities where name = 'Surulere'),
   (select id from elements where name = 'Eclipse'),
   'Surulere Eclipse', 'SUR', 1987, 'Born on a dust pitch.', '#1B1F23', '#E0A526',
   'Surulere Playground'),
  ('cccccccc-0000-0000-0000-000000000002', 'NG',
   (select id from localities where name = 'Mushin'),
   (select id from elements where name = 'Highlife'),
   'Mushin Highlife', 'MUS', 1991, 'Started by the market drummers.', '#2E7D32', '#F2E8CF',
   'Mushin Pitch');
insert into club_control (club_id) values
  ('cccccccc-0000-0000-0000-000000000001'),
  ('cccccccc-0000-0000-0000-000000000002');

-- Club names must be unique among active clubs (case-insensitive)
select pg_temp.expect_error($q$
  insert into clubs (country_code, locality_id, element_id, name, short_code, founded_year,
                     origin_line, colour_primary, colour_secondary, stadium_name)
  values ('NG', (select id from localities where name = 'Mushin'),
          (select id from elements where name = 'Eclipse'),
          'surulere eclipse', 'ABC', 2000, 'x', '#000000', '#FFFFFF', 'x')
$q$, 'duplicate active club name');

-- Season-bound hard rule: a second human cannot control the same club in the same season
insert into club_season_control (club_id, season_id, human_profile_id) values
  ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$
  insert into club_season_control (club_id, season_id, human_profile_id) values
    ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
     'aaaaaaaa-0000-0000-0000-000000000002')
$q$, 'second human on same club and season');

-- Club control state must match controller
select pg_temp.expect_error($q$
  update club_control set state = 'human_active'
  where club_id = 'cccccccc-0000-0000-0000-000000000001'
$q$, 'human_active without a controller');

-- One open tenure per person and per club
insert into manager_tenures (club_id, profile_id, season_id) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
   'bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$
  insert into manager_tenures (club_id, profile_id, season_id) values
    ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001',
     'bbbbbbbb-0000-0000-0000-000000000001')
$q$, 'one person, two open tenures');
select pg_temp.expect_error($q$
  insert into manager_tenures (club_id, profile_id, season_id) values
    ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002',
     'bbbbbbbb-0000-0000-0000-000000000001')
$q$, 'one club, two open tenures');

-- Players and skills
insert into players (id, role_group, given_name, family_name, birth_season, nationality, source)
values
  ('dddddddd-0000-0000-0000-000000000001', 'outfield', 'Tunde', 'Bello', -20, 'NG', 'worldgen'),
  ('dddddddd-0000-0000-0000-000000000002', 'gk', 'Emeka', 'Okafor', -22, 'NG', 'worldgen');

insert into player_skills (
  player_id, role_group,
  positioning, decisions, composure, anticipation, agility, jumping, strength,
  finishing, long_shots, heading, passing, crossing, dribbling, first_touch, tackling,
  marking, set_pieces, vision, off_the_ball, work_rate, teamwork, pace, acceleration,
  stamina, balance, potential_si, updated_season)
values (
  'dddddddd-0000-0000-0000-000000000001', 'outfield',
  5, 5, 5, 5, 5, 5, 5,
  5, 5, 5, 5, 5, 5, 5, 5,
  5, 5, 5, 5, 5, 5, 5, 5,
  5, 5, 600, 1);

insert into player_skills (
  player_id, role_group,
  positioning, decisions, composure, anticipation, agility, jumping, strength,
  reflexes, handling, aerial_command, one_on_ones, distribution,
  potential_si, updated_season)
values (
  'dddddddd-0000-0000-0000-000000000002', 'gk',
  5, 5, 5, 5, 5, 5, 5,
  6, 6, 6, 6, 6,
  600, 1);

select pg_temp.expect_error($q$
  update player_skills set pace = 11 where player_id = 'dddddddd-0000-0000-0000-000000000001'
$q$, 'skill above 10');
select pg_temp.expect_error($q$
  update player_skills set pace = 0 where player_id = 'dddddddd-0000-0000-0000-000000000001'
$q$, 'skill below 1');
select pg_temp.expect_error($q$
  update player_skills set reflexes = 5 where player_id = 'dddddddd-0000-0000-0000-000000000001'
$q$, 'goalkeeper skill on an outfield player');
select pg_temp.expect_error($q$
  update player_skills set finishing = 5 where player_id = 'dddddddd-0000-0000-0000-000000000002'
$q$, 'outfield skill on a goalkeeper');
select pg_temp.expect_error($q$
  update player_skills set pace = null where player_id = 'dddddddd-0000-0000-0000-000000000001'
$q$, 'missing outfield skill');
select pg_temp.expect_error($q$
  update player_skills set role_group = 'gk' where player_id = 'dddddddd-0000-0000-0000-000000000001'
$q$, 'role group differs from the player');

-- Positions
insert into player_positions (player_id, slot, position_code) values
  ('dddddddd-0000-0000-0000-000000000001', 'primary', 'DC'),
  ('dddddddd-0000-0000-0000-000000000001', 'secondary', 'DL'),
  ('dddddddd-0000-0000-0000-000000000002', 'primary', 'GK');
select pg_temp.expect_error($q$
  update player_positions set position_code = 'ST'
  where player_id = 'dddddddd-0000-0000-0000-000000000001' and slot = 'secondary'
$q$, 'secondary not adjacent');
select pg_temp.expect_error($q$
  update player_positions set position_code = 'ST'
  where player_id = 'dddddddd-0000-0000-0000-000000000001' and slot = 'primary'
$q$, 'primary change that breaks adjacency with the secondary');
select pg_temp.expect_error($q$
  insert into player_positions (player_id, slot, position_code)
  values ('dddddddd-0000-0000-0000-000000000001', 'secondary', 'DR')
$q$, 'third position');
select pg_temp.expect_error($q$
  insert into player_positions (player_id, slot, position_code)
  values ('dddddddd-0000-0000-0000-000000000002', 'secondary', 'DC')
$q$, 'goalkeeper secondary');
select pg_temp.expect_error($q$
  update player_positions set position_code = 'GK'
  where player_id = 'dddddddd-0000-0000-0000-000000000001' and slot = 'primary'
$q$, 'GK position on an outfield player');

-- Contracts
insert into contracts (player_id, club_id, wage, start_day, end_day, status) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001',
   50000, 0, 91, 'active');
select pg_temp.expect_error($q$
  insert into contracts (player_id, club_id, wage, start_day, end_day, status) values
    ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002',
     60000, 0, 91, 'active')
$q$, 'second active contract');
select pg_temp.expect_error($q$
  insert into contracts (player_id, club_id, wage, start_day, end_day, status) values
    ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000001',
     60000, 50, 10, 'offered')
$q$, 'contract ending before it starts');

-- Registrations: one open registration per player
insert into registrations (player_id, club_id, squad, from_day) values
  ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'senior', 0);
select pg_temp.expect_error($q$
  insert into registrations (player_id, club_id, squad, from_day) values
    ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002', 'senior', 0)
$q$, 'second open registration');

-- Competition
insert into competitions (id, country_code, kind, name, tier) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'NG', 'league', 'Amateur Division', 4);
select pg_temp.expect_error($q$
  insert into competitions (country_code, kind, name) values ('NG', 'league', 'No Tier League')
$q$, 'league without a tier');
insert into competition_seasons (id, competition_id, season_id) values
  ('ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001',
   'bbbbbbbb-0000-0000-0000-000000000001');
insert into competition_entries (competition_season_id, club_id, slot) values
  ('ffffffff-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 1),
  ('ffffffff-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002', 2);

insert into fixtures (id, competition_season_id, matchday, scheduled_at,
                      home_club_id, away_club_id, seed)
values ('99999999-0000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-000000000001', 1,
        now(), 'cccccccc-0000-0000-0000-000000000001',
        'cccccccc-0000-0000-0000-000000000002', 12345);

select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('ffffffff-0000-0000-0000-000000000001', 2, now(),
          'cccccccc-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 1)
$q$, 'club playing itself');
select pg_temp.expect_error($q$
  insert into fixtures (competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, seed)
  values ('ffffffff-0000-0000-0000-000000000001', 1, now(),
          'cccccccc-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002', 1)
$q$, 'duplicate fixture');
select pg_temp.expect_error($q$
  update fixtures set status = 'completed'
  where id = '99999999-0000-0000-0000-000000000001'
$q$, 'completed fixture without a result');
update fixtures
  set status = 'completed', home_goals = 2, away_goals = 1, completed_at = now()
  where id = '99999999-0000-0000-0000-000000000001';

insert into fixture_events (fixture_id, seq, match_minute, match_second, type, club_id, x, y)
values ('99999999-0000-0000-0000-000000000001', 0, 0, 0, 'kickoff',
        'cccccccc-0000-0000-0000-000000000001', 50, 50);
select pg_temp.expect_error($q$
  insert into fixture_events (fixture_id, seq, match_minute, match_second, type, x, y)
  values ('99999999-0000-0000-0000-000000000001', 1, 3, 10, 'pass', 101, 50)
$q$, 'pitch coordinate out of range');

-- Standings
insert into standings (competition_season_id, club_id, played, won, drawn, lost,
                       goals_for, goals_against, points)
values ('ffffffff-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001',
        1, 1, 0, 0, 2, 1, 3);
select pg_temp.expect_error($q$
  insert into standings (competition_season_id, club_id, played, won, drawn, lost, points)
  values ('ffffffff-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002',
          2, 1, 0, 0, 3)
$q$, 'played does not equal won + drawn + lost');
select pg_temp.expect_error($q$
  insert into standings (competition_season_id, club_id, played, won, drawn, lost, points)
  values ('ffffffff-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000002',
          1, 1, 0, 0, 2)
$q$, 'wrong points total');

-- Audit log is append-only
insert into audit_log (actor, action, entity) values ('test', 'create', 'club');
select pg_temp.expect_error($q$update audit_log set actor = 'x'$q$, 'audit log update');
select pg_temp.expect_error($q$delete from audit_log$q$, 'audit log delete');

select 'ALL DATABASE TESTS PASSED' as result;
