
import test from 'node:test';
import assert from 'node:assert/strict';

import { generateWorld } from '../src/world.ts';
import { generateGroup } from '../src/group.ts';
import { SAMPLE_DATA } from '../src/data/sample.ts';
import { uuidFor } from '../src/sql.ts';
import { groupProvisioningToSql } from '../src/group-provisioning-sql.ts';

const worldSeed = 'group-provisioning-test';

const world = generateWorld(SAMPLE_DATA, {
  seed: worldSeed,
  allowUnreviewed: true,
});

const group = generateGroup(SAMPLE_DATA, {
  seed: 'group-provisioning-test-group-2',
  tier: 2,
  groupNumber: 2,
  startSeason: 1,
  allowUnreviewed: true,
  existingClubNames: world.clubs.map((club) => club.name),
  existingShortCodes: world.clubs.map((club) => club.shortCode),
});

const context = {
  requestId: '20000000-0000-4000-8000-000000000041',
  seasonId: uuidFor(worldSeed, 'season', 1),
  seasonNumber: 1,
};

test('group provisioning SQL acquires the database lock inside its transaction', () => {
  const sql = groupProvisioningToSql(group, SAMPLE_DATA, context);

  assert.ok(sql.startsWith('begin;'));
  assert.ok(sql.trimEnd().endsWith('commit;'));

  assert.match(
    sql,
    /private\.begin_group_provisioning\(/,
  );

  assert.match(sql, /20000000-0000-4000-8000-000000000041/);
  assert.match(sql, /'NG'/);
  assert.match(sql, /if v_should_insert then/i);
  assert.match(sql, /insert into competitions/i);
  assert.match(sql, /insert into competition_entries/i);
  assert.match(sql, /insert into registrations/i);
});

test('group provisioning SQL is deterministic', () => {
  const first = groupProvisioningToSql(group, SAMPLE_DATA, context);
  const second = groupProvisioningToSql(group, SAMPLE_DATA, context);

  assert.equal(first, second);
});

test('group provisioning SQL rejects an invalid request ID', () => {
  assert.throws(
    () =>
      groupProvisioningToSql(group, SAMPLE_DATA, {
        ...context,
        requestId: 'not-a-uuid',
      }),
    /valid allocation request UUID/,
  );
});
