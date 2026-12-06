-- Migration 008: allow multiple groups within the same division.
--
-- League groups are identified by country, tier and group_number.
-- Migration 006 already enforces that identity.
--
-- The old country/name constraint prevented a division from having
-- multiple groups with the same competition name.
-- Cup competitions retain country/name uniqueness.

alter table competitions
  drop constraint competitions_country_code_name_key;

create unique index competitions_unique_cup_name
  on competitions (country_code, name)
  where kind = 'cup';
