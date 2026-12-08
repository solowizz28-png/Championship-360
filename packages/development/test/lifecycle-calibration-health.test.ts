
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  runLifecycleCalibration,
} from '../src/lifecycle-calibration.ts';

import type {
  LifecycleCalibrationCohort,
  LifecycleCalibrationPlayer,
} from '../src/lifecycle-calibration-cohort.ts';

import {
  GK_SKILLS,
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';

import {
  skillIndex,
} from '../../rules/src/calc.ts';

import type {
  AgeingRules,
} from '../src/ageing.ts';

import type {
  RetirementRules,
} from '../src/retirement.ts';

function makePlayer(
  id: string,
  age: number,
  position: 'ST' | 'DC' | 'MC' | 'GK',
  physicalCondition: number,
  injuryBurden: number,
): LifecycleCalibrationPlayer {
  const isGoalkeeper = position === 'GK';

  const skills = Object.fromEntries(
    (isGoalkeeper ? GK_SKILLS : OUTFIELD_SKILLS)
      .map((skill) => [skill, 10]),
  );

  return {
    id,
    age,
    roleGroup: isGoalkeeper ? 'gk' : 'outfield',
    primaryPosition: position,
    skills,
    ageingResilience: 5,
    retirementTendency: 5,

    physicalCondition,
    injuryBurden,

    tier: 1,
    clubKey: 'calibration-test-club',
    startingSkillIndex: skillIndex(position, skills),
  };
}

function makeCohort(): LifecycleCalibrationCohort {
  const players = [
    makePlayer('player-1', 18, 'ST', 0, 0),
    makePlayer('player-2', 24, 'DC', 25, 0.25),
    makePlayer('player-3', 32, 'MC', 50, 0.5),
    makePlayer('player-4', 38, 'GK', 75, 0.75),
  ];

  return {
    seed: 'C360-HEALTH-CALIBRATION-TEST',
    initialSeason: 10,

    clubsPerTier: 1,
    playersPerClub: 4,
    totalClubs: 1,
    totalPlayers: players.length,

    clubsByTier: {
      1: 1,
      2: 0,
      3: 0,
      4: 0,
    },

    playersByTier: {
      1: 4,
      2: 0,
      3: 0,
      4: 0,
    },

    players,
  };
}

function makeAgeingRules(): AgeingRules {
  return {
    version: 'health-test-ageing-v1',
    xpPerSkillPoint: 10,

    annualPressure: {
      outfield: {
        physical: 0,
        technical: 0,
        mental: 0,
      },
      gk: {
        physical: 0,
        technical: 0,
        mental: 0,
      },
    },

    ageBands: [
      { fromAge: 15, multiplier: 1 },
    ],

    resilienceMultipliers: Array(10).fill(1),
  };
}

function makeRetirementRules(): RetirementRules {
  return {
    version: 'health-test-retirement-v1',

    ageBands: [
      { fromAge: 15, probability: 0 },
    ],

    tendencyMultipliers: Array(10).fill(1),

    roleMultipliers: {
      outfield: 1,
      gk: 1,
    },

    physicalConditionBands: [
      { minCondition: 0, multiplier: 1 },
    ],

    injuryBurdenMultiplier: 0,
  };
}

function makeResult() {
  return runLifecycleCalibration({
    cohort: makeCohort(),
    seasons: 3,

    scenarios: [
      {
        id: 'health-breakdown',
        label: 'Health breakdown test',
        ageingRules: makeAgeingRules(),
        retirementRules: makeRetirementRules(),
      },
    ],
  });
}

function totalPlayersInGroups(
  groups: Array<{
    metrics: {
      playersAtStart: number;
    };
  }>,
): number {
  return groups.reduce(
    (total, group) => total + group.metrics.playersAtStart,
    0,
  );
}

test('reports all physical-condition bands correctly', () => {
  const scenario = makeResult().scenarios[0];

  assert.deepEqual(
    scenario.byPhysicalConditionBand.map((group) => group.key),
    ['0-24', '25-49', '50-74', '75-100'],
  );

  assert.deepEqual(
    scenario.byPhysicalConditionBand.map(
      (group) => group.metrics.playersAtStart,
    ),
    [1, 1, 1, 1],
  );

  assert.equal(
    totalPlayersInGroups(scenario.byPhysicalConditionBand),
    scenario.overall.playersAtStart,
  );
});

test('reports all injury-burden bands correctly', () => {
  const scenario = makeResult().scenarios[0];

  assert.deepEqual(
    scenario.byInjuryBurdenBand.map((group) => group.key),
    [
      '0.000-0.249',
      '0.250-0.499',
      '0.500-0.749',
      '0.750-1.000',
    ],
  );

  assert.deepEqual(
    scenario.byInjuryBurdenBand.map(
      (group) => group.metrics.playersAtStart,
    ),
    [1, 1, 1, 1],
  );

  assert.equal(
    totalPlayersInGroups(scenario.byInjuryBurdenBand),
    scenario.overall.playersAtStart,
  );
});

test('reports combined physical-condition and injury profiles', () => {
  const scenario = makeResult().scenarios[0];

  assert.deepEqual(
    scenario.byCombinedHealthProfile.map((group) => group.key),
    [
      'condition:0-24|injury:0.000-0.249',
      'condition:25-49|injury:0.250-0.499',
      'condition:50-74|injury:0.500-0.749',
      'condition:75-100|injury:0.750-1.000',
    ],
  );

  assert.deepEqual(
    scenario.byCombinedHealthProfile.map(
      (group) => group.metrics.playersAtStart,
    ),
    [1, 1, 1, 1],
  );

  assert.equal(
    totalPlayersInGroups(scenario.byCombinedHealthProfile),
    scenario.overall.playersAtStart,
  );
});

test('health breakdowns preserve overall calibration totals', () => {
  const scenario = makeResult().scenarios[0];

  assert.equal(scenario.overall.playersAtStart, 4);
  assert.equal(scenario.overall.activePlayersAtEnd, 4);
  assert.equal(scenario.overall.retiredPlayers, 0);

  assert.equal(
    totalPlayersInGroups(scenario.byPhysicalConditionBand),
    4,
  );

  assert.equal(
    totalPlayersInGroups(scenario.byInjuryBurdenBand),
    4,
  );

  assert.equal(
    totalPlayersInGroups(scenario.byCombinedHealthProfile),
    4,
  );
});

test('health breakdowns are deterministic across repeated runs', () => {
  const first = makeResult();
  const second = makeResult();

  assert.deepEqual(
    first.scenarios[0].byPhysicalConditionBand,
    second.scenarios[0].byPhysicalConditionBand,
  );

  assert.deepEqual(
    first.scenarios[0].byInjuryBurdenBand,
    second.scenarios[0].byInjuryBurdenBand,
  );

  assert.deepEqual(
    first.scenarios[0].byCombinedHealthProfile,
    second.scenarios[0].byCombinedHealthProfile,
  );
});
