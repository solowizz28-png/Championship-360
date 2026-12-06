
-- Migration 006: explicit competition group identity and capacity.
--
-- Every league competition belongs to a numbered group within its tier.
-- Existing league competitions become Group 1.
-- Cups do not belong to a league tier or group.
--
-- Premier Division is permanently restricted to Group 1.
-- Each group has a maximum of 20 club places, represented by slots 1-20.
--
-- Human-manager allocation, AI club population, group expansion and
-- promotion/relegation are handled by server-side competition services.

alter table competitions
  add column group_number smallint default 1;

-- Preserve all existing league competitions as Group 1.
-- Cup competitions must have no group number.
update competitions
set group_number = case
  when kind = 'league' then 1
  else null
end;

-- Validate the group identity.
alter table competitions
  add constraint competitions_group_number_valid
  check (
    (
      kind = 'league'
      and group_number is not null
      and group_number > 0
      and (tier <> 1 or group_number = 1)
    )
    or
    (
      kind = 'cup'
      and group_number is null
    )
  );

-- A country cannot have two league competitions with the same
-- tier and group number.
create unique index competitions_unique_league_group
  on competitions (country_code, tier, group_number)
  where kind = 'league';

-- League group slots are numbered 1 through 20.
-- The existing unique constraint on (competition_season_id, slot)
-- prevents two clubs from occupying the same slot.
alter table competition_entries
  add constraint competition_entries_slot_max_20
  check (slot between 1 and 20);

-- Helpful lookup index for finding all groups within a division.
create index competitions_country_tier_groups
  on competitions (country_code, tier, group_number)
  where kind = 'league';
