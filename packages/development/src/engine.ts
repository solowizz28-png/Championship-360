
// C360 Player Development Engine — numerical baseline v0.2.
// Pure deterministic calculations; no database, clock, network or UI dependencies.

import { GK_SKILLS, OUTFIELD_SKILLS, SKILL_MAX } from '../../rules/src/data.ts';
import { skillIndex, weightOf } from '../../rules/src/calc.ts';
import type { Position, RoleGroup, Skills } from '../../rules/src/data.ts';

export type BloomProfile = 'early' | 'mid' | 'late';

export type OutfieldDrill =
  | 'finishing' | 'longShooting' | 'passing' | 'ballControl' | 'crossing'
  | 'defending' | 'heading' | 'setPieces' | 'speed' | 'strength'
  | 'endurance' | 'agility' | 'decisionMaking' | 'positioning' | 'vision'
  | 'composure' | 'teamPlay';

export type DevelopmentTraits = {
  naturalFitness: number;
  injuryProneness: number;
  professionalism: number;
};

export type DevelopmentPlayer = {
  age: number;
  roleGroup: RoleGroup;
  primaryPosition: Position;
  skills: Skills;
  potentialSI: number;
  bloomProfile: BloomProfile;
  traits: DevelopmentTraits;
  fitness: number;
  fatigue: number;
  xpBank?: Record<string, number>;
};

export interface RandomSource {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

export type DailyLoad = {
  trainingUnits: number;
  matchMinutes: number;
  matchIntensity: number;
};

export type DailyConditionResult = {
  fitness: number;
  fatigue: number;
  injuryProbability: number;
  injuredToday: boolean;
};

export type WeeklyDevelopmentResult = {
  player: DevelopmentPlayer;
  workload: number;
  xpEarned: number;
  xpBySkill: Record<string, number>;
  skillChanges: Array<{ skill: string; from: number; to: number }>;
  extraordinaryBloom: boolean;
  bloomBonusXP: number;
  report: {
    age: number;
    workload: number;
    xpEarned: number;
    skillChanges: Array<{ skill: string; from: number; to: number }>;
    extraordinaryBloom: boolean;
  };
};

const DRILL_WORKLOAD = 25;
const NORMAL_CAPACITY = 100;
const MAX_WORKLOAD = 150;
const XP_PER_SKILL_POINT = 100;

export const BLOOM_CHANCE_PER_ELIGIBLE_WEEK = 0.0025;

// Approved v0.2 outfield drill targets.
// Each drill distributes 100% of its allocated XP.
export const OUTFIELD_DRILLS: Record<
  OutfieldDrill,
  ReadonlyArray<readonly [string, number]>
> = {
  finishing: [['finishing',45],['offTheBall',20],['composure',20],['firstTouch',15]],
  longShooting: [['longShots',45],['composure',20],['finishing',20],['decisions',15]],
  passing: [['passing',45],['vision',25],['decisions',20],['teamwork',10]],
  ballControl: [['firstTouch',40],['dribbling',30],['balance',15],['agility',15]],
  crossing: [['crossing',45],['dribbling',20],['pace',15],['vision',20]],
  defending: [['tackling',35],['marking',30],['positioning',20],['anticipation',15]],
  heading: [['heading',45],['jumping',25],['strength',15],['positioning',15]],
  setPieces: [['setPieces',50],['composure',20],['passing',15],['vision',15]],
  speed: [['pace',45],['acceleration',35],['agility',10],['stamina',10]],
  strength: [['strength',45],['balance',20],['jumping',20],['stamina',15]],
  endurance: [['stamina',45],['workRate',30],['teamwork',15],['strength',10]],
  agility: [['agility',45],['balance',35],['acceleration',10],['firstTouch',10]],
  decisionMaking: [['decisions',40],['anticipation',30],['positioning',20],['composure',10]],
  positioning: [['positioning',45],['anticipation',25],['offTheBall',20],['teamwork',10]],
  vision: [['vision',45],['passing',25],['decisions',20],['teamwork',10]],
  composure: [['composure',45],['decisions',20],['firstTouch',15],['finishing',10],['setPieces',10]],
  teamPlay: [['teamwork',40],['workRate',25],['passing',20],['decisions',15]],
};

// Automatic goalkeeper programme.
// 70% balanced across four areas; 30% targeted at weakest skills.
const GK_PROGRAMMES: ReadonlyArray<ReadonlyArray<string>> = [
  ['reflexes','handling','oneOnOnes','positioning'],
  ['aerialCommand','positioning','jumping','anticipation'],
  ['distribution','decisions','composure','positioning'],
  ['agility','strength','jumping','anticipation'],
];

const BLOOM_WINDOWS: Record<BloomProfile, readonly [number, number]> = {
  early: [15,21],
  mid: [20,25],
  late: [23,27],
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function assertTrait(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1 || value > 10) {
    throw new Error(`${label} must be an integer from 1 to 10`);
  }
}

function assertPlayer(player: DevelopmentPlayer): void {
  if (!Number.isFinite(player.age) || player.age < 15 || player.age > 100) {
    throw new Error('age must be between 15 and 100');
  }

  if ((player.roleGroup === 'gk') !== (player.primaryPosition === 'GK')) {
    throw new Error('roleGroup and primaryPosition do not match');
  }

  if (!Number.isFinite(player.fitness) || player.fitness < 0 || player.fitness > 100) {
    throw new Error('fitness must be between 0 and 100');
  }

  if (!Number.isFinite(player.fatigue) || player.fatigue < 0 || player.fatigue > 100) {
    throw new Error('fatigue must be between 0 and 100');
  }

  assertTrait(player.traits.naturalFitness, 'naturalFitness');
  assertTrait(player.traits.injuryProneness, 'injuryProneness');
  assertTrait(player.traits.professionalism, 'professionalism');

  if (
    !Number.isFinite(player.potentialSI) ||
    player.potentialSI < 100 ||
    player.potentialSI > 1000
  ) {
    throw new Error('potentialSI must be between 100 and 1000');
  }

  const validSkills = player.roleGroup === 'gk' ? GK_SKILLS : OUTFIELD_SKILLS;

  for (const skill of validSkills) {
    const value = player.skills[skill];

    if (!Number.isInteger(value) || value < 1 || value > SKILL_MAX) {
      throw new Error(`Skill ${skill} must be an integer from 1 to 10`);
    }
  }

  if (skillIndex(player.primaryPosition, player.skills) > player.potentialSI) {
    throw new Error('current Skill Index cannot exceed potentialSI');
  }

  for (const [skill, xp] of Object.entries(player.xpBank ?? {})) {
    if (!Number.isFinite(xp) || xp < 0) {
      throw new Error(`XP bank for ${skill} must be a non-negative number`);
    }
  }
}

export function ageDevelopmentMultiplier(age: number): number {
  if (age <= 17) return 1.20;
  if (age <= 20) return 1.15;
  if (age <= 23) return 1.05;
  if (age <= 26) return 0.90;
  if (age <= 29) return 0.72;
  if (age <= 32) return 0.50;
  return 0.30;
}

export function weeklyWorkload(assignments: readonly OutfieldDrill[]): number {
  if (assignments.some((drill) => !(drill in OUTFIELD_DRILLS))) {
    throw new Error('Unknown training drill');
  }

  const workload = assignments.length * DRILL_WORKLOAD;

  if (workload > MAX_WORKLOAD) {
    throw new Error(`Weekly workload cannot exceed ${MAX_WORKLOAD}`);
  }

  return workload;
}

export function weeklyXP(
  player: DevelopmentPlayer,
  workload: number,
): number {
  assertPlayer(player);

  if (!Number.isFinite(workload) || workload < 0 || workload > MAX_WORKLOAD) {
    throw new Error('workload must be between 0 and 150');
  }

  const W = Math.min(workload, NORMAL_CAPACITY) / NORMAL_CAPACITY;
  const A = ageDevelopmentMultiplier(player.age);
  const P = 0.90 + 0.02 * player.traits.professionalism;
  const C = 0.55 + 0.45 * (player.fitness / 100);
  const F = Math.max(0.55, 1 - player.fatigue / 200);
  const excess = Math.max(0, workload - NORMAL_CAPACITY);
  const O = Math.max(0.40, 1 - 0.012 * excess);

  return 8 * W * A * P * C * F * O;
}

function allocateOutfieldXP(
  assignments: readonly OutfieldDrill[],
  totalXP: number,
): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 0]),
  );

  if (assignments.length === 0) return out;

  const perAssignment = totalXP / assignments.length;

  for (const drill of assignments) {
    for (const [skill, percent] of OUTFIELD_DRILLS[drill]) {
      out[skill] += perAssignment * percent / 100;
    }
  }

  return out;
}

function allocateGoalkeeperXP(
  skills: Skills,
  totalXP: number,
): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(
    GK_SKILLS.map((skill) => [skill, 0]),
  );

  // 70% balanced across the four goalkeeper programme areas.
  for (const programme of GK_PROGRAMMES) {
    const perSkill =
      totalXP * 0.70 / GK_PROGRAMMES.length / programme.length;

    for (const skill of programme) {
      out[skill] += perSkill;
    }
  }

  // 30% targeted at the three weakest skills.
  // Ties use profile importance, then alphabetical skill identifier.
  const weakest = [...GK_SKILLS]
    .sort(
      (a, b) =>
        skills[a] - skills[b] ||
        weightOf('GK', b) - weightOf('GK', a) ||
        a.localeCompare(b),
    )
    .slice(0, 3);

  const importanceTotal = weakest.reduce(
    (sum, skill) => sum + weightOf('GK', skill),
    0,
  );

  for (const skill of weakest) {
    out[skill] +=
      totalXP * 0.30 * weightOf('GK', skill) / importanceTotal;
  }

  return out;
}

function addSkillXP(
  player: DevelopmentPlayer,
  xpBySkill: Record<string, number>,
): {
  player: DevelopmentPlayer;
  changes: Array<{ skill: string; from: number; to: number }>;
} {
  const skills = { ...player.skills };
  const bank = { ...(player.xpBank ?? {}) };
  const names = player.roleGroup === 'gk' ? GK_SKILLS : OUTFIELD_SKILLS;
  const changes: Array<{ skill: string; from: number; to: number }> = [];

  for (const skill of names) {
    bank[skill] = (bank[skill] ?? 0) + (xpBySkill[skill] ?? 0);

    while (bank[skill] >= XP_PER_SKILL_POINT && skills[skill] < SKILL_MAX) {
      const candidate = {
        ...skills,
        [skill]: skills[skill] + 1,
      };

      if (skillIndex(player.primaryPosition, candidate) > player.potentialSI) {
        break;
      }

      const from = skills[skill];
      skills[skill]++;
      bank[skill] -= XP_PER_SKILL_POINT;

      changes.push({
        skill,
        from,
        to: skills[skill],
      });
    }

    // Skills already at 10 cannot improve further.
    if (skills[skill] >= SKILL_MAX) {
      bank[skill] = 0;
    }
  }

  return {
    player: {
      ...player,
      skills,
      xpBank: bank,
    },
    changes,
  };
}

export function applyDailyCondition(
  fitness: number,
  fatigue: number,
  traits: Pick<DevelopmentTraits, 'naturalFitness' | 'injuryProneness'>,
  weeklyWorkloadUnits: number,
  load: DailyLoad,
  rng: RandomSource,
): DailyConditionResult {
  assertTrait(traits.naturalFitness, 'naturalFitness');
  assertTrait(traits.injuryProneness, 'injuryProneness');

  if (
    ![fitness, fatigue].every(
      (value) => Number.isFinite(value) && value >= 0 && value <= 100,
    )
  ) {
    throw new Error('fitness and fatigue must be between 0 and 100');
  }

  if (
    !Number.isFinite(weeklyWorkloadUnits) ||
    weeklyWorkloadUnits < 0 ||
    weeklyWorkloadUnits > MAX_WORKLOAD
  ) {
    throw new Error('weekly workload must be between 0 and 150');
  }

  if (
    ![
      load.trainingUnits,
      load.matchMinutes,
      load.matchIntensity,
    ].every((value) => Number.isFinite(value) && value >= 0)
  ) {
    throw new Error('daily load values must be finite and non-negative');
  }

  const M = load.matchMinutes * load.matchIntensity;

  const nextFatigue = clamp(
    fatigue +
      0.18 * load.trainingUnits +
      0.18 * M -
      (3 + 0.25 * traits.naturalFitness),
    0,
    100,
  );

  let nextFitness = clamp(
    fitness -
      0.018 * load.trainingUnits -
      0.025 * M +
      (0.30 + 0.04 * traits.naturalFitness),
    0,
    100,
  );

  const excess = Math.max(0, weeklyWorkloadUnits - NORMAL_CAPACITY);

  const probability =
    (
      0.00002 +
      Math.max(0, nextFatigue - 70) * 0.00004 +
      excess * 0.000012
    ) *
    (0.8 + 0.04 * traits.injuryProneness);

  const injuredToday = rng.next() < probability;

  if (injuredToday) {
    nextFitness = clamp(nextFitness - 8, 0, 100);
  }

  return {
    fitness: nextFitness,
    fatigue: nextFatigue,
    injuryProbability: probability,
    injuredToday,
  };
}

export function applyDailyLoads(
  player: DevelopmentPlayer,
  weeklyWorkloadUnits: number,
  dailyLoads: readonly DailyLoad[],
  rng: RandomSource,
): {
  fitness: number;
  fatigue: number;
  injuryDays: number;
  daily: DailyConditionResult[];
} {
  let fitness = player.fitness;
  let fatigue = player.fatigue;
  let injuryDays = 0;

  const daily: DailyConditionResult[] = [];

  for (const load of dailyLoads) {
    const result = applyDailyCondition(
      fitness,
      fatigue,
      player.traits,
      weeklyWorkloadUnits,
      load,
      rng,
    );

    fitness = result.fitness;
    fatigue = result.fatigue;

    if (result.injuredToday) {
      injuryDays++;
    }

    daily.push(result);
  }

  return {
    fitness,
    fatigue,
    injuryDays,
    daily,
  };
}

export function processTrainingWeek(
  player: DevelopmentPlayer,
  assignments: readonly OutfieldDrill[],
  rng: RandomSource,
  injuredThisWeek = false,
): WeeklyDevelopmentResult {
  assertPlayer(player);

  if (player.roleGroup === 'gk' && assignments.length > 0) {
    throw new Error(
      'Goalkeepers use the automatic programme and cannot receive manual drills',
    );
  }

  const workload =
    player.roleGroup === 'gk'
      ? NORMAL_CAPACITY
      : weeklyWorkload(assignments);

  const xpEarned = weeklyXP(player, workload);

  const xpBySkill =
    player.roleGroup === 'gk'
      ? allocateGoalkeeperXP(player.skills, xpEarned)
      : allocateOutfieldXP(assignments, xpEarned);

  const [bloomStart, bloomEnd] = BLOOM_WINDOWS[player.bloomProfile];

  const bloomEligible =
    player.age >= bloomStart &&
    player.age <= bloomEnd &&
    workload >= 50 &&
    !injuredThisWeek;

  let extraordinaryBloom = false;
  let bloomBonusXP = 0;

  if (
    bloomEligible &&
    rng.next() < BLOOM_CHANCE_PER_ELIGIBLE_WEEK
  ) {
    const names = (
      player.roleGroup === 'gk' ? GK_SKILLS : OUTFIELD_SKILLS
    ).filter((skill) => player.skills[skill] < SKILL_MAX);

    if (names.length > 0) {
      const skill = rng.pick(names);
      bloomBonusXP = rng.int(20, 35);
      xpBySkill[skill] += bloomBonusXP;
      extraordinaryBloom = true;
    }
  }

  const applied = addSkillXP(player, xpBySkill);
  const updated = applied.player;

  const totalXP = Object.values(xpBySkill).reduce(
    (sum, value) => sum + value,
    0,
  );

  return {
    player: updated,
    workload,
    xpEarned: totalXP,
    xpBySkill,
    skillChanges: applied.changes,
    extraordinaryBloom,
    bloomBonusXP,
    report: {
      age: player.age,
      workload,
      xpEarned: totalXP,
      skillChanges: applied.changes,
      extraordinaryBloom,
    },
  };
}
