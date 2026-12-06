
// Turns generated worlds and additional competition groups into SQL INSERT statements.
// Pure functions: they only build SQL text. They do not access or mutate a database.

import { createHash } from 'node:crypto';
import { DIVISIONS } from './config.ts';
import type {
  GeneratedGroup,
  GeneratedPlayer,
  GeneratedWorld,
  WorldData,
} from './types.ts';

export type Statement = {
  table: string;
  rows: number;
  sql: string;
};

export type GroupSqlContext = {
  // UUID of the country's existing season.
  seasonId: string;

  // Number of that existing season, used for player skill records.
  seasonNumber: number;
};

const COUNTRIES: Record<string, { name: string; timezone: string }> = {
  NG: { name: 'Nigeria', timezone: 'Africa/Lagos' },
};

const BATCH = 200;

// Stable UUID (version 5 layout) derived from the world seed and entity keys.
export function uuidFor(...parts: Array<string | number>): string {
  const h = createHash('sha1').update(parts.join('|')).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');

  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

const q = (s: string): string => `'${s.replace(/'/g, "''")}'`;
const snake = (s: string): string =>
  s.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }

  return out;
}

function insert(
  table: string,
  columns: string[],
  rows: string[],
  tail = '',
): Statement[] {
  return chunk(rows, BATCH).map((part) => ({
    table,
    rows: part.length,
    sql: `insert into ${table} (${columns.join(', ')}) values\n${part.map((r) => `  ${r}`).join(',\n')}${tail};`,
  }));
}

// -----------------------------------------------------------------------------
// Initial world SQL generation
// -----------------------------------------------------------------------------

export function worldStatements(
  world: GeneratedWorld,
  data: WorldData,
): Statement[] {
  const seed = String(world.seed);
  const country = COUNTRIES[data.country];

  if (!country) {
    throw new Error(`No country details for ${data.country}`);
  }

  const cc = q(data.country);
  const out: Statement[] = [];

  const seasonId = uuidFor(seed, 'season', 1);

  const localityId = (name: string): string => {
    const locality = data.localities.find((item) => item.name === name);

    if (!locality) {
      throw new Error(`Unknown locality ${name}`);
    }

    return `(select id from localities where country_code = ${cc} and state = ${q(locality.state)} and name = ${q(locality.name)})`;
  };

  out.push(...insert(
    'countries',
    ['code', 'name', 'timezone'],
    [`(${cc}, ${q(country.name)}, ${q(country.timezone)})`],
    ' on conflict (code) do nothing',
  ));

  out.push(...insert(
    'seasons',
    ['id', 'country_code', 'number', 'status'],
    [`(${q(seasonId)}, ${cc}, 1, 'setup')`],
  ));

  out.push(...insert(
    'localities',
    ['country_code', 'name', 'state', 'zone'],
    data.localities.map((locality) =>
      `(${cc}, ${q(locality.name)}, ${q(locality.state)}, ${q(locality.zone)})`,
    ),
    ' on conflict (country_code, state, name) do nothing',
  ));

  out.push(...insert(
    'elements',
    ['category', 'name', 'colour_a', 'colour_b', 'glyph_code'],
    data.elements.map((element) =>
      `(${q(element.category)}, ${q(element.name)}, ${q(element.colourA)}, ${q(element.colourB)}, ${element.glyph})`,
    ),
    ' on conflict (name) do nothing',
  ));

  out.push(...insert(
    'name_groups',
    ['label', 'reviewed'],
    data.names.groups.map((group) =>
      `(${q(group.label)}, ${group.reviewed})`,
    ),
    ' on conflict (label) do nothing',
  ));

  // Initial world competitions: Group 1 for each division.
  const compId = (tier: number): string =>
    uuidFor(seed, 'competition', tier);

  const compSeasonId = (tier: number): string =>
    uuidFor(seed, 'competition-season', tier);

  out.push(...insert(
    'competitions',
    ['id', 'country_code', 'kind', 'name', 'tier', 'group_number'],
    DIVISIONS.map((division) =>
      `(${q(compId(division.tier))}, ${cc}, 'league', ${q(division.name)}, ${division.tier}, 1)`,
    ),
  ));

  out.push(...insert(
    'competition_seasons',
    ['id', 'competition_id', 'season_id'],
    DIVISIONS.map((division) =>
      `(${q(compSeasonId(division.tier))}, ${q(compId(division.tier))}, ${q(seasonId)})`,
    ),
  ));

  // Clubs, their control state and their league entries.
  const clubId = (key: string): string =>
    uuidFor(seed, 'club', key);

  out.push(...insert(
    'clubs',
    [
      'id',
      'country_code',
      'locality_id',
      'element_id',
      'name',
      'short_code',
      'founded_year',
      'origin_line',
      'colour_primary',
      'colour_secondary',
      'stadium_name',
    ],
    world.clubs.map((club) =>
      `(${q(clubId(club.key))}, ${cc}, ${localityId(club.locality)}, ` +
      `(select id from elements where name = ${q(club.element)}), ` +
      `${q(club.name)}, ${q(club.shortCode)}, ${club.foundedYear}, ` +
      `${q(club.originLine)}, ${q(club.colourPrimary)}, ` +
      `${q(club.colourSecondary)}, ${q(club.stadiumName)})`,
    ),
  ));

  out.push(...insert(
    'club_control',
    ['club_id'],
    world.clubs.map((club) =>
      `(${q(clubId(club.key))})`,
    ),
  ));

  out.push(...insert(
    'competition_entries',
    ['competition_season_id', 'club_id', 'slot'],
    world.clubs.map((club) =>
      `(${q(compSeasonId(club.tier))}, ${q(clubId(club.key))}, ${club.slot})`,
    ),
  ));

  // Players.
  const playerId = (player: GeneratedPlayer): string =>
    uuidFor(seed, 'player', player.key);

  out.push(...insert(
    'players',
    [
      'id',
      'role_group',
      'given_name',
      'family_name',
      'nickname',
      'name_group_id',
      'birth_season',
      'nationality',
      'origin_locality_id',
      'source',
      'bloom_profile',
      'appearance_seed',
    ],
    world.players.map((player) =>
      `(${q(playerId(player))}, ${q(player.roleGroup)}, ` +
      `${q(player.givenName)}, ${q(player.familyName)}, ` +
      `${player.nickname === null ? 'null' : q(player.nickname)}, ` +
      `(select id from name_groups where label = ${q(player.nameGroup)}), ` +
      `${player.birthSeason}, ${q(player.nationality)}, ` +
      `${localityId(player.originLocality)}, 'worldgen', ` +
      `${q(player.bloom)}, ${player.appearanceSeed})`,
    ),
  ));

  // Skills: outfield players and goalkeepers have different column sets.
  for (const roleGroup of ['outfield', 'gk'] as const) {
    const players = world.players.filter(
      (player) => player.roleGroup === roleGroup,
    );

    if (players.length === 0) continue;

    const skillNames = Object.keys(players[0].skills);

    out.push(...insert(
      'player_skills',
      [
        'player_id',
        'role_group',
        ...skillNames.map(snake),
        'potential_si',
        'updated_season',
      ],
      players.map((player) =>
        `(${q(playerId(player))}, ${q(roleGroup)}, ` +
        `${skillNames.map((name) => player.skills[name]).join(', ')}, ` +
        `${player.potentialSI}, 1)`,
      ),
    ));
  }

  // Positions: primary row before secondary row.
  const positionRows: string[] = [];

  for (const player of world.players) {
    for (const position of player.positions) {
      positionRows.push(
        `(${q(playerId(player))}, ${q(position.slot)}, ${q(position.position)})`,
      );
    }
  }

  out.push(...insert(
    'player_positions',
    ['player_id', 'slot', 'position_code'],
    positionRows,
  ));

  const traitNames = Object.keys(world.players[0].traits);

  out.push(...insert(
    'player_traits',
    ['player_id', ...traitNames.map(snake)],
    world.players.map((player) =>
      `(${q(playerId(player))}, ${traitNames.map((name) => player.traits[name]).join(', ')})`,
    ),
  ));

  out.push(...insert(
    'registrations',
    ['player_id', 'club_id', 'squad', 'from_day'],
    world.players.map((player) =>
      `(${q(playerId(player))}, ${q(clubId(player.clubKey))}, 'senior', 0)`,
    ),
  ));

  return out;
}

export function worldToSql(
  world: GeneratedWorld,
  data: WorldData,
): string {
  const body = worldStatements(world, data)
    .map((statement) => statement.sql)
    .join('\n\n');

  return `-- Generated world, seed ${String(world.seed)}. Do not edit by hand.\nbegin;\n\n${body}\n\ncommit;\n`;
}

// -----------------------------------------------------------------------------
// Additional competition group SQL generation
// -----------------------------------------------------------------------------

function validateGroupForSql(group: GeneratedGroup): void {
  if (!Number.isInteger(group.tier) || group.tier < 1 || group.tier > 4) {
    throw new Error('Group SQL requires a tier between 1 and 4');
  }

  if (!Number.isInteger(group.groupNumber) || group.groupNumber < 2) {
    throw new Error('Additional group SQL requires a group number of at least 2');
  }

  if (group.tier === 1) {
    throw new Error('Premier Division cannot have an additional group');
  }

  if (group.tier === 2 && group.groupNumber > 2) {
    throw new Error('Championship Division cannot have more than 2 groups');
  }

  if (group.tier === 3 && group.groupNumber > 3) {
    throw new Error('Professional Division cannot have more than 3 groups');
  }

  if (group.clubs.length !== 20) {
    throw new Error(
      `A competition group must have 20 clubs, got ${group.clubs.length}`,
    );
  }

  if (group.players.length !== 440) {
    throw new Error(
      `A competition group must have 440 players, got ${group.players.length}`,
    );
  }

  const clubKeys = new Set(group.clubs.map((club) => club.key));

  if (clubKeys.size !== 20) {
    throw new Error('Group contains duplicate club keys');
  }

  if (
    new Set(group.clubs.map((club) => club.name.toLowerCase())).size !== 20
  ) {
    throw new Error('Group contains duplicate club names');
  }

  if (new Set(group.clubs.map((club) => club.shortCode)).size !== 20) {
    throw new Error('Group contains duplicate club short codes');
  }

  for (const club of group.clubs) {
    if (club.tier !== group.tier) {
      throw new Error(`Club ${club.key} belongs to the wrong tier`);
    }

    if (
      !Number.isInteger(club.slot) ||
      club.slot < 1 ||
      club.slot > 20
    ) {
      throw new Error(`Club ${club.key} has an invalid group slot`);
    }

    if (
      club.key !==
      `club-${group.tier}-group-${group.groupNumber}-${club.slot}`
    ) {
      throw new Error(`Club ${club.key} does not match this group's identity`);
    }
  }

  if (new Set(group.clubs.map((club) => club.slot)).size !== 20) {
    throw new Error('Group contains duplicate club slots');
  }

  if (new Set(group.players.map((player) => player.key)).size !== 440) {
    throw new Error('Group contains duplicate player keys');
  }

  const playerCounts = new Map<string, number>();

  for (const player of group.players) {
    if (!clubKeys.has(player.clubKey)) {
      throw new Error(
        `Player ${player.key} belongs to a club outside this group`,
      );
    }

    playerCounts.set(
      player.clubKey,
      (playerCounts.get(player.clubKey) ?? 0) + 1,
    );
  }

  for (const club of group.clubs) {
    if (playerCounts.get(club.key) !== 22) {
      throw new Error(`Club ${club.key} must have exactly 22 players`);
    }
  }
}

export function groupStatements(
  group: GeneratedGroup,
  data: WorldData,
  context: GroupSqlContext,
): Statement[] {
  validateGroupForSql(group);

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      context.seasonId,
    )
  ) {
    throw new Error('A valid existing season UUID is required');
  }

  if (
    !Number.isInteger(context.seasonNumber) ||
    context.seasonNumber < 1
  ) {
    throw new Error('Season number must be a positive integer');
  }

  const country = COUNTRIES[data.country];

  if (!country) {
    throw new Error(`No country details for ${data.country}`);
  }

  const seed = String(group.seed);
  const cc = q(data.country);
  const out: Statement[] = [];

  const division = DIVISIONS.find(
    (item) => item.tier === group.tier,
  );

  if (!division) {
    throw new Error(`Unknown division tier ${group.tier}`);
  }

  const competitionId = uuidFor(
    seed,
    'competition',
    group.tier,
    group.groupNumber,
  );

  const competitionSeasonId = uuidFor(
    seed,
    'competition-season',
    group.tier,
    group.groupNumber,
  );

  const clubId = (key: string): string =>
    uuidFor(seed, 'club', key);

  const playerId = (player: GeneratedPlayer): string =>
    uuidFor(seed, 'player', player.key);

  const localityId = (name: string): string => {
    const locality = data.localities.find(
      (item) => item.name === name,
    );

    if (!locality) {
      throw new Error(`Unknown locality ${name}`);
    }

    return `(select id from localities where country_code = ${cc} and state = ${q(locality.state)} and name = ${q(locality.name)})`;
  };

  // Existing country, season, localities, elements and name groups are reused.
  // No new country or season is created here.

  out.push(...insert(
    'competitions',
    ['id', 'country_code', 'kind', 'name', 'tier', 'group_number'],
    [
      `(${q(competitionId)}, ${cc}, 'league', ${q(division.name)}, ${group.tier}, ${group.groupNumber})`,
    ],
  ));

  out.push(...insert(
    'competition_seasons',
    ['id', 'competition_id', 'season_id'],
    [
      `(${q(competitionSeasonId)}, ${q(competitionId)}, ${q(context.seasonId)})`,
    ],
  ));

  out.push(...insert(
    'clubs',
    [
      'id',
      'country_code',
      'locality_id',
      'element_id',
      'name',
      'short_code',
      'founded_year',
      'origin_line',
      'colour_primary',
      'colour_secondary',
      'stadium_name',
    ],
    group.clubs.map((club) =>
      `(${q(clubId(club.key))}, ${cc}, ${localityId(club.locality)}, ` +
      `(select id from elements where name = ${q(club.element)}), ` +
      `${q(club.name)}, ${q(club.shortCode)}, ${club.foundedYear}, ` +
      `${q(club.originLine)}, ${q(club.colourPrimary)}, ` +
      `${q(club.colourSecondary)}, ${q(club.stadiumName)})`,
    ),
  ));

  out.push(...insert(
    'club_control',
    ['club_id'],
    group.clubs.map((club) =>
      `(${q(clubId(club.key))})`,
    ),
  ));

  out.push(...insert(
    'competition_entries',
    ['competition_season_id', 'club_id', 'slot'],
    group.clubs.map((club) =>
      `(${q(competitionSeasonId)}, ${q(clubId(club.key))}, ${club.slot})`,
    ),
  ));

  out.push(...insert(
    'players',
    [
      'id',
      'role_group',
      'given_name',
      'family_name',
      'nickname',
      'name_group_id',
      'birth_season',
      'nationality',
      'origin_locality_id',
      'source',
      'bloom_profile',
      'appearance_seed',
    ],
    group.players.map((player) =>
      `(${q(playerId(player))}, ${q(player.roleGroup)}, ` +
      `${q(player.givenName)}, ${q(player.familyName)}, ` +
      `${player.nickname === null ? 'null' : q(player.nickname)}, ` +
      `(select id from name_groups where label = ${q(player.nameGroup)}), ` +
      `${player.birthSeason}, ${q(player.nationality)}, ` +
      `${localityId(player.originLocality)}, 'worldgen', ` +
      `${q(player.bloom)}, ${player.appearanceSeed})`,
    ),
  ));

  // Outfield players and goalkeepers have different skill-column sets.
  for (const roleGroup of ['outfield', 'gk'] as const) {
    const players = group.players.filter(
      (player) => player.roleGroup === roleGroup,
    );

    if (players.length === 0) continue;

    const skillNames = Object.keys(players[0].skills);

    out.push(...insert(
      'player_skills',
      [
        'player_id',
        'role_group',
        ...skillNames.map(snake),
        'potential_si',
        'updated_season',
      ],
      players.map((player) =>
        `(${q(playerId(player))}, ${q(roleGroup)}, ` +
        `${skillNames.map((name) => player.skills[name]).join(', ')}, ` +
        `${player.potentialSI}, ${context.seasonNumber})`,
      ),
    ));
  }

  const positionRows: string[] = [];

  for (const player of group.players) {
    for (const position of player.positions) {
      positionRows.push(
        `(${q(playerId(player))}, ${q(position.slot)}, ${q(position.position)})`,
      );
    }
  }

  out.push(...insert(
    'player_positions',
    ['player_id', 'slot', 'position_code'],
    positionRows,
  ));

  const traitNames = Object.keys(group.players[0].traits);

  out.push(...insert(
    'player_traits',
    ['player_id', ...traitNames.map(snake)],
    group.players.map((player) =>
      `(${q(playerId(player))}, ${traitNames.map((name) => player.traits[name]).join(', ')})`,
    ),
  ));

  // Database defaults provide initial fitness and morale.
  out.push(...insert(
    'player_condition',
    ['player_id'],
    group.players.map((player) =>
      `(${q(playerId(player))})`,
    ),
  ));

  out.push(...insert(
    'registrations',
    ['player_id', 'club_id', 'squad', 'from_day'],
    group.players.map((player) =>
      `(${q(playerId(player))}, ${q(clubId(player.clubKey))}, 'senior', 0)`,
    ),
  ));

  return out;
}

export function groupToSql(
  group: GeneratedGroup,
  data: WorldData,
  context: GroupSqlContext,
): string {
  const body = groupStatements(group, data, context)
    .map((statement) => statement.sql)
    .join('\n\n');

  return (
    `-- Additional competition group ${group.groupNumber}, tier ${group.tier}, ` +
    `seed ${String(group.seed)}. Do not edit by hand.\n` +
    `-- Requires existing country, season, locality, element and name-group records.\n` +
    `begin;\n\n${body}\n\ncommit;\n`
  );
}
