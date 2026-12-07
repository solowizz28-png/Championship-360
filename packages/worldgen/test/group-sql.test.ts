

import test from 'node:test';
import assert from 'node:assert/strict';

import { SAMPLE_DATA } from '../src/data/sample.ts';
import { generateGroup } from '../src/group.ts';
import {
  groupStatements,
  groupToSql,
} from '../src/sql.ts';

const group = generateGroup(SAMPLE_DATA, {
  seed: 'group-sql-test',
  tier: 3,
  groupNumber: 2,
  startSeason: 3, 
  allowUnreviewed: true,
});

const context = {
  seasonId: '00000000-0000-5000-8000-000000000001',
  seasonNumber: 3,
};

function rowsFor(table: string): number {
  return groupStatements(group, SAMPLE_DATA, context)
    .filter((statement) => statement.table === table)
    .reduce((total, statement) => total + statement.rows, 0);
}

test('additional group SQL generates all required database records', () => {
  assert.equal(rowsFor('competitions'), 1);
  assert.equal(rowsFor('competition_seasons'), 1);
  assert.equal(rowsFor('clubs'), 20);
  assert.equal(rowsFor('club_control'), 20);
  assert.equal(rowsFor('competition_entries'), 20);
  assert.equal(rowsFor('players'), 440);
  assert.equal(rowsFor('player_skills'), 440);
  assert.equal(rowsFor('player_traits'), 440);
  assert.equal(rowsFor('player_condition'), 440);
  assert.equal(rowsFor('registrations'), 440);

  assert.ok(rowsFor('player_positions') > 440);
});

test('additional group SQL uses the existing season', () => {
  const statements = groupStatements(group, SAMPLE_DATA, context);
  const competitionSeason = statements.find(
    (statement) => statement.table === 'competition_seasons',
  );

  assert.ok(competitionSeason);
  assert.ok(competitionSeason.sql.includes(context.seasonId));

  assert.equal(
    statements.some((statement) => statement.table === 'seasons'),
    false,
  );

  assert.equal(
    statements.some((statement) => statement.table === 'countries'),
    false,
  );
});

test('additional group SQL is deterministic and transactional', () => {
  const sql = groupToSql(group, SAMPLE_DATA, context);

  assert.equal(sql, groupToSql(group, SAMPLE_DATA, context));
  assert.ok(sql.includes('\nbegin;\n'));
  assert.ok(sql.trimEnd().endsWith('commit;'));
  assert.ok(!/undefined|NaN|\[object/.test(sql));
});

test('additional group SQL rejects an extra Premier group', () => {
  assert.throws(
    () => groupStatements(
      { ...group, tier: 1 },
      SAMPLE_DATA,
      context,
    ),
    /Premier Division cannot have an additional group/,
  );
});

test('additional group SQL rejects Championship Group 3', () => {
  assert.throws(
    () => groupStatements(
      { ...group, tier: 2, groupNumber: 3 },
      SAMPLE_DATA,
      context,
    ),
    /Championship Division cannot have more than 2 groups/,
  );
});

test('additional group SQL requires a valid existing season UUID', () => {
  assert.throws(
    () => groupStatements(
      group,
      SAMPLE_DATA,
      { ...context, seasonId: 'not-a-uuid' },
    ),
    /valid existing season UUID/,
  );
})
test('additional group SQL rejects a season mismatch', () => {
  assert.throws(
    () => groupStatements(
      group,
      SAMPLE_DATA,
      { ...context, seasonNumber: 4 },
    ),
    /does not match existing season/,
  );
});
