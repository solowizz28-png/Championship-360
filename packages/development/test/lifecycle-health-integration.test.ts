import test from 'node:test';
import assert from 'node:assert/strict';

import {
  simulatePlayerLifecycles,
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
  id: string,
  physicalCondition: number,
  injuryBurden: number,
): LifecycleSimulationPlayer {
  const skills = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 10]),
  );

  return {
    id,
    age: 30,
    roleGroup: 'outfield',
    primaryPosition: 'ST',
    skills,
    ageingResilience: 5,
    retirementTendency: 5,
    physicalCondition,
    injuryBurden,
  };
}

function makeAgeingRules(): AgeingRules {
  return {
    version: 'health-integration-ageing-v1',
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
    version: 'health-integration-retirement-v1',

    ageBands: [
      { fromAge: 15, probability: 0.1 },
    ],

    tendencyMultipliers: Array(10).fill(1),

    roleMultipliers: {
      outfield: 1,
      gk: 1,
    },

    physicalConditionBands: [
      { minCondition: 0, multiplier: 2 },
      { minCondition: 50, multiplier: 1 },
      { minCondition: 80, multiplier: 0.5 },
    ],

    injuryBurdenMultiplier: 1.5,
  };
}

test('physical condition and injury burden influence retirement probability', () => {
  const players = [
    makePlayer('healthy-player', 100, 0),
    makePlayer('poor-condition-player', 0, 0),
    makePlayer('injury-history-player', 100, 1),
    makePlayer('combined-health-player', 0, 1),
  ];

  const result = simulatePlayerLifecycles({
    initialSeason: 10,
    seasons: 1,
    players,
    ageingRules: makeAgeingRules(),
    retirementRules: makeRetirementRules(),
  });

  const assessments = new Map(
    result.seasonResults.map((assessment) => [
      assessment.playerId,
      assessment.retirementProbability,
    ]),
  );

  assert.equal(
    assessments.get('healthy-player'),
    0.05,
  );

  assert.equal(
    assessments.get('poor-condition-player'),
    0.2,
  );

  assert.equal(
    assessments.get('injury-history-player'),
    0.125,
  );

  assert.equal(
    assessments.get('combined-health-player'),
    0.5,
  );
});

test('combined poor condition and injury burden produce the highest retirement probability', () => {
  const players = [
    makePlayer('healthy-player', 100, 0),
    makePlayer('poor-condition-player', 0, 0),
    makePlayer('injury-history-player', 100, 1),
    makePlayer('combined-health-player', 0, 1),
  ];

  const result = simulatePlayerLifecycles({
    initialSeason: 10,
    seasons: 1,
    players,
    ageingRules: makeAgeingRules(),
    retirementRules: makeRetirementRules(),
  });

  const probabilities = result.seasonResults.map(
    (assessment) => assessment.retirementProbability,
  );

  assert.equal(
    Math.max(...probabilities),
    0.5,
  );

  assert.equal(
    Math.min(...probabilities),
    0.05,
  );
});

test('health inputs remain unchanged throughout lifecycle simulation', () => {
  const players = [
    makePlayer('healthy-player', 100, 0),
    makePlayer('poor-condition-player', 0, 0.25),
    makePlayer('injury-history-player', 75, 0.8),
  ];

  const result = simulatePlayerLifecycles({
    initialSeason: 10,
    seasons: 3,
    players,
    ageingRules: makeAgeingRules(),
    retirementRules: makeRetirementRules(),
  });

  const finalPlayers = new Map(
    result.finalPlayers.map((player) => [
      player.id,
      player,
    ]),
  );

  for (const original of players) {
    const finalPlayer = finalPlayers.get(original.id);

    assert.ok(finalPlayer);

    assert.equal(
      finalPlayer.physicalCondition,
      original.physicalCondition,
    );

    assert.equal(
      finalPlayer.injuryBurden,
      original.injuryBurden,
    );
  }
});

test('simulation remains deterministic with health inputs', () => {
  const input = {
    initialSeason: 10,
    seasons: 5,
    players: [
      makePlayer('player-a', 100, 0),
      makePlayer('player-b', 40, 0.6),
      makePlayer('player-c', 15, 1),
    ],
    ageingRules: makeAgeingRules(),
    retirementRules: makeRetirementRules(),
  };

  const first = simulatePlayerLifecycles(input);
  const second = simulatePlayerLifecycles(input);

  assert.deepEqual(first, second);
});
