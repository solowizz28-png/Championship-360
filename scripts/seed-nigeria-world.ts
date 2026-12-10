
import { generateWorld } from '../packages/worldgen/src/world.ts';
import { NIGERIA_DATA } from '../packages/worldgen/src/data/nigeria.ts';
import { worldToSql } from '../packages/worldgen/src/sql.ts';

const seed = process.argv[2] ?? 'c360-nigeria-development-world-v1';

const world = generateWorld(
  NIGERIA_DATA,
  {
    seed,
    clubsPerDivision: 20,
    allowUnreviewed: true,
    startSeason: 1,
  },
);

if (world.clubs.length !== 80 || world.players.length !== 1760) {
  throw new Error(
    `Unexpected world size: ${world.clubs.length} clubs, ${world.players.length} players.`,
  );
}

const preflight = `
DO $preflight$
BEGIN
  IF EXISTS (SELECT 1 FROM public.seasons WHERE country_code = 'NG')
     OR EXISTS (SELECT 1 FROM public.clubs WHERE country_code = 'NG')
     OR EXISTS (SELECT 1 FROM public.players WHERE nationality = 'NG')
     OR EXISTS (SELECT 1 FROM public.localities WHERE country_code = 'NG')
     OR EXISTS (SELECT 1 FROM public.world_clock WHERE country_code = 'NG')
  THEN
    RAISE EXCEPTION
      'Nigeria already contains world data. Seed cancelled to protect existing records.';
  END IF;
END
$preflight$;
`;

const completion = `
-- Initialise default player condition records.
INSERT INTO public.player_condition (player_id)
SELECT p.id
FROM public.players p
WHERE p.nationality = 'NG'
  AND p.source = 'worldgen';

-- Create one empty financial account for every generated club.
-- No starting funds or currency are assumed.
INSERT INTO public.financial_accounts
  (account_type, club_id, code, name)
SELECT
  'club',
  c.id,
  'NG-' || c.short_code || '-' || LEFT(REPLACE(c.id::text, '-', ''), 8),
  c.name || ' Account'
FROM public.clubs c
WHERE c.country_code = 'NG';

-- Create the initial league table rows.
INSERT INTO public.standings (competition_season_id, club_id)
SELECT e.competition_season_id, e.club_id
FROM public.competition_entries e
JOIN public.competition_seasons cs
  ON cs.id = e.competition_season_id
JOIN public.competitions c
  ON c.id = cs.competition_id
WHERE c.country_code = 'NG';

-- Activate the season and its four league groups only after
-- all generated world records have been inserted.
UPDATE public.seasons
SET status = 'active'
WHERE country_code = 'NG'
  AND number = 1;

UPDATE public.competition_seasons cs
SET status = 'active'
FROM public.competitions c
WHERE c.id = cs.competition_id
  AND c.country_code = 'NG';

INSERT INTO public.world_clock
  (country_code, game_day, anchored_at, speed)
VALUES ('NG', 0, now(), 1);

-- Final integrity checks. Any failure rolls back the entire seed.
DO $verify$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n
  FROM public.localities
  WHERE country_code = 'NG';
  IF n <> 774 THEN
    RAISE EXCEPTION 'Expected 774 Nigerian localities; found %', n;
  END IF;

  SELECT count(*) INTO n
  FROM public.clubs
  WHERE country_code = 'NG';
  IF n <> 80 THEN
    RAISE EXCEPTION 'Expected 80 Nigerian clubs; found %', n;
  END IF;

  SELECT count(*) INTO n
  FROM public.players
  WHERE nationality = 'NG';
  IF n <> 1760 THEN
    RAISE EXCEPTION 'Expected 1760 Nigerian players; found %', n;
  END IF;

  SELECT count(*) INTO n
  FROM public.player_condition pc
  JOIN public.players p ON p.id = pc.player_id
  WHERE p.nationality = 'NG';
  IF n <> 1760 THEN
    RAISE EXCEPTION 'Expected 1760 player-condition records; found %', n;
  END IF;

  SELECT count(*) INTO n
  FROM public.financial_accounts fa
  JOIN public.clubs c ON c.id = fa.club_id
  WHERE c.country_code = 'NG'
    AND fa.account_type = 'club';
  IF n <> 80 THEN
    RAISE EXCEPTION 'Expected 80 club financial accounts; found %', n;
  END IF;

  SELECT count(*) INTO n
  FROM public.standings st
  JOIN public.competition_seasons cs
    ON cs.id = st.competition_season_id
  JOIN public.competitions c
    ON c.id = cs.competition_id
  WHERE c.country_code = 'NG';
  IF n <> 80 THEN
    RAISE EXCEPTION 'Expected 80 initial standings rows; found %', n;
  END IF;

  SELECT count(*) INTO n
  FROM public.seasons
  WHERE country_code = 'NG'
    AND number = 1
    AND status = 'active';
  IF n <> 1 THEN
    RAISE EXCEPTION 'Nigeria season 1 did not activate correctly.';
  END IF;

  SELECT count(*) INTO n
  FROM public.competition_seasons cs
  JOIN public.competitions c ON c.id = cs.competition_id
  WHERE c.country_code = 'NG'
    AND cs.status = 'active';
  IF n <> 4 THEN
    RAISE EXCEPTION 'Expected four active Nigerian league groups; found %', n;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.competition_entries e
    JOIN public.competition_seasons cs
      ON cs.id = e.competition_season_id
    JOIN public.competitions c
      ON c.id = cs.competition_id
    WHERE c.country_code = 'NG'
    GROUP BY e.competition_season_id
    HAVING count(*) <> 20
  ) THEN
    RAISE EXCEPTION 'Every Nigerian division must contain exactly 20 clubs.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.registrations r
    JOIN public.clubs c ON c.id = r.club_id
    WHERE c.country_code = 'NG'
    GROUP BY r.club_id
    HAVING count(*) <> 22
  ) THEN
    RAISE EXCEPTION 'Every Nigerian club must have exactly 22 registered players.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.club_control cc
    JOIN public.clubs c ON c.id = cc.club_id
    WHERE c.country_code = 'NG'
      AND (cc.state <> 'pool' OR cc.controller_profile_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'New clubs must remain available in the allocation pool.';
  END IF;
END
$verify$;
`;

let sql = worldToSql(world, NIGERIA_DATA);

if (!sql.includes('\nbegin;\n') || !sql.match(/\ncommit;\s*$/)) {
  throw new Error('Generated world SQL did not have the expected transaction wrapper.');
}

sql = sql.replace('\nbegin;\n', `\nbegin;\n${preflight}\n`);
sql = sql.replace(/\ncommit;\s*$/, `\n${completion}\ncommit;\n`);

process.stdout.write(sql);
