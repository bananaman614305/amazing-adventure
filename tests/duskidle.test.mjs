// The dusk light's phase predicate and its one shared observation. Pure, so no
// browser needed: the predicate is a boolean and the opener is a string.
import test from 'node:test';
import assert from 'node:assert/strict';

import { lanternsAlight, lanternOpening } from '../src/duskidle.js';

/**
 * The same seeded PRNG the rest of the repo uses. Copied rather than imported so
 * the test pins the exact draw order the module consumes: two fresh generators
 * with the same seed must give the module the same sequence.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = () => mulberry32(0x5eed);

test('lanternsAlight is true exactly at dusk and night', () => {
  assert.equal(lanternsAlight('dusk'), true, 'dusk');
  assert.equal(lanternsAlight('night'), true, 'night');
  assert.equal(lanternsAlight('dawn'), false, 'dawn');
  assert.equal(lanternsAlight('day'), false, 'day');
});

test('lanternsAlight is total on hostile phase input', () => {
  for (const junk of [null, undefined, {}, 7, NaN, true, ['dusk'], Symbol('dusk')]) {
    // Never throws, and a non-string is always false.
    assert.equal(lanternsAlight(junk), false, `phase ${String(junk)} is not alight`);
  }
});

test('lanternOpening returns a bank line with a real rng', () => {
  const opening = lanternOpening(rng());
  assert.equal(typeof opening, 'string');
  assert.ok(opening.length > 0, 'a real observation, not an empty string');
  assert.ok(!/NaN|undefined|null/.test(opening), 'no sentinel text: ' + opening);
});

test('lanternOpening is deterministic per seed', () => {
  const a = lanternOpening(mulberry32(1));
  const b = lanternOpening(mulberry32(1));
  assert.equal(a, b, 'same seed, same line');
});

test('lanternOpening never throws on a hostile rng', () => {
  const cases = [
    ['null', null],
    ['undefined', undefined],
    ['a number', 0.5],
    ['NaN', NaN],
    ['a throwing function', () => { throw new Error('hostile'); }]
  ];
  for (const [name, bad] of cases) {
    const opening = lanternOpening(bad);
    assert.equal(typeof opening, 'string', `${name} rng still yields a line`);
    assert.ok(!/NaN|undefined|null/.test(opening), `${name} rng has no sentinel text`);
  }
});