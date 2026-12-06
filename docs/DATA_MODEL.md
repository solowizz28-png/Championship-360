# Data Model

Tables marked [M1] are built in the first milestone. Everything else is designed now and built in its phase.

## Conventions
- Primary keys are UUIDs, except reference tables, which use short text codes.
- Money is a bigint in whole currency units. Never floats. (Phase 2 onward.)
- Real time is timestamptz in UTC. Game time is season_id plus an integer game_day.
- Players of the game have no write access to game tables. All writes go through server functions. Row Level Security gives read access to the manager's own club data and public competition data.
- Anything that can change in future (weights, thresholds, prices) lives in game_parameters, never in code.
- Every generated entity can be reproduced from the world seed plus its own seed.
- Statuses are constrained text or enums, never free text.

## World and identity
- profiles [M1]: id (= auth user id), display_name, created_at, last_active_at.
- countries [M1]: code, name, timezone.
- seasons [M1]: id, country_code, number, status (setup, active, transition, intermission), starts_at, ends_at. Unique (country_code, number).
- world_clock [M1]: country_code, game_day, anchored_at, speed. Speed above 1 lets us run a season in minutes during testing.
- game_parameters [M1]: key, version, value (json), effective_from_season_id. Primary key (key, version).

## Reference data [M1 unless noted]
- positions: code, role_group (outfield or gk).
- position_adjacency: position_a, position_b. Stored once per pair, with a check that a < b.
- skills: code, category, applies_to (outfield, gk or both), column_name.
- position_profiles: position_code, skill_code, weight.
- localities: id, country_code, name, state, zone.
- elements: id, category (nature, astrology, culture), name, colour_a, colour_b, glyph_code.
- name_groups: id, label, reviewed (boolean). Unreviewed groups are never used in production.
- name_parts: id, group_id, kind (given, surname, urban_given, nickname), text, weight.
- appearance_parts [later]: id, part_type, code, weight, min_age.

## Clubs
- clubs [M1]: id, country_code, locality_id, element_id, name, short_code, founded_year, origin_line, colour_primary, colour_secondary, badge_codes (small integers), stadium_name, status (active or dissolved), dissolved_at, has_human_history (boolean).
- club_identities [later]: club_id, name, short_code, badge_codes, valid_from_season, valid_to_season.
- club_control [M1]: club_id (primary key), state (pool, human_active, caretaker_held, relinquished, dissolved), controller_profile_id (nullable), state_since.
- club_season_control [M1]: club_id, season_id, human_profile_id. Unique (club_id, season_id). This enforces the season-bound hard rule in the database.
- manager_tenures [M1]: id, club_id, profile_id, season_id, started_at, ended_at, end_reason. Partial unique indexes: one open tenure per club and one open tenure per profile.

## Players
- players [M1]: id, role_group (never changes), given_name, family_name, nickname, name_group_id, birth_season, nationality, origin_locality_id, status (active, retired, archived), source (worldgen or academy).
- player_skills [M1]: player_id, 30 smallint skill columns each with CHECK 1-10, potential_si, updated_season. A CHECK ties filled columns to role_group.
- player_traits [M1]: player_id plus the 7 trait values.
- player_condition [M1, filled from Phase 2]: player_id, fitness, morale, injured_until_day. Kept separate because it changes often.
- player_positions [M1]: player_id, slot (primary or secondary), position_code, familiarity. Primary key (player_id, slot). A trigger enforces adjacency and the GK rules.
- player_appearance [M1]: player_id plus about 16 smallint codes.
- contracts [M1]: id, player_id, club_id, wage, start_day, end_day, status. Partial unique: one active contract per player.
- registrations [M1]: id, player_id, club_id, squad (senior or youth), from_day, to_day. Partial unique: one open registration per player.
- player_season_stats [M1]: player_id, season_id, competition_season_id, appearances, minutes, goals, assists, cards.

## Competition
Competition
- - competitions [M1]: id, country_code, kind (league or cup), name, tier (1-4), group_number (positive smallint for leagues; NULL for cups). Each league group has a unique identity within its country and tier. Premier Division (tier 1) is restricted to Group 1.
- competition_seasons [M1]: id, competition_id, season_id, status.
- competition_entries [M1]: competition_season_id, club_id, slot (1-20). Each league group accommodates a maximum of 20 clubs.
- fixtures [M1]: id, competition_season_id, matchday, scheduled_at, home_club_id, away_club_id, status, home_goals, away_goals, seed, engine_version, ruleset_version, completed_at. CHECK home <> away. Unique (competition_season_id, matchday, home_club_id).
- fixture_lineup_players [M1]: fixture_id, club_id, player_id, slot_index, position_code, is_starter, sub_order.
- fixture_events [M1]: fixture_id, seq, minute, second, type, club_id, player_id, player2_id, x, y, zone, outcome. Primary key (fixture_id, seq). Partitioned by season.
- standings [M1]: competition_season_id, club_id, played, won, drawn, lost, goals_for, goals_against, points, position. Updated in the same transaction that completes a fixture.
- club_tactics [M1]: id, club_id, version, formation_code, settings (small validated JSON). This is a deliberate exception to "no JSON for game state": the set is small and versioned.

## Operations
- season_transition_steps [M1]: season_id, step, status (pending, running, done), started_at, finished_at. Primary key (season_id, step).
- audit_log [M1]: id, at, actor, action, entity, entity_id, details (json). Append-only.
- jobs [M1]: owned by the queue library.
- moderation_lists [later]: kind, text.

## Later phases
- Finance: ledger_accounts (club and the two system accounts), ledger_transactions (unique idempotency key), ledger_entries (sum to zero per transaction), club_balances (cache), payroll_runs (unique per club and pay period), economy_snapshots.
- Sponsorship: sponsorship_offers, sponsorship_contracts.
- Market: listings, bids, transfers, loans.
- Academy: academies, academy_pulls (unique per academy and week), academy_offers.

## Integrity rules enforced by the database
1. A club cannot have two different human controllers in one season (club_season_control).
2. A person has at most one open club tenure, and a club at most one.
3. A player has at most one active contract and one open registration.
4. Skills are 1-10, with the right columns filled for the role group.
5. A player has at most two positions; the secondary is adjacent to the primary; goalkeepers have none.
6. A fixture has one result, and home and away clubs differ.
7. Ledger entries in each transaction sum to zero (Phase 2).
8. Payroll runs once per club per pay period (Phase 2).
9. Academy pulls happen once per academy per Sunday (Phase 4).
10. Season transition steps run once per season each.
