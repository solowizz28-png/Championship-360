-- Migration 001: world and reference data.
-- Plain PostgreSQL 16. No Supabase-specific objects here: the link to Supabase
-- Auth and Row Level Security come in a later Supabase-only migration.

create table profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 2 and 30),
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now()
);

create table countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name text not null,
  timezone text not null
);

create table seasons (
  id uuid primary key default gen_random_uuid(),
  country_code text not null references countries (code),
  number integer not null check (number > 0),
  status text not null default 'setup'
    check (status in ('setup', 'active', 'transition', 'intermission')),
  starts_at timestamptz,
  ends_at timestamptz,
  unique (country_code, number),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create table world_clock (
  country_code text primary key references countries (code),
  game_day integer not null default 0 check (game_day >= 0),
  anchored_at timestamptz not null default now(),
  speed numeric not null default 1 check (speed > 0)
);

create table game_parameters (
  key text not null,
  version integer not null check (version > 0),
  value jsonb not null,
  effective_from_season_id uuid references seasons (id),
  primary key (key, version)
);

create table positions (
  code text primary key,
  role_group text not null check (role_group in ('outfield', 'gk'))
);

insert into positions (code, role_group) values
  ('GK', 'gk'),
  ('DL', 'outfield'), ('DC', 'outfield'), ('DR', 'outfield'), ('DM', 'outfield'),
  ('ML', 'outfield'), ('MC', 'outfield'), ('MR', 'outfield'),
  ('AML', 'outfield'), ('AMC', 'outfield'), ('AMR', 'outfield'), ('ST', 'outfield');

-- Each adjacent pair is stored once, alphabetically (byte order).
create table position_adjacency (
  position_a text not null references positions (code),
  position_b text not null references positions (code),
  primary key (position_a, position_b),
  check (position_a collate "C" < position_b collate "C")
);

insert into position_adjacency (position_a, position_b) values
  ('DC', 'DL'), ('DC', 'DM'), ('DC', 'DR'), ('DL', 'DR'), ('DL', 'ML'),
  ('DM', 'MC'), ('DR', 'MR'), ('AMC', 'MC'), ('MC', 'ML'), ('MC', 'MR'),
  ('ML', 'MR'), ('AML', 'ML'), ('AMR', 'MR'), ('AMC', 'AML'), ('AMC', 'AMR'),
  ('AMC', 'ST'), ('AML', 'AMR'), ('AML', 'ST'), ('AMR', 'ST');

create function positions_adjacent(a text, b text) returns boolean
language sql stable as $$
  select exists (
    select 1 from position_adjacency
    where (position_a = a and position_b = b)
       or (position_a = b and position_b = a)
  );
$$;

create table localities (
  id integer generated always as identity primary key,
  country_code text not null references countries (code),
  name text not null,
  state text not null,
  zone text not null,
  unique (country_code, state, name)
);

create table elements (
  id integer generated always as identity primary key,
  category text not null check (category in ('nature', 'astrology', 'culture')),
  name text not null unique,
  colour_a text not null check (colour_a ~ '^#[0-9A-Fa-f]{6}$'),
  colour_b text not null check (colour_b ~ '^#[0-9A-Fa-f]{6}$'),
  glyph_code smallint not null check (glyph_code >= 0)
);

create table name_groups (
  id integer generated always as identity primary key,
  label text not null unique,
  reviewed boolean not null default false
);

create table name_parts (
  id integer generated always as identity primary key,
  group_id integer not null references name_groups (id),
  kind text not null check (kind in ('given', 'surname', 'urban_given', 'nickname')),
  value text not null,
  weight integer not null default 1 check (weight > 0),
  unique (group_id, kind, value)
);
