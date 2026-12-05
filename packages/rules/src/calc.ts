// Pure calculators for skills, Skill Index, stars and positions.
// No database access. See docs/SKILLS.md.

import {
  ADJACENCY, GK_SKILLS, KEY_WEIGHT, MULTIPLIERS, OTHER_WEIGHT, OUTFIELD_SKILLS,
  PROFILES, SKILL_MAX, SKILL_MIN, STAR_BANDS, SUPPORT_WEIGHT,
} from './data.ts';
import type { Position, RoleGroup, Skills } from './data.ts';

export function roleGroupOf(position: Position): RoleGroup {
  return position === 'GK' ? 'gk' : 'outfield';
}

export function skillSetFor(group: RoleGroup): readonly string[] {
  return group === 'gk' ? GK_SKILLS : OUTFIELD_SKILLS;
}

// Throws if a skill is missing, not an integer, or outside 1-10.
export function assertValidSkills(group: RoleGroup, skills: Skills): void {
  for (const name of skillSetFor(group)) {
    const v = skills[name];
    if (!Number.isInteger(v) || v < SKILL_MIN || v > SKILL_MAX) {
      throw new Error(`Invalid skill "${name}": ${String(v)} (needs an integer ${SKILL_MIN}-${SKILL_MAX})`);
    }
  }
}

export function totalSkillPoints(group: RoleGroup, skills: Skills): number {
  assertValidSkills(group, skills);
  let total = 0;
  for (const name of skillSetFor(group)) total += skills[name];
  return total;
}

export function weightOf(position: Position, skill: string): number {
  const profile = PROFILES[position];
  if (profile.key.includes(skill)) return KEY_WEIGHT;
  if (profile.support.includes(skill)) return SUPPORT_WEIGHT;
  return OTHER_WEIGHT;
}

// SI = 1000 x sum(w x skill) / (10 x sum(w)), rounded to a whole number.
export function skillIndex(position: Position, skills: Skills): number {
  const group = roleGroupOf(position);
  assertValidSkills(group, skills);
  let weighted = 0;
  let weights = 0;
  for (const name of skillSetFor(group)) {
    const w = weightOf(position, name);
    weighted += w * skills[name];
    weights += w;
  }
  return Math.round((1000 * weighted) / (SKILL_MAX * weights));
}

export function starsFromSI(si: number): number {
  let stars = STAR_BANDS[0][0];
  for (const [s, lower] of STAR_BANDS) {
    if (si >= lower) stars = s;
  }
  return stars;
}

// Academy hard floor (D-004): current >= 1.5 stars, potential >= 3.0 stars.
export function meetsAcademyFloor(si: number, psi: number): boolean {
  return starsFromSI(si) >= 1.5 && starsFromSI(psi) >= 3.0;
}

// Star prospect (D-012).
export function isStarProspect(si: number, psi: number): boolean {
  const cur = starsFromSI(si);
  const pot = starsFromSI(psi);
  return (cur >= 2.5 && pot >= 4.5) || (cur >= 3.0 && pot >= 4.0);
}

export function areAdjacent(a: Position, b: Position): boolean {
  return ADJACENCY[a].includes(b);
}

export type PositionSlot = { slot: 'primary' | 'secondary'; position: Position };

// Rules (D-021): one primary, at most one secondary, no GK secondary,
// no GK/outfield mix, secondary adjacent to primary.
export function validatePositions(slots: PositionSlot[]): string[] {
  const errors: string[] = [];
  const primaries = slots.filter((s) => s.slot === 'primary');
  const secondaries = slots.filter((s) => s.slot === 'secondary');
  if (primaries.length !== 1) errors.push('A player needs exactly one primary position.');
  if (secondaries.length > 1) errors.push('A player can have at most one secondary position.');
  if (slots.length > 2) errors.push('A player can hold at most two positions.');
  if (primaries.length === 1 && secondaries.length === 1) {
    const p = primaries[0].position;
    const s = secondaries[0].position;
    if (p === 'GK' || s === 'GK') errors.push('Goalkeepers cannot have a secondary position, and outfield players cannot be GK.');
    else if (p === s) errors.push('Secondary position must differ from the primary.');
    else if (!areAdjacent(p, s)) errors.push(`${s} is not adjacent to ${p}.`);
  }
  return errors;
}

// Effectiveness multiplier for playing a player in a given position.
export function positionMultiplier(
  primary: Position,
  secondary: Position | null,
  playing: Position,
  secondaryFamiliarity: number = MULTIPLIERS.secondary,
): number {
  if (playing === primary) return MULTIPLIERS.primary;
  if (secondary !== null && playing === secondary) return secondaryFamiliarity;
  if ((playing === 'GK') !== (primary === 'GK')) return MULTIPLIERS.gkMismatch;
  if (areAdjacent(primary, playing) || (secondary !== null && areAdjacent(secondary, playing))) {
    return MULTIPLIERS.adjacent;
  }
  return MULTIPLIERS.other;
}
