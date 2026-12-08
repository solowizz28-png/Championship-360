
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  generateLifecycleCalibrationCohort,
} from '../src/lifecycle-calibration-cohort.ts';

import {
  skillIndex,
} from '../../rules/src/calc.ts';

import {
  GK_SKILLS,
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';

const SEED = 'C360-LIFECYCLE-CALIBRATION-001';

test('generates twenty clubs and 440 players in each tier', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  assert.equal(cohort.clubsPerTier, 20);
  assert.equal(cohort.playersPerClub, 22);
  assert.equal(cohort.totalClubs, 80);
  assert.equal(cohort.totalPlayers, 1760);

  assert.deepEqual(cohort.clubsByTier, {
    1: 20,
    2: 20,
    3: 20,
    4: 20,
  });

  assert.deepEqual(cohort.playersByTier, {
    1: 440,
    2: 440,
    3: 440,
    4: 440,
  });
});

test('uses the requested initial season and derives player ages correctly', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
    initialSeason: 12,
  });

  assert.equal(cohort.initialSeason, 12);

  for (const player of cohort.players) {
    assert.ok(Number.isInteger(player.age));
    assert.ok(player.age >= 17);
    assert.ok(player.age <= 36);
  }
});

test('generates valid player positions, roles and skills', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  for (const player of cohort.players) {
    assert.ok(
      [1, 2, 3, 4].includes(player.tier),
    );

    assert.ok(player.clubKey.length > 0);
    assert.ok(player.id.length > 0);

    assert.ok(
      player.startingSkillIndex >= 0 &&
      player.startingSkillIndex <= 1000,
    );

    assert.equal(
      player.startingSkillIndex,
      skillIndex(
        player.primaryPosition,
        player.skills,
      ),
    );

    const expectedSkills =
      player.roleGroup === 'gk'
        ? GK_SKILLS
        : OUTFIELD_SKILLS;

    for (const skill of expectedSkills) {
      assert.ok(
        Number.isInteger(player.skills[skill]),
        `${player.id} has an invalid ${skill} rating`,
      );

      assert.ok(
        player.skills[skill] >= 1 &&
        player.skills[skill] <= 10,
        `${player.id} has an out-of-range ${skill} rating`,
      );
    }

    if (player.primaryPosition === 'GK') {
      assert.equal(player.roleGroup, 'gk');
    } else {
      assert.equal(player.roleGroup, 'outfield');
    }
  }
});

test('generates both hidden lifecycle traits within the 1–10 range', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  for (const player of cohort.players) {
    assert.ok(
      Number.isInteger(player.ageingResilience),
    );

    assert.ok(
      player.ageingResilience >= 1 &&
      player.ageingResilience <= 10,
    );

    assert.ok(
      Number.isInteger(player.retirementTendency),
    );

    assert.ok(
      player.retirementTendency >= 1 &&
      player.retirementTendency <= 10,
    );
  }
});

test('generates physical condition within the 0–100 range', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  for (const player of cohort.players) {
    assert.ok(
      Number.isInteger(player.physicalCondition),
      `${player.id} has a non-integer physical condition`,
    );

    assert.ok(
      player.physicalCondition >= 0 &&
      player.physicalCondition <= 100,
      `${player.id} has physical condition outside 0–100`,
    );
  }
});

test('generates injury burden within the 0–1 range', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  for (const player of cohort.players) {
    assert.ok(
      Number.isFinite(player.injuryBurden),
      `${player.id} has an invalid injury burden`,
    );

    assert.ok(
      player.injuryBurden >= 0 &&
      player.injuryBurden <= 1,
      `${player.id} has injury burden outside 0–1`,
    );

    assert.equal(
      Math.round(player.injuryBurden * 1000),
      player.injuryBurden * 1000,
      `${player.id} injury burden should use thousandth increments`,
    );
  }
});

test('health inputs vary across the generated player population', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  const physicalConditions = new Set(
    cohort.players.map(
      (player) => player.physicalCondition,
    ),
  );

  const injuryBurdens = new Set(
    cohort.players.map(
      (player) => player.injuryBurden,
    ),
  );

  assert.ok(
    physicalConditions.size > 1,
    'physical condition should vary between players',
  );

  assert.ok(
    injuryBurdens.size > 1,
    'injury burden should vary between players',
  );
});

test('generates unique player IDs across all four tiers', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  const ids = cohort.players.map((player) => player.id);

  assert.equal(
    new Set(ids).size,
    cohort.totalPlayers,
  );
});

test('generates exactly 22 players for every club', () => {
  const cohort = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  const playersPerClub = new Map<string, number>();

  for (const player of cohort.players) {
    playersPerClub.set(
      player.clubKey,
      (playersPerClub.get(player.clubKey) ?? 0) + 1,
    );
  }

  assert.equal(playersPerClub.size, 80);

  for (const [clubKey, count] of playersPerClub) {
    assert.equal(
      count,
      22,
      `${clubKey} should have exactly 22 players`,
    );
  }
});

test('repeated generation with the same seed is identical', () => {
  const first = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  const second = generateLifecycleCalibrationCohort({
    seed: SEED,
  });

  assert.deepEqual(first, second);
});

test('different seeds produce different calibration cohorts', () => {
  const first = generateLifecycleCalibrationCohort({
    seed: 'C360-CALIBRATION-A',
  });

  const second = generateLifecycleCalibrationCohort({
    seed: 'C360-CALIBRATION-B',
  });

  assert.notDeepEqual(first.players, second.players);
});

test('changing the initial season preserves generated player ages and traits', () => {
  const first = generateLifecycleCalibrationCohort({
    seed: SEED,
    initialSeason: 10,
  });

  const second = generateLifecycleCalibrationCohort({
    seed: SEED,
    initialSeason: 20,
  });

  assert.equal(first.totalPlayers, second.totalPlayers);

  for (let index = 0; index < first.players.length; index++) {
    const firstPlayer = first.players[index];
    const secondPlayer = second.players[index];

    assert.equal(
      firstPlayer.age,
      secondPlayer.age,
    );

    assert.equal(
      firstPlayer.ageingResilience,
      secondPlayer.ageingResilience,
    );

    assert.equal(
      firstPlayer.retirementTendency,
      secondPlayer.retirementTendency,
    );

    assert.equal(
      firstPlayer.physicalCondition,
      secondPlayer.physicalCondition,
    );

    assert.equal(
      firstPlayer.injuryBurden,
      secondPlayer.injuryBurden,
    );
  }
});

test('rejects an empty calibration seed', () => {
  assert.throws(
    () =>
      generateLifecycleCalibrationCohort({
        seed: ' ',
      }),
    /Calibration seed cannot be empty/,
  );
});

test('rejects non-finite numeric seeds', () => {
  assert.throws(
    () =>
      generateLifecycleCalibrationCohort({
        seed: Number.NaN,
      }),
    /Numeric calibration seed must be finite/,
  );

  assert.throws(
    () =>
      generateLifecycleCalibrationCohort({
        seed: Number.POSITIVE_INFINITY,
      }),
    /Numeric calibration seed must be finite/,
  );
});

test('rejects invalid initial seasons', () => {
  assert.throws(
    () =>
      generateLifecycleCalibrationCohort({
        seed: SEED,
        initialSeason: 0,
      }),
    /initialSeason must be a positive integer/,
  );

  assert.throws(
    () =>
      generateLifecycleCalibrationCohort({
        seed: SEED,
        initialSeason: 1.5,
      }),
    /initialSeason must be a positive integer/,
  );
});
