import test from 'node:test';
import assert from 'node:assert/strict';
import { FOUNTAIN_LOOK, fountainHint, fountainLook } from '../src/fountain.js';
import { createInitialState } from '../src/state.js';

const fresh = () => createInitialState();
const trimmed = (phase) => {
  const s = fresh();
  s.flags.wicksTrimmed = true;
  return fountainLook(s, phase);
};

test('the fountain look spot sits on the fountain with a reach past its collider', () => {
  assert.deepEqual({ ...FOUNTAIN_LOOK }, { x: 0, z: 0, range: 4.2 });
  assert.ok(FOUNTAIN_LOOK.range > 2.15, 'reach clears the fountain collider');
});

test('the hint is always the same string', () => {
  assert.equal(fountainHint(fresh(), 'day'), 'look into the fountain');
  assert.equal(fountainHint(undefined, 'night'), 'look into the fountain');
});

test('day speaks of the face and the daylight, and never the lamps', () => {
  const out = fountainLook(fresh(), 'day');
  assert.equal(out.label, 'the fountain');
  assert.match(out.line, /face/i);
  assert.match(out.line, /daylight/i);
  assert.doesNotMatch(out.line, /lamp/i);
});

test('dusk and night say the plaza lamps are in the water, dark-wick bank', () => {
  for (const phase of ['dusk', 'night']) {
    const out = fountainLook(fresh(), phase);
    assert.match(out.line, /four plaza lamps/i);
    assert.doesNotMatch(out.line, /trimmed/i);
  }
  assert.equal(fountainLook(fresh(), 'dusk').line, fountainLook(fresh(), 'night').line);
});

test('trimmed wicks brighten the dusk and night line only', () => {
  const dusk = trimmed('dusk');
  assert.match(dusk.line, /trimmed flames burning steady and bright/i);
  assert.equal(trimmed('night').line, dusk.line);
  assert.ok(dusk.line !== fountainLook(fresh(), 'dusk').line);
  const day = trimmed('day');
  assert.equal(day.line, fountainLook(fresh(), 'day').line, 'a trimmed wick in daylight is indistinguishable');
});

test('unknown or junk phases fall back to the day line', () => {
  for (const phase of ['dawn', '', null, undefined, 42, {}, 'NIGHT']) {
    assert.equal(fountainLook(fresh(), phase).line, fountainLook(fresh(), 'day').line);
  }
});

test('hostile state never throws and never dims the lamps', () => {
  const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
  for (const s of [hostile, undefined, null, 'flags', 42, []]) {
    for (const phase of ['day', 'dusk', 'night', 'bogus']) {
      const out = fountainLook(s, phase);
      assert.equal(typeof out.line, 'string');
      assert.doesNotMatch(out.line, /NaN|undefined/);
      assert.ok(out.line.length > 0);
    }
  }
});

test('fountainLook is deterministic and never mentions the lane', () => {
  for (const phase of ['day', 'dusk', 'night']) {
    assert.deepEqual(fountainLook(fresh(), phase), fountainLook(fresh(), phase));
    assert.doesNotMatch(fountainLook(fresh(), phase).line, /lane/i);
    assert.doesNotMatch(trimmed(phase).line, /lane/i);
  }
});

test('the live rain is named last when a clock is passed and the sky is wet', () => {
  for (const phase of ['day', 'dusk', 'night']) {
    const base = fountainLook(fresh(), phase).line;
    const steady = fountainLook(fresh(), phase, 75).line;
    const light = fountainLook(fresh(), phase, 15).line;
    assert.equal(steady, `${base} It is raining steadily.`);
    assert.equal(light, `${base} Light rain is falling.`);
    assert.equal(trimmed(phase).line.includes('rain'), false, 'the two-arg call is unchanged');
  }
});

test('a dry, missing or junk clock adds no rain and never throws', () => {
  const base = fountainLook(fresh(), 'day').line;
  for (const clock of [0, 30, 60, undefined, null, NaN, Infinity, -Infinity, '75', {}, [], () => 1]) {
    assert.equal(fountainLook(fresh(), 'day', clock).line, base, `clock ${String(clock)} is dry`);
  }
  const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
  for (const clock of [75, hostile]) {
    const line = fountainLook(hostile, 'dusk', clock).line;
    assert.equal(typeof line, 'string');
    assert.doesNotMatch(line, /NaN|undefined/);
  }
  assert.ok(fountainLook(undefined, 'day', 75).line.endsWith('It is raining steadily.'));
});
