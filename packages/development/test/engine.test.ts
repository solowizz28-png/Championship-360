
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ageDevelopmentMultiplier,
  applyDailyCondition,
  applyDailyLoads,
  OUTFIELD_DRILLS,
  processTrainingWeek,
  weeklyWorkload,
  weeklyXP,
  type DevelopmentPlayer,
  type RandomSource,
} from '../src/engine.ts';

import {
  GK_SKILLS,
  OUTFIELD_SKILLS,
} from '../../rules/src/data.ts';

function makeRandom(
  nextValue = 0.99,
  pickedIndex = 0,
  integerValue = 20,
): RandomSource {
  return {
    next: () => nextValue,
    int: (min, max) => Math.min(max, Math.max(min, integerValue)),
    pick: (items) => items[pickedIndex % items.length],
  };
}

function makeOutfieldPlayer(
  overrides: Partial<DevelopmentPlayer> = {},
): DevelopmentPlayer {
  const skills = Object.fromEntries(
    OUTFIELD_SKILLS.map((skill) => [skill, 5]),
  );

  return {
    age: 20,
    roleGroup: 'outfield',
    primaryPosition: 'ST',
    skills,
    potentialSI: 900,
    bloomProfile: 'mid',
    traits: {
      naturalFitness: 5,
      injuryProneness: 5,
      professionalism: 5,
    },
    fitness: 100,
    fatigue: 0,
    ...overrides,
  };
}

function makeGoalkeeper(
  overrides: Partial<DevelopmentPlayer> = {},
): DevelopmentPlayer {
  const skills = Object.fromEntries(
    GK_SKILLS.map((skill) => [skill, 5]),
  );

  return {
    age: 20,
    roleGroup: 'gk',
    primaryPosition: 'GK',
    skills,
    potentialSI: 900,
    bloomProfile: 'mid',
    traits: {
      naturalFitness: 5,
      injuryProneness: 5,
      professionalism: 5,
    },
    fitness: 100,
    fatigue: 0,
    ...overrides,
  };
}

test('age multipliers follow the approved development curve', () => {
  const cases: Array<[number, number]> = [
    [15, 1.20],
    [17, 1.20],
    [18, 1.15],
    [20, 1.15],
    [21, 1.05],
    [23, 1.05],
    [24, 0.90],
    [26, 0.90],
    [27, 0.72],
    [29, 0.72],
    [30, 0.50],
    [32, 0.50],
    [33, 0.30],
    [40, 0.30],
  ];

  for (const [age, expected] of cases) {
    assert.equal(ageDevelopmentMultiplier(age), expected);
  }
});

test('each outfield assignment consumes 25 workload units', () => {
  assert.equal(weeklyWorkload([]), 0);
  assert.equal(weeklyWorkload(['finishing']), 25);
  assert.equal(weeklyWorkload(['finishing', 'passing']), 50);
  assert.equal(
    weeklyWorkload([
      'finishing',
      'passing',
      'speed',
      'defending',
    ]),
    100,
  );
});

test('six assignments are allowed but a seventh is rejected', () => {
  const six = [
    'finishing',
    'passing',
    'speed',
    'defending',
    'heading',
    'vision',
  ] as const;

  assert.equal(weeklyWorkload(six), 150);

  assert.throws(
    () =>
      weeklyWorkload([
        ...six,
        'crossing',
      ]),
    /cannot exceed 150/,
  );
});

test('unknown training drills are rejected', () => {
  assert.throws(
    () => weeklyWorkload(['notARealDrill' as never]),
    /Unknown training drill/,
  );
});

test('every outfield drill distributes exactly 100 percent', () => {
  for (const [name, targets] of Object.entries(OUTFIELD_DRILLS)) {
    const total = targets.reduce(
      (sum, [, percentage]) => sum + percentage,
      0,
    );

    assert.equal(total, 100, `${name} must total 100%`);
  }
});

test('weekly XP matches the approved baseline equation', () => {
  const player = makeOutfieldPlayer();

  assert.equal(weeklyXP(player, 0), 0);
  assert.ok(Math.abs(weeklyXP(player, 100) - 9.2) < 1e-10);
});

test('workload above 100 receives the overload penalty', () => {
  const player = makeOutfieldPlayer();

  const normal = weeklyXP(player, 100);
  const overloaded = weeklyXP(player, 125);

  assert.ok(overloaded < normal);
  assert.ok(Math.abs(overloaded - 6.44) < 1e-10);
});

test('weekly XP is reduced by lower fitness and higher fatigue', () => {
  const baseline = makeOutfieldPlayer();
  const reducedCondition = makeOutfieldPlayer({
    fitness: 50,
    fatigue: 80,
  });

  assert.ok(
    weeklyXP(reducedCondition, 100) <
    weeklyXP(baseline, 100),
  );
});

test('weekly XP rejects invalid workloads', () => {
  const player = makeOutfieldPlayer();

  assert.throws(() => weeklyXP(player, -1), /workload/);
  assert.throws(() => weeklyXP(player, 151), /workload/);
});

test('outfield XP is allocated according to the selected drill', () => {
  const result = processTrainingWeek(
    makeOutfieldPlayer(),
    ['finishing'],
    makeRandom(),
  );

  const total = Object.values(result.xpBySkill).reduce(
    (sum, value) => sum + value,
    0,
  );

  assert.ok(Math.abs(total - result.xpEarned) < 1e-10);

  assert.ok(result.xpBySkill.finishing > 0);
  assert.ok(result.xpBySkill.offTheBall > 0);
  assert.ok(result.xpBySkill.composure > 0);
  assert.ok(result.xpBySkill.firstTouch > 0);

  assert.equal(result.xpBySkill.passing, 0);
  assert.equal(result.workload, 25);
});

test('goalkeepers receive an automatic 100-unit programme', () => {
  const result = processTrainingWeek(
    makeGoalkeeper(),
    [],
    makeRandom(),
  );

  assert.equal(result.workload, 100);

  const total = Object.values(result.xpBySkill).reduce(
    (sum, value) => sum + value,
    0,
  );

  assert.ok(Math.abs(total - result.xpEarned) < 1e-10);
  assert.ok(result.xpEarned > 0);

  for (const skill of GK_SKILLS) {
    assert.ok(skill in result.xpBySkill);
  }
});

test('goalkeepers cannot receive manual outfield drills', () => {
  assert.throws(
    () =>
      processTrainingWeek(
        makeGoalkeeper(),
        ['finishing'],
        makeRandom(),
      ),
    /automatic programme/,
  );
});

test('XP below one skill point is carried forward in the bank', () => {
  const player = makeOutfieldPlayer();

  const first = processTrainingWeek(
    player,
    ['finishing'],
    makeRandom(),
  );

  assert.equal(first.skillChanges.length, 0);
  assert.ok((first.player.xpBank?.finishing ?? 0) > 0);

  const second = processTrainingWeek(
    first.player,
    ['finishing'],
    makeRandom(),
  );

  assert.ok(
    (second.player.xpBank?.finishing ?? 0) >
    (first.player.xpBank?.finishing ?? 0),
  );
});

test('potential SI prevents skill increases beyond the ceiling', () => {
  const player = makeOutfieldPlayer({
    potentialSI: 500,
    xpBank: {
      finishing: 100,
    },
  });

  const result = processTrainingWeek(
    player,
    ['finishing'],
    makeRandom(),
  );

  assert.equal(result.player.skills.finishing, 5);
  assert.ok(
    (result.player.xpBank?.finishing ?? 0) >= 100,
  );
});

test('a skill already at 10 cannot increase further', () => {
  const player = makeOutfieldPlayer({
    skills: {
      ...makeOutfieldPlayer().skills,
      finishing: 10,
    },
    xpBank: {
      finishing: 90,
    },
  });

  const result = processTrainingWeek(
    player,
    ['finishing'],
    makeRandom(),
  );

  assert.equal(result.player.skills.finishing, 10);
  assert.equal(result.player.xpBank?.finishing, 0);
});

test('blooming can occur inside the eligible age window', () => {
  const result = processTrainingWeek(
    makeOutfieldPlayer({ age: 20 }),
    ['finishing', 'passing'],
    makeRandom(0, 0, 25),
  );

  assert.equal(result.extraordinaryBloom, true);
  assert.equal(result.bloomBonusXP, 25);
  assert.ok(result.xpEarned > 0);
});

test('blooming does not occur outside the player age window', () => {
  const result = processTrainingWeek(
    makeOutfieldPlayer({ age: 18 }),
    ['finishing', 'passing'],
    makeRandom(0, 0, 25),
  );

  assert.equal(result.extraordinaryBloom, false);
  assert.equal(result.bloomBonusXP, 0);
});

test('blooming does not occur below 50 workload units', () => {
  const result = processTrainingWeek(
    makeOutfieldPlayer(),
    ['finishing'],
    makeRandom(0, 0, 25),
  );

  assert.equal(result.extraordinaryBloom, false);
});

test('injured players are excluded from extraordinary blooming', () => {
  const result = processTrainingWeek(
    makeOutfieldPlayer(),
    ['finishing', 'passing'],
    makeRandom(0, 0, 25),
    true,
  );

  assert.equal(result.extraordinaryBloom, false);
});

test('daily condition applies the approved fitness and fatigue equations', () => {
  const result = applyDailyCondition(
    100,
    0,
    {
      naturalFitness: 5,
      injuryProneness: 5,
    },
    100,
    {
      trainingUnits: 10,
      matchMinutes: 30,
      matchIntensity: 1,
    },
    makeRandom(),
  );

  assert.ok(Math.abs(result.fatigue - 2.95) < 1e-10);
  assert.ok(Math.abs(result.fitness - 99.57) < 1e-10);
  assert.equal(result.injuredToday, false);
});

test('daily injury probability follows the approved baseline', () => {
  const result = applyDailyCondition(
    100,
    0,
    {
      naturalFitness: 5,
      injuryProneness: 5,
    },
    100,
    {
      trainingUnits: 0,
      matchMinutes: 0,
      matchIntensity: 0,
    },
    makeRandom(),
  );

  assert.ok(
    Math.abs(result.injuryProbability - 0.00002) < 1e-12,
  );
});

test('an injury event applies an eight-point fitness penalty', () => {
  const result = applyDailyCondition(
    100,
    0,
    {
      naturalFitness: 5,
      injuryProneness: 5,
    },
    100,
    {
      trainingUnits: 0,
      matchMinutes: 0,
      matchIntensity: 0,
    },
    makeRandom(0),
  );

  assert.equal(result.injuredToday, true);
  assert.equal(result.fitness, 92);
});

test('fitness and fatigue are clamped to their valid range', () => {
  const result = applyDailyCondition(
    100,
    100,
    {
      naturalFitness: 10,
      injuryProneness: 10,
    },
    150,
    {
      trainingUnits: 100,
      matchMinutes: 200,
      matchIntensity: 2,
    },
    makeRandom(),
  );

  assert.ok(result.fitness >= 0 && result.fitness <= 100);
  assert.ok(result.fatigue >= 0 && result.fatigue <= 100);
});

test('daily loads process each day and return a weekly summary', () => {
  const player = makeOutfieldPlayer();

  const result = applyDailyLoads(
    player,
    100,
    [
      { trainingUnits: 10, matchMinutes: 0, matchIntensity: 1 },
      { trainingUnits: 10, matchMinutes: 0, matchIntensity: 1 },
      { trainingUnits: 0, matchMinutes: 90, matchIntensity: 1 },
    ],
    makeRandom(),
  );

  assert.equal(result.daily.length, 3);
  assert.equal(result.injuryDays, 0);
  assert.ok(result.fitness >= 0 && result.fitness <= 100);
  assert.ok(result.fatigue >= 0 && result.fatigue <= 100);
});

test('weekly report reflects the processed development result', () => {
  const result = processTrainingWeek(
    makeOutfieldPlayer(),
    ['finishing', 'passing'],
    makeRandom(),
  );

  assert.equal(result.report.age, 20);
  assert.equal(result.report.workload, result.workload);
  assert.equal(result.report.xpEarned, result.xpEarned);
  assert.deepEqual(
    result.report.skillChanges,
    result.skillChanges,
  );
  assert.equal(
    result.report.extraordinaryBloom,
    result.extraordinaryBloom,
  );
});

test('invalid player age is rejected', () => {
  assert.throws(
    () =>
      weeklyXP(
        makeOutfieldPlayer({ age: 14 }),
        100,
      ),
    /age must be between 15 and 100/,
  );
});

test('invalid skill values are rejected', () => {
  const player = makeOutfieldPlayer({
    skills: {
      ...makeOutfieldPlayer().skills,
      finishing: 11,
    },
  });

  assert.throws(
    () => weeklyXP(player, 100),
    /must be an integer from 1 to 10/,
  );
});

test('goalkeeper and outfield roles cannot be mixed', () => {
  assert.throws(
    () =>
      weeklyXP(
        makeOutfieldPlayer({
          primaryPosition: 'GK',
        }),
        100,
      ),
    /roleGroup and primaryPosition do not match/,
  );
});

test('invalid player traits are rejected', () => {
  assert.throws(
    () =>
      weeklyXP(
        makeOutfieldPlayer({
          traits: {
            naturalFitness: 5,
            injuryProneness: 5,
            professionalism: 11,
          },
        }),
        100,
      ),
    /professionalism must be an integer from 1 to 10/,
  );
});

test('negative XP bank values are rejected', () => {
  assert.throws(
    () =>
      weeklyXP(
        makeOutfieldPlayer({
          xpBank: { finishing: -1 },
        }),
        100,
      ),
    /non-negative number/,
  );
});
