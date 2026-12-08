
/**
 * C360 Lifecycle Calibration Experiment — v0.2.
 *
 * Runs all nine provisional ageing/retirement combinations
 * across five deterministic player cohorts for twenty seasons.
 *
 * Usage:
 *   node scripts/run-lifecycle-calibration.ts
 *
 * Output:
 *   JSON report written to standard output.
 *
 * This is a research experiment only. It does not select
 * production rules or modify live game data.
 */

import {
  runLifecycleCalibrationExperiment,
} from '../packages/development/src/lifecycle-calibration-experiment.ts';

import {
  createLifecycleCalibrationScenarios,
} from '../packages/development/src/lifecycle-calibration-scenarios.ts';

const SEEDS = [
  'C360-LIFECYCLE-COHORT-001',
  'C360-LIFECYCLE-COHORT-002',
  'C360-LIFECYCLE-COHORT-003',
  'C360-LIFECYCLE-COHORT-004',
  'C360-LIFECYCLE-COHORT-005',
] as const;

const INITIAL_SEASON = 1;
const SEASONS_TO_SIMULATE = 20;

const scenarios = createLifecycleCalibrationScenarios();

const result = runLifecycleCalibrationExperiment({
  seeds: SEEDS,
  initialSeason: INITIAL_SEASON,
  seasons: SEASONS_TO_SIMULATE,
  scenarios,
});

const report = {
  experiment: 'C360 Player Lifecycle Calibration',
  reportVersion: 'v0.2',

  classification: 'experimental-not-production-rules',

  configuration: {
    initialSeason: INITIAL_SEASON,
    seasonsSimulated: SEASONS_TO_SIMULATE,

    cohortSeeds: [...SEEDS],
    cohortsRun: result.cohortsRun,

    playersPerCohort: result.playersPerCohort,
    totalStartingPlayers:
      result.totalPlayersAcrossCohorts,

    candidateScenarios:
      result.scenarioSummaries.length,
  },

  scenarioSummaries: result.scenarioSummaries,

  cohortResults: result.cohortResults.map((cohort) => ({
    seed: cohort.seed,

    totalPlayers: cohort.result.totalPlayers,
    totalClubs: cohort.result.totalClubs,

    scenarios: cohort.result.scenarios.map((scenario) => ({
      id: scenario.id,
      label: scenario.label,

      ageingRulesetVersion:
        scenario.ageingRulesetVersion,

      retirementRulesetVersion:
        scenario.retirementRulesetVersion,

      overall: scenario.overall,

      byTier: scenario.byTier,
      byStartingAgeBand: scenario.byStartingAgeBand,
      byPrimaryPosition: scenario.byPrimaryPosition,
      byRoleGroup: scenario.byRoleGroup,

      byPhysicalConditionBand:
        scenario.byPhysicalConditionBand,

      byInjuryBurdenBand:
        scenario.byInjuryBurdenBand,

      byCombinedHealthProfile:
        scenario.byCombinedHealthProfile,

      retirementAgeDistribution:
        scenario.retirementAgeDistribution,

      seasonSummaries: scenario.seasonSummaries,
    })),
  })),
};

process.stdout.write(
  `${JSON.stringify(report, null, 2)}\n`,
);
