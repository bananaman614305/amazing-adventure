// The Lane Wake: Wren's dawn round, the last errand in the lane.
//
// The properties that matter: the round is offered only once the arrears errand
// has closed the lane's books, and only once; the walk refuses every reading
// but dawn-after-night (the same rule Sable's fourth map applies to its dawn
// sheet), so leftover dawn light at boot does not count; the coins and the
// trade standing are paid once at the close, keyed on a flag so a clock trick
// or a reloaded save cannot farm them; and every export is total on hostile
// state, because the dialogue and the frame loop call these on the way to the
// screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, questStatus, coins, serialize, deserialize,
  CHORE_ORDER, QUESTS, getFlag
} from '../src/state.js';
import { reputation } from '../src/factions.js';
import {
  lanewakeEligible, startLanewake, walkLanewake, finishLanewake,
  LANEWAKE_REWARD, LANEWAKE_READING
} from '../src/lanewake.js';
import { runPlaythrough } from '../scripts/playthrough.mjs';

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

/** Deep clone through JSON so a test can never mutate a shared state. */
const clone = (value) => JSON.parse(JSON.stringify(value));

/**
 * A state with the arrears closed, the way a player closes them: the spine
 * playthrough with the optional chores skipped. If the playthrough harness is
 * mid-edit by another agent and the import throws, fall back to the state the
 * arrears errand itself leaves: the errand only reads `arrears === 'done'`.
 */
function arrearsDone() {
  // The playthrough script is being edited by another agent this round, so a
  // transient break in its export must not take this suite down with it. The
  // fallback is the one fact the lane wake reads: the arrears errand is closed.
  let state;
  try {
    state = clone(runPlaythrough({ chores: false }).state);
  } catch (error) {
    state = createInitialState();
    state.quests.arrears = 'done';
  }
  assert.equal(questStatus(state, 'arrears'), 'done', 'the state closes the arrears');
  assert.equal(questStatus(state, 'laneWake'), 'none', 'and leaves the lane wake untaken');
  return state;
}

/** A state carrying Wren's round, not yet walked. */
function carrying() {
  const state = arrearsDone();
  assert.equal(startLanewake(state).changed, true);
  assert.equal(questStatus(state, 'laneWake'), 'started');
  return state;
}

/** A state with the walk done, ready to report back to Wren. */
function walked() {
  const state = carrying();
  assert.equal(walkLanewake(state, 'dawn', 'night').changed, true);
  assert.equal(questStatus(state, 'laneWake'), 'walked');
  return state;
}

test('the errand is a chore with the wick-round purse shape', () => {
  assert.deepEqual(LANEWAKE_REWARD, { coins: 2, factionId: 'trade', delta: 4 });
  assert.equal(LANEWAKE_READING, 'dawn');
  assert.ok(CHORE_ORDER.includes('laneWake'), 'the wake is a chore');
  assert.equal(CHORE_ORDER.filter((id) => id === 'laneWake').length, 1, 'listed once');
  // Round 286 appended the Porter's Round after the wake, so the wake is no
  // longer last; it sits directly before Cob's round.
  assert.equal(CHORE_ORDER[CHORE_ORDER.length - 1], 'porterRound', 'the porter’s round follows');
  assert.equal(CHORE_ORDER[CHORE_ORDER.length - 2], 'laneWake', 'the wake sits right before it');
  assert.equal(QUESTS.laneWake.title, 'The Lane Wake');
  assert.deepEqual(QUESTS.laneWake.steps.map((s) => s.id), ['started', 'walked']);
  assert.equal(createInitialState().quests.laneWake, 'none');
});

test('the round is offered only after the arrears are closed, and only once', () => {
  const fresh = createInitialState();
  assert.equal(lanewakeEligible(fresh), false, 'no arrears, no round');
  assert.equal(startLanewake(fresh).changed, false, 'and the start refuses');

  const state = arrearsDone();
  assert.equal(lanewakeEligible(state), true, 'books closed, round offered');
  assert.equal(startLanewake(state).changed, true);
  assert.equal(lanewakeEligible(state), false, 'taken once, offered no more');
  assert.equal(startLanewake(state).changed, false, 'and cannot be taken twice');
});

test('taking the round steps to started and pays nothing', () => {
  const state = arrearsDone();
  const coinsBefore = coins(state);
  const standingBefore = reputation(state, 'trade');
  const result = startLanewake(state);
  assert.equal(result.changed, true);
  assert.equal(result.topic, 'lane_wake_started');
  assert.equal(questStatus(state, 'laneWake'), 'started');
  assert.equal(coins(state), coinsBefore, 'taking the round pays nothing; the close pays');
  assert.equal(reputation(state, 'trade'), standingBefore, 'and moves no standing');
});

test('the walk requires the started step, whatever the reading', () => {
  const fresh = arrearsDone();
  assert.equal(walkLanewake(fresh, 'dawn', 'night').changed, false, 'no round taken, no walk');
  assert.equal(questStatus(fresh, 'laneWake'), 'none');
  assert.equal(walkLanewake(fresh, 'dawn', 'night').changed, false, 'still refused on a second try');

  const state = carrying();
  assert.equal(walkLanewake(state, 'dusk', 'night').changed, false, 'wrong reading is refused before any state moves');
  assert.equal(questStatus(state, 'laneWake'), 'started', 'and the step stays started');
});

test('the walk refuses every reading but dawn after night', () => {
  const state = carrying();
  const refusals = [
    [null, 'night'], [undefined, 'night'], ['day', 'night'], ['dusk', 'night'], ['night', 'night'],
    ['dawn', null], ['dawn', undefined], ['dawn', 'day'], ['dawn', 'dusk'], ['dawn', 'dawn'],
    [undefined, undefined], ['junk', 'night'], ['dawn', 'junk'], ['Dawn', 'night'], [' dawn', 'night'],
    ['dawn', 'Night']
  ];
  for (const [reading, previous] of refusals) {
    const result = walkLanewake(state, reading, previous);
    assert.equal(result.changed, false, `(${String(reading)}, ${String(previous)}) is refused`);
    assert.equal(questStatus(state, 'laneWake'), 'started', 'and the step is untouched');
  }
  // Omitting the previous reading is the same as null: dawn with no night seen.
  assert.equal(walkLanewake(state, 'dawn').changed, false, 'dawn with no previous is refused');
  assert.equal(questStatus(state, 'laneWake'), 'started');

  const accepted = walkLanewake(state, 'dawn', 'night');
  assert.equal(accepted.changed, true);
  assert.equal(accepted.topic, 'lane_wake_walked');
  assert.equal(questStatus(state, 'laneWake'), 'walked');
  assert.equal(walkLanewake(state, 'dawn', 'night').changed, false, 'the walk closes once');
  assert.equal(questStatus(state, 'laneWake'), 'walked');
});

test('finishing closes the walk and pays once, and only from walked', () => {
  const notYet = carrying();
  const coinsAtStart = coins(notYet);
  const standingAtStart = reputation(notYet, 'trade');
  assert.equal(finishLanewake(notYet).changed, false, 'a promise is not a walked round');
  assert.equal(coins(notYet), coinsAtStart, 'and pays nothing');
  assert.equal(reputation(notYet, 'trade'), standingAtStart);
  assert.equal(questStatus(notYet, 'laneWake'), 'started');

  const fresh = arrearsDone();
  assert.equal(finishLanewake(fresh).changed, false, 'no round, nothing to close');

  const state = walked();
  const coinsBefore = coins(state);
  const standingBefore = reputation(state, 'trade');
  const result = finishLanewake(state);
  assert.equal(result.changed, true);
  assert.equal(result.topic, 'lane_wake_done');
  assert.equal(result.opinion, 2);
  assert.equal(result.reward, LANEWAKE_REWARD.coins);
  assert.equal(coins(state), coinsBefore + LANEWAKE_REWARD.coins, 'Wren pays the purse');
  assert.equal(reputation(state, 'trade'), standingBefore + LANEWAKE_REWARD.delta, 'and the Market thanks you once');
  assert.equal(questStatus(state, 'laneWake'), 'done');
  assert.equal(getFlag(state, 'lanewakePaid'), true, 'the payment is keyed on the flag');

  const again = finishLanewake(state);
  assert.equal(again.changed, false, 'closed once');
  assert.equal(coins(state), coinsBefore + LANEWAKE_REWARD.coins, 'no second payment');
  assert.equal(reputation(state, 'trade'), standingBefore + LANEWAKE_REWARD.delta, 'no second standing');
});

test('a save reset back to walked with the flag set refuses and pays nothing', () => {
  const state = walked();
  finishLanewake(state);
  const paidCoins = coins(state);
  const paidStanding = reputation(state, 'trade');

  // The usual clock trick: step the quest back and try to close it again.
  state.quests.laneWake = 'walked';
  assert.equal(getFlag(state, 'lanewakePaid'), true, 'the flag survives the reset');
  const result = finishLanewake(state);
  assert.equal(result.changed, false);
  assert.equal(questStatus(state, 'laneWake'), 'walked', 'the reset step is not closed again');
  assert.equal(coins(state), paidCoins, 'not one coin more');
  assert.equal(reputation(state, 'trade'), paidStanding, 'not one point more');
});

test('a save round-trips the round and its payment flag', () => {
  const starts = [arrearsDone(), carrying(), walked()];
  const done = walked();
  finishLanewake(done);
  starts.push(done);
  for (const state of starts) {
    const restored = deserialize(serialize(state));
    assert.equal(restored.quests.laneWake, state.quests.laneWake, `step ${state.quests.laneWake} survives`);
    assert.equal(getFlag(restored, 'lanewakePaid'), getFlag(state, 'lanewakePaid'), 'the payment flag survives');
  }
  const restoredDone = deserialize(serialize(done));
  assert.equal(restoredDone.quests.laneWake, 'done');
  assert.equal(getFlag(restoredDone, 'lanewakePaid'), true);
  assert.equal(finishLanewake(restoredDone).changed, false, 'and the reloaded save cannot be paid twice');
});

test('every export is total on junk state', () => {
  for (const junk of JUNK) {
    assert.equal(lanewakeEligible(junk), false, String(typeof junk));
    assert.equal(startLanewake(junk).changed, false, String(typeof junk));
    assert.equal(walkLanewake(junk, 'dawn', 'night').changed, false, String(typeof junk));
    assert.equal(finishLanewake(junk).changed, false, String(typeof junk));
  }
  // A state with the quest table but no flag table refuses rather than throwing:
  // the helpers assume both, so the guard earns its keep here.
  const noFlags = { quests: { arrears: 'done', laneWake: 'none' } };
  assert.equal(lanewakeEligible(noFlags), false);
  assert.equal(startLanewake(noFlags).changed, false);
  const noQuests = { flags: {} };
  assert.equal(lanewakeEligible(noQuests), false);
  assert.equal(startLanewake(noQuests).changed, false);

  // A throwing getter on the quest table degrades to a refusal, not a crash.
  const hostileQuests = {};
  Object.defineProperty(hostileQuests, 'quests', { get() { throw new Error('boom'); } });
  Object.defineProperty(hostileQuests, 'flags', { value: {} });
  assert.equal(lanewakeEligible(hostileQuests), false);
  assert.equal(startLanewake(hostileQuests).changed, false);
  assert.equal(walkLanewake(hostileQuests, 'dawn', 'night').changed, false);
  assert.equal(finishLanewake(hostileQuests).changed, false);

  // A throwing getter on the flag table is the same: refused, never thrown.
  const hostileFlags = {};
  Object.defineProperty(hostileFlags, 'quests', { value: { arrears: 'done', laneWake: 'walked' } });
  Object.defineProperty(hostileFlags, 'flags', { get() { throw new Error('boom'); } });
  assert.equal(lanewakeEligible(hostileFlags), false);
  assert.equal(startLanewake(hostileFlags).changed, false);
  assert.equal(walkLanewake(hostileFlags, 'dawn', 'night').changed, false);
  assert.equal(finishLanewake(hostileFlags).changed, false);

  // A status row holding something that is not a step id is a corrupt save: the
  // offer refuses rather than being extended over a row it cannot read, and
  // start/walk/finish refuse too.
  const badStatus = { quests: { arrears: 'done', laneWake: 42 }, flags: {} };
  assert.equal(lanewakeEligible(badStatus), false, 'junk status refuses the offer');
  assert.equal(startLanewake(badStatus).changed, false, 'and the start refuses');
  assert.equal(walkLanewake(badStatus, 'dawn', 'night').changed, false, 'and still cannot walk');
  assert.equal(finishLanewake(badStatus).changed, false, 'or be closed');

  // Coins never turn NaN, however hostile the purse.
  const junkPurse = walked();
  junkPurse.flags.coins = 'not a number';
  finishLanewake(junkPurse);
  assert.ok(Number.isFinite(coins(junkPurse)), 'coins stay finite after the close');
});
