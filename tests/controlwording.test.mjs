// The device rule for control wording. Each export is held to its exact
// sentence, to its totality promise for junk input, and to determinism.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  useAction,
  isTouch,
  interactionHint,
  travelStartLine
} from '../src/controlwording.js';

test('the use action names the control the device has', () => {
  assert.equal(useAction('keyboard'), 'press E');
  assert.equal(useAction('touch'), 'tap Use');
  // The conservative default: no device, a junk device or the wrong case all
  // read as a keyboard, never as a thumb button that may not exist.
  for (const junk of [undefined, null, '', 'Touch', 'TOUCH', 0, 42, {}, [], 'phone']) {
    assert.equal(useAction(junk), 'press E', `junk device ${String(junk)}`);
  }
});

test('isTouch is exact, not substring or prefix matching', () => {
  assert.equal(isTouch('touch'), true);
  assert.equal(isTouch('keyboard'), false);
  for (const junk of [undefined, null, '', 'Touch', 'touchscreen', 0, 1, {}, []]) {
    assert.equal(isTouch(junk), false, `junk device ${String(junk)}`);
  }
});

test('the interaction hint is a key and label on keyboard, never on touch', () => {
  assert.deepEqual(interactionHint({ device: 'keyboard', label: 'Talk to Mara' }),
    { key: 'E', label: 'Talk to Mara' });
  assert.deepEqual(interactionHint({ label: 'Talk to Mara' }),
    { key: 'E', label: 'Talk to Mara' });
  // Touch has no E key: the thumb button is the control.
  assert.equal(interactionHint({ device: 'touch', label: 'Talk to Mara' }), null);
  // A blank label is no hint at all, on either device.
  assert.equal(interactionHint({ device: 'keyboard', label: '   ' }), null);
  assert.equal(interactionHint({ label: '' }), null);
});

test('the interaction hint is total on junk options', () => {
  const junk = [undefined, null, 0, 42, 'x', [], {}, { label: null }, { label: 42 },
    { label: {} }, { label: '  ' }, { device: 'touch' }];
  for (const options of junk) {
    assert.doesNotThrow(() => interactionHint(options));
    const out = interactionHint(options);
    assert.ok(out === null || (typeof out.key === 'string' && typeof out.label === 'string'),
      `usable hint: ${JSON.stringify(out)}`);
    if (out) assert.ok(!/undefined|null|NaN/.test(out.label), `clean label: ${out.label}`);
  }
  // A hostile getter must not escape.
  const hostile = {};
  Object.defineProperty(hostile, 'label', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => interactionHint(hostile));
  assert.equal(interactionHint(hostile), null);
});

test('the travel line names the stop control the device actually has', () => {
  assert.equal(
    travelStartLine({ label: 'The fountain', distance: 0, device: 'keyboard' }),
    'The fountain is within reach. Walking there now; press G or any movement key to stop.'
  );
  assert.equal(
    travelStartLine({ label: 'The fountain', distance: 18, device: 'touch' }),
    'The fountain is across the plaza. Walking there now; tap Take me again to stop.'
  );
  // The distance phrase is the compass module's, so the two can never drift.
  assert.equal(
    travelStartLine({ label: 'The bench', distance: 8 }),
    'The bench is a short walk away. Walking there now; press G or any movement key to stop.'
  );
});

test('the travel line is total and silent for unusable input', () => {
  for (const options of [undefined, null, 0, 'x', [], {}, { label: '' }, { label: '   ' },
    { label: null }, { label: 42 }, { label: {} }]) {
    assert.doesNotThrow(() => travelStartLine(options));
    assert.equal(travelStartLine(options), '', `silent for ${JSON.stringify(options)}`);
  }
  // A non-finite distance reads as "within reach", never NaN.
  for (const distance of [NaN, Infinity, -Infinity, undefined, null, '12', {}]) {
    assert.equal(
      travelStartLine({ label: 'The bench', distance }),
      'The bench is within reach. Walking there now; press G or any movement key to stop.',
      `distance ${String(distance)}`
    );
  }
  // A negative but finite distance is a real (if impossible) measurement and
  // the phrase table already treats anything under two metres as within reach.
  assert.equal(
    travelStartLine({ label: 'The bench', distance: -3 }),
    'The bench is within reach. Walking there now; press G or any movement key to stop.'
  );
  const hostile = {};
  Object.defineProperty(hostile, 'label', { get() { throw new Error('boom'); } });
  assert.equal(travelStartLine(hostile), '');
});

test('determinism: identical input gives byte-identical sentences', () => {
  const options = { label: 'The fountain', distance: 12.5, device: 'touch' };
  assert.equal(travelStartLine(options), travelStartLine(options));
  assert.equal(travelStartLine({ ...options }), travelStartLine(options));
  assert.deepEqual(interactionHint({ label: 'Chat' }), interactionHint({ label: 'Chat' }));
});