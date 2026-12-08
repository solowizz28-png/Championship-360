
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  runLifecycleCalibrationExperiment,
  type LifecycleCalibrationExperimentInput,
} from '../src/lifecycle-calibration-experiment.ts';

import {
  createLifecycleCalibrationScenarios,
} from '../src/lifecycle-calibration-scenarios.ts';

function makeInput(
  overrides: Partial<LifecycleCalibrationExperimentInput> = {},
): LifecycleCalibrationExperimentInput {
  return {
    seeds: ['C360-EXPERIMENT-A', 'C360-EXPERIMENT-B'],
    initialSeason: 10,
    seasons: 1,
    scenarios: createLifecycleCalibrationScenarios().slice(0, 2),
    ...overrides,
  };
}

test('runs every scenario across every supplied cohort seed', () => {
  const input = makeInput();
  const result = runLifecycleCalibrationExperiment(input);

  assert.equal(result.cohortsRun, 2);
  assert.equal(result.scenarioSummaries.length, 2);
  assert.equal(result.cohortResults.length, 2);

  for (const cohort of result.cohortResults) {
    assert.equal(cohort.result.scenarios.length, 2);
    assert.equal(cohort.result.totalPlayers, 1760);
    assert.equal(cohort.result.seasonsSimulated, 1);
  }
});

test('uses the same generated cohort for all scenarios within each seed', () => {
  const result = runLifecycleCalibrationExperiment(
    makeInput(),
  );

  for (const cohort of result.cohortResults) {
    const startingPlayerCounts =
      cohort.result.scenarios.map(
        (scenario) => scenario.overall.playersAtStart,
      );

    const startingSkillIndices =
      cohort.result.scenarios.map(
        (scenario) =>
          scenario.overall.averageStartingSkillIndex,
      );

    assert.deepEqual(
      startingPlayerCounts,
      [1760, 1760],
    );

    assert.equal(
      startingSkillIndices[0],
      startingSkillIndices[1],
    );
  }
});

test('reports the correct experiment-level cohort and player totals', () => {
  const result = runLifecycleCalibrationExperiment(
    makeInput(),
  );

  assert.equal(result.initialSeason, 10);
  assert.equal(result.seasonsSimulated, 1);

  assert.deepEqual(
    result.seeds,
    ['C360-EXPERIMENT-A', 'C360-EXPERIMENT-B'],
  );

  assert.equal(result.playersPerCohort, 1760);
  assert.equal(result.totalPlayersAcrossCohorts, 3520);
});

test('aggregates scenario summaries across all cohorts', () => {
  const result = runLifecycleCalibrationExperiment(
    makeInput(),
  );

  assert.equal(result.scenarioSummaries.length, 2);

  for (const summary of result.scenarioSummaries) {
    assert.equal(summary.cohortsRun, 2);
    assert.equal(summary.totalPlayers, 3520);

    assert.equal(
      summary.totalRetiredPlayers,
      result.cohortResults.reduce(
        (total, cohort) => {
          const scenario = cohort.result.scenarios.find(
            (candidate) => candidate.id === summary.id,
          );

          assert.ok(scenario);

          return total + scenario.overall.retiredPlayers;
        },
        0,
      ),
    );

    assert.equal(
      summary.retirementRateByCohort.length,
      2,
    );

    assert.ok(
      summary.retirementRate >= 0 &&
      summary.retirementRate <= 1,
    );
  }
});

test('reports scenario identities and ruleset versions', () => {
  const input = makeInput();
  const result = runLifecycleCalibrationExperiment(input);

  for (let i = 0; i < input.scenarios.length; i++) {
    const expected = input.scenarios[i];
    const actual = result.scenarioSummaries[i];

    assert.equal(actual.id, expected.id);
    assert.equal(actual.label, expected.label);

    assert.equal(
      actual.ageingRulesetVersion,
      expected.ageingRules.version,
    );

    assert.equal(
      actual.retirementRulesetVersion,
      expected.retirementRules.version,
    );
  }
});

test('preserves individual results for every cohort', () => {
  const result = runLifecycleCalibrationExperiment(
    makeInput(),
  );

  assert.deepEqual(
    result.cohortResults.map(
      (cohort) => cohort.seed,
    ),
    ['C360-EXPERIMENT-A', 'C360-EXPERIMENT-B'],
  );

  for (const cohort of result.cohortResults) {
    assert.equal(
      cohort.result.cohortSeed,
      cohort.seed,
    );

    assert.equal(cohort.result.initialSeason, 10);
    assert.equal(cohort.result.seasonsSimulated, 1);
  }
});

test('produces deterministic results for repeated identical experiments', () => {
  const input = makeInput({
    seeds: ['C360-REPEATABILITY-TEST'],
    scenarios: createLifecycleCalibrationScenarios().slice(0, 1),
  });

  const first = runLifecycleCalibrationExperiment(input);
  const second = runLifecycleCalibrationExperiment(input);

  assert.deepEqual(first, second);
});

test('does not mutate the supplied experiment input', () => {
  const input = makeInput();
  const original = structuredClone(input);

  runLifecycleCalibrationExperiment(input);

  assert.deepEqual(input, original);
});

test('rejects an empty seed list', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          seeds: [],
        }),
      ),
    /At least one cohort seed is required/,
  );
});

test('rejects duplicate cohort seeds', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          seeds: ['duplicate', 'duplicate'],
        }),
      ),
    /Duplicate cohort seed/,
  );
});

test('allows string and numeric seeds with the same text representation', () => {
  const result = runLifecycleCalibrationExperiment(
    makeInput({
      seeds: [123, '123'],
      scenarios: createLifecycleCalibrationScenarios().slice(0, 1),
    }),
  );

  assert.equal(result.cohortsRun, 2);
  assert.deepEqual(result.seeds, [123, '123']);
});

test('rejects empty string seeds', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          seeds: ['   '],
        }),
      ),
    /String seeds cannot be empty/,
  );
});

test('rejects non-finite numeric seeds', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          seeds: [Number.NaN],
        }),
      ),
    /Numeric seeds must be finite/,
  );
});

test('rejects invalid initial seasons', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          initialSeason: 0,
        }),
      ),
    /initialSeason must be a positive integer/,
  );
});

test('rejects invalid simulation season counts', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          seasons: 0,
        }),
      ),
    /seasons must be a positive integer/,
  );
});

test('rejects an empty scenario list', () => {
  assert.throws(
    () =>
      runLifecycleCalibrationExperiment(
        makeInput({
          scenarios: [],
        }),
      ),
    /At least one calibration scenario is required/,
  );
});
