// Turns a generated world into SQL INSERT statements for the Championship 360 schema.
// Pure function: it only builds text. The same world always gives the same SQL.
import { createHash } from 'node:crypto';
import { DIVISIONS } from './config.ts';
import type { GeneratedPlayer, GeneratedWorld, WorldData } from './types.ts';

export type Statement = { table: string; rows: number; sql: string };

const COUNTRIES: Record<string, { name: string; timezone: string }> = {
  NG: { name: 'Nigeria', timezone: 'Africa/Lagos' },
};

const BATCH = 200;

// Stable UUID (version 5 layout) derived from the world seed and an entity key.
export function uuidFor(...parts: Array<string | number>): string {
  const h = createHash('sha1').update(parts.join('|')).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

const q = (s: string): string => `'${s.replace(/'/g, "''")}'`;
const snake = (s: string): string => s.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function insert(table: string, columns: string[], rows: string[], tail = ''): Statement[] {
  return chunk(rows, BATCH).map((part) => ({
    table,
    rows: part.length,
    sql: `insert into ${table} (${columns.join(', ')}) values\n${part.map((r) => `  ${r}`).join(',\n')}${tail};`,
  }));
}

export function worldStatements(world: GeneratedWorld, data: WorldData): Statement[] {
  const seed = String(world.seed);
  const country = COUNTRIES[data.country];
  if (!country) throw new Error(`No country details for ${data.country}`);
  const cc = q(data.country);
  const out: Statement[] = [];

  const seasonId = uuidFor(seed, 'season', 1);
  const localityId = (name: string): string => {
    const l = data.localities.find((x) => x.name === name);
    if (!l) throw new Error(`Unknown locality ${name}`);
    return `(select id from localities where country_code = ${cc} and state = ${q(l.state)} and name = ${q(l.name)})`;
  };

  out.push(...insert('countries', ['code', 'name', 'timezone'],
    [`(${cc}, ${q(country.name)}, ${q(country.timezone)})`], ' on conflict (code) do nothing'));
  out.push(...insert('seasons', ['id', 'country_code', 'number', 'status'],
    [`(${q(seasonId)}, ${cc}, 1, 'setup')`]));
  out.push(...insert('localities', ['country_code', 'name', 'state', 'zone'],
    data.localities.map((l) => `(${cc}, ${q(l.name)}, ${q(l.state)}, ${q(l.zone)})`),
    ' on conflict (country_code, state, name) do nothing'));
  out.push(...insert('elements', ['category', 'name', 'colour_a', 'colour_b', 'glyph_code'],
    data.elements.map((e) => `(${q(e.category)}, ${q(e.name)}, ${q(e.colourA)}, ${q(e.colourB)}, ${e.glyph})`),
    ' on conflict (name) do nothing'));
  out.push(...insert('name_groups', ['label', 'reviewed'],
    data.names.groups.map((g) => `(${q(g.label)}, ${g.reviewed})`), ' on conflict (label) do nothing'));

 // Competitions: Group 1 is generated for each division.
const compId = (tier: number): string => uuidFor(seed, 'competition', tier);
const compSeasonId = (tier: number): string => uuidFor(seed, 'competition-season', tier);
out.push(...insert(
  'competitions',
  ['id', 'country_code', 'kind', 'name', 'tier', 'group_number'],
  DIVISIONS.map((d) =>
    `(${q(compId(d.tier))}, ${cc}, 'league', ${q(d.name)}, ${d.tier}, 1)`,
  ),
));
  out.push(...insert('competition_seasons', ['id', 'competition_id', 'season_id'],
    DIVISIONS.map((d) => `(${q(compSeasonId(d.tier))}, ${q(compId(d.tier))}, ${q(seasonId)})`)));

  // Clubs, their control state and their league entries.
  const clubId = (key: string): string => uuidFor(seed, 'club', key);
  out.push(...insert('clubs',
    ['id', 'country_code', 'locality_id', 'element_id', 'name', 'short_code', 'founded_year',
      'origin_line', 'colour_primary', 'colour_secondary', 'stadium_name'],
    world.clubs.map((c) =>
      `(${q(clubId(c.key))}, ${cc}, ${localityId(c.locality)}, (select id from elements where name = ${q(c.element)}), ` +
      `${q(c.name)}, ${q(c.shortCode)}, ${c.foundedYear}, ${q(c.originLine)}, ${q(c.colourPrimary)}, ` +
      `${q(c.colourSecondary)}, ${q(c.stadiumName)})`)));
  out.push(...insert('club_control', ['club_id'], world.clubs.map((c) => `(${q(clubId(c.key))})`)));
  out.push(...insert('competition_entries', ['competition_season_id', 'club_id', 'slot'],
    world.clubs.map((c) => `(${q(compSeasonId(c.tier))}, ${q(clubId(c.key))}, ${c.slot})`)));

  // Players.
  const playerId = (p: GeneratedPlayer): string => uuidFor(seed, 'player', p.key);
  out.push(...insert('players',
    ['id', 'role_group', 'given_name', 'family_name', 'nickname', 'name_group_id', 'birth_season',
      'nationality', 'origin_locality_id', 'source', 'bloom_profile', 'appearance_seed'],
    world.players.map((p) =>
      `(${q(playerId(p))}, ${q(p.roleGroup)}, ${q(p.givenName)}, ${q(p.familyName)}, ` +
      `${p.nickname === null ? 'null' : q(p.nickname)}, ` +
      `(select id from name_groups where label = ${q(p.nameGroup)}), ${p.birthSeason}, ${q(p.nationality)}, ` +
      `${localityId(p.originLocality)}, 'worldgen', ${q(p.bloom)}, ${p.appearanceSeed})`)));

  // Skills: outfield and goalkeepers have different column sets.
  for (const group of ['outfield', 'gk'] as const) {
    const players = world.players.filter((p) => p.roleGroup === group);
    if (players.length === 0) continue;
    const names = Object.keys(players[0].skills);
    out.push(...insert('player_skills',
      ['player_id', 'role_group', ...names.map(snake), 'potential_si', 'updated_season'],
      players.map((p) =>
        `(${q(playerId(p))}, ${q(group)}, ${names.map((n) => p.skills[n]).join(', ')}, ${p.potentialSI}, 1)`)));
  }

  // Positions: each player's primary row comes directly before the secondary row.
  const positionRows: string[] = [];
  for (const p of world.players) {
    for (const slot of p.positions) {
      positionRows.push(`(${q(playerId(p))}, ${q(slot.slot)}, ${q(slot.position)})`);
    }
  }
  out.push(...insert('player_positions', ['player_id', 'slot', 'position_code'], positionRows));

  const traitNames = Object.keys(world.players[0].traits);
  out.push(...insert('player_traits', ['player_id', ...traitNames.map(snake)],
    world.players.map((p) => `(${q(playerId(p))}, ${traitNames.map((t) => p.traits[t]).join(', ')})`)));
  out.push(...insert('registrations', ['player_id', 'club_id', 'squad', 'from_day'],
    world.players.map((p) => `(${q(playerId(p))}, ${q(clubId(p.clubKey))}, 'senior', 0)`)));

  return out;
}

export function worldToSql(world: GeneratedWorld, data: WorldData): string {
  const body = worldStatements(world, data).map((s) => s.sql).join('\n\n');
  return `-- Generated world, seed ${String(world.seed)}. Do not edit by hand.\nbegin;\n\n${body}\n\ncommit;\n`;
}
