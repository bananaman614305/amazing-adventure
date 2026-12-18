// The dead-end proofs are the point of the round: Round 177 shipped a soft-lock
// that the old explorer could not have seen, so these tests run the real proofs
// (not mocks) and hold them to the properties that would have caught it.
//
// The spine proof takes a few minutes on this host, so it runs once here in
// full and the suite is expected to be run on its own. The chore walk is
// seeded from a real playthrough and is much smaller. The last test is a unit
// test of the proof machinery itself: a walk with the closing action removed
// must report a dead end, or the proof would not have failed in Round 177.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { createInitialState, CHORE_ORDER, coins } from '../src/state.js';
import { startConversation, applyChoice } from '../src/dialogue.js';
import { storyComplete } from '../src/epilogue.js';
import {
  findDeadEnds, findChoreDeadEnds, stateKey, isComplete, clone
} from '../scripts/reachability.mjs';
import { startMaps, recordMapReading, finishMaps, MAP_PHASES } from '../src/fourthmap.js';


/** The labels of the choices a node's opening conversation offers, or null. */
function dialogueChoiceLabels(state, npc) {
  let node;
  try { node = startConversation(state, npc); } catch { return null; }
  if (!node || !Array.isArray(node.choices)) return null;
  return node.choices.map((c) => String(c.label));
}

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

test('the spine proof still finds no dead ends', () => {
  // The memory fix added real states (memory gates dialogue choices and NPC
  // tiers), round 185 gives the standing favour its own keyed state (the perk
  // can be set or spent), and round 189's rope purchase adds the coin paths a
  // player takes when they spend at the stall. Round 208's ledger deduction
  // adds the clue flags, which are deliberately NOT keyed (the world opens
  // the barrels on them, but the dialogue enumeration already covers the
  // offers), while the three letters are keyed inventory. The graph is now
  // ~846k states, so the cap sits at 1.2M with deliberate headroom.
  const result = findDeadEnds({ maxStates: 1200000 });
  assert.equal(result.truncated, false, 'a capped run proves nothing');
  // A silent approach to the cap would first turn into a much slower run
  // rather than a failure, so require deliberate headroom of at least 100000
  // states above the measured graph.
  assert.ok(1200000 - result.explored >= 100000,
    `the cap has less than 100000 headroom (explored ${result.explored})`);
  assert.equal(result.startReachable, true, 'the start state can still reach the ending');
  assert.equal(result.deadEnds.length, 0, `no reachable state should be a dead end; found ${result.deadEnds.length}`);
  // The old explorer found 79380 distinct states. The chore prune must not
  // change the spine graph's size, or the proof is exploring something else.
  // Each later round that adds a real keyed distinction moves this pin: the
  // memory fix, round 185's spendable favour, and round 189's rope coin sink
  // (which adds balance paths through the stall). This assertion exists to
  // catch a silent collapse in the key, so it is re-pinned only with a measured
  // run, never adjusted to make the suite green.
  assert.equal(result.explored, 846415);
});

test('the rope is not keyed, because no rule branches on holding it', () => {
  // The rope is the one item left out of the key (see reachability.mjs): the
  // stall's menu reads it only to label a buy line and refuse a rebuy, and no
  // quest, faction or ending changes with it. Keying it would double every
  // state that can afford it. This pins the exclusion and proves the coin
  // consequence is still keyed, since that is the part that can trap a player.
  const a = createInitialState();
  const b = structuredClone(a);
  b.inventory = ['rope'];
  assert.equal(stateKey(a), stateKey(b), 'the rope must not split the key');
  const c = structuredClone(b);
  c.flags.coins = coins(b) - 3;
  assert.notEqual(stateKey(b), stateKey(c), 'the coins the rope costs must stay in the key');
});

test('same-key states must offer the same dialogue choices', () => {
  // Two states identical in every keyed field must offer the same choices for
  // every NPC; otherwise the key is coarser than the game can act on.
  const NPCS = ['mara', 'oswin', 'pip', 'halden', 'wren', 'sable', 'cob'];
  const base = createInitialState();
  for (const npc of NPCS) {
    const a = structuredClone(base);
    // Memory difference, but keyed as invisible: lastTopic only.
    const b = structuredClone(base);
    b.memory = { [npc]: { talks: 1, lastTopic: 'zzz', opinion: 0 } };
    const choicesA = dialogueChoiceLabels(a, npc);
    const choicesB = dialogueChoiceLabels(b, npc);
    assert.equal(JSON.stringify(choicesA), JSON.stringify(choicesB), `${npc}: lastTopic must not change choices`);
  }
});

test('opinion magnitude that crosses an NPC tier boundary must not collapse', () => {
  // `npcStanding` (src/factions.js) weights the opinion's clamped magnitude
  // by 10 points, so opinion -3 puts Mara in the cold tier while -1/-2/0 do
  // not. The key must separate them: a shared key with different tiers would
  // let the walk miss branches the dialogue gates.
  const NPCS = ['mara', 'oswin', 'pip', 'halden', 'wren', 'sable', 'cob'];
  for (const npc of NPCS) {
    const a = createInitialState();
    a.memory = { [npc]: { talks: 1, opinion: -1 } };
    const b = createInitialState();
    b.memory = { [npc]: { talks: 1, opinion: -3 } };
    assert.notEqual(stateKey(a), stateKey(b), `${npc}: -1 and -3 must differ (different tiers)`);
    // And a state whose memory is default (no entry) must match the same
    // state without the entry at all, because the default adds no tier.
    const c = createInitialState();
    c.memory = { [npc]: { talks: 0, lastTopic: null, opinion: 0 } };
    const d = createInitialState();
    assert.equal(stateKey(c), stateKey(d), 'a default memory entry must not split the key');
  }
});

test('chore states are distinguished, not collapsed', () => {
  const a = createInitialState();
  const b = createInitialState();
  b.quests.wicks = 'done';
  assert.notEqual(stateKey(a), stateKey(b), 'differing only in a chore must give a different key');
  // The same for the other two chores, so the fix is not wick-specific.
  for (const chore of CHORE_ORDER) {
    const c = createInitialState();
    c.quests[chore] = 'done';
    assert.notEqual(stateKey(a), stateKey(c), `${chore} must be in the key`);
  }
});

test('the terrace hint flag is not keyed, so it cannot split the proof graph', () => {
  // Round 180's hint sets `mapHintShown` purely for a one-time toast. Nothing
  // branches on it, so if it entered the state key every state it can hold would
  // be explored twice and the pinned state count would move. This pins the
  // exclusion in reachability.mjs; the flag name must match fourthmap.js's
  // MAP_HINT_FLAG.
  const a = createInitialState();
  const b = createInitialState();
  b.flags.mapHintShown = true;
  assert.equal(stateKey(a), stateKey(b), 'the cosmetic hint flag must not split the key');
  // A real gameplay flag still does, so the exclusion is targeted, not a blanket.
  const c = createInitialState();
  c.flags.mapsPaid = true;
  assert.notEqual(stateKey(a), stateKey(c), 'a gameplay flag must stay in the key');
});

// The deduction flag and the three letter flags must not split the proof graph.
test('the ledger deduction flags are not keyed, so the hunt is not forked', () => {
  const a = createInitialState();
  const b = structuredClone(a);
  // The deduction flag opens the barrels but is read by the dialogue offers'
  // guards, which the enumeration already covers — keying it would fork the
  // hunt for no ending.
  b.flags.ledger_clues = true;
  assert.equal(stateKey(a), stateKey(b), 'the deduction flag must not split the key');
  // A gameplay flag still does, so the exclusion is targeted, not a blanket.
  const c = structuredClone(a);
  c.flags.mapsPaid = true;
  assert.notEqual(stateKey(a), stateKey(c), 'a gameplay flag must stay in the key');
});
test('chore-only quests never count as story completion', () => {
  const state = createInitialState();
  for (const chore of CHORE_ORDER) state.quests[chore] = 'done';
  // The spine is untouched, so the story is 0/7 even though every chore is
  // done. This is exactly the state the old predicate miscounted as complete.
  assert.equal(storyComplete(state), false);
  assert.equal(isComplete(state), false, 'the predicate findDeadEnds uses must agree');
  // Sanity: flip one chore back and the answer is unchanged; what matters is the
  // spine, not the chores.
  state.quests.wicks = 'started';
  assert.equal(isComplete(state), false);
});

test('the fast clone is equivalent to structuredClone on every state shape', () => {
  // `clone` replaced `structuredClone` because a profile put the latter at 70%
  // of the walk. That is only safe while every state is JSON-shaped, so this
  // pins the equivalence on the initial state, on a state after a real
  // transition, and on a state carrying every nested field the game writes
  // (memory entries, outcomes, ambient counts). A future field the recursive
  // copy cannot handle (a Map, Date, or class instance) fails here.
  const shapes = [];
  const base = createInitialState();
  shapes.push(base);
  const played = structuredClone(base);
  startConversation(played, 'mara');
  applyChoice(played, 'mara', startConversation(played, 'mara').choices[0]);
  shapes.push(played);
  const rich = structuredClone(base);
  rich.memory = { pip: { talks: 3, lastTopic: 'ribbon', opinion: -2 } };
  rich.outcomes = { toll: 'waived' };
  rich.ambient = { 'wick-lane': 2 };
  rich.inventory = ['rope', 'brass_key'];
  rich.flags.mapsPaid = true;
  shapes.push(rich);
  for (const shape of shapes) {
    assert.deepEqual(clone(shape), structuredClone(shape));
    // A copy must not alias the original's nested objects, or exploring one
    // branch would mutate another and the walk would prove nothing.
    const copied = clone(shape);
    assert.notEqual(copied.quests, shape.quests);
    assert.notEqual(copied.flags, shape.flags);
  }
});

test('every started chore can still be finished', () => {
  const result = findChoreDeadEnds({ maxStates: 200000 });
  assert.equal(result.truncated, false, 'a capped chore run proves nothing');
  assert.equal(result.startCanFinishAll, true, 'the seed must be able to open and close every chore');
  assert.equal(result.deadEnds.length, 0);
  assert.ok(result.explored > 20, `the walk must not be vacuous; explored ${result.explored}`);
  for (const chore of CHORE_ORDER) {
    const entry = result.perChore[chore];
    assert.ok(entry, `${chore} must be reported`);
    assert.ok(entry.winnable > 0, `${chore} must have at least one done state`);
    assert.ok(entry.done > 0, `${chore} must have at least one done state`);
    assert.ok(entry.started > 0, `${chore} must have an in-progress state (taken, not yet done)`);
  }
});

test('the proof catches a chore with no closing action', () => {
  // Round 177's class: the errand could be taken and its readings collected, but
  // no pure call reached the state that closes it. Inject the chore actions for
  // the maps errand, leaving out drawMaps and finishMaps, and the walk must
  // report a dead end naming maps. This is the unit test of the machinery: the
  // seed, key and reverse reachability are the same as the real run.
  const actions = [
    { key: 'startMaps', apply: (t) => startMaps(t) },
    ...MAP_PHASES.map((reading) => ({
      key: `recordMapReading:${reading}`,
      apply: (t) => {
        const previous = t?.flags?.__mapPrevReading;
        const result = recordMapReading(t, reading, previous ?? null);
        const markerChanged = t.flags.__mapPrevReading !== reading;
        t.flags.__mapPrevReading = reading;
        return { changed: Boolean(result?.changed) || markerChanged, reset: false };
      }
    }))
  ];
  // A stray finishMaps with no drawMaps in between proves nothing either; keep
  // it, because a close without the act must not be mistaken for a path.
  actions.push({ key: 'finishMaps', apply: (t) => finishMaps(t) });

  const result = findChoreDeadEnds({ maxStates: 200000, actions });
  assert.equal(result.truncated, false);
  assert.equal(result.startCanFinishAll, false, 'the seed cannot finish a chore with no closing action');
  assert.ok(result.deadEnds.length > 0, 'a chore with no closing action must be reported');
  assert.ok(
    result.deadEnds.some((dead) => dead.chore === 'maps'),
    'the dead end must name the maps chore'
  );
});

test('every closing chore action has an in-game caller', () => {
  // The static guard for exactly the Round 177 bug: a pure closing function with
  // no call site. Strip comments first so a comment naming the function cannot
  // satisfy the check, then look for a call `name(`.
  const sources = ['src/dialogue.js', 'src/main.js', 'src/terrace.js', 'src/world.js', 'src/state.js', 'src/mapjournal.js', 'src/screenannounce.js', 'src/fourthmap.js', 'src/areas.js', 'src/lamps.js', 'src/quality.js']
    .map((rel) => stripComments(readFileSync(join(ROOT, rel), 'utf8')))
    .join('\n');

  const required = [
    'finishWicks', // closes the wick round
    'finishTally', // closes the gate tally
    'drawMaps', // draws the fourth map
    'finishMaps', // hand-in that closes the fourth map
    'trimWicks', // the wick round's act
    'walkTally' // the tally's act
  ];
  for (const name of required) {
    assert.match(sources, new RegExp(`\\b${name}\\s*\\(`), `${name} must have an in-game caller`);
  }
});

/** Drop line and block comments so a comment cannot satisfy a call-site check. */
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.replace(/\/\/.*$/, ''))
    .join('\n');
}
