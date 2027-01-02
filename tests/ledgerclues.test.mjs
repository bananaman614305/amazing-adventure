// The Missing Ledger's deduction half: Cob's and Oswin's three letters.
//
// The properties that matter: the three letters are collected only while the
// hunt is 'started' and never twice; the deduction flag is set by the first
// letter alone; the toast names the letter and a count interpolated from the
// clue table; the owed list shrinks in ledger order; the batched collectAll
// lands exactly the same flags as collecting one by one; and every export is
// total on hostile state, junk clue ids and throwing getters, because the
// frame loop calls these.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, getFlag, hasItem, questStatus, setQuestStep, startLedger } from '../src/state.js';
import {
  LEDGER_CLUE_IDS, CLUE_FLAG, clueFlagFor, clueItemFor, clueLabel,
  ledgerStatus, hasClue, collectClue, collectAll, clueCount,
  missingClues, deduced, allCluesLine, recoverViaDeduction
} from '../src/ledgerclues.js';

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

/** A state with the ledger hunt started and nothing else. */
function started() {
  const state = createInitialState();
  const result = startLedger(state, 'warm');
  assert.equal(result.changed, true, 'the hunt starts at warm standing');
  assert.equal(questStatus(state, 'ledger'), 'started');
  return state;
}

test('the module declares the three letters and the deduction flag', () => {
  assert.deepEqual(LEDGER_CLUE_IDS, ['ledger_clue_barrel', 'ledger_clue_pledge', 'ledger_clue_pattern']);
  assert.equal(CLUE_FLAG, 'ledger_clues');
});

test('the id, flag, item and label tables line up for every letter', () => {
  assert.deepEqual(
    LEDGER_CLUE_IDS.map((id) => [id, clueFlagFor(id), clueItemFor(id), clueLabel(id)]),
    [
      ['ledger_clue_barrel', 'clueBarrelSeen', 'ledger_clue_barrel', 'The barrel letter'],
      ['ledger_clue_pledge', 'cluePledgeSeen', 'ledger_clue_pledge', 'The pledge letter'],
      ['ledger_clue_pattern', 'cluePatternSeen', 'ledger_clue_pattern', 'The pattern letter']
    ]
  );
  // Unknown ids are total: null flags and items, empty labels, so no surface
  // can print 'undefined'.
  for (const id of [null, undefined, 0, '', 'nope', {}]) {
    assert.equal(clueFlagFor(id), null, String(id));
    assert.equal(clueItemFor(id), null, String(id));
    assert.equal(clueLabel(id), '', String(id));
  }
});

test('collectClue refuses when the ledger hunt is not started', () => {
  const state = createInitialState();
  assert.equal(ledgerStatus(state), 'none');
  const refused = collectClue(state, 'ledger_clue_barrel');
  assert.equal(refused.changed, false);
  assert.equal(refused.clueId, null);
  assert.equal(refused.count, 0);
  assert.ok(refused.message.length > 0, 'the refusal says why');
  assert.equal(getFlag(state, 'ledger_clues'), undefined, 'no deduction flag on a refusal');
});

test('startLedger(state, tierId) moves the hunt to started', () => {
  const state = createInitialState();
  assert.equal(questStatus(state, 'ledger'), 'none');
  const result = startLedger(state, 'warm');
  assert.equal(result.changed, true);
  assert.equal(questStatus(state, 'ledger'), 'started');
});

test('a letter collects, names itself and counts up from the table', () => {
  const state = started();
  const first = collectClue(state, 'ledger_clue_barrel');
  assert.equal(first.changed, true);
  assert.equal(first.clueId, 'ledger_clue_barrel');
  assert.equal(first.count, 1);
  assert.equal(
    first.message,
    'You tuck The barrel letter into your pack (1 of 3 letters).'
  );
  assert.equal(getFlag(state, 'clueBarrelSeen'), true, 'the letter flag lands');
});

test('the first letter sets the deduction flag; the second and third do not', () => {
  const state = started();
  assert.equal(getFlag(state, CLUE_FLAG), undefined, 'not open before the first letter');
  assert.equal(collectClue(state, 'ledger_clue_pledge').changed, true);
  assert.equal(getFlag(state, CLUE_FLAG), true, 'the first letter opens the deduction');
  assert.equal(collectClue(state, 'ledger_clue_pattern').changed, true);
  assert.equal(getFlag(state, CLUE_FLAG), true, 'the flag stays set, once');
  // The remaining letter still lands; the deduction flag is not re-set.
  assert.equal(collectClue(state, 'ledger_clue_barrel').changed, true);
  assert.equal(getFlag(state, CLUE_FLAG), true, 'the flag stays set, once');
  assert.equal(collectClue(state, 'ledger_clue_pattern').changed, false, 'already held');
  assert.equal(clueCount(state), 3);
  assert.equal(deduced(state), true, 'all three letters is the deduction');
});

test('collecting the same letter twice is a no-op with a reminder', () => {
  const state = started();
  assert.equal(collectClue(state, 'ledger_clue_barrel').changed, true);
  const again = collectClue(state, 'ledger_clue_barrel');
  assert.equal(again.changed, false);
  assert.equal(again.clueId, null);
  assert.equal(again.count, 1, 'the count does not move');
  assert.equal(again.message, 'You already have that letter.');
  assert.equal(clueCount(state), 1);
  assert.equal(getFlag(state, 'clueBarrelSeen'), true, 'still a single flag');
});

test('an unknown clue id is refused and never lands', () => {
  const state = started();
  for (const id of [null, undefined, 0, '', 'nope', 'ledger_clue_barrel ']) {
    const result = collectClue(state, id);
    assert.equal(result.changed, false, String(id));
    assert.equal(result.clueId, null, String(id));
  }
  assert.equal(clueCount(state), 0);
  assert.equal(getFlag(state, CLUE_FLAG), undefined);
});

test('collectAll on an empty started state lands all three letters at once', () => {
  const state = started();
  const result = collectAll(state);
  assert.equal(result.changed, true);
  assert.equal(result.count, 3);
  assert.equal(result.message, 'You have all 3 letters.');
  assert.equal(deduced(state), true);
  for (const id of LEDGER_CLUE_IDS) {
    assert.equal(getFlag(state, clueFlagFor(id)), true, `${id} landed`);
  }
  assert.equal(getFlag(state, CLUE_FLAG), true, 'the deduction opened with the first letter');
  // A second call changes nothing: no restock, no second deduction flag.
  const again = collectAll(state);
  assert.equal(again.changed, false);
  assert.equal(again.count, 3);
  assert.equal(clueCount(state), 3);
});

test('missingClues returns the owed ids in ledger order, shrinking as letters land', () => {
  const state = started();
  assert.deepEqual(missingClues(state), LEDGER_CLUE_IDS, 'a fresh hunt owes all three');
  collectClue(state, 'ledger_clue_pattern');
  assert.deepEqual(missingClues(state), ['ledger_clue_barrel', 'ledger_clue_pledge'], 'ledger order, not collect order');
  collectClue(state, 'ledger_clue_barrel');
  assert.deepEqual(missingClues(state), ['ledger_clue_pledge']);
  collectClue(state, 'ledger_clue_pledge');
  assert.deepEqual(missingClues(state), []);
});

test('deduced is true only at the full set', () => {
  const state = started();
  assert.equal(deduced(state), false);
  collectClue(state, 'ledger_clue_barrel');
  assert.equal(deduced(state), false, 'one letter is not the deduction');
  collectClue(state, 'ledger_clue_pledge');
  assert.equal(deduced(state), false, 'two letters are not the deduction');
  collectClue(state, 'ledger_clue_pattern');
  assert.equal(deduced(state), true);
});

test('collectAll and collecting one by one reach identical flags', () => {
  // Two players, two paths: the batched surface and the per-letter surface
  // must leave indistinguishable state, because the barrels and Wren read the
  // same flags whichever door the letters came through.
  const batched = started();
  collectAll(batched);
  const oneByOne = started();
  for (const id of LEDGER_CLUE_IDS) {
    assert.equal(collectClue(oneByOne, id).changed, true, `${id} collects in order`);
  }
  assert.deepEqual(getFlag(batched, CLUE_FLAG), getFlag(oneByOne, CLUE_FLAG));
  for (const id of LEDGER_CLUE_IDS) {
    assert.equal(getFlag(batched, clueFlagFor(id)), getFlag(oneByOne, clueFlagFor(id)), `${id} matches`);
  }
  assert.equal(clueCount(batched), clueCount(oneByOne));
  assert.equal(allCluesLine(batched), allCluesLine(oneByOne));
});

test('allCluesLine states the live count and is total on junk', () => {
  const state = started();
  assert.equal(allCluesLine(state), 'All 0 letters in hand.');
  collectClue(state, 'ledger_clue_barrel');
  assert.equal(allCluesLine(state), 'All 1 letters in hand.');
  collectAll(state);
  assert.equal(allCluesLine(state), 'All 3 letters in hand.');
  // Junk reads as the full set: the same total rule as mapsInHandLine, so the
  // line is safe from any surface that calls it before the state exists.
  for (const j of JUNK) {
    assert.equal(allCluesLine(j), `All ${LEDGER_CLUE_IDS.length} letters in hand.`);
  }
});

test('letters do not collect once the hunt has moved past started', () => {
  const state = createInitialState();
  startLedger(state, 'warm');
  // The rumour books the spot; from then on the player is walking to the
  // barrels, not interviewing the lane.
  setQuestStep(state, 'ledger', 'booked');
  const refused = collectClue(state, 'ledger_clue_barrel');
  assert.equal(refused.changed, false);
  assert.equal(clueCount(state), 0);
  assert.equal(getFlag(state, CLUE_FLAG), undefined);
});

test('every export is total on hostile state', () => {
  for (const j of JUNK) {
    assert.equal(ledgerStatus(j), 'none');
    assert.equal(hasClue(j, 'ledger_clue_barrel'), false);
    assert.equal(clueCount(j), 0);
    assert.deepEqual(missingClues(j), LEDGER_CLUE_IDS);
    assert.equal(deduced(j), false);
    const result = collectClue(j, 'ledger_clue_barrel');
    assert.equal(result.changed, false);
    assert.equal(result.clueId, null);
    assert.equal(result.count, 0);
    const all = collectAll(j);
    assert.equal(all.changed, false);
    assert.equal(all.count, 0);
  }
});

test('a hostile flags table refuses rather than throws', () => {
  const state = started();
  const flagsBefore = state.flags;
  state.flags = new Proxy({}, {
    get() { throw new Error('hostile getter'); },
    set() { throw new Error('hostile setter'); }
  });
  const refused = collectClue(state, 'ledger_clue_barrel');
  assert.equal(refused.changed, false, 'a throwing flags table cannot take the letter');
  assert.equal(clueCount(state), 0);
  // The proxy replaced state.flags, so the flag can only be checked on the
  // untouched table the state carried before the swap.
  assert.equal(flagsBefore[CLUE_FLAG], undefined, 'no deduction flag from a refused write');
});

test('a silently dropped write cannot claim a letter', () => {
  const state = started();
  state.flags = new Proxy(state.flags, { set() { return true; } });
  const refused = collectClue(state, 'ledger_clue_barrel');
  assert.equal(refused.changed, false, 'a dropped write is not a collected letter');
  assert.equal(clueCount(state), 0);
});

test('a fresh state starts clean', () => {
  const state = createInitialState();
  assert.equal(questStatus(state, 'ledger'), 'none');
  assert.equal(clueCount(state), 0);
  assert.equal(getFlag(state, CLUE_FLAG), undefined);
});

// The deduction's close: the letters alone must be enough to recover the
// ledger, because the state machine only records 'recovered' through
// recoverLedger, which demands 'booked'.
test('recoverViaDeduction refuses before the deduction is complete', () => {
  const s = started();
  assert.equal(recoverViaDeduction(s).changed, false);
  assert.equal(questStatus(s, 'ledger'), 'started');
  // Collect only two of the three letters: the deduction is not complete.
  for (const clueId of LEDGER_CLUE_IDS.slice(0, 2)) assert.equal(collectClue(s, clueId).changed, true);
  assert.equal(deduced(s), false);
  const r = recoverViaDeduction(s);
  assert.equal(r.changed, false);
  assert.equal(questStatus(s, 'ledger'), 'started');
  // The third letter completes the set; now the same call recovers.
  assert.equal(collectClue(s, LEDGER_CLUE_IDS[2]).changed, true);
  assert.equal(deduced(s), true);
  const done = recoverViaDeduction(s);
  assert.equal(done.changed, true);
  assert.equal(questStatus(s, 'ledger'), 'recovered');
  assert.ok(hasItem(s, 'toll_ledger'), 'the toll_ledger must be in hand');
  assert.equal(ledgerStatus(s), 'recovered');
});

test('recoverViaDeduction refuses on junk state and on a started-but-incomplete hunt', () => {
  for (const junk of JUNK) {
    const r = recoverViaDeduction(junk);
    assert.equal(r.changed, false, `junk ${String(junk)}`);
    assert.ok(typeof r.message === 'string');
  }
  const s = started();
  assert.equal(recoverViaDeduction(s).changed, false);
  assert.equal(questStatus(s, 'ledger'), 'started');
});

test('recoverViaDeduction refuses once the hunt has moved past started', () => {
  const s = started();
  assert.equal(deduced(s), false);
  for (const clueId of LEDGER_CLUE_IDS) assert.equal(collectClue(s, clueId).changed, true);
  assert.equal(deduced(s), true);
  setQuestStep(s, 'ledger', 'booked');
  assert.equal(questStatus(s, 'ledger'), 'booked');
  const r = recoverViaDeduction(s);
  assert.equal(r.changed, false, 'recoverViaDeduction must refuse once the hunt is booked');
});

// Round 280: the three letter replies moved onto seeded banks. The first
// variant is the original line, verbatim, so the dialogue tests matching on it
// keep holding; the second says the same facts in the same voice.
import { clueReply } from '../src/ledgerclues.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('clueReply: first variant is the original line, alternate is exact at high draw', () => {
  assert.equal(
    clueReply('ledger_clue_barrel', () => 0.1),
    'Cob glances at the far wall. "Barrels. Far wall. Someone moved them Tuesday night — heavy, awkward, like they did not want to be seen."'
  );
  assert.equal(
    clueReply('ledger_clue_pledge', () => 0.1),
    'Oswin goes very still. "The pledge is Oswin\'s own ink. A quarter, entered in advance, to keep the gate lit. Whoever holds the ledger holds my name."'
  );
  assert.equal(
    clueReply('ledger_clue_pattern', () => 0.1),
    'Cob spits. "Every trader here suddenly cannot remember their own name. All of them. At once. That is not coincidence, that is a signal."'
  );
  assert.equal(
    clueReply('ledger_clue_barrel', () => 0.9),
    'Cob jerks his chin at the far wall. "Barrels, by the far wall. Someone shifted them Tuesday night — heavy work, awkward, as if they hoped nobody would notice."'
  );
  assert.equal(
    clueReply('ledger_clue_pledge', () => 0.9),
    'Oswin goes very still. "That pledge is Oswin\'s own hand. A quarter, paid in advance, to keep the gate lit. Whoever holds the ledger holds my name."'
  );
  assert.equal(
    clueReply('ledger_clue_pattern', () => 0.9),
    'Cob spits. "Every trader in this lane has suddenly forgotten their own name. Every one of them. All at once. That is no coincidence — that is a signal."'
  );
});

test('clueReply: deterministic for a fresh seed and total on hostile rng', () => {
  for (const id of LEDGER_CLUE_IDS) {
    assert.equal(clueReply(id, mulberry32(0x1234)), clueReply(id, mulberry32(0x1234)), `${id} deterministic`);
    assert.notEqual(clueReply(id, () => 0.1), clueReply(id, () => 0.9), `${id} variants differ`);
  }
  const speaker = { ledger_clue_barrel: 'Cob ', ledger_clue_pledge: 'Oswin ', ledger_clue_pattern: 'Cob ' };
  const throwing = () => { throw new Error('bad rng'); };
  for (const id of LEDGER_CLUE_IDS) {
    for (const r of [throwing, null, undefined, () => NaN, 0, 'x']) {
      const text = clueReply(id, r);
      assert.equal(typeof text, 'string', `${id} hostile rng yields a string`);
      assert.ok(text.length > 5 && !/NaN|undefined/.test(text), `${id} clean text: ${text}`);
      assert.ok(text.startsWith(speaker[id]), `${id} starts with speaker: ${text}`);
    }
  }
});

test('clueReply: an unknown or non-string clue id returns the empty string', () => {
  for (const bad of [null, undefined, 0, '', 'nope', 'ledger_clue_barrel ', {}, [], () => {}]) {
    assert.equal(clueReply(bad, () => 0.1), '', String(bad));
    assert.equal(clueReply(bad, () => 0.9), '', String(bad));
  }
});
