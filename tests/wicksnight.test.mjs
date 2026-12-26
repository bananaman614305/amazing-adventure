// The trimmed-lamp night's journal sentence.
//
// The properties that matter: the sentence appears only while the trim flag is
// literally true AND the phase is in the wick window (dusk or night); a stale
// flag by day, a false or truthy-non-true flag, or a junk phase above it reads
// as no line; the decorator touches only the wick entry and leaves every other
// entry, and the caller's array and objects, alone; a second call is
// idempotent; and every export is total on hostile state, junk entries and
// throwing getters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, journalEntries } from '../src/state.js';
import { wicksNightLine, appendWicksNight, WICKS_NIGHT_LINE } from '../src/wicksnight.js';

/** A state with tonight's trim set. */
function trimmed() {
  const state = createInitialState();
  state.flags.wicksTrimmed = true;
  return state;
}

test('the line appears only while the trim flag is true in the wick window', () => {
  assert.equal(wicksNightLine(trimmed(), 'dusk'), WICKS_NIGHT_LINE);
  assert.equal(wicksNightLine(trimmed(), 'night'), WICKS_NIGHT_LINE);
  assert.equal(wicksNightLine(createInitialState(), 'dusk'), '', 'no trim, no line');
  assert.equal(wicksNightLine(trimmed(), 'day'), '', 'dawn clears the flag; a stale one still reads no line');
  assert.equal(wicksNightLine(trimmed(), 'dawn'), '', 'outside the window');
});

test('only the literal boolean true counts for the flag', () => {
  for (const value of [1, 'true', {}, [], 'yes']) {
    const state = createInitialState();
    state.flags.wicksTrimmed = value;
    assert.equal(wicksNightLine(state, 'dusk'), '', `flag ${JSON.stringify(value)} is not true`);
  }
  const state = createInitialState();
  state.flags.wicksTrimmed = false;
  assert.equal(wicksNightLine(state, 'night'), '');
});

test('the line is refused on junk state, junk phase and throwing getters', () => {
  assert.equal(wicksNightLine(null, 'dusk'), '');
  assert.equal(wicksNightLine(undefined, 'night'), '');
  assert.equal(wicksNightLine(42, 'dusk'), '');
  assert.equal(wicksNightLine(trimmed(), null), '');
  assert.equal(wicksNightLine(trimmed(), undefined), '');
  assert.equal(wicksNightLine(trimmed(), 'DUSK'), '');
  assert.equal(wicksNightLine(trimmed(), 17), '');
  const hostile = { get flags() { throw new Error('boom'); } };
  assert.doesNotThrow(() => wicksNightLine(hostile, 'dusk'));
  assert.equal(wicksNightLine(hostile, 'dusk'), '');
  const hostileFlags = { flags: { get wicksTrimmed() { throw new Error('boom'); } } };
  assert.equal(wicksNightLine(hostileFlags, 'night'), '');
  const revoked = Proxy.revocable({}, {});
  revoked.revoke();
  assert.equal(wicksNightLine(revoked.proxy, 'dusk'), '');
});

test('the decorator appends the sentence to the wick entry only, at dusk or night', () => {
  const state = trimmed();
  state.quests.wicks = 'done';
  state.quests.key = 'found';
  const before = journalEntries(state);
  const wick = before.find((e) => e.id === 'wicks');
  const key = before.find((e) => e.id === 'key');
  const out = appendWicksNight(before, state, 'dusk');
  const outWick = out.find((e) => e.id === 'wicks');
  assert.ok(outWick.text.endsWith(WICKS_NIGHT_LINE), outWick.text);
  assert.ok(outWick.text.startsWith(wick.text), 'the quest prose is kept in front');
  assert.deepEqual(out.find((e) => e.id === 'key'), key, 'other entries are untouched');
  assert.deepEqual(before.find((e) => e.id === 'wicks'), wick, 'the caller array is not mutated');
  assert.equal(out.length, before.length, 'no extra entry is added');
});

test('a day or a missing trim returns an equal fresh copy with no sentence', () => {
  const state = trimmed();
  state.quests.wicks = 'done';
  const before = journalEntries(state);
  for (const [s, phase] of [[state, 'day'], [createInitialState(), 'dusk'], [null, 'dusk']]) {
    const out = appendWicksNight(before, s, phase);
    assert.notEqual(out, before, 'a fresh array is returned');
    assert.deepEqual(out, before, 'entries are unchanged');
  }
});

test('the append is idempotent and tolerates hostile inputs', () => {
  const state = trimmed();
  state.quests.wicks = 'done';
  const once = appendWicksNight(journalEntries(state), state, 'night');
  const twice = appendWicksNight(once, state, 'night');
  assert.deepEqual(twice, once);
  const wick = twice.find((e) => e.id === 'wicks');
  assert.equal(wick.text.split(WICKS_NIGHT_LINE).length - 1, 1, 'the sentence appears once');

  assert.deepEqual(appendWicksNight(null, state, 'dusk'), []);
  assert.deepEqual(appendWicksNight('nope', state, 'dusk'), []);
  assert.deepEqual(appendWicksNight({}, state, 'dusk'), []);
  const revoked = Proxy.revocable([], {});
  revoked.revoke();
  assert.deepEqual(appendWicksNight(revoked.proxy, state, 'dusk'), []);

  const hostileEntry = { id: 'wicks', get text() { throw new Error('boom'); } };
  const out = appendWicksNight([hostileEntry], state, 'dusk');
  assert.equal(out[0], hostileEntry, 'an unreadable entry is passed through unchanged');
});
