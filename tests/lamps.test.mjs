// Tests for the plaza lamp module: the shared post positions, the wick-round
// hotspot derived from them, and the trimmed-wick glow. Pure logic only, so it
// runs under plain `node --test` with no browser.
import test from 'node:test';
import assert from 'node:assert/strict';

import { PLAZA_LAMPS, WICKS_LAMP, WICKS_SPOT, WICKS_GLOW, wickGlow } from '../src/lamps.js';
import { createInitialState, setFlag } from '../src/state.js';

const EXPECTED = [[7, 7], [-7, 7], [7, -7], [-7, -7]];

/** Coordinate pairs as sorted "x,z" strings, so order does not matter. */
function asKeySet(points) {
  return points.map((p) => `${p.x},${p.z}`).sort();
}

test('the plaza has exactly four lamp posts at the four corners', () => {
  assert.equal(PLAZA_LAMPS.length, 4);
  for (const lamp of PLAZA_LAMPS) {
    assert.ok(Number.isFinite(lamp.x), `lamp x is finite: ${lamp.x}`);
    assert.ok(Number.isFinite(lamp.z), `lamp z is finite: ${lamp.z}`);
  }
  const actual = asKeySet(PLAZA_LAMPS);
  const expected = asKeySet(EXPECTED.map(([x, z]) => ({ x, z })));
  assert.deepEqual(actual, expected);
  // Shipped constant tables are frozen so a later round cannot mutate them into
  // disagreeing with the meshes world.js already built (house convention, see
  // tests/mist.test.mjs and the other seam suites).
  assert.ok(Object.isFrozen(PLAZA_LAMPS), 'PLAZA_LAMPS is frozen');
  assert.ok(PLAZA_LAMPS.every(Object.isFrozen), 'every plaza lamp entry is frozen');
  assert.ok(Object.isFrozen(WICKS_LAMP), 'WICKS_LAMP is frozen');
  assert.ok(Object.isFrozen(WICKS_SPOT), 'WICKS_SPOT is frozen');
  assert.ok(Object.isFrozen(WICKS_GLOW), 'WICKS_GLOW is frozen');
});

test('the wick hotspot sits on a real lamp and stays post-side', () => {
  const onLamp = PLAZA_LAMPS.some((lamp) => Math.hypot(lamp.x - WICKS_SPOT.x, lamp.z - WICKS_SPOT.z) === 0);
  assert.ok(onLamp, 'WICKS_SPOT must be exactly on a PLAZA_LAMPS position');
  assert.ok(WICKS_SPOT.range > 0, 'range must reach the player');
  assert.ok(WICKS_SPOT.range <= 3, 'range must not become a plaza-wide hotspot');
  // The post collider is +-0.2 m; 2.2 m is arm's reach past it, not the centre
  // of the square.
  assert.equal(WICKS_SPOT.range, 2.2);
});

test('WICKS_LAMP is one of the real plaza posts', () => {
  const match = PLAZA_LAMPS.some((lamp) => lamp.x === WICKS_LAMP.x && lamp.z === WICKS_LAMP.z);
  assert.ok(match, 'WICKS_LAMP must be a member of PLAZA_LAMPS');
  // And the derived hotspot really is that post.
  assert.equal(WICKS_SPOT.x, WICKS_LAMP.x);
  assert.equal(WICKS_SPOT.z, WICKS_LAMP.z);
});

test('a fresh save at dusk is untrimmed and burns at normal brightness', () => {
  const state = createInitialState();
  const glow = wickGlow(state, 'dusk');
  assert.equal(glow.trimmed, false);
  assert.equal(glow.lightScale, 1);
  assert.equal(glow.emissiveScale, 1);
});

test('trimmed wicks brighten the lamps at dusk and night only', () => {
  const state = createInitialState();
  setFlag(state, 'wicksTrimmed', true);

  for (const phase of ['dusk', 'night']) {
    const glow = wickGlow(state, phase);
    assert.equal(glow.trimmed, true, `trimmed at ${phase}`);
    assert.equal(glow.lightScale, WICKS_GLOW.lightScale, `light at ${phase}`);
    assert.equal(glow.emissiveScale, WICKS_GLOW.emissiveScale, `emissive at ${phase}`);
  }

  for (const phase of ['day', 'dawn']) {
    const glow = wickGlow(state, phase);
    assert.equal(glow.trimmed, true, `still trimmed in ${phase}`);
    assert.equal(glow.lightScale, 1, `no extra light in ${phase}`);
    assert.equal(glow.emissiveScale, 1, `no extra emissive in ${phase}`);
  }
});

test('wickGlow is total on hostile state and phase', () => {
  const hostile = new Proxy({}, {
    get() {
      throw new Error('sprung');
    }
  });
  const cases = [
    [undefined, undefined],
    [null, 'dusk'],
    [{}, 'night'],
    [{ flags: 'nope' }, 'dusk'],
    [{ flags: null }, 'night'],
    [hostile, 'dusk']
  ];
  for (const [state, phase] of cases) {
    let glow;
    assert.doesNotThrow(() => {
      glow = wickGlow(state, phase);
    }, 'wickGlow must never throw');
    assert.equal(typeof glow.trimmed, 'boolean');
    assert.ok(Number.isFinite(glow.lightScale), 'lightScale is finite');
    assert.ok(Number.isFinite(glow.emissiveScale), 'emissiveScale is finite');
    // A hostile state never counts as trimmed, so the lamps stay normal.
    assert.equal(glow.trimmed, false);
    assert.equal(glow.lightScale, 1);
    assert.equal(glow.emissiveScale, 1);
  }

  // Arbitrary phase values must not throw or leak NaN either.
  for (const phase of [undefined, 42, {}, [], true]) {
    const glow = wickGlow(createInitialState(), phase);
    assert.equal(typeof glow.trimmed, 'boolean');
    assert.ok(Number.isFinite(glow.lightScale));
    assert.ok(Number.isFinite(glow.emissiveScale));
  }
});

test('wickGlow is deterministic on the same inputs', () => {
  const a = createInitialState();
  const b = createInitialState();
  assert.deepEqual(wickGlow(a, 'night'), wickGlow(b, 'night'));

  setFlag(a, 'wicksTrimmed', true);
  setFlag(b, 'wicksTrimmed', true);
  assert.deepEqual(wickGlow(a, 'dusk'), wickGlow(b, 'dusk'));
});
