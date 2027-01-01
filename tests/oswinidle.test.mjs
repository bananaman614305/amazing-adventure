// Oswin's idle small-talk block. Pure, so no browser needed: the node is data
// and every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  oswinIdle, haldenReply, oswinOilTradeOpening, oswinOilCarriedOpening,
  oswinNightLitOpening, oswinNightDarkOpening, oswinWalkedOpening,
  oswinNightDoneOpening, oswinLanternDoneOpening,
  oswinSellOpening, oswinAlreadyOwnedReply, oswinBoughtReply, oswinCannotAffordReply
} from '../src/oswinidle.js';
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

const EXPECTED_LABELS = ['The debt', 'The favour', 'The lane', 'The toll', 'The guard', 'The night round', 'What do you sell?'];
const EXPECTED_TOPICS = ['debt', 'favour', 'lane', 'toll', 'halden', 'night', 'goods'];

test('the node has Oswin’s name, real text and exactly seven labelled choices', () => {
  const { node, changed } = oswinIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Oswin the Trader');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices));
  assert.equal(node.choices.length, 7);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('the seven choices ship the exact labels and topics in order', () => {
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
    assert.equal(result.node.choices.length, 7);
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
  assert.equal(node.choices.length, 7);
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
  assert.equal(result.node.choices.length, 7);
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
  // breath, so 'debt' is not in the recall list here. The guard subject is
  // always recallable: its reply reads the key quest, so no live state can
  // outrank it on the same node.
  for (const [topic, label] of [['favour', 'the favour'], ['lane', 'the lane'], ['toll', 'the toll'], ['goods', 'the goods'], ['halden', 'the guard'], ['night', 'the night round']]) {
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

test('round 268: the goods reply mentions the rope holding the lane bunting once hitched', () => {
  const hitched = createInitialState();
  hitched.flags.laneBuntingHitched = true;
  const reply = choiceFor(oswinIdle(hitched, rng()), 'goods').reply;
  assert.match(reply, /bunting/i);
  assert.match(reply, /lane/i);
  assert.doesNotMatch(reply, /Nothing you need tonight/i);

  // The flag outranks a rope still in the pack (a hand-edited save carrying both).
  const both = createInitialState();
  both.inventory.push('rope');
  both.flags.laneBuntingHitched = true;
  assert.equal(choiceFor(oswinIdle(both, rng()), 'goods').reply, reply);

  // Strict read: only a true boolean counts; other shapes keep the old replies.
  const bought = createInitialState();
  bought.inventory.push('rope');
  for (const value of [false, undefined, null, 1, 'yes', 'true']) {
    const s = createInitialState();
    s.flags.laneBuntingHitched = value;
    assert.equal(choiceFor(oswinIdle(s, rng()), 'goods').reply,
      choiceFor(oswinIdle(fresh(), rng()), 'goods').reply, `flag ${JSON.stringify(value)} is not a hitch`);
    const withRope = createInitialState();
    withRope.inventory.push('rope');
    withRope.flags.laneBuntingHitched = value;
    assert.equal(choiceFor(oswinIdle(withRope, rng()), 'goods').reply,
      choiceFor(oswinIdle(bought, rng()), 'goods').reply, `flag ${JSON.stringify(value)} with rope keeps the coil reply`);
  }

  // A hostile flags getter falls back to the rope/empty replies without throwing.
  const hostile = createInitialState();
  Object.defineProperty(hostile, 'flags', { get() { throw new Error('boom'); } });
  let node;
  assert.doesNotThrow(() => { node = oswinIdle(hostile, rng()); });
  assert.equal(choiceFor(node, 'goods').reply, choiceFor(oswinIdle(fresh(), rng()), 'goods').reply);
});

// --- The guard answer (round 210): Oswin's Halden line reads the key quest --
//
// The standing "Ask about Halden." line used to guess the key quest and always
// guess wrong; it now delegates to haldenReply, which reads the same quest
// table Halden's own idle block reads. The 'none'/'started' line keeps the
// words Oswin has always used, so a fresh game hears the trader he has always
// been.

test('the guard answer reads the key quest in all its states', () => {
  const fresh = createInitialState();
  assert.match(haldenReply(fresh), /Lost his gate key/i, 'no quest: the old lost-key line');

  const started = createInitialState();
  started.quests['key'] = 'started';
  assert.match(haldenReply(started), /Lost his gate key/i, 'quest started: still the lost-key line');

  const carried = createInitialState();
  carried.quests['key'] = 'found';
  assert.match(haldenReply(carried), /one pocket lighter/i, 'quest found: the player carries it');

  const done = createInitialState();
  done.quests['key'] = 'done';
  assert.match(haldenReply(done), /gate is open/i, 'quest done: the gate stands open');
});

test('the guard answer is total: null, empty and hostile states', () => {
  assert.match(haldenReply(null), /Lost his gate key/i, 'null state is not a throw');
  assert.match(haldenReply({}), /Lost his gate key/i, 'an empty object is no quest');
  const hostile = { get quests() { throw new Error('quests'); } };
  assert.match(haldenReply(hostile), /Lost his gate key/i, 'a hostile quests table reads as no quest');
});

test('the guard answer never prints NaN, undefined or null', () => {
  for (const state of [null, {}, { quests: null }, { quests: { key: NaN } }, { quests: { key: 'done' } }]) {
    const reply = haldenReply(state);
    assert.equal(typeof reply, 'string');
    assert.ok(!/NaN|undefined|null/.test(reply), `state ${JSON.stringify(state)} stays clean: ${reply}`);
  }
});

test('the idle block ships the guard choice with the key-reading reply', () => {
  const { node } = oswinIdle(fresh(), rng());
  const guard = node.choices.find((c) => c.topic === 'halden');
  assert.ok(guard, 'the guard choice exists');
  assert.equal(guard.label, 'The guard');
  assert.match(guard.reply, /Lost his gate key/i, 'the idle reply matches haldenReply on a fresh game');
});

// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Oswin opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = oswinIdle(state, rng(), phase).node.text;
    assert.notEqual(text, oswinIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
});

test('at day or with no phase, Oswin keeps the generic default line', () => {
  const state = fresh();
  assert.doesNotMatch(oswinIdle(state, rng(), 'day').node.text, /lantern/i);
  assert.equal(oswinIdle(state, rng(), undefined).node.text, oswinIdle(state, rng()).node.text);
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => oswinIdle(state, rng(), junk));
    assert.doesNotMatch(oswinIdle(state, rng(), junk).node.text, /lantern/i);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const owed = fresh();
  owed.perks.oswin_debt = true;
  assert.notEqual(oswinIdle(owed, rng(), 'dusk').node.text, oswinIdle(fresh(), rng(), 'dusk').node.text,
    'the debt outranks the dusk light');
  const recalled = fresh();
  recalled.memory.oswin = { lastTopic: 'lane' };
  assert.match(oswinIdle(recalled, rng(), 'dusk').node.text, /You asked about the lane/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = oswinIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// --- The night round answer (round 227) ------------------------------------
//
// Oswin hands out the night order and pays for it; the idle block had no
// question about it. The reply reads the nightlight quest row and the lane's
// lit flags, and is only allowed to call the round paid at 'done'.

test('the night round reply reads the nightlight quest in every state', () => {
  const dark = createInitialState();
  assert.match(choiceFor(oswinIdle(dark, rng()), 'night').reply, /No night round yet|Light the lane first/i);

  const lit = createInitialState();
  lit.flags.laneEverLit = true;
  assert.match(choiceFor(oswinIdle(lit, rng()), 'night').reply, /there for the asking|worth the oil/i,
    'a lit lane with no order yet is the standing offer');

  const started = createInitialState();
  started.quests.nightlight = 'started';
  const startedReply = choiceFor(oswinIdle(started, rng()), 'night').reply;
  assert.match(startedReply, /unpaid|Walk the lane lanterns/i);
  assert.doesNotMatch(startedReply, /walked and paid|burn on my oil|settle up/i, 'started is never described as paid');

  const walked = createInitialState();
  walked.quests.nightlight = 'walked';
  const walkedReply = choiceFor(oswinIdle(walked, rng()), 'night').reply;
  assert.match(walkedReply, /owe you|settle up/i);
  assert.doesNotMatch(walkedReply, /burn on my oil/i, 'walked is still unpaid');

  const done = createInitialState();
  done.quests.nightlight = 'done';
  assert.match(choiceFor(oswinIdle(done, rng()), 'night').reply, /walked and paid|burns on my oil/i);
});

test('the night round reply is total: malformed quests read as none, never throw', () => {
  const noQuests = createInitialState();
  noQuests.quests = null;
  assert.match(choiceFor(oswinIdle(noQuests, rng()), 'night').reply, /No night round yet/i);

  const junk = createInitialState();
  junk.quests.nightlight = 42;
  assert.match(choiceFor(oswinIdle(junk, rng()), 'night').reply, /No night round yet/i);

  const hostile = {
    get quests() { throw new Error('quests'); },
    get flags() { throw new Error('flags'); }
  };
  assert.equal(typeof choiceFor(oswinIdle(hostile, rng()), 'night').reply, 'string');
});

test('a remembered night topic recalls the night round by name', () => {
  const state = createInitialState();
  state.memory.oswin = { lastTopic: 'night' };
  const { node } = oswinIdle(state, rng());
  assert.match(node.text, /You asked about the night round the other day/);
});

// --- The toll answer (round 232) -------------------------------------------
//
// The gate toll is raised by Halden and collected from Oswin's own stall, and
// until now the trader's idle block said nothing about it. The reply reads the
// toll quest row in the same settled-branch-first order Halden's toll reply
// uses, because finishToll collapses the row to 'done' and keeps the branch in
// state.outcomes.toll.

test('the toll reply reads the toll quest in every state', () => {
  const fresh = createInitialState();
  const freshReply = choiceFor(oswinIdle(fresh, rng()), 'toll').reply;
  assert.match(freshReply, /gate toll|Halden keeps that count/i);
  assert.doesNotMatch(freshReply, /paid at last|waived/i, 'a fresh game is not settled');

  const started = createInitialState();
  started.quests.toll = 'started';
  const startedReply = choiceFor(oswinIdle(started, rng()), 'toll').reply;
  assert.match(startedReply, /Halden has put the toll in your hands|three weeks/i);
  assert.doesNotMatch(startedReply, /Paid at last|Waived/i, 'started is not settled');

  const collected = createInitialState();
  collected.quests.toll = 'collected';
  assert.match(choiceFor(oswinIdle(collected, rng()), 'toll').reply, /Paid at last|column with the Watch is closed/i);

  const waived = createInitialState();
  waived.quests.toll = 'waived';
  assert.match(choiceFor(oswinIdle(waived, rng()), 'toll').reply, /Waived|owe you a favour/i);

  // finishToll collapses the row to 'done' and records the branch in outcomes.
  const paid = createInitialState();
  paid.quests.toll = 'done';
  paid.outcomes = { toll: 'collected' };
  assert.match(choiceFor(oswinIdle(paid, rng()), 'toll').reply, /Paid at last|column with the Watch is closed/i);

  const let_ = createInitialState();
  let_.quests.toll = 'done';
  let_.outcomes = { toll: 'waived' };
  assert.match(choiceFor(oswinIdle(let_, rng()), 'toll').reply, /Waived|owe you a favour/i);

  // A done row with no recorded outcome must not be described as settled.
  const ambiguous = createInitialState();
  ambiguous.quests.toll = 'done';
  const ambiguousReply = choiceFor(oswinIdle(ambiguous, rng()), 'toll').reply;
  assert.match(ambiguousReply, /gate toll|Halden keeps that count/i);
  assert.doesNotMatch(ambiguousReply, /Paid at last|Waived/i);
});

test('the toll reply is total: malformed quest and outcome tables read as unpaid', () => {
  const noQuests = createInitialState();
  noQuests.quests = null;
  assert.match(choiceFor(oswinIdle(noQuests, rng()), 'toll').reply, /gate toll|Halden keeps that count/i);

  const junk = createInitialState();
  junk.quests.toll = 42;
  assert.match(choiceFor(oswinIdle(junk, rng()), 'toll').reply, /gate toll|Halden keeps that count/i);

  const junkOutcome = createInitialState();
  junkOutcome.quests.toll = 'done';
  junkOutcome.outcomes = { toll: 'teleported' };
  assert.match(choiceFor(oswinIdle(junkOutcome, rng()), 'toll').reply, /gate toll|Halden keeps that count/i);

  const hostile = {
    get quests() { throw new Error('quests'); },
    get outcomes() { throw new Error('outcomes'); }
  };
  const reply = choiceFor(oswinIdle(hostile, rng()), 'toll').reply;
  assert.equal(typeof reply, 'string');
  assert.ok(!/NaN|undefined|null/.test(reply));
});

test('a remembered toll topic recalls the toll by name', () => {
  const state = createInitialState();
  state.memory.oswin = { lastTopic: 'toll' };
  const { node } = oswinIdle(state, rng());
  assert.match(node.text, /You asked about the toll the other day/);
});

// Round 275: the six hand-built Oswin openings moved out of dialogue.js into
// pure banks. Each export is checked for its original first variant, its
// alternate variant being reachable, determinism, the bad-rng fallback and
// totality on junk state.
const OSWIN_OPENINGS = [
  ['oswinOilTradeOpening', oswinOilTradeOpening, 'Lantern oil? The good stuff. Four coins — or a promise I can call in later.', /Four coins/],
  ['oswinOilCarriedOpening', oswinOilCarriedOpening, 'The oil is yours to carry. You are paying for it one way or another.', /carry/],
  ['oswinNightLitOpening', oswinNightLitOpening, 'Oswin nods at the lit lane. “Go on then — the post is at the far end. Light them and the round is yours to finish.”', /post/],
  ['oswinNightDarkOpening', oswinNightDarkOpening, '“Dawn put your lanterns out. The night order stands — walk the round again after sundown.”', /Dawn/],
  ['oswinWalkedOpening', oswinWalkedOpening, '“You walked the round and the lane is lit. A deal is a deal.”', /walked the round/],
  ['oswinNightDoneOpening', oswinNightDoneOpening, 'The night trade is good this week. You made it good.', /night trade/]
];

test('the six Oswin openings: original first variant, alternate reachable, two draws differ', () => {
  const state = fresh();
  for (const [name, fn, first, pattern] of OSWIN_OPENINGS) {
    assert.equal(fn(state, low), first, `${name} first variant is the original line`);
    assert.match(fn(state, low), pattern, `${name} first variant matches its contract`);
    const highText = fn(state, high);
    assert.notEqual(highText, first, `${name} has a second variant reachable by rng`);
    assert.match(highText, pattern, `${name} second variant matches its contract`);
  }
});

test('the six Oswin openings are deterministic and fall back to the middle on a bad rng', () => {
  for (const [name, fn, first] of OSWIN_OPENINGS) {
    const a = fn(fresh(), rng());
    const b = fn(fresh(), rng());
    assert.equal(a, b, `${name} is deterministic for one seed`);
    assert.equal(fn(fresh(), middle), fn(fresh(), high), `${name} bad rng reads the middle variant`);
    assert.notEqual(fn(fresh(), middle), first, `${name} bad rng is not the first variant`);
  }
});

test('the six Oswin openings are total on null, junk and hostile state', () => {
  const hostile = { get perks() { throw new Error('perks'); }, get flags() { throw new Error('flags'); } };
  for (const [name, fn] of OSWIN_OPENINGS) {
    for (const bad of [null, undefined, 7, {}, [], hostile]) {
      const text = fn(bad, null);
      assert.equal(typeof text, 'string', `${name} returns a string on junk state`);
      assert.ok(text.length > 5 && !/NaN|undefined/.test(text), `${name} junk text is clean: ${text}`);
    }
  }
});

test('the oil trade opening: the debt arm says "another promise", the no-debt arm never does', () => {
  const plain = fresh();
  for (const r of [low, middle, high]) {
    assert.match(oswinOilTradeOpening(plain, r), /Four coins/);
    assert.doesNotMatch(oswinOilTradeOpening(plain, r), /another promise/);
  }
  const debt = fresh();
  debt.perks.oswin_debt = true;
  assert.equal(oswinOilTradeOpening(debt, low), 'Lantern oil? The good stuff. Four coins, or another promise.');
  for (const r of [low, middle, high]) assert.match(oswinOilTradeOpening(debt, r), /another promise/);
});

test('the lantern-done pair: paid in full without the debt, the ledger line with it', () => {
  const paid = fresh();
  for (const r of [low, middle, high]) {
    const t = oswinLanternDoneOpening(paid, r);
    assert.ok(t.startsWith('Paid in full.'), 'paid arm starts Paid in full: ' + t);
    assert.doesNotMatch(t, /ledger still has your name/);
  }
  const debt = fresh();
  debt.perks.oswin_debt = true;
  for (const r of [low, middle, high]) {
    const t = oswinLanternDoneOpening(debt, r);
    assert.ok(t.startsWith('There you are. My ledger still has your name in it.'), 'debt arm: ' + t);
    assert.doesNotMatch(t, /Paid in full/);
  }
  assert.notEqual(oswinLanternDoneOpening(paid, low), oswinLanternDoneOpening(paid, high));
});


test('the sell node banks: original first variant, alternate reachable, two draws differ', () => {
  const low = () => 0.1;
  const high = () => 0.9;
  // Exact originals from dialogue.js before round 276.
  assert.equal(oswinSellOpening(low), 'Oil, rope, old keys, other people’s stories. The stories sell best. The rope is three coins — real rope, not a promise.');
  assert.equal(oswinAlreadyOwnedReply(low), 'Oswin taps the coil. “You already bought that one. I am not a chandler with a back room.”');
  assert.equal(oswinBoughtReply(3, low), 'Oswin cuts a length and coils it. “3 coins, and it is yours. No refunds, no returns, no stories.”');
  assert.equal(oswinCannotAffordReply(low), 'Oswin shakes his head. “Coins first. Stories are free, rope is not.”');

  for (const fn of [oswinSellOpening, oswinAlreadyOwnedReply, oswinCannotAffordReply]) {
    const a = fn(low);
    const b = fn(high);
    assert.notEqual(a, b, 'the alternate is reachable');
    assert.equal(typeof fn(), 'string');
    assert.equal(fn(), a, 'a missing rng reads variant zero');
  }
  assert.notEqual(oswinBoughtReply(3, low), oswinBoughtReply(3, high));

  // Contracts every variant keeps: phrases the dialogue tests match on.
  for (const r of [low, high, () => 0.5]) {
    assert.match(oswinSellOpening(r), /^Oil, rope, old keys, other people’s stories\./);
    assert.match(oswinSellOpening(r), /The rope is three coins — real rope, not a promise\.$/);
    assert.match(oswinAlreadyOwnedReply(r), /“You already bought that one\./);
    assert.match(oswinBoughtReply(3, r), /^Oswin cuts a length and coils it\. “3 coins, and it is yours/);
    assert.match(oswinBoughtReply(3, r), /No refunds, no returns, no stories/);
    assert.match(oswinCannotAffordReply(r), /^Oswin shakes his head\. “Coins first/);
    assert.match(oswinCannotAffordReply(r), /rope is not\./);
  }
  assert.match(oswinBoughtReply(5, low), /“5 coins, and it is yours\. No refunds/);
  assert.match(oswinBoughtReply(5, high), /“5 coins, and it is yours/);
  assert.doesNotMatch(oswinBoughtReply(5, high), /3 coins/);
});

test('sell reply rng: deterministic, middle on a bad draw, total on hostile rng', () => {
  const low = () => 0.1;
  const high = () => 0.9;
  const middle = () => 0.5;
  for (const fn of [
    (r) => oswinSellOpening(r), (r) => oswinAlreadyOwnedReply(r),
    (r) => oswinBoughtReply(3, r), (r) => oswinCannotAffordReply(r)
  ]) {
    assert.equal(fn(low), fn(low), 'deterministic');
    assert.equal(fn(middle), fn(high), 'a 0.5 draw lands on the second variant of a two-entry bank');
    assert.notEqual(fn(middle), fn(low));
    const throwing = () => { throw new Error('bad rng'); };
    for (const rng of [throwing, () => NaN, () => -1, () => Infinity]) {
      assert.equal(fn(rng), fn(low), 'hostile rng falls back to variant zero');
    }
  }
});

test('the sell-node exports are total on junk arguments; a bad price never reads NaN', () => {
  for (const rng of [undefined, null, 0, 'x', {}, () => 0.9]) {
    assert.equal(typeof oswinSellOpening(rng), 'string');
    assert.equal(typeof oswinAlreadyOwnedReply(rng), 'string');
    assert.equal(typeof oswinCannotAffordReply(rng), 'string');
    assert.equal(typeof oswinBoughtReply(3, rng), 'string');
  }
  for (const price of [undefined, null, NaN, Infinity, -Infinity, 'three', {}, () => 1]) {
    for (const rng of [() => 0.1, () => 0.9]) {
      const t = oswinBoughtReply(price, rng);
      assert.equal(typeof t, 'string');
      assert.doesNotMatch(t, /NaN|undefined|Infinity/, 'bad price ' + String(price) + ': ' + t);
      assert.match(t, /“\d+ coins, and it is yours/);
    }
  }
  assert.match(oswinBoughtReply(undefined, () => 0.1), /“3 coins, and it is yours\. No refunds/);
  assert.equal(oswinBoughtReply(undefined, () => 0.1), oswinBoughtReply(3, () => 0.1));
});

// Round 280: the last Oswin literals moved onto banks. First variant is the
// original line verbatim (so existing browser checks keep holding); second is
// an alternate with the same facts.
import {
  oswinWherePostReply, oswinOilPitchReply, oswinNightOfferOpening,
  oswinNightOfferReply, oswinNightAgainReply, oswinNightSettledReply,
  oswinNightNotYetReply
} from '../src/oswinidle.js';

const ROUND280_BANKS = [
  ['oswinWherePostReply', oswinWherePostReply,
    'Far end of the lane, past the barrels. You cannot miss it.',
    'Down at the far end of the lane, beyond the barrels. You cannot miss it.'],
  ['oswinOilPitchReply', oswinOilPitchReply,
    'Always. Bring Mara’s name and I will even be polite about the price.',
    'Always. Bring Mara’s name and I will even be civil about the price.'],
  ['oswinNightOfferOpening', oswinNightOfferOpening,
    'Oswin looks past you at the glowing lane and smiles. “There it is. A lit lane is a trading lane. I have work for someone who can keep it lit.”',
    'Oswin looks past you at the glowing lane and smiles. “There it is. A lit lane is a trading lane, and I have work for someone who can keep it burning.”'],
  ['oswinNightOfferReply', oswinNightOfferReply,
    '“Walk my lamp round after sundown. Light the lane lanterns, then come back and tell me it is done. Six coins, and the Market remembers.”',
    '“Walk my lamps round after sundown. Light the lane lanterns, then come back and tell me it is done. Six coins, and the Market remembers.”'],
  ['oswinNightAgainReply', oswinNightAgainReply,
    '“Now that the lane is lit, yes. Come back when you want the night round.”',
    '“Now that the lane is lit, yes. Come back whenever you want the night round.”'],
  ['oswinNightSettledReply', oswinNightSettledReply,
    'Oswin counts six coins onto the counter. “Same time tomorrow, and the lane stays lit.”',
    'Oswin counts six coins onto the counter. “Same time tomorrow, and the lane stays lit. That is the bargain.”'],
  ['oswinNightNotYetReply', oswinNightNotYetReply,
    'Oswin taps his chit. “Not yet. Walk the round first, then we settle.”',
    'Oswin taps his chit. “Not yet. Walk the round first — then we settle.”']
];

test('round 280 Oswin banks: original first variant, exact alternate at high draw', () => {
  for (const [name, fn, first, second] of ROUND280_BANKS) {
    assert.equal(fn(low), first, `${name} first variant is the original line`);
    assert.equal(fn(high), second, `${name} second variant is the pinned alternate`);
    assert.notEqual(fn(low), fn(high), `${name} variants differ`);
  }
});

test('round 280 Oswin banks: hostile rng yields a non-empty string, determinism holds', () => {
  const throwing = () => { throw new Error('bad rng'); };
  for (const [name, fn] of ROUND280_BANKS) {
    for (const bad of [throwing, () => NaN, null, undefined, 0, 'x']) {
      const text = fn(bad);
      assert.equal(typeof text, 'string', `${name} hostile rng ${String(bad)}`);
      assert.ok(text.length > 5 && !/NaN|undefined/.test(text), `${name} clean text: ${text}`);
    }
    assert.equal(fn(rng()), fn(rng()), `${name} deterministic for one seed`);
    assert.equal(fn(middle), fn(high), `${name} a 0.5 draw lands on the second variant`);
  }
});

import { oswinRefusalFlavour } from '../src/oswinidle.js';
test('round 282 Oswin refusal flavour: original first, alternate at high draw, total on hostile rng', () => {
  assert.equal(oswinRefusalFlavour(() => 0.1), 'Oswin looks up, recognises you, and goes back to folding cloth. “I have nothing for you.”');
  assert.equal(oswinRefusalFlavour(() => 0.9), 'Oswin glances up, knows your face, and turns back to his folded cloth. “I have nothing for you.”');
  for (const rng of [() => { throw new Error('bad'); }, () => NaN, null, undefined, 0, 'x']) {
    const text = oswinRefusalFlavour(rng);
    assert.equal(typeof text, 'string');
    assert.ok(text.length > 10 && !/NaN|undefined/.test(text));
  }
  assert.equal(oswinRefusalFlavour(rng()), oswinRefusalFlavour(rng()));
});
