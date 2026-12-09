
import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGERIA_DATA } from '../src/data/nigeria.ts';

const EXPECTED_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa',
  'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo',
  'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano',
  'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa',
  'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers',
  'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
  'Federal Capital Territory',
];

const EXPECTED_ZONES = [
  'North Central',
  'North East',
  'North West',
  'South East',
  'South South',
  'South West',
];

test('Nigeria dataset identifies the correct country', () => {
  assert.equal(NIGERIA_DATA.country, 'NG');
});

test('Nigeria dataset contains exactly 774 localities', () => {
  assert.equal(NIGERIA_DATA.localities.length, 774);
});

test('Nigeria dataset contains all 36 states and the FCT', () => {
  const states = [...new Set(
    NIGERIA_DATA.localities.map((locality) => locality.state),
  )].sort();

  assert.deepEqual(states, [...EXPECTED_STATES].sort());
  assert.equal(states.length, 37);
});

test('all six geopolitical zones are represented', () => {
  const zones = [...new Set(
    NIGERIA_DATA.localities.map((locality) => locality.zone),
  )].sort();

  assert.deepEqual(zones, [...EXPECTED_ZONES].sort());
});

test('every locality has a name, state and geopolitical zone', () => {
  for (const locality of NIGERIA_DATA.localities) {
    assert.ok(locality.name.trim().length > 0);
    assert.ok(locality.state.trim().length > 0);
    assert.ok(locality.zone.trim().length > 0);
  }
});

test('no locality is duplicated within the same state', () => {
  const keys = NIGERIA_DATA.localities.map(
    ({ state, name }) => `${state.toLowerCase()}|${name.toLowerCase()}`,
  );

  assert.equal(new Set(keys).size, keys.length);
});

test('every locality has a recognised geopolitical zone', () => {
  const validZones = new Set(EXPECTED_ZONES);

  for (const locality of NIGERIA_DATA.localities) {
    assert.ok(
      validZones.has(locality.zone),
      `${locality.state} has an unrecognised zone: ${locality.zone}`,
    );
  }
});

test('ethnic locality weights remain empty pending verification', () => {
  for (const locality of NIGERIA_DATA.localities) {
    assert.deepEqual(locality.ethnic, {});
  }
});

test('the three starter name groups remain explicitly unreviewed', () => {
  const groups = NIGERIA_DATA.names.groups;

  assert.deepEqual(
    groups.map((group) => group.label).sort(),
    ['hausa', 'igbo', 'yoruba'],
  );

  for (const group of groups) {
    assert.equal(group.reviewed, false);
    assert.ok(group.given.length > 0);
    assert.ok(group.surnames.length > 0);
  }
});

test('Nigeria world elements use the supported categories and valid colours', () => {
  const categories = new Set(['nature', 'astrology', 'culture']);

  assert.equal(NIGERIA_DATA.elements.length, 23);

  for (const element of NIGERIA_DATA.elements) {
    assert.ok(categories.has(element.category));
    assert.match(element.colourA, /^#[0-9A-F]{6}$/i);
    assert.match(element.colourB, /^#[0-9A-F]{6}$/i);
    assert.ok(Number.isInteger(element.glyph));
  }
});
