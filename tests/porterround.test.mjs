// The Porter's Round: Cob's crate check, the lane's last small errand.
//
// The properties that matter: the round is offered only once Wren's lane wake
// is walked, and only once; taking it puts Cob's slip in the pack and pays
// nothing; the check refuses every reading but the day whose previous reading
// was dawn (so the boot clock and a second day do not count), and refuses
// without the slip; the coins and the Watch standing are paid once at the
// close, keyed on a flag so a clock trick or a reloaded save cannot farm them;
// a missing slip can be re-issued while the round is live and never after; and
// every export is total on hostile state, because the dialogue and the frame
// loop call these on the way to the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, questStatus, coins, serialize, deserialize,
  CHORE_ORDER, QUESTS, getFlag, hasItem
} from '../src/state.js';
import { reputation } from '../src/factions.js';
import {
  porterroundEligible, startPorterround, checkPorterround, finishPorterround,
  reissuePorterSlip, PORTERROUND_REWARD, PORTERROUND_READING, PORTERROUND_PREVIOUS,
  PORTERROUND_ITEM
} from '../src/porterround.js';

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

/** Deep clone through JSON so a test can never mutate a shared state. */
const clone = (value) => JSON.parse(JSON.stringify(value));

/** A state with Wren's lane wake walked, the way a player leaves it. */
function wakeDone() {
  const state = createInitialState();
  state.quests.laneWake = 'done';
  state.flags.lanewakePaid = true;
  return state;
}

/** A state carrying Cob's round, not yet walked. */
function carrying() {
  const state = wakeDone();
  assert.equal(startPorterround(state).changed, true);
  assert.equal(questStatus(state, 'porterRound'), 'started');
  return state;
}

/** A state with the lane walked, ready to report back to Cob. */
function checked() {
  const state = carrying();
  assert.equal(checkPorterround(state, 'day', 'dawn').changed, true);
  assert.equal(questStatus(state, 'porterRound'), 'checked');
  return state;
}

test('the errand is a chore with the wick-round purse shape', () => {
  assert.deepEqual(PORTERROUND_REWARD, { coins: 2, factionId: 'watch', delta: 4 });
  assert.equal(PORTERROUND_READING, 'day');
  assert.equal(PORTERROUND_PREVIOUS, 'dawn');
  assert.equal(PORTERROUND_ITEM, 'porter_slip');
  assert.ok(CHORE_ORDER.includes('porterRound'), 'the crate round is a chore');
  assert.equal(CHORE_ORDER.filter((id) => id === 'porterRound').length, 1, 'listed once');
  assert.equal(CHORE_ORDER[CHORE_ORDER.length - 1], 'porterRound', 'and listed last');
  assert.equal(QUESTS.porterRound.title, 'The Porter’s Round');
  assert.deepEqual(QUESTS.porterRound.steps.map((s) => s.id), ['started', 'checked']);
  assert.equal(createInitialState().quests.porterRound, 'none');
});

test('the round is offered only after the wake is walked, and only once', () => {
  const fresh = createInitialState();
  assert.equal(porterroundEligible(fresh), false, 'no wake, no round');
  assert.equal(startPorterround(fresh).changed, false, 'and the start refuses');

  const startedWake = wakeDone();
  startedWake.quests.laneWake = 'started';
  assert.equal(porterroundEligible(startedWake), false, 'an unfinished wake refuses the offer');

  const state = wakeDone();
  assert.equal(porterroundEligible(state), true, 'wake walked, round offered');
  assert.equal(startPorterround(state).changed, true);
  assert.equal(porterroundEligible(state), false, 'taken once, offered no more');
  assert.equal(startPorterround(state).changed, false, 'and cannot be taken twice');
});

test('taking the round steps to started, adds the slip, and pays nothing', () => {
  const state = wakeDone();
  const coinsBefore = coins(state);
  const standingBefore = reputation(state, 'watch');
  const result = startPorterround(state);
  assert.equal(result.changed, true);
  assert.equal(result.topic, 'porter_round_started');
  assert.equal(questStatus(state, 'porterRound'), 'started');
  assert.equal(hasItem(state, 'porter_slip'), true, 'Cob hands over the slip');
  assert.equal(coins(state), coinsBefore, 'taking the round pays nothing; the close pays');
  assert.equal(reputation(state, 'watch'), standingBefore, 'and moves no standing');
});

test('the check requires the started step and the slip, whatever the reading', () => {
  const fresh = wakeDone();
  assert.equal(checkPorterround(fresh, 'day', 'dawn').changed, false, 'no round taken, no check');
  assert.equal(questStatus(fresh, 'porterRound'), 'none');

  const state = carrying();
  assert.equal(checkPorterround(state, 'dusk', 'day').changed, false, 'wrong reading is refused before any state moves');
  assert.equal(questStatus(state, 'porterRound'), 'started', 'and the step stays started');

  // A carried round whose slip left the pack cannot be checked until Cob
  // writes another one.
  const slipped = carrying();
  slipped.inventory = slipped.inventory.filter((id) => id !== 'porter_slip');
  assert.equal(checkPorterround(slipped, 'day', 'dawn').changed, false, 'no slip, the check refuses');
  assert.equal(questStatus(slipped, 'porterRound'), 'started');
  assert.equal(finishPorterround(slipped).changed, false, 'and it cannot be finished either');
});

test('the check refuses every reading but the day after a dawn', () => {
  const state = carrying();
  const refusals = [
    [null, 'dawn'], [undefined, 'dawn'], ['dawn', 'dawn'], ['dusk', 'dawn'], ['night', 'dawn'],
    ['day', null], ['day', undefined], ['day', 'day'], ['day', 'dusk'], ['day', 'night'],
    [undefined, undefined], ['junk', 'dawn'], ['day', 'junk'], ['Day', 'dawn'], [' day', 'dawn'],
    ['day', 'Dawn']
  ];
  for (const [reading, previous] of refusals) {
    const result = checkPorterround(state, reading, previous);
    assert.equal(result.changed, false, `(${String(reading)}, ${String(previous)}) is refused`);
    assert.equal(questStatus(state, 'porterRound'), 'started', 'and the step is untouched');
  }
  // Omitting the previous reading is the boot clock's shape: day with nothing
  // before it. It must not count.
  assert.equal(checkPorterround(state, 'day').changed, false, 'boot day with no previous is refused');
  assert.equal(questStatus(state, 'porterRound'), 'started');

  const accepted = checkPorterround(state, 'day', 'dawn');
  assert.equal(accepted.changed, true);
  assert.equal(accepted.topic, 'porter_round_checked');
  assert.equal(questStatus(state, 'porterRound'), 'checked');
  assert.equal(checkPorterround(state, 'day', 'dawn').changed, false, 'the check closes once');
  assert.equal(questStatus(state, 'porterRound'), 'checked');
});

test('finishing closes the count and pays once, and only from checked', () => {
  const notYet = carrying();
  const coinsAtStart = coins(notYet);
  const standingAtStart = reputation(notYet, 'watch');
  assert.equal(finishPorterround(notYet).changed, false, 'a promise is not a counted round');
  assert.equal(coins(notYet), coinsAtStart, 'and pays nothing');
  assert.equal(reputation(notYet, 'watch'), standingAtStart);
  assert.equal(questStatus(notYet, 'porterRound'), 'started');

  const fresh = wakeDone();
  assert.equal(finishPorterround(fresh).changed, false, 'no round, nothing to close');

  const state = checked();
  const coinsBefore = coins(state);
  const standingBefore = reputation(state, 'watch');
  const result = finishPorterround(state);
  assert.equal(result.changed, true);
  assert.equal(result.topic, 'porter_round_done');
  assert.equal(result.opinion, 2);
  assert.equal(result.reward, PORTERROUND_REWARD.coins);
  assert.equal(coins(state), coinsBefore + PORTERROUND_REWARD.coins, 'Cob pays the purse');
  assert.equal(reputation(state, 'watch'), standingBefore + PORTERROUND_REWARD.delta, 'and the Watch thanks you once');
  assert.equal(questStatus(state, 'porterRound'), 'done');
  assert.equal(hasItem(state, 'porter_slip'), false, 'Cob takes the slip back');
  assert.equal(getFlag(state, 'porterroundPaid'), true, 'the payment is keyed on the flag');

  const again = finishPorterround(state);
  assert.equal(again.changed, false, 'closed once');
  assert.equal(coins(state), coinsBefore + PORTERROUND_REWARD.coins, 'no second payment');
  assert.equal(reputation(state, 'watch'), standingBefore + PORTERROUND_REWARD.delta, 'no second standing');
});

test('a save reset back to checked with the flag set refuses and pays nothing', () => {
  const state = checked();
  finishPorterround(state);
  const paidCoins = coins(state);
  const paidStanding = reputation(state, 'watch');

  // The usual clock trick: step the quest back, put the slip back, and try to
  // close it again.
  state.quests.porterRound = 'checked';
  state.inventory.push('porter_slip');
  assert.equal(getFlag(state, 'porterroundPaid'), true, 'the flag survives the reset');
  const result = finishPorterround(state);
  assert.equal(result.changed, false);
  assert.equal(questStatus(state, 'porterRound'), 'checked', 'the reset step is not closed again');
  assert.equal(coins(state), paidCoins, 'not one coin more');
  assert.equal(reputation(state, 'watch'), paidStanding, 'not one point more');
});

test('a missing slip is re-issued only while the round is live', () => {
  // Untaken: nothing to re-issue.
  const fresh = wakeDone();
  assert.equal(reissuePorterSlip(fresh).changed, false, 'no round, no slip');
  assert.equal(hasItem(fresh, 'porter_slip'), false);

  // Started without the slip: Cob writes another.
  const started = carrying();
  started.inventory = started.inventory.filter((id) => id !== 'porter_slip');
  assert.equal(reissuePorterSlip(started).changed, true, 'a live round gets the slip back');
  assert.equal(hasItem(started, 'porter_slip'), true);
  assert.equal(reissuePorterSlip(started).changed, false, 'and only one extra slip is written');

  // Checked without the slip: still re-issued, so the report can be made.
  const checkedState = checked();
  checkedState.inventory = checkedState.inventory.filter((id) => id !== 'porter_slip');
  assert.equal(reissuePorterSlip(checkedState).changed, true, 'a checked round gets the slip back too');
  assert.equal(finishPorterround(checkedState).changed, true, 'and can then be handed in');

  // Done: never re-issued.
  const done = checked();
  finishPorterround(done);
  assert.equal(reissuePorterSlip(done).changed, false, 'a finished round is not re-issued a slip');
  assert.equal(hasItem(done, 'porter_slip'), false);
});

test('a save round-trips the round, the slip and its payment flag', () => {
  const starts = [wakeDone(), carrying(), checked()];
  const done = checked();
  finishPorterround(done);
  starts.push(done);
  for (const state of starts) {
    const restored = deserialize(serialize(state));
    assert.equal(restored.quests.porterRound, state.quests.porterRound, `step ${state.quests.porterRound} survives`);
    assert.equal(getFlag(restored, 'porterroundPaid'), getFlag(state, 'porterroundPaid'), 'the payment flag survives');
    assert.equal(hasItem(restored, 'porter_slip'), hasItem(state, 'porter_slip'), 'the slip survives');
  }
  const restoredDone = deserialize(serialize(done));
  assert.equal(restoredDone.quests.porterRound, 'done');
  assert.equal(getFlag(restoredDone, 'porterroundPaid'), true);
  assert.equal(finishPorterround(restoredDone).changed, false, 'and the reloaded save cannot be paid twice');
});

test('every export is total on junk state', () => {
  for (const junk of JUNK) {
    assert.equal(porterroundEligible(junk), false, String(typeof junk));
    assert.equal(startPorterround(junk).changed, false, String(typeof junk));
    assert.equal(checkPorterround(junk, 'day', 'dawn').changed, false, String(typeof junk));
    assert.equal(finishPorterround(junk).changed, false, String(typeof junk));
    assert.equal(reissuePorterSlip(junk).changed, false, String(typeof junk));
  }
  // A state with the quest table but no flag or inventory table refuses rather
  // than throwing: the helpers assume all three, so the guard earns its keep.
  const noFlags = { quests: { laneWake: 'done', porterRound: 'started' }, inventory: ['porter_slip'] };
  assert.equal(porterroundEligible(noFlags), false);
  assert.equal(startPorterround(noFlags).changed, false);
  assert.equal(checkPorterround(noFlags, 'day', 'dawn').changed, false);
  const noQuests = { flags: {}, inventory: [] };
  assert.equal(porterroundEligible(noQuests), false);
  assert.equal(startPorterround(noQuests).changed, false);

  // A throwing getter on the quest table degrades to a refusal, not a crash.
  const hostileQuests = {};
  Object.defineProperty(hostileQuests, 'quests', { get() { throw new Error('boom'); } });
  Object.defineProperty(hostileQuests, 'flags', { value: {} });
  Object.defineProperty(hostileQuests, 'inventory', { value: [] });
  assert.equal(porterroundEligible(hostileQuests), false);
  assert.equal(startPorterround(hostileQuests).changed, false);
  assert.equal(checkPorterround(hostileQuests, 'day', 'dawn').changed, false);
  assert.equal(finishPorterround(hostileQuests).changed, false);
  assert.equal(reissuePorterSlip(hostileQuests).changed, false);

  // A throwing getter on the flag table is the same: refused, never thrown.
  const hostileFlags = {};
  Object.defineProperty(hostileFlags, 'quests', { value: { laneWake: 'done', porterRound: 'checked' } });
  Object.defineProperty(hostileFlags, 'flags', { get() { throw new Error('boom'); } });
  Object.defineProperty(hostileFlags, 'inventory', { value: ['porter_slip'] });
  assert.equal(porterroundEligible(hostileFlags), false);
  assert.equal(startPorterround(hostileFlags).changed, false);
  assert.equal(checkPorterround(hostileFlags, 'day', 'dawn').changed, false);
  assert.equal(finishPorterround(hostileFlags).changed, false);

  // A throwing getter on the inventory: refused, never thrown.
  const hostilePack = {};
  Object.defineProperty(hostilePack, 'quests', { value: { laneWake: 'done', porterRound: 'started' } });
  Object.defineProperty(hostilePack, 'flags', { value: {} });
  Object.defineProperty(hostilePack, 'inventory', { get() { throw new Error('boom'); } });
  assert.equal(porterroundEligible(hostilePack), false);
  assert.equal(startPorterround(hostilePack).changed, false);
  assert.equal(checkPorterround(hostilePack, 'day', 'dawn').changed, false);
  assert.equal(finishPorterround(hostilePack).changed, false);

  // A status row holding something that is not a step id is a corrupt save: the
  // offer refuses rather than being extended over a row it cannot read, and
  // start/check/finish refuse too.
  const badStatus = { quests: { laneWake: 'done', porterRound: 42 }, flags: {}, inventory: [] };
  assert.equal(porterroundEligible(badStatus), false, 'junk status refuses the offer');
  assert.equal(startPorterround(badStatus).changed, false, 'and the start refuses');
  assert.equal(checkPorterround(badStatus, 'day', 'dawn').changed, false, 'and still cannot be checked');
  assert.equal(finishPorterround(badStatus).changed, false, 'or be closed');

  // Coins never turn NaN, however hostile the purse.
  const junkPurse = checked();
  junkPurse.flags.coins = 'not a number';
  finishPorterround(junkPurse);
  assert.ok(Number.isFinite(coins(junkPurse)), 'coins stay finite after the close');
});
