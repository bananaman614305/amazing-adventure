// Wren's idle small-talk block. Pure, so no browser needed: the node is data and
// every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  wrenIdle, wrenMissingLedger, wrenRefusalOpening, wrenEarnTrustReply, wrenTrustRestReply,
  wrenLookReply, wrenProblemReply, wrenLettersOpening, wrenBlankPageOpening, wrenRumourReply,
  wrenDeductionHintReply, wrenBookedOpening, wrenWhereAgainReply, wrenRecoveredOpening,
  wrenArrearsOfferOpening, wrenCarryReply, wrenWhyNotSendReply, wrenArrearsStartedOpening,
  wrenVouchRefusedReply, wrenVouchKnotOpening, wrenVouchSpentReply,
  wrenDeliveredReceiptOpening, wrenDeliveredNoteOpening, wrenDeliveredNothingOpening,
  wrenArrearsDoneReceiptReply, wrenArrearsDoneNoteReply,
  wrenWakeOfferOpening, wrenWakeReply, wrenWakeStartedOpening, wrenWakeWalkedOpening, wrenWakeDoneReply
} from '../src/wrenidle.js';
import { createInitialState } from '../src/state.js';

/**
 * The same seeded PRNG the rest of the repo uses. Copied rather than imported so
 * the test pins the exact draw order the module consumes: two fresh generators
 * with the same seed must give the module the same sequence.
 */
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

const rng = () => mulberry32(0x5eed);

/** A normal save with no idle-relevant facts set. */
const fresh = () => createInitialState();

/** The first choice whose reply mentions the lane, so tests read the flag. */
const laneChoice = (result) => result.node.choices.find((c) => c.topic === 'lane_lanterns');
const arrearsChoice = (result) => result.node.choices.find((c) => c.topic === 'arrears');
const traderChoice = (result) => result.node.choices.find((c) => c.topic === 'trader_short');

test('the node has Wren’s name, real text and a small set of labelled choices', () => {
  const { node, changed } = wrenIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Wren the Toll Clerk');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices) && node.choices.length >= 3 && node.choices.length <= 6);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('every choice carries a memory topic string', () => {
  const { node } = wrenIdle(fresh(), rng());
  const topics = new Set();
  for (const choice of node.choices) {
    assert.equal(typeof choice.topic, 'string', 'topic is a string');
    assert.ok(choice.topic.length > 0, 'topic is non-empty');
    assert.ok(!topics.has(choice.topic), `topic ${choice.topic} is unique`);
    topics.add(choice.topic);
  }
});

test('determinism: two identical runs produce a byte-identical node', () => {
  const state = fresh();
  state.inventory.push('keeper_promise');
  const a = wrenIdle(state, rng());
  const b = wrenIdle(state, rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
  assert.equal(a.changed, b.changed);
  // A different seed is allowed to choose a different variant, but must still be
  // stable for its own seed.
  const c = wrenIdle(state, mulberry32(1));
  const d = wrenIdle(state, mulberry32(1));
  assert.equal(JSON.stringify(c.node), JSON.stringify(d.node));
});

test('the keeper’s promise in the pack is remarked on', () => {
  const held = fresh();
  held.inventory.push('keeper_promise');
  // The lit-lane opener is only truthful once the lane errand has set the flag;
  // without it the promise is real but the lane is dark (see the test below).
  held.flags.laneEverLit = true;
  const withPromise = wrenIdle(held, rng()).node.text;
  const without = wrenIdle(fresh(), rng()).node.text;
  assert.match(withPromise, /lane|lantern/i, 'the promise makes her remark on the lit lane');
  assert.match(withPromise, /burning|steady light/i, 'a lit lane is claimed as lit');
  assert.notEqual(withPromise, without);
  // Both seeded variants must mention the held promise, not just the first.
  for (const seed of [0, 1, 2, 3]) {
    assert.match(wrenIdle(held, mulberry32(seed)).node.text, /lane|lantern/i);
  }
});

test('the promise opening does not claim a lane that was never lit', () => {
  // keeper_promise is Mara’s plaza word; the lane is lit by a separate errand.
  // A player holding the promise who never walked that errand must not be told
  // the lane is burning — round 198’s truthfulness fix.
  const dark = fresh();
  dark.inventory.push('keeper_promise');
  const lit = fresh();
  lit.inventory.push('keeper_promise');
  lit.flags.laneEverLit = true;
  for (const seed of [0, 1, 2, 3]) {
    const darkText = wrenIdle(dark, mulberry32(seed)).node.text;
    assert.match(darkText, /lane|lantern/i, 'she still notices the promise');
    assert.doesNotMatch(darkText, /burning|steady light|lit again/i,
      `a dark lane is not claimed as lit: ${darkText}`);
    assert.notEqual(darkText, wrenIdle(lit, mulberry32(seed)).node.text);
  }
  // The dark bank is deterministic for its own seed like every other line.
  assert.equal(
    JSON.stringify(wrenIdle(dark, rng()).node),
    JSON.stringify(wrenIdle(dark, rng()).node));
});

test('Oswin’s debt in perks asks whether he has settled', () => {
  const owed = fresh();
  owed.perks.oswin_debt = true;
  const asked = wrenIdle(owed, rng()).node.text;
  const plain = wrenIdle(fresh(), rng()).node.text;
  assert.match(asked, /settled|ledger|Oswin/i);
  assert.notEqual(asked, plain);
  // The promise outranks the debt when both are true: the pack is what she sees.
  owed.inventory.push('keeper_promise');
  assert.match(wrenIdle(owed, rng()).node.text, /lane|lantern/i);
});

test('the lane-lanterns answer reads laneEverLit', () => {
  const dark = fresh();
  const lit = fresh();
  lit.flags.laneEverLit = true;

  const darkReply = laneChoice(wrenIdle(dark, rng())).reply;
  const litReply = laneChoice(wrenIdle(lit, rng())).reply;
  assert.notEqual(darkReply, litReply, 'the answer changes with the flag');
  assert.match(litReply, /accounted for|walked the round/i);
  assert.match(darkReply, /dark|until someone/i);
});

test('totality: hostile and null inputs never throw and never emit NaN', () => {
  const hostile = [
    undefined,
    null,
    0,
    42,
    'state',
    [],
    [1, 2, 3],
    {},
    { quests: 'garbage' },
    { quests: null, perks: null, flags: null, inventory: null },
    { quests: [], perks: [], flags: [], inventory: 'not-an-array' },
    { inventory: [null, 7, 'keeper_promise'], perks: { oswin_debt: 'yes' } },
    { flags: { laneEverLit: 1 }, inventory: ['keeper_promise'] }
  ];
  for (const state of hostile) {
    assert.doesNotThrow(() => wrenIdle(state, rng()));
    const { node } = wrenIdle(state, rng());
    assert.equal(node.speaker, 'Wren the Toll Clerk');
    assert.equal(typeof node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.text), `text is clean: ${node.text}`);
    for (const choice of node.choices) {
      assert.equal(typeof choice.label, 'string');
      assert.equal(typeof choice.topic, 'string');
      assert.equal(typeof choice.reply, 'string');
      assert.ok(!/NaN|undefined/.test(choice.reply), `reply is clean: ${choice.reply}`);
    }
  }
  // A non-object state is not an exchange, so nothing should be remembered.
  assert.equal(wrenIdle(null, rng()).changed, false);
  assert.equal(wrenIdle(undefined, rng()).changed, false);
});

test('totality: a null or broken rng yields a deterministic default line', () => {
  const state = fresh();
  state.inventory.push('keeper_promise');
  for (const badRng of [null, undefined, 0, 'rng', () => NaN, () => Infinity, () => { throw new Error('boom'); }]) {
    const a = wrenIdle(state, badRng);
    const b = wrenIdle(state, badRng);
    assert.equal(JSON.stringify(a.node), JSON.stringify(b.node), 'broken rng is deterministic');
    assert.equal(a.changed, true, 'a usable state is still an exchange');
    assert.ok(!/NaN/.test(a.node.text));
  }
  // All the broken generators collapse to the same first-variant line.
  const first = wrenIdle(state, null).node.text;
  assert.equal(wrenIdle(state, () => NaN).node.text, first);
  assert.equal(wrenIdle(state, () => { throw new Error('boom'); }).node.text, first);
});

test('a malformed quest table does not break the ledger branch', () => {
  // A corrupt save can carry anything under quests; the module must treat an
  // unrecognised table as "not done" rather than throw or leak a bad value.
  for (const quests of [null, 'done', [], { ledger: 'garbage' }, { ledger: 'done' }]) {
    const state = fresh();
    state.quests = quests;
    assert.doesNotThrow(() => wrenIdle(state, rng()));
    assert.equal(typeof wrenIdle(state, rng()).node.text, 'string');
  }
});

test('she remembers the idle topic you asked about last', () => {
  // The survey's core gap: Wren read no remembered field. A save whose memory
  // names the topic must change what she opens with, so the recall is observable.
  const state = fresh();
  state.memory.wren = { talks: 1, lastTopic: 'gate_toll', opinion: 0 };
  const recalled = wrenIdle(state, rng()).node.text;
  const plain = wrenIdle(fresh(), rng()).node.text;
  assert.notEqual(recalled, plain, 'the recall changes the opening');
  assert.match(recalled, /toll pays for|gate, still/i);
  // The choices are still offered, so the player can ask again or ask something new.
  assert.ok(wrenIdle(state, rng()).node.choices.length >= 3);
});

test('the recall is suppressed when the live opening is already that topic', () => {
  // keeper_promise makes her open on the lane lanterns; a remembered lane_topic
  // must not then repeat it, or she would say the same thing twice in one breath.
  const state = fresh();
  state.inventory.push('keeper_promise');
  state.memory.wren = { talks: 1, lastTopic: 'lane_lanterns', opinion: 0 };
  const text = wrenIdle(state, rng()).node.text;
  assert.doesNotMatch(text, /You asked me about the lane lanterns/,
    'the live line stands in for the recall');
  assert.match(text, /lane|lantern/i);
});

test('a malformed memory table is ignored, not fatal', () => {
  for (const memory of [null, 'x', [], { wren: 'x' }, { wren: { lastTopic: 42 } }, { wren: { lastTopic: 'nonsense' } }]) {
    const state = fresh();
    state.memory = memory;
    assert.doesNotThrow(() => wrenIdle(state, rng()));
    assert.equal(typeof wrenIdle(state, rng()).node.text, 'string');
    assert.ok(!/NaN|undefined/.test(wrenIdle(state, rng()).node.text));
  }
});

test('inherited object keys are not mistaken for remembered topics', () => {
  // A hand-edited save could name 'constructor' or '__proto__' as lastTopic. An
  // `in`-style membership check would accept those (they exist on every object)
  // and hand the dialogue a function or an Object as the opening line, so only an
  // own key of the recall bank may count.
  for (const topic of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const state = fresh();
    state.memory.wren = { talks: 1, lastTopic: topic, opinion: 0 };
    const { node } = wrenIdle(state, rng());
    assert.equal(typeof node.text, 'string', `${topic} must not replace the line`);
    assert.doesNotMatch(node.text, /native code|\[object Object\]/);
    assert.equal(node.text, wrenIdle(fresh(), rng()).node.text, `${topic} reads as nothing remembered`);
  }
});

// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Wren opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = wrenIdle(state, rng(), phase).node.text;
    assert.notEqual(text, wrenIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
});

test('at day or with no phase, Wren keeps the generic default line', () => {
  const state = fresh();
  assert.doesNotMatch(wrenIdle(state, rng(), 'day').node.text, /lantern/i);
  assert.equal(wrenIdle(state, rng(), undefined).node.text, wrenIdle(state, rng()).node.text);
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => wrenIdle(state, rng(), junk));
    assert.doesNotMatch(wrenIdle(state, rng(), junk).node.text, /lantern/i);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const promise = fresh();
  promise.inventory.push('keeper_promise');
  assert.match(wrenIdle(promise, rng(), 'dusk').node.text, /lane|lantern/i,
    'the kept promise is a live fact and wins over the dusk line');
  const recalled = fresh();
  recalled.memory.wren = { talks: 1, lastTopic: 'trader_short', opinion: 0 };
  assert.match(wrenIdle(recalled, rng(), 'dusk').node.text, /You were asking after Oswin/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = wrenIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// --- The arrears answer (round 227) ----------------------------------------
//
// Wren sends the arrears pouch south and closes the books when the mark comes
// back; the idle block had no question about it. The reply reads the arrears
// row and the recorded outcome, and never calls a forgiven arrears paid.

test('the arrears choice ships with the five topics and its reply reads the chore', () => {
  const node = wrenIdle(fresh(), rng()).node;
  assert.equal(node.choices.length, 5);
  assert.deepEqual(node.choices.map((c) => c.topic), ['lane_lanterns', 'gate_toll', 'trader_short', 'accounts', 'arrears']);
  assert.equal(arrearsChoice(wrenIdle(fresh(), rng())).label, 'The arrears');
  assert.match(arrearsChoice(wrenIdle(fresh(), rng())).reply, /three weeks|not sent the pouch/i);

  const started = createInitialState();
  started.quests.arrears = 'started';
  assert.match(arrearsChoice(wrenIdle(started, rng())).reply, /pouch is with you|Mara is south/i);

  const delivered = createInitialState();
  delivered.quests.arrears = 'delivered';
  assert.match(arrearsChoice(wrenIdle(delivered, rng())).reply, /mark back north|column closes/i);

  const paid = createInitialState();
  paid.quests.arrears = 'done';
  paid.outcomes.arrears = 'pay';
  assert.match(arrearsChoice(wrenIdle(paid, rng())).reply, /Paid in full|balance/i);

  const forgiven = createInitialState();
  forgiven.quests.arrears = 'done';
  forgiven.outcomes.arrears = 'forgive';
  const forgivenReply = arrearsChoice(wrenIdle(forgiven, rng())).reply;
  assert.match(forgivenReply, /Forgiven, not paid/i);
  assert.doesNotMatch(forgivenReply, /Paid in full/i, 'forgiven is never paid');

  const neutral = createInitialState();
  neutral.quests.arrears = 'done';
  assert.match(arrearsChoice(wrenIdle(neutral, rng())).reply, /Settled, one way or another/i);
});

test('the arrears reply is total: malformed quests and outcomes read as none, never throw', () => {
  const noQuests = createInitialState();
  noQuests.quests = null;
  assert.match(arrearsChoice(wrenIdle(noQuests, rng())).reply, /not sent the pouch/i);

  const junk = createInitialState();
  junk.quests.arrears = 9;
  assert.match(arrearsChoice(wrenIdle(junk, rng())).reply, /not sent the pouch/i);

  const hostile = {
    get quests() { throw new Error('quests'); },
    get outcomes() { throw new Error('outcomes'); }
  };
  assert.equal(typeof arrearsChoice(wrenIdle(hostile, rng())).reply, 'string');
});

test('a remembered arrears topic recalls it, and the topic is a real remembered key', () => {
  const state = fresh();
  state.memory.wren = { talks: 1, lastTopic: 'arrears', opinion: 0 };
  const text = wrenIdle(state, rng()).node.text;
  assert.match(text, /You asked me about the arrears/);
});

// --- Round 231: the accounts answer reads the ledger errand -----------------
//
// The fixed "Balanced." line was a lie while her own ledger was missing and
// silent on the settled branch. The reply now reads the outcome first, then
// the in-flight step, then the old line.

test('the accounts reply reads the ledger errand', () => {
  const accountsChoice = (result) => result.node.choices.find((c) => c.topic === 'accounts');
  const at = (mutate) => {
    const state = fresh();
    mutate(state);
    return accountsChoice(wrenIdle(state, rng())).reply;
  };

  const balanced = at(() => {});
  assert.match(balanced, /Balanced/i);

  const started = at((st) => { st.quests.ledger = 'started'; });
  assert.match(started, /walked off|short one book/i);
  assert.doesNotMatch(started, /balanced|barrels|holding|hand|carry|named|no names/i, 'started is no other branch');

  const booked = at((st) => { st.quests.ledger = 'booked'; });
  assert.match(booked, /barrels/);
  assert.match(booked, /name/);
  assert.doesNotMatch(booked, /balanced|holding|hand|carry|named/i, 'booked borrows no settled wording');

  const recovered = at((st) => { st.quests.ledger = 'recovered'; });
  assert.match(recovered, /holding|hand|carry/i);
  assert.doesNotMatch(recovered, /balanced|named|no names|barrels/i, 'recovered is no other branch');

  const named = at((st) => { st.quests.ledger = 'done'; st.outcomes = { ledger: 'name' }; });
  assert.match(named, /balanced/i);
  assert.match(named, /named/i);

  const covered = at((st) => { st.quests.ledger = 'done'; st.outcomes = { ledger: 'cover' }; });
  assert.match(covered, /balanced/i);
  assert.match(covered, /no names/i);
  assert.doesNotMatch(covered, /named/i);

  // A done row with no outcome keeps the neutral line: guessing a branch would lie.
  const doneNoOutcome = at((st) => { st.quests.ledger = 'done'; });
  assert.equal(doneNoOutcome, balanced);

  const all = [balanced, started, booked, recovered, named, covered];
  assert.equal(new Set(all).size, 6, 'each branch is its own line');
  for (const line of all) {
    assert.ok(line.length > 20);
    assert.doesNotMatch(line, /NaN|undefined/);
  }
});

test('a recorded ledger outcome outranks the in-flight step in the accounts reply', () => {
  const accountsChoice = (result) => result.node.choices.find((c) => c.topic === 'accounts');
  const recoveredNamed = fresh();
  recoveredNamed.quests.ledger = 'recovered';
  recoveredNamed.outcomes = { ledger: 'name' };
  assert.match(accountsChoice(wrenIdle(recoveredNamed, rng())).reply, /named/i);
  assert.doesNotMatch(accountsChoice(wrenIdle(recoveredNamed, rng())).reply, /holding|hand|carry/i);

  const bookedJunkOutcome = fresh();
  bookedJunkOutcome.quests.ledger = 'booked';
  bookedJunkOutcome.outcomes = { ledger: 9 };
  assert.match(accountsChoice(wrenIdle(bookedJunkOutcome, rng())).reply, /barrels/);
});

test('the accounts reply is total: junk quests and outcomes never throw', () => {
  const accountsChoice = (result) => result.node.choices.find((c) => c.topic === 'accounts');
  const balanced = accountsChoice(wrenIdle(fresh(), rng())).reply;
  for (const mutate of [
    (st) => { st.quests = null; },
    (st) => { st.quests.ledger = 9; },
    (st) => { st.quests = { ledger: [] }; },
    (st) => { st.outcomes = null; },
    (st) => { st.outcomes = { ledger: 'teleported' }; }
  ]) {
    const state = fresh();
    mutate(state);
    const reply = accountsChoice(wrenIdle(state, rng())).reply;
    assert.equal(typeof reply, 'string');
    assert.ok(reply.length > 20);
    assert.doesNotMatch(reply, /NaN|undefined/);
  }
  const throwingQuests = fresh();
  Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(accountsChoice(wrenIdle(throwingQuests, rng())).reply, balanced);
  const throwingOutcomes = fresh();
  Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
  const booked = fresh();
  booked.quests.ledger = 'booked';
  Object.defineProperty(booked, 'outcomes', { get() { throw new Error('boom'); } });
  assert.match(accountsChoice(wrenIdle(booked, rng())).reply, /barrels/, 'a throwing outcomes table reads as no branch');
  assert.doesNotThrow(() => accountsChoice(wrenIdle(throwingOutcomes, rng())));
  assert.equal(accountsChoice(wrenIdle(throwingOutcomes, rng())).reply, balanced);
});

test('the accounts reply stays deterministic across the branches', () => {
  const built = (mutate) => {
    const state = fresh();
    mutate(state);
    return wrenIdle(state, rng());
  };
  assert.deepEqual(built((st) => { st.quests.ledger = 'booked'; }), built((st) => { st.quests.ledger = 'booked'; }));
  assert.deepEqual(
    built((st) => { st.quests.ledger = 'done'; st.outcomes = { ledger: 'cover' }; }),
    built((st) => { st.quests.ledger = 'done'; st.outcomes = { ledger: 'cover' }; })
  );
});

test('the trader reply reads the toll row in every state', () => {
  const unpaid = traderChoice(wrenIdle(fresh(), rng())).reply;
  assert.match(unpaid, /Oswin is always short of something/);
  const at = (status, outcome) => {
    const state = fresh();
    state.quests.toll = status;
    if (outcome !== undefined) state.outcomes = { toll: outcome };
    return traderChoice(wrenIdle(state, rng())).reply;
  };
  const started = at('started');
  const collected = at('collected');
  const waived = at('waived');
  assert.match(started, /gate toll/);
  assert.match(started, /Halden/);
  assert.doesNotMatch(started, /is paid|Short no longer|Waived/);
  assert.match(collected, /Short no longer|is paid/);
  assert.match(waived, /Waived, not paid/);
  assert.doesNotMatch(waived, /Short no longer/);
  assert.equal(at('done', 'collected'), collected, 'a done row reads its recorded collected branch');
  assert.equal(at('done', 'waived'), waived, 'a done row reads its recorded waived branch');
  const done = at('done');
  assert.match(done, /toll column has closed/);
  assert.doesNotMatch(done, /Short no longer|Waived, not paid/);
  assert.equal(new Set([unpaid, started, collected, waived, done]).size, 5, 'every state has its own wording');
  assert.equal(at('started', 'collected'), started, 'the in-flight row outranks a recorded outcome');
});

test('the trader reply is total: junk quest and outcome tables read as unpaid, never throw', () => {
  const unpaid = traderChoice(wrenIdle(fresh(), rng())).reply;
  const nullQuests = fresh(); nullQuests.quests = null;
  assert.equal(traderChoice(wrenIdle(nullQuests, rng())).reply, unpaid);
  const junkQuests = fresh(); junkQuests.quests.toll = 9;
  assert.equal(traderChoice(wrenIdle(junkQuests, rng())).reply, unpaid);
  const nullOutcomes = fresh(); nullOutcomes.quests.toll = 'done'; nullOutcomes.outcomes = null;
  assert.match(traderChoice(wrenIdle(nullOutcomes, rng())).reply, /toll column has closed/);
  const junkOutcome = fresh(); junkOutcome.quests.toll = 'done'; junkOutcome.outcomes = { toll: 'teleported' };
  assert.match(traderChoice(wrenIdle(junkOutcome, rng())).reply, /toll column has closed/);
  const throwingOutcomes = fresh(); throwingOutcomes.quests.toll = 'done';
  Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
  assert.match(traderChoice(wrenIdle(throwingOutcomes, rng())).reply, /toll column has closed/);
  const nullState = wrenIdle(null, rng());
  assert.equal(typeof traderChoice(nullState).reply, 'string');
  const throwingQuests = fresh();
  Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => wrenIdle(throwingQuests, rng()));
  const reply = traderChoice(wrenIdle(throwingQuests, rng())).reply;
  assert.equal(typeof reply, 'string');
  assert.ok(!/NaN|undefined/.test(reply));
});

test('the trader choice keeps its label and the five topics in order', () => {
  const node = wrenIdle(fresh(), rng()).node;
  assert.deepEqual(node.choices.map((c) => c.topic), ['lane_lanterns', 'gate_toll', 'trader_short', 'accounts', 'arrears']);
  assert.equal(traderChoice({ node }).label, 'Is Oswin short again?');
});

// --- The gate-toll answer reads the toll errand (round 237) -----------------
//
// The toll clerk should not describe a fixed tariff while Oswin's toll is in
// flight or settled. The recorded branch beats the in-flight step, then the
// neutral closed line, then the old GATE_REPLY for a fresh game.

const gateChoice = (result) => result.node.choices.find((c) => c.topic === 'gate_toll');
const withToll = (status, outcome) => {
  const state = fresh();
  state.quests.toll = status;
  if (outcome !== undefined) state.outcomes = { ...state.outcomes, toll: outcome };
  return state;
};
const gateReplyAt = (status, outcome) => gateChoice(wrenIdle(withToll(status, outcome), rng())).reply;

test('the gate-toll answer reads the toll row: fresh, steps, branches', () => {
  assert.equal(gateReplyAt('none'), 'The gate, the oil, the wick round. The toll is how the lane stays lit, and a lit lane is how the gate stays worth having.',
    'a fresh game keeps the original line');
  const started = gateReplyAt('started');
  const collected = gateReplyAt('collected');
  const waived = gateReplyAt('waived');
  const closed = gateReplyAt('done');
  assert.equal(new Set([started, collected, waived, closed]).size, 4, 'each toll state has its own wording');
  assert.match(started, /Oswin/);
  assert.match(started, /three weeks/);
  assert.doesNotMatch(started, /paid at last|waived|collected/i, 'an open toll is not claimed settled');
  assert.match(collected, /paid at last/i);
  assert.doesNotMatch(collected, /waived/i);
  assert.match(waived, /waived, not paid/i);
  assert.match(closed, /closed/i);
  assert.doesNotMatch(closed, /paid at last|waived|collected/i, 'a closed column never claims which way');
  for (const line of [started, collected, waived, closed]) {
    assert.ok(!/NaN|undefined|null/.test(line), `clean reply: ${line}`);
  }
});

test('the done row reads its recorded toll branch, and the in-flight row outranks it like the trader question', () => {
  const started = gateReplyAt('started');
  const collected = gateReplyAt('collected');
  const waived = gateReplyAt('waived');
  const fresh = gateReplyAt('none');
  assert.equal(gateReplyAt('done', 'collected'), collected, 'a done row reads its recorded collected branch');
  assert.equal(gateReplyAt('done', 'waived'), waived, 'a done row reads its recorded waived branch');
  assert.equal(gateReplyAt('started', 'collected'), started, 'the in-flight row outranks a recorded outcome, as for the trader question');
  assert.equal(gateReplyAt('started', 'waived'), started);
  assert.equal(gateReplyAt('started', 'teleported'), started);
  assert.equal(gateReplyAt('none', 'collected'), fresh, 'a fresh row never reads a stray outcome');
  assert.equal(gateReplyAt('none', 'waived'), fresh);
});

test('the gate-toll reply is total: junk toll tables never throw and fall back to neutral or step wording', () => {
  const original = gateReplyAt('none');
  const junk = [
    { ...fresh(), quests: null },
    { ...fresh(), quests: { toll: 9 } },
    { ...fresh(), quests: { toll: ['done'] } },
    { ...fresh(), quests: { toll: 'done' }, outcomes: null },
    { ...fresh(), quests: { toll: 'done' }, outcomes: { toll: 'teleported' } },
    { ...fresh(), quests: { toll: 'done' }, outcomes: [] }
  ];
  for (const state of junk) {
    assert.doesNotThrow(() => wrenIdle(state, rng()));
    const reply = gateChoice(wrenIdle(state, rng())).reply;
    assert.equal(typeof reply, 'string');
    assert.ok(!/NaN|undefined|null|THREW/.test(reply), `clean reply: ${reply}`);
  }
  assert.equal(gateChoice(wrenIdle(junk[0], rng())).reply, original);
  assert.equal(gateChoice(wrenIdle(junk[1], rng())).reply, original);
  assert.equal(gateChoice(wrenIdle(junk[2], rng())).reply, original);
  assert.equal(gateChoice(wrenIdle(junk[3], rng())).reply, gateReplyAt('done'));
  assert.equal(gateChoice(wrenIdle(junk[4], rng())).reply, gateReplyAt('done'));
  assert.equal(gateChoice(wrenIdle(junk[5], rng())).reply, gateReplyAt('done'));
  const throwingQuests = fresh();
  Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(gateChoice(wrenIdle(throwingQuests, rng())).reply, original);
  const throwingOutcomes = withToll('started', 'collected');
  Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
  assert.equal(gateChoice(wrenIdle(throwingOutcomes, rng())).reply, gateReplyAt('started'),
    'a throwing outcomes table falls back to the in-flight step, not the settled branch');
  const throwingDone = withToll('done');
  Object.defineProperty(throwingDone, 'outcomes', { get() { throw new Error('boom'); } });
  assert.equal(gateChoice(wrenIdle(throwingDone, rng())).reply, gateReplyAt('done'));
});

test('a live toll state leaves the five topics and labels in order', () => {
  for (const status of ['started', 'collected', 'waived', 'done']) {
    const node = wrenIdle(withToll(status), rng()).node;
    assert.deepEqual(node.choices.map((c) => c.topic), ['lane_lanterns', 'gate_toll', 'trader_short', 'accounts', 'arrears']);
    assert.equal(node.choices[1].label, 'What does the gate toll actually pay for?');
  }
});

// --- Round 274: the fresh ledger-missing opening lives in the pure module ---
const ledgerMissing = () => wrenMissingLedger(fresh(), rng());
const first = () => 0;
const low = () => 0.1;
const high = () => 0.9;
const middle = () => 0.5;

test('wrenMissingLedger: a fresh save opens on the plain column line', () => {
  const text = ledgerMissing();
  assert.match(text, /column of numbers|gap in her columns/);
  assert.match(text, /ledger is missing/);
  assert.doesNotMatch(text, /dues|owned up|looked hard enough/i);
});

test('wrenMissingLedger: a returning visitor gets the back-again bank', () => {
  const state = fresh();
  state.memory.wren = { talks: 2, lastTopic: null, opinion: 0 };
  const text = wrenMissingLedger(state, rng());
  assert.match(text, /Back again\./);
  assert.notEqual(text, ledgerMissing());
});

test('wrenMissingLedger: settled dues outrank the plain bank, the back-again bank outranks dues', () => {
  const dues = fresh();
  dues.flags.dues_paid = true;
  const duesText = wrenMissingLedger(dues, rng());
  assert.match(duesText, /dues are now entered|dues are entered/);
  assert.match(duesText, /ledger is missing/);
  assert.notEqual(duesText, ledgerMissing());
  dues.memory.wren = { talks: 1, lastTopic: null, opinion: 0 };
  assert.match(wrenMissingLedger(dues, rng()), /Back again\./);
  // A falsy dues value does not count as settled.
  for (const falsy of [undefined, false, 0, '']) {
    const notSettled = fresh();
    notSettled.flags.dues_paid = falsy;
    assert.equal(wrenMissingLedger(notSettled, rng()), ledgerMissing());
  }
});

test('wrenMissingLedger: every variant names the missing ledger and none mentions lanterns', () => {
  const dues = fresh();
  dues.flags.dues_paid = true;
  const returned = fresh();
  returned.memory.wren = { talks: 1, lastTopic: null, opinion: 0 };
  for (const state of [fresh(), dues, returned]) {
    for (const draw of [first, middle, high]) {
      const text = wrenMissingLedger(state, draw);
      // The back-again bank is the old dialogue.js wording verbatim and does
      // not repeat the ledger sentence; the other two banks always name it.
      if (state !== returned) assert.match(text, /ledger is missing/, text);
      assert.doesNotMatch(text, /lantern/i, text);
      assert.ok(!/NaN|undefined|null/.test(text), text);
    }
  }
});

test('wrenMissingLedger: both variants of each bank are reachable and differ', () => {
  const dues = fresh();
  dues.flags.dues_paid = true;
  const returned = fresh();
  returned.memory.wren = { talks: 1, lastTopic: null, opinion: 0 };
  for (const state of [fresh(), dues, returned]) {
    const lowText = wrenMissingLedger(state, low);
    const highText = wrenMissingLedger(state, high);
    assert.notEqual(lowText, highText);
  }
});

test('wrenMissingLedger: determinism and bad rng pick the middle variant', () => {
  assert.equal(wrenMissingLedger(fresh(), rng()), wrenMissingLedger(fresh(), rng()));
  const mid = wrenMissingLedger(fresh(), middle);
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    assert.equal(wrenMissingLedger(fresh(), bad), mid);
  }
});

test('wrenMissingLedger: junk and hostile state read as a first visit and never throw', () => {
  const plain = ledgerMissing();
  const hostile = {};
  Object.defineProperty(hostile, 'flags', { get() { throw new Error('boom'); } });
  Object.defineProperty(hostile, 'memory', { get() { throw new Error('boom'); } });
  for (const junk of [null, undefined, 0, 'x', [], {}, hostile]) {
    assert.doesNotThrow(() => wrenMissingLedger(junk, rng()));
    assert.equal(wrenMissingLedger(junk, rng()), plain);
  }
  const badMemory = fresh();
  badMemory.memory = { wren: { talks: 'many' } };
  assert.equal(wrenMissingLedger(badMemory, rng()), plain);
});


// Round 278: Wren's reply banks move out of dialogue.js. First variant is the
// original line verbatim, the alternate is reachable at rng 0.9 and keeps the
// facts, and every export is total on hostile rng.
const wlow = () => 0.1;
const whigh = () => 0.9;
const WREN_REPLY_BANKS = [
  [wrenRefusalOpening, 'Wren does not look up from her book. “Market business is for people the Market trusts. Come back when it does.”', /^Wren does not look up from her book\. “Market business is for people the Market trusts\./],
  [wrenEarnTrustReply, 'Dues paid. Promises kept. Oswin at his stall with his accounts in order. It is not complicated, it is just slow.', /^Dues paid\. Promises kept\. Oswin at his stall with his accounts in order\./],
  [wrenTrustRestReply, 'Wren finally looks up. “Toll paid on time. Every purse in the lane enters a column. Trust is just a book that has not been cheated yet.”', /^Wren finally looks up\. “Toll paid on time\./],
  [wrenLookReply, '“Then look. I want the ledger and I want the name of whoever took it.”', /^“Then look\. I want the ledger/],
  [wrenProblemReply, '“It is everybody’s problem. The toll is how the gate stays lit and the gate is how the lane stays open.”', /^“It is everybody’s problem\. The toll is how the gate stays lit/],
  [wrenBlankPageOpening, '“The ledger is somewhere in this lane. Nobody here admits to anything, but nobody here is a good liar either.”', /^“The ledger is somewhere in this lane\./],
  [wrenRumourReply, 'Wren lowers her voice. “The quarter is in the ledgers by the barrels. Ask yourself who would want the page with the arrears on it. Then look behind a barrel.”', /^Wren lowers her voice\. “The quarter is in the ledgers by the barrels\./],
  [wrenDeductionHintReply, 'Ask around. Cob knows the barrels, Oswin knows who would sign a quarter away. Three letters, one name — or do not bother, and I will tell you where to look.', /^Ask around\. Cob knows the barrels, Oswin knows who would sign a quarter away\./],
  [wrenBookedOpening, '“Behind the barrels by the far wall. Go and look, and do not touch anything else.”', /^“Behind the barrels by the far wall\./],
  [wrenWhereAgainReply, 'Wren sighs and points. “Barrels. Far wall. Do not make me say it twice.”', /^Wren sighs and points\. “Barrels\. Far wall\./],
  [wrenRecoveredOpening, 'You set the toll ledger on the stall. Wren opens it and finds the page she has been looking for. “Now. Whose name do I write?”', /^You set the toll ledger on the stall\./],
  [wrenArrearsOfferOpening, 'Wren closes the ledger and rubs her eyes. “One thing settled, one thing not. The lane is three weeks behind to Mara in the plaza, and she will not come north to ask.”', /^Wren closes the ledger and rubs her eyes\./],
  [wrenCarryReply, 'She weighs a canvas pouch in one hand and sets it on the counter. “Count it if you like. Do not lose it. Go out the gate, south past the fountain, and give it to Mara herself.”', /^She weighs a canvas pouch in one hand and sets it on the counter\./],
  [wrenWhyNotSendReply, '“Because whoever carries it has to look Mara in the eye and explain why it is late. Nobody here will do that.”', /^“Because whoever carries it has to look Mara in the eye/],
  [wrenArrearsStartedOpening, '“Still carrying it? Mara is south, past the gate and across the plaza. The fountain. You cannot miss her.”', /^“Still carrying it\? Mara is south, past the gate/],
  [wrenDeliveredReceiptOpening, 'Wren reads Mara’s mark twice. “Paid in full. She signed it herself.” She sounds more relieved than pleased.', /^Wren reads Mara’s mark twice\./],
  [wrenDeliveredNoteOpening, 'Wren reads Mara’s note and her jaw tightens. “Forgiven. So the books stay short and the Watch will want to know why.”', /^Wren reads Mara’s note and her jaw tightens\./],
  [wrenDeliveredNothingOpening, '“You came back without anything from Mara. Go and see her before you come to me.”', /^“You came back without anything from Mara\./],
  [wrenArrearsDoneReceiptReply, '“Then the lane is square. Take this for the walk — and for not making me do it.”', /^“Then the lane is square\. Take this for the walk/],
  [wrenArrearsDoneNoteReply, '“Then I will write it up as forgiven, and let the Watch make of it what they will. Take this.”', /^“Then I will write it up as forgiven, and let the Watch make of it what they \w+\./],
  [wrenWakeOfferOpening, 'Wren taps the ledger shut. “One thing I have never been able to write down: whether the lane truly opens at dawn. The board says it does. Go and see it for me, in the first light, and come back and tell me.”', /^Wren taps the ledger shut\. “One thing I have never been able to write down: whether the lane truly opens at dawn\./],
  [wrenWakeReply, '“First light, then. Not noon, not dusk. When the sky turns, walk the lane and look at the shutters.”', /^“First light, then\. Not noon/],
  [wrenWakeStartedOpening, '“The lane wakes at first light. Walk it then — the stalls should be opening, shutter by shutter. Come back and tell me what you saw.”', /^“The lane wakes at first light\. Walk it then/],
  [wrenWakeWalkedOpening, 'Wren sets down her pen. “You were in the lane at first light. Tell me what the shutters were doing.”', /^Wren sets down her pen\. “You were in the lane at first light\./],
  [wrenWakeDoneReply, '“Open, every one of them?” She marks the column and slides two coins across the counter. “Then the board is not lying. Good.”', /^“Open, every one of them\?” She marks the column and slides two coins across the counter\./]
];

// Round 278: the second variant of every bank is pinned to its exact text, so a
// drifting alternate cannot pass on a shared prefix alone.
const WREN_ALTERNATES = {
  wrenRefusalOpening: "Wren does not look up from her book. “Market business is for people the Market trusts. Come back when you are one of them.”",
  wrenEarnTrustReply: "Dues paid. Promises kept. Oswin at his stall with his accounts in order. It is not complicated — it is just slow.",
  wrenTrustRestReply: "Wren finally looks up. “Toll paid on time. Every purse in the lane enters a column. Trust is only a book that has not been cheated yet.”",
  wrenLookReply: "“Then look. I want the ledger back and I want the name of whoever took it.”",
  wrenProblemReply: "“It is everybody’s problem. The toll is how the gate stays lit, and the gate is how the lane stays open.”",
  wrenBlankPageOpening: "“The ledger is somewhere in this lane. Nobody here admits to anything, and nobody here is a good liar either.”",
  wrenRumourReply: "Wren lowers her voice. “The quarter is in the ledgers by the barrels. Ask yourself who would want the page with the arrears on it. Then go and look behind a barrel.”",
  wrenDeductionHintReply: "Ask around. Cob knows the barrels, Oswin knows who would sign a quarter away. Three letters, one name — or do not bother, and I will tell you where to look myself.",
  wrenBookedOpening: "“Behind the barrels by the far wall. Go and look, and touch nothing else.”",
  wrenWhereAgainReply: "Wren sighs and points. “Barrels. Far wall. Do not make me say it a second time.”",
  wrenRecoveredOpening: "You set the toll ledger on the stall. Wren opens it and finds the page she was looking for. “Now. Whose name do I write?”",
  wrenArrearsOfferOpening: "Wren closes the ledger and rubs her eyes. “One thing settled, one thing not. The lane is three weeks behind to Mara in the plaza, and she will not come north to ask for it.”",
  wrenCarryReply: "She weighs a canvas pouch in one hand and sets it on the counter. “Count it if you like. Do not lose it. Go out the gate, south past the fountain, and hand it to Mara herself.”",
  wrenWhyNotSendReply: "“Because whoever carries it has to look Mara in the eye and explain why it is late. Nobody here will do that for me.”",
  wrenArrearsStartedOpening: "“Still carrying it? Mara is south, past the gate and across the plaza. The fountain. You will find her there.”",
  wrenDeliveredReceiptOpening: "Wren reads Mara’s mark twice. “Paid in full. She signed it herself.” She sounds relieved rather than pleased.",
  wrenDeliveredNoteOpening: "Wren reads Mara’s note and her jaw tightens. “Forgiven. So the books stay short, and the Watch will want to know why.”",
  wrenDeliveredNothingOpening: "“You came back without anything from Mara. Go and see her first, before you come to me.”",
  wrenArrearsDoneReceiptReply: "“Then the lane is square. Take this for the walk — and for not making me do it myself.”",
  wrenArrearsDoneNoteReply: "“Then I will write it up as forgiven, and let the Watch make of it what they like. Take this.”",
  wrenWakeOfferOpening: "Wren taps the ledger shut. “One thing I have never been able to write down: whether the lane truly opens at dawn. The board says it does. Go and see for me, in the first light, and come back and tell me what you find.”",
  wrenWakeReply: "“First light, then. Not noon, and not dusk. When the sky turns, walk the lane and watch the shutters.”",
  wrenWakeStartedOpening: "“The lane wakes at first light. Walk it then — the stalls should be opening, shutter by shutter. Come back and tell me what you see.”",
  wrenWakeWalkedOpening: "Wren sets down her pen. “You were in the lane at first light. Tell me what the shutters were doing when you got there.”",
  wrenWakeDoneReply: "“Open, every one of them?” She marks the column and slides two coins across the counter. “Then the board does not lie. Good.”",
};

test('Wren reply banks: original first variant, alternate reachable, deterministic, total', () => {
  const hostile = [undefined, null, 0, 'x', () => NaN, () => { throw new Error('boom'); }];
  for (const [fn, original, regex] of WREN_REPLY_BANKS) {
    assert.equal(fn(wlow), original, fn.name);
    const alt = fn(whigh);
    assert.equal(typeof alt, 'string');
    assert.notEqual(alt, original, fn.name);
    assert.match(alt, regex, fn.name);
    assert.equal(alt, WREN_ALTERNATES[fn.name], fn.name + ' alternate');
    assert.equal(fn(wlow), fn(wlow), fn.name);
    for (const bad of hostile) {
      const text = fn(bad);
      assert.equal(typeof text, 'string');
      assert.ok(text.length > 0 && !/NaN|undefined|null/.test(text), fn.name);
    }
  }
});

test('wrenLettersOpening names the count and is total on hostile input', () => {
  assert.equal(wrenLettersOpening(3, low), '“You have 3 letters already. The lane knew before I said a word — ask the people who did not want the quarter found.”');
  assert.equal(wrenLettersOpening(1, low), '“You have 1 letter already. The lane knew before I said a word — ask the people who did not want the quarter found.”');
  assert.match(wrenLettersOpening(3, high), /^“You have 3 letters already\./);
  assert.notEqual(wrenLettersOpening(3, high), wrenLettersOpening(3, low));
  for (const bad of [0, -2, NaN, Infinity, null, undefined, 'three', {}]) {
    const text = wrenLettersOpening(bad, low);
    assert.equal(text, wrenBlankPageOpening(wlow));
    assert.ok(!/NaN|undefined|null|Infinity/.test(text));
  }
});

// Round 279: the vouch-cord bank after handing over the lane favour.
test('Wren vouch banks: original first variant, pinned alternate, total', () => {
  assert.equal(wrenVouchRefusedReply(wlow), "Wren turns the cord over once and gives it back. “Not today.”");
  assert.equal(wrenVouchRefusedReply(whigh), "Wren turns the cord over once and gives it back to you. “Not today.”");
  assert.match(wrenVouchRefusedReply(() => NaN), /^Wren /);
  assert.equal(wrenVouchKnotOpening(wlow), "Wren knots the cord through her ledger and speaks your name to the stallholders, one by one. “There. The Market knows you now — which is more than I can say for my own book. My toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here suddenly cannot remember their own name.”");
  assert.equal(wrenVouchKnotOpening(whigh), "Wren knots the cord through her ledger and speaks your name to the stallholders, one by one. “There. The Market knows you now — which is more than I can say for my own book. My toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here has suddenly forgotten their own name.”");
  assert.match(wrenVouchKnotOpening(() => NaN), /^Wren /);
  assert.equal(wrenVouchSpentReply(wlow), "Wren tucks the cord into her book. “The Market will hear your name from me. That is worth more than a coin and less than a promise — spend it well.”");
  assert.equal(wrenVouchSpentReply(whigh), "Wren tucks the cord into her book. “The Market will hear your name from me. That is worth more than a coin and less than a promise — spend it carefully.”");
  assert.match(wrenVouchSpentReply(() => NaN), /^Wren /);
});
