
/**
 * C360 Lifecycle Calibration Scenario Catalogue — v0.1.
 *
 * Supplies provisional candidate rulesets for multi-season
 * ageing and retirement calibration.
 *
 * These are experimental hypotheses, NOT approved production rates.
 * They must be evaluated against multiple deterministic cohorts
 * before any production rules are selected.
 *
 * The catalogue crosses three ageing profiles with three
 * retirement profiles, allowing the two systems to be assessed
 * independently.
 */

import type {
  AgeingRules,
} from './ageing.ts';

import type {
  RetirementRules,
} from './retirement.ts';

import type {
  LifecycleCalibrationScenario,
} from './lifecycle-calibration.ts';

type AgeingProfile = {
  id: string;
  label: string;
  outfield: {
    physical: number;
    technical: number;
    mental: number;
  };
  goalkeeper: {
    physical: number;
    technical: number;
    mental: number;
  };
};

type RetirementProfile = {
  id: string;
  label: string;
  probabilityScale: number;
};

const AGEING_PROFILES: readonly AgeingProfile[] = [
  {
    id: 'conservative',
    label: 'Conservative ageing',
    outfield: {
      physical: 0.02,
      technical: 0.01,
      mental: 0.005,
    },
    goalkeeper: {
      physical: 0.016,
      technical: 0.008,
      mental: 0.004,
    },
  },
  {
    id: 'balanced',
    label: 'Balanced ageing',
    outfield: {
      physical: 0.035,
      technical: 0.018,
      mental: 0.009,
    },
    goalkeeper: {
      physical: 0.028,
      technical: 0.014,
      mental: 0.007,
    },
  },
  {
    id: 'accelerated',
    label: 'Accelerated ageing',
    outfield: {
      physical: 0.05,
      technical: 0.025,
      mental: 0.0125,
    },
    goalkeeper: {
      physical: 0.04,
      technical: 0.02,
      mental: 0.01,
    },
  },
];

const RETIREMENT_PROFILES: readonly RetirementProfile[] = [
  {
    id: 'conservative',
    label: 'Later retirement tendency',
    probabilityScale: 0.65,
  },
  {
    id: 'balanced',
    label: 'Balanced retirement tendency',
    probabilityScale: 1,
  },
  {
    id: 'early',
    label: 'Earlier retirement tendency',
    probabilityScale: 1.4,
  },
];

const AGEING_AGE_BANDS = [
  { fromAge: 15, multiplier: 0 },
  { fromAge: 20, multiplier: 0.35 },
  { fromAge: 25, multiplier: 0.7 },
  { fromAge: 30, multiplier: 1 },
  { fromAge: 35, multiplier: 1.3 },
  { fromAge: 40, multiplier: 1.55 },
  { fromAge: 45, multiplier: 1.7 },
] as const;

const RESILIENCE_MULTIPLIERS = [
  1.45,
  1.35,
  1.25,
  1.15,
  1.08,
  1,
  0.94,
  0.88,
  0.82,
  0.76,
] as const;

const RETIREMENT_AGE_BANDS = [
  { fromAge: 15, probability: 0 },
  { fromAge: 25, probability: 0 },
  { fromAge: 30, probability: 0.001 },
  { fromAge: 35, probability: 0.004 },
  { fromAge: 38, probability: 0.01 },
  { fromAge: 40, probability: 0.025 },
  { fromAge: 43, probability: 0.06 },
  { fromAge: 46, probability: 0.12 },
  { fromAge: 50, probability: 0.22 },
  { fromAge: 55, probability: 0.35 },
  { fromAge: 60, probability: 0.5 },
] as const;

const RETIREMENT_TENDENCY_MULTIPLIERS = [
  0.72,
  0.78,
  0.84,
  0.9,
  0.96,
  1.02,
  1.08,
  1.14,
  1.21,
  1.28,
] as const;

function buildAgeingRules(
  profile: AgeingProfile,
): AgeingRules {
  return {
    version: `calibration-ageing-${profile.id}-v1`,
    xpPerSkillPoint: 100,

    annualPressure: {
      outfield: { ...profile.outfield },
      gk: { ...profile.goalkeeper },
    },

    ageBands: AGEING_AGE_BANDS.map((band) => ({
      ...band,
    })),

    resilienceMultipliers: [
      ...RESILIENCE_MULTIPLIERS,
    ],
  };
}

function buildRetirementRules(
  profile: RetirementProfile,
): RetirementRules {
  return {
    version: `calibration-retirement-${profile.id}-v1`,

    ageBands: RETIREMENT_AGE_BANDS.map((band) => ({
      fromAge: band.fromAge,
      probability: Math.min(
        1,
        band.probability * profile.probabilityScale,
      ),
    })),

    tendencyMultipliers: [
      ...RETIREMENT_TENDENCY_MULTIPLIERS,
    ],

    roleMultipliers: {
      outfield: 1,
      gk: 0.8,
    },

    physicalConditionBands: [
      { minCondition: 0, multiplier: 1 },
      { minCondition: 25, multiplier: 0.95 },
      { minCondition: 50, multiplier: 0.85 },
      { minCondition: 75, multiplier: 0.7 },
    ],

    injuryBurdenMultiplier: 0.5,
  };
}

/**
 * Return all nine candidate combinations.
 *
 * Every returned scenario has an independent ruleset object.
 * No scenario is designated as the production default.
 */
export function createLifecycleCalibrationScenarios():
  LifecycleCalibrationScenario[] {
  const scenarios: LifecycleCalibrationScenario[] = [];

  for (const ageing of AGEING_PROFILES) {
    for (const retirement of RETIREMENT_PROFILES) {
      scenarios.push({
        id: `${ageing.id}-ageing_${retirement.id}-retirement`,

        label:
          `${ageing.label} / ${retirement.label}`,

        ageingRules: buildAgeingRules(ageing),

        retirementRules:
          buildRetirementRules(retirement),
      });
    }
  }

  return scenarios;
}
