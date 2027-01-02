// Pip's Note: the lantern favour's follow-up errand.
//
// The properties that matter: the note is only offered once the lantern favour
// is finished; the paper and the step move together; delivery requires both
// and removes the paper so the errand cannot be handed in twice; Mara's two
// coins are paid once at the act; the quest only closes on the report back to
// Pip; and every export is total on hostile state, because the dialogue calls
// these from the interaction path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, questStatus, coins, hasItem, serialize, deserialize,
  CHORE_ORDER, QUESTS, startCheer, watchLanterns, tellPipAboutLanterns
} from '../src/state.js';
import { reputation } from '../src/factions.js';
import { pipnoteEligible, startPipnote, deliverPipnote, finishPipnote, PIPNOTE_REWARD } from '../src/pipnote.js';
import { startConversation, applyChoice } from '../src/dialogue.js';

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

/** A state with the lantern favour finished, walked the way a player does it. */
function cheerDone() {
  const state = createInitialState();
  assert.equal(startCheer(state).changed, true);
  assert.equal(watchLanterns(state, 'dusk').changed, true);
  assert.equal(tellPipAboutLanterns(state).changed, true);
  assert.equal(questStatus(state, 'cheer'), 'done');
  return state;
}

/** A state carrying the note, not yet delivered. */
function carrying() {
  const state = cheerDone();
  assert.equal(startPipnote(state).changed, true);
  return state;
}

test('the errand is a chore with the wick-round purse shape', () => {
  assert.deepEqual(PIPNOTE_REWARD, { coins: 2, factionId: 'keepers', delta: 4 });
  assert.ok(CHORE_ORDER.includes('pipnote'), 'the note is a chore');
  // Round 284 appended the Lane Wake after pipnote, and round 286 the Porter's
  // Round after that; pipnote is still listed once, followed by the wake, then
  // the porter's round.
  assert.equal(CHORE_ORDER.filter((id) => id === 'pipnote').length, 1, 'listed once');
  assert.equal(CHORE_ORDER.indexOf('pipnote'), CHORE_ORDER.length - 3, 'followed by the Lane Wake and the Porter’s Round');
  assert.equal(CHORE_ORDER[CHORE_ORDER.length - 2], 'laneWake');
  assert.equal(CHORE_ORDER[CHORE_ORDER.length - 1], 'porterRound');
  assert.equal(QUESTS.pipnote.title, 'Pip’s Note');
  assert.deepEqual(QUESTS.pipnote.steps.map((s) => s.id), ['started', 'note_carried', 'delivered']);
});

test('the note is offered only after the lantern favour is finished', () => {
  const fresh = createInitialState();
  assert.equal(pipnoteEligible(fresh), false, 'no cheer, no errand');
  startCheer(fresh);
  assert.equal(pipnoteEligible(fresh), false, 'the favour in progress is not done');
  assert.equal(startPipnote(fresh).changed, false, 'and the start refuses');

  const state = cheerDone();
  assert.equal(pipnoteEligible(state), true, 'ribbon handed over, note offered');
  assert.equal(startPipnote(state).changed, true);
  assert.equal(pipnoteEligible(state), false, 'taken once, offered no more');
  assert.equal(startPipnote(state).changed, false, 'and cannot be taken twice');
});

test('taking the errand puts the paper in the pack and steps to carrying', () => {
  const state = cheerDone();
  const coinsBefore = coins(state);
  const result = startPipnote(state);
  assert.equal(result.changed, true);
  assert.equal(result.topic, 'pip_note_carried');
  assert.equal(questStatus(state, 'pipnote'), 'note_carried');
  assert.equal(hasItem(state, 'pip_note'), true);
  assert.equal(coins(state), coinsBefore, 'taking the note pays nothing; the walk pays');
});

test('delivery needs the step and the paper together, and removes the paper', () => {
  const state = carrying();
  const coinsBefore = coins(state);
  const result = deliverPipnote(state);
  assert.equal(result.changed, true);
  assert.equal(result.reward, PIPNOTE_REWARD.coins);
  assert.equal(coins(state), coinsBefore + PIPNOTE_REWARD.coins, 'Mara pays for the walk');
  assert.equal(hasItem(state, 'pip_note'), false, 'the note leaves the pack with Mara');
  assert.equal(questStatus(state, 'pipnote'), 'delivered');

  // The same button pressed again pays nothing: the step has moved on and the
  // paper is gone, so both gates refuse.
  const again = deliverPipnote(state);
  assert.equal(again.changed, false);
  assert.equal(coins(state), coinsBefore + PIPNOTE_REWARD.coins, 'no second payment');
});

test('delivery refuses on an incomplete errand, without paying', () => {
  const state = cheerDone();
  const coinsBefore = coins(state);
  assert.equal(deliverPipnote(state).changed, false, 'no note taken, nothing to hand over');
  assert.equal(coins(state), coinsBefore);
  assert.equal(questStatus(state, 'pipnote'), 'none');

  // A save that lost the paper mid-errand cannot collect on the step alone.
  const lost = carrying();
  lost.inventory = lost.inventory.filter((id) => id !== 'pip_note');
  assert.equal(deliverPipnote(lost).changed, false, 'the step without the paper refuses');
  assert.equal(questStatus(lost, 'pipnote'), 'note_carried');
});

test('the errand closes only on the report back to Pip, and pays nothing there', () => {
  const state = carrying();
  assert.equal(finishPipnote(state).changed, false, 'not delivered yet, nothing to report');
  deliverPipnote(state);
  const coinsAtAct = coins(state);
  const result = finishPipnote(state);
  assert.equal(result.changed, true);
  assert.equal(result.reward, 0, 'Mara already paid for the walk');
  assert.equal(coins(state), coinsAtAct, 'the report adds no coins');
  assert.equal(questStatus(state, 'pipnote'), 'done');
  assert.equal(finishPipnote(state).changed, false, 'closed once');
  assert.equal(deliverPipnote(state).changed, false, 'and the act stays closed');
});

test('the whole errand walks end to end through the real menus', () => {
  const state = cheerDone();
  const pipNode = startConversation(state, 'pip');
  const accept = pipNode.choices.find((c) => /small for me to carry/i.test(c.label));
  assert.ok(accept, 'Pip offers the note after the ribbon');
  const taken = applyChoice(state, 'pip', accept);
  assert.equal(taken.changed, true, taken.message);
  assert.equal(questStatus(state, 'pipnote'), 'note_carried');
  assert.equal(hasItem(state, 'pip_note'), true);

  const maraNode = startConversation(state, 'mara');
  const hand = maraNode.choices.find((c) => /Pip’s/i.test(c.label));
  assert.ok(hand, 'Mara can be handed the note');
  const coinsBefore = coins(state);
  const delivered = applyChoice(state, 'mara', hand);
  assert.equal(delivered.changed, true, delivered.message);
  assert.equal(questStatus(state, 'pipnote'), 'delivered');
  assert.equal(coins(state), coinsBefore + PIPNOTE_REWARD.coins);

  const backNode = startConversation(state, 'pip');
  const report = backNode.choices.find((c) => /Mara has your note/i.test(c.label));
  assert.ok(report, 'Pip can be told how Mara took it');
  const done = applyChoice(state, 'pip', report);
  assert.equal(done.changed, true, done.message);
  assert.equal(questStatus(state, 'cheer'), 'done', 'the lantern favour stays done');
  assert.equal(questStatus(state, 'pipnote'), 'done');
});

test('Pip does not offer the note before the ribbon, in the real menu', () => {
  const fresh = createInitialState();
  const node = startConversation(fresh, 'pip');
  assert.equal(node.choices.some((c) => /carry/i.test(c.label)), false);
  startCheer(fresh);
  const mid = startConversation(fresh, 'pip');
  assert.equal(mid.choices.some((c) => /carry/i.test(c.label)), false, 'mid-favour Pip asks about the wall, not notes');
});

test('a save round-trips every step of the errand', () => {
  const starts = [cheerDone(), carrying()];
  const delivered = carrying();
  deliverPipnote(delivered);
  starts.push(delivered);
  const done = carrying();
  deliverPipnote(done);
  finishPipnote(done);
  starts.push(done);
  for (const state of starts) {
    const restored = deserialize(serialize(state));
    assert.equal(restored.quests.pipnote, state.quests.pipnote, `step ${state.quests.pipnote} survives`);
    assert.equal(hasItem(restored, 'pip_note'), hasItem(state, 'pip_note'), 'the paper survives with the step');
  }
});

test('every export is total on junk state', () => {
  for (const junk of JUNK) {
    assert.equal(pipnoteEligible(junk), false, String(typeof junk));
    assert.equal(startPipnote(junk).changed, false);
    assert.equal(deliverPipnote(junk).changed, false);
    assert.equal(finishPipnote(junk).changed, false);
  }
  // A state with the quest table but no pack refuses rather than throwing:
  // the helpers assume an inventory, so the guard earns its keep here.
  const noPack = { quests: { cheer: 'done', pipnote: 'none' }, flags: {} };
  assert.equal(pipnoteEligible(noPack), false);
  assert.equal(startPipnote(noPack).changed, false);
  // A throwing getter on the quest table degrades to a refusal, not a crash.
  const hostile = {};
  Object.defineProperty(hostile, 'quests', { get() { throw new Error('boom'); } });
  Object.defineProperty(hostile, 'flags', { value: {} });
  Object.defineProperty(hostile, 'inventory', { value: [] });
  assert.equal(pipnoteEligible(hostile), false);
  assert.equal(startPipnote(hostile).changed, false);
  assert.equal(deliverPipnote(hostile).changed, false);
  assert.equal(finishPipnote(hostile).changed, false);
});

test('reputation moves once, with the payment', () => {
  const state = carrying();
  const before = reputation(state, 'keepers');
  deliverPipnote(state);
  assert.equal(reputation(state, 'keepers'), before + PIPNOTE_REWARD.delta);
  deliverPipnote(state);
  assert.equal(reputation(state, 'keepers'), before + PIPNOTE_REWARD.delta, 'no second rise');
});
