
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assessRetirement,
  type RetirementPlayer,
  type RetirementRules,
} from '../src/retirement.ts';

function makeRules(
  overrides: Partial<RetirementRules> = {},
): RetirementRules {
  return {
    version: 'test-retirement-v1',

    ageBands: [
      { fromAge: 15, probability: 0 },
      { fromAge: 30, probability: 0.05 },
      { fromAge: 35, probability: 0.15 },
      { fromAge: 40, probability: 0.3 },
    ],

    tendencyMultipliers: [
      0.5, 0.6, 0.7, 0.8, 0.9,
      1.0, 1.1, 1.2, 1.3, 1.4,
    ],

    roleMultipliers: {
      outfield: 1,
      gk: 0.8,
    },

    physicalConditionBands: [
      { minCondition: 0, multiplier: 1.5 },
      { minCondition: 50, multiplier: 1 },
      { minCondition: 80, multiplier: 0.8 },
    ],

    injuryBurdenMultiplier: 0.5,

    ...overrides,
  };
}

function makePlayer(
  overrides: Partial<RetirementPlayer> = {},
): RetirementPlayer {
  return {
    id: 'player-001',
    age: 35,
    roleGroup: 'outfield',
    retirementTendency: 5,
    physicalCondition: 70,
    injuryBurden: 0,
    ...overrides,
  };
}

test('retirement assessment returns the expected player and season identifiers', () => {
  const result = assessRetirement(
    makePlayer(),
    21,
    makeRules(),
  );

  assert.equal(result.playerId, 'player-001');
  assert.equal(result.incomingSeason, 21);
  assert.equal(result.rulesetVersion, 'test-retirement-v1');
});

test('age bands select the configured base retirement probability', () => {
  const rules = makeRules();

  const cases: Array<[number, number]> = [
    [15, 0],
    [25, 0],
    [29, 0],
    [30, 0.05],
    [34, 0.05],
    [35, 0.15],
    [39, 0.15],
    [40, 0.3],
    [55, 0.3],
    [75, 0.3],
  ];

  for (const [age, expected] of cases) {
    const result = assessRetirement(
      makePlayer({ age }),
      21,
      rules,
    );

    assert.equal(
      result.baseProbability,
      expected,
      `unexpected base probability at age ${age}`,
    );
  }
});

test('higher retirement tendency increases the configured multiplier', () => {
  const rules = makeRules();

  const low = assessRetirement(
    makePlayer({ retirementTendency: 1 }),
    21,
    rules,
  );

  const high = assessRetirement(
    makePlayer({ retirementTendency: 10 }),
    21,
    rules,
  );

  assert.equal(low.tendencyMultiplier, 0.5);
  assert.equal(high.tendencyMultiplier, 1.4);

  assert.ok(high.finalProbability > low.finalProbability);
});

test('goalkeepers use their separate retirement multiplier', () => {
  const rules = makeRules();

  const outfield = assessRetirement(
    makePlayer({ roleGroup: 'outfield' }),
    21,
    rules,
  );

  const goalkeeper = assessRetirement(
    makePlayer({ roleGroup: 'gk' }),
    21,
    rules,
  );

  assert.equal(outfield.roleMultiplier, 1);
  assert.equal(goalkeeper.roleMultiplier, 0.8);

  assert.ok(
    goalkeeper.finalProbability <
    outfield.finalProbability,
  );
});

test('physical condition selects the correct configured multiplier', () => {
  const rules = makeRules();

  const poor = assessRetirement(
    makePlayer({ physicalCondition: 20 }),
    21,
    rules,
  );

  const average = assessRetirement(
    makePlayer({ physicalCondition: 70 }),
    21,
    rules,
  );

  const strong = assessRetirement(
    makePlayer({ physicalCondition: 90 }),
    21,
    rules,
  );

  assert.equal(poor.physicalConditionMultiplier, 1.5);
  assert.equal(average.physicalConditionMultiplier, 1);
  assert.equal(strong.physicalConditionMultiplier, 0.8);

  assert.ok(poor.finalProbability > average.finalProbability);
  assert.ok(average.finalProbability > strong.finalProbability);
});

test('missing physical condition data applies no condition adjustment', () => {
  const result = assessRetirement(
    makePlayer({ physicalCondition: undefined }),
    21,
    makeRules(),
  );

  assert.equal(result.physicalConditionMultiplier, 1);
});

test('injury burden increases the configured retirement multiplier', () => {
  const rules = makeRules();

  const noInjuryBurden = assessRetirement(
    makePlayer({ injuryBurden: 0 }),
    21,
    rules,
  );

  const moderateBurden = assessRetirement(
    makePlayer({ injuryBurden: 0.5 }),
    21,
    rules,
  );

  const maximumBurden = assessRetirement(
    makePlayer({ injuryBurden: 1 }),
    21,
    rules,
  );

  assert.equal(noInjuryBurden.injuryHistoryMultiplier, 1);
  assert.equal(moderateBurden.injuryHistoryMultiplier, 1.25);
  assert.equal(maximumBurden.injuryHistoryMultiplier, 1.5);

  assert.ok(
    maximumBurden.finalProbability >
    moderateBurden.finalProbability,
  );
});

test('missing injury history applies no injury adjustment', () => {
  const result = assessRetirement(
    makePlayer({ injuryBurden: undefined }),
    21,
    makeRules(),
  );

  assert.equal(result.injuryHistoryMultiplier, 1);
});

test('final probability combines all configured influences', () => {
  const result = assessRetirement(
    makePlayer({
      age: 35,
      retirementTendency: 10,
      roleGroup: 'outfield',
      physicalCondition: 20,
      injuryBurden: 1,
    }),
    21,
    makeRules(),
  );

  // 0.15 × 1.4 × 1 × 1.5 × 1.5 = 0.4725
  assert.ok(
    Math.abs(result.finalProbability - 0.4725) < 1e-10,
  );
});

test('final retirement probability cannot exceed one', () => {
  const result = assessRetirement(
    makePlayer({
      age: 40,
      retirementTendency: 10,
      physicalCondition: 0,
      injuryBurden: 1,
    }),
    21,
          makeRules({ injuryBurdenMultiplier: 2 }),
  );

  assert.equal(result.finalProbability, 1);
});

test('zero base probability prevents retirement', () => {
  const result = assessRetirement(
    makePlayer({ age: 25 }),
    21,
    makeRules(),
  );

  assert.equal(result.finalProbability, 0);
  assert.equal(result.retires, false);
});

test('there is no mandatory retirement age', () => {
  const result = assessRetirement(
    makePlayer({
      age: 60,
      retirementTendency: 1,
    }),
    21,
    makeRules({
      ageBands: [
        { fromAge: 15, probability: 0 },
      ],
    }),
  );

  assert.equal(result.finalProbability, 0);
  assert.equal(result.retires, false);
});

test('the same player, season and ruleset produce the same deterministic roll', () => {
  const player = makePlayer();
  const rules = makeRules();

  const first = assessRetirement(player, 21, rules);
  const second = assessRetirement(player, 21, rules);

  assert.equal(
    first.deterministicRoll,
    second.deterministicRoll,
  );

  assert.equal(first.retires, second.retires);
  assert.equal(first.finalProbability, second.finalProbability);
});

test('deterministic roll is stable regardless of assessment order', () => {
  const rules = makeRules();

  const firstPlayer = makePlayer({ id: 'player-A' });
  const secondPlayer = makePlayer({ id: 'player-B' });

  const firstBefore = assessRetirement(
    firstPlayer,
    21,
    rules,
  );

  assessRetirement(secondPlayer, 21, rules);

  const firstAfter = assessRetirement(
    firstPlayer,
    21,
    rules,
  );

  assert.equal(
    firstBefore.deterministicRoll,
    firstAfter.deterministicRoll,
  );
});

test('different incoming seasons use different deterministic decision keys', () => {
  const player = makePlayer();
  const rules = makeRules();

  const firstSeason = assessRetirement(player, 21, rules);
  const secondSeason = assessRetirement(player, 22, rules);

  assert.notEqual(
    firstSeason.deterministicRoll,
    secondSeason.deterministicRoll,
  );
});

test('different ruleset versions use different deterministic decision keys', () => {
  const player = makePlayer();

  const first = assessRetirement(
    player,
    21,
    makeRules({ version: 'retirement-v1' }),
  );

  const second = assessRetirement(
    player,
    21,
    makeRules({ version: 'retirement-v2' }),
  );

  assert.notEqual(
    first.deterministicRoll,
    second.deterministicRoll,
  );
});

test('retirement assessment does not mutate the player', () => {
  const player = makePlayer();
  const original = { ...player };

  assessRetirement(player, 21, makeRules());

  assert.deepEqual(player, original);
});

test('invalid player identifiers are rejected', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer({ id: ' ' }),
        21,
        makeRules(),
      ),
    /player id is required/,
  );
});

test('invalid player ages are rejected', () => {
  for (const age of [14, 101, 25.5]) {
    assert.throws(
      () =>
        assessRetirement(
          makePlayer({ age }),
          21,
          makeRules(),
        ),
      /age must be an integer between 15 and 100/,
    );
  }
});

test('invalid retirement tendency values are rejected', () => {
  for (const retirementTendency of [0, 11, 5.5]) {
    assert.throws(
      () =>
        assessRetirement(
          makePlayer({ retirementTendency }),
          21,
          makeRules(),
        ),
      /retirementTendency must be an integer from 1 to 10/,
    );
  }
});

test('invalid physical condition values are rejected', () => {
  for (const physicalCondition of [-1, 101, NaN]) {
    assert.throws(
      () =>
        assessRetirement(
          makePlayer({ physicalCondition }),
          21,
          makeRules(),
        ),
      /physicalCondition must be between 0 and 100/,
    );
  }
});

test('invalid injury burden values are rejected', () => {
  for (const injuryBurden of [-0.1, 1.1, NaN]) {
    assert.throws(
      () =>
        assessRetirement(
          makePlayer({ injuryBurden }),
          21,
          makeRules(),
        ),
      /injuryBurden must be between 0 and 1/,
    );
  }
});

test('invalid incoming seasons are rejected', () => {
  for (const incomingSeason of [0, -1, 2.5]) {
    assert.throws(
      () =>
        assessRetirement(
          makePlayer(),
          incomingSeason,
          makeRules(),
        ),
      /incomingSeason must be a positive integer/,
    );
  }
});

test('retirement ruleset version is required', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({ version: ' ' }),
      ),
    /retirement ruleset version is required/,
  );
});

test('at least one age band is required', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({ ageBands: [] }),
      ),
    /at least one retirement age band is required/,
  );
});

test('age bands must begin at or before age fifteen', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          ageBands: [
            { fromAge: 16, probability: 0.1 },
          ],
        }),
      ),
    /first retirement age band must begin at or before age 15/,
  );
});

test('age bands must be in strictly increasing order', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          ageBands: [
            { fromAge: 15, probability: 0 },
            { fromAge: 35, probability: 0.1 },
            { fromAge: 30, probability: 0.2 },
          ],
        }),
      ),
    /strictly increasing valid ages/,
  );
});

test('age-band probabilities must be between zero and one', () => {
  for (const probability of [-0.1, 1.1, NaN]) {
    assert.throws(
      () =>
        assessRetirement(
          makePlayer(),
          21,
          makeRules({
            ageBands: [
              { fromAge: 15, probability },
            ],
          }),
        ),
      /retirement probabilities must be between 0 and 1/,
    );
  }
});

test('exactly ten tendency multipliers are required', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          tendencyMultipliers: [1, 1],
        }),
      ),
    /exactly ten retirement tendency multipliers are required/,
  );
});

test('negative tendency multipliers are rejected', () => {
  const multipliers = [
    1, 1, 1, 1, 1,
    1, 1, 1, 1, -1,
  ];

  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          tendencyMultipliers: multipliers,
        }),
      ),
    /retirement tendency multiplier must be a finite non-negative number/,
  );
});

test('negative role multipliers are rejected', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          roleMultipliers: {
            outfield: -1,
            gk: 1,
          },
        }),
      ),
    /outfield role multiplier must be a finite non-negative number/,
  );
});

test('physical-condition bands must begin at zero', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          physicalConditionBands: [
            { minCondition: 10, multiplier: 1 },
          ],
        }),
      ),
    /first physical-condition band must begin at zero/,
  );
});

test('physical-condition bands must be in strictly increasing order', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          physicalConditionBands: [
            { minCondition: 0, multiplier: 1 },
            { minCondition: 80, multiplier: 0.8 },
            { minCondition: 50, multiplier: 1.2 },
          ],
        }),
      ),
    /strictly increasing valid thresholds/,
  );
});

test('negative injury burden multiplier is rejected', () => {
  assert.throws(
    () =>
      assessRetirement(
        makePlayer(),
        21,
        makeRules({
          injuryBurdenMultiplier: -1,
        }),
      ),
    /injuryBurdenMultiplier must be a finite non-negative number/,
  );
});
