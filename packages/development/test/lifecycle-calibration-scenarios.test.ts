
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createLifecycleCalibrationScenarios,
} from '../src/lifecycle-calibration-scenarios.ts';

test('creates all nine ageing and retirement combinations', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  assert.equal(scenarios.length, 9);

  assert.equal(
    new Set(scenarios.map((scenario) => scenario.id)).size,
    9,
  );
});

test('includes all three ageing profiles', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  const ageingVersions = new Set(
    scenarios.map(
      (scenario) => scenario.ageingRules.version,
    ),
  );

  assert.deepEqual(
    [...ageingVersions].sort(),
    [
      'calibration-ageing-accelerated-v1',
      'calibration-ageing-balanced-v1',
      'calibration-ageing-conservative-v1',
    ],
  );
});

test('includes all three retirement profiles', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  const retirementVersions = new Set(
    scenarios.map(
      (scenario) => scenario.retirementRules.version,
    ),
  );

  assert.deepEqual(
    [...retirementVersions].sort(),
    [
      'calibration-retirement-balanced-v1',
      'calibration-retirement-conservative-v1',
      'calibration-retirement-early-v1',
    ],
  );
});

test('accelerated ageing has higher pressure than balanced ageing', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  const balanced = scenarios.find(
    (scenario) => scenario.id === 'balanced-ageing_balanced-retirement',
  );

  const accelerated = scenarios.find(
    (scenario) => scenario.id === 'accelerated-ageing_balanced-retirement',
  );

  assert.ok(balanced);
  assert.ok(accelerated);

  assert.ok(
    accelerated.ageingRules.annualPressure.outfield.physical >
      balanced.ageingRules.annualPressure.outfield.physical,
  );

  assert.ok(
    accelerated.ageingRules.annualPressure.outfield.technical >
      balanced.ageingRules.annualPressure.outfield.technical,
  );
});

test('retirement profiles increase or reduce base probabilities as intended', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  const later = scenarios.find(
    (scenario) => scenario.id === 'balanced-ageing_conservative-retirement',
  );

  const balanced = scenarios.find(
    (scenario) => scenario.id === 'balanced-ageing_balanced-retirement',
  );

  const earlier = scenarios.find(
    (scenario) => scenario.id === 'balanced-ageing_early-retirement',
  );

  assert.ok(later);
  assert.ok(balanced);
  assert.ok(earlier);

  const laterProbability = later.retirementRules.ageBands.find(
    (band) => band.fromAge === 40,
  )?.probability;

  const balancedProbability = balanced.retirementRules.ageBands.find(
    (band) => band.fromAge === 40,
  )?.probability;

  const earlierProbability = earlier.retirementRules.ageBands.find(
    (band) => band.fromAge === 40,
  )?.probability;

  assert.ok(laterProbability !== undefined);
  assert.ok(balancedProbability !== undefined);
  assert.ok(earlierProbability !== undefined);

  assert.ok(laterProbability < balancedProbability);
  assert.ok(balancedProbability < earlierProbability);
});

test('goalkeepers have a separate, slower ageing profile', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  for (const scenario of scenarios) {
    const outfield = scenario.ageingRules.annualPressure.outfield;
    const goalkeeper = scenario.ageingRules.annualPressure.gk;

    assert.ok(
      goalkeeper.physical < outfield.physical,
    );

    assert.ok(
      goalkeeper.technical < outfield.technical,
    );

    assert.ok(
      goalkeeper.mental < outfield.mental,
    );
  }
});

test('goalkeepers have a lower retirement multiplier', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  for (const scenario of scenarios) {
    assert.ok(
      scenario.retirementRules.roleMultipliers.gk <
        scenario.retirementRules.roleMultipliers.outfield,
    );
  }
});

test('no candidate profile forces retirement at a fixed age', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  for (const scenario of scenarios) {
    const finalBand =
      scenario.retirementRules.ageBands[
        scenario.retirementRules.ageBands.length - 1
      ];

    assert.ok(finalBand.probability < 1);
  }
});

test('each scenario receives independent ruleset objects', () => {
  const scenarios = createLifecycleCalibrationScenarios();

  const first = scenarios[0];
  const second = scenarios[1];

  assert.notEqual(
    first.ageingRules,
    second.ageingRules,
  );

  assert.notEqual(
    first.retirementRules,
    second.retirementRules,
  );

  assert.notEqual(
    first.ageingRules.annualPressure,
    second.ageingRules.annualPressure,
  );

  assert.notEqual(
    first.retirementRules.ageBands,
    second.retirementRules.ageBands,
  );
});

test('repeated catalogue generation produces identical scenarios', () => {
  assert.deepEqual(
    createLifecycleCalibrationScenarios(),
    createLifecycleCalibrationScenarios(),
  );
});
