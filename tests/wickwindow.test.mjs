// Tests for the wick round's window module: the frozen phase list, the total
// predicate, and the one shared phrase. Pure logic only, so it runs under plain
// `node --test tests/wickwindow.test.mjs` with no browser.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WICK_WINDOW_PHASES,
  WICK_WINDOW_PHRASE,
  wickWindowOpen,
  wickWindowSentence
} from '../src/wickwindow.js';

test('the open phases are frozen and exactly dusk then night', () => {
  assert.ok(Object.isFrozen(WICK_WINDOW_PHASES), 'WICK_WINDOW_PHASES is frozen');
  assert.deepEqual([...WICK_WINDOW_PHASES], ['dusk', 'night']);
});

test('wickWindowOpen is true for dusk and night', () => {
  assert.equal(wickWindowOpen('dusk'), true);
  assert.equal(wickWindowOpen('night'), true);
});

test('wickWindowOpen is false for every junk value', () => {
  // A proxy whose property reads throw is included to prove the predicate
  // compares by value and so never runs a trap.
  const hostile = new Proxy({}, {
    get() {
      throw new Error('sprung');
    }
  });
  const junk = [
    undefined,
    null,
    '',
    'day',
    'dawn',
    'DUSK',
    'Night',
    0,
    1,
    NaN,
    Infinity,
    {},
    [],
    () => 'dusk',
    hostile
  ];
  for (const [index, value] of junk.entries()) {
    let open;
    assert.doesNotThrow(() => {
      open = wickWindowOpen(value);
    }, 'wickWindowOpen must never throw');
    // The index, not String(value): stringifying the hostile proxy would run
    // its throwing trap in the message itself and mask what is being tested.
    assert.equal(open, false, `expected false for junk case ${index}`);
  }
});

test('the sentence carries the shared phrase and names the lit lanterns', () => {
  const sentence = wickWindowSentence();
  assert.equal(typeof sentence, 'string');
  assert.ok(sentence.includes(WICK_WINDOW_PHRASE), 'sentence quotes the one phrase');
  assert.ok(sentence.includes('when the lanterns are lit'));
  // Wording guard: the window is lit only at dusk and night, so no sentence may
  // promise day or dawn.
  assert.equal(sentence.includes('day'), false, 'sentence must not say day');
  assert.equal(sentence.includes('dawn'), false, 'sentence must not say dawn');
});

test('the phrase itself never claims day or dawn', () => {
  assert.equal(typeof WICK_WINDOW_PHRASE, 'string');
  assert.ok(WICK_WINDOW_PHRASE.length > 0, 'phrase is non-empty');
  assert.equal(WICK_WINDOW_PHRASE.includes('day'), false, 'phrase must not say day');
  assert.equal(WICK_WINDOW_PHRASE.includes('dawn'), false, 'phrase must not say dawn');
});

test('every export is deterministic', () => {
  assert.deepEqual([...WICK_WINDOW_PHASES], [...WICK_WINDOW_PHASES]);
  assert.equal(WICK_WINDOW_PHRASE, WICK_WINDOW_PHRASE);
  for (const phase of ['dusk', 'night', 'day', undefined, null, 7]) {
    assert.equal(wickWindowOpen(phase), wickWindowOpen(phase));
  }
  assert.equal(wickWindowSentence(), wickWindowSentence());
});
