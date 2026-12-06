// Starting parameters for world generation. All are placeholders to be tuned by
// simulation. None of them is a confirmed game rule.

export type BloomProfile = 'early' | 'mid' | 'late';

// Confirmed in the Master Product Brief, Part 6.4: the age windows of strongest
// extraordinary development. They are stored for the development engine (Phase 4);
// the generator only assigns the profile.
export const BLOOM_WINDOWS: Record<BloomProfile, readonly [number, number]> = {
  early: [15, 21],
  mid: [20, 25],
  late: [23, 27],
};

export type WorldConfig = {
  // How many players of each position a squad has (22 in total).
  squadTemplate: ReadonlyArray<readonly [string, number]>;
  // Average Skill Index of a senior player by division tier.
  tierMeanSI: Record<number, number>;
  clubOffsetSD: number;
  playerSD: number;
  // Senior squad ages.
  ageMean: number;
  ageSD: number;
  ageMin: number;
  ageMax: number;
  // Skill Index adjustment by age: [highest age, adjustment].
  ageSIAdjust: ReadonlyArray<readonly [number, number]>;
  // Potential gap above current Skill Index by age: [highest age, mean, sd].
  potentialGap: ReadonlyArray<readonly [number, number, number]>;
  bloomWeights: ReadonlyArray<readonly [BloomProfile, number]>;
  secondaryPositionChance: number;
  clubSuffixChance: number;
  clubSuffixes: readonly string[];
  stadiumWords: readonly string[];
  foundedYearMin: number;
  foundedYearMax: number;
  // Name pattern weights: cultural+cultural, urban+cultural, cultural+urban middle+cultural.
  namePatternWeights: ReadonlyArray<readonly ['cc' | 'uc' | 'cuc', number]>;
  nicknameChance: number;
  // Chance that the surname comes from a different group than the given name.
  crossGroupChance: number;
};

export const DEFAULT_CONFIG: WorldConfig = {
  squadTemplate: [
    ['GK', 2], ['DC', 4], ['DL', 2], ['DR', 2], ['DM', 2], ['MC', 2],
    ['ML', 1], ['MR', 1], ['AMC', 1], ['AML', 1], ['AMR', 1], ['ST', 3],
  ],
  tierMeanSI: { 1: 540, 2: 500, 3: 460, 4: 420 },
  clubOffsetSD: 14,
  playerSD: 65,
  ageMean: 25.5,
  ageSD: 4.2,
  ageMin: 17,
  ageMax: 36,
  ageSIAdjust: [[19, -50], [21, -25], [30, 0], [33, -20], [99, -45]],
  potentialGap: [[18, 170, 70], [21, 130, 70], [24, 70, 50], [27, 25, 25], [30, 8, 10], [99, 0, 0]],
  bloomWeights: [['early', 1], ['mid', 1], ['late', 1]],
  secondaryPositionChance: 0.35,
  clubSuffixChance: 0.2,
  clubSuffixes: ['United', 'Rovers', 'Athletic'],
  stadiumWords: ['Playground', 'Pitch', 'Field', 'Park', 'Ground'],
  foundedYearMin: 1950,
  foundedYearMax: 2015,
  namePatternWeights: [['cc', 35], ['uc', 40], ['cuc', 15]],
  nicknameChance: 0.12,
  crossGroupChance: 0.1,
};

export const DIVISIONS = [
  { tier: 1, name: 'Premier Division' },
  { tier: 2, name: 'Championship Division' },
  { tier: 3, name: 'Professional Division' },
  { tier: 4, name: 'Amateur Division' },
] as const;
