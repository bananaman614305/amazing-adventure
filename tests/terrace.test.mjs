// Round 172: the terrace view. The game never recorded that the player
// reached the terrace; these tests hold the module's totality contract and
// the Sable reaction lines: first visit is the only visit, the flag reads
// total on junk, and reactions appear only for active quests at a seen
// terrace, in quest order.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, setQuestStep,
  startKey, pickUpKey, returnKey, startToll, collectToll, waiveToll, finishToll
} from '../src/state.js';
import {
  visitTerrace, seenTerrace, terraceReaction, terraceReactions,
  REACTIONS, REACTION_LABELS, KEY_FOUND_LINE, KEY_DONE_LINE,
  ARREARS_DELIVERED_LINE, ARREARS_DONE_PAY_LINE, ARREARS_DONE_FORGIVE_LINE, ARREARS_SETTLED_LINE,
  TOLL_DONE_COLLECTED_LINE, TOLL_DONE_WAIVED_LINE, TOLL_SETTLED_LINE, FOUNTAIN_COIN_REACTION, BUNTING_REACTION
} from '../src/terrace.js';
import { BUNTING_REPAIR_FLAG } from '../src/buntingrepair.js';

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

test('visitTerrace is total: false on every junk input, never throws', () => {
  for (const j of JUNK) {
    assert.equal(visitTerrace(j), false);
  }
});

test('seenTerrace is total: false on every junk input, never throws', () => {
  for (const j of JUNK) {
    assert.equal(seenTerrace(j), false);
  }
});

test('a state without flags or quests tables is unusable', () => {
  assert.equal(visitTerrace({}), false);
  assert.equal(seenTerrace({}), false);
  assert.deepEqual(terraceReactions({}), []);
  assert.equal(terraceReaction({}, 'toll'), '');
});

test('first visit is the only visit', () => {
  const state = createInitialState();
  assert.equal(visitTerrace(state), true);
  assert.equal(seenTerrace(state), true);
  assert.equal(visitTerrace(state), false);
  assert.equal(visitTerrace(state), false);
});

test('reactions are empty before the terrace is seen', () => {
  const state = createInitialState();
  setQuestStep(state, 'toll', 'started');
  assert.equal(terraceReactions(state).length, 0);
  for (const id of Object.keys(REACTIONS)) {
    assert.equal(terraceReaction(state, id), '');
  }
});

test('at a seen terrace, only active quests get a reaction, in quest order', () => {
  const state = createInitialState();
  // Only quests that have a reaction line can appear. toll is quest 4,
  // wicks is a late chore; set their steps directly (startToll needs the
  // gate open, so go through state instead of the guards).
  setQuestStep(state, 'toll', 'started');
  setQuestStep(state, 'wicks', 'started');
  assert.equal(visitTerrace(state), true);
  const reactions = terraceReactions(state);
  assert.deepEqual(reactions.map((r) => r.quest), ['toll', 'wicks']);
  for (const r of reactions) {
    assert.equal(typeof r.line, 'string');
    assert.ok(r.line.length > 0);
    assert.ok(REACTIONS[r.quest] === r.line);
    // The choice is a button, so its label must be a short menu line, not the
    // whole spoken sentence.
    assert.equal(r.label, REACTION_LABELS[r.quest]);
    assert.ok(r.label.length <= 40, `label for ${r.quest} is a menu line`);
    assert.ok(r.label.length < r.line.length, `label for ${r.quest} is shorter than the reply`);
  }
});

test('every reaction has a short label, and every label a reaction', () => {
  assert.deepEqual(Object.keys(REACTION_LABELS).sort(), Object.keys(REACTIONS).sort());
  for (const [questId, label] of Object.entries(REACTION_LABELS)) {
    assert.equal(typeof label, 'string');
    assert.ok(label.length > 0 && label.length <= 40, `${questId} label is short`);
  }
});

test('terraceReaction is total on unknown quest ids and junk state', () => {
  const state = createInitialState();
  assert.equal(terraceReaction(state, 'nope'), '');
  assert.equal(terraceReaction(state, 42), '');
  assert.equal(terraceReaction(state, undefined), '');
  assert.equal(terraceReaction(null, 'toll'), '');
  // seen but the toll quest is not active => ''
  const state2 = createInitialState();
  visitTerrace(state2);
  assert.equal(terraceReaction(state2, 'toll'), '');
});

// Round 226: cheer and pipnote were the last two errands with no terrace line.
test('cheer and pipnote get a terrace reaction once the terrace is seen and they are active', () => {
  const state = createInitialState();
  setQuestStep(state, 'cheer', 'started');
  setQuestStep(state, 'pipnote', 'note_carried');
  assert.equal(terraceReaction(state, 'cheer'), '', 'not before the terrace is seen');
  assert.equal(terraceReaction(state, 'pipnote'), '');
  visitTerrace(state);
  assert.equal(terraceReaction(state, 'cheer'), REACTIONS.cheer);
  assert.equal(terraceReaction(state, 'pipnote'), REACTIONS.pipnote);
  const order = terraceReactions(state).map((r) => r.quest);
  // QUEST_ORDER puts cheer before the chores; CHORE_ORDER puts pipnote last.
  assert.deepEqual(order, ['cheer', 'pipnote']);
  assert.notEqual(REACTIONS.cheer, REACTIONS.pipnote);
  assert.ok(REACTION_LABELS.cheer.length <= 40 && REACTION_LABELS.pipnote.length <= 40);
  // Neither is offered once the quest is still untouched.
  const fresh = createInitialState();
  visitTerrace(fresh);
  assert.equal(terraceReaction(fresh, 'cheer'), '');
  assert.equal(terraceReaction(fresh, 'pipnote'), '');
});

// Round 284: the lane wake is the last chore, so its terrace line joins the
// menu after pipnote and keeps the same short-label rule.
test('laneWake gets a terrace reaction after pipnote in the menu', () => {
  const state = createInitialState();
  setQuestStep(state, 'pipnote', 'done');
  setQuestStep(state, 'laneWake', 'started');
  visitTerrace(state);
  assert.equal(terraceReaction(state, 'laneWake'), REACTIONS.laneWake);
  const order = terraceReactions(state).map((r) => r.quest);
  assert.deepEqual(order, ['pipnote', 'laneWake']);
  assert.ok(REACTION_LABELS.laneWake.length <= 40);
  assert.match(REACTION_LABELS.laneWake, /^The dawn wake, from up here\?$/);
  assert.match(REACTIONS.laneWake, /dawn|first light/i);
  const fresh = createInitialState();
  visitTerrace(fresh);
  assert.equal(terraceReaction(fresh, 'laneWake'), '');
});

// Round 240: Sable's terrace line for the key is the one reaction about a live
// errand with its own steps. The fresh and started states keep REACTIONS.key
// (Halden's hint names the crates south-east), while 'found' and 'done' move
// to lines that no longer send the player back to the grass.
test('the key reaction follows the key errand through found and done', () => {
  const lineFor = (status) => {
    const state = createInitialState();
    visitTerrace(state);
    state.quests.key = status;
    return { state, line: terraceReaction(state, 'key') };
  };
  const started = lineFor('started');
  const found = lineFor('found');
  const done = lineFor('done');

  assert.equal(started.line, REACTIONS.key);
  assert.match(started.line, /south-east|crates|grass/);

  assert.equal(found.line, KEY_FOUND_LINE);
  assert.notEqual(found.line, REACTIONS.key);
  assert.match(found.line, /grass/);
  assert.match(found.line, /east wall/);
  assert.match(found.line, /Halden/);
  assert.doesNotMatch(found.line, /pack|pocket|carrying/i);
  assert.doesNotMatch(found.line, /gate (is|stands) open|stands open/i);

  assert.equal(done.line, KEY_DONE_LINE);
  assert.notEqual(done.line, REACTIONS.key);
  assert.notEqual(done.line, KEY_FOUND_LINE);
  assert.match(done.line, /key back|key is back/i);
  assert.match(done.line, /gate stands open|gate is open/i);
  assert.doesNotMatch(done.line, /look (down|for)|go looking/i);

  assert.equal(new Set([REACTIONS.key, KEY_FOUND_LINE, KEY_DONE_LINE]).size, 3);

  // terraceReactions picks the same state-aware line and keeps the label.
  const list = terraceReactions(found.state);
  const entry = list.find((r) => r.quest === 'key');
  assert.ok(entry, 'key reaction is offered when active');
  assert.equal(entry.line, KEY_FOUND_LINE);
  assert.equal(entry.label, REACTION_LABELS.key);
  assert.ok(entry.label.length > 0 && entry.label.length <= 40);
  assert.ok(entry.label.length < entry.line.length);

  const doneList = terraceReactions(done.state).find((r) => r.quest === 'key');
  assert.equal(doneList.line, KEY_DONE_LINE);
});

test('the key reaction is total on junk and throwing quest tables', () => {
  const hostile = [
    // A junk key value falls back to the original line.
    { quests: { key: 9 }, expect: REACTIONS.key },
    { quests: { key: 'DONE' }, expect: REACTIONS.key },
    { quests: { key: 'exploded' }, expect: REACTIONS.key },
    // A null or missing row is no key errand at all, so Sable has no line.
    { quests: { key: null }, expect: '' },
    { quests: {}, expect: '' },
    // A throwing getter on the quests table must not throw; the state reads
    // as having no usable quests table at all, so the reaction is refused.
    { quests: { get key() { throw new Error('boom'); } }, expect: '' }
  ];
  for (const { quests, expect } of hostile) {
    const base = createInitialState();
    const state = { ...base, flags: { ...base.flags, seen_terrace: true }, quests };
    let got;
    try {
      got = terraceReaction(state, 'key');
    } catch (e) {
      assert.fail(`threw: ${e && e.message}`);
    }
    assert.equal(typeof got, 'string');
    assert.ok(!/NaN|undefined/.test(got));
    assert.equal(got, expect);
  }
  const throwing = createInitialState();
  visitTerrace(throwing);
  Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(terraceReaction(throwing, 'key'), '');
});

// Round 242: arrears was the last spine errand with no terrace line. A player
// carrying Wren's pouch south, or Mara's mark back north, climbed the ramp and
// the mapmaker said nothing. The started line points at the walk the terrace
// overlooks; delivered moves to the mark (never claiming the pack holds it and
// never saying the books balance — Wren has not read the mark yet); done reads
// the pay/forgive branch deliverArrears records before the row collapses.
test('the arrears reaction follows the errand through delivered and the done branches', () => {
  const lineFor = (setup) => {
    const state = createInitialState();
    visitTerrace(state);
    if (setup) setup(state);
    return { state, line: terraceReaction(state, 'arrears') };
  };

  // A fresh state has no arrears errand, so Sable offers nothing at all.
  const fresh = lineFor();
  assert.equal(fresh.line, '');
  assert.equal(terraceReactions(fresh.state).some((r) => r.quest === 'arrears'), false);

  const started = lineFor((s) => { setQuestStep(s, 'arrears', 'started'); });
  assert.equal(started.line, REACTIONS.arrears);
  assert.match(started.line, /pouch/);
  assert.match(started.line, /fountain/);
  assert.match(started.line, /gate/);
  assert.doesNotMatch(started.line, /mark/, 'the mark does not exist yet');
  assert.doesNotMatch(started.line, /balance|balances/, 'the books are still short');

  const delivered = lineFor((s) => { setQuestStep(s, 'arrears', 'delivered'); });
  assert.equal(delivered.line, ARREARS_DELIVERED_LINE);
  assert.notEqual(delivered.line, REACTIONS.arrears);
  assert.match(delivered.line, /mark/);
  assert.match(delivered.line, /Wren/);
  assert.match(delivered.line, /column is still open/);
  assert.doesNotMatch(delivered.line, /in your pack/, 'never claims the pack holds the mark');
  assert.doesNotMatch(delivered.line, /balance|balances/, 'Wren has not read the mark yet');

  const pay = lineFor((s) => {
    setQuestStep(s, 'arrears', 'done');
    s.outcomes.arrears = 'pay';
  });
  assert.equal(pay.line, ARREARS_DONE_PAY_LINE);
  assert.match(pay.line, /receipt/);
  assert.match(pay.line, /balance/);
  assert.doesNotMatch(pay.line, /forgav/);
  assert.doesNotMatch(pay.line, /short/);

  const forgive = lineFor((s) => {
    setQuestStep(s, 'arrears', 'done');
    s.outcomes.arrears = 'forgive';
  });
  assert.equal(forgive.line, ARREARS_DONE_FORGIVE_LINE);
  assert.match(forgive.line, /forgav/);
  assert.match(forgive.line, /short/);
  assert.match(forgive.line, /Watch/);
  assert.doesNotMatch(forgive.line, /balance/);
  assert.doesNotMatch(forgive.line, /receipt/);

  const lost = lineFor((s) => {
    setQuestStep(s, 'arrears', 'done');
    delete s.outcomes.arrears;
  });
  assert.equal(lost.line, ARREARS_SETTLED_LINE);
  assert.match(lost.line, /closed/);
  assert.match(lost.line, /books/);
  assert.doesNotMatch(lost.line, /balance|forgav|receipt/);

  assert.equal(new Set([REACTIONS.arrears, ARREARS_DELIVERED_LINE, ARREARS_DONE_PAY_LINE, ARREARS_DONE_FORGIVE_LINE, ARREARS_SETTLED_LINE]).size, 5);

  // terraceReactions picks the same state-aware line, keeps the short label,
  // and lists arrears after ledger when both are active (quest order).
  const list = terraceReactions(delivered.state);
  const entry = list.find((r) => r.quest === 'arrears');
  assert.ok(entry, 'arrears reaction is offered when active');
  assert.equal(entry.line, ARREARS_DELIVERED_LINE);
  assert.equal(entry.label, REACTION_LABELS.arrears);
  assert.ok(entry.label.length > 0 && entry.label.length <= 40);
  assert.ok(entry.label.length < entry.line.length);

  const both = createInitialState();
  visitTerrace(both);
  setQuestStep(both, 'ledger', 'started');
  setQuestStep(both, 'arrears', 'delivered');
  const order = terraceReactions(both).map((r) => r.quest);
  assert.ok(order.indexOf('ledger') < order.indexOf('arrears'), `arrears follows ledger: ${order.join(' | ')}`);
});

test('the arrears reaction is total on junk and throwing quest tables', () => {
  const hostile = [
    // A junk arrears value falls back to the original line, so a live errand
    // never loses its note to a value the game does not write.
    { quests: { arrears: 9 }, expect: REACTIONS.arrears },
    { quests: { arrears: 'DONE' }, expect: REACTIONS.arrears },
    { quests: { arrears: 'exploded' }, expect: REACTIONS.arrears },
    // A null or missing row is no arrears errand at all.
    { quests: { arrears: null }, expect: '' },
    { quests: {}, expect: '' },
    // A throwing getter must not throw; the row reads as untouched.
    { quests: { get arrears() { throw new Error('boom'); } }, expect: '' }
  ];
  for (const { quests, expect } of hostile) {
    const base = createInitialState();
    const state = { ...base, flags: { ...base.flags, seen_terrace: true }, quests };
    let got;
    try {
      got = terraceReaction(state, 'arrears');
    } catch (e) {
      assert.fail(`threw: ${e && e.message}`);
    }
    assert.equal(typeof got, 'string');
    assert.ok(!/NaN|undefined/.test(got));
    assert.equal(got, expect);
  }

  const withDoneRow = () => {
    const state = createInitialState();
    visitTerrace(state);
    setQuestStep(state, 'arrears', 'done');
    return state;
  };

  // A done row whose outcomes table is missing, null, an array, or throwing
  // reads as a lost branch: the neutral settled line, never a throw.
  for (const make of [
    (s) => { delete s.outcomes.arrears; },
    (s) => { s.outcomes = {}; },
    (s) => { s.outcomes = null; },
    (s) => { s.outcomes = []; },
    (s) => { s.outcomes = { get arrears() { throw new Error('boom'); } }; },
    (s) => { Object.defineProperty(s, 'outcomes', { get() { throw new Error('boom'); } }); }
  ]) {
    const state = withDoneRow();
    let got;
    try {
      make(state);
      got = terraceReaction(state, 'arrears');
    } catch (e) {
      assert.fail(`threw: ${e && e.message}`);
    }
    assert.equal(got, ARREARS_SETTLED_LINE);
  }

  // A throwing quests table reads as no table at all: the reaction is refused
  // and the list is empty, without throwing out of a dialogue click.
  const throwing = createInitialState();
  visitTerrace(throwing);
  setQuestStep(throwing, 'arrears', 'delivered');
  Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(terraceReaction(throwing, 'arrears'), '');
  assert.deepEqual(terraceReactions(throwing), []);
});

// Round 245: the toll line's "still counting" half stopped being true the
// moment finishToll ran, because the row collapses to 'done' and the branch
// lives in state.outcomes.toll. The settled lines follow the arrears shape.
test('the terrace toll line follows the recorded branch once the toll is handed in', () => {
  const collected = createInitialState();
  visitTerrace(collected);
  startKey(collected); pickUpKey(collected); returnKey(collected);
  startToll(collected); collectToll(collected); finishToll(collected);
  const paid = terraceReaction(collected, 'toll');
  assert.equal(paid, TOLL_DONE_COLLECTED_LINE);
  assert.notEqual(paid, REACTIONS.toll, 'a settled toll no longer says the lane is counting');

  const waived = createInitialState();
  visitTerrace(waived);
  startKey(waived); pickUpKey(waived); returnKey(waived);
  startToll(waived); waiveToll(waived, 'warm'); finishToll(waived);
  assert.equal(terraceReaction(waived, 'toll'), TOLL_DONE_WAIVED_LINE);
  assert.notEqual(TOLL_DONE_COLLECTED_LINE, TOLL_DONE_WAIVED_LINE);

  // A done row with the outcome record lost reads as settled without guessing.
  const lost = createInitialState();
  visitTerrace(lost);
  startKey(lost); pickUpKey(lost); returnKey(lost);
  startToll(lost); collectToll(lost); finishToll(lost);
  delete lost.outcomes.toll;
  assert.equal(terraceReaction(lost, 'toll'), TOLL_SETTLED_LINE);

  // An in-flight toll keeps the original line, and the five toll sentences
  // are all distinct.
  const started = createInitialState();
  visitTerrace(started);
  startKey(started); pickUpKey(started); returnKey(started);
  startToll(started);
  assert.equal(terraceReaction(started, 'toll'), REACTIONS.toll);
  assert.equal(new Set([
    REACTIONS.toll, TOLL_DONE_COLLECTED_LINE, TOLL_DONE_WAIVED_LINE, TOLL_SETTLED_LINE
  ]).size, 4);
});

// Round 286: Cob's crate round is the last chore, so its terrace line joins
// the menu after the lane wake and keeps the same short-label rule.
test('porterRound gets a terrace reaction after laneWake in the menu', () => {
  const state = createInitialState();
  setQuestStep(state, 'pipnote', 'done');
  setQuestStep(state, 'laneWake', 'done');
  setQuestStep(state, 'porterRound', 'started');
  visitTerrace(state);
  assert.equal(terraceReaction(state, 'porterRound'), REACTIONS.porterRound);
  const order = terraceReactions(state).map((r) => r.quest);
  assert.deepEqual(order, ['pipnote', 'laneWake', 'porterRound']);
  assert.ok(REACTION_LABELS.porterRound.length <= 40);
  assert.match(REACTION_LABELS.porterRound, /^The crates, from up here\?$/);
  assert.match(REACTIONS.porterRound, /crates/i);
  assert.match(REACTIONS.porterRound, /day|dawn/i);
  const fresh = createInitialState();
  visitTerrace(fresh);
  assert.equal(terraceReaction(fresh, 'porterRound'), '');
});

// Round 289: the wished fountain coin. Unlike every other reaction this one
// is keyed by the fountainWish flag, not by a quest row: there is no quest to
// start or finish, the coin is in the water from the moment it is tossed.
// Sable's line sits at the end of the menu, has a short label, and names only
// the coin — never who threw it or what was wished.
test('the fountain coin gets a flag-keyed terrace reaction when the wish is made', () => {
  const state = createInitialState();
  visitTerrace(state);
  assert.equal(terraceReaction(state, FOUNTAIN_COIN_REACTION), '', 'no coin, no reaction');
  assert.ok(!terraceReactions(state).some((r) => r.quest === FOUNTAIN_COIN_REACTION));
  state.flags.fountainWish = true;
  assert.equal(terraceReaction(state, FOUNTAIN_COIN_REACTION), REACTIONS[FOUNTAIN_COIN_REACTION]);
  const list = terraceReactions(state);
  const entry = list[list.length - 1];
  assert.equal(entry.quest, FOUNTAIN_COIN_REACTION);
  assert.equal(entry.label, REACTION_LABELS[FOUNTAIN_COIN_REACTION]);
  assert.ok(entry.label.length <= 40);
  assert.ok(entry.label.length < entry.line.length);
  assert.match(entry.line, /coin/i);
  assert.match(entry.line, /fountain/i);
  assert.doesNotMatch(entry.line, /you threw|your wish|wished for/i);
  // The reaction is not a quest: no quest row appears by magically writing it.
  assert.ok(!('fountainCoin' in state.quests));
  // At the end of the menu even when quest reactions are also live.
  setQuestStep(state, 'toll', 'started');
  const both = terraceReactions(state).map((r) => r.quest);
  assert.deepEqual(both, ['toll', FOUNTAIN_COIN_REACTION]);
  assert.equal(terraceReactions(state)[0].line, REACTIONS.toll);
});

test('the flag-keyed fountain coin reaction is total on junk and hostile flags', () => {
  const seen = () => {
    const s = createInitialState();
    visitTerrace(s);
    return s;
  };
  const line = (state) => terraceReaction(state, FOUNTAIN_COIN_REACTION);
  assert.equal(line({}), '');
  assert.equal(line(null), '');
  assert.equal(line(seen()), '');
  // Before the terrace is seen the reaction stays silent even with a coin.
  const notSeen = createInitialState();
  notSeen.flags.fountainWish = true;
  assert.equal(line(notSeen), '');
  assert.ok(!terraceReactions(notSeen).some((r) => r.quest === FOUNTAIN_COIN_REACTION));
  // Any value other than the strict `true` the coin module writes reads as no coin.
  for (const value of [1, 'true', {}, 'yes', null, undefined]) {
    const s = seen();
    s.flags.fountainWish = value;
    assert.equal(line(s), '');
  }
  // A throwing flags getter must not escape a dialogue click.
  const throwing = seen();
  Object.defineProperty(throwing, 'flags', { get() { throw new Error('boom'); } });
  let got;
  try { got = line(throwing); } catch (e) { assert.fail(`threw: ${e && e.message}`); }
  assert.equal(got, '');
  assert.deepEqual(terraceReactions(throwing), []);
  // A throwing flags table getter for the one key.
  const spike = seen();
  Object.defineProperty(spike.flags, 'fountainWish', { get() { throw new Error('boom'); } });
  assert.equal(line(spike), '');
  assert.ok(!terraceReactions(spike).some((r) => r.quest === FOUNTAIN_COIN_REACTION));
  // Determinism: the same state gives the same list twice.
  const a = seen(); a.flags.fountainWish = true;
  const b = seen(); b.flags.fountainWish = true;
  assert.deepEqual(terraceReactions(a), terraceReactions(b));
});

// Round 292: the hitched lane bunting. The second reaction keyed by a save
// flag rather than a quest row: the round-267 hitch writes laneBuntingHitched
// and Sable can see the straightened strand from the terrace. It follows the
// coin at the end of the menu and claims only the knot.
test('the hitched bunting gets a flag-keyed terrace reaction when the rope is tied', () => {
  const state = createInitialState();
  visitTerrace(state);
  assert.equal(BUNTING_REACTION, 'buntingTaut');
  assert.equal(terraceReaction(state, BUNTING_REACTION), '', 'no hitch, no reaction');
  assert.ok(!terraceReactions(state).some((r) => r.quest === BUNTING_REACTION));
  state.flags[BUNTING_REPAIR_FLAG] = true;
  assert.equal(terraceReaction(state, BUNTING_REACTION), REACTIONS[BUNTING_REACTION]);
  const list = terraceReactions(state);
  const entry = list[list.length - 1];
  assert.equal(entry.quest, BUNTING_REACTION);
  assert.equal(entry.label, REACTION_LABELS[BUNTING_REACTION]);
  assert.ok(entry.label.length <= 40);
  assert.ok(entry.label.length < entry.line.length);
  assert.match(entry.line, /bunting/i);
  assert.match(entry.line, /lane/i);
  assert.doesNotMatch(entry.line, /you tied|you hitched|your rope|you fixed/i);
  // Not a quest: nothing writes a quest row for the reaction.
  assert.ok(!('buntingTaut' in state.quests));
  // With the coin too, the coin (the older round) comes first and the hitch follows.
  state.flags.fountainWish = true;
  const both = terraceReactions(state).map((r) => r.quest);
  assert.deepEqual(both, [FOUNTAIN_COIN_REACTION, BUNTING_REACTION]);
  // With a quest reaction live the quest leads and the flag-keyed ones close the menu.
  delete state.flags.fountainWish;
  setQuestStep(state, 'toll', 'started');
  const mixed = terraceReactions(state).map((r) => r.quest);
  assert.deepEqual(mixed, ['toll', BUNTING_REACTION]);
  assert.equal(terraceReactions(state)[0].line, REACTIONS.toll);
});

test('the flag-keyed bunting reaction is total on junk and hostile flags', () => {
  const seen = () => {
    const s = createInitialState();
    visitTerrace(s);
    return s;
  };
  const line = (state) => terraceReaction(state, BUNTING_REACTION);
  assert.equal(line({}), '');
  assert.equal(line(null), '');
  assert.equal(line(seen()), '');
  const notSeen = createInitialState();
  notSeen.flags[BUNTING_REPAIR_FLAG] = true;
  assert.equal(line(notSeen), '');
  assert.ok(!terraceReactions(notSeen).some((r) => r.quest === BUNTING_REACTION));
  for (const value of [1, 'true', {}, 'yes', null, undefined]) {
    const s = seen();
    s.flags[BUNTING_REPAIR_FLAG] = value;
    assert.equal(line(s), '');
  }
  const throwing = seen();
  Object.defineProperty(throwing, 'flags', { get() { throw new Error('boom'); } });
  let got;
  try { got = line(throwing); } catch (e) { assert.fail(`threw: ${e && e.message}`); }
  assert.equal(got, '');
  assert.deepEqual(terraceReactions(throwing), []);
  const spike = seen();
  Object.defineProperty(spike.flags, BUNTING_REPAIR_FLAG, { get() { throw new Error('boom'); } });
  assert.equal(line(spike), '');
  assert.ok(!terraceReactions(spike).some((r) => r.quest === BUNTING_REACTION));
  const a = seen(); a.flags[BUNTING_REPAIR_FLAG] = true;
  const b = seen(); b.flags[BUNTING_REPAIR_FLAG] = true;
  assert.deepEqual(terraceReactions(a), terraceReactions(b));
});
