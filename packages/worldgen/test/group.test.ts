import test from 'node:test';
import assert from 'node:assert/strict';

import { generateGroup } from '../src/group.ts';
import { SAMPLE_DATA } from '../src/data/sample.ts';
import { BLOOM_WINDOWS } from '../src/config.ts';
import {
  assertValidSkills,
  skillIndex,
  validatePositions,
} from '../../rules/src/calc.ts';

const OPTIONS = {
  seed: 'group-generation-test',
  tier: 2,
  groupNumber: 2,
  allowUnreviewed: true,
};

const group = generateGroup(SAMPLE_DATA, OPTIONS);

test('generates exactly 20 clubs and 440 players', () => {
  assert.equal(group.clubs.length, 20);
  assert.equal(group.players.length, 440);

  for (const club of group.clubs) {
    const squad = group.players.filter((player) => player.clubKey === club.key);
    assert.equal(squad.length, 22);
    assert.equal(squad.filter((player) => player.primary === 'GK').length, 2);
  }
});

test('records the correct group identity', () => {
  assert.equal(group.tier, 2);
  assert.equal(group.groupNumber, 2);
  assert.equal(group.name, 'Group 2');

  for (const club of group.clubs) {
    assert.equal(club.tier, 2);
    assert.match(club.key, /^club-2-group-2-/);
  }
});

test('the same seed and group produce identical results', () => {
  const again = generateGroup(SAMPLE_DATA, OPTIONS);
  assert.deepEqual(again, group);
});

test('different group numbers produce different identities and generation', () => {
  const another = generateGroup(SAMPLE_DATA, {
    ...OPTIONS,
    groupNumber: 1,
  });

  assert.notDeepEqual(
    another.clubs.map((club) => club.key),
    group.clubs.map((club) => club.key),
  );

  assert.notDeepEqual(
    another.clubs.map((club) => club.name),
    group.clubs.map((club) => club.name),
  );
});

test('avoids club names and short codes already used in the country', () => {
  const existingNames = group.clubs.map((club) => club.name);
  const existingCodes = group.clubs.map((club) => club.shortCode);

  const another = generateGroup(SAMPLE_DATA, {
    ...OPTIONS,
    groupNumber: 3,
    existingClubNames: existingNames,
    existingShortCodes: existingCodes,
  });

  const combinedNames = [
    ...existingNames.map((name) => name.toLowerCase()),
    ...another.clubs.map((club) => club.name.toLowerCase()),
  ];

  const combinedCodes = [
    ...existingCodes,
    ...another.clubs.map((club) => club.shortCode),
  ];

  assert.equal(new Set(combinedNames).size, 40);
  assert.equal(new Set(combinedCodes).size, 40);
});

test('club names and short codes are unique within the group', () => {
  assert.equal(
    new Set(group.clubs.map((club) => club.name.toLowerCase())).size,
    20,
  );

  assert.equal(
    new Set(group.clubs.map((club) => club.shortCode)).size,
    20,
  );

  for (const club of group.clubs) {
    assert.match(club.shortCode, /^[A-Z]{3}$/);
  }
});

test('all generated player skills are valid', () => {
  for (const player of group.players) {
    assertValidSkills(player.roleGroup, player.skills);
    assert.equal(
      skillIndex(player.primary, player.skills),
      player.skillIndex,
    );
  }
});

test('all player positions follow the position rules', () => {
  for (const player of group.players) {
    assert.deepEqual(validatePositions(player.positions), [], player.key);

    if (player.roleGroup === 'gk') {
      assert.equal(player.positions.length, 1);
    }
  }
});

test('all players have valid potential and development profiles', () => {
  for (const player of group.players) {
    assert.ok(player.potentialSI >= player.skillIndex);
    assert.ok(player.potentialSI <= 1000);
    assert.ok(player.bloom in BLOOM_WINDOWS);
    assert.ok(
      Number.isInteger(player.appearanceSeed) &&
      player.appearanceSeed >= 0,
    );
  }
});

test('each player belongs to a club in the generated group', () => {
  const clubKeys = new Set(group.clubs.map((club) => club.key));

  for (const player of group.players) {
    assert.ok(clubKeys.has(player.clubKey));
  }
});

test('invalid group numbers and tiers are rejected', () => {
  assert.throws(
    () => generateGroup(SAMPLE_DATA, { ...OPTIONS, tier: 0 }),
    /tier/i,
  );

  assert.throws(
    () => generateGroup(SAMPLE_DATA, { ...OPTIONS, groupNumber: 0 }),
    /group number/i,
  );
});

test('fewer than 20 localities are rejected', () => {
  const smallData = {
    ...SAMPLE_DATA,
    localities: SAMPLE_DATA.localities.slice(0, 10),
  };

  assert.throws(
    () => generateGroup(smallData, OPTIONS),
    /at least 20 localities/i,
  );
});
