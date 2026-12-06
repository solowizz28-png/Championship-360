// Player generation: identity, position(s), skills, potential, bloom profile, traits.
// Skills, potential and traits never read the name, locality or appearance.
import { ADJACENCY, SKILL_MAX, SKILL_MIN } from '../../rules/src/data.ts';
import type { Position, Skills } from '../../rules/src/data.ts';
import { roleGroupOf, skillIndex, skillSetFor, weightOf } from '../../rules/src/calc.ts';
import type { PositionSlot } from '../../rules/src/calc.ts';
import type { Rng } from './prng.ts';
import type { BloomProfile, WorldConfig } from './config.ts';

const TRAITS = [
  'naturalFitness', 'injuryProneness', 'consistency', 'professionalism',
  'ambition', 'leadership', 'temperament',
] as const;

const TOLERANCE = 6;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

// Builds integer skills (1-10) whose Skill Index for the position lands within
// a few points of the target. Key skills for the position come out higher.
export function generateSkills(position: Position, targetSI: number, rng: Rng): Skills {
  const names = skillSetFor(roleGroupOf(position));
  const weights = names.map((n) => weightOf(position, n));
  const sumW = weights.reduce((a, b) => a + b, 0);
  const meanW = weights.reduce((a, w) => a + w * w, 0) / sumW;
  const level = targetSI / 100;

  const skills: Skills = {};
  names.forEach((n, i) => {
    const v = level + (weights[i] - meanW) * 0.7 + rng.normal(0, 0.9);
    skills[n] = clamp(Math.round(v), SKILL_MIN, SKILL_MAX);
  });

  for (let step = 0; step < 600; step++) {
    const diff = targetSI - skillIndex(position, skills);
    if (Math.abs(diff) <= TOLERANCE) break;
    const dir = diff > 0 ? 1 : -1;
    const movable = names.filter((n) => (dir > 0 ? skills[n] < SKILL_MAX : skills[n] > SKILL_MIN));
    if (movable.length === 0) break;
    const stepSize = (n: string): number => (1000 * weightOf(position, n)) / (SKILL_MAX * sumW);
    const fits = movable.filter((n) => stepSize(n) <= 2 * Math.abs(diff));
    let pool = fits;
    if (pool.length === 0) {
      const smallest = Math.min(...movable.map(stepSize));
      pool = movable.filter((n) => stepSize(n) === smallest);
    }
    skills[rng.pick(pool)] += dir;
  }
  return skills;
}

function bandFor<T extends readonly number[]>(table: ReadonlyArray<T>, age: number): T {
  for (const row of table) if (age <= row[0]) return row;
  return table[table.length - 1];
}

export function generateAge(rng: Rng, cfg: WorldConfig): number {
  return clamp(Math.round(rng.normal(cfg.ageMean, cfg.ageSD)), cfg.ageMin, cfg.ageMax);
}

export function ageAdjust(age: number, cfg: WorldConfig): number {
  return bandFor(cfg.ageSIAdjust, age)[1];
}

// Potential is never below current ability and never above 1000.
export function generatePotential(si: number, age: number, rng: Rng, cfg: WorldConfig): number {
  const [, mean, sd] = bandFor(cfg.potentialGap, age);
  const gap = sd > 0 ? Math.max(0, rng.normal(mean, sd)) : Math.max(0, mean);
  return clamp(Math.round(si + gap), si, 1000);
}

export function generatePositions(primary: Position, rng: Rng, cfg: WorldConfig): PositionSlot[] {
  const slots: PositionSlot[] = [{ slot: 'primary', position: primary }];
  if (primary !== 'GK' && rng.chance(cfg.secondaryPositionChance)) {
    slots.push({ slot: 'secondary', position: rng.pick(ADJACENCY[primary]) });
  }
  return slots;
}

export function generateBloom(rng: Rng, cfg: WorldConfig): BloomProfile {
  return rng.weighted(cfg.bloomWeights);
}

export function generateTraits(rng: Rng): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of TRAITS) out[t] = rng.int(1, 10);
  return out;
}
