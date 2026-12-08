/**
 * C360 Lifecycle Calibration Cohort Generator — v0.2.
 *
 * Creates a deterministic player cohort for multi-season
 * ageing and retirement calibration.
 *
 * Uses the existing world-generation group generator so that
 * club strength, player ages, positions and skills follow the
 * same generation rules as the game world.
 *
 * Hidden lifecycle traits and synthetic health inputs are
 * generated independently, using deterministic random streams.
 *
 * Physical condition and injury burden are broad calibration
 * test inputs. They are not claims about the real distribution
 * of fitness or injury history in the finished game.
 *
 * This module is calibration-only. It does not modify live
 * world generation, database records or production rules.
 */

import {
  generateGroup,
} from '../../worldgen/src/group.ts';

import {
  DEFAULT_CONFIG,
} from '../../worldgen/src/config.ts';

import {
  rngFor,
} from '../../worldgen/src/prng.ts';

import {
  SAMPLE_DATA,
} from '../../worldgen/src/data/sample.ts';

import {
  skillIndex,
} from '../../rules/src/calc.ts';

import type {
  LifecycleSimulationPlayer,
} from './lifecycle-simulation.ts';

export type LifecycleCalibrationTier = 1 | 2 | 3 | 4;

export type LifecycleCalibrationPlayer =
  LifecycleSimulationPlayer & {
    tier: LifecycleCalibrationTier;
    clubKey: string;
    startingSkillIndex: number;

    physicalCondition: number;
    injuryBurden: number;
  };

export type LifecycleCalibrationInput = {
  seed: string | number;
  initialSeason?: number;
};

export type LifecycleCalibrationCohort = {
  seed: string | number;
  initialSeason: number;

  clubsPerTier: number;
  playersPerClub: number;
  totalClubs: number;
  totalPlayers: number;

  clubsByTier: Record<LifecycleCalibrationTier, number>;
  playersByTier: Record<LifecycleCalibrationTier, number>;

  players: LifecycleCalibrationPlayer[];
};

const TIERS: readonly LifecycleCalibrationTier[] = [
  1,
  2,
  3,
  4,
];

const CLUBS_PER_TIER = 20;
const PLAYERS_PER_CLUB = 22;

function assertInput(
  input: LifecycleCalibrationInput,
): void {
  if (
    typeof input.seed !== 'string' &&
    typeof input.seed !== 'number'
  ) {
    throw new Error('A string or numeric calibration seed is required');
  }

  if (
    typeof input.seed === 'string' &&
    input.seed.trim().length === 0
  ) {
    throw new Error('Calibration seed cannot be empty');
  }

  if (
    typeof input.seed === 'number' &&
    !Number.isFinite(input.seed)
  ) {
    throw new Error('Numeric calibration seed must be finite');
  }

  const initialSeason = input.initialSeason ?? 1;

  if (
    !Number.isInteger(initialSeason) ||
    initialSeason < 1
  ) {
    throw new Error('initialSeason must be a positive integer');
  }
}

/**
 * Generate one complete calibration cohort.
 *
 * Each tier receives one 20-club group.
 * Each club receives the existing 22-player squad template.
 *
 * Lifecycle traits are generated independently:
 * - ageing resilience: 1–10
 * - retirement tendency: 1–10
 *
 * Synthetic health inputs are also generated independently:
 * - physical condition: 0–100
 * - injury burden: 0–1
 *
 * The health inputs deliberately cover the full supported
 * ranges for sensitivity testing. They are not production
 * population assumptions.
 *
 * Repeating the same seed and initial season produces
 * exactly the same cohort.
 */
export function generateLifecycleCalibrationCohort(
  input: LifecycleCalibrationInput,
): LifecycleCalibrationCohort {
  assertInput(input);

  const initialSeason = input.initialSeason ?? 1;

  const players: LifecycleCalibrationPlayer[] = [];

  const clubsByTier: Record<LifecycleCalibrationTier, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  };

  const playersByTier: Record<LifecycleCalibrationTier, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  };

  for (const tier of TIERS) {
    const group = generateGroup(
      SAMPLE_DATA,
      {
        seed: input.seed,
        tier,
        groupNumber: 1,
        startSeason: initialSeason,
        allowUnreviewed: true,
      },
      DEFAULT_CONFIG,
    );

    clubsByTier[tier] = group.clubs.length;

    for (const generated of group.players) {
      const ageingResilienceRng = rngFor(
        input.seed,
        'lifecycle-trait',
        'ageing-resilience',
        generated.key,
      );

      const retirementTendencyRng = rngFor(
        input.seed,
        'lifecycle-trait',
        'retirement-tendency',
        generated.key,
      );

      const physicalConditionRng = rngFor(
        input.seed,
        'lifecycle-health',
        'physical-condition',
        generated.key,
      );

      const injuryBurdenRng = rngFor(
        input.seed,
        'lifecycle-health',
        'injury-burden',
        generated.key,
      );

      const age = initialSeason - generated.birthSeason;

      const player: LifecycleCalibrationPlayer = {
        id: generated.key,
        age,
        roleGroup: generated.roleGroup,
        primaryPosition: generated.primary,
        skills: { ...generated.skills },

        ageingResilience: ageingResilienceRng.int(1, 10),
        retirementTendency: retirementTendencyRng.int(1, 10),

        physicalCondition: physicalConditionRng.int(0, 100),

        injuryBurden:
          injuryBurdenRng.int(0, 1000) / 1000,

        tier,
        clubKey: generated.clubKey,
        startingSkillIndex: skillIndex(
          generated.primary,
          generated.skills,
        ),
      };

      players.push(player);
      playersByTier[tier]++;
    }
  }

  const totalClubs = TIERS.reduce(
    (total, tier) => total + clubsByTier[tier],
    0,
  );

  return {
    seed: input.seed,
    initialSeason,

    clubsPerTier: CLUBS_PER_TIER,
    playersPerClub: PLAYERS_PER_CLUB,
    totalClubs,
    totalPlayers: players.length,

    clubsByTier,
    playersByTier,

    players,
  };
}
