import { test } from 'node:test';
import assert from 'node:assert/strict';

import { canSteer } from '../src/guidedsteer.js';

test('steers when all conditions allow', () => {
  assert.equal(canSteer(true, false, false, false), true);
});

test('does not steer when player is frozen alone', () => {
  assert.equal(canSteer(true, true, false, false), false);
});

test('does not steer when dialogue is open alone', () => {
  assert.equal(canSteer(true, false, true, false), false);
});

test('does not steer when pause sheet is open alone', () => {
  assert.equal(canSteer(true, false, false, true), false);
});

test('does not steer when guidedActive is false regardless of others', () => {
  assert.equal(canSteer(false, false, false, false), false);
  assert.equal(canSteer(false, true, false, false), false);
  assert.equal(canSteer(false, false, true, false), false);
  assert.equal(canSteer(false, false, false, true), false);
  assert.equal(canSteer(false, true, true, true), false);
});

test('does not steer when all blocked conditions are set', () => {
  assert.equal(canSteer(true, true, true, true), false);
});

test('totality: junk inputs never throw and always return a boolean', () => {
  const junk = [undefined, null, NaN, 0, 1, '', 'true', {}, [], Symbol()];
  for (const guided of junk) {
    for (const frozen of junk) {
      for (const dialogue of junk) {
        for (const pause of junk) {
          const result = canSteer(guided, frozen, dialogue, pause);
          assert.equal(typeof result, 'boolean');
        }
      }
    }
  }
});

test('totality: all-undefined call never throws and returns a boolean', () => {
  const result = canSteer(undefined, undefined, undefined, undefined);
  assert.equal(typeof result, 'boolean');
  assert.equal(result, false);
});

test('defaults undefined to false', () => {
  // undefined guidedActive reads as "no guided walk" -> false
  assert.equal(canSteer(undefined, false, false, false), false);
  // undefined blocked states read as "not blocked" -> steers when active
  assert.equal(canSteer(true, undefined, undefined, undefined), true);
});

test('determinism: same inputs give same output across calls', () => {
  const cases = [
    [true, false, false, false],
    [true, true, false, false],
    [true, false, true, false],
    [true, false, false, true],
    [true, true, true, true],
    [false, false, false, false],
    [NaN, undefined, null, ''],
  ];
  for (const args of cases) {
    const first = canSteer(...args);
    for (let i = 0; i < 100; i++) {
      assert.equal(canSteer(...args), first);
    }
  }
});
