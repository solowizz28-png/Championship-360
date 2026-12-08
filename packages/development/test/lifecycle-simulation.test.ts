
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  simulatePlayerLifecycles,
  type LifecycleSimulationInput,
  type LifecycleSimulationPlayer,
} from '../src/lifecycle-simulation.ts';

import type {
  AgeingRules,
} from '../src/ageing.ts';

import type {
  RetirementRules,
} from '../src/retirement.ts';

import {
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';

function makePlayer(
  overrides: Partial<LifecycleSimulationPlayer> = {},
): LifecycleSimulationPlayer {
  const skills = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 10]),
  );

  return {
    id: 'player-1',
    age: 24,
    roleGroup: 'outfield',
    primaryPosition: 'ST',
    skills,
    ageingResilience: 5,
    retirementTendency: 5,
    ...overrides,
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

function makeInput(
  overrides: Partial<LifecycleSimulationInput> = {},
): LifecycleSimulationInput {
  return {
    initialSeason: 1,
    seasons: 2,
    players: [makePlayer()],
    ageingRules: makeAgeingRules(),
    retirementRules: makeRetirementRules(),
    ...overrides,
  };
}

test('simulates consecutive seasons and advances player age once per season', () => {
  const result = simulatePlayerLifecycles(makeInput());

  assert.equal(result.initialSeason, 1);
  assert.equal(result.finalSeason, 3);
  assert.equal(result.seasonsSimulated, 2);

  assert.equal(result.seasonResults.length, 2);

  assert.deepEqual(
    result.seasonResults.map((row) => ({
      season: row.season,
      age: row.age,
    })),
    [
      { season: 2, age: 25 },
      { season: 3, age: 26 },
    ],
  );

  assert.equal(result.finalPlayers[0].age, 26);
  assert.equal(result.finalPlayers[0].status, 'active');
});

test('preserves fractional ageing pressure between seasons', () => {
  const result = simulatePlayerLifecycles(
    makeInput({
      seasons: 2,
      ageingRules: makeAgeingRules(0.6),
    }),
  );

  const player = result.finalPlayers[0];

  assert.equal(player.skills.pace, 9);
  assert.ok(
    Math.abs((player.ageingPressure.pace ?? 0) - 0.2) < 1e-9,
  );
});

test('uses supplied annual training XP to offset ageing pressure first', () => {
  const result = simulatePlayerLifecycles(
    makeInput({
      seasons: 1,
      ageingRules: makeAgeingRules(0.5),
      trainingXPByPlayerSeason: {
        'player-1': {
          '2': {
            pace: 10,
          },
        },
      },
    }),
  );

  const seasonResult = result.seasonResults[0];

  assert.equal(
    seasonResult.trainingXPUsedBySkill.pace,
    5,
  );

  assert.equal(
    seasonResult.remainingTrainingXPBySkill.pace,
    5,
  );

  assert.ok(
    Math.abs(
      (result.finalPlayers[0].ageingPressure.pace ?? 0),
    ) < 1e-9,
  );

  assert.equal(result.finalPlayers[0].skills.pace, 10);
});

test('retired players remain in results but are not processed in later seasons', () => {
  const result = simulatePlayerLifecycles(
    makeInput({
      seasons: 3,
      retirementRules: makeRetirementRules(1),
    }),
  );

  assert.equal(result.totalPlayers, 1);
  assert.equal(result.totalRetirements, 1);
  assert.equal(result.retiredPlayersAtEnd, 1);
  assert.equal(result.activePlayersAtEnd, 0);

  assert.equal(result.seasonResults.length, 1);
  assert.equal(result.seasonResults[0].retired, true);

  assert.equal(result.finalPlayers[0].status, 'retired');
  assert.equal(result.finalPlayers[0].age, 25);

  assert.deepEqual(
    result.seasonSummaries,
    [
      {
        season: 2,
        activeAtStart: 1,
        retiredThisSeason: 1,
        activeAtEnd: 0,
      },
      {
        season: 3,
        activeAtStart: 0,
        retiredThisSeason: 0,
        activeAtEnd: 0,
      },
      {
        season: 4,
        activeAtStart: 0,
        retiredThisSeason: 0,
        activeAtEnd: 0,
      },
    ],
  );
});

test('produces identical results when the same simulation is repeated', () => {
  const input = makeInput({
    seasons: 4,
    ageingRules: makeAgeingRules(0.35),
    retirementRules: makeRetirementRules(0.05),
  });

  const first = simulatePlayerLifecycles(input);
  const second = simulatePlayerLifecycles(input);

  assert.deepEqual(first, second);
});

test('reports correct cohort and retirement totals', () => {
  const result = simulatePlayerLifecycles(
    makeInput({
      seasons: 2,
      players: [
        makePlayer({ id: 'player-1' }),
        makePlayer({ id: 'player-2', age: 28 }),
        makePlayer({ id: 'player-3', age: 31 }),
      ],
    }),
  );

  assert.equal(result.totalPlayers, 3);
  assert.equal(result.totalRetirements, 0);
  assert.equal(result.activePlayersAtEnd, 3);
  assert.equal(result.retiredPlayersAtEnd, 0);

  assert.deepEqual(
    result.seasonSummaries,
    [
      {
        season: 2,
        activeAtStart: 3,
        retiredThisSeason: 0,
        activeAtEnd: 3,
      },
      {
        season: 3,
        activeAtStart: 3,
        retiredThisSeason: 0,
        activeAtEnd: 3,
      },
    ],
  );
});

test('does not mutate the supplied player cohort', () => {
  const player = makePlayer({
    ageingPressure: {
      pace: 0.4,
    },
  });

  const originalPlayer = structuredClone(player);

  simulatePlayerLifecycles(
    makeInput({
      players: [player],
      ageingRules: makeAgeingRules(0.8),
    }),
  );

  assert.deepEqual(player, originalPlayer);
});

test('rejects duplicate player IDs', () => {
  assert.throws(
    () =>
      simulatePlayerLifecycles(
        makeInput({
          players: [
            makePlayer({ id: 'duplicate' }),
            makePlayer({ id: 'duplicate' }),
          ],
        }),
      ),
    /duplicate simulated player id/,
  );
});

test('rejects invalid starting ages', () => {
  assert.throws(
    () =>
      simulatePlayerLifecycles(
        makeInput({
          players: [
            makePlayer({ age: 14 }),
          ],
        }),
      ),
    /invalid starting age/,
  );
});

test('rejects invalid simulation season counts', () => {
  assert.throws(
    () =>
      simulatePlayerLifecycles(
        makeInput({ seasons: 0 }),
      ),
    /seasons must be a positive integer/,
  );
});

test('rejects invalid hidden player traits', () => {
  assert.throws(
    () =>
      simulatePlayerLifecycles(
        makeInput({
          players: [
            makePlayer({ ageingResilience: 11 }),
          ],
        }),
      ),
    /invalid ageing resilience/,
  );

  assert.throws(
    () =>
      simulatePlayerLifecycles(
        makeInput({
          players: [
            makePlayer({ retirementTendency: 0 }),
          ],
        }),
      ),
    /invalid retirement tendency/,
  );
});
