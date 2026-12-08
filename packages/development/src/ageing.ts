
// C360 Player Ageing Engine — structural baseline v0.1.
// Pure deterministic calculations; no database, clock, network or UI dependencies.
// Numerical ageing rates are supplied through an explicit ruleset and are not
// finalised until multi-season calibration is complete.

import { skillIndex } from '../../rules/src/calc.ts';
import {
  GK_SKILLS,
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';
import type {
  Position,
  RoleGroup,
  Skills,
} from '../../rules/src/data.ts';

export type SkillFamily = 'physical' | 'technical' | 'mental';

export type AgeingTraits = {
  ageingResilience: number;
};

export type AgeingPlayer = {
  age: number;
  roleGroup: RoleGroup;
  primaryPosition: Position;
  skills: Skills;
  traits: AgeingTraits;
  ageingPressure?: Record<string, number>;
};

export type AgeBandMultiplier = {
  fromAge: number;
  multiplier: number;
};

export type AgeingRules = {
  version: string;
  xpPerSkillPoint: number;
  annualPressure: Record<
    RoleGroup,
    Record<SkillFamily, number>
  >;
  ageBands: readonly AgeBandMultiplier[];
  resilienceMultipliers: readonly number[];
};

export type AgeingSkillChange = {
  skill: string;
  from: number;
  to: number;
  pressureAdded: number;
  trainingXPUsed: number;
  pointsLost: number;
};

export type SeasonalAgeingResult = {
  player: AgeingPlayer;
  skillIndexBefore: number;
  skillIndexAfter: number;
  skillChanges: AgeingSkillChange[];
  trainingXPUsedBySkill: Record<string, number>;
  remainingTrainingXPBySkill: Record<string, number>;
  rulesetVersion: string;
};

export const SKILL_FAMILIES: Record<
  RoleGroup,
  Record<string, SkillFamily>
> = {
  outfield: {
    finishing: 'technical',
    longShots: 'technical',
    heading: 'technical',
    passing: 'technical',
    crossing: 'technical',
    dribbling: 'technical',
    firstTouch: 'technical',
    tackling: 'technical',
    marking: 'technical',
    setPieces: 'technical',

    vision: 'mental',
    decisions: 'mental',
    composure: 'mental',
    positioning: 'mental',
    offTheBall: 'mental',
    anticipation: 'mental',
    workRate: 'mental',
    teamwork: 'mental',

    pace: 'physical',
    acceleration: 'physical',
    stamina: 'physical',
    strength: 'physical',
    agility: 'physical',
    jumping: 'physical',
    balance: 'physical',
  },

  gk: {
    reflexes: 'technical',
    handling: 'technical',
    oneOnOnes: 'technical',
    distribution: 'technical',

    aerialCommand: 'mental',
    positioning: 'mental',
    decisions: 'mental',
    composure: 'mental',
    anticipation: 'mental',

    agility: 'physical',
    jumping: 'physical',
    strength: 'physical',
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function assertRating(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1 || value > 10) {
    throw new Error(`${label} must be an integer from 1 to 10`);
  }
}

function validSkillsFor(roleGroup: RoleGroup): readonly string[] {
  return roleGroup === 'gk' ? GK_SKILLS : OUTFIELD_SKILLS;
}

function assertPlayer(player: AgeingPlayer): void {
  if (
    !Number.isInteger(player.age) ||
    player.age < 15 ||
    player.age > 100
  ) {
    throw new Error('age must be an integer between 15 and 100');
  }

  if ((player.roleGroup === 'gk') !== (player.primaryPosition === 'GK')) {
    throw new Error('roleGroup and primaryPosition do not match');
  }

  assertRating(
    player.traits.ageingResilience,
    'ageingResilience',
  );

  const validSkills = validSkillsFor(player.roleGroup);

  for (const skill of validSkills) {
    const value = player.skills[skill];

    if (!Number.isInteger(value) || value < 1 || value > 10) {
      throw new Error(
        `Skill ${skill} must be an integer from 1 to 10`,
      );
    }
  }

  for (const [skill, pressure] of Object.entries(
    player.ageingPressure ?? {},
  )) {
    if (!validSkills.includes(skill)) {
      throw new Error(`Unknown ageing skill: ${skill}`);
    }

    if (!Number.isFinite(pressure) || pressure < 0) {
      throw new Error(
        `Ageing pressure for ${skill} must be non-negative`,
      );
    }
  }
}

function assertRules(rules: AgeingRules): void {
  if (!rules.version.trim()) {
    throw new Error('Ageing ruleset version is required');
  }

  if (
    !Number.isFinite(rules.xpPerSkillPoint) ||
    rules.xpPerSkillPoint <= 0
  ) {
    throw new Error('xpPerSkillPoint must be greater than zero');
  }

  for (const roleGroup of ['outfield', 'gk'] as const) {
    for (const family of [
      'physical',
      'technical',
      'mental',
    ] as const) {
      const rate = rules.annualPressure[roleGroup][family];

      if (!Number.isFinite(rate) || rate < 0) {
        throw new Error(
          `Invalid annual ageing pressure: ${roleGroup}.${family}`,
        );
      }
    }
  }

  if (rules.ageBands.length === 0) {
    throw new Error('At least one age band is required');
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
        'Age bands must have strictly increasing valid ages',
      );
    }

    if (!Number.isFinite(band.multiplier) || band.multiplier < 0) {
      throw new Error('Age band multipliers must be non-negative');
    }

    previousAge = band.fromAge;
  }

  if (rules.ageBands[0].fromAge > 15) {
    throw new Error('The first age band must begin at or before age 15');
  }

  if (rules.resilienceMultipliers.length !== 10) {
    throw new Error(
      'Exactly ten ageing resilience multipliers are required',
    );
  }

  for (const multiplier of rules.resilienceMultipliers) {
    if (!Number.isFinite(multiplier) || multiplier < 0) {
      throw new Error(
        'Ageing resilience multipliers must be non-negative',
      );
    }
  }
}

export function playerAgeFromSeasons(
  currentSeason: number,
  birthSeason: number,
): number {
  if (!Number.isInteger(currentSeason) || currentSeason < 1) {
    throw new Error('currentSeason must be a positive integer');
  }

  if (!Number.isInteger(birthSeason)) {
    throw new Error('birthSeason must be an integer');
  }

  const age = currentSeason - birthSeason;

  if (age < 15 || age > 100) {
    throw new Error('calculated age must be between 15 and 100');
  }

  return age;
}

function ageMultiplier(
  age: number,
  bands: readonly AgeBandMultiplier[],
): number {
  let multiplier = bands[0].multiplier;

  for (const band of bands) {
    if (age < band.fromAge) break;
    multiplier = band.multiplier;
  }

  return multiplier;
}

export function applySeasonalAgeing(
  player: AgeingPlayer,
  rules: AgeingRules,
  trainingXPBySkill: Record<string, number> = {},
): SeasonalAgeingResult {
  assertPlayer(player);
  assertRules(rules);

  const validSkills = validSkillsFor(player.roleGroup);

  for (const [skill, xp] of Object.entries(trainingXPBySkill)) {
    if (!validSkills.includes(skill)) {
      throw new Error(`Unknown training skill: ${skill}`);
    }

    if (!Number.isFinite(xp) || xp < 0) {
      throw new Error(
        `Training XP for ${skill} must be non-negative`,
      );
    }
  }

  const skills = { ...player.skills };
  const pressure = { ...(player.ageingPressure ?? {}) };

  const trainingXPUsedBySkill: Record<string, number> = {};
  const remainingTrainingXPBySkill: Record<string, number> = {};
  const skillChanges: AgeingSkillChange[] = [];

  const beforeSI = skillIndex(player.primaryPosition, skills);

  const ageFactor = ageMultiplier(player.age, rules.ageBands);
  const resilienceFactor =
    rules.resilienceMultipliers[player.traits.ageingResilience - 1];

  for (const skill of validSkills) {
    const family = SKILL_FAMILIES[player.roleGroup][skill];

    const annualRate =
      rules.annualPressure[player.roleGroup][family];

    const pressureAdded =
      annualRate * ageFactor * resilienceFactor;

    let accumulated =
      (pressure[skill] ?? 0) + pressureAdded;

    const availableXP = trainingXPBySkill[skill] ?? 0;

    // Training first offsets accumulated fractional ageing pressure.
    // Any unused XP remains available to the normal development engine.
    const maximumTrainingOffset =
      accumulated * rules.xpPerSkillPoint;

    const trainingXPUsed = Math.min(
      availableXP,
      maximumTrainingOffset,
    );

    accumulated = Math.max(
      0,
      accumulated - trainingXPUsed / rules.xpPerSkillPoint,
    );

    const remainingXP = availableXP - trainingXPUsed;

    const pointsAvailableToLose = skills[skill] - 1;

    const wholePointsLost = Math.min(
      Math.floor(accumulated + 1e-10),
      pointsAvailableToLose,
    );

    const from = skills[skill];

    skills[skill] -= wholePointsLost;

    // A skill at its minimum cannot deteriorate further.
    // Its obsolete accumulated pressure is cleared.
    if (skills[skill] === 1) {
      accumulated = 0;
    } else {
      accumulated = Math.max(0, accumulated - wholePointsLost);
    }

    pressure[skill] = accumulated;
    trainingXPUsedBySkill[skill] = trainingXPUsed;
    remainingTrainingXPBySkill[skill] = remainingXP;

    if (
      wholePointsLost > 0 ||
      pressureAdded > 0 ||
      trainingXPUsed > 0
    ) {
      skillChanges.push({
        skill,
        from,
        to: skills[skill],
        pressureAdded,
        trainingXPUsed,
        pointsLost: wholePointsLost,
      });
    }
  }

  const updatedPlayer: AgeingPlayer = {
    ...player,
    skills,
    ageingPressure: pressure,
  };

  return {
    player: updatedPlayer,
    skillIndexBefore: beforeSI,
    skillIndexAfter: skillIndex(
      player.primaryPosition,
      skills,
    ),
    skillChanges,
    trainingXPUsedBySkill,
    remainingTrainingXPBySkill,
    rulesetVersion: rules.version,
  };
}
