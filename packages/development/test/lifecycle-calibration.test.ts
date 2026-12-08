
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  runLifecycleCalibration,
  type LifecycleCalibrationScenario,
} from '../src/lifecycle-calibration.ts';

import type {
  LifecycleCalibrationCohort,
  LifecycleCalibrationPlayer,
} from '../src/lifecycle-calibration-cohort.ts';

import type {
  AgeingRules,
} from '../src/ageing.ts';

import type {
  RetirementRules,
} from '../src/retirement.ts';

import {
  GK_SKILLS,
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';

import {
  skillIndex,
} from '../../rules/src/calc.ts';

function makePlayer(
  id: string,
  tier: 1 | 2 | 3 | 4,
  age: number,
  position: 'ST' | 'DC' | 'MC' | 'GK',
): LifecycleCalibrationPlayer {
  const isGoalkeeper = position === 'GK';

  const skills = Object.fromEntries(
    (isGoalkeeper ? GK_SKILLS : OUTFIELD_SKILLS)
      .map((skill) => [skill, 10]),
  );

  const roleGroup = isGoalkeeper ? 'gk' : 'outfield';

  return {
    id,
    age,
    roleGroup,
    primaryPosition: position,
    skills,
    ageingResilience: 5,
    retirementTendency: 5,

    tier,
    clubKey: `club-${tier}`,
    startingSkillIndex: skillIndex(position, skills),
  };
}

function makeCohort(): LifecycleCalibrationCohort {
  const players = [
    makePlayer('player-1', 1, 18, 'ST'),
    makePlayer('player-2', 2, 24, 'DC'),
    makePlayer('player-3', 3, 32, 'MC'),
    makePlayer('player-4', 4, 38, 'GK'),
  ];

  return {
    seed: 'C360-CALIBRATION-TEST',
    initialSeason: 10,

    clubsPerTier: 1,
    playersPerClub: 1,
    totalClubs: 4,
    totalPlayers: players.length,

    clubsByTier: {
      1: 1,
      2: 1,
      3: 1,
      4: 1,
    },

    playersByTier: {
      1: 1,
      2: 1,
      3: 1,
      4: 1,
    },

    players,
  };
}

function makeAgeingRules(
  annualPressure = 0,
): AgeingRules {
  return {
    version: 'test-ageing-v1',
    xpPerSkillPoint: 10,

    annualPressure: {
      outfield: {
        physical: annualPressure,
        technical: annualPressure,
        mental: annualPressure,
      },
      gk: {
        physical: annualPressure,
        technical: annualPressure,
        mental: annualPressure,
      },
    },

    ageBands: [
      { fromAge: 15, multiplier: 1 },
    ],

    resilienceMultipliers: Array(10).fill(1),
  };
}

function makeRetirementRules(
  probability = 0,
): RetirementRules {
  return {
    version: 'test-retirement-v1',

    ageBands: [
      { fromAge: 15, probability },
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

function makeScenario(
  id: string,
  retirementProbability = 0,
  annualPressure = 0,
): LifecycleCalibrationScenario {
  return {
    id,
    label: `Scenario ${id}`,
    ageingRules: makeAgeingRules(annualPressure),
    retirementRules: makeRetirementRules(
      retirementProbability,
    ),
  };
}

function makeInput(
  overrides: Record<string, unknown> = {},
) {
  return {
    cohort: makeCohort(),
    seasons: 3,
    scenarios: [
      makeScenario('baseline'),
    ],
    ...overrides,
  };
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

test('runs every supplied scenario against the same cohort', () => {
  const result = runLifecycleCalibration(
    makeInput({
      scenarios: [
        makeScenario('baseline'),
        makeScenario('higher-ageing', 0, 0.2),
        makeScenario('higher-retirement', 0.1),
      ],
    }),
  );

  assert.equal(result.scenarios.length, 3);
  assert.deepEqual(
    result.scenarios.map((scenario) => scenario.id),
    [
      'baseline',
      'higher-ageing',
      'higher-retirement',
    ],
  );

  for (const scenario of result.scenarios) {
    assert.equal(scenario.overall.playersAtStart, 4);
    assert.equal(scenario.seasonsSimulated, 3);
    assert.equal(scenario.initialSeason, 10);
    assert.equal(scenario.finalSeason, 13);
  }
});

test('each scenario starts from the original cohort independently', () => {
  const result = runLifecycleCalibration(
    makeInput({
      scenarios: [
        makeScenario('no-ageing', 0, 0),
        makeScenario('with-ageing', 0, 0.5),
      ],
    }),
  );

  const first = result.scenarios[0];
  const second = result.scenarios[1];

  assert.equal(
    first.overall.averageStartingSkillIndex,
    second.overall.averageStartingSkillIndex,
  );

  assert.equal(
    first.overall.playersAtStart,
    second.overall.playersAtStart,
  );

  assert.equal(
    first.overall.averageFinalSkillIndex,
    first.overall.averageStartingSkillIndex,
  );

  assert.ok(
    second.overall.averageFinalSkillIndex <=
      second.overall.averageStartingSkillIndex,
  );
});

test('reports overall player and retirement metrics correctly', () => {
  const result = runLifecycleCalibration(
    makeInput({
      scenarios: [
        makeScenario('no-retirement', 0),
      ],
    }),
  );

  const metrics = result.scenarios[0].overall;

  assert.equal(metrics.playersAtStart, 4);
  assert.equal(metrics.activePlayersAtEnd, 4);
  assert.equal(metrics.retiredPlayers, 0);
  assert.equal(metrics.retirementRate, 0);
  assert.equal(metrics.averageRetirementAge, null);
  assert.equal(metrics.medianRetirementAge, null);
});

test('records retirement ages and their distribution', () => {
  const result = runLifecycleCalibration(
    makeInput({
      seasons: 3,
      scenarios: [
        makeScenario('certain-retirement', 1),
      ],
    }),
  );

  const scenario = result.scenarios[0];

  assert.equal(scenario.overall.retiredPlayers, 4);
  assert.equal(scenario.overall.activePlayersAtEnd, 0);
  assert.equal(scenario.overall.retirementRate, 1);

  assert.deepEqual(
    scenario.retirementAgeDistribution,
    [
      { ageBand: '15-19', retirements: 1 },
      { ageBand: '20-24', retirements: 0 },
      { ageBand: '25-29', retirements: 1 },
      { ageBand: '30-34', retirements: 1 },
      { ageBand: '35-39', retirements: 1 },
      { ageBand: '40+', retirements: 0 },
    ],
  );

  assert.equal(scenario.overall.averageRetirementAge, 29);
  assert.equal(scenario.overall.medianRetirementAge, 29);
});

test('breaks results down by tier, starting age, position and role', () => {
  const result = runLifecycleCalibration(makeInput());
  const scenario = result.scenarios[0];

  assert.equal(scenario.byTier.length, 4);
  assert.equal(scenario.byStartingAgeBand.length, 4);
  assert.equal(scenario.byPrimaryPosition.length, 4);
  assert.equal(scenario.byRoleGroup.length, 2);

  assert.equal(
    totalPlayersInGroups(scenario.byTier),
    scenario.overall.playersAtStart,
  );

  assert.equal(
    totalPlayersInGroups(scenario.byStartingAgeBand),
    scenario.overall.playersAtStart,
  );

  assert.equal(
    totalPlayersInGroups(scenario.byPrimaryPosition),
    scenario.overall.playersAtStart,
  );

  assert.equal(
    totalPlayersInGroups(scenario.byRoleGroup),
    scenario.overall.playersAtStart,
  );
});

test('reports the correct goalkeeper and outfield groups', () => {
  const result = runLifecycleCalibration(makeInput());
  const groups = result.scenarios[0].byRoleGroup;

  const goalkeeper = groups.find(
    (group) => group.key === 'gk',
  );

  const outfield = groups.find(
    (group) => group.key === 'outfield',
  );

  assert.ok(goalkeeper);
  assert.ok(outfield);

  assert.equal(goalkeeper.metrics.playersAtStart, 1);
  assert.equal(outfield.metrics.playersAtStart, 3);
});

test('provides season-by-season simulation summaries', () => {
  const result = runLifecycleCalibration(
    makeInput({
      seasons: 3,
    }),
  );

  const summaries = result.scenarios[0].seasonSummaries;

  assert.equal(summaries.length, 3);

  assert.deepEqual(
    summaries.map((summary) => summary.season),
    [11, 12, 13],
  );

  assert.equal(summaries[0].activeAtStart, 4);
  assert.equal(summaries[0].activeAtEnd, 4);
});

test('produces identical results when the same calibration is repeated', () => {
  const input = makeInput({
    scenarios: [
      makeScenario('baseline', 0.02, 0.1),
      makeScenario('alternative', 0.05, 0.2),
    ],
  });

  const first = runLifecycleCalibration(input);
  const second = runLifecycleCalibration(input);

  assert.deepEqual(first, second);
});

test('does not mutate the supplied cohort', () => {
  const cohort = makeCohort();
  const original = structuredClone(cohort);

  runLifecycleCalibration({
    cohort,
    seasons: 3,
    scenarios: [
      makeScenario('baseline', 0.05, 0.2),
    ],
  });

  assert.deepEqual(cohort, original);
});

test('reports the cohort seed and totals', () => {
  const result = runLifecycleCalibration(makeInput());

  assert.equal(
    result.cohortSeed,
    'C360-CALIBRATION-TEST',
  );

  assert.equal(result.initialSeason, 10);
  assert.equal(result.seasonsSimulated, 3);
  assert.equal(result.totalPlayers, 4);
  assert.equal(result.totalClubs, 4);
});

test('rejects an empty cohort', () => {
  assert.throws(
    () =>
      runLifecycleCalibration(
        makeInput({
          cohort: {
            ...makeCohort(),
            players: [],
          },
        }),
      ),
    /non-empty calibration cohort/,
  );
});

test('rejects an empty scenario list', () => {
  assert.throws(
    () =>
      runLifecycleCalibration(
        makeInput({
          scenarios: [],
        }),
      ),
    /At least one calibration scenario is required/,
  );
});

test('rejects duplicate scenario IDs', () => {
  assert.throws(
    () =>
      runLifecycleCalibration(
        makeInput({
          scenarios: [
            makeScenario('duplicate'),
            makeScenario('duplicate'),
          ],
        }),
      ),
    /Duplicate scenario id/,
  );
});

test('rejects scenarios without valid rulesets', () => {
  assert.throws(
    () =>
      runLifecycleCalibration(
        makeInput({
          scenarios: [
            {
              id: 'missing-rules',
              label: 'Missing rules',
              ageingRules: undefined,
              retirementRules: undefined,
            },
          ],
        }),
      ),
    /needs both ageing and retirement rules/,
  );
});

test('rejects invalid season counts', () => {
  assert.throws(
    () =>
      runLifecycleCalibration(
        makeInput({
          seasons: 0,
        }),
      ),
    /seasons must be a positive integer/,
  );
});
