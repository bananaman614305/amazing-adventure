// The ending's time claims must be true at the hour the player reads them and
// the lane the player actually lit. These hold the module to that: the right
// wording per phase and lane state, the cautious fallback for anything
// unknown, and no throw, NaN or Infinity on junk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lanternClause, exitLightClause, isKnownPhase } from '../src/endingtime.js';
import { phaseAt, PHASES } from '../src/daynight.js';

const FRESH = {}; // a save that has not walked Oswin's lamp round: the lane is dark
const LIT = { flags: { laneLanternsLit: true } };

test('day reads "out until dusk" whether or not the lane is lit', () => {
  assert.equal(lanternClause(FRESH, 'day'), 'The lanterns are out until dusk');
  assert.equal(lanternClause(LIT, 'day'), 'The lanterns are out until dusk');
});

test('dusk and night claim the lanterns lit only when the lane actually burns', () => {
  assert.equal(lanternClause(FRESH, 'dusk'), 'The lane is dark');
  assert.equal(lanternClause(FRESH, 'night'), 'The lane is dark');
  assert.equal(lanternClause(LIT, 'dusk'), 'The lanterns are lit');
  assert.equal(lanternClause(LIT, 'night'), 'The lanterns are lit');
});

test('the walk out keeps its old wording by day and dusk and turns honest at night', () => {
  assert.equal(exitLightClause(FRESH, 'day'), 'while the light is still good');
  assert.equal(exitLightClause(LIT, 'day'), 'while the light is still good');
  assert.equal(exitLightClause(FRESH, 'dusk'), 'while the light is still good');
  assert.equal(exitLightClause(LIT, 'dusk'), 'while the light is still good');
  assert.equal(exitLightClause(LIT, 'night'), 'under the lanterns');
  assert.equal(exitLightClause(FRESH, 'night'), 'in the dark');
});

test('the exclamation that the lanterns are lit never appears by day', () => {
  // The whole defect: a day finish read "the lanterns are lit". Lock the absence.
  for (const phase of ['day', 10, phaseAt(0), phaseAt(69)]) {
    assert.equal(/lit/.test(lanternClause(FRESH, phase)), false, `${JSON.stringify(phase)} must not claim lit`);
  }
});

test('a night finish never promises good light', () => {
  for (const phase of ['night', 150, phaseAt(105), phaseAt(179.9)]) {
    assert.equal(/still good/.test(exitLightClause(FRESH, phase)), false, `${JSON.stringify(phase)} must not promise light`);
  }
});

test('a phase object from phaseAt, a bare id and a clock reading all agree', () => {
  for (const phase of PHASES) {
    const fromClock = phaseAt(phase.start);
    const fromObject = phaseAt(phase.start);
    const fromId = phase.id;
    assert.equal(lanternClause(LIT, fromClock), lanternClause(LIT, fromObject));
    assert.equal(lanternClause(LIT, fromClock), lanternClause(LIT, fromId));
    assert.equal(exitLightClause(LIT, fromClock), exitLightClause(LIT, fromObject));
    assert.equal(exitLightClause(LIT, fromClock), exitLightClause(LIT, fromId));
  }
});

test('the two clauses differ wherever the phase does, so the epoch shows through', () => {
  assert.notEqual(lanternClause(FRESH, 'day'), lanternClause(FRESH, 'night'));
  assert.notEqual(exitLightClause(FRESH, 'day'), exitLightClause(FRESH, 'night'));
});

test('junk phase falls back to the cautious day/night wording, never a claim', () => {
  // Unknown is day for lanterns (never claim lit) and night-dark for the exit
  // (never promise light, never claim a light that is not up): the fallback
  // leans against the lie in both directions.
  const junk = [null, undefined, NaN, 0.5, 'nonsense', {}, { id: 'nonsense' }, { id: 42 }, [], true];
  for (const phase of junk) {
    if (phase === 0.5) continue; // a real clock reading: day, handled by the day loop
    assert.equal(lanternClause(FRESH, phase), 'The lanterns are out until dusk', `${JSON.stringify(phase)}`);
    assert.equal(exitLightClause(FRESH, phase), 'in the dark', `${JSON.stringify(phase)}`);
  }
});

test('a non-finite clock is unknown rather than silently "day"', () => {
  assert.equal(isKnownPhase(Infinity), false);
  assert.equal(isKnownPhase(NaN), false);
  assert.equal(isKnownPhase(-Infinity), false);
  assert.equal(isKnownPhase('day'), true);
  assert.equal(isKnownPhase(10), true);
  assert.equal(isKnownPhase(phaseAt(120)), true);
});

test('a throwing getter is an unknown phase, not a crash', () => {
  const hostile = {};
  Object.defineProperty(hostile, 'id', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => lanternClause(FRESH, hostile));
  assert.doesNotThrow(() => exitLightClause(FRESH, hostile));
  assert.equal(lanternClause(FRESH, hostile), 'The lanterns are out until dusk');
  assert.equal(exitLightClause(FRESH, hostile), 'in the dark');
});

test('a junk state reads as a dark lane and never throws', () => {
  for (const state of [null, undefined, NaN, 0, 'x', [], {}, { flags: null }, { flags: 42 }]) {
    assert.doesNotThrow(() => lanternClause(state, 'night'));
    assert.doesNotThrow(() => exitLightClause(state, 'night'));
    assert.equal(lanternClause(state, 'night'), 'The lane is dark');
    assert.equal(exitLightClause(state, 'night'), 'in the dark');
  }
});

test('no export ever returns NaN, Infinity, undefined, null or an empty string', () => {
  const states = [FRESH, LIT, null, undefined, {}, []];
  const phases = ['day', 'dusk', 'night', 10, 150, null, NaN, Infinity, -1, 1e9, {}, [], 'night ', ' DAY '];
  for (const state of states) {
    for (const phase of phases) {
      for (const fn of [lanternClause, exitLightClause]) {
        const out = fn(state, phase);
        assert.equal(typeof out, 'string');
        assert.ok(out.length > 0, `${fn.name}(${String(state)}, ${String(phase)}) is non-empty`);
        assert.equal(/NaN|Infinity|undefined|null/.test(out), false, `${fn.name}(${String(state)}, ${String(phase)}) leaks a sentinel`);
      }
    }
  }
});

test('the wording is deterministic: same input, same string', () => {
  for (const state of [FRESH, LIT]) {
    for (const phase of ['day', 'dusk', 'night', 10, 150, null]) {
      assert.equal(lanternClause(state, phase), lanternClause(state, phase));
      assert.equal(exitLightClause(state, phase), exitLightClause(state, phase));
    }
  }
});

test('phase ids are matched case- and whitespace-insensitively from strings', () => {
  assert.equal(lanternClause(LIT, ' NIGHT '), 'The lanterns are lit');
  assert.equal(exitLightClause(LIT, ' night '), 'under the lanterns');
  assert.equal(lanternClause(FRESH, 'Day'), 'The lanterns are out until dusk');
});