// Round 60: The Wick Round, Mara's dusk chore for the Keepers.
//
// The point of these tests is that the chore costs a real walk in the right
// phase and pays once, so it cannot become a coin button beside the fountain.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, coins, questStatus, getFlag, journalEntries, questCounts,
  startLanterns, startKey, setQuestStep, startWicks, trimWicks, finishWicks,
  wicksUnlocked, wicksAtDawn, WICKS_REWARD, CHORE_ORDER, QUEST_ORDER, QUESTS,
  serialize, deserialize
} from '../src/state.js';
import { reputation } from '../src/factions.js';
import { wicksActive, wicksHint } from '../src/areas.js';
import { PLAZA_LAMPS, WICKS_SPOT } from '../src/lamps.js';
import { WICK_WINDOW_PHRASE } from '../src/wickwindow.js';

/** Puts the key quest on the board so questCounts has something to attribute. */
function startKeyQuest(state) {
  startKey(state);
}

/** A state that has finished the lanterns quest, which is what unlocks Mara. */
function afterLanterns() {
  const state = createInitialState();
  startLanterns(state);
  setQuestStep(state, 'lanterns', 'done');
  return state;
}

// The oil quest needs the whole trading chain; the chore only reads its status,
// so the test sets the step the way deliverOil does.

test('Mara will not offer the wick round before the lanterns are saved', () => {
  const state = createInitialState();
  assert.equal(wicksUnlocked(state), false);
  const result = startWicks(state);
  assert.equal(result.changed, false);
  assert.match(result.message, /north lantern/);
  assert.equal(questStatus(state, 'wicks'), 'none');
});

test('the wick round starts once, with a journal promise', () => {
  const state = afterLanterns();
  assert.equal(wicksUnlocked(state), true);
  const started = startWicks(state);
  assert.equal(started.changed, true);
  assert.match(started.message, /Wick Round/);
  assert.equal(questStatus(state, 'wicks'), 'started');

  // The promise is a quest step, so the journal shows it and the HUD counts it.
  assert.match(journalEntries(state).find((e) => e.id === 'wicks').text, /wick round/);
  assert.equal(questCounts(state).active, 1);

  // Asking twice is refused, not rewarded.
  assert.equal(startWicks(state).changed, false);
});

test('trimming is a lit-window act, not a noon click', () => {
  const state = afterLanterns();
  startWicks(state);
  const noon = trimWicks(state, 'day');
  assert.equal(noon.changed, false);
  // The refusal quotes the one shared phrase, so it cannot re-narrow the window
  // to dusk alone and tell a night-phase player the round is shut.
  assert.ok(noon.message.includes(WICK_WINDOW_PHRASE), noon.message);
  assert.equal(questStatus(state, 'wicks'), 'started');

  const dusk = trimWicks(state, 'dusk');
  assert.equal(dusk.changed, true);
  assert.equal(questStatus(state, 'wicks'), 'trimmed');
  assert.match(journalEntries(state).find((e) => e.id === 'wicks').text, /trimmed/);
});

test('the trim is accepted in the night phase too, not only at dusk', () => {
  // The guard has always accepted dusk OR night (round 60). This test pins the
  // night half, which the wording used to hide from the player.
  const state = afterLanterns();
  startWicks(state);
  const night = trimWicks(state, 'night');
  assert.equal(night.changed, true, 'a night-phase trim is a real trim');
  assert.equal(night.reward, WICKS_REWARD.coins);
  assert.equal(questStatus(state, 'wicks'), 'trimmed');
  // And dawn is still not a trim.
  const second = afterLanterns();
  startWicks(second);
  assert.equal(trimWicks(second, 'dawn').changed, false);
});

test('the trim pays once, and a later night cannot farm the flag', () => {
  const state = afterLanterns();
  startWicks(state);
  const before = coins(state);
  const paid = trimWicks(state, 'dusk');
  assert.equal(paid.reward, WICKS_REWARD.coins);
  assert.equal(coins(state), before + WICKS_REWARD.coins);
  assert.equal(getFlag(state, 'wicksPaid'), true);

  // Dawn clears the night's act (so the round can be walked again), but the
  // purse flag stays set: trimming again is not another wage.
  wicksAtDawn(state, 'day');
  assert.equal(getFlag(state, 'wicksTrimmed'), false);
  const afterDawn = coins(state);
  const again = trimWicks(state, 'dusk');
  // A refusal carries no purse at all; the assert that matters is the balance.
  assert.ok(!again.reward, 'no second wage is offered');
  assert.equal(coins(state), afterDawn);
});

test('dawn clears the walk but only at day', () => {
  const state = afterLanterns();
  startWicks(state);
  trimWicks(state, 'dusk');
  assert.equal(wicksAtDawn(state, 'night').reset, false);
  assert.equal(getFlag(state, 'wicksTrimmed'), true);
  assert.equal(wicksAtDawn(state, 'day').reset, true);
  assert.equal(getFlag(state, 'wicksTrimmed'), false);
});

test('the chore closes with Mara, after the act', () => {
  const state = afterLanterns();
  startKeyQuest(state); // the spine's own quest, so the counts are attributable
  startWicks(state);
  const early = finishWicks(state);
  assert.equal(early.changed, false, 'a promise is not a walked round');
  assert.match(early.message, /waiting on a walked/);

  const wage = trimWicks(state, 'dusk');
  // The trim pays Keepers standing; closing with Mara is personal opinion, not
  // another faction swing, so measure the finish on top of the wage.
  const keepers = reputation(state, 'keepers');
  const done = finishWicks(state);
  assert.equal(done.changed, true);
  assert.equal(questStatus(state, 'wicks'), 'done');
  assert.match(done.message, /Wick Round/);
  assert.ok(keepers > 0, 'the trim already paid the faction (wage asserted above)');
  assert.equal(reputation(state, 'keepers'), keepers, 'closing is personal opinion, not a second faction swing');
  assert.match(journalEntries(state).find((e) => e.id === 'wicks').text, /Mara knows it/);
  // done: the key quest plus this chore; active: the wick round is closed.
  assert.deepEqual(questCounts(state), { active: 1, done: 2 });
});

test('the chore hotspot answers at noon but is not trim-able', () => {
  const state = afterLanterns();
  assert.equal(wicksActive(state), false, 'no hotspot before the chore is taken');
  startWicks(state);
  assert.equal(wicksActive(state), true);
  assert.equal(wicksHint(state, 'dusk'), 'trim the plaza lanterns');
  assert.equal(wicksHint(state, 'day'), 'the plaza lanterns');
  assert.ok(WICKS_SPOT.range > 0);
  // The hotspot must sit on a real post, not a hand-typed point in open floor.
  assert.ok(
    PLAZA_LAMPS.some((lamp) => lamp.x === WICKS_SPOT.x && lamp.z === WICKS_SPOT.z),
    'the wick hotspot is one of the plaza lamp posts'
  );
  assert.ok(WICKS_SPOT.range <= 3, 'the reach stays a post-side hotspot, not a plaza-wide one');
});

test('the wick hotspot sits on a plaza lamp, not the middle of the square', () => {
  // The nearest post to the hotspot must be the hotspot itself: distance 0. If
  // the old (2.6, -6.2) point came back, the nearest lamp would be metres away.
  const nearest = Math.min(...PLAZA_LAMPS.map((lamp) => Math.hypot(lamp.x - WICKS_SPOT.x, lamp.z - WICKS_SPOT.z)));
  assert.equal(nearest, 0, 'the hotspot is exactly on a lamp');

  // And it is far from the plaza centre relative to its reach, so a hotspot in
  // the middle of the flagstones could never satisfy both this and the line
  // above at once.
  const toCentre = Math.hypot(WICKS_SPOT.x, WICKS_SPOT.z);
  assert.ok(
    toCentre > WICKS_SPOT.range * 3,
    `centre is ${toCentre} m away, far beyond the ${WICKS_SPOT.range} m reach`
  );
});

test('a done chore survives a save round trip and counts as a chore, not a spine quest', () => {
  const state = afterLanterns();
  startWicks(state);
  trimWicks(state, 'dusk');
  finishWicks(state);
  const raw = serialize(state);
  const loaded = deserialize(raw);
  assert.ok(loaded, 'the save parses');
  assert.equal(questStatus(loaded, 'wicks'), 'done');
  assert.match(journalEntries(loaded).find((e) => e.id === 'wicks').text, /Mara knows it/);
  // The chores are tracked but stay outside the spine's order.
  assert.equal(QUESTS.wicks.title, 'The Wick Round');
  assert.ok(!QUEST_ORDER.includes('wicks'), 'the wick round is a chore, not a spine quest');
  assert.deepEqual(CHORE_ORDER, ['wicks', 'tally', 'maps', 'pipnote', 'laneWake', 'porterRound']);
});

// --- Round 183: the done text names the pay --------------------------------
// The done clause "Two coins for the round, and the Keepers' thanks besides."
// must describe the purse trimWicks already paid: exactly WICKS_REWARD.coins
// and +WICKS_REWARD.delta Keepers standing, once, with the pay keyed on the
// wicksPaid flag so no clock trick farms it.

test('the wick round done text names the pay the trim made', () => {
  const state = afterLanterns();
  startWicks(state);
  const before = coins(state);
  const keepers = reputation(state, 'keepers');
  trimWicks(state, 'dusk');
  const paid = trimWicks(state, 'dusk');
  // The second trim is refused outright: a trimmed plaza is not a second wage.
  assert.equal(paid.changed, false, 'the trim cannot be taken twice');
  finishWicks(state);
  const text = journalEntries(state).find((e) => e.id === 'wicks').text;
  assert.ok(text.includes('Two coins for the round, and the Keepers’ thanks besides.'),
    'the done clause names the purse and the faction');
  assert.equal(coins(state), before + WICKS_REWARD.coins, 'the text matches the purse exactly');
  assert.equal(reputation(state, 'keepers'), keepers + WICKS_REWARD.delta,
    'the thanks match the faction delta the trim applied');
});

test('a trimmed but unfinished round does not yet name the pay', () => {
  // The pay clause lives in the done text, so the journal must not promise it
  // before Mara has closed the round: the trim pays the purse, the done text
  // pays the sentence, and the two are not interchangeable.
  const state = afterLanterns();
  startWicks(state);
  trimWicks(state, 'dusk');
  const text = journalEntries(state).find((e) => e.id === 'wicks').text;
  assert.ok(!text.includes('Two coins'), 'the step text stays about the walk');
  assert.match(text, /trimmed/);
});
