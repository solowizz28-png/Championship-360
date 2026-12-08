
/**
 * C360 Lifecycle Calibration Scenario Runner — v0.2.
 *
 * Runs multiple candidate ageing and retirement rulesets against
 * the same deterministic calibration cohort.
 *
 * Produces comparable results:
 * - Overall cohort outcomes.
 * - Outcomes by division tier.
 * - Outcomes by starting age band.
 * - Outcomes by primary playing position.
 * - Outcomes for goalkeepers and outfield players.
 * - Outcomes by physical-condition band.
 * - Outcomes by injury-burden band.
 * - Outcomes by combined health profile.
 * - Retirement-age distribution.
 * - Season-by-season retirement totals.
 *
 * This module does not select production rates, modify live players,
 * access the database, or generate its own ruleset assumptions.
 */

import {
  simulatePlayerLifecycles,
  type LifecycleSimulationInput,
  type LifecycleSeasonSummary,
} from './lifecycle-simulation.ts';

import type {
  AgeingRules,
} from './ageing.ts';

import type {
  RetirementRules,
} from './retirement.ts';

import type {
  LifecycleCalibrationCohort,
  LifecycleCalibrationPlayer,
} from './lifecycle-calibration-cohort.ts';

import {
  skillIndex,
} from '../../rules/src/calc.ts';

import type {
  Position,
  RoleGroup,
} from '../../rules/src/data.ts';

export type LifecycleCalibrationScenario = {
  id: string;
  label: string;
  ageingRules: AgeingRules;
  retirementRules: RetirementRules;
};

export type LifecycleCalibrationInput = {
  cohort: LifecycleCalibrationCohort;
  seasons: number;
  scenarios: readonly LifecycleCalibrationScenario[];

  /**
   * Optional annual training XP shared across every scenario.
   * Using the same XP inputs keeps scenario comparisons consistent.
   */
  trainingXPByPlayerSeason?: LifecycleSimulationInput[
    'trainingXPByPlayerSeason'
  ];
};

export type LifecycleCalibrationMetrics = {
  playersAtStart: number;
  activePlayersAtEnd: number;
  retiredPlayers: number;
  retirementRate: number;

  averageStartingSkillIndex: number;
  averageFinalSkillIndex: number;
  averageSkillIndexChange: number;

  averageFinalAge: number;
  averageRetirementAge: number | null;
  medianRetirementAge: number | null;
};

export type LifecycleCalibrationGroup = {
  key: string;
  metrics: LifecycleCalibrationMetrics;
};

export type LifecycleRetirementAgeBand = {
  ageBand: string;
  retirements: number;
};

export type LifecycleCalibrationScenarioResult = {
  id: string;
  label: string;

  ageingRulesetVersion: string;
  retirementRulesetVersion: string;

  seasonsSimulated: number;
  initialSeason: number;
  finalSeason: number;

  overall: LifecycleCalibrationMetrics;

  byTier: LifecycleCalibrationGroup[];
  byStartingAgeBand: LifecycleCalibrationGroup[];
  byPrimaryPosition: LifecycleCalibrationGroup[];
  byRoleGroup: LifecycleCalibrationGroup[];

  byPhysicalConditionBand: LifecycleCalibrationGroup[];
  byInjuryBurdenBand: LifecycleCalibrationGroup[];
  byCombinedHealthProfile: LifecycleCalibrationGroup[];

  retirementAgeDistribution: LifecycleRetirementAgeBand[];
  seasonSummaries: LifecycleSeasonSummary[];
};

export type LifecycleCalibrationResult = {
  cohortSeed: string | number;
  initialSeason: number;
  seasonsSimulated: number;

  totalPlayers: number;
  totalClubs: number;

  scenarios: LifecycleCalibrationScenarioResult[];
};

const AGE_BANDS = [
  { label: '15-19', min: 15, max: 19 },
  { label: '20-24', min: 20, max: 24 },
  { label: '25-29', min: 25, max: 29 },
  { label: '30-34', min: 30, max: 34 },
  { label: '35-39', min: 35, max: 39 },
  { label: '40+', min: 40, max: 100 },
] as const;

function assertInput(input: LifecycleCalibrationInput): void {
  if (!input || typeof input !== 'object') {
    throw new Error('Calibration input is required');
  }

  if (
    !Number.isInteger(input.seasons) ||
    input.seasons < 1
  ) {
    throw new Error('seasons must be a positive integer');
  }

  if (
    !input.cohort ||
    !Array.isArray(input.cohort.players) ||
    input.cohort.players.length === 0
  ) {
    throw new Error('A non-empty calibration cohort is required');
  }

  if (
    !Array.isArray(input.scenarios) ||
    input.scenarios.length === 0
  ) {
    throw new Error('At least one calibration scenario is required');
  }

  const ids = new Set<string>();

  for (const scenario of input.scenarios) {
    if (
      typeof scenario.id !== 'string' ||
      !scenario.id.trim()
    ) {
      throw new Error('Every scenario needs a non-empty id');
    }

    if (
      typeof scenario.label !== 'string' ||
      !scenario.label.trim()
    ) {
      throw new Error(
        `Scenario ${scenario.id} needs a non-empty label`,
      );
    }

    if (ids.has(scenario.id)) {
      throw new Error(`Duplicate scenario id: ${scenario.id}`);
    }

    ids.add(scenario.id);

    if (!scenario.ageingRules || !scenario.retirementRules) {
      throw new Error(
        `Scenario ${scenario.id} needs both ageing and retirement rules`,
      );
    }
  }
}

function ageBandFor(age: number): string {
  const band = AGE_BANDS.find(
    (candidate) => age >= candidate.min && age <= candidate.max,
  );

  if (!band) {
    throw new Error(`No calibration age band for age ${age}`);
  }

  return band.label;
}

function physicalConditionBandFor(
  condition: number | undefined,
): string {
  if (condition === undefined) return 'unspecified';

  if (condition <= 24) return '0-24';
  if (condition <= 49) return '25-49';
  if (condition <= 74) return '50-74';

  return '75-100';
}

function injuryBurdenBandFor(
  burden: number | undefined,
): string {
  if (burden === undefined) return 'unspecified';

  if (burden < 0.25) return '0.000-0.249';
  if (burden < 0.5) return '0.250-0.499';
  if (burden < 0.75) return '0.500-0.749';

  return '0.750-1.000';
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;

  return values.reduce((sum, value) => sum + value, 0) /
    values.length;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle];
  }

  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function metricsFor(
  players: readonly LifecycleCalibrationPlayer[],
  finalPlayersById: Map<
    string,
    ReturnType<typeof simulatePlayerLifecycles>['finalPlayers'][number]
  >,
  retirementAgesById: Map<string, number>,
): LifecycleCalibrationMetrics {
  const finalPlayers = players.map((player) => {
    const finalPlayer = finalPlayersById.get(player.id);

    if (!finalPlayer) {
      throw new Error(
        `Missing final simulation result for player ${player.id}`,
      );
    }

    return {
      startingSI: player.startingSkillIndex,
      finalSI: skillIndex(
        finalPlayer.primaryPosition,
        finalPlayer.skills,
      ),
      finalAge: finalPlayer.age,
      status: finalPlayer.status,
    };
  });

  const retiredPlayers = finalPlayers.filter(
    (player) => player.status === 'retired',
  ).length;

  const retirementAges = players
    .map((player) => retirementAgesById.get(player.id))
    .filter((age): age is number => age !== undefined);

  const startingSkillIndices = finalPlayers.map(
    (player) => player.startingSI,
  );

  const finalSkillIndices = finalPlayers.map(
    (player) => player.finalSI,
  );

  return {
    playersAtStart: players.length,
    activePlayersAtEnd: players.length - retiredPlayers,
    retiredPlayers,
    retirementRate:
      players.length === 0 ? 0 : retiredPlayers / players.length,

    averageStartingSkillIndex:
      average(startingSkillIndices),

    averageFinalSkillIndex:
      average(finalSkillIndices),

    averageSkillIndexChange:
      average(
        finalPlayers.map(
          (player) => player.finalSI - player.startingSI,
        ),
      ),

    averageFinalAge:
      average(finalPlayers.map((player) => player.finalAge)),

    averageRetirementAge:
      retirementAges.length > 0
        ? average(retirementAges)
        : null,

    medianRetirementAge:
      median(retirementAges),
  };
}

function groupedMetrics(
  players: readonly LifecycleCalibrationPlayer[],
  keyFor: (player: LifecycleCalibrationPlayer) => string,
  finalPlayersById: Map<
    string,
    ReturnType<typeof simulatePlayerLifecycles>['finalPlayers'][number]
  >,
  retirementAgesById: Map<string, number>,
): LifecycleCalibrationGroup[] {
  const groups = new Map<
    string,
    LifecycleCalibrationPlayer[]
  >();

  for (const player of players) {
    const key = keyFor(player);
    const group = groups.get(key) ?? [];

    group.push(player);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, {
      numeric: true,
    }))
    .map(([key, groupPlayers]) => ({
      key,
      metrics: metricsFor(
        groupPlayers,
        finalPlayersById,
        retirementAgesById,
      ),
    }));
}

function retirementAgeDistribution(
  retirementAgesById: Map<string, number>,
): LifecycleRetirementAgeBand[] {
  const counts = new Map<string, number>(
    AGE_BANDS.map((band) => [band.label, 0]),
  );

  for (const age of retirementAgesById.values()) {
    const band = ageBandFor(age);
    counts.set(band, (counts.get(band) ?? 0) + 1);
  }

  return AGE_BANDS.map((band) => ({
    ageBand: band.label,
    retirements: counts.get(band.label) ?? 0,
  }));
}

function runScenario(
  cohort: LifecycleCalibrationCohort,
  seasons: number,
  scenario: LifecycleCalibrationScenario,
  trainingXPByPlayerSeason: LifecycleCalibrationInput[
    'trainingXPByPlayerSeason'
  ],
): LifecycleCalibrationScenarioResult {
  const simulation = simulatePlayerLifecycles({
    initialSeason: cohort.initialSeason,
    seasons,
    players: cohort.players,
    ageingRules: scenario.ageingRules,
    retirementRules: scenario.retirementRules,
    trainingXPByPlayerSeason,
  });

  const finalPlayersById = new Map(
    simulation.finalPlayers.map((player) => [
      player.id,
      player,
    ]),
  );

  const retirementAgesById = new Map<string, number>();

  for (const result of simulation.seasonResults) {
    if (result.retired) {
      retirementAgesById.set(result.playerId, result.age);
    }
  }

  const players = cohort.players;

  return {
    id: scenario.id,
    label: scenario.label,

    ageingRulesetVersion: scenario.ageingRules.version,
    retirementRulesetVersion: scenario.retirementRules.version,

    seasonsSimulated: simulation.seasonsSimulated,
    initialSeason: simulation.initialSeason,
    finalSeason: simulation.finalSeason,

    overall: metricsFor(
      players,
      finalPlayersById,
      retirementAgesById,
    ),

    byTier: groupedMetrics(
      players,
      (player) => String(player.tier),
      finalPlayersById,
      retirementAgesById,
    ),

    byStartingAgeBand: groupedMetrics(
      players,
      (player) => ageBandFor(player.age),
      finalPlayersById,
      retirementAgesById,
    ),

    byPrimaryPosition: groupedMetrics(
      players,
      (player) => player.primaryPosition,
      finalPlayersById,
      retirementAgesById,
    ),

    byRoleGroup: groupedMetrics(
      players,
      (player) => player.roleGroup,
      finalPlayersById,
      retirementAgesById,
    ),

    byPhysicalConditionBand: groupedMetrics(
      players,
      (player) => physicalConditionBandFor(
        player.physicalCondition,
      ),
      finalPlayersById,
      retirementAgesById,
    ),

    byInjuryBurdenBand: groupedMetrics(
      players,
      (player) => injuryBurdenBandFor(
        player.injuryBurden,
      ),
      finalPlayersById,
      retirementAgesById,
    ),

    byCombinedHealthProfile: groupedMetrics(
      players,
      (player) =>
        `condition:${physicalConditionBandFor(player.physicalCondition)}` +
        `|injury:${injuryBurdenBandFor(player.injuryBurden)}`,
      finalPlayersById,
      retirementAgesById,
    ),

    retirementAgeDistribution:
      retirementAgeDistribution(retirementAgesById),

    seasonSummaries: simulation.seasonSummaries,
  };
}

/**
 * Run every supplied candidate ruleset against the same cohort.
 *
 * Each scenario starts from the original cohort, not the previous
 * scenario's final state. This prevents one scenario from affecting
 * another and makes the results directly comparable.
 */
export function runLifecycleCalibration(
  input: LifecycleCalibrationInput,
): LifecycleCalibrationResult {
  assertInput(input);

  const scenarios = input.scenarios.map((scenario) =>
    runScenario(
      input.cohort,
      input.seasons,
      scenario,
      input.trainingXPByPlayerSeason,
    ),
  );

  return {
    cohortSeed: input.cohort.seed,
    initialSeason: input.cohort.initialSeason,
    seasonsSimulated: input.seasons,

    totalPlayers: input.cohort.totalPlayers,
    totalClubs: input.cohort.totalClubs,

    scenarios,
  };
}
