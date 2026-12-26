// Unit suite for src/timeannounce.js, holding the module to its contract:
// exact strings, byte-for-byte, at known clocks; junk input never throws
// and never reaches the sentence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { timeSentence } from '../src/timeannounce.js';
import { clockLabel, phaseAt } from '../src/daynight.js';

// Reference clocks (src/daynight.js: CYCLE_SECONDS=180, day 0-70,
// dusk 70-105, night 105-180). The labels were computed from the
// clockLabel formula and double-checked against the module itself before
// this suite was written: dusk start 70 -> 17:00, mid-dusk 87 -> 18:27,
// dusk end 90 -> 18:42, night start 105 -> 20:00, night mid 142 -> 01:25.
test('day names the hour and the phase', () => {
  assert.equal(timeSentence(0), 'It is 07:00 and the plaza is in Day.');
  assert.equal(timeSentence(35), 'It is 12:00 and the plaza is in Day.');
});

test('dusk without laneLit names the phase', () => {
  assert.equal(timeSentence(70), 'It is 17:00 and the plaza is in Dusk.');
  assert.equal(timeSentence(87), 'It is 18:27 and the plaza is in Dusk.');
});

test('dusk with laneLit names the burning lanterns instead', () => {
  assert.equal(timeSentence(70, { laneLit: true }), 'It is 17:00 and the lane lanterns are burning.');
  assert.equal(timeSentence(90, { laneLit: true }), 'It is 18:42 and the lane lanterns are burning.');
});

test('night without laneLit names the phase', () => {
  assert.equal(timeSentence(105), 'It is 20:00 and the plaza is in Night.');
  assert.equal(timeSentence(142), 'It is 01:25 and the plaza is in Night.');
});

test('night with laneLit names the burning lanterns instead', () => {
  assert.equal(timeSentence(105, { laneLit: true }), 'It is 20:00 and the lane lanterns are burning.');
  assert.equal(timeSentence(160, { laneLit: true }), 'It is 04:03 and the lane lanterns are burning.');
});

test('laneLit at day changes nothing, because day has no lit lanterns', () => {
  // The world's `lanternsLit` is false in day; a caller passing true out of
  // sync with the world must not produce a sentence the world cannot back.
  assert.equal(timeSentence(35, { laneLit: true }), 'It is 12:00 and the plaza is in Day.');
});

test('plazaTrimmed at dusk and night names the trimmed plaza lamps', () => {
  assert.equal(timeSentence(70, { plazaTrimmed: true }), 'It is 17:00 and the trimmed plaza lamps are burning steady.');
  assert.equal(timeSentence(142, { plazaTrimmed: true }), 'It is 01:25 and the trimmed plaza lamps are burning steady.');
  // The lane sentence is untouched when only the lane is lit.
  assert.equal(timeSentence(87, { laneLit: true }), 'It is 18:27 and the lane lanterns are burning.');
});

test('both laneLit and plazaTrimmed name both sets of lamps in one sentence', () => {
  assert.equal(
    timeSentence(87, { laneLit: true, plazaTrimmed: true }),
    'It is 18:27 and the lane lanterns and the trimmed plaza lamps are burning.'
  );
});

test('plazaTrimmed at day changes nothing, because the trim only glows at night', () => {
  assert.equal(timeSentence(35, { plazaTrimmed: true }), 'It is 12:00 and the plaza is in Day.');
});

test('non-boolean plazaTrimmed is treated as false', () => {
  for (const junk of ['yes', 1, null, undefined, {}, 0]) {
    const text = timeSentence(87, { plazaTrimmed: junk });
    assert.equal(text, 'It is 18:27 and the plaza is in Dusk.', `${JSON.stringify(junk)} is not true`);
  }
  const hostile = { get plazaTrimmed() { throw new Error('nope'); } };
  assert.equal(timeSentence(87, hostile), 'It is 18:27 and the plaza is in Dusk.');
});

test('a negative clock wraps exactly like the world does', () => {
  // -5 wraps to 175: five quarters through the 75-second night, 06:15.
  assert.equal(timeSentence(-5), 'It is 06:15 and the plaza is in Night.');
});

test('junk seconds read as 0, which is Day at 07:00, laneLit irrelevant', () => {
  for (const junk of [NaN, Infinity, -Infinity, undefined, 'x', null]) {
    const text = timeSentence(junk, { laneLit: true });
    assert.equal(text, 'It is 07:00 and the plaza is in Day.', `${JSON.stringify(junk)} reads as 0`);
  }
});

test('junk seconds without options also read as 0', () => {
  assert.equal(timeSentence(NaN), 'It is 07:00 and the plaza is in Day.');
});

test('non-boolean laneLit is treated as false', () => {
  for (const junk of ['yes', 1, null, undefined, {}, 0]) {
    const text = timeSentence(87, { laneLit: junk });
    assert.equal(text, 'It is 18:27 and the plaza is in Dusk.', `${JSON.stringify(junk)} is not true`);
  }
});

test('every sentence ends in a period and contains no double space', () => {
  for (const seconds of [0, 35, 70, 87, 90, 105, 142, 160]) {
    for (const laneLit of [true, false]) {
      const text = timeSentence(seconds, { laneLit });
      assert.match(text, /\.$/, `no trailing period at ${seconds} laneLit=${laneLit}`);
      assert.equal(text.includes('  '), false, 'no double space');
      assert.match(text, /It is \d{2}:\d{2} and /, 'the hour is spoken');
    }
  }
});

test('is deterministic: two calls with the same input give the same string', () => {
  for (const input of [0, 70, 87, 105, 142]) {
    assert.equal(timeSentence(input), timeSentence(input));
    assert.equal(
      timeSentence(input, { laneLit: true }),
      timeSentence(input, { laneLit: true })
    );
  }
});

test('no sentence ever contains NaN or undefined', () => {
  const text = timeSentence(NaN, { laneLit: NaN });
  assert.equal(text.includes('NaN'), false);
  assert.equal(text.includes('undefined'), false);
  assert.equal(text.includes('null'), false);
});

test('the sentence always agrees with the world clock', () => {
  // The announced hour and phase come from daynight.js itself; if the two
  // ever drift, the player is told a time the world is not in.
  for (const seconds of [0, 35, 70, 87, 90, 105, 142, 160]) {
    const expected = `It is ${clockLabel(seconds)} and the plaza is in ${phaseAt(seconds).label}.`;
    assert.equal(timeSentence(seconds), expected);
  }
});
