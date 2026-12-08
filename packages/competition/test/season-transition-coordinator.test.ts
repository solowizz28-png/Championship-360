

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  coordinateSeasonTransition,
  SEASON_TRANSITION_STEPS,
  type SeasonTransitionContext,
  type SeasonTransitionOperations,
} from '../src/season-transition-coordinator.ts';

const countryCode = 'NG';

const season: SeasonTransitionContext = {
  seasonId: 'season-2026',
  countryCode,
  seasonNumber: 2026,
  status: 'active',
};

function successfulOperations(
  calls: string[] = [],
): SeasonTransitionOperations {
  return {
    async loadCurrentSeason(inputCountryCode) {
      calls.push(`load:${inputCountryCode}`);
      return season;
    },

    async beginTransition(seasonId) {
      calls.push(`begin:${seasonId}`);
    },

    async runStep(seasonId, step) {
      calls.push(`step:${seasonId}:${step}`);
    },

    async completeTransition(seasonId) {
      calls.push(`complete:${seasonId}`);
    },
  };
}

test('all nine transition steps run in the approved order', async () => {
  const calls: string[] = [];

  const result = await coordinateSeasonTransition(
    countryCode,
    successfulOperations(calls),
  );

  assert.equal(result.status, 'completed');
  assert.equal(result.seasonId, season.seasonId);
  assert.equal(result.countryCode, countryCode);

  assert.deepEqual(
    result.completedSteps,
    [...SEASON_TRANSITION_STEPS],
  );

  assert.deepEqual(calls, [
    'load:NG',
    'begin:season-2026',
    ...SEASON_TRANSITION_STEPS.map(
      (step) => `step:season-2026:${step}`,
    ),
    'complete:season-2026',
  ]);
});

test('invalid country codes are rejected before database operations', async () => {
  const calls: string[] = [];

  await assert.rejects(
    coordinateSeasonTransition(
      'ng',
      successfulOperations(calls),
    ),
    /exactly two uppercase letters/,
  );

  assert.deepEqual(calls, []);
});

test('invalid season context is rejected before transition begins', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.loadCurrentSeason = async () => ({
    ...season,
    seasonNumber: 0,
  });

  await assert.rejects(
    coordinateSeasonTransition(countryCode, operations),
    /context is invalid/,
  );

  assert.deepEqual(calls, []);
});

test('a season already in intermission cannot transition again', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.loadCurrentSeason = async () => ({
    ...season,
    status: 'intermission',
  });

  await assert.rejects(
    coordinateSeasonTransition(countryCode, operations),
    /already completed its transition/,
  );

  assert.deepEqual(calls, []);
});

test('a step failure stops later steps and prevents completion', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.runStep = async (_seasonId, step) => {
    calls.push(step);

    if (step === 'player_lifecycle') {
      throw new Error('Player lifecycle failed');
    }
  };

  await assert.rejects(
    coordinateSeasonTransition(countryCode, operations),
    /Player lifecycle failed/,
  );

  assert.deepEqual(calls, [
    'load:NG',
    'begin:season-2026',
    'finalise_competition',
    'promotion_relegation',
    'player_lifecycle',
  ]);

  assert.equal(
    calls.includes('complete:season-2026'),
    false,
  );
});

test('a failed transition can be retried without applying completed steps twice', async () => {
  const appliedSteps = new Set<string>();
  const attemptedSteps: string[] = [];
  let shouldFail = true;
  let completionCount = 0;

  const operations = successfulOperations();

  operations.runStep = async (_seasonId, step) => {
    attemptedSteps.push(step);

    if (appliedSteps.has(step)) {
      return;
    }

    if (step === 'player_lifecycle' && shouldFail) {
      shouldFail = false;
      throw new Error('Temporary lifecycle failure');
    }

    appliedSteps.add(step);
  };

  operations.completeTransition = async () => {
    completionCount += 1;
  };

  await assert.rejects(
    coordinateSeasonTransition(countryCode, operations),
    /Temporary lifecycle failure/,
  );

  assert.deepEqual(
    [...appliedSteps],
    [
      'finalise_competition',
      'promotion_relegation',
    ],
  );

  const result = await coordinateSeasonTransition(
    countryCode,
    operations,
  );

  assert.equal(result.status, 'completed');
  assert.equal(completionCount, 1);

  assert.deepEqual(
    [...appliedSteps],
    [...SEASON_TRANSITION_STEPS],
  );

  assert.equal(
    attemptedSteps.length,
    SEASON_TRANSITION_STEPS.length + 3,
  );
});

test('a completion failure is not reported as success', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.completeTransition = async () => {
    calls.push('complete');
    throw new Error('Completion verification failed');
  };

  await assert.rejects(
    coordinateSeasonTransition(countryCode, operations),
    /Completion verification failed/,
  );

  assert.equal(
    calls.filter((call) => call === 'complete').length,
    1,
  );
});
