
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applySeasonalAgeing,
  playerAgeFromSeasons,
  type AgeingPlayer,
  type AgeingRules,
} from '../src/ageing.ts';

import {
  GK_SKILLS,
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';

function makeRules(
  overrides: Partial<AgeingRules> = {},
): AgeingRules {
  return {
    version: 'test-ageing-v1',
    xpPerSkillPoint: 10,

    annualPressure: {
      outfield: {
        physical: 0.6,
        technical: 0.3,
        mental: 0.1,
      },
      gk: {
        physical: 0.2,
        technical: 0.1,
        mental: 0.05,
      },
    },

    ageBands: [
      { fromAge: 15, multiplier: 1 },
      { fromAge: 30, multiplier: 2 },
    ],

    resilienceMultipliers: [
      1, 0.9, 0.8, 0.7, 0.6,
      0.5, 0.4, 0.3, 0.2, 0.1,
    ],

    ...overrides,
  };
}

function makeOutfieldPlayer(
  overrides: Partial<AgeingPlayer> = {},
): AgeingPlayer {
  const skills = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 5]),
  );

  return {
    age: 25,
    roleGroup: 'outfield',
    primaryPosition: 'ST',
    skills,
    traits: {
      ageingResilience: 1,
    },
    ...overrides,
  };
}

function makeGoalkeeper(
  overrides: Partial<AgeingPlayer> = {},
): AgeingPlayer {
  const skills = Object.fromEntries(
    GK_SKILLS.map((skill) => [skill, 5]),
  );

  return {
    age: 32,
    roleGroup: 'gk',
    primaryPosition: 'GK',
    skills,
    traits: {
      ageingResilience: 1,
    },
    ...overrides,
  };
}

test('player age is derived from current season and birth season', () => {
  assert.equal(playerAgeFromSeasons(20, 5), 15);
  assert.equal(playerAgeFromSeasons(30, 10), 20);
  assert.equal(playerAgeFromSeasons(40, 10), 30);
});

test('invalid season values are rejected', () => {
  assert.throws(
    () => playerAgeFromSeasons(0, 5),
    /currentSeason must be a positive integer/,
  );

  assert.throws(
    () => playerAgeFromSeasons(20, 5.5),
    /birthSeason must be an integer/,
  );

  assert.throws(
    () => playerAgeFromSeasons(20, 10),
    /calculated age must be between 15 and 100/,
  );
});

test('ageing pressure accumulates fractionally before a skill declines', () => {
  const player = makeOutfieldPlayer();

  const firstSeason = applySeasonalAgeing(
    player,
    makeRules(),
  );

  assert.equal(firstSeason.player.skills.pace, 5);
  assert.ok(
    Math.abs(
      (firstSeason.player.ageingPressure?.pace ?? 0) - 0.6,
    ) < 1e-10,
  );

  const secondSeason = applySeasonalAgeing(
    firstSeason.player,
    makeRules(),
  );

  assert.equal(secondSeason.player.skills.pace, 4);

  assert.ok(
    Math.abs(
      (secondSeason.player.ageingPressure?.pace ?? 0) - 0.2,
    ) < 1e-10,
  );

  assert.equal(
    secondSeason.skillChanges.find(
      (change) => change.skill === 'pace',
    )?.pointsLost,
    1,
  );
});

test('physical, technical and mental skills use separate ageing rates', () => {
  const result = applySeasonalAgeing(
    makeOutfieldPlayer(),
    makeRules(),
  );

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.pace ?? 0) - 0.6,
    ) < 1e-10,
  );

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.finishing ?? 0) - 0.3,
    ) < 1e-10,
  );

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.vision ?? 0) - 0.1,
    ) < 1e-10,
  );
});

test('older age bands apply their configured pressure multiplier', () => {
  const younger = applySeasonalAgeing(
    makeOutfieldPlayer({ age: 29 }),
    makeRules(),
  );

  const older = applySeasonalAgeing(
    makeOutfieldPlayer({ age: 30 }),
    makeRules(),
  );

  assert.ok(
    Math.abs(
      (younger.player.ageingPressure?.pace ?? 0) - 0.6,
    ) < 1e-10,
  );

  assert.equal(older.player.skills.pace, 4);

  assert.ok(
    Math.abs(
      (older.player.ageingPressure?.pace ?? 0) - 0.2,
    ) < 1e-10,
  );
});

test('higher ageing resilience reduces accumulated ageing pressure', () => {
  const standard = applySeasonalAgeing(
    makeOutfieldPlayer({
      traits: { ageingResilience: 1 },
    }),
    makeRules(),
  );

  const resilient = applySeasonalAgeing(
    makeOutfieldPlayer({
      traits: { ageingResilience: 10 },
    }),
    makeRules(),
  );

  const standardPressure =
    standard.player.ageingPressure?.pace ?? 0;

  const resilientPressure =
    resilient.player.ageingPressure?.pace ?? 0;

  assert.ok(resilientPressure < standardPressure);

  assert.ok(
    Math.abs(resilientPressure - 0.06) < 1e-10,
  );
});

test('training XP offsets accumulated ageing pressure first', () => {
  const player = makeOutfieldPlayer({
    ageingPressure: {
      pace: 0.5,
    },
  });

  const result = applySeasonalAgeing(
    player,
    makeRules(),
    {
      pace: 6,
    },
  );

  // Existing pressure 0.5 plus new pressure 0.6 = 1.1.
  // Six XP offsets 0.6 pressure, leaving 0.5.
  assert.equal(result.player.skills.pace, 5);

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.pace ?? 0) - 0.5,
    ) < 1e-10,
  );

  assert.equal(result.trainingXPUsedBySkill.pace, 6);
  assert.equal(result.remainingTrainingXPBySkill.pace, 0);
});

test('unused training XP remains available to normal development', () => {
  const result = applySeasonalAgeing(
    makeOutfieldPlayer({
      ageingPressure: {
        pace: 0.5,
      },
    }),
    makeRules(),
    {
      pace: 15,
    },
  );

  // Total pressure is 1.1, requiring 11 XP to offset.
  assert.equal(result.trainingXPUsedBySkill.pace, 11);
  assert.equal(result.remainingTrainingXPBySkill.pace, 4);

  assert.equal(result.player.skills.pace, 5);

  assert.equal(
    result.player.ageingPressure?.pace,
    0,
  );
});

test('goalkeepers use their separate ageing rates and skill families', () => {
  const result = applySeasonalAgeing(
    makeGoalkeeper(),
    makeRules(),
  );

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.agility ?? 0) - 0.4,
    ) < 1e-10,
  );

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.handling ?? 0) - 0.2,
    ) < 1e-10,
  );

  assert.ok(
    Math.abs(
      (result.player.ageingPressure?.decisions ?? 0) - 0.1,
    ) < 1e-10,
  );

  for (const skill of GK_SKILLS) {
    assert.ok(skill in result.player.skills);
  }
});

test('skills cannot decline below their minimum rating of one', () => {
  const skills = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 5]),
  );

  skills.pace = 1;

  const result = applySeasonalAgeing(
    makeOutfieldPlayer({
      skills,
      ageingPressure: {
        pace: 5,
      },
    }),
    makeRules(),
  );

  assert.equal(result.player.skills.pace, 1);
  assert.equal(result.player.ageingPressure?.pace, 0);
});

test('ageing does not mutate the original player', () => {
  const player = makeOutfieldPlayer({
    ageingPressure: {
      pace: 0.4,
    },
  });

  const originalSkills = { ...player.skills };
  const originalPressure = { ...player.ageingPressure };

  applySeasonalAgeing(player, makeRules());

  assert.deepEqual(player.skills, originalSkills);
  assert.deepEqual(player.ageingPressure, originalPressure);
});

test('skill index is recalculated after ageing', () => {
  const result = applySeasonalAgeing(
    makeOutfieldPlayer({
      age: 30,
    }),
    makeRules(),
  );

  assert.ok(
    result.skillIndexAfter <= result.skillIndexBefore,
  );
});

test('invalid player ages are rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer({ age: 14 }),
        makeRules(),
      ),
    /age must be an integer between 15 and 100/,
  );
});

test('invalid ageing resilience values are rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer({
          traits: { ageingResilience: 11 },
        }),
        makeRules(),
      ),
    /ageingResilience must be an integer from 1 to 10/,
  );
});

test('goalkeeper and outfield roles cannot be mixed', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer({
          primaryPosition: 'GK',
        }),
        makeRules(),
      ),
    /roleGroup and primaryPosition do not match/,
  );
});

test('invalid skill ratings are rejected', () => {
  const skills = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 5]),
  );

  skills.finishing = 11;

  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer({ skills }),
        makeRules(),
      ),
    /Skill finishing must be an integer from 1 to 10/,
  );
});

test('unknown ageing pressure skills are rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer({
          ageingPressure: {
            imaginarySkill: 0.5,
          },
        }),
        makeRules(),
      ),
    /Unknown ageing skill: imaginarySkill/,
  );
});

test('negative ageing pressure is rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer({
          ageingPressure: {
            pace: -0.5,
          },
        }),
        makeRules(),
      ),
    /must be non-negative/,
  );
});

test('unknown training skills are rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules(),
        {
          imaginarySkill: 10,
        },
      ),
    /Unknown training skill: imaginarySkill/,
  );
});

test('negative training XP is rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules(),
        {
          pace: -1,
        },
      ),
    /must be non-negative/,
  );
});

test('invalid ageing ruleset versions are rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules({ version: ' ' }),
      ),
    /Ageing ruleset version is required/,
  );
});

test('invalid XP conversion rates are rejected', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules({ xpPerSkillPoint: 0 }),
      ),
    /xpPerSkillPoint must be greater than zero/,
  );
});

test('negative annual ageing pressure is rejected', () => {
  const rules = makeRules();

  rules.annualPressure.outfield.physical = -0.1;

  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        rules,
      ),
    /Invalid annual ageing pressure/,
  );
});

test('age bands must begin at or before age fifteen', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules({
          ageBands: [
            { fromAge: 16, multiplier: 1 },
          ],
        }),
      ),
    /first age band must begin at or before age 15/,
  );
});

test('age bands must be in strictly increasing order', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules({
          ageBands: [
            { fromAge: 15, multiplier: 1 },
            { fromAge: 25, multiplier: 2 },
            { fromAge: 20, multiplier: 3 },
          ],
        }),
      ),
    /strictly increasing valid ages/,
  );
});

test('exactly ten resilience multipliers are required', () => {
  assert.throws(
    () =>
      applySeasonalAgeing(
        makeOutfieldPlayer(),
        makeRules({
          resilienceMultipliers: [1, 0.5],
        }),
      ),
    /Exactly ten ageing resilience multipliers/,
  );
});
