// Reference data for skills, positions and position profiles.
// Source of truth: docs/SKILLS.md (decisions D-020, D-021).

export const OUTFIELD_SKILLS = [
  'finishing', 'longShots', 'heading', 'passing', 'crossing',
  'dribbling', 'firstTouch', 'tackling', 'marking', 'setPieces',
  'vision', 'decisions', 'composure', 'positioning', 'offTheBall',
  'anticipation', 'workRate', 'teamwork',
  'pace', 'acceleration', 'stamina', 'strength', 'agility', 'jumping', 'balance',
] as const;

export const GK_SKILLS = [
  'reflexes', 'handling', 'aerialCommand', 'oneOnOnes', 'distribution',
  'positioning', 'decisions', 'composure', 'anticipation',
  'agility', 'jumping', 'strength',
] as const;

export const POSITIONS = [
  'GK', 'DL', 'DC', 'DR', 'DM', 'ML', 'MC', 'MR', 'AML', 'AMC', 'AMR', 'ST',
] as const;

export type Position = (typeof POSITIONS)[number];
export type RoleGroup = 'outfield' | 'gk';
export type Skills = Record<string, number>;

export const SKILL_MIN = 1;
export const SKILL_MAX = 10;

// Adjacency, written once per position. Tests check it is symmetric.
export const ADJACENCY: Record<Position, readonly Position[]> = {
  GK: [],
  DC: ['DL', 'DR', 'DM'],
  DL: ['DC', 'DR', 'ML'],
  DR: ['DC', 'DL', 'MR'],
  DM: ['DC', 'MC'],
  MC: ['DM', 'AMC', 'ML', 'MR'],
  ML: ['MR', 'MC', 'AML', 'DL'],
  MR: ['ML', 'MC', 'AMR', 'DR'],
  AMC: ['MC', 'AML', 'AMR', 'ST'],
  AML: ['AMR', 'AMC', 'ML', 'ST'],
  AMR: ['AML', 'AMC', 'MR', 'ST'],
  ST: ['AMC', 'AML', 'AMR'],
};

// Key skills weigh 3, supporting skills weigh 2, every other skill weighs 1.
export const KEY_WEIGHT = 3;
export const SUPPORT_WEIGHT = 2;
export const OTHER_WEIGHT = 1;

type Profile = { key: readonly string[]; support: readonly string[] };

const DEFENDER_WIDE: Profile = {
  key: ['tackling', 'marking', 'pace', 'stamina', 'positioning', 'workRate'],
  support: ['crossing', 'acceleration', 'anticipation', 'dribbling', 'passing', 'teamwork'],
};
const MIDFIELD_WIDE: Profile = {
  key: ['crossing', 'dribbling', 'pace', 'stamina', 'passing', 'workRate'],
  support: ['acceleration', 'firstTouch', 'vision', 'offTheBall', 'agility', 'teamwork'],
};
const WINGER: Profile = {
  key: ['dribbling', 'pace', 'acceleration', 'crossing', 'offTheBall'],
  support: ['firstTouch', 'finishing', 'agility', 'passing', 'vision', 'balance'],
};

export const PROFILES: Record<Position, Profile> = {
  GK: {
    key: ['reflexes', 'handling', 'aerialCommand', 'oneOnOnes', 'positioning'],
    support: ['distribution', 'agility', 'jumping', 'anticipation', 'decisions'],
  },
  DC: {
    key: ['tackling', 'marking', 'heading', 'positioning', 'strength', 'jumping', 'anticipation'],
    support: ['composure', 'decisions', 'pace', 'passing', 'teamwork'],
  },
  DL: DEFENDER_WIDE,
  DR: DEFENDER_WIDE,
  DM: {
    key: ['tackling', 'positioning', 'passing', 'anticipation', 'stamina', 'teamwork'],
    support: ['marking', 'decisions', 'composure', 'workRate', 'strength', 'vision'],
  },
  MC: {
    key: ['passing', 'vision', 'firstTouch', 'decisions', 'stamina', 'teamwork'],
    support: ['composure', 'dribbling', 'workRate', 'longShots', 'tackling', 'positioning'],
  },
  ML: MIDFIELD_WIDE,
  MR: MIDFIELD_WIDE,
  AMC: {
    key: ['vision', 'passing', 'firstTouch', 'dribbling', 'decisions', 'composure'],
    support: ['offTheBall', 'longShots', 'finishing', 'agility', 'balance', 'teamwork'],
  },
  AML: WINGER,
  AMR: WINGER,
  ST: {
    key: ['finishing', 'offTheBall', 'composure', 'acceleration', 'heading', 'firstTouch'],
    support: ['pace', 'strength', 'dribbling', 'decisions', 'jumping', 'balance'],
  },
};

// SI band lower bounds, from low to high. Starting parameters, tuned by simulation.
export const STAR_BANDS: ReadonlyArray<readonly [number, number]> = [
  [0.5, 0], [1.0, 200], [1.5, 280], [2.0, 350], [2.5, 420],
  [3.0, 490], [3.5, 560], [4.0, 630], [4.5, 710], [5.0, 800],
];

// Positional effectiveness multipliers. Starting parameters.
export const MULTIPLIERS = {
  primary: 1.0,
  secondary: 0.9,
  adjacent: 0.65,
  other: 0.5,
  gkMismatch: 0.2,
} as const;
