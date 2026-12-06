import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/world.ts';
import { SAMPLE_DATA } from '../src/data/sample.ts';
import { BLOOM_WINDOWS, DEFAULT_CONFIG } from '../src/config.ts';
import { rngFor } from '../src/prng.ts';
import type { WorldData } from '../src/types.ts';
import { assertValidSkills, skillIndex, validatePositions } from '../../rules/src/calc.ts';

const OPTIONS = { seed: 'test-world-1', allowUnreviewed: true };
const world = generateWorld(SAMPLE_DATA, OPTIONS);

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function sd(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

test('random streams are deterministic and independent by path', () => {
  const a = rngFor('s', 'x').next();
  assert.equal(a, rngFor('s', 'x').next());
  assert.notEqual(a, rngFor('s', 'y').next());
  assert.notEqual(a, rngFor('t', 'x').next());
  const r = rngFor('s', 'range');
  for (let i = 0; i < 1000; i++) {
    const v = r.int(3, 7);
    assert.ok(v >= 3 && v <= 7 && Number.isInteger(v));
  }
});

test('the same seed gives exactly the same world', () => {
  const again = generateWorld(SAMPLE_DATA, OPTIONS);
  assert.deepEqual(again, world);
});

test('a different seed gives a different world', () => {
  const other = generateWorld(SAMPLE_DATA, { ...OPTIONS, seed: 'test-world-2' });
  assert.notDeepEqual(other.clubs.map((c) => c.name), world.clubs.map((c) => c.name));
});

test('four divisions of 20 clubs, each with a 22-player squad', () => {
  assert.equal(world.divisions.length, 4);
  assert.deepEqual(world.divisions.map((d) => d.name), [
    'Premier Division', 'Championship Division', 'Professional Division', 'Amateur Division',
  ]);
  for (const d of world.divisions) assert.equal(d.clubKeys.length, 20);
  assert.equal(world.clubs.length, 80);
  assert.equal(world.players.length, 80 * 22);
  for (const club of world.clubs) {
    const squad = world.players.filter((p) => p.clubKey === club.key);
    assert.equal(squad.length, 22);
    assert.equal(squad.filter((p) => p.primary === 'GK').length, 2);
  }
});

test('club names are unique, short codes are unique per division, localities are not repeated in a division', () => {
  const names = world.clubs.map((c) => c.name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  for (const d of world.divisions) {
    const inDiv = world.clubs.filter((c) => c.tier === d.tier);
    assert.equal(new Set(inDiv.map((c) => c.shortCode)).size, 20);
    assert.equal(new Set(inDiv.map((c) => c.locality)).size, 20);
  }
  for (const c of world.clubs) {
    assert.match(c.shortCode, /^[A-Z]{3}$/);
    assert.match(c.colourPrimary, /^#[0-9A-F]{6}$/i);
    assert.match(c.colourSecondary, /^#[0-9A-F]{6}$/i);
    assert.ok(c.name.startsWith(`${c.locality} ${c.element}`));
    assert.ok(c.foundedYear >= 1950 && c.foundedYear <= 2015);
  }
});

test('every skill set is valid and the Skill Index matches the stored value', () => {
  for (const p of world.players) {
    assertValidSkills(p.roleGroup, p.skills);
    assert.equal(skillIndex(p.primary, p.skills), p.skillIndex);
  }
});

test('Skill Index lands close to the target and follows the tier ladder', () => {
  const byTier = new Map<number, number[]>();
  for (const p of world.players) {
    const tier = world.clubs.find((c) => c.key === p.clubKey)!.tier;
    byTier.set(tier, [...(byTier.get(tier) ?? []), p.skillIndex]);
  }
  const means = [1, 2, 3, 4].map((t) => mean(byTier.get(t)!));
  for (let i = 0; i < 3; i++) assert.ok(means[i] > means[i + 1], `tier ${i + 1} should beat tier ${i + 2}`);
  const all = world.players.map((p) => p.skillIndex);
  // Average player sits in the 2.5-3.0 star area of the brief (SI roughly 420-560).
  assert.ok(mean(all) > 400 && mean(all) < 560, `mean SI ${mean(all)}`);
});

test('positions follow the rules', () => {
  for (const p of world.players) {
    assert.deepEqual(validatePositions(p.positions), [], p.key);
    if (p.roleGroup === 'gk') assert.equal(p.positions.length, 1);
  }
  const withSecondary = world.players.filter((p) => p.positions.length === 2).length;
  const outfield = world.players.filter((p) => p.roleGroup === 'outfield').length;
  assert.ok(withSecondary / outfield > 0.25 && withSecondary / outfield < 0.45);
});

test('potential is never below current ability or above 1000, and older players are at their ceiling', () => {
  for (const p of world.players) {
    assert.ok(p.potentialSI >= p.skillIndex, p.key);
    assert.ok(p.potentialSI <= 1000, p.key);
    const age = 1 - p.birthSeason;
    if (age > 30) assert.equal(p.potentialSI, p.skillIndex, `${p.key} age ${age}`);
  }
});

test('ages sit in the senior range', () => {
  for (const p of world.players) {
    const age = 1 - p.birthSeason;
    assert.ok(age >= DEFAULT_CONFIG.ageMin && age <= DEFAULT_CONFIG.ageMax, `${p.key} age ${age}`);
  }
});

test('every player has a bloom profile with a confirmed window, and all three profiles appear', () => {
  const counts = { early: 0, mid: 0, late: 0 };
  for (const p of world.players) {
    assert.ok(p.bloom in BLOOM_WINDOWS);
    counts[p.bloom]++;
  }
  assert.deepEqual(BLOOM_WINDOWS, { early: [15, 21], mid: [20, 25], late: [23, 27] });
  for (const n of Object.values(counts)) assert.ok(n > world.players.length * 0.25);
});

test('names: filled in, from sample groups, never on the block list', () => {
  const blocked = new Set(SAMPLE_DATA.names.blocklist);
  const groups = new Set(SAMPLE_DATA.names.groups.map((g) => g.label));
  for (const p of world.players) {
    assert.ok(p.givenName.length > 0 && p.familyName.length > 0);
    assert.ok(groups.has(p.nameGroup));
    assert.ok(!blocked.has(`${p.givenName} ${p.familyName}`.toLowerCase()));
  }
  const nicknamed = world.players.filter((p) => p.nickname !== null).length;
  assert.ok(nicknamed > 0 && nicknamed < world.players.length * 0.25);
});

test('the block list is enforced', () => {
  const data: WorldData = {
    ...SAMPLE_DATA,
    names: {
      groups: [{ label: 'only', reviewed: true, given: ['Ahmed'], surnames: ['Musa', 'Bello'] }],
      urbanGiven: ['Ahmed'],
      nicknames: ['Skillz'],
      blocklist: ['ahmed musa'],
    },
  };
  const w = generateWorld(
    { ...data, localities: SAMPLE_LOCALITIES_FOR_ONE_GROUP(data) },
    { seed: 'blocklist' },
  );
  for (const p of w.players) assert.notEqual(`${p.givenName} ${p.familyName}`.toLowerCase(), 'ahmed musa');
});

function SAMPLE_LOCALITIES_FOR_ONE_GROUP(data: WorldData) {
  return data.localities.map((l) => ({ ...l, ethnic: { only: 1 } }));
}

test('unreviewed name groups are refused unless explicitly allowed', () => {
  assert.throws(() => generateWorld(SAMPLE_DATA, { seed: 'x' }), /reviewed/i);
  assert.doesNotThrow(() => generateWorld(SAMPLE_DATA, { seed: 'x', allowUnreviewed: true }));
});

test('too few localities is an error', () => {
  const small: WorldData = { ...SAMPLE_DATA, localities: SAMPLE_DATA.localities.slice(0, 5) };
  assert.throws(() => generateWorld(small, OPTIONS), /localities/);
});

// ---- Independence rule (D-032): ability never depends on name group or appearance ----

test('changing the name lists changes names but never skills, potential, bloom or traits', () => {
  const altered: WorldData = {
    ...SAMPLE_DATA,
    names: {
      ...SAMPLE_DATA.names,
      urbanGiven: ['Zed', 'Ace', 'Sky'],
      groups: SAMPLE_DATA.names.groups.map((g) => ({ ...g, given: [...g.given].reverse().slice(0, 4) })),
    },
  };
  const other = generateWorld(altered, OPTIONS);
  assert.equal(other.players.length, world.players.length);
  let namesChanged = 0;
  for (let i = 0; i < world.players.length; i++) {
    const a = world.players[i];
    const b = other.players[i];
    assert.deepEqual(b.skills, a.skills);
    assert.equal(b.potentialSI, a.potentialSI);
    assert.equal(b.bloom, a.bloom);
    assert.deepEqual(b.traits, a.traits);
    assert.deepEqual(b.positions, a.positions);
    assert.equal(b.appearanceSeed, a.appearanceSeed);
    if (b.givenName !== a.givenName) namesChanged++;
  }
  assert.ok(namesChanged > world.players.length / 2);
});

test('average ability is statistically the same across name groups and bloom profiles', () => {
  const outfield = world.players.filter((p) => p.roleGroup === 'outfield');
  const overall = mean(outfield.map((p) => p.skillIndex));
  const spread = sd(outfield.map((p) => p.skillIndex));
  for (const key of ['nameGroup', 'bloom'] as const) {
    const labels = [...new Set(outfield.map((p) => p[key]))];
    for (const label of labels) {
      const group = outfield.filter((p) => p[key] === label).map((p) => p.skillIndex);
      const tolerance = (4 * spread) / Math.sqrt(group.length);
      assert.ok(
        Math.abs(mean(group) - overall) < tolerance,
        `${key}=${label}: mean ${mean(group).toFixed(1)} vs overall ${overall.toFixed(1)} (tolerance ${tolerance.toFixed(1)})`,
      );
    }
  }
});
