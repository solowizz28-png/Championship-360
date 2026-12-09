import test from 'node:test';
import assert from 'node:assert/strict';
import { generateName } from '../src/names.ts';
import { DEFAULT_CONFIG } from '../src/config.ts';
import { SAMPLE_DATA } from '../src/data/sample.ts';
import { rngFor } from '../src/prng.ts';
test('player surnames always come from the selected cultural name group', () => {
  const groups = SAMPLE_DATA.names.groups;
  for (const group of groups) {
    const locality = {
      name: `Test locality for ${group.label}`,
      state: 'Test',
      zone: 'Test',
      ethnic: { [group.label]: 1 },
    };
    for (let index = 0; index < 100; index++) {
      const generated = generateName(
        rngFor('same-group-name-test', group.label, index),
        locality,
        SAMPLE_DATA.names,
        groups,
        {
          ...DEFAULT_CONFIG,
          // Deliberately set this to 100% to prove the generator itself
          // prevents cross-group surname combinations.
          crossGroupChance: 1,
        },
      );
      assert.equal(generated.group, group.label);
      assert.ok(
        group.surnames.includes(generated.family),
        `${generated.group} name used a surname from another group: ${generated.family}`,
      );
      const givenParts = generated.given.split(' ');
      const isCulturalGiven = group.given.includes(givenParts[0]);
      const isUrbanGiven = SAMPLE_DATA.names.urbanGiven.includes(generated.given);
      const isCulturalWithUrbanMiddle =
        givenParts.length === 2 &&
        group.given.includes(givenParts[0]) &&
        SAMPLE_DATA.names.urbanGiven.includes(givenParts[1]);
      assert.ok(
        isCulturalGiven || isUrbanGiven || isCulturalWithUrbanMiddle,
        `Given name does not match the selected group or approved urban pool: ${generated.given}`,
      );
    }
  }
});
