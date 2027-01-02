// Mara's idle small-talk block. Pure, so no browser needed: the node is data
// and every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  maraIdle, maraOilOpening, maraArrearsPouchOpening, maraArrearsPaidReply, maraArrearsForgivenReply,
  maraMarkLostOpening, maraMarkNoteOpening, maraMarkReceiptOpening, maraFreshMarkReply,
  maraPipNoteOpening, maraPipNoteReply, maraOilReply, maraPromiseReply, maraWicksStartReply,
  maraWicksStartedReply, maraWicksNotYetReply, maraWicksDoneReply, maraWhoKeepsReply,
  maraLanternsStartedOpening, maraWhereOswinReply, maraLanternsHookReply, maraWhyNobodyReply,
  maraWhoAreYouReply, maraAskOswinReply
} from '../src/maraidle.js';
import { WICK_WINDOW_PHRASE } from '../src/wickwindow.js';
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

const rng = () => mulberry32(0x51ed);
const low = () => 0.1;
const high = () => 0.9;
const first = () => 0;
const middle = () => 0.5;

/** A normal save with no idle-relevant facts set. */
const fresh = () => createInitialState();

/** The first choice with a given topic, so tests read one reply by name. */
const choiceFor = (result, topic) => result.node.choices.find((c) => c.topic === topic);

const EXPECTED_LABELS = ['The lanterns', 'The arrears', 'The wicks', 'The fountain', 'Pip’s note'];
const EXPECTED_TOPICS = ['lanterns', 'arrears', 'wicks', 'fountain', 'note'];

test('the node has Mara’s name, real text and exactly five labelled choices', () => {
  const { node, changed } = maraIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Mara the Keeper');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices));
  assert.equal(node.choices.length, 5);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('the five choices ship the exact labels and topics in order', () => {
  const { node } = maraIdle(fresh(), rng());
  assert.deepEqual(node.choices.map((c) => c.label), EXPECTED_LABELS);
  assert.deepEqual(node.choices.map((c) => c.topic), EXPECTED_TOPICS);
});

test('totality: a null or non-object state yields a node and changed false', () => {
  for (const state of [null, undefined, 0, 'mara', []]) {
    const result = maraIdle(state, null);
    assert.equal(result.changed, false, `state ${String(state)} is not an exchange`);
    assert.equal(result.node.speaker, 'Mara the Keeper');
    assert.ok(result.node.text.length > 0);
    assert.equal(result.node.choices.length, 5);
  }
});

test('totality: an empty object is still a usable exchange', () => {
  const { node, changed } = maraIdle({}, null);
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Mara the Keeper');
});

test('totality: a malformed quest table reads as no live facts', () => {
  const state = createInitialState();
  state.quests = null;
  state.memory = null;
  state.outcomes = null;
  const { node, changed } = maraIdle(state, rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Mara the Keeper');
  assert.equal(node.choices.length, 5);
  for (const choice of node.choices) assert.equal(typeof choice.reply, 'string');
});

test('totality: hostile getters never throw out of the module', () => {
  const hostile = {
    get quests() { throw new Error('quests'); },
    get inventory() { throw new Error('inventory'); },
    get memory() { throw new Error('memory'); },
    get outcomes() { throw new Error('outcomes'); }
  };
  const result = maraIdle(hostile, rng());
  assert.equal(result.changed, true);
  assert.equal(result.node.speaker, 'Mara the Keeper');
  assert.equal(result.node.choices.length, 5);
});

test('a null rng is not an error and picks the middle variant', () => {
  const { node } = maraIdle(fresh(), null);
  assert.equal(node.text, maraIdle(fresh(), middle).node.text);
  assert.equal(node.text, 'The fountain, the lanterns, and the peace between them. That is the whole of my work.');
});

test('a throwing rng is caught and treated as the middle variant', () => {
  const boom = () => { throw new Error('boom'); };
  const { node } = maraIdle(fresh(), boom);
  assert.equal(node.text, maraIdle(fresh(), middle).node.text);
});

test('a non-finite rng draw is caught and treated as the middle variant', () => {
  const { node } = maraIdle(fresh(), () => NaN);
  assert.equal(node.text, maraIdle(fresh(), middle).node.text);
});

test('determinism: two calls with the same seed give byte-equal nodes', () => {
  const a = maraIdle(fresh(), rng());
  const b = maraIdle(fresh(), rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
});

test('both variants are reachable and differ on the generic line', () => {
  const generic = maraIdle(fresh(), low).node.text;
  const other = maraIdle(fresh(), high).node.text;
  assert.notEqual(generic, other);
  assert.ok(generic.length > 10 && other.length > 10);
});

test('the generic line never claims the promise, the arrears or the lit lanterns', () => {
  const { node } = maraIdle(fresh(), rng());
  assert.doesNotMatch(node.text, /promise|arrears|burns steady|lit/i);
});

test('a talked-to player gets the back-again line, not the fresh greeting', () => {
  const state = createInitialState();
  state.memory.mara = { talks: 2 };
  const { node } = maraIdle(state, rng());
  assert.doesNotMatch(node.text, /came on foot/);
  assert.match(node.text, /Back again|north road more than most/);
});

test('the promise in the pack is the live fact Mara notices first', () => {
  const state = createInitialState();
  state.inventory.push('keeper_promise');
  const { node } = maraIdle(state, rng());
  assert.match(node.text, /promise|word/i);
});

test('a spent promise is not described as held', () => {
  // Round 187's rule: a token already called in is gone from the pack and must
  // not be remarked on as if the player still carried it.
  const state = createInitialState();
  state.quests.lanterns = 'done';
  const { node } = maraIdle(state, rng());
  assert.doesNotMatch(node.text, /still carry my word|promise in your pack/i);
});

test('the promise outranks the settled arrears and the lit lanterns', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  state.quests.arrears = 'done';
  state.outcomes.arrears = 'pay';
  state.inventory.push('keeper_promise');
  const { node } = maraIdle(state, rng());
  assert.match(node.text, /promise|word/i);
});

test('the paid arrears opening names the balance, never a write-off', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  state.quests.arrears = 'done';
  state.outcomes.arrears = 'pay';
  const a = maraIdle(state, low).node.text;
  const b = maraIdle(state, high).node.text;
  for (const text of [a, b]) {
    assert.match(text, /paid|balance|square/i);
    assert.doesNotMatch(text, /forgiven|wrote .*off/i);
  }
});

test('the forgiven arrears opening names the write-off, never a payment', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  state.quests.arrears = 'done';
  state.outcomes.arrears = 'forgive';
  for (const text of [maraIdle(state, low).node.text, maraIdle(state, high).node.text]) {
    assert.match(text, /forgiven|wrote .*off|Forgiven/i);
    assert.doesNotMatch(text, /paid its arrears|books balance/i);
  }
});

test('a settled arrears row with no recorded branch claims neither paid nor forgiven', () => {
  // finishArrears collapses the quest row to 'done'; only outcomes.arrears
  // records the branch. A hand-edited or older save without one must not be
  // described as paid.
  const state = createInitialState();
  state.quests.lanterns = 'done';
  state.quests.arrears = 'done';
  const { node } = maraIdle(state, rng());
  assert.doesNotMatch(node.text, /paid its arrears|Forgiven|wrote .* off/i);
  assert.match(node.text, /settled/i);
});

test('the lit-lanterns opening fires once the lantern quest is done', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  for (const text of [maraIdle(state, low).node.text, maraIdle(state, high).node.text]) {
    assert.match(text, /steady|lit/i);
  }
});

test('the lit-lanterns opening never fires while the quest is still open', () => {
  for (const status of ['none', 'started', 'oil_bought']) {
    const state = createInitialState();
    state.quests.lanterns = status;
    const { node } = maraIdle(state, rng());
    assert.doesNotMatch(node.text, /burns steady|plaza is lit/i, `status ${status}`);
  }
});

test('the recall opens when nothing live is set and Mara remembers', () => {
  const state = createInitialState();
  state.memory.mara = { lastTopic: 'wicks' };
  const { node } = maraIdle(state, rng());
  assert.match(node.text, /You asked about the wicks last time/);
});

test('the recall names the remembered subject for each topic', () => {
  for (const [topic, label] of [['lanterns', 'the lanterns'], ['arrears', 'the arrears'], ['fountain', 'the fountain'], ['note', 'Pip’s note']]) {
    const state = createInitialState();
    state.memory.mara = { lastTopic: topic };
    const { node } = maraIdle(state, rng());
    assert.match(node.text, new RegExp(`You asked about ${label} last time`));
  }
});

test('a live fact outranks a remembered topic', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  state.memory.mara = { lastTopic: 'fountain' };
  const { node } = maraIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about/);
});

test('an inherited lastTopic key is not a remembered topic', () => {
  for (const topic of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const state = createInitialState();
    state.memory.mara = { lastTopic: topic };
    const { node } = maraIdle(state, rng());
    assert.doesNotMatch(node.text, /You asked about/);
    assert.doesNotMatch(node.text, /\[native code\]/);
  }
});

test('the lantern reply reads the lantern quest', () => {
  const gutter = createInitialState();
  assert.match(choiceFor(maraIdle(gutter, rng()), 'lanterns').reply, /north one|oil/i);

  const oil = createInitialState();
  oil.quests.lanterns = 'oil_bought';
  assert.match(choiceFor(maraIdle(oil, rng()), 'lanterns').reply, /oil/i);

  const lit = createInitialState();
  lit.quests.lanterns = 'done';
  assert.match(choiceFor(maraIdle(lit, rng()), 'lanterns').reply, /steady|trimmed/i);
});

test('the arrears reply reads the quest row and the recorded branch', () => {
  const started = createInitialState();
  started.quests.arrears = 'started';
  assert.match(choiceFor(maraIdle(started, rng()), 'arrears').reply, /lane’s money|pouch/i);

  const delivered = createInitialState();
  delivered.quests.arrears = 'delivered';
  assert.match(choiceFor(maraIdle(delivered, rng()), 'arrears').reply, /Wren|mark/i);

  const paid = createInitialState();
  paid.quests.arrears = 'done';
  paid.outcomes.arrears = 'pay';
  assert.match(choiceFor(maraIdle(paid, rng()), 'arrears').reply, /paid|balance|square/i);

  const forgiven = createInitialState();
  forgiven.quests.arrears = 'done';
  forgiven.outcomes.arrears = 'forgive';
  assert.match(choiceFor(maraIdle(forgiven, rng()), 'arrears').reply, /wrote|forgive|written/i);

  const unknown = createInitialState();
  unknown.quests.arrears = 'done';
  assert.match(choiceFor(maraIdle(unknown, rng()), 'arrears').reply, /settled/i);
  assert.doesNotMatch(choiceFor(maraIdle(unknown, rng()), 'arrears').reply, /paid|forgave/i);
});

test('the wicks reply reads every step of the wick quest', () => {
  const cases = [
    ['none', /Twenty years|myself/],
    ['started', /Walk the wicks/],
    ['trimmed', /walked them|logged/],
    ['done', /logged|paid|steady/]
  ];
  for (const [status, pattern] of cases) {
    const state = createInitialState();
    state.quests.wicks = status;
    assert.match(choiceFor(maraIdle(state, rng()), 'wicks').reply, pattern, `status ${status}`);
  }
});

test('the fountain reply ignores errands and only follows the wick trim', () => {
  const fixedLine = 'The fountain was here before the lanterns, and the lanterns before me. I keep the peace between them.';
  const freshReply = choiceFor(maraIdle(fresh(), rng()), 'fountain').reply;
  assert.equal(freshReply, fixedLine);

  // No quest outcome moves the line: a finished lanterns and wicks quest
  // still reads as the fixed line unless tonight's trim flag is set.
  const done = createInitialState();
  done.quests.lanterns = 'done';
  done.quests.wicks = 'done';
  assert.equal(choiceFor(maraIdle(done, rng()), 'fountain').reply, fixedLine);

  // The trim flag is the one thing that changes the reply, and it matches
  // what the basin actually shows (round 219's fountain look).
  done.flags.wicksTrimmed = true;
  const trimmedReply = choiceFor(maraIdle(done, rng()), 'fountain').reply;
  assert.match(trimmedReply, /four lamps float in its water/);
  assert.match(trimmedReply, /burning steady/);
  assert.doesNotMatch(trimmedReply, /lane/i);

  // The flag cleared goes back to the fixed line.
  done.flags.wicksTrimmed = false;
  assert.equal(choiceFor(maraIdle(done, rng()), 'fountain').reply, fixedLine);

  // A hostile state cannot claim a trim and must not throw.
  const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
  const hostileReply = choiceFor(maraIdle(hostile, rng()), 'fountain').reply;
  assert.equal(typeof hostileReply, 'string');
  assert.ok(hostileReply.length > 0);
});

test('the wished coin moves Mara’s fountain reply, and only the wished coin', () => {
  const freshReply = () => choiceFor(maraIdle(fresh(), rng()), 'fountain').reply;
  assert.equal(freshReply(), 'The fountain was here before the lanterns, and the lanterns before me. I keep the peace between them.');

  // The toss alone earns the wished line: no errand, quest or phase moves it.
  const wished = fresh();
  wished.flags.fountainWish = true;
  assert.match(choiceFor(maraIdle(wished, rng()), 'fountain').reply, /brass coin in its water/i);
  for (const phase of ['day', 'dusk', 'night']) {
    assert.match(choiceFor(maraIdle(wished, rng()), 'fountain').reply, /brass coin/i, `phase ${phase}`);
  }

  // The trimmed wicks outrank the coin: her line for the water keeps the trim
  // it knows about, and the coin is never spoken beside it.
  const trimmed = () => {
    const s = fresh();
    s.flags.fountainWish = true;
    s.flags.wicksTrimmed = true;
    return s;
  };
  const trimmedReply = choiceFor(maraIdle(trimmed(), rng()), 'fountain').reply;
  assert.match(trimmedReply, /trimmed the wicks/i);
  assert.doesNotMatch(trimmedReply, /brass coin/i);

  // No coins means the old fixed line; a hostile flags table cannot claim one.
  const cleared = () => {
    const s = fresh();
    s.flags.fountainWish = false;
    return s;
  };
  assert.equal(choiceFor(maraIdle(cleared(), rng()), 'fountain').reply, freshReply());
  const hostileWished = new Proxy({ flags: {} }, { get(t, k) { if (k === 'flags') throw new Error('boom'); return t[k]; } });
  assert.doesNotMatch(choiceFor(maraIdle(hostileWished, rng()), 'fountain').reply, /brass coin/);
});

test('the promise line is only used while the promise is in the pack', () => {
  const state = createInitialState();
  state.inventory.push('keeper_promise');
  const reply = choiceFor(maraIdle(state, rng()), 'lanterns').reply;
  // The lantern answer still reads the lantern quest, not the promise: only the
  // opening reacts to the token, so the choice text stays truthful.
  assert.match(reply, /steady|oil|north one/i);
});

// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Mara opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = maraIdle(state, rng(), phase).node.text;
    assert.notEqual(text, maraIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
});

test('at day or with no phase, Mara keeps the generic default line', () => {
  const state = fresh();
  assert.doesNotMatch(maraIdle(state, rng(), 'day').node.text, /lantern/i);
  assert.equal(maraIdle(state, rng(), undefined).node.text, maraIdle(state, rng()).node.text);
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => maraIdle(state, rng(), junk));
    assert.doesNotMatch(maraIdle(state, rng(), junk).node.text, /lantern/i);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const promised = fresh();
  promised.inventory.push('keeper_promise');
  assert.match(maraIdle(promised, rng(), 'dusk').node.text, /promise|carry my word/i,
    'the kept promise is a live fact and wins over the dusk line');
  const recalled = fresh();
  recalled.memory.mara = { lastTopic: 'fountain' };
  assert.match(maraIdle(recalled, rng(), 'dusk').node.text, /You asked about the fountain/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = maraIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// --- Pip's note answer (round 227) -----------------------------------------
//
// Mara receives Pip's folded note at her own fountain; the idle block had no
// question about it. The reply reads the pipnote chore row and only claims the
// laugh once the errand is done.

test('the note reply reads the pipnote chore in every state', () => {
  assert.match(choiceFor(maraIdle(fresh(), rng()), 'note').reply, /do not reach me|trusts me with none/i);

  const started = createInitialState();
  started.quests.pipnote = 'started';
  assert.match(choiceFor(maraIdle(started, rng()), 'note').reply, /hand it over|folded note/i);

  const carried = createInitialState();
  carried.quests.pipnote = 'note_carried';
  assert.match(choiceFor(maraIdle(carried, rng()), 'note').reply, /hand it over|folded note/i);

  const delivered = createInitialState();
  delivered.quests.pipnote = 'delivered';
  const deliveredReply = choiceFor(maraIdle(delivered, rng()), 'note').reply;
  assert.match(deliveredReply, /read Pip’s note twice|still smiling/i);
  assert.doesNotMatch(deliveredReply, /made me laugh|insufferable/i, 'delivered is not the laugh');

  const done = createInitialState();
  done.quests.pipnote = 'done';
  assert.match(choiceFor(maraIdle(done, rng()), 'note').reply, /made me laugh|insufferable/i);
});

test('the note reply is total: malformed quests read as none, never throw', () => {
  const noQuests = createInitialState();
  noQuests.quests = null;
  assert.match(choiceFor(maraIdle(noQuests, rng()), 'note').reply, /do not reach me/i);

  const junk = createInitialState();
  junk.quests.pipnote = 7;
  assert.match(choiceFor(maraIdle(junk, rng()), 'note').reply, /do not reach me/i);

  const hostile = {
    get quests() { throw new Error('quests'); }
  };
  assert.equal(typeof choiceFor(maraIdle(hostile, rng()), 'note').reply, 'string');
});


// --- Round 274: the oil-carried opening lives in the pure module -------------
test('the oil opening has two banks: first visit and talked-to', () => {
  const first = createInitialState();
  const back = createInitialState();
  back.memory.mara = { talks: 2 };
  const firstTexts = [maraOilOpening(first, low), maraOilOpening(first, high)];
  const backTexts = [maraOilOpening(back, low), maraOilOpening(back, high)];
  assert.notEqual(firstTexts[0], firstTexts[1], 'the first-visit bank has two variants');
  assert.notEqual(backTexts[0], backTexts[1], 'the back-again bank has two variants');
  for (const t of firstTexts) assert.ok(!backTexts.includes(t), 'the banks do not share a line');
  assert.equal(firstTexts[0], 'That flask is Oswin’s, no mistake. You have the oil. Hand it over?');
  assert.equal(backTexts[0], 'You came back. Good. Hand it over, then.');
  // talks is the trigger, the same rule dialogue.js used: zero is a first visit.
  const zero = createInitialState();
  zero.memory.mara = { talks: 0 };
  assert.equal(maraOilOpening(zero, low), firstTexts[0]);
  for (const seed of [0, 1, 2, 3, 4, 5]) {
    assert.ok(firstTexts.includes(maraOilOpening(createInitialState(), mulberry32(seed))));
    assert.ok(backTexts.includes(maraOilOpening(back, mulberry32(seed))));
  }
});

test('every oil opening variant says "Hand it over"', () => {
  for (const talks of [0, 2]) {
    const state = createInitialState();
    state.memory.mara = { talks };
    for (const draw of [low, high]) {
      assert.match(maraOilOpening(state, draw), /Hand it over/);
    }
  }
});

test('the oil opening is deterministic for a seed', () => {
  const state = createInitialState();
  state.memory.mara = { talks: 1 };
  assert.equal(maraOilOpening(state, rng()), maraOilOpening(state, rng()));
  assert.equal(maraOilOpening(state, mulberry32(7)), maraOilOpening(state, mulberry32(7)));
});

test('a null, throwing or NaN rng falls back to the middle variant', () => {
  const first = createInitialState();
  const back = createInitialState();
  back.memory.mara = { talks: 3 };
  for (const bad of [null, undefined, () => NaN, () => { throw new Error('boom'); }]) {
    assert.equal(maraOilOpening(first, bad), maraOilOpening(first, middle));
    assert.equal(maraOilOpening(back, bad), maraOilOpening(back, middle));
  }
});

test('the oil opening is total on junk and hostile state', () => {
  const firstLine = maraOilOpening(createInitialState(), middle);
  const hostile = {};
  Object.defineProperty(hostile, 'memory', { get() { throw new Error('memory'); } });
  const junkMemory = { memory: { mara: { talks: 'two' } } };
  const arrayMemory = { memory: { mara: [] } };
  for (const state of [null, undefined, 7, 'x', [], hostile, junkMemory, arrayMemory]) {
    const text = maraOilOpening(state, rng());
    assert.equal(typeof text, 'string');
    assert.match(text, /Hand it over/);
    assert.ok([maraOilOpening(createInitialState(), low), maraOilOpening(createInitialState(), high)].includes(text),
      'junk state reads as a first visit');
  }
  // A throwing rng on top of junk state still returns a string.
  assert.match(maraOilOpening(hostile, () => { throw new Error('rng'); }), /Hand it over/);
  assert.equal(maraOilOpening(null, middle), firstLine);
});

// Round 279: Mara's reply banks move out of dialogue.js. The first variant is the
// original line verbatim, the alternate is pinned exactly, every export is total
// on hostile rng, and the wick templates read the window phrase from wickwindow.js.
const mlow = () => 0.1;
const mhigh = () => 0.9;
const MARA_REPLY_BANKS = [
  [maraArrearsPouchOpening, "Mara looks at the pouch, then at you. “That is the lane’s money. Three weeks late and carried by a stranger. Did Wren send you?”", "Mara looks at the pouch, then at you. “That is the lane’s money. Three weeks late, and carried up here by a stranger. Did Wren send you?”"],
  [maraArrearsPaidReply, "She counts it twice, then signs her mark on the slip and presses it into your hand. “Then we are square, and the books will say so. Take this back to her.”", "She counts it twice, then signs her mark on the slip and presses it into your hand. “Then we are square, and the books will say so. Carry this back to her.”"],
  [maraArrearsForgivenReply, "Mara is quiet for a while. “Then I will write it off, and the Watch can ask me why the lanterns are short this quarter.” She hands you a folded note. “Give her this. She will not like it.”", "Mara is quiet for a while. “Then I will write it off, and the Watch can ask me why the lanterns are short this quarter.” She hands you a folded note. “Give her this. She will like it even less.”"],
  [maraMarkLostOpening, "Mara looks at your empty hands. “You have lost my mark. Very well. I will write it out again — do not lose this one.”", "Mara looks at your empty hands. “You have lost my mark. Very well. I will write it out once more — do not lose this one.”"],
  [maraMarkNoteOpening, "“Give Wren the note. She will argue. Let her.”", "“Give Wren the note. She will argue. Let her say her piece.”"],
  [maraMarkReceiptOpening, "“Take my mark back to Wren. She will want it in her own hand, not my word.”", "“Take my mark back to Wren. She will want it in her own hand, not my word for it.”"],
  [maraFreshMarkReply, "She presses it into your hand and closes her fingers around it. “North. Past the gate.”", "She presses it into your hand and closes her fingers around it. “North with you. Past the gate.”"],
  [maraPipNoteOpening, "Mara squints at the paper. “In the middle of the day? Pip said it was for me. Let me see it.” She unfolds it and reads it twice, and is still smiling when she folds it back.", "Mara squints at the paper. “In the middle of the day? Pip said it was for me. Let me see it.” She unfolds it and reads it twice, and is still smiling when she folds it away."],
  [maraPipNoteReply, "She tucks the note into her sleeve. “Tell Pip their message arrived exactly as written, and a day early, which Pip will be insufferable about. Two coins for the walk.”", "She tucks the note into her sleeve. “Tell Pip their message arrived exactly as written, and a day early, which Pip will be insufferable about. Two coins for your trouble.”"],
  [maraOilReply, "Mara holds the flask up to the lamplight and smiles for the first time. “The plaza will be bright tonight. Take this — and my word.”", "Mara holds the flask up to the lamplight and smiles for the first time. “The plaza will be bright tonight. Take this — and my word on it.”"],
  [maraPromiseReply, "Mara nods once. “A word given is a word kept. Take this, and the plaza remembers.”", "Mara nods once. “A word given is a word kept. Take this, and the plaza will remember.”"],
  [maraWicksDoneReply, "“Good. The square burns steady, and I will not have to check it twice.”", "“Good. The square burns steady, and I will not need to check it twice.”"],
  [maraWhoKeepsReply, "I do. Twenty years of trimming wicks. My hands know the work better than my eyes do.", "I do. Twenty years of trimming wicks. My hands know the work better than my eyes do now."],
  [maraLanternsStartedOpening, "Oswin sells the only good oil in the plaza. Go on — before the wick gives out.", "Oswin sells the only good oil in the plaza. Go on — go to him before the wick gives out."],
  [maraWhereOswinReply, "East side, past the fountain. You cannot miss the red awning.", "East side, past the fountain. You will see the red awning from the square."],
  [maraLanternsHookReply, "The north one has been guttering for three nights. One flask of good oil would hold it until the weather turns.", "The north one has been guttering for three nights. One flask of good oil would hold it until the weather changes."],
  [maraWhyNobodyReply, "I noticed. I have been carrying the whole plaza’s light on my own shoulders.", "I noticed. I have been carrying the whole plaza’s light on my own back."],
  [maraWhoAreYouReply, "Mara. Keeper of this plaza: the lanterns, the fountain, and the peace between them.", "Mara. Keeper of this plaza: its lanterns, its fountain, and the peace between them."],
];

test('Mara reply banks: original first variant, pinned alternate, deterministic, total', () => {
  const hostile = [undefined, null, 0, 'x', () => NaN, () => { throw new Error('boom'); }];
  for (const [fn, original, alt] of MARA_REPLY_BANKS) {
    assert.equal(fn(mlow), original, fn.name);
    assert.equal(fn(mhigh), alt, fn.name);
    assert.notEqual(fn(mhigh), original, fn.name);
    assert.equal(fn(mlow), fn(mlow), fn.name);
    for (const bad of hostile) {
      const text = fn(bad);
      assert.equal(typeof text, 'string');
      assert.ok(text.length > 0 && !/NaN|undefined|null/.test(text), fn.name);
    }
  }
});

test('Mara wick templates carry the window phrase and the alternate differs', () => {
  for (const fn of [maraWicksStartReply, maraWicksStartedReply, maraWicksNotYetReply]) {
    assert.ok(fn(mlow).includes(WICK_WINDOW_PHRASE), fn.name);
    assert.ok(fn(mhigh).includes(WICK_WINDOW_PHRASE), fn.name);
    assert.notEqual(fn(mlow), fn(mhigh), fn.name);
    assert.equal(typeof fn(), 'string');
    assert.match(fn(() => NaN), new RegExp(WICK_WINDOW_PHRASE));
  }
});

test('maraAskOswinReply reads the debt branch and is total', () => {
  assert.match(maraAskOswinReply(true, mlow), /^Oswin tells me you owe him\./);
  assert.match(maraAskOswinReply(false, mlow), /^Oswin is honest enough/);
  assert.notEqual(maraAskOswinReply(true, mhigh), maraAskOswinReply(true, mlow));
  assert.notEqual(maraAskOswinReply(false, mhigh), maraAskOswinReply(false, mlow));
  assert.match(maraAskOswinReply(1, mhigh), /^Oswin tells me you owe him\./);
  assert.match(maraAskOswinReply(undefined, () => NaN), /^Oswin is honest enough/);
});
