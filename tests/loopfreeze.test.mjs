// loopfreeze's frame guard: pure, so no browser needed. The predicate is one
// question answered from three plain booleans.
import test from 'node:test';
import assert from 'node:assert/strict';

import { canAdvanceWorld, frameMode } from '../src/loopfreeze.js';

test('the world advances only when nothing owns the frame', () => {
  assert.equal(canAdvanceWorld(false, false, false), true);
  assert.equal(canAdvanceWorld(true, false, false), false, 'a frozen player freezes the world');
  assert.equal(canAdvanceWorld(false, true, false), false, 'an open dialogue freezes the world');
  assert.equal(canAdvanceWorld(false, false, true), false, 'the pause sheet freezes the world');
  assert.equal(canAdvanceWorld(true, true, true), false, 'any modal state freezes the world');
});

test('the guard ignores junk inputs rather than throwing', () => {
  // Every export is total: NaN, null, undefined, strings and numbers are
  // coerced, so a caller passing a malformed snapshot never wedges the frame.
  for (const frozen of [null, undefined, 0, 1, NaN, '', 'yes', [], {}]) {
    assert.equal(typeof canAdvanceWorld(frozen, false, false), 'boolean');
    assert.equal(typeof canAdvanceWorld(false, frozen, false), 'boolean');
    assert.equal(typeof canAdvanceWorld(false, false, frozen), 'boolean');
  }
  // Truthy values mean "owns the frame": the world must not advance.
  assert.equal(canAdvanceWorld(1, false, false), false);
  assert.equal(canAdvanceWorld(false, 1, false), false);
  assert.equal(canAdvanceWorld(false, false, 1), false);
});

test('frameMode agrees with the predicate and its negation', () => {
  const cases = [
    { frozen: false, dialogue: false, pause: false },
    { frozen: true, dialogue: false, pause: false },
    { frozen: false, dialogue: true, pause: false },
    { frozen: false, dialogue: false, pause: true },
    { frozen: true, dialogue: true, pause: true }
  ];
  for (const c of cases) {
    const mode = frameMode(c.frozen, c.dialogue, c.pause);
    const advance = canAdvanceWorld(c.frozen, c.dialogue, c.pause);
    assert.equal(mode.advance, advance);
    assert.equal(mode.frozen, !advance, 'frozen is the negation');
  }
});

test('frameMode with junk inputs stays boolean and consistent', () => {
  const a = frameMode(NaN, undefined, null);
  const b = frameMode(NaN, undefined, null);
  assert.equal(typeof a.advance, 'boolean');
  assert.equal(typeof a.frozen, 'boolean');
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'deterministic for junk');
  assert.equal(a.advance, true, 'no modal state means the world advances');
});
