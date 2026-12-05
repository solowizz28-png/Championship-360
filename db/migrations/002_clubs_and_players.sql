-- Migration 002: clubs, control rules, players, skills, positions, contracts.

create table clubs (
  id uuid primary key default gen_random_uuid(),
  country_code text not null references countries (code),
  locality_id integer not null references localities (id),
  element_id integer not null references elements (id),
  name text not null,
  short_code text not null check (short_code ~ '^[A-Z]{3}$'),
  founded_year integer not null check (founded_year between 1900 and 2100),
  origin_line text not null,
  colour_primary text not null check (colour_primary ~ '^#[0-9A-Fa-f]{6}$'),
  colour_secondary text not null check (colour_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  badge_codes smallint[] not null default '{}',
  stadium_name text not null,
  status text not null default 'active' check (status in ('active', 'dissolved')),
  dissolved_at timestamptz,
  has_human_history boolean not null default false,
  created_at timestamptz not null default now(),
  check ((status = 'dissolved') = (dissolved_at is not null))
);

create unique index clubs_active_name_unique
  on clubs (country_code, lower(name)) where status = 'active';

create table club_control (
  club_id uuid primary key references clubs (id) on delete cascade,
  state text not null default 'pool'
    check (state in ('pool', 'human_active', 'caretaker_held', 'relinquished', 'dissolved')),
  controller_profile_id uuid references profiles (id),
  state_since timestamptz not null default now(),
  check ((state in ('human_active', 'caretaker_held')) = (controller_profile_id is not null))
);

-- The season-bound hard rule (D-002): one human per club per season, enforced by the key.
create table club_season_control (
  club_id uuid not null references clubs (id),
  season_id uuid not null references seasons (id),
  human_profile_id uuid not null references profiles (id),
  created_at timestamptz not null default now(),
  primary key (club_id, season_id)
);

create table manager_tenures (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs (id),
  profile_id uuid not null references profiles (id),
  season_id uuid not null references seasons (id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text check (end_reason in ('voluntary', 'inactive', 'admin', 'administration', 'season_end')),
  check (ended_at is null or ended_at >= started_at)
);

create unique index manager_tenures_one_open_per_club
  on manager_tenures (club_id) where ended_at is null;
create unique index manager_tenures_one_open_per_profile
  on manager_tenures (profile_id) where ended_at is null;

create table players (
  id uuid primary key default gen_random_uuid(),
  role_group text not null check (role_group in ('outfield', 'gk')),
  given_name text not null,
  family_name text not null,
  nickname text,
  name_group_id integer references name_groups (id),
  birth_season integer not null,
  nationality text not null references countries (code),
  origin_locality_id integer references localities (id),
  status text not null default 'active' check (status in ('active', 'retired', 'archived')),
  source text not null check (source in ('worldgen', 'academy')),
  created_at timestamptz not null default now(),
  unique (id, role_group)
);

-- One wide row per player. Skills are integers 1-10 (D-020).
-- 7 skills are shared by outfield players and goalkeepers, 18 are outfield-only,
-- 5 are goalkeeper-only. The shape check ties the filled columns to role_group.
create table player_skills (
  player_id uuid primary key,
  role_group text not null,
  positioning smallint, decisions smallint, composure smallint, anticipation smallint,
  agility smallint, jumping smallint, strength smallint,
  finishing smallint, long_shots smallint, heading smallint, passing smallint,
  crossing smallint, dribbling smallint, first_touch smallint, tackling smallint,
  marking smallint, set_pieces smallint, vision smallint, off_the_ball smallint,
  work_rate smallint, teamwork smallint, pace smallint, acceleration smallint,
  stamina smallint, balance smallint,
  reflexes smallint, handling smallint, aerial_command smallint,
  one_on_ones smallint, distribution smallint,
  potential_si smallint not null check (potential_si between 100 and 1000),
  updated_season integer not null,
  foreign key (player_id, role_group) references players (id, role_group) on delete cascade,
  check (
    positioning between 1 and 10 and decisions between 1 and 10
    and composure between 1 and 10 and anticipation between 1 and 10
    and agility between 1 and 10 and jumping between 1 and 10
    and strength between 1 and 10 and finishing between 1 and 10
    and long_shots between 1 and 10 and heading between 1 and 10
    and passing between 1 and 10 and crossing between 1 and 10
    and dribbling between 1 and 10 and first_touch between 1 and 10
    and tackling between 1 and 10 and marking between 1 and 10
    and set_pieces between 1 and 10 and vision between 1 and 10
    and off_the_ball between 1 and 10 and work_rate between 1 and 10
    and teamwork between 1 and 10 and pace between 1 and 10
    and acceleration between 1 and 10 and stamina between 1 and 10
    and balance between 1 and 10 and reflexes between 1 and 10
    and handling between 1 and 10 and aerial_command between 1 and 10
    and one_on_ones between 1 and 10 and distribution between 1 and 10
  ),
  check (
    (role_group = 'outfield'
      and num_nonnulls(
        positioning, decisions, composure, anticipation, agility, jumping, strength,
        finishing, long_shots, heading, passing, crossing, dribbling, first_touch,
        tackling, marking, set_pieces, vision, off_the_ball, work_rate, teamwork,
        pace, acceleration, stamina, balance) = 25
      and num_nonnulls(reflexes, handling, aerial_command, one_on_ones, distribution) = 0)
    or
    (role_group = 'gk'
      and num_nonnulls(
        positioning, decisions, composure, anticipation, agility, jumping, strength,
        reflexes, handling, aerial_command, one_on_ones, distribution) = 12
      and num_nonnulls(
        finishing, long_shots, heading, passing, crossing, dribbling, first_touch,
        tackling, marking, set_pieces, vision, off_the_ball, work_rate, teamwork,
        pace, acceleration, stamina, balance) = 0)
  )
);

create table player_traits (
  player_id uuid primary key references players (id) on delete cascade,
  natural_fitness smallint not null check (natural_fitness between 1 and 10),
  injury_proneness smallint not null check (injury_proneness between 1 and 10),
  consistency smallint not null check (consistency between 1 and 10),
  professionalism smallint not null check (professionalism between 1 and 10),
  ambition smallint not null check (ambition between 1 and 10),
  leadership smallint not null check (leadership between 1 and 10),
  temperament smallint not null check (temperament between 1 and 10)
);

create table player_condition (
  player_id uuid primary key references players (id) on delete cascade,
  fitness smallint not null default 100 check (fitness between 0 and 100),
  morale smallint not null default 50 check (morale between 0 and 100),
  injured_until_day integer
);

create table player_positions (
  player_id uuid not null references players (id) on delete cascade,
  slot text not null check (slot in ('primary', 'secondary')),
  position_code text not null references positions (code),
  familiarity numeric(3, 2) not null default 1.00 check (familiarity between 0 and 1),
  primary key (player_id, slot)
);

-- Position rules (D-021): the position must fit the player's role group,
-- goalkeepers have no secondary, and a secondary must be adjacent to the primary.
create function enforce_player_position() returns trigger
language plpgsql as $$
declare
  p_role text;
  pos_role text;
  other_code text;
begin
  select role_group into p_role from players where id = new.player_id;
  select role_group into pos_role from positions where code = new.position_code;
  if p_role is distinct from pos_role then
    raise exception 'position % does not fit a % player', new.position_code, p_role;
  end if;
  if new.slot = 'secondary' then
    if p_role = 'gk' then
      raise exception 'goalkeepers cannot have a secondary position';
    end if;
    select position_code into other_code from player_positions
      where player_id = new.player_id and slot = 'primary';
    if other_code is null then
      raise exception 'a secondary position needs a primary position first';
    end if;
    if not positions_adjacent(other_code, new.position_code) then
      raise exception '% is not adjacent to %', new.position_code, other_code;
    end if;
  else
    select position_code into other_code from player_positions
      where player_id = new.player_id and slot = 'secondary';
    if other_code is not null and not positions_adjacent(new.position_code, other_code) then
      raise exception 'new primary % is not adjacent to existing secondary %',
        new.position_code, other_code;
    end if;
  end if;
  return new;
end;
$$;

create trigger player_positions_check
  before insert or update on player_positions
  for each row execute function enforce_player_position();

create table player_appearance (
  player_id uuid primary key references players (id) on delete cascade,
  skin_tone smallint not null check (skin_tone >= 0),
  face_shape smallint not null check (face_shape >= 0),
  eye_shape smallint not null check (eye_shape >= 0),
  eyebrows smallint not null check (eyebrows >= 0),
  nose smallint not null check (nose >= 0),
  mouth smallint not null check (mouth >= 0),
  ears smallint not null check (ears >= 0),
  hairstyle smallint not null check (hairstyle >= 0),
  hair_colour smallint not null check (hair_colour >= 0),
  facial_hair smallint not null check (facial_hair >= 0),
  boots_design smallint not null check (boots_design >= 0),
  boots_colour smallint not null check (boots_colour >= 0),
  gloves smallint not null check (gloves >= 0),
  headwear smallint not null check (headwear >= 0),
  undershirt smallint not null check (undershirt >= 0),
  socks smallint not null check (socks >= 0)
);

create table contracts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players (id),
  club_id uuid not null references clubs (id),
  wage bigint not null check (wage >= 0),
  start_day integer not null,
  end_day integer not null,
  status text not null default 'offered'
    check (status in ('offered', 'active', 'expired', 'terminated', 'retired', 'transferred')),
  check (end_day > start_day)
);

create unique index contracts_one_active_per_player
  on contracts (player_id) where status = 'active';

create table registrations (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players (id),
  club_id uuid not null references clubs (id),
  squad text not null check (squad in ('senior', 'youth')),
  from_day integer not null,
  to_day integer,
  check (to_day is null or to_day >= from_day)
);

create unique index registrations_one_open_per_player
  on registrations (player_id) where to_day is null;
