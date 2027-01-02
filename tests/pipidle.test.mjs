// Pip's idle small-talk block. Pure, so no browser needed: the node is data and
// every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import { pipIdle } from '../src/pipidle.js';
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

/** The first choice with a given topic, so tests read one reply by name. */
const choiceFor = (result, topic) => result.node.choices.find((c) => c.topic === topic);

const EXPECTED_LABELS = [
  'Do you still have my ribbon?',
  'What do you see from the wall?',
  'What is beyond the gate?',
  'Does Oswin ever pay you for messages?',
  'What do you do around here?'
];
const EXPECTED_TOPICS = ['ribbon', 'wall', 'gate', 'trader', 'aroundHere'];

test('the node has Pip’s name, real text and exactly five labelled choices', () => {
  const { node, changed } = pipIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Pip');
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
  const { node } = pipIdle(fresh(), rng());
  assert.deepEqual(node.choices.map((c) => c.label), EXPECTED_LABELS);
  assert.deepEqual(node.choices.map((c) => c.topic), EXPECTED_TOPICS);
});

test('every choice carries a unique, non-empty memory topic', () => {
  const { node } = pipIdle(fresh(), rng());
  const topics = new Set();
  for (const choice of node.choices) {
    assert.equal(typeof choice.topic, 'string', 'topic is a string');
    assert.ok(choice.topic.length > 0, 'topic is non-empty');
    assert.ok(!topics.has(choice.topic), `topic ${choice.topic} is unique`);
    topics.add(choice.topic);
  }
  assert.equal(topics.size, 5);
});

test('determinism: two identical runs produce a JSON-identical node', () => {
  const state = fresh();
  state.inventory.push('pip_ribbon');
  const a = pipIdle(state, rng());
  const b = pipIdle(state, rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
  assert.equal(a.changed, b.changed);
  // A different seed is allowed to choose a different variant, but must still be
  // stable for its own seed.
  const c = pipIdle(state, mulberry32(1));
  const d = pipIdle(state, mulberry32(1));
  assert.equal(JSON.stringify(c.node), JSON.stringify(d.node));
});

test('the ribbon in the pack is remarked on, across seeds 0-3', () => {
  const held = fresh();
  held.inventory.push('pip_ribbon');
  const withRibbon = pipIdle(held, rng()).node.text;
  const without = pipIdle(fresh(), rng()).node.text;
  assert.match(withRibbon, /ribbon/i);
  assert.notEqual(withRibbon, without);
  for (const seed of [0, 1, 2, 3]) {
    assert.match(pipIdle(held, mulberry32(seed)).node.text, /ribbon/i,
      `seed ${seed} keeps the ribbon line`);
  }
});

test('cheer done opens on the watched lanterns, across seeds 0-3', () => {
  const watched = fresh();
  watched.quests.cheer = 'done';
  const text = pipIdle(watched, rng()).node.text;
  assert.match(text, /lantern|wall|watched/i);
  assert.notEqual(text, pipIdle(fresh(), rng()).node.text);
  for (const seed of [0, 1, 2, 3]) {
    assert.match(pipIdle(watched, mulberry32(seed)).node.text, /lantern|wall|watched/i,
      `seed ${seed} keeps the watched line`);
  }
});

test('the key done opens on the open gate, across seeds 0-3', () => {
  const open = fresh();
  open.quests.key = 'done';
  const text = pipIdle(open, rng()).node.text;
  assert.match(text, /gate/i);
  assert.notEqual(text, pipIdle(fresh(), rng()).node.text);
  for (const seed of [0, 1, 2, 3]) {
    assert.match(pipIdle(open, mulberry32(seed)).node.text, /gate/i,
      `seed ${seed} keeps the gate line`);
  }
});

test('the ribbon opening outranks the watched and gate openings', () => {
  const state = fresh();
  state.quests.cheer = 'done';
  state.quests.key = 'done';
  state.inventory.push('pip_ribbon');
  assert.match(pipIdle(state, rng()).node.text, /ribbon/i,
    'the pack is the first thing Pip notices');
});

test('the ribbon answer reads whether the keepsake is still held', () => {
  const held = fresh();
  held.inventory.push('pip_ribbon');
  const heldReply = choiceFor(pipIdle(held, rng()), 'ribbon').reply;
  const spentReply = choiceFor(pipIdle(fresh(), rng()), 'ribbon').reply;
  assert.notEqual(heldReply, spentReply, 'the answer changes with possession');
  assert.match(heldReply, /have it on you|green/i);
  assert.match(spentReply, /gave it away|drawer/i);
});

test('the wall answer reads cheer done and laneEverLit across all four states', () => {
  const replies = new Set();
  for (const [cheer, lit] of [
    ['done', true], ['done', false], ['none', true], ['none', false]
  ]) {
    const state = fresh();
    state.quests.cheer = cheer;
    state.flags.laneEverLit = lit;
    const reply = choiceFor(pipIdle(state, rng()), 'wall').reply;
    assert.equal(typeof reply, 'string');
    replies.add(reply);
  }
  assert.equal(replies.size, 4, 'each combination of cheer and laneEverLit is distinct');

  // The two facts are individually observable, not just the combined string.
  const watchedLit = fresh();
  watchedLit.quests.cheer = 'done';
  watchedLit.flags.laneEverLit = true;
  assert.match(choiceFor(pipIdle(watchedLit, rng()), 'wall').reply, /lane kept its light/i);

  const unwatchedDark = fresh();
  assert.match(choiceFor(pipIdle(unwatchedDark, rng()), 'wall').reply, /waiting to be lit/i);
});

test('the aroundHere answer reads cheer done and quests.key done across all four states', () => {
  const replies = new Set();
  for (const [cheer, key] of [
    ['none', 'none'], ['done', 'none'], ['none', 'done'], ['done', 'done']
  ]) {
    const state = fresh();
    state.quests.cheer = cheer;
    state.quests.key = key;
    const reply = choiceFor(pipIdle(state, rng()), 'aroundHere').reply;
    assert.equal(typeof reply, 'string');
    replies.add(reply);
  }
  assert.equal(replies.size, 4, 'each combination of cheer and key is distinct');

  // The watched lantern is never claimed for a player who has not gone up.
  const seen = fresh();
  seen.quests.cheer = 'done';
  assert.match(choiceFor(pipIdle(seen, rng()), 'aroundHere').reply, /went up and saw them/i);

  // The open gate is never claimed while the key errand is still running.
  const open = fresh();
  open.quests.key = 'done';
  assert.match(choiceFor(pipIdle(open, rng()), 'aroundHere').reply, /stands open/i);
});

test('the gate answer reads quests.key done', () => {
  const open = fresh();
  open.quests.key = 'done';
  const openReply = choiceFor(pipIdle(open, rng()), 'gate').reply;
  const lockedReply = choiceFor(pipIdle(fresh(), rng()), 'gate').reply;
  assert.notEqual(openReply, lockedReply);
  assert.match(openReply, /Open\.|nobody asks why/i);
  assert.match(lockedReply, /locked|serious guard/i);
});

test('the gate answer follows the key errand through all four states', () => {
  const replyFor = (status) => {
    const state = fresh();
    if (status) state.quests.key = status;
    return choiceFor(pipIdle(state, rng()), 'gate').reply;
  };
  const none = replyFor(null);
  const started = replyFor('started');
  const found = replyFor('found');
  const done = replyFor('done');
  const replies = new Set([none, started, found, done]);
  assert.equal(replies.size, 4, 'each key row state gets its own gate line');

  // Fresh: the lock is real and Pip repeats Halden's non-answer, never a location.
  assert.match(none, /locked/i);
  assert.match(none, /will not say where/i);
  assert.doesNotMatch(none, /crates|grass/i, 'the fresh line names no hiding place');

  // Started: Halden has told the player where he dropped it, so Pip knows too.
  assert.match(started, /still locked/i);
  assert.match(started, /crates/i);
  assert.match(started, /south-east/i);
  assert.doesNotMatch(started, /will not say where/i, 'the started line never repeats the non-answer');

  // Found: the key is off the grass, on its way back to Halden; Pip never claims
  // the player is carrying it and never says the gate is open yet.
  assert.match(found, /still locked/i);
  assert.match(found, /grass/i);
  assert.match(found, /Halden/);
  assert.doesNotMatch(found, /pack|pocket|carry|carrying/i, 'the found line never claims the pack');
  assert.doesNotMatch(found, /stand[s]? open|^Open/i, 'the found line never claims the gate stands open');

  // Done: the original open line.
  assert.match(done, /^Open\./);
  assert.match(done, /nobody asks why/i);
});

test('the gate answer is total on junk and throwing quest tables', () => {
  const fallback = choiceFor(pipIdle(fresh(), rng()), 'gate').reply;
  const junk = [
    { quests: { key: 'exploded' } },
    { quests: { key: 7 } },
    { quests: { key: {} } },
    { quests: { key: 'DONE' } },
    { quests: 'garbage' },
    { quests: null },
    { quests: [] }
  ];
  for (const partial of junk) {
    const state = { ...fresh(), ...partial };
    let result;
    assert.doesNotThrow(() => { result = pipIdle(state, rng()); });
    const reply = choiceFor(result, 'gate').reply;
    assert.equal(typeof reply, 'string');
    assert.equal(reply, fallback, `junk key row reads as fresh: ${JSON.stringify(partial)}`);
    assert.ok(!/NaN|undefined|null/.test(reply));
  }
  const throwing = fresh();
  Object.defineProperty(throwing, 'quests', {
    get() { throw new Error('hostile quests'); }
  });
  let result;
  assert.doesNotThrow(() => { result = pipIdle(throwing, rng()); });
  assert.equal(choiceFor(result, 'gate').reply, fallback, 'a throwing quests getter falls back to fresh');
});

test('the trader answer reads oswin_debt and oswin_favour', () => {
  const replies = new Set();
  for (const [debt, favour] of [
    [true, true], [true, false], [false, true], [false, false]
  ]) {
    const state = fresh();
    state.perks.oswin_debt = debt;
    state.perks.oswin_favour = favour;
    const reply = choiceFor(pipIdle(state, rng()), 'trader').reply;
    assert.equal(typeof reply, 'string');
    replies.add(reply);
  }
  assert.equal(replies.size, 4, 'each combination of debt and favour is distinct');

  const owed = fresh();
  owed.perks.oswin_debt = true;
  assert.match(choiceFor(pipIdle(owed, rng()), 'trader').reply, /promise of yours/i);

  const favoured = fresh();
  favoured.perks.oswin_favour = true;
  assert.match(choiceFor(pipIdle(favoured, rng()), 'trader').reply, /favour he owes/i);
});

test('Pip remembers the idle topic you asked about last', () => {
  // The survey's core gap: Pip read no remembered field. A save whose memory
  // names the topic must change what Pip opens with, so the recall is observable.
  for (const [topic, pattern] of [
    ['ribbon', /You asked about my ribbon/i],
    ['wall', /You asked what I see from the wall/i],
    ['gate', /You asked what is beyond the gate/i],
    ['trader', /You asked whether Oswin pays me/i],
    ['aroundHere', /You asked what I do around here/i]
  ]) {
    const state = fresh();
    state.memory.pip = { talks: 1, lastTopic: topic, opinion: 0 };
    const recalled = pipIdle(state, rng()).node.text;
    const plain = pipIdle(fresh(), rng()).node.text;
    assert.notEqual(recalled, plain, `the ${topic} recall changes the opening`);
    assert.match(recalled, pattern);
  }
  // The choices are still offered, so the player can ask again or ask something new.
  assert.equal(pipIdle(fresh(), rng()).node.choices.length, 5);
});

test('a returning player gets a "back again" greeting, and a recall still outranks it', () => {
  // Talking to Pip writes memory.pip.talks, so a met player is a live fact even
  // when no item or finished quest is. Without this, the recall was the only
  // thing that could differ on a return visit, and a plain repeat visit said the
  // exact first-meeting line again.
  const met = fresh();
  met.memory.pip = { talks: 2, lastTopic: null, opinion: 0 };
  const back = pipIdle(met, rng()).node.text;
  assert.notEqual(back, pipIdle(fresh(), rng()).node.text,
    'a met player does not get the first-meeting line');
  assert.match(back, /back again|You again|come back/i);

  // The greeting is a default, not a live opening: a remembered topic still wins.
  const recall = fresh();
  recall.memory.pip = { talks: 2, lastTopic: 'trader', opinion: 0 };
  assert.match(pipIdle(recall, rng()).node.text, /You asked whether Oswin pays me/);
});

test('the recall is suppressed when the live opening is already that topic', () => {
  // A held ribbon makes Pip open on the ribbon; a remembered ribbon topic must not
  // then repeat it, or Pip would say the same thing twice in one breath.
  const ribbon = fresh();
  ribbon.inventory.push('pip_ribbon');
  ribbon.memory.pip = { talks: 1, lastTopic: 'ribbon', opinion: 0 };
  const text = pipIdle(ribbon, rng()).node.text;
  assert.doesNotMatch(text, /You asked about my ribbon/,
    'the live line stands in for the recall');
  assert.match(text, /ribbon/i);

  // The watched opening is about the wall, so a remembered wall topic is
  // suppressed under cheer done too.
  const watched = fresh();
  watched.quests.cheer = 'done';
  watched.memory.pip = { talks: 1, lastTopic: 'wall', opinion: 0 };
  assert.doesNotMatch(pipIdle(watched, rng()).node.text, /You asked what I see from the wall/);

  // A different remembered topic is not suppressed.
  const gate = fresh();
  gate.quests.cheer = 'done';
  gate.memory.pip = { talks: 1, lastTopic: 'gate', opinion: 0 };
  assert.match(pipIdle(gate, rng()).node.text, /You asked what is beyond the gate/);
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
    { quests: null, perks: null, flags: null, inventory: null, memory: null },
    { quests: [], perks: [], flags: [], inventory: 'not-an-array', memory: [] },
    { inventory: [null, 7, 'pip_ribbon'], perks: { oswin_debt: 'yes' }, memory: { pip: 'x' } },
    { flags: { laneEverLit: 1 }, quests: { cheer: 'done', key: 'done' } },
    { memory: { pip: { lastTopic: 42 } }, inventory: null }
  ];
  for (const state of hostile) {
    assert.doesNotThrow(() => pipIdle(state, rng()));
    const { node } = pipIdle(state, rng());
    assert.equal(node.speaker, 'Pip');
    assert.equal(typeof node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.text), `text is clean: ${node.text}`);
    assert.equal(node.choices.length, 5);
    for (const choice of node.choices) {
      assert.equal(typeof choice.label, 'string');
      assert.equal(typeof choice.topic, 'string');
      assert.equal(typeof choice.reply, 'string');
      assert.ok(!/NaN|undefined|null/.test(choice.reply), `reply is clean: ${choice.reply}`);
    }
  }
  // A non-object state is not an exchange, so nothing should be remembered.
  assert.equal(pipIdle(null, rng()).changed, false);
  assert.equal(pipIdle(undefined, rng()).changed, false);
  assert.equal(pipIdle('state', rng()).changed, false);
});

test('totality: a null or broken rng yields a deterministic first-variant line', () => {
  const state = fresh();
  state.inventory.push('pip_ribbon');
  const first = pipIdle(state, null).node.text;
  for (const badRng of [null, undefined, 0, 'rng', () => NaN, () => Infinity, () => { throw new Error('boom'); }]) {
    const a = pipIdle(state, badRng);
    const b = pipIdle(state, badRng);
    assert.equal(JSON.stringify(a.node), JSON.stringify(b.node), 'broken rng is deterministic');
    assert.equal(a.changed, true, 'a usable state is still an exchange');
    assert.ok(!/NaN/.test(a.node.text));
    // All the broken generators collapse to the same first-variant line.
    assert.equal(a.node.text, first);
  }
  // The fixed default draw is 0.5, which lands inside the ribbon bank, so the
  // fallback is still a real ribbon line rather than an empty or generic one.
  assert.match(first, /ribbon/i);
});

test('a malformed quest table never breaks the opening', () => {
  // A corrupt save can carry anything under quests; the module must treat an
  // unrecognised table as "not done" rather than throw or leak a bad value.
  for (const quests of [null, 'done', [], { cheer: 'garbage' }, { cheer: 'done' }, { key: 'done' }]) {
    const state = fresh();
    state.quests = quests;
    assert.doesNotThrow(() => pipIdle(state, rng()));
    const { node } = pipIdle(state, rng());
    assert.equal(typeof node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.text));
  }
});

test('a malformed memory table is ignored, not fatal', () => {
  for (const memory of [
    null, 'x', [], { pip: 'x' }, { pip: null },
    { pip: { lastTopic: 42 } }, { pip: { lastTopic: 'nonsense' } }
  ]) {
    const state = fresh();
    state.memory = memory;
    assert.doesNotThrow(() => pipIdle(state, rng()));
    assert.equal(typeof pipIdle(state, rng()).node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(pipIdle(state, rng()).node.text));
  }
  // A memory with an unrecognised topic reads exactly as nothing remembered.
  // The baseline keeps `talks: 1` because the number of visits is itself a live
  // fact ("back again"), separate from the topic; only the topic must be inert.
  const nonsense = fresh();
  nonsense.memory.pip = { talks: 1, lastTopic: 'nonsense', opinion: 0 };
  const backAgain = fresh();
  backAgain.memory.pip = { talks: 1, lastTopic: null, opinion: 0 };
  assert.equal(
    pipIdle(nonsense, rng()).node.text,
    pipIdle(backAgain, rng()).node.text
  );
});

test('inherited object keys are not mistaken for remembered topics', () => {
  // A hand-edited save could name 'constructor' or '__proto__' as lastTopic. An
  // `in`-style membership check would accept those (they exist on every object)
  // and hand the dialogue a function or an Object as the opening line, so only an
  // own key of the recall bank may count.
  // The baseline is a state with the same visit count so the only difference
  // under test is the (bogus) topic, not the "back again" greeting.
  const baseline = fresh();
  baseline.memory.pip = { talks: 1, lastTopic: null, opinion: 0 };
  const plain = pipIdle(baseline, mulberry32(0x5eed)).node.text;
  for (const topic of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const state = fresh();
    state.memory.pip = { talks: 1, lastTopic: topic, opinion: 0 };
    const { node } = pipIdle(state, mulberry32(0x5eed));
    assert.equal(typeof node.text, 'string', `${topic} must not replace the line`);
    assert.doesNotMatch(node.text, /native code|\[object Object\]/);
    assert.equal(node.text, plain, `${topic} reads as nothing remembered`);
  }
});

// --- The stairs answer (round 210): Pip's "why not go up" reads the same
// two facts the idle block's around-here answer reads.
import { whyNotGoUpReply } from '../src/pipidle.js';

const STAIR_RULE_RE = /stairs to the north wall are not for children/;
const STAIR_GONE_RE = /for people who have been up them once/;

test('the stairs answer keeps the child rule until the player has gone up', () => {
  // No live facts: the player is still a child on the stairs.
  assert.match(whyNotGoUpReply(fresh()), STAIR_RULE_RE, 'fresh state keeps the child rule');
  // Cheer started but not watched: the player has not stood at the top.
  const started = fresh();
  started.quests['cheer'] = 'started';
  assert.match(whyNotGoUpReply(started), STAIR_RULE_RE, 'a quest merely started does not count');
});

test('the stairs answer acknowledges the climb once the cheer quest is done', () => {
  // Cheer watched, gate still locked: the player went up, so the rule is
  // lifted even though the gate is shut.
  const seen = fresh();
  seen.quests['cheer'] = 'done';
  assert.match(whyNotGoUpReply(seen), STAIR_GONE_RE, 'seen without an open gate');
  // Both seen and open: the gate open adds they can walk again any time.
  const seenOpen = fresh();
  seenOpen.quests['cheer'] = 'done';
  seenOpen.quests['key'] = 'done';
  assert.match(whyNotGoUpReply(seenOpen), /gate stands open behind you/, 'seen and open');
});

test('the stairs answer is total: null, empty and hostile quests', () => {
  assert.equal(typeof whyNotGoUpReply(null), 'string', 'null state is total');
  assert.match(whyNotGoUpReply({}), STAIR_RULE_RE, 'an empty object reads as nothing seen');
  const hostile = { get quests() { throw new Error('quests'); } };
  assert.match(whyNotGoUpReply(hostile), STAIR_RULE_RE, 'a hostile quests table reads as nothing seen');
});

// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Pip opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = pipIdle(state, rng(), phase).node.text;
    assert.notEqual(text, pipIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
  // The lantern opening is deterministic per seed.
  assert.equal(
    pipIdle(state, mulberry32(1), 'dusk').node.text,
    pipIdle(state, mulberry32(1), 'dusk').node.text
  );
});

test('at day or with no phase, Pip keeps the generic default line', () => {
  const state = fresh();
  const day = pipIdle(state, rng(), 'day').node.text;
  assert.doesNotMatch(day, /lantern/i, 'day does not remark on the lit lanterns');
  assert.equal(pipIdle(state, rng(), undefined).node.text, pipIdle(state, rng()).node.text,
    'no phase behaves exactly as the two-arg call');
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => pipIdle(state, rng(), junk));
    const text = pipIdle(state, rng(), junk).node.text;
    assert.doesNotMatch(text, /lantern/i, `phase ${String(junk)} stays generic`);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const state = fresh();
  // Ribbon held is a live fact: it wins even at dusk.
  state.inventory.push('pip_ribbon');
  assert.match(pipIdle(state, rng(), 'dusk').node.text, /ribbon/i,
    'the held ribbon outranks the dusk light');
  // A remembered topic outranks the dusk light.
  const recalled = fresh();
  recalled.memory.pip = { talks: 1, lastTopic: 'trader', opinion: 0 };
  assert.match(pipIdle(recalled, rng(), 'dusk').node.text, /You asked whether Oswin pays me/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = pipIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// Round 276: the errand-reply banks that moved out of dialogue.js. Each bank's
// first variant is the original literal (rng 0.1 → index 0); the alternate is
// reachable at 0.9; a hostile rng still returns a clean string.
import {
  pipWatchedOpening, pipRibbonReply, pipNoteCarriedReply, pipNoteReminderReply,
  pipNoteDoneReply, pipWhoLightsReply, pipStartedOpening, pipWhyWallReply,
  pipHookReply, pipHookPleaseReply
} from '../src/pipidle.js';

const PIP_REPLY_BANKS = [
  [pipWatchedOpening, 'Well? Did you see it? Did you stand on the wall when they lit?', /Did you see it/],
  [pipRibbonReply, 'I knew it. Nobody ever goes and looks. Here — take my ribbon. It is the only thing I have that is worth anything.', /ribbon/i],
  [pipNoteCarriedReply, 'A note. For Mara, by the fountain. Folded square, round handwriting, very important. Take it south and hand it over — and come back and tell me exactly how she took it.', /Mara/],
  [pipNoteReminderReply, 'Folded square, round handwriting, fountain. You cannot miss her, and do not open it — that part is not for you.', /do not open it/],
  [pipNoteDoneReply, 'I KNEW it. She laughed, did she? Read it twice? A day early, perfectly on time. Pip’s secrets are safe and Mara is insufferable, and both of those are exactly as planned.', /I KNEW it/],
  [pipWhoLightsReply, 'Mara. Every evening, exact as a bell. She will not let anyone else touch the wicks.', /Mara/],
  [pipStartedOpening, 'You have to be on the wall when the sky turns. Not before, not after.', /on the wall/],
  [pipWhyWallReply, 'Because from the wall you see all four lanterns light at once. From down here you only see one.', /four lanterns/],
  [pipHookReply, 'They all light at once. If you stood on the north wall when the sky turns, you would see it properly. Will you?', /all light at once/],
  [pipHookPleaseReply, 'It is only a few. Please?', /Please\?/]
];

test('Pip reply banks: original first variant, alternate reachable, deterministic', () => {
  const first = () => 0.1;
  const high = () => 0.9;
  for (const [fn, original, contract] of PIP_REPLY_BANKS) {
    assert.equal(fn(first), original, fn.name + ' first variant is the original line');
    const alt = fn(high);
    assert.equal(typeof alt, 'string');
    assert.notEqual(alt, original, fn.name + ' alternate differs from the original');
    assert.match(fn(first), contract);
    assert.match(alt, contract, fn.name + ' alternate keeps the contract');
    assert.equal(fn(high), alt, fn.name + ' is deterministic');
  }
});

test('Pip reply banks are total on a hostile rng', () => {
  for (const [fn] of PIP_REPLY_BANKS) {
    for (const bad of [undefined, null, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
      const out = fn(bad);
      assert.equal(typeof out, 'string', fn.name + ' returns a string');
      assert.ok(out.length > 0);
      assert.ok(!/NaN|undefined|null/.test(out), fn.name + ' leaks no bad value');
    }
  }
});
