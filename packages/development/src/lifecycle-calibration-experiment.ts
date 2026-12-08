
/**
 * C360 Lifecycle Calibration Experiment Runner — v0.1.
 *
 * Repeats the lifecycle calibration across multiple independently
 * generated deterministic cohorts.
 *
 * Every candidate scenario receives the same cohort for a given seed.
 * This keeps comparisons fair while allowing results to be checked
 * across different generated populations.
 *
 * This module is calibration-only. It does not select production
 * rates, modify live players or access the database.
 */

import {
  generateLifecycleCalibrationCohort,
} from './lifecycle-calibration-cohort.ts';

import {
  runLifecycleCalibration,
  type LifecycleCalibrationInput,
  type LifecycleCalibrationMetrics,
  type LifecycleCalibrationScenario,
  type LifecycleCalibrationResult,
} from './lifecycle-calibration.ts';

export type LifecycleCalibrationExperimentInput = {
  seeds: readonly (string | number)[];
  initialSeason: number;
  seasons: number;
  scenarios: readonly LifecycleCalibrationScenario[];

  trainingXPByPlayerSeason?: LifecycleCalibrationInput[
    'trainingXPByPlayerSeason'
  ];
};

export type LifecycleCalibrationExperimentScenarioSummary = {
  id: string;
  label: string;

  ageingRulesetVersion: string;
  retirementRulesetVersion: string;

  cohortsRun: number;
  totalPlayers: number;
  totalRetiredPlayers: number;
  retirementRate: number;

  meanAverageStartingSkillIndex: number;
  meanAverageFinalSkillIndex: number;
  meanAverageSkillIndexChange: number;
  meanAverageFinalAge: number;

  averageRetirementAge: number | null;

  retirementRateByCohort: Array<{
    seed: string | number;
    retirementRate: number;
  }>;
};

export type LifecycleCalibrationExperimentResult = {
  initialSeason: number;
  seasonsSimulated: number;

  seeds: Array<string | number>;
  cohortsRun: number;

  playersPerCohort: number;
  totalPlayersAcrossCohorts: number;

  scenarioSummaries:
    LifecycleCalibrationExperimentScenarioSummary[];

  cohortResults: Array<{
    seed: string | number;
    result: LifecycleCalibrationResult;
  }>;
};

function assertInput(
  input: LifecycleCalibrationExperimentInput,
): void {
  if (!input || typeof input !== 'object') {
    throw new Error('Experiment input is required');
  }

  if (
    !Array.isArray(input.seeds) ||
    input.seeds.length === 0
  ) {
    throw new Error('At least one cohort seed is required');
  }

  const seenSeeds = new Set<string>();

  for (const seed of input.seeds) {
    if (
      typeof seed !== 'string' &&
      typeof seed !== 'number'
    ) {
      throw new Error('Every seed must be a string or number');
    }

    if (
      typeof seed === 'string' &&
      !seed.trim()
    ) {
      throw new Error('String seeds cannot be empty');
    }

    if (
      typeof seed === 'number' &&
      !Number.isFinite(seed)
    ) {
      throw new Error('Numeric seeds must be finite');
    }

    const key = `${typeof seed}:${String(seed)}`;

    if (seenSeeds.has(key)) {
      throw new Error(`Duplicate cohort seed: ${String(seed)}`);
    }

    seenSeeds.add(key);
  }

  if (
    !Number.isInteger(input.initialSeason) ||
    input.initialSeason < 1
  ) {
    throw new Error('initialSeason must be a positive integer');
  }

  if (
    !Number.isInteger(input.seasons) ||
    input.seasons < 1
  ) {
    throw new Error('seasons must be a positive integer');
  }

  if (
    !Array.isArray(input.scenarios) ||
    input.scenarios.length === 0
  ) {
    throw new Error('At least one calibration scenario is required');
  }
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;

  return values.reduce(
    (total, value) => total + value,
    0,
  ) / values.length;
}

function summariseScenario(
  scenario: LifecycleCalibrationScenario,
  results: readonly {
    seed: string | number;
    metrics: LifecycleCalibrationMetrics;
  }[],
): LifecycleCalibrationExperimentScenarioSummary {
  const totalPlayers = results.reduce(
    (total, result) =>
      total + result.metrics.playersAtStart,
    0,
  );

  const totalRetiredPlayers = results.reduce(
    (total, result) =>
      total + result.metrics.retiredPlayers,
    0,
  );

  const retirementAgeResults = results.filter(
    (result) => result.metrics.averageRetirementAge !== null,
  );

  const retirementAgePlayerCount = retirementAgeResults.reduce(
    (total, result) =>
      total + result.metrics.retiredPlayers,
    0,
  );

  const averageRetirementAge =
    retirementAgePlayerCount === 0
      ? null
      : retirementAgeResults.reduce(
          (total, result) =>
            total +
            (result.metrics.averageRetirementAge ?? 0) *
              result.metrics.retiredPlayers,
          0,
        ) / retirementAgePlayerCount;

  return {
    id: scenario.id,
    label: scenario.label,

    ageingRulesetVersion: scenario.ageingRules.version,
    retirementRulesetVersion: scenario.retirementRules.version,

    cohortsRun: results.length,
    totalPlayers,
    totalRetiredPlayers,

    retirementRate:
      totalPlayers === 0
        ? 0
        : totalRetiredPlayers / totalPlayers,

    meanAverageStartingSkillIndex: mean(
      results.map(
        (result) =>
          result.metrics.averageStartingSkillIndex,
      ),
    ),

    meanAverageFinalSkillIndex: mean(
      results.map(
        (result) =>
          result.metrics.averageFinalSkillIndex,
      ),
    ),

    meanAverageSkillIndexChange: mean(
      results.map(
        (result) =>
          result.metrics.averageSkillIndexChange,
      ),
    ),

    meanAverageFinalAge: mean(
      results.map(
        (result) =>
          result.metrics.averageFinalAge,
      ),
    ),

    averageRetirementAge,

    retirementRateByCohort: results.map((result) => ({
      seed: result.seed,
      retirementRate: result.metrics.retirementRate,
    })),
  };
}

/**
 * Run the supplied candidate scenarios across multiple deterministic
 * cohorts and aggregate their overall results.
 *
 * Each scenario is tested against every cohort. Scenarios do not share
 * mutated player state, and every cohort begins from its own generated
 * starting population.
 */
export function runLifecycleCalibrationExperiment(
  input: LifecycleCalibrationExperimentInput,
): LifecycleCalibrationExperimentResult {
  assertInput(input);

  const cohortResults: LifecycleCalibrationExperimentResult[
    'cohortResults'
  ] = [];

  for (const seed of input.seeds) {
    const cohort = generateLifecycleCalibrationCohort({
      seed,
      initialSeason: input.initialSeason,
    });

    const result = runLifecycleCalibration({
      cohort,
      seasons: input.seasons,
      scenarios: input.scenarios,
      trainingXPByPlayerSeason: input.trainingXPByPlayerSeason,
    });

    cohortResults.push({
      seed,
      result,
    });
  }

  const scenarioSummaries = input.scenarios.map(
    (scenario) => {
      const results = cohortResults.map((cohortResult) => {
        const scenarioResult =
          cohortResult.result.scenarios.find(
            (candidate) => candidate.id === scenario.id,
          );

        if (!scenarioResult) {
          throw new Error(
            `Missing scenario result: ${scenario.id}`,
          );
        }

        return {
          seed: cohortResult.seed,
          metrics: scenarioResult.overall,
        };
      });

      return summariseScenario(scenario, results);
    },
  );

  const playersPerCohort =
    cohortResults[0].result.totalPlayers;

  return {
    initialSeason: input.initialSeason,
    seasonsSimulated: input.seasons,

    seeds: [...input.seeds],
    cohortsRun: cohortResults.length,

    playersPerCohort,
    totalPlayersAcrossCohorts:
      playersPerCohort * cohortResults.length,

    scenarioSummaries,
    cohortResults,
  };
}
