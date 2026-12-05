import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJACENCY, GK_SKILLS, OUTFIELD_SKILLS, POSITIONS, PROFILES,
} from '../src/data.ts';
import type { Position, Skills } from '../src/data.ts';
import {
  areAdjacent, isStarProspect, meetsAcademyFloor, positionMultiplier,
  skillIndex, starsFromSI, totalSkillPoints, validatePositions,
} from '../src/calc.ts';

function allSkills(names: readonly string[], value: number): Skills {
  const out: Skills = {};
  for (const n of names) out[n] = value;
  return out;
}

test('skill lists have the agreed sizes', () => {
  assert.equal(OUTFIELD_SKILLS.length, 25);
  assert.equal(GK_SKILLS.length, 12);
  assert.equal(new Set(OUTFIELD_SKILLS).size, 25);
  assert.equal(new Set(GK_SKILLS).size, 12);
});

test('there are twelve positions', () => {
  assert.equal(POSITIONS.length, 12);
});

test('adjacency is symmetric and never self-referencing', () => {
  for (const a of POSITIONS) {
    assert.ok(!ADJACENCY[a].includes(a), `${a} lists itself`);
    for (const b of ADJACENCY[a]) {
      assert.ok(ADJACENCY[b].includes(a), `${a}->${b} is not mirrored`);
    }
  }
  assert.equal(ADJACENCY.GK.length, 0);
});

test('the four agreed example pairs are adjacent', () => {
  assert.ok(areAdjacent('DC', 'DL'));
  assert.ok(areAdjacent('MC', 'AMC'));
  assert.ok(areAdjacent('MR', 'AMR'));
  assert.ok(areAdjacent('AML', 'AMR'));
});

test('every profile only names skills that exist for its role group', () => {
  for (const pos of POSITIONS) {
    const valid = new Set<string>(pos === 'GK' ? GK_SKILLS : OUTFIELD_SKILLS);
    for (const s of [...PROFILES[pos].key, ...PROFILES[pos].support]) {
      assert.ok(valid.has(s), `${pos} profile names unknown skill ${s}`);
    }
  }
});

test('all-1 and all-10 players give SI 100 and 1000 in every position', () => {
  for (const pos of POSITIONS) {
    const names = pos === 'GK' ? GK_SKILLS : OUTFIELD_SKILLS;
    assert.equal(skillIndex(pos, allSkills(names, 1)), 100, pos);
    assert.equal(skillIndex(pos, allSkills(names, 10)), 1000, pos);
  }
});

test('total skill points are 25-250 for outfield and 12-120 for goalkeepers', () => {
  assert.equal(totalSkillPoints('outfield', allSkills(OUTFIELD_SKILLS, 1)), 25);
  assert.equal(totalSkillPoints('outfield', allSkills(OUTFIELD_SKILLS, 10)), 250);
  assert.equal(totalSkillPoints('gk', allSkills(GK_SKILLS, 1)), 12);
  assert.equal(totalSkillPoints('gk', allSkills(GK_SKILLS, 10)), 120);
});

test('key skills move SI more than minor skills', () => {
  const base = allSkills(OUTFIELD_SKILLS, 5);
  const boostKey = { ...base, finishing: 9 };
  const boostMinor = { ...base, setPieces: 9 };
  assert.ok(skillIndex('ST', boostKey) > skillIndex('ST', boostMinor));
});

test('a striker with great finishing is not a great defender', () => {
  const s: Skills = { ...allSkills(OUTFIELD_SKILLS, 3), finishing: 10, offTheBall: 10, composure: 9, acceleration: 9 };
  assert.ok(skillIndex('ST', s) > skillIndex('DC', s));
});

test('invalid skills are rejected', () => {
  const ok = allSkills(OUTFIELD_SKILLS, 5);
  assert.throws(() => skillIndex('ST', { ...ok, pace: 0 }));
  assert.throws(() => skillIndex('ST', { ...ok, pace: 11 }));
  assert.throws(() => skillIndex('ST', { ...ok, pace: 5.5 }));
  const missing = { ...ok };
  delete missing.pace;
  assert.throws(() => skillIndex('ST', missing));
});

test('star bands sit exactly on their thresholds', () => {
  assert.equal(starsFromSI(100), 0.5);
  assert.equal(starsFromSI(199), 0.5);
  assert.equal(starsFromSI(200), 1.0);
  assert.equal(starsFromSI(279), 1.0);
  assert.equal(starsFromSI(280), 1.5);
  assert.equal(starsFromSI(489), 2.5);
  assert.equal(starsFromSI(490), 3.0);
  assert.equal(starsFromSI(709), 4.0);
  assert.equal(starsFromSI(710), 4.5);
  assert.equal(starsFromSI(799), 4.5);
  assert.equal(starsFromSI(800), 5.0);
  assert.equal(starsFromSI(1000), 5.0);
});

test('academy floor: SI >= 280 and PSI >= 490', () => {
  assert.equal(meetsAcademyFloor(280, 490), true);
  assert.equal(meetsAcademyFloor(279, 490), false);
  assert.equal(meetsAcademyFloor(280, 489), false);
});

test('star prospect rule', () => {
  assert.equal(isStarProspect(420, 710), true);
  assert.equal(isStarProspect(419, 710), false);
  assert.equal(isStarProspect(420, 709), false);
  assert.equal(isStarProspect(490, 630), true);
  assert.equal(isStarProspect(489, 630), false);
  assert.equal(isStarProspect(490, 629), false);
});

test('position validation follows the agreed rules', () => {
  assert.deepEqual(validatePositions([{ slot: 'primary', position: 'DC' }]), []);
  assert.deepEqual(validatePositions([
    { slot: 'primary', position: 'DC' }, { slot: 'secondary', position: 'DL' },
  ]), []);
  assert.equal(validatePositions([
    { slot: 'primary', position: 'DC' }, { slot: 'secondary', position: 'ST' },
  ]).length, 1);
  assert.equal(validatePositions([
    { slot: 'primary', position: 'GK' }, { slot: 'secondary', position: 'DC' },
  ]).length, 1);
  assert.equal(validatePositions([
    { slot: 'primary', position: 'DC' }, { slot: 'secondary', position: 'GK' },
  ]).length, 1);
  assert.ok(validatePositions([]).length >= 1);
  assert.ok(validatePositions([
    { slot: 'primary', position: 'DC' }, { slot: 'secondary', position: 'DL' },
    { slot: 'secondary', position: 'DR' },
  ]).length >= 1);
});

test('positional multipliers', () => {
  const p: Position = 'MC';
  assert.equal(positionMultiplier(p, 'AMC', 'MC'), 1.0);
  assert.equal(positionMultiplier(p, 'AMC', 'AMC'), 0.9);
  assert.equal(positionMultiplier(p, 'AMC', 'DM'), 0.65);
  assert.equal(positionMultiplier(p, null, 'ST'), 0.5);
  assert.equal(positionMultiplier(p, null, 'GK'), 0.2);
  assert.equal(positionMultiplier('GK', null, 'DC'), 0.2);
  assert.equal(positionMultiplier('MC', 'AMC', 'AMC', 1.0), 1.0);
});
