// The Fourth Map: Sable's four-reading terrace errand.
//
// The properties that matter: the reading table is right at every boundary;
// dawn cannot be collected from the mid-morning boot clock without a watched
// night; readings only record while the errand is under way and never twice;
// the act refuses until all four are in hand; the reward is paid exactly once;
// and every export is total on hostile state, junk readings and throwing
// getters, because the frame loop calls these.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, questStatus, coins, getFlag, setQuestStep, serialize, deserialize, CHORE_ORDER, QUESTS
} from '../src/state.js';
import { visitTerrace } from '../src/terrace.js';
import {
  mapReadingAt, recordMapReading, drawnCount, allReadingsSeen, missingReadings,
  mapsUnlocked, startMaps, drawMaps, finishMaps, MAP_PHASES, DAWN_WINDOW, MAPS_REWARD,
  joinList, nextReadingHint, mapHintShown, offerMapHint, MAP_HINT_FLAG
} from '../src/fourthmap.js';
import { reputation } from '../src/factions.js';

/** A state with the terrace seen and the errand started. */
function started() {
  const state = createInitialState();
  visitTerrace(state);
  const result = startMaps(state);
  assert.equal(result.changed, true, 'the errand starts from a seen terrace');
  return state;
}

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

/** A state with all four readings in hand and the sheet drawn. */
function drawn() {
  const state = started();
  for (const [seconds, previous] of [[40, 'dawn'], [80, 'day'], [150, 'dusk'], [8, 'night']]) {
    const reading = mapReadingAt(seconds);
    assert.equal(recordMapReading(state, reading, previous).changed, true, reading);
  }
  assert.equal(drawMaps(state).changed, true);
  return state;
}

test('the module declares the four readings and the reward shape', () => {
  assert.deepEqual(MAP_PHASES, ['day', 'dusk', 'night', 'dawn']);
  assert.equal(DAWN_WINDOW, 20);
  assert.deepEqual(MAPS_REWARD, { coins: 2, factionId: 'keepers', delta: 4 });
});

test('mapReadingAt is total and null on non-finite input', () => {
  for (const j of [NaN, Infinity, -Infinity, undefined, null, 'x', {}, []]) {
    assert.equal(mapReadingAt(j), null);
  }
});

test('the reading table holds across every phase boundary', () => {
  // Day runs 0..70, dusk 70..105, night 105..180, then wraps.
  assert.equal(mapReadingAt(0), 'dawn', 'midnight is the start of the dawn window');
  assert.equal(mapReadingAt(8), 'dawn', 'the boot clock sits inside dawn');
  assert.equal(mapReadingAt(DAWN_WINDOW - 0.001), 'dawn', 'just inside the window');
  assert.equal(mapReadingAt(DAWN_WINDOW), 'day', 'the window is half-open like the phase table');
  assert.equal(mapReadingAt(69.999), 'day');
  assert.equal(mapReadingAt(70), 'dusk');
  assert.equal(mapReadingAt(104.999), 'dusk');
  assert.equal(mapReadingAt(105), 'night');
  assert.equal(mapReadingAt(179.999), 'night');
  assert.equal(mapReadingAt(180), 'dawn', 'the cycle wraps back to the window');
  assert.equal(mapReadingAt(188), 'dawn', 'and again at 8 past the wrap');
  assert.equal(mapReadingAt(-1), 'night', 'negative input wraps into the cycle');
});

test('every reading except dawn counts on its own', () => {
  for (const [seconds, reading] of [[40, 'day'], [80, 'dusk'], [150, 'night']]) {
    const state = started();
    assert.equal(mapReadingAt(seconds), reading);
    const result = recordMapReading(state, reading, null);
    assert.equal(result.changed, true, `${reading} records without a previous reading`);
    assert.deepEqual(result.newlySeen, [reading]);
    assert.equal(drawnCount(state), 1);
  }
});

test('dawn needs a night before it, so the boot clock is not free', () => {
  const state = started();
  // The boot clock is 8; no previous reading has been made, so it is dawn on
  // the clock but there was no night to watch. The errand must refuse it.
  assert.equal(mapReadingAt(8), 'dawn');
  const refused = recordMapReading(state, 'dawn', null);
  assert.equal(refused.changed, false, 'dawn without a night before is refused');
  assert.equal(drawnCount(state), 0);
  // Same refusal if the previous reading was day or dusk.
  assert.equal(recordMapReading(state, 'dawn', 'day').changed, false);
  assert.equal(recordMapReading(state, 'dawn', 'dusk').changed, false);
  // Only a night edge counts.
  const edge = recordMapReading(state, 'dawn', 'night');
  assert.equal(edge.changed, true, 'a night->day edge records dawn');
  assert.equal(drawnCount(state), 1);
});

test('readings record only while the errand is started', () => {
  const state = createInitialState();
  visitTerrace(state);
  assert.equal(recordMapReading(state, 'day', null).changed, false, 'not started yet');
  assert.equal(drawnCount(state), 0);
  startMaps(state);
  recordMapReading(state, 'day', null);
  recordMapReading(state, 'dusk', null);
  recordMapReading(state, 'night', null);
  recordMapReading(state, 'dawn', 'night');
  assert.equal(drawMaps(state).changed, true);
  // A hand-edited save that has the quest closed but no readings still cannot
  // collect readings: the gate is the 'started' status, not the sheet count.
  const closed = createInitialState();
  visitTerrace(closed);
  setQuestStep(closed, 'maps', 'done');
  assert.equal(recordMapReading(closed, 'day', null).changed, false, 'a closed quest records nothing');
});

test('a duplicate reading is a no-op with no toast', () => {
  const state = started();
  assert.equal(recordMapReading(state, 'day', null).changed, true);
  const dup = recordMapReading(state, 'day', null);
  assert.equal(dup.changed, false);
  assert.deepEqual(dup.newlySeen, []);
  assert.equal(drawnCount(state), 1);
});

test('the recording toast names the readings still owed', () => {
  const state = started();
  // Day first: three sheets left, in sheet order, with the list's one "and".
  const first = recordMapReading(state, 'day', null);
  assert.equal(
    first.message,
    "Sable's Day sheet is in your head (1 of 4). Still owed: dusk, night and dawn."
  );
  // Dusk second: the count moves and the owed list shrinks to two, so the pair
  // of numbers on the line can never disagree with the flags behind them.
  const second = recordMapReading(state, 'dusk', null);
  assert.equal(
    second.message,
    "Sable's Dusk sheet is in your head (2 of 4). Still owed: night and dawn."
  );
  assert.ok(second.message.endsWith('Still owed: night and dawn.'));
});

test('the final recording toast says all readings are in hand', () => {
  const state = started();
  for (const [reading, previous] of [['day', null], ['dusk', null], ['night', null]]) {
    assert.equal(recordMapReading(state, reading, previous).changed, true, reading);
  }
  const last = recordMapReading(state, 'dawn', 'night');
  assert.equal(last.changed, true);
  assert.equal(
    last.message,
    "Sable's Dawn sheet is in your head (4 of 4). All 4 readings in hand. Bring them to Sable at her table in the plaza."
  );
  assert.match(last.message, /4 of 4/);
  assert.match(last.message, /All 4 readings in hand/);
  assert.doesNotMatch(last.message, /Still owed/);
});

test('joinList turns a reading list into prose and is total on junk', () => {
  assert.equal(joinList([]), '');
  assert.equal(joinList(['a']), 'a');
  assert.equal(joinList(['a', 'b']), 'a and b');
  assert.equal(joinList(['a', 'b', 'c']), 'a, b and c');
  assert.equal(joinList(['a', 'b', 'c', 'd']), 'a, b, c and d');
  // The interesting total rule: non-string entries are skipped rather than
  // stringified, so no line can ever read "Still owed: null".
  assert.equal(joinList(['a', null, 'b']), 'a and b');
  assert.equal(joinList([null]), '');
  // Non-arrays (and junk of every shape) read as an empty list, never throw.
  for (const junk of [null, undefined, 'a, b', 0, {}, () => {}, Symbol('s')]) {
    assert.doesNotThrow(() => joinList(junk));
    assert.equal(joinList(junk), '');
  }
});

test('nextReadingHint names the owed readings in sheet order and is total', () => {
  // A fresh started state owes all four.
  const state = started();
  assert.equal(
    nextReadingHint(state),
    'Still owed: day, dusk, night and dawn.'
  );
  // Record day: the owed list shrinks to dusk, night and dawn.
  assert.equal(recordMapReading(state, 'day', null).changed, true, 'day records');
  assert.equal(
    nextReadingHint(state),
    'Still owed: dusk, night and dawn.'
  );
  // The remaining three (dusk, night), then dawn, with the night edge.
  for (const [seconds, previous] of [[80, 'day'], [150, 'day']]) {
    const reading = mapReadingAt(seconds);
    assert.equal(recordMapReading(state, reading, previous).changed, true, reading);
  }
  const dawn = mapReadingAt(8);
  assert.equal(recordMapReading(state, dawn, 'night').changed, true, dawn);
  assert.ok(nextReadingHint(state).startsWith('All 4 readings in hand'), nextReadingHint(state));
  // Junk state is total: missingReadings reads it as nothing seen, so the
  // hint names all four rather than throwing.
  for (const j of JUNK) {
    assert.doesNotThrow(() => nextReadingHint(j));
  }
});

test('the map hint is offered once via a flag and is total', () => {
  const state = started();
  assert.equal(mapHintShown(state), false, 'not offered yet');
  assert.equal(offerMapHint(state), true, 'first offer sets the flag');
  assert.equal(mapHintShown(state), true, 'flag now set');
  assert.equal(offerMapHint(state), false, 'second offer is a no-op');
  assert.equal(mapHintShown(state), true);
  // Junk states are total no-ops.
  for (const j of JUNK) {
    assert.equal(mapHintShown(j), false, 'junk never claims shown');
    assert.equal(offerMapHint(j), false, 'junk offer is a no-op');
  }
});

test('missingReadings and allReadingsSeen agree, in sheet order', () => {
  const state = started();
  assert.deepEqual(missingReadings(state), ['day', 'dusk', 'night', 'dawn']);
  assert.equal(allReadingsSeen(state), false);
  recordMapReading(state, 'night', null);
  recordMapReading(state, 'day', null);
  assert.deepEqual(missingReadings(state), ['dusk', 'dawn'], 'sheet order, not record order');
  recordMapReading(state, 'dusk', null);
  recordMapReading(state, 'dawn', 'night');
  assert.deepEqual(missingReadings(state), []);
  assert.equal(allReadingsSeen(state), true);
});

test('the errand is gated on reaching the terrace', () => {
  const unseen = createInitialState();
  assert.equal(mapsUnlocked(unseen), false);
  assert.equal(startMaps(unseen).changed, false, 'no offer before the terrace');
  assert.equal(questStatus(unseen, 'maps'), 'none');
  visitTerrace(unseen);
  assert.equal(mapsUnlocked(unseen), true);
});

test('the errand starts once and refuses a second promise', () => {
  const state = started();
  const again = startMaps(state);
  assert.equal(again.changed, false);
  assert.equal(questStatus(state, 'maps'), 'started');
});

test('the act refuses until all four readings are in hand', () => {
  const state = started();
  recordMapReading(state, 'day', null);
  recordMapReading(state, 'dusk', null);
  const early = drawMaps(state);
  assert.equal(early.changed, false, 'two readings is not four');
  // joinList form, so the refusal reads like every other owed list.
  assert.match(early.message, /night and dawn/, 'the refusal names what is owed, in sheet order, joined like the rest');
  assert.equal(questStatus(state, 'maps'), 'started');
  recordMapReading(state, 'night', null);
  recordMapReading(state, 'dawn', 'night');
  assert.equal(drawMaps(state).changed, true);
  assert.equal(questStatus(state, 'maps'), 'drawn');
});

test('the act refuses when the errand was never taken', () => {
  const state = createInitialState();
  visitTerrace(state);
  assert.equal(drawMaps(state).changed, false);
  assert.equal(questStatus(state, 'maps'), 'none');
});

test('the hand-in pays exactly once: 2 coins and Keepers standing', () => {
  const state = started();
  for (const [seconds, previous] of [[40, 'dawn'], [80, 'day'], [150, 'dusk'], [8, 'night']]) {
    const reading = mapReadingAt(seconds);
    assert.equal(recordMapReading(state, reading, previous).changed, true, reading);
  }
  drawMaps(state);
  const before = coins(state);
  const beforeKeepers = reputation(state, 'keepers');
  const done = finishMaps(state);
  assert.equal(done.changed, true);
  assert.equal(done.reward, MAPS_REWARD.coins);
  assert.equal(coins(state), before + MAPS_REWARD.coins);
  assert.equal(reputation(state, 'keepers'), beforeKeepers + MAPS_REWARD.delta);
  assert.equal(questStatus(state, 'maps'), 'done');
  assert.equal(getFlag(state, 'mapsPaid'), true);

  // A second hand-in cannot pay again, and cannot even open the quest again.
  const again = finishMaps(state);
  assert.equal(again.changed, false);
  assert.equal(coins(state), before + MAPS_REWARD.coins);
  assert.equal(reputation(state, 'keepers'), beforeKeepers + MAPS_REWARD.delta);
});

test('the hand-in refuses before the act', () => {
  const state = started();
  assert.equal(finishMaps(state).changed, false, 'not even drawn yet');
  assert.equal(coins(state), 6);
});

test('the errand survives a save round trip as a chore, not a spine quest', () => {
  const state = started();
  recordMapReading(state, 'day', null);
  const loaded = deserialize(serialize(state));
  assert.ok(loaded, 'the save parses');
  assert.equal(questStatus(loaded, 'maps'), 'started');
  assert.equal(drawnCount(loaded), 1, 'the recorded reading comes back');
  assert.deepEqual(missingReadings(loaded), ['dusk', 'night', 'dawn']);
  assert.ok(CHORE_ORDER.includes('maps'), 'the map is a chore');
  assert.equal(QUESTS.maps.title, 'The Fourth Map');
});

test('every export is total on hostile state', () => {
  for (const j of JUNK) {
    assert.equal(mapsUnlocked(j), false);
    assert.equal(drawnCount(j), 0);
    assert.equal(allReadingsSeen(j), false);
    assert.deepEqual(missingReadings(j), MAP_PHASES);
    for (const fn of [startMaps, drawMaps, finishMaps]) {
      const result = fn(j);
      assert.equal(result.changed, false);
      assert.deepEqual(result.newlySeen, []);
    }
    const rec = recordMapReading(j, 'day', null);
    assert.equal(rec.changed, false);
    assert.deepEqual(rec.newlySeen, []);
  }
});

test('junk readings are ignored, and a throwing flags table refuses', () => {
  const state = started();
  for (const junk of [null, undefined, 0, '', 'noon', 'DAWN', {}, []]) {
    assert.equal(recordMapReading(state, junk, null).changed, false, String(junk));
  }
  assert.equal(drawnCount(state), 0);

  const hostile = createInitialState();
  visitTerrace(hostile);
  startMaps(hostile);
  hostile.flags = new Proxy({}, {
    get() { throw new Error('hostile getter'); },
    set() { throw new Error('hostile setter'); }
  });
  const rec = recordMapReading(hostile, 'day', null);
  assert.equal(rec.changed, false, 'a throwing flags table cannot take the record');
  assert.equal(drawnCount(hostile), 0);
});

test('a frozen flags table cannot claim a reading', () => {
  const state = started();
  const flags = state.flags;
  // Freeze the table after taking the errand: the errand's own status is
  // stored in quests, so the record attempts a write into flags and fails.
  Object.freeze(flags);
  const rec = recordMapReading(state, 'day', null);
  assert.equal(rec.changed, false);
  assert.equal(drawnCount(state), 0);
});

test('a flags table that silently drops the write cannot claim a reading', () => {
  // The nastier case than a throw: the setter accepts and discards, so a
  // module that trusted setFlag() would report a sheet the player never holds.
  const state = started();
  const store = state.flags;
  state.flags = new Proxy(store, { set() { return true; } });
  const rec = recordMapReading(state, 'day', null);
  assert.equal(rec.changed, false, 'a dropped write is not a recorded reading');
  assert.deepEqual(rec.newlySeen, []);
  assert.equal(rec.message, '');
  assert.equal(drawnCount(state), 0);
  // The errand itself is untouched, so a later real write still lands.
  state.flags = store;
  assert.equal(recordMapReading(state, 'day', null).changed, true);
});

test('a failing standing update still completes the errand and pays once', () => {
  // Standing is the least essential part of the reward. If the reputation table
  // is hostile, the player must still get the completion and the coins rather
  // than a "nothing happened" after the pack has already been debited.
  const state = drawn();
  let payouts = 0;
  const realReputation = state.reputation;
  Object.defineProperty(state, 'reputation', {
    configurable: true,
    get() { return realReputation; },
    set() { payouts += 1; throw new Error('reputation refused'); }
  });
  const result = finishMaps(state);
  assert.equal(result.changed, true, 'completion is reported even when standing fails');
  assert.equal(questStatus(state, 'maps'), 'done');
  assert.equal(coins(state), 8, 'the coins are paid');
  assert.match(result.message, /Quest complete: The Fourth Map \(\+2 coins\)/);
  assert.doesNotMatch(result.message, /Reputation:/, 'no reputation claim is made');
  assert.equal(payouts, 1);
  assert.equal(finishMaps(state).changed, false, 'the payment is still one-time');
  assert.equal(coins(state), 8);
});

test('the reward is not a restock: createInitialState starts clean', () => {
  const fresh = createInitialState();
  assert.equal(questStatus(fresh, 'maps'), 'none');
  assert.equal(getFlag(fresh, 'mapsPaid'), undefined);
  assert.equal(drawnCount(fresh), 0);
  assert.equal(coins(fresh), 6);
});
