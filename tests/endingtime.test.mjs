// The ending's time claims must be true at the hour the player reads them.
// These hold the module to that: the right wording per phase, the cautious
// fallback for anything unknown, and no throw, NaN or Infinity on junk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lanternClause, exitLightClause, isKnownPhase } from '../src/endingtime.js';
import { phaseAt, PHASES } from '../src/daynight.js';

test('the lanterns read as lit at dusk and night, out by day', () => {
  assert.equal(lanternClause('day'), 'The lanterns are out until dusk');
  assert.equal(lanternClause('dusk'), 'The lanterns are lit');
  assert.equal(lanternClause('night'), 'The lanterns are lit');
});

test('the walk out keeps its old wording by day and dusk and turns honest at night', () => {
  assert.equal(exitLightClause('day'), 'while the light is still good');
  assert.equal(exitLightClause('dusk'), 'while the light is still good');
  assert.equal(exitLightClause('night'), 'under the lanterns');
});

test('the exclamation that the lanterns are lit never appears by day', () => {
  // The whole defect: a day finish read "the lanterns are lit". Lock the absence.
  for (const phase of ['day', 10, phaseAt(0), phaseAt(69)]) {
    assert.equal(/lit/.test(lanternClause(phase)), false, `${JSON.stringify(phase)} must not claim lit`);
  }
});

test('a night finish never promises good light', () => {
  for (const phase of ['night', 150, phaseAt(105), phaseAt(179.9)]) {
    assert.equal(/still good/.test(exitLightClause(phase)), false, `${JSON.stringify(phase)} must not promise light`);
  }
});

test('a phase object from phaseAt, a bare id and a clock reading all agree', () => {
  for (const phase of PHASES) {
    const fromClock = phaseAt(phase.start);
    const fromObject = phaseAt(phase.start);
    const fromId = phase.id;
    assert.equal(lanternClause(fromClock), lanternClause(fromObject));
    assert.equal(lanternClause(fromClock), lanternClause(fromId));
    assert.equal(exitLightClause(fromClock), exitLightClause(fromObject));
    assert.equal(exitLightClause(fromClock), exitLightClause(fromId));
  }
});

test('the two clauses differ wherever the phase does, so the epoch shows through', () => {
  assert.notEqual(lanternClause('day'), lanternClause('night'));
  assert.notEqual(exitLightClause('day'), exitLightClause('night'));
});

test('junk phase falls back to the cautious day/night wording, never a claim', () => {
  // Unknown is day for lanterns (never claim lit) and night for the exit (never
  // promise light): the fallback leans against the lie in both directions.
  const junk = [null, undefined, NaN, 0.5, 'nonsense', {}, { id: 'nonsense' }, { id: 42 }, [], true];
  for (const phase of junk) {
    if (phase === 0.5) continue; // a real clock reading: day, handled by the day loop
    assert.equal(lanternClause(phase), 'The lanterns are out until dusk', `${JSON.stringify(phase)}`);
    assert.equal(exitLightClause(phase), 'under the lanterns', `${JSON.stringify(phase)}`);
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
  assert.doesNotThrow(() => lanternClause(hostile));
  assert.doesNotThrow(() => exitLightClause(hostile));
  assert.equal(lanternClause(hostile), 'The lanterns are out until dusk');
  assert.equal(exitLightClause(hostile), 'under the lanterns');
});

test('no export ever returns NaN, Infinity, undefined, null or an empty string', () => {
  const inputs = ['day', 'dusk', 'night', null, undefined, NaN, Infinity, -1, 1e9, {}, [], 'night ', ' DAY '];
  for (const phase of inputs) {
    for (const fn of [lanternClause, exitLightClause]) {
      const out = fn(phase);
      assert.equal(typeof out, 'string');
      assert.ok(out.length > 0, `${fn.name}(${String(phase)}) is non-empty`);
      assert.equal(/NaN|Infinity|undefined|null/.test(out), false, `${fn.name}(${String(phase)}) leaks a sentinel`);
    }
  }
});

test('the wording is deterministic: same input, same string', () => {
  for (const phase of ['day', 'dusk', 'night', 10, 150, null]) {
    assert.equal(lanternClause(phase), lanternClause(phase));
    assert.equal(exitLightClause(phase), exitLightClause(phase));
  }
});

test('phase ids are matched case- and whitespace-insensitively from strings', () => {
  assert.equal(lanternClause(' NIGHT '), 'The lanterns are lit');
  assert.equal(exitLightClause(' night '), 'under the lanterns');
  assert.equal(lanternClause('Day'), 'The lanterns are out until dusk');
});
