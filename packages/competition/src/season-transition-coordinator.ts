
/**
 * C360 Season Transition Coordinator — v0.1.
 *
 * Coordinates the nine approved season-transition steps.
 *
 * Database operations are injected so the coordinator can be
 * tested independently of PostgreSQL.
 *
 * IMPORTANT:
 * Each database operation must be transactional and idempotent.
 * A retry must never repeat a completed transition step.
 */

export const SEASON_TRANSITION_STEPS = [
  'finalise_competition',
  'promotion_relegation',
  'player_lifecycle',
  'review_human_clubs',
  'standardise_returned_clubs',
  'process_dissolved_clubs',
  'create_replacement_clubs',
  'prepare_allocation_pool',
  'generate_next_season_fixtures',
] as const;

export type SeasonTransitionStep =
  (typeof SEASON_TRANSITION_STEPS)[number];

export type SeasonTransitionStatus =
  | 'active'
  | 'transition'
  | 'intermission';

export type SeasonTransitionContext = {
  seasonId: string;
  countryCode: string;
  seasonNumber: number;
  status: SeasonTransitionStatus;
};

export type SeasonTransitionResult = {
  status: 'completed';
  seasonId: string;
  countryCode: string;
  completedSteps: SeasonTransitionStep[];
};

export type SeasonTransitionOperations = {
  /**
   * Loads the current season for the requested country.
   * Must reject if there is no valid current season.
   */
  loadCurrentSeason(
    countryCode: string,
  ): Promise<SeasonTransitionContext>;

  /**
   * Starts or resumes the transition.
   *
   * Must lock the season row and prevent two transition
   * coordinators from processing the same season concurrently.
   *
   * An already-transitioning season may be resumed.
   * An intermission season must not be started again.
   */
  beginTransition(
    seasonId: string,
  ): Promise<void>;

  /**
   * Executes one transition step.
   *
   * The implementation must:
   * - Claim the step safely.
   * - Skip it if already marked DONE.
   * - Apply its changes in the same database transaction.
   * - Mark it DONE only when its changes succeed.
   * - Roll back both the changes and claim on failure.
   *
   * This is especially important for player_lifecycle:
   * ageing and retirement must never be applied twice.
   */
  runStep(
    seasonId: string,
    step: SeasonTransitionStep,
  ): Promise<void>;

  /**
   * Marks the completed season as being in intermission.
   *
   * Must verify that all nine steps are DONE before completing.
   */
  completeTransition(
    seasonId: string,
  ): Promise<void>;
};

/**
 * Coordinates a complete season transition.
 *
 * Steps always run in the approved order.
 * Errors propagate; an incomplete transition is never
 * reported as successful.
 *
 * A later retry resumes from the first unfinished step.
 */
export async function coordinateSeasonTransition(
  countryCode: string,
  operations: SeasonTransitionOperations,
): Promise<SeasonTransitionResult> {
  if (
    typeof countryCode !== 'string' ||
    !/^[A-Z]{2}$/.test(countryCode)
  ) {
    throw new Error(
      'Country code must contain exactly two uppercase letters.',
    );
  }

  const season = await operations.loadCurrentSeason(countryCode);

  if (
    !season.seasonId.trim() ||
    season.countryCode !== countryCode ||
    !Number.isInteger(season.seasonNumber) ||
    season.seasonNumber < 1
  ) {
    throw new Error(
      'The current season context is invalid.',
    );
  }

  if (season.status === 'intermission') {
    throw new Error(
      'This season has already completed its transition.',
    );
  }

  await operations.beginTransition(season.seasonId);

  const completedSteps: SeasonTransitionStep[] = [];

  for (const step of SEASON_TRANSITION_STEPS) {
    await operations.runStep(season.seasonId, step);
    completedSteps.push(step);
  }

  await operations.completeTransition(season.seasonId);

  return {
    status: 'completed',
    seasonId: season.seasonId,
    countryCode: season.countryCode,
    completedSteps,
  };
}
