// Club identity generation (D-030).
import type { Rng } from './prng.ts';
import type { WorldConfig } from './config.ts';
import type { Element, GeneratedClub, Locality } from './types.ts';

const ORIGIN_LINES = [
  'Founded by neighbourhood players in {locality}.',
  'Started on a dust pitch in {locality} and never left.',
  'Built by the supporters of {locality}, one match at a time.',
  'Grew out of the Sunday games in {locality}.',
  'Formed by friends from {locality} who wanted a proper team.',
  'Began as a street tournament in {locality}.',
  'Created by {locality} traders who loved the game.',
  'Born from a school team in {locality}.',
];

function letters(text: string): string {
  return text.replace(/[^A-Za-z]/g, '').toUpperCase();
}

// Three-letter code, unique among the codes already used in the division.
export function makeShortCode(locality: string, element: string, used: ReadonlySet<string>): string {
  const l = letters(locality);
  const e = letters(element);
  const candidates = [
    l.slice(0, 3),
    l.slice(0, 2) + e.slice(0, 1),
    l.slice(0, 1) + e.slice(0, 2),
    l.slice(0, 1) + l.slice(-1) + e.slice(0, 1),
    l.slice(0, 2) + l.slice(-1),
    e.slice(0, 3),
  ].filter((c) => c.length === 3);
  for (const c of candidates) if (!used.has(c)) return c;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < alphabet.length; i++) {
    for (let j = 0; j < alphabet.length; j++) {
      const c = l.slice(0, 1) + alphabet[i] + alphabet[j];
      if (c.length === 3 && !used.has(c)) return c;
    }
  }
  throw new Error('No free short code');
}

export function buildClub(args: {
  rng: Rng;
  cfg: WorldConfig;
  tier: number;
  slot: number;
  locality: Locality;
  element: Element;
  usedCodes: ReadonlySet<string>;
}): GeneratedClub {
  const { rng, cfg, tier, slot, locality, element, usedCodes } = args;
  const suffix = rng.chance(cfg.clubSuffixChance) ? ` ${rng.pick(cfg.clubSuffixes)}` : '';
  const name = `${locality.name} ${element.name}${suffix}`;
  return {
    key: `club-${tier}-${slot}`,
    tier,
    slot,
    name,
    shortCode: makeShortCode(locality.name, element.name, usedCodes),
    locality: locality.name,
    state: locality.state,
    zone: locality.zone,
    element: element.name,
    colourPrimary: element.colourA,
    colourSecondary: element.colourB,
    foundedYear: rng.int(cfg.foundedYearMin, cfg.foundedYearMax),
    originLine: rng.pick(ORIGIN_LINES).replace('{locality}', locality.name),
    stadiumName: `${locality.name} ${rng.pick(cfg.stadiumWords)}`,
    strengthOffset: Math.round(rng.normal(0, cfg.clubOffsetSD)),
  };
}
