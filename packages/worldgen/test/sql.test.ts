import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/world.ts';
import { SAMPLE_DATA } from '../src/data/sample.ts';
import { uuidFor, worldStatements, worldToSql } from '../src/sql.ts';
import type { WorldData } from '../src/types.ts';

const world = generateWorld(SAMPLE_DATA, { seed: 'sql-test', allowUnreviewed: true });

function rowsFor(table: string): number {
  return worldStatements(world, SAMPLE_DATA)
    .filter((s) => s.table === table)
    .reduce((a, s) => a + s.rows, 0);
}

test('uuidFor is stable, unique per key and shaped like a version 5 UUID', () => {
  const a = uuidFor('s', 'club', 'x');
  assert.equal(a, uuidFor('s', 'club', 'x'));
  assert.notEqual(a, uuidFor('s', 'club', 'y'));
  assert.notEqual(a, uuidFor('t', 'club', 'x'));
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('every table gets the expected number of rows', () => {
  assert.equal(rowsFor('clubs'), 80);
  assert.equal(rowsFor('club_control'), 80);
  assert.equal(rowsFor('competition_entries'), 80);
  assert.equal(rowsFor('competitions'), 4);
  assert.equal(rowsFor('competition_seasons'), 4);
  assert.equal(rowsFor('players'), 1760);
  assert.equal(rowsFor('player_skills'), 1760);
  assert.equal(rowsFor('player_traits'), 1760);
  assert.equal(rowsFor('registrations'), 1760);
  const positions = rowsFor('player_positions');
  assert.ok(positions > 1760 && positions < 1760 + 1600, `positions ${positions}`); 
});
test('all four generated league competitions are explicitly assigned to Group 1', () => {
  const competition = worldStatements(world, SAMPLE_DATA)
    .find((statement) => statement.table === 'competitions');

  assert.ok(competition, 'competitions SQL statement should exist');

  assert.match(
    competition.sql,
    /insert into competitions \(id, country_code, kind, name, tier, group_number\)/,
  );

  for (const tier of [1, 2, 3, 4]) {
    assert.match(
      competition.sql,
      new RegExp(`'league', '[^']+', ${tier}, 1\\)`),
      `tier ${tier} should be assigned to Group 1`,
    );
  }
});


test('the SQL is deterministic, wrapped in one transaction, and has no stray values', () => {
  const sql = worldToSql(world, SAMPLE_DATA);
  assert.equal(sql, worldToSql(world, SAMPLE_DATA));
  assert.ok(sql.includes('\nbegin;\n'));
  assert.ok(sql.trimEnd().endsWith('commit;'));
  assert.ok(!/undefined|NaN|\[object/.test(sql));
});

test('quotes in names are escaped', () => {
  const data: WorldData = {
    ...SAMPLE_DATA,
    names: {
      ...SAMPLE_DATA.names,
      groups: [{ label: 'quotes', reviewed: true, given: ["D'Arcy"], surnames: ["O'Neil"] }],
      urbanGiven: ["D'Arcy"],
    },
    localities: SAMPLE_DATA.localities.map((l) => ({ ...l, ethnic: { quotes: 1 } })),
  };
  const w = generateWorld(data, { seed: 'quotes' });
  const sql = worldToSql(w, data);
  assert.ok(sql.includes("D''Arcy"));
  assert.ok(sql.includes("O''Neil"));
  assert.ok(!sql.includes("'D'Arcy'"));
});

test('player positions are written primary first, then secondary', () => {
  const sql = worldToSql(world, SAMPLE_DATA);
  const block = sql.slice(sql.indexOf('insert into player_positions'));
  const lines = block.split('\n').filter((l) => l.startsWith('  ('));
  const seen = new Set<string>();
  for (const line of lines) {
    const id = line.match(/'([0-9a-f-]{36})'/)![1];
    if (line.includes("'secondary'")) assert.ok(seen.has(id), 'secondary before primary');
    else seen.add(id);
  }
});
