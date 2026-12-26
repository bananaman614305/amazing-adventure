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
    t ^= t + Math.imul(t ^ (t >>> 7), t + 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = () => mulberry32(0x5eed);
const fresh = () => ({ flags: {} });
const lit = () => ({ flags: { laneLanternsLit: true } });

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

test('a fresh state at dusk or night deals only from the DARK bank', () => {
  const dark = [
    'The lanterns have lit. Gold across the whole plaza, and the lane dark below it.',
    'The lanterns are up. Four of them, steady, and the market lane staying dark on purpose.'
  ];
  for (const phase of ['dusk', 'night']) {
    for (let seed = 0; seed < 64; seed += 1) {
      const opening = lanternOpening(fresh(), phase, mulberry32(seed));
      assert.ok(dark.includes(opening), `seed ${seed} at ${phase}: ${opening}`);
    }
  }
});

test('a state with the laneLanternsLit flag at dusk or night deals only from the LIT bank', () => {
  const litBank = [
    'Look at them go — every one of the four, at once, like they were waiting for the dusk.',
    'Gold for about a minute and then the dark takes it. Everything does that here.',
    'There they go. I count them every dusk, and all four answered tonight.'
  ];
  for (const phase of ['dusk', 'night']) {
    for (let seed = 0; seed < 64; seed += 1) {
      const opening = lanternOpening(lit(), phase, mulberry32(seed));
      assert.ok(litBank.includes(opening), `seed ${seed} at ${phase}: ${opening}`);
    }
  }
});

test('day and dawn always deal from the DARK bank, however the flag reads', () => {
  const dark = [
    'The lanterns have lit. Gold across the whole plaza, and the lane dark below it.',
    'The lanterns are up. Four of them, steady, and the market lane staying dark on purpose.'
  ];
  for (const phase of ['day', 'dawn']) {
    for (let seed = 0; seed < 64; seed += 1) {
      const flagged = lanternOpening(lit(), phase, mulberry32(seed));
      assert.ok(dark.includes(flagged), `seed ${seed} at ${phase} with the flag set: ${flagged}`);
      const freshLine = lanternOpening(fresh(), phase, mulberry32(seed));
      assert.ok(dark.includes(freshLine), `seed ${seed} at ${phase}: ${freshLine}`);
    }
  }
});

test('lanternOpening is deterministic per seed', () => {
  const a = lanternOpening(fresh(), 'dusk', mulberry32(1));
  const b = lanternOpening(fresh(), 'dusk', mulberry32(1));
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
    const opening = lanternOpening(fresh(), 'dusk', bad);
    assert.equal(typeof opening, 'string', `${name} rng still yields a line`);
    assert.ok(!/NaN|undefined|null/.test(opening), `${name} rng has no sentinel text`);
  }
});

test('a hostile state never throws and always deals DARK', () => {
  const junk = [null, undefined, 7, 'state', NaN, true, Symbol('state')];
  for (const state of junk) {
    for (const phase of ['dusk', 'night']) {
      for (let seed = 0; seed < 8; seed += 1) {
        const opening = lanternOpening(state, phase, mulberry32(seed));
        assert.equal(typeof opening, 'string', `state ${String(state)} still yields a line`);
        assert.ok(opening.includes('lantern'), `state ${String(state)} at ${phase}: ${opening}`);
      }
    }
  }
});

test('the DARK bank keeps the lane-dark lines and the LIT bank never claims the lane dark', () => {
  // Deal every index of both banks out of the module and read the actual
  // strings, so the banks can only drift from the truth the test pins here.
  const bank = (state) => {
    const lines = new Set();
    for (let seed = 0; seed < 4096; seed += 1) {
      lines.add(lanternOpening(state, 'dusk', mulberry32(seed)));
    }
    return lines;
  };
  const dark = bank(fresh());
  const litBank = bank(lit());
  assert.ok(dark.has('The lanterns are up. Four of them, steady, and the market lane staying dark on purpose.'),
    'the index-3 line about the lane staying dark is in the DARK bank');
  assert.ok(dark.has('The lanterns have lit. Gold across the whole plaza, and the lane dark below it.'),
    'the plaza-lit-lane-dark line is in the DARK bank');
  for (const line of litBank) {
    assert.ok(!/lane dark|lane staying dark|lane dark below|staying dark/.test(line),
      `LIT bank never claims the lane dark: ${line}`);
  }
  assert.ok(litBank.has('There they go. I count them every dusk, and all four answered tonight.'),
    'a LIT-bank line is reachable');
});
