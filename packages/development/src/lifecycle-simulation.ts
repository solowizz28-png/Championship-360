
/**
 * C360 Multi-Season Player Lifecycle Simulation — baseline v0.1.
 *
 * Deterministic calibration harness for seasonal ageing and retirement.
 *
 * This module:
 * - Simulates players across consecutive season transitions.
 * - Applies ageing before retirement assessment.
 * - Uses the existing deterministic retirement roll.
 * - Accepts annual training XP as an explicit simulation input.
 * - Preserves fractional ageing pressure between seasons.
 * - Records season-by-season and final player outcomes.
 *
 * It does not:
 * - Access the database, clock, network or UI.
 * - Generate or mutate live game-world players.
 * - Choose production ageing or retirement rates.
 * - Simulate weekly training. Annual training XP is supplied as input
 *   until the development/ageing XP sequence is formally integrated.
 */

import {
  applySeasonalAgeing,
  type AgeingRules,
} from './ageing.ts';

import {
  assessRetirement,
  type RetirementRules,
} from './retirement.ts';

import type {
  Position,
  RoleGroup,
  Skills,
} from '../../rules/src/data.ts';

export type LifecycleSimulationPlayer = {
  id: string;
  age: number;
  roleGroup: RoleGroup;
  primaryPosition: Position;
  skills: Skills;

  ageingResilience: number;
  retirementTendency: number;

  ageingPressure?: Record<string, number>;

  physicalCondition?: number;
  injuryBurden?: number;
};

export type LifecycleSimulationInput = {
  initialSeason: number;
  seasons: number;
  players: readonly LifecycleSimulationPlayer[];

  ageingRules: AgeingRules;
  retirementRules: RetirementRules;

  /**
   * Optional annual training XP supplied per player and season.
   *
   * Shape:
   * {
   *   "player-id": {
   *     "12": {
   *       "pace": 20,
   *       "finishing": 10
   *     }
   *   }
   * }
   *
   * The XP is used to offset ageing pressure first.
   * Any remainder is reported for later development-engine use.
   */
  trainingXPByPlayerSeason?: Record<
    string,
    Record<string, Record<string, number>>
  >;
};

export type LifecycleSeasonResult = {
  playerId: string;
  season: number;
  age: number;

  skillIndexBefore: number;
  skillIndexAfter: number;

  skillChanges: Array<{
    skill: string;
    from: number;
    to: number;
    pointsLost: number;
    pressureAdded: number;
    trainingXPUsed: number;
  }>;

  trainingXPUsedBySkill: Record<string, number>;
  remainingTrainingXPBySkill: Record<string, number>;

  retirementProbability: number;
  retirementRoll: number;
  retired: boolean;
};

export type LifecycleFinalPlayer = {
  id: string;
  age: number;
  roleGroup: RoleGroup;
  primaryPosition: Position;
  skills: Skills;

  ageingResilience: number;
  retirementTendency: number;

  ageingPressure: Record<string, number>;

  physicalCondition?: number;
  injuryBurden?: number;

  status: 'active' | 'retired';
};

export type LifecycleSeasonSummary = {
  season: number;
  activeAtStart: number;
  retiredThisSeason: number;
  activeAtEnd: number;
};

export type LifecycleSimulationResult = {
  initialSeason: number;
  finalSeason: number;
  seasonsSimulated: number;

  seasonResults: LifecycleSeasonResult[];
  seasonSummaries: LifecycleSeasonSummary[];

  finalPlayers: LifecycleFinalPlayer[];

  totalPlayers: number;
  totalRetirements: number;
  activePlayersAtEnd: number;
  retiredPlayersAtEnd: number;
};

function assertSimulationInput(
  input: LifecycleSimulationInput,
): void {
  if (
    !Number.isInteger(input.initialSeason) ||
    input.initialSeason < 1
  ) {
    throw new Error(
      'initialSeason must be a positive integer',
    );
  }

  if (
    !Number.isInteger(input.seasons) ||
    input.seasons < 1
  ) {
    throw new Error(
      'seasons must be a positive integer',
    );
  }

  if (!Array.isArray(input.players)) {
    throw new Error('players must be an array');
  }

  const ids = new Set<string>();

  for (const player of input.players) {
    if (
      typeof player.id !== 'string' ||
      !player.id.trim()
    ) {
      throw new Error('every simulated player needs an id');
    }

    if (ids.has(player.id)) {
      throw new Error(
        `duplicate simulated player id: ${player.id}`,
      );
    }

    ids.add(player.id);

    if (
      !Number.isInteger(player.age) ||
      player.age < 15 ||
      player.age > 100
    ) {
      throw new Error(
        `invalid starting age for player ${player.id}`,
      );
    }

    if (
      !Number.isInteger(player.ageingResilience) ||
      player.ageingResilience < 1 ||
      player.ageingResilience > 10
    ) {
      throw new Error(
        `invalid ageing resilience for player ${player.id}`,
      );
    }

    if (
      !Number.isInteger(player.retirementTendency) ||
      player.retirementTendency < 1 ||
      player.retirementTendency > 10
    ) {
      throw new Error(
        `invalid retirement tendency for player ${player.id}`,
      );
    }
  }
}

function trainingXPFor(
  input: LifecycleSimulationInput,
  playerId: string,
  season: number,
): Record<string, number> {
  return (
    input.trainingXPByPlayerSeason?.[playerId]?.[
      String(season)
    ] ?? {}
  );
}

/**
 * Run a deterministic multi-season lifecycle simulation.
 *
 * Each season transition:
 * 1. Derives the incoming player age.
 * 2. Applies seasonal ageing and training offsets.
 * 3. Recalculates Skill Index through the ageing engine.
 * 4. Assesses retirement using the incoming age.
 * 5. Marks successful retirement assessments.
 * 6. Carries surviving players into the next season.
 *
 * Retired players remain in the final results but are not
 * processed in subsequent seasons.
 */
export function simulatePlayerLifecycles(
  input: LifecycleSimulationInput,
): LifecycleSimulationResult {
  assertSimulationInput(input);

  let currentPlayers: LifecycleFinalPlayer[] =
    input.players.map((player) => ({
      ...player,
      skills: { ...player.skills },
      ageingPressure: {
        ...(player.ageingPressure ?? {}),
      },
      status: 'active',
    }));

  const seasonResults: LifecycleSeasonResult[] = [];
  const seasonSummaries: LifecycleSeasonSummary[] = [];

  for (
    let offset = 1;
    offset <= input.seasons;
    offset++
  ) {
    const season = input.initialSeason + offset;
    const activeAtStart = currentPlayers.filter(
      (player) => player.status === 'active',
    ).length;

    let retiredThisSeason = 0;

    const nextPlayers: LifecycleFinalPlayer[] = [];

    for (const player of currentPlayers) {
      if (player.status === 'retired') {
        nextPlayers.push(player);
        continue;
      }

      const incomingAge = player.age + 1;

      const ageingResult = applySeasonalAgeing(
        {
          age: incomingAge,
          roleGroup: player.roleGroup,
          primaryPosition: player.primaryPosition,
          skills: player.skills,
          traits: {
            ageingResilience: player.ageingResilience,
          },
          ageingPressure: player.ageingPressure,
        },
        input.ageingRules,
        trainingXPFor(input, player.id, season),
      );

      const retirementResult = assessRetirement(
        {
          id: player.id,
          age: incomingAge,
          roleGroup: player.roleGroup,
          retirementTendency: player.retirementTendency,
          physicalCondition: player.physicalCondition,
          injuryBurden: player.injuryBurden,
        },
        season,
        input.retirementRules,
      );

      const retired = retirementResult.retires;

      if (retired) {
        retiredThisSeason++;
      }

      seasonResults.push({
        playerId: player.id,
        season,
        age: incomingAge,

        skillIndexBefore:
          ageingResult.skillIndexBefore,
        skillIndexAfter:
          ageingResult.skillIndexAfter,

        skillChanges: ageingResult.skillChanges,

        trainingXPUsedBySkill:
          ageingResult.trainingXPUsedBySkill,

        remainingTrainingXPBySkill:
          ageingResult.remainingTrainingXPBySkill,

        retirementProbability:
          retirementResult.finalProbability,

        retirementRoll:
          retirementResult.deterministicRoll,

        retired,
      });

      nextPlayers.push({
        ...player,
        age: incomingAge,
        skills: {
          ...ageingResult.player.skills,
        },
        ageingPressure: {
          ...(ageingResult.player.ageingPressure ?? {}),
        },
        status: retired ? 'retired' : 'active',
      });
    }

    currentPlayers = nextPlayers;

    seasonSummaries.push({
      season,
      activeAtStart,
      retiredThisSeason,
      activeAtEnd: currentPlayers.filter(
        (player) => player.status === 'active',
      ).length,
    });
  }

  const retiredPlayersAtEnd = currentPlayers.filter(
    (player) => player.status === 'retired',
  ).length;

  const activePlayersAtEnd = currentPlayers.filter(
    (player) => player.status === 'active',
  ).length;

  return {
    initialSeason: input.initialSeason,
    finalSeason: input.initialSeason + input.seasons,
    seasonsSimulated: input.seasons,

    seasonResults,
    seasonSummaries,

    finalPlayers: currentPlayers,

    totalPlayers: currentPlayers.length,
    totalRetirements: retiredPlayersAtEnd,
    activePlayersAtEnd,
    retiredPlayersAtEnd,
  };
}
