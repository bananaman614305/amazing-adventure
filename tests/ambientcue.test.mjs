import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AMBIENT_CUE,
  AMBIENT_CUE_GAIN,
  AMBIENT_CUE_RANGE,
  canAmbientCue
} from '../src/ambientcue.js';

// The ambient cue is the audible marker of an overheard exchange: a hearing
// player should know two NPCs are talking even though the pair has no voice in
// the soundscape. These tests hold the module to that contract — which cue, how
// loud, and when it is fair to play.

test('the cue is a real named cue in the soundscape table', () => {
  const fromCues = Object.keys({ talk: 1, choose: 1, close: 1, pickup: 1, quest: 1, refuse: 1, work: 1 });
  assert.ok(fromCues.includes(AMBIENT_CUE), `cue ${AMBIENT_CUE} should be a soundscape cue`);
});

test('the gain is a finite volume in the safe band', () => {
  assert.ok(Number.isFinite(AMBIENT_CUE_GAIN));
  assert.ok(AMBIENT_CUE_GAIN > 0 && AMBIENT_CUE_GAIN <= 0.14);
});

test('the range is a finite positive distance', () => {
  assert.ok(Number.isFinite(AMBIENT_CUE_RANGE));
  assert.ok(AMBIENT_CUE_RANGE > 0);
});

test('a pair exactly at the player cues', () => {
  assert.equal(canAmbientCue({ x: 0, z: 0 }, { x: 0, z: 0 }), true);
});

test('a pair just inside the range cues', () => {
  assert.equal(canAmbientCue({ x: AMBIENT_CUE_RANGE - 0.1, z: 0 }, { x: 0, z: 0 }), true);
});

test('a pair just outside the range does not cue', () => {
  assert.equal(canAmbientCue({ x: AMBIENT_CUE_RANGE + 0.1, z: 0 }, { x: 0, z: 0 }), false);
});

test('distance uses both axes, not just one', () => {
  assert.equal(canAmbientCue({ x: 3, z: 4 }, { x: 0, z: 0 }), true);
  assert.equal(canAmbientCue({ x: 4, z: 4 }, { x: 0, z: 0 }), false);
});

test('a custom range is respected', () => {
  assert.equal(canAmbientCue({ x: 2, z: 0 }, { x: 0, z: 0 }, 1), false);
  assert.equal(canAmbientCue({ x: 2, z: 0 }, { x: 0, z: 0 }, 3), true);
});

test('junk position reports false, never throws', () => {
  assert.equal(canAmbientCue(null, { x: 0, z: 0 }), false);
  assert.equal(canAmbientCue(undefined, { x: 0, z: 0 }), false);
  assert.equal(canAmbientCue(5, { x: 0, z: 0 }), false);
  assert.equal(canAmbientCue({ x: 'x', z: 'z' }, { x: 0, z: 0 }), false);
  assert.equal(canAmbientCue({ x: NaN, z: 0 }, { x: 0, z: 0 }), false);
  assert.equal(canAmbientCue({ x: Infinity, z: 0 }, { x: 0, z: 0 }), false);
});

test('junk player reports false, never throws', () => {
  assert.equal(canAmbientCue({ x: 0, z: 0 }, null), false);
  assert.equal(canAmbientCue({ x: 0, z: 0 }, undefined), false);
  assert.equal(canAmbientCue({ x: 0, z: 0 }, 5), false);
  assert.equal(canAmbientCue({ x: 0, z: 0 }, { x: NaN, z: 0 }), false);
  assert.equal(canAmbientCue({ x: 0, z: 0 }, { x: 0, z: Infinity }), false);
});

test('junk range falls back to the default', () => {
  assert.equal(canAmbientCue({ x: AMBIENT_CUE_RANGE - 0.1, z: 0 }, { x: 0, z: 0 }, NaN), true);
  assert.equal(canAmbientCue({ x: AMBIENT_CUE_RANGE - 0.1, z: 0 }, { x: 0, z: 0 }, -5), true);
  assert.equal(canAmbientCue({ x: AMBIENT_CUE_RANGE - 0.1, z: 0 }, { x: 0, z: 0 }, undefined), true);
});

test('the decision is total and deterministic', () => {
  for (let i = 0; i < 50; i += 1) {
    const pos = { x: i - 25, z: (i * 7) % 11 - 5 };
    const player = { x: i - 30, z: (i * 3) % 7 - 2 };
    const first = canAmbientCue(pos, player);
    const second = canAmbientCue(pos, player);
    assert.equal(first, second, `call ${i} not deterministic`);
    assert.equal(typeof first, 'boolean', `call ${i} not boolean`);
  }
});
