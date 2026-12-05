// Wording for inventory and reputation transitions. The contract tested here is
// deliberately exact: these strings are read by both the HUD and the announcer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FACTION_ORDER, itemName, factionName, carriedItems, standingSummary, stateChanges, flagChanges
} from '../src/statechanges.js';
import { createInitialState } from '../src/state.js';

function state(inventory = [], reputation = {}) {
  const base = createInitialState();
  return { ...base, inventory, reputation: { ...base.reputation, ...reputation } };
}

test('the faction order is frozen and used for every reputation report', () => {
  assert.deepEqual(FACTION_ORDER, ['keepers', 'trade', 'watch']);
  assert.equal(Object.isFrozen(FACTION_ORDER), true);
});

test('names come from the game tables, with a humanized fallback', () => {
  assert.equal(itemName('lantern_oil'), 'Lantern Oil');
  assert.equal(itemName('rope'), 'Coil of Rope');
  assert.equal(factionName('trade'), 'The Market');
  assert.equal(itemName('old_item'), 'Old item');
  assert.equal(factionName('unknown_faction'), 'Unknown faction');
  for (const bad of [null, undefined, '', '   ', 42, {}, []]) {
    assert.equal(itemName(bad), 'something');
    assert.equal(factionName(bad), 'something');
  }
  assert.equal(factionName('constructor'), 'Constructor');
});

test('carried items keep inventory order and go quiet on bad input', () => {
  assert.equal(carriedItems(state()), '');
  assert.equal(carriedItems(state(['brass_key', 'rope'])), 'You carry Brass Key, Coil of Rope.');
  assert.equal(carriedItems(state(['weird_thing', 'lantern_oil'])), 'You carry Weird thing, Lantern Oil.');
  for (const bad of [null, undefined, 7, 'pack', [], { inventory: null }, { inventory: {} }, { inventory: 'rope' }]) {
    assert.equal(carriedItems(bad), '');
  }
});

test('standing summary always reports all three factions with their tiers', () => {
  assert.equal(
    standingSummary(state([], { keepers: 70, trade: -80, watch: 30 })),
    'Standing with The Keepers: Trusted. Standing with The Market: Hostile. Standing with The Watch: Warm.'
  );
  const neutral = standingSummary(null);
  assert.deepEqual(neutral.split('. ').length, 3);
  assert.equal(
    neutral,
    'Standing with The Keepers: Neutral. Standing with The Market: Neutral. Standing with The Watch: Neutral.'
  );
  assert.equal(
    standingSummary({ reputation: { trade: NaN, watch: Infinity, keepers: 'nonsense' } }),
    neutral
  );
  assert.doesNotMatch(standingSummary({ reputation: { keepers: NaN } }), /NaN|undefined|Infinity/);
});

test('gains follow after-inventory order, losses follow before-inventory order', () => {
  const before = state(['brass_key']);
  const after = state(['lantern_oil', 'brass_key', 'rope']);
  assert.deepEqual(stateChanges(before, after), [
    { kind: 'gain', text: 'Picked up Lantern Oil.' },
    { kind: 'gain', text: 'Picked up Coil of Rope.' }
  ]);

  assert.deepEqual(stateChanges(after, before), [
    { kind: 'loss', text: 'Lost Lantern Oil.' },
    { kind: 'loss', text: 'Lost Coil of Rope.' }
  ]);
});

test('duplicate ids are matched by multiset count, not by identity', () => {
  const before = state(['rope', 'rope', 'rope']);
  const after = state(['rope', 'rope', 'lantern_oil']);
  assert.deepEqual(stateChanges(before, after), [
    { kind: 'gain', text: 'Picked up Lantern Oil.' },
    { kind: 'loss', text: 'Lost Coil of Rope.' }
  ]);
  assert.deepEqual(stateChanges(state(['rope']), state(['rope', 'rope'])), [
    { kind: 'gain', text: 'Picked up Coil of Rope.' }
  ]);
  assert.deepEqual(stateChanges(state(['rope', 'rope']), state(['rope'])), [
    { kind: 'loss', text: 'Lost Coil of Rope.' }
  ]);
});

test('unknown item ids are named by the same fallback everywhere', () => {
  assert.deepEqual(stateChanges(state(), state(['strange_item'])), [
    { kind: 'gain', text: 'Picked up Strange item.' }
  ]);
});

test('an unchanged state yields no changes', () => {
  const snapshot = state(['rope', 'rope'], { keepers: 12, trade: -40, watch: 80 });
  assert.deepEqual(stateChanges(snapshot, state(['rope', 'rope'], { keepers: 12, trade: -40, watch: 80 })), []);
  assert.deepEqual(stateChanges(state(), state()), []);
});

test('reputation changes are ordered by faction and report the new tier', () => {
  const before = state([], { keepers: 0, trade: 30, watch: -10 });
  const after = state([], { keepers: 10, trade: 65, watch: -20 });
  assert.deepEqual(stateChanges(before, after), [
    { kind: 'reputation', text: 'Standing with The Keepers is now Neutral (+10).' },
    { kind: 'reputation', text: 'Standing with The Market is now Trusted (+35).' },
    { kind: 'reputation', text: 'Standing with The Watch is now Neutral (-10).' }
  ]);
  assert.deepEqual(stateChanges(after, before), [
    { kind: 'reputation', text: 'Standing with The Keepers is now Neutral (-10).' },
    { kind: 'reputation', text: 'Standing with The Market is now Warm (-35).' },
    { kind: 'reputation', text: 'Standing with The Watch is now Neutral (+10).' }
  ]);
});

test('gains, losses and reputation appear in that order in one report', () => {
  const before = state(['brass_key'], { keepers: 0, trade: 0, watch: 0 });
  const after = state(['rope'], { keepers: 0, trade: 20, watch: 0 });
  assert.deepEqual(stateChanges(before, after), [
    { kind: 'gain', text: 'Picked up Coil of Rope.' },
    { kind: 'loss', text: 'Lost Brass Key.' },
    { kind: 'reputation', text: 'Standing with The Market is now Neutral (+20).' }
  ]);
});

test('non-finite scores read as zero rather than emitting NaN or Infinity', () => {
  const base = state();
  assert.deepEqual(stateChanges(
    state([], { keepers: NaN, trade: undefined, watch: Infinity }),
    state([], { keepers: null, trade: 'oops', watch: -Infinity })
  ), []);
  for (const bad of [NaN, Infinity, -Infinity, '70', {}, null]) {
    const changes = stateChanges(base, state([], { keepers: bad }));
    assert.deepEqual(changes, [], `bad score ${String(bad)} is not a change`);
  }
  assert.deepEqual(stateChanges(state([], { keepers: 55 }), state([], { keepers: 70 })), [
    { kind: 'reputation', text: 'Standing with The Keepers is now Trusted (+15).' }
  ]);
});

test('malformed snapshots yield no changes instead of throwing', () => {
  const good = state(['rope'], { keepers: 1 });
  for (const bad of [null, undefined, 7, 'state', [], true]) {
    assert.deepEqual(stateChanges(bad, good), []);
    assert.deepEqual(stateChanges(good, bad), []);
  }
  for (const inventory of [null, undefined, {}, 'rope', 7]) {
    assert.deepEqual(stateChanges({ ...good, inventory }, good), [
      { kind: 'gain', text: 'Picked up Coil of Rope.' }
    ]);
  }
  assert.deepEqual(stateChanges(
    { ...good, reputation: null },
    { ...good, reputation: { keepers: 5 } }
  ), [
    { kind: 'reputation', text: 'Standing with The Keepers is now Neutral (+5).' }
  ]);
});

test('repeated calls are deterministic, fresh and never mutate their inputs', () => {
  const before = Object.freeze({
    ...state(['rope'], { keepers: 0 }),
    inventory: Object.freeze(['rope']),
    reputation: Object.freeze({ keepers: 0, trade: 0, watch: 0 })
  });
  const after = Object.freeze({
    ...state(['rope', 'lantern_oil'], { keepers: 30 }),
    inventory: Object.freeze(['rope', 'lantern_oil']),
    reputation: Object.freeze({ keepers: 30, trade: 0, watch: 0 })
  });
  const beforeJson = JSON.stringify(before);
  const afterJson = JSON.stringify(after);
  const first = stateChanges(before, after);
  const second = stateChanges(before, after);
  assert.deepEqual(first, second);
  assert.notStrictEqual(first, second);
  assert.equal(JSON.stringify(before), beforeJson);
  assert.equal(JSON.stringify(after), afterJson);
  assert.equal(carriedItems(after), 'You carry Coil of Rope, Lantern Oil.');
  assert.equal(standingSummary(after), standingSummary(state([], { keepers: 30 })));
});

test('each named flag speaks once when it goes false to true', () => {
  assert.deepEqual(flagChanges({}, { dues_paid: true }), [
    { kind: 'gain', text: 'Oswin\'s dues are on Wren\'s book now; her ledger opens to you.' }
  ]);
  assert.deepEqual(flagChanges({}, { laneEverLit: true }), [
    { kind: 'gain', text: 'The lane has seen you light it; Oswin will have work for you now.' }
  ]);
  assert.deepEqual(flagChanges({}, { seen_terrace: true }), [
    { kind: 'gain', text: 'Sable\'s map errand is open — you have seen the plaza from the terrace.' }
  ]);
});

test('all three flags speak together, in table order, from one diff', () => {
  const after = { dues_paid: true, laneEverLit: true, seen_terrace: true };
  assert.deepEqual(flagChanges({}, after), [
    { kind: 'gain', text: 'Oswin\'s dues are on Wren\'s book now; her ledger opens to you.' },
    { kind: 'gain', text: 'The lane has seen you light it; Oswin will have work for you now.' },
    { kind: 'gain', text: 'Sable\'s map errand is open — you have seen the plaza from the terrace.' }
  ]);
});

test('a flag that is already true is not a change, and losses are silent', () => {
  const held = { dues_paid: true, laneEverLit: true, seen_terrace: true };
  assert.deepEqual(flagChanges(held, held), []);
  assert.deepEqual(flagChanges({ dues_paid: true }, { dues_paid: false }), []);
  assert.deepEqual(flagChanges({ laneEverLit: true }, { laneEverLit: false }), []);
  assert.deepEqual(flagChanges({ dues_paid: false }, { dues_paid: false }), []);
});

test('only the three named flags speak; other flips are noise, not announcements', () => {
  assert.deepEqual(flagChanges({}, { brass_key: true, phaseSeen: true }), []);
  assert.deepEqual(flagChanges({}, { dues_paid: 'yes' }), []);
  assert.deepEqual(flagChanges({}, { dues_paid: 1 }), []);
});

test('hostile snapshots yield no changes instead of throwing', () => {
  const good = { dues_paid: true };
  for (const bad of [null, undefined, 7, 'flags', [], true, false]) {
    assert.deepEqual(flagChanges(bad, good), []);
    assert.deepEqual(flagChanges(good, bad), []);
  }
  // A saved or hand-built snapshot can carry a throwing getter; an unreadable
  // flag is simply unknown on that side, so it cannot crash the diff.
  const throwing = {};
  Object.defineProperty(throwing, 'dues_paid', { get() { throw new Error('corrupt save'); } });
  assert.deepEqual(flagChanges(throwing, good), [
    { kind: 'gain', text: 'Oswin\'s dues are on Wren\'s book now; her ledger opens to you.' }
  ]);
  assert.deepEqual(flagChanges(good, throwing), []);
  const bothThrowing = {};
  Object.defineProperty(bothThrowing, 'laneEverLit', { get() { throw new Error('corrupt save'); } });
  assert.deepEqual(flagChanges(bothThrowing, bothThrowing), []);
});

test('repeated calls are deterministic and never mutate their inputs', () => {
  const before = Object.freeze({ dues_paid: false });
  const after = Object.freeze({ dues_paid: true });
  const first = flagChanges(before, after);
  const second = flagChanges(before, after);
  assert.deepEqual(first, second);
  assert.notStrictEqual(first, second);
  assert.equal(JSON.stringify(before), JSON.stringify({ dues_paid: false }));
  assert.equal(JSON.stringify(after), JSON.stringify({ dues_paid: true }));
});
