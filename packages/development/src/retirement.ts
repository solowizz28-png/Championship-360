
/**
 * C360 Player Retirement Engine — structural baseline v0.1.
 *
 * Pure deterministic calculation.
 * No database, clock, network, random library or UI dependencies.
 *
 * Retirement probabilities are supplied through an explicit ruleset.
 * Production rates must be calibrated through multi-season simulation
 * before this engine is connected to the season transition.
 */

export type RetirementRoleGroup = 'outfield' | 'gk';

export type RetirementAgeBand = {
  fromAge: number;
  probability: number;
};

export type RetirementConditionBand = {
  minCondition: number;
  multiplier: number;
};

export type RetirementRules = {
  version: string;

  /**
   * Base retirement probability by age.
   * The final band applies to all ages above its fromAge.
   */
  ageBands: readonly RetirementAgeBand[];

  /**
   * One multiplier for each hidden retirement tendency rating,
   * indexed by tendency - 1. Higher tendency should generally
   * produce a higher multiplier.
   */
  tendencyMultipliers: readonly number[];

  roleMultipliers: Record<RetirementRoleGroup, number>;

  /**
   * Optional physical-condition adjustment.
   * The band with the highest minCondition not exceeding the
   * player's condition is used.
   */
  physicalConditionBands: readonly RetirementConditionBand[];

  /**
   * Additional multiplier at an injury burden of 1.
   * Final injury multiplier = 1 + burden * this value.
   */
  injuryBurdenMultiplier: number;
};

export type RetirementPlayer = {
  id: string;
  age: number;
  roleGroup: RetirementRoleGroup;
  retirementTendency: number;

  /**
   * Current physical condition from 0 to 100.
   * Omit when reliable condition data is unavailable.
   */
  physicalCondition?: number;

  /**
   * Normalised injury burden from 0 to 1.
   * This should be derived from the agreed injury-history model.
   * Omit when reliable injury-history data is unavailable.
   */
  injuryBurden?: number;
};

export type RetirementAssessment = {
  playerId: string;
  incomingSeason: number;
  rulesetVersion: string;

  baseProbability: number;
  tendencyMultiplier: number;
  roleMultiplier: number;
  physicalConditionMultiplier: number;
  injuryHistoryMultiplier: number;

  finalProbability: number;
  deterministicRoll: number;
  retires: boolean;
};

function assertFiniteNonNegative(
  value: number,
  label: string,
): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number`);
  }
}

function assertPlayer(player: RetirementPlayer): void {
  if (typeof player.id !== 'string' || !player.id.trim()) {
    throw new Error('player id is required');
  }

  if (
    !Number.isInteger(player.age) ||
    player.age < 15 ||
    player.age > 100
  ) {
    throw new Error('age must be an integer between 15 and 100');
  }

  if (
    player.roleGroup !== 'outfield' &&
    player.roleGroup !== 'gk'
  ) {
    throw new Error('invalid retirement role group');
  }

  if (
    !Number.isInteger(player.retirementTendency) ||
    player.retirementTendency < 1 ||
    player.retirementTendency > 10
  ) {
    throw new Error(
      'retirementTendency must be an integer from 1 to 10',
    );
  }

  if (
    player.physicalCondition !== undefined &&
    (
      !Number.isFinite(player.physicalCondition) ||
      player.physicalCondition < 0 ||
      player.physicalCondition > 100
    )
  ) {
    throw new Error(
      'physicalCondition must be between 0 and 100',
    );
  }

  if (
    player.injuryBurden !== undefined &&
    (
      !Number.isFinite(player.injuryBurden) ||
      player.injuryBurden < 0 ||
      player.injuryBurden > 1
    )
  ) {
    throw new Error('injuryBurden must be between 0 and 1');
  }
}

function assertRules(rules: RetirementRules): void {
  if (
    typeof rules.version !== 'string' ||
    !rules.version.trim()
  ) {
    throw new Error('retirement ruleset version is required');
  }

  if (rules.ageBands.length === 0) {
    throw new Error('at least one retirement age band is required');
  }

  let previousAge = -Infinity;

  for (const band of rules.ageBands) {
    if (
      !Number.isInteger(band.fromAge) ||
      band.fromAge < 15 ||
      band.fromAge > 100 ||
      band.fromAge <= previousAge
    ) {
      throw new Error(
        'retirement age bands must have strictly increasing valid ages',
      );
    }

    if (
      !Number.isFinite(band.probability) ||
      band.probability < 0 ||
      band.probability > 1
    ) {
      throw new Error(
        'retirement probabilities must be between 0 and 1',
      );
    }

    previousAge = band.fromAge;
  }

  if (rules.ageBands[0].fromAge > 15) {
    throw new Error(
      'the first retirement age band must begin at or before age 15',
    );
  }

  if (rules.tendencyMultipliers.length !== 10) {
    throw new Error(
      'exactly ten retirement tendency multipliers are required',
    );
  }

  for (const multiplier of rules.tendencyMultipliers) {
    assertFiniteNonNegative(
      multiplier,
      'retirement tendency multiplier',
    );
  }

  for (const roleGroup of ['outfield', 'gk'] as const) {
    assertFiniteNonNegative(
      rules.roleMultipliers[roleGroup],
      `${roleGroup} role multiplier`,
    );
  }

  if (rules.physicalConditionBands.length === 0) {
    throw new Error(
      'at least one physical-condition band is required',
    );
  }

  let previousCondition = -Infinity;

  for (const band of rules.physicalConditionBands) {
    if (
      !Number.isFinite(band.minCondition) ||
      band.minCondition < 0 ||
      band.minCondition > 100 ||
      band.minCondition <= previousCondition
    ) {
      throw new Error(
        'physical-condition bands must have strictly increasing valid thresholds',
      );
    }

    assertFiniteNonNegative(
      band.multiplier,
      'physical-condition multiplier',
    );

    previousCondition = band.minCondition;
  }

  if (rules.physicalConditionBands[0].minCondition !== 0) {
    throw new Error(
      'the first physical-condition band must begin at zero',
    );
  }

  assertFiniteNonNegative(
    rules.injuryBurdenMultiplier,
    'injuryBurdenMultiplier',
  );
}

function probabilityForAge(
  age: number,
  bands: readonly RetirementAgeBand[],
): number {
  let probability = bands[0].probability;

  for (const band of bands) {
    if (age < band.fromAge) break;
    probability = band.probability;
  }

  return probability;
}

function multiplierForCondition(
  condition: number | undefined,
  bands: readonly RetirementConditionBand[],
): number {
  // Missing condition data means no condition adjustment.
  if (condition === undefined) return 1;

  let multiplier = bands[0].multiplier;

  for (const band of bands) {
    if (condition < band.minCondition) break;
    multiplier = band.multiplier;
  }

  return multiplier;
}

/**
 * Stable 32-bit FNV-1a hash.
 *
 * The player ID, incoming season and ruleset version form the
 * deterministic decision key. The same inputs always produce
 * the same roll, regardless of execution order.
 */
function deterministicRoll(
  playerId: string,
  incomingSeason: number,
  rulesetVersion: string,
): number {
  const key = [
    'C360_RETIREMENT',
    rulesetVersion,
    playerId,
    String(incomingSeason),
  ].join('|');

  let hash = 0x811c9dc5;

  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0) / 0x100000000;
}

/**
 * Assess one player's retirement probability for an incoming season.
 *
 * This function does not retire or mutate the player. It returns
 * an assessment for the season-transition process to act upon.
 *
 * There is no mandatory retirement age. A player can continue
 * beyond any age unless their individual probability roll succeeds.
 */
export function assessRetirement(
  player: RetirementPlayer,
  incomingSeason: number,
  rules: RetirementRules,
): RetirementAssessment {
  assertPlayer(player);
  assertRules(rules);

  if (!Number.isInteger(incomingSeason) || incomingSeason < 1) {
    throw new Error('incomingSeason must be a positive integer');
  }

  const baseProbability = probabilityForAge(
    player.age,
    rules.ageBands,
  );

  const tendencyMultiplier =
    rules.tendencyMultipliers[
      player.retirementTendency - 1
    ];

  const roleMultiplier =
    rules.roleMultipliers[player.roleGroup];

  const physicalConditionMultiplier =
    multiplierForCondition(
      player.physicalCondition,
      rules.physicalConditionBands,
    );

  const injuryHistoryMultiplier =
    player.injuryBurden === undefined
      ? 1
      : 1 +
        player.injuryBurden *
          rules.injuryBurdenMultiplier;

  const finalProbability = Math.min(
    1,
    Math.max(
      0,
      baseProbability *
        tendencyMultiplier *
        roleMultiplier *
        physicalConditionMultiplier *
        injuryHistoryMultiplier,
    ),
  );

  const roll = deterministicRoll(
    player.id,
    incomingSeason,
    rules.version,
  );

  return {
    playerId: player.id,
    incomingSeason,
    rulesetVersion: rules.version,

    baseProbability,
    tendencyMultiplier,
    roleMultiplier,
    physicalConditionMultiplier,
    injuryHistoryMultiplier,

    finalProbability,
    deterministicRoll: roll,
    retires: roll < finalProbability,
  };
}
