// Oswin's idle small-talk block. Pure, so no browser needed: the node is data
// and every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import { oswinIdle } from '../src/oswinidle.js';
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
const middle = () => 0.5;

/** A normal save with no idle-relevant facts set. */
const fresh = () => createInitialState();

/** The first choice with a given topic, so tests read one reply by name. */
const choiceFor = (result, topic) => result.node.choices.find((c) => c.topic === topic);

const EXPECTED_LABELS = ['The debt', 'The favour', 'The lane', 'What do you sell?'];
const EXPECTED_TOPICS = ['debt', 'favour', 'lane', 'goods'];

test('the node has Oswin’s name, real text and exactly four labelled choices', () => {
  const { node, changed } = oswinIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Oswin the Trader');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices));
  assert.equal(node.choices.length, 4);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('the four choices ship the exact labels and topics in order', () => {
  const { node } = oswinIdle(fresh(), rng());
  assert.deepEqual(node.choices.map((c) => c.label), EXPECTED_LABELS);
  assert.deepEqual(node.choices.map((c) => c.topic), EXPECTED_TOPICS);
});

test('totality: a null or non-object state yields a node and changed false', () => {
  for (const state of [null, undefined, 0, 'oswin', []]) {
    const result = oswinIdle(state, null);
    assert.equal(result.changed, false, `state ${String(state)} is not an exchange`);
    assert.equal(result.node.speaker, 'Oswin the Trader');
    assert.ok(result.node.text.length > 0);
    assert.equal(result.node.choices.length, 4);
  }
});

test('totality: an empty object is still a usable exchange', () => {
  const { node, changed } = oswinIdle({}, null);
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Oswin the Trader');
});

test('totality: a malformed perks/flags/inventory table reads as no live facts', () => {
  const state = createInitialState();
  state.perks = null;
  state.flags = null;
  state.inventory = null;
  state.memory = null;
  const { node, changed } = oswinIdle(state, rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Oswin the Trader');
  assert.equal(node.choices.length, 4);
  for (const choice of node.choices) assert.equal(typeof choice.reply, 'string');
});

test('totality: hostile getters never throw out of the module', () => {
  const hostile = {
    get quests() { throw new Error('quests'); },
    get perks() { throw new Error('perks'); },
    get flags() { throw new Error('flags'); },
    get inventory() { throw new Error('inventory'); },
    get memory() { throw new Error('memory'); }
  };
  const result = oswinIdle(hostile, rng());
  assert.equal(result.changed, true);
  assert.equal(result.node.speaker, 'Oswin the Trader');
  assert.equal(result.node.choices.length, 4);
});

test('a null rng is not an error and picks the first variant', () => {
  const { node } = oswinIdle(fresh(), null);
  assert.equal(node.text, oswinIdle(fresh(), () => 0).node.text);
  assert.equal(node.text, 'Everything worth having is worth haggling for. You know my prices.');
});

test('a throwing rng is caught and treated as the first variant', () => {
  const boom = () => { throw new Error('boom'); };
  const { node } = oswinIdle(fresh(), boom);
  assert.equal(node.text, oswinIdle(fresh(), () => 0).node.text);
});

test('a non-finite rng draw is caught and treated as the first variant', () => {
  const { node } = oswinIdle(fresh(), () => NaN);
  assert.equal(node.text, oswinIdle(fresh(), () => 0).node.text);
});

test('determinism: two calls with the same seed give byte-equal nodes', () => {
  const a = oswinIdle(fresh(), rng());
  const b = oswinIdle(fresh(), rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
});

test('both variants are reachable and differ on the generic line', () => {
  const generic = oswinIdle(fresh(), low).node.text;
  const other = oswinIdle(fresh(), high).node.text;
  assert.notEqual(generic, other);
  assert.ok(generic.length > 10 && other.length > 10);
});

test('the generic line never claims the debt, the favour or a lit lane', () => {
  const { node } = oswinIdle(fresh(), rng());
  assert.doesNotMatch(node.text, /debt|favour|lit lane|trading lane/i);
});

test('the debt owed is the live fact Oswin notices first', () => {
  const state = createInitialState();
  state.perks.oswin_debt = true;
  const { node } = oswinIdle(state, rng());
  assert.match(node.text, /debt|ledger|owed|promise/i);
});

test('a settled debt is not described as owed', () => {
  // settleDebtChoice clears the perk, so a paid debt must not be remarked on.
  const state = createInitialState();
  state.perks.oswin_debt = false;
  const { node } = oswinIdle(state, rng());
  assert.doesNotMatch(node.text, /my ledger still has your name|you owe me|owed/i);
});

test('the debt outranks the favour and the lit lane', () => {
  const state = createInitialState();
  state.perks.oswin_debt = true;
  state.perks.oswin_favour = true;
  state.flags.laneEverLit = true;
  const { node } = oswinIdle(state, rng());
  assert.match(node.text, /debt|ledger|owed|promise/i);
  assert.doesNotMatch(node.text, /I owe you|favour/i);
});

test('the favour owed is the second live fact Oswin notices', () => {
  const state = createInitialState();
  state.perks.oswin_favour = true;
  const { node } = oswinIdle(state, rng());
  assert.match(node.text, /I owe you|favour|settle/i);
});

test('a spent favour is not described as owed', () => {
  // redeemOswinFavour clears the perk, so a paid favour must not be remarked on.
  const state = createInitialState();
  state.perks.oswin_favour = false;
  const { node } = oswinIdle(state, rng());
  assert.doesNotMatch(node.text, /I owe you|favour|settle/i);
});

test('the lit lane opens only while the lane is lit, never on a bare quest row', () => {
  // The lane fact is the flag the night-order gate tests, so the idle line and
  // the offer never disagree about whether Oswin has work.
  for (const flags of [undefined, {}, { laneEverLit: false }, { laneLanternsLit: false }]) {
    const state = createInitialState();
    state.quests.lanterns = 'done';
    if (flags) state.flags = flags;
    const { node } = oswinIdle(state, rng());
    assert.doesNotMatch(node.text, /lit lane|trading lane|coin off every lamp/i, `flags ${JSON.stringify(flags)}`);
  }
});

test('the lit lane opens when either light flag is set', () => {
  for (const flags of [{ laneEverLit: true }, { laneLanternsLit: true }, { laneEverLit: true, laneLanternsLit: true }]) {
    const state = createInitialState();
    state.flags = flags;
    for (const text of [oswinIdle(state, low).node.text, oswinIdle(state, high).node.text]) {
      assert.match(text, /lit lane|trading lane|lamp|round/i);
    }
  }
});

test('the recall opens when nothing live is set and Oswin remembers', () => {
  const state = createInitialState();
  state.memory.oswin = { lastTopic: 'lane' };
  const { node } = oswinIdle(state, rng());
  assert.match(node.text, /You asked about the lane the other day/);
});

test('the recall names the remembered subject for each unsuppressed topic', () => {
  // The debt memory is suppressed when no debt is live: a stale debt memory
  // falls through to the generic line rather than being said twice in one
  // breath, so 'debt' is not in the recall list here.
  for (const [topic, label] of [['favour', 'the favour'], ['lane', 'the lane'], ['goods', 'the goods']]) {
    const state = createInitialState();
    state.memory.oswin = { lastTopic: topic };
    const { node } = oswinIdle(state, rng());
    assert.match(node.text, new RegExp(`You asked about ${label} the other day`));
  }
});

test('a stale debt memory falls through to the generic line', () => {
  const state = createInitialState();
  state.memory.oswin = { lastTopic: 'debt' };
  const { node } = oswinIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about the debt/);
  assert.match(node.text, /Everything worth having is worth haggling for/);
});

test('a live fact outranks a remembered topic', () => {
  const state = createInitialState();
  state.perks.oswin_favour = true;
  state.memory.oswin = { lastTopic: 'lane' };
  const { node } = oswinIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about/);
});

test('an inherited lastTopic key is not a remembered topic', () => {
  for (const topic of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const state = createInitialState();
    state.memory.oswin = { lastTopic: topic };
    const { node } = oswinIdle(state, rng());
    assert.doesNotMatch(node.text, /You asked about/);
    assert.doesNotMatch(node.text, /\[native code\]/);
  }
});

test('the debt reply reads the perk both ways', () => {
  const owed = createInitialState();
  owed.perks.oswin_debt = true;
  assert.match(choiceFor(oswinIdle(owed, rng()), 'debt').reply, /Four coins|promise|ledger/i);

  const settled = createInitialState();
  settled.perks.oswin_debt = false;
  assert.match(choiceFor(oswinIdle(settled, rng()), 'debt').reply, /Settled|column closes/i);
});

test('the favour reply reads the perk both ways', () => {
  const owed = createInitialState();
  owed.perks.oswin_favour = true;
  assert.match(choiceFor(oswinIdle(owed, rng()), 'favour').reply, /I owe you|price|afford/i);

  const spent = createInitialState();
  spent.perks.oswin_favour = false;
  assert.match(choiceFor(oswinIdle(spent, rng()), 'favour').reply, /Spent|second one/i);
});

test('the lane reply reads the light flags both ways', () => {
  const lit = createInitialState();
  lit.flags.laneEverLit = true;
  assert.match(choiceFor(oswinIdle(lit, rng()), 'lane').reply, /Lit tonight|counting every flame/i);

  const dark = createInitialState();
  assert.match(choiceFor(oswinIdle(dark, rng()), 'lane').reply, /Dark|light it|work for you/i);
});

test('the goods reply reads the rope in the pack', () => {
  const freshReply = choiceFor(oswinIdle(fresh(), rng()), 'goods').reply;
  assert.match(freshReply, /Rope, oil|stories/i);

  const bought = createInitialState();
  bought.inventory.push('rope');
  assert.match(choiceFor(oswinIdle(bought, rng()), 'goods').reply, /coil|holds/i);
});
