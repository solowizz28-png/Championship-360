import type { Position, RoleGroup, Skills } from '../../rules/src/data.ts';
import type { PositionSlot } from '../../rules/src/calc.ts';
import type { BloomProfile } from './config.ts';

export type Locality = {
  name: string;
  state: string;
  zone: string;
  // Share of each name group in the locality, by group label. Weights, not percentages.
  ethnic: Record<string, number>;
};

export type Element = {
  name: string;
  category: 'nature' | 'astrology' | 'culture';
  colourA: string;
  colourB: string;
  glyph: number;
};

export type NameGroup = {
  label: string;
  // Unreviewed groups are never used unless allowUnreviewed is set (D-031).
  reviewed: boolean;
  given: readonly string[];
  surnames: readonly string[];
};

export type NameData = {
  groups: readonly NameGroup[];
  urbanGiven: readonly string[];
  nicknames: readonly string[];
  // Full names ("Given Family", lower case) that must never be generated.
  blocklist: readonly string[];
};

export type WorldData = {
  country: string;
  localities: readonly Locality[];
  elements: readonly Element[];
  names: NameData;
};

export type GeneratedClub = {
  key: string;
  tier: number;
  slot: number;
  name: string;
  shortCode: string;
  locality: string;
  state: string;
  zone: string;
  element: string;
  colourPrimary: string;
  colourSecondary: string;
  foundedYear: number;
  originLine: string;
  stadiumName: string;
  strengthOffset: number;
};

export type GeneratedPlayer = {
  key: string;
  clubKey: string;
  roleGroup: RoleGroup;
  givenName: string;
  familyName: string;
  nickname: string | null;
  nameGroup: string;
  birthSeason: number;
  nationality: string;
  originLocality: string;
  positions: PositionSlot[];
  primary: Position;
  skills: Skills;
  skillIndex: number;
  potentialSI: number;
  bloom: BloomProfile;
  traits: Record<string, number>;
  // Seed handed to the separate portrait and appearance system.
  appearanceSeed: number;
};

export type GeneratedWorld = {
  seed: string | number;
  divisions: Array<{ tier: number; name: string; clubKeys: string[] }>;
  clubs: GeneratedClub[];
  players: GeneratedPlayer[];
};

export type WorldOptions = {
  seed: string | number;
  clubsPerDivision?: number;
  allowUnreviewed?: boolean;
  startSeason?: number;
};
export type GeneratedGroup = {
  seed: string | number;
  tier: number;
  groupNumber: number;
  startSeason: number;
  name: string;
  clubs: GeneratedClub[];
  players: GeneratedPlayer[];
};
