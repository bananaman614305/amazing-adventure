// Explores every reachable game state and looks for soft-locks: states where the
// story can no longer be finished, and no further action can rescue it.
//
// Round 17 fixed one such cliff by playing the game. Its report noted honestly that
// only completion was tested, not hostile paths. This script does the exhaustive
// version: breadth-first over every legal action, so a dead end anywhere is found
// rather than only the one a single playthrough happened to walk into.
//
// Round 178 adds a second, deliberately separate pass for the late chores
// (`wicks`, `tally`, `maps`, and since round 205 `pipnote`). Round 177 shipped a real soft-lock in exactly that
// territory: Sable's fourth map could only be closed by `drawMaps`/`finishMaps`,
// the pure machine was correct, and no in-game caller existed for a whole round.
// The spine proof missed it twice over — its key collapsed states that differed
// only in chore status, and its completion test counted chores as story quests,
// so a state with the three chores done but only four of seven spine quests read
// as "complete". The spine proof is corrected here (chores in the key, spine-only
// completion via `storyComplete`), and it deliberately does not wander down chore
// branches: now that chore statuses are keyed, the chore dialogue offers would
// multiply the graph past the cap and make the run truncate, which proves
// nothing. Chore transitions are pruned from the spine walk (see `explore`'s
// `ignoreChoreChanges`) because the chores are optional side work and cannot
// block the ending. They get their own small proof (`findChoreDeadEnds`) with
// per-chore completion, seeded from a genuinely spine-complete playthrough.

import * as S from '../src/state.js';
import * as A from '../src/areas.js';
import { startConversation, applyChoice } from '../src/dialogue.js';
import { tierFor, reputation, npcStanding } from '../src/factions.js';
import { storyComplete } from '../src/epilogue.js';
import { runPlaythrough } from './playthrough.mjs';
import { visitTerrace, seenTerrace } from '../src/terrace.js';
import {
  startMaps, recordMapReading, drawMaps, finishMaps, MAP_PHASES
} from '../src/fourthmap.js';
import { startPipnote, deliverPipnote, finishPipnote } from '../src/pipnote.js';
import { startLanewake, walkLanewake, finishLanewake } from '../src/lanewake.js';
import { startPorterround, checkPorterround, finishPorterround, reissuePorterSlip } from '../src/porterround.js';

const NPCS = ['mara', 'oswin', 'pip', 'halden', 'wren', 'sable'];
// Every choice a node offers is an edge out of the state, so capping this list
// would silently drop real branches. `applyChoice` itself refuses an out-of-range
// index, so the cap only ever protected against a runaway menu — and the longest
// menu the game builds is well under this. Kept comfortably above the widest of
// them and re-checked by the coverage test in tests/reachability.test.mjs.
const MAX_CHOICES = 16;

// The marker the fourth-map errand reads to tell a real dawn from the boot
// clock. The world's frame loop keeps this outside the save (`lastMapReading` in
// main.js) and advances it every frame, whether or not the player is on the
// terrace or even carrying the errand. The explorer has no frame loop, so it
// stores the same fact on the cloned state under a private flag. It is not a
// game flag: `stateKey` reads it explicitly rather than through the flags list,
// and no pure rule ever looks at it.
const MAP_PREV = '__mapPrevReading';

/** The previous-reading marker as a key-safe string; junk reads as "none". */
function mapMarker(state) {
  const marker = state?.flags?.[MAP_PREV];
  return typeof marker === 'string' ? marker : 'none';
}

/**
 * The NPC-memory distinctions a dialogue branch can actually observe.
 *
 * This is the fix for the third way the old proof could lie, and the quietest of
 * the three. `stateKey` did not carry `memory` at all, on the assumption that
 * memory only changes prose. It does not: personal opinion is folded into the
 * NPC tier by `npcStanding`, so the tier that gates some choices and ladder
 * steps depends on it; dialogue forks on `mem.talks > 0`, `mem.opinion > 0`
 * and the resulting tier's opinion line; and the wick round's hand-in, Halden's
 * key return and Wren's whole ladder of choices sit behind `tierFor(npcStanding(...))`.
 * Two states differing only in memory therefore offer *different choices*, were
 * keyed alike, and the explorer expanded just one of them — a branch whose only
 * route to the ending could be missed, which reports "no dead ends" for a graph
 * it never walked.
 *
 * Raw memory would be worse than the bug: `remember` bumps `talks` on every
 * conversation and stores the topic, so a talks-blind key explodes the graph
 * with states no rule can tell apart. So each NPC is reduced to the only
 * distinctions the rules can branch on: whether it has talked (tested
 * against 0) and the sign of its personal opinion (only its sign is tested,
 * and it enters the NPC tier through `base + 10 * sign`). The NPC tier is
 * therefore recoverable from the reputation segment plus the sign, and
 * `lastTopic` is read by no rule, so it is not recorded.
 */
function memorySegment(state) {
  const memory = state?.memory;
  if (!memory || typeof memory !== 'object') return '';
  const out = [];
  for (const npcId of Object.keys(memory).sort()) {
    const entry = memory[npcId];
    if (!entry || typeof entry !== 'object') continue;
    const talks = Number.isFinite(entry.talks) && entry.talks > 0 ? 1 : 0;
    // The default memory (talks 0, opinion 0) adds nothing: the NPC's tier
    // then equals its faction standing, which the `rep` segment already
    // keys. Skip it so such an entry does not split a state from its twin
    // that simply never talked or was never met.
    const opinion = Number.isFinite(entry.opinion) ? entry.opinion : undefined;
    if (!talks && (opinion === undefined || opinion === 0)) continue;
    // The tier is the one thing the game can branch on for this NPC:
    // `npcTier` (which gates dialogue choices and refusal rules) is a
    // function of the faction standing plus the opinion's clamped
    // magnitude (src/factions.js). Keying the tier id keeps states that
    // agree on every keyed field offering the same choices.
    let tierId = 'neutral';
    try {
      tierId = tierFor(npcStanding(state, npcId)).id;
    } catch (e) { tierId = 'neutral'; }
    out.push(`${npcId}:t${talks}:${tierId}`);
  }
  return out.join(';');
}

/** A canonical key for a state, so identical states are only explored once. */
export function stateKey(state) {
  const quests = S.QUEST_ORDER.map((q) => state.quests[q]).join(',');
  // Chores get their own segment rather than being appended to the spine list:
  // a state that differs only in whether the wick round was taken is a different
  // state, and collapsing it was how the explorer used to lose whole branches.
  const chores = S.CHORE_ORDER.map((q) => state.quests?.[q] ?? 'none').join(',');
  const perks = Object.keys(state.perks).filter((k) => state.perks[k]).sort().join(',');
  // The rope is left out of the key for the same reason the terrace hint flag
  // is. `hasItem(state, 'rope')` is read in exactly one place — the stall's menu,
  // to label the buy line "already yours" and to make a rebuy a no-op — so no
  // rule branches on it, and no ending becomes reachable or unreachable because
  // of it. Keying it would double every state that can afford the rope and take
  // the spine graph from ~540k states to over a million, which is proof cost
  // with no proof value. What the purchase *does* change is the coin balance,
  // and coins are keyed (bucketed below), so the walk still sees the only
  // consequence that matters: a player who spent on rope is short of the toll.
  const UNKEYED_ITEMS = ['rope'];
  const inv = [...state.inventory].filter((id) => !UNKEYED_ITEMS.includes(id)).sort().join(',');
  const rep = ['keepers', 'trade', 'watch'].map((f) => reputation(state, f)).join(',');
  // `memory` goes in next to reputation because the two are read together: the
  // tier that gates a dialogue option is faction standing plus personal opinion.
  const memory = memorySegment(state);
  // The marker's *value* matters, unlike the boolean flags below, so it is kept
  // out of the flags segment and named separately. Two states whose last reading
  // was night and day are genuinely different: dawn is only collectable from one.
  // A flag goes in unless something reads it: `coins` is bucketed below, the
  // map marker is named separately, the terrace hint is pure cosmetics (it
  // adds one toast and gates nothing), and the ledger deduction's four flags
  // (ledger_clues, clueBarrelSeen, cluePledgeSeen, cluePatternSeen) are read
  // only by Cob's and Oswin's letter offers, which the dialogue enumeration
  // already covers — keying them would fork the ledger hunt into 16 copies
  // that no ending depends on, exactly the proof cost without proof value
  // that rope and mapHintShown avoid. Ledger *state* stays keyed: the quest
  // step is in the spine list above, and the three letters are real
  // inventory items, so the walk still sees which door the player took.
  // Keep this list and `fourthmap.js`'s MAP_HINT_FLAG in step.
  const hints = ['mapHintShown', 'ledger_clues', 'clueBarrelSeen', 'cluePledgeSeen', 'cluePatternSeen'];
  const flags = Object.keys(state.flags)
    .filter((f) => f !== 'coins' && f !== MAP_PREV && !hints.includes(f) && state.flags[f])
    .sort()
    .join(',');
  const outcomes = Object.entries(state.outcomes || {}).map(([k, v]) => `${k}=${v}`).sort().join(',');
  // Coins matter only insofar as they gate the toll and the rope, so bucket
  // them; the exact balance is not something any rule branches on.
  const coinBucket = Math.min(state.flags.coins || 0, 12);
  return [
    quests, chores, perks, inv, rep, memory, flags, outcomes,
    `c${coinBucket}`, `m${mapMarker(state)}`
  ].join('|');
}

/**
 * The completion predicate the explorer uses. It is `storyComplete` from the
 * epilogue, not `questCounts().done === QUEST_ORDER.length`: `questCounts`
 * counts every tracked id including the chores, so with all three chores done it
 * reports ten and a four-of-seven story looked finished. That mistake is the
 * second half of why Round 177's soft-lock escaped this script.
 */
export function isComplete(state) {
  return storyComplete(state);
}

/**
 * Every action available from a state. Dialogue choices are enumerated per NPC, and
 * the pure world actions (pickups, watch, hand-ins) are included because a player
 * can do those too.
 */
function actionsFrom(state) {
  const actions = [];
  for (const npc of NPCS) {
    let node;
    try {
      node = startConversation(state, npc);
    } catch {
      continue;
    }
    if (!node || !Array.isArray(node.choices)) continue;
    for (let i = 0; i < Math.min(node.choices.length, MAX_CHOICES); i += 1) {
      actions.push({
        key: `${npc}#${i}`,
        label: `${npc}: ${node.choices[i].label.slice(0, 40)}`,
        apply: (target) => {
          const fresh = startConversation(target, npc);
          if (!fresh || !fresh.choices[i]) return { changed: false };
          return applyChoice(target, npc, fresh.choices[i]);
        }
      });
    }
  }
  // World actions, each of which the game exposes as a pure function. Each one
  // must act on the branch it is given (`target`), never on the captured
  // `state`: otherwise the action mutates the state it was discovered from,
  // produces no new key, and the exploration silently loses that edge.
  const world = [
    ['pickUpKey', (t) => S.pickUpKey(t)],
    ['returnKey', (t) => S.returnKey(t)],
    ['watchLanterns:dusk', (t) => S.watchLanterns(t, 'dusk')],
    ['tellPip', (t) => S.tellPipAboutLanterns(t)],
    ['startToll', (t) => S.startToll(t)],
    ['collectToll', (t) => S.collectToll(t)],
    ['waiveToll', (t) => S.waiveToll(t, tierFor(reputation(t, 'watch')).id)],
    ['finishToll', (t) => S.finishToll(t)],
    // Oswin's rope is the only pure coin sink in the game. It is offered inside a
    // nested stall node, so it never appears among an opening node's choices and
    // the dialogue enumeration above cannot see it. Leaving it out made the proof
    // optimistic exactly where it should be pessimistic: without the sink the
    // explorer can always reach the toll's five coins, so a real player who spends
    // on rope (three of the starting six) and is then short of the toll would look
    // impossible. Rope itself is deliberately left out of the stateKey: no rule
    // branches on holding it (only a buy-line label and a no-op rebuy read it),
    // while the coin cost stays keyed through the coin bucket.
    ['buyOswinWare:rope', (t) => S.buyOswinWare(t, 'rope')],
    ['startLedger', (t) => S.startLedger(t, tierFor(reputation(t, 'trade')).id)],
    ['hearRumour', (t) => S.hearLedgerRumour(t)],
    ['recoverLedger', (t) => S.recoverLedger(t)],
    ['returnLedger:name', (t) => S.returnLedger(t, 'name')],
    ['returnLedger:cover', (t) => S.returnLedger(t, 'cover')],
    ['startArrears', (t) => S.startArrears(t)],
    ['deliverArrears:pay', (t) => S.deliverArrears(t, 'pay')],
    ['deliverArrears:forgive', (t) => S.deliverArrears(t, 'forgive')],
    ['finishArrears', (t) => S.finishArrears(t)],
    // The lane round and its dawn reset: lighting the lane is the walk that
    // advances Oswin's night order, and dawn is what makes the round per-night.
    ['lightLane:dusk', (t) => A.lightLaneLanterns(t, 'dusk')],
    // Dawn reports `reset` rather than `changed` because it is a clock event,
    // not a player action; `explore` accepts either as a real transition.
    ['dawnReset', (t) => A.laneLanternsAtDawn(t, 'day')]
  ];
  for (const [key, fn] of world) {
    actions.push({
      key,
      label: key,
      apply: (target) => fn(target)
    });
  }
  return actions;
}

/**
 * A deep copy, so exploring one branch cannot mutate another.
 *
 * This is a plain recursive copy rather than `structuredClone`. A CPU profile of
 * a capped walk put `structuredClone` at 70% of the whole run, mostly in its
 * transferable/type-dispatch path, and a state here is only JSON-shaped data:
 * plain objects, arrays of strings and numbers, never a Map, Date or class
 * instance. Copying that shape directly is ~6x faster and leaves the walk's
 * results identical; `tests/reachability.test.mjs` pins the equivalence against
 * `structuredClone` so a future non-JSON field cannot silently diverge.
 */
export function clone(value) {
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i += 1) out[i] = clone(value[i]);
    return out;
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = clone(value[key]);
    return out;
  }
  return value;
}

/**
 * Walk a graph breadth-first from `start`, returning the states seen, the edges
 * between their canonical keys, and whether the cap cut the frontier short.
 *
 * The transition contract is the one the spine proof has always used: a result
 * only counts when it reports `changed` (a player action) or `reset` (a clock
 * event, such as dawn putting the lanterns out). `keyOf` is a parameter because
 * the chore pass needs a key that includes the per-branch map marker, while the
 * spine pass uses the ordinary state key.
 */
function explore({ start, keyOf, actionsFor, maxStates, log, ignoreChoreChanges = false }) {
  const startKey = keyOf(start);
  const seen = new Map([[startKey, start]]);
  const edges = new Map(); // key -> Set of next keys
  // A read cursor over the queue, not `Array.prototype.shift`. `shift` re-indexes
  // every remaining element, so draining a half-million-state frontier costs
  // O(n^2) copies; on this CPU-only host that turned a ~5 minute proof into one
  // that could not finish inside a single cycle. The cursor makes the walk O(n)
  // and leaves the exploration order (and therefore every measured count)
  // exactly as it was, because it is the same FIFO order shift produced.
  const queue = [start];
  let head = 0;
  let expanded = 0;

  while (head < queue.length && expanded < maxStates) {
    const state = queue[head];
    head += 1;
    const fromKey = keyOf(state);
    expanded += 1;
    const next = new Set();
    for (const action of actionsFor(state)) {
      const branch = clone(state);
      let result;
      try {
        result = action.apply(branch);
      } catch {
        continue;
      }
      if (!result || !(result.changed || result.reset)) continue;
      // The spine proof asks whether the seven-quest story can be blocked.
      // Chores are optional side work and cannot block it (they are proven
      // separately by findChoreDeadEnds), so a dialogue branch that merely takes
      // or closes one is left out of this walk. Without the prune, now that
      // chore statuses are part of the key, the chore offers would multiply the
      // graph past the cap and the run would truncate -- a proof that silently
      // proves nothing. This is a deliberate scope choice, not a change to the
      // transition contract: `changed`/`reset` still decides everything else.
      if (ignoreChoreChanges) {
        const choreMoved = S.CHORE_ORDER.some(
          (id) => (branch.quests?.[id] ?? 'none') !== (state.quests?.[id] ?? 'none')
        );
        if (choreMoved) continue;
      }
      const key = keyOf(branch);
      next.add(key);
      if (!seen.has(key)) {
        seen.set(key, branch);
        queue.push(branch);
      }
    }
    edges.set(fromKey, next);
  }
  log(`explored ${expanded} states, ${seen.size} distinct`);
  // A capped run is not a proof. If the frontier still had work when the cap
  // stopped us, whole branches were never walked and the reverse pass reports
  // them as unwinnable for no better reason than that we gave up. Saying so is
  // the difference between "no dead ends exist" and "I looked at part of the
  // graph", so the caller is told rather than handed a number to trust.
  const truncated = head < queue.length;
  if (truncated) log(`truncated: true (${queue.length - head} states still queued)`);
  return { startKey, seen, edges, truncated };
}

/**
 * Reverse-reachability from a set of winning keys: a state is winnable if it is
 * winning or can step to a winnable state.
 *
 * This is a multi-source BFS over the reversed edge set, not repeated full scans
 * of `edges`. The old fixed-point loop was correct but rescanned every edge once
 * per "layer" of distance from an ending, and a real spine has paths thousands of
 * transitions long: on the ~540k-state graph that turned a proof which should
 * take a minute into one that never finished. The reversed graph is built once
 * and each state is visited once, so the cost is linear in the edges. The
 * winnable *set* is identical either way — "can reach a winning state" is a
 * reachability query, and BFS answers it exactly.
 */
function reverseReachable(edges, winning) {
  const parents = new Map(); // target key -> Set of source keys
  for (const [fromKey, targets] of edges) {
    for (const target of targets) {
      let into = parents.get(target);
      if (!into) { into = new Set(); parents.set(target, into); }
      into.add(fromKey);
    }
  }
  const winnable = new Set(winning);
  const queue = [...winning];
  let head = 0;
  while (head < queue.length) {
    const key = queue[head];
    head += 1;
    const into = parents.get(key);
    if (!into) continue;
    for (const parent of into) {
      if (winnable.has(parent)) continue;
      winnable.add(parent);
      queue.push(parent);
    }
  }
  return winnable;
}

/**
 * Explore from the initial state. Returns every reachable dead end found: states
 * that are not complete and from which no sequence of actions reaches completion.
 */
export function findDeadEnds({ maxStates = 1200000, log = () => {} } = {}) {
  const start = S.createInitialState();
  const { startKey, seen, edges, truncated } = explore({
    start,
    keyOf: stateKey,
    actionsFor: actionsFrom,
    maxStates,
    log,
    ignoreChoreChanges: true
  });

  // Pass 2: which states can reach story completion? Chores are excluded by
  // `storyComplete`; they are optional and must never make a four-of-seven
  // story count as finished.
  const complete = new Set();
  for (const [key, state] of seen) {
    if (isComplete(state)) complete.add(key);
  }

  const winnable = reverseReachable(edges, complete);

  const deadEnds = [];
  for (const [key, state] of seen) {
    if (winnable.has(key)) continue;
    deadEnds.push({
      quests: { ...state.quests },
      coins: state.flags.coins,
      reputation: {
        keepers: reputation(state, 'keepers'),
        trade: reputation(state, 'trade'),
        watch: reputation(state, 'watch')
      },
      flags: { ...state.flags },
      perks: { ...state.perks },
      inventory: [...state.inventory],
      counts: S.questCounts(state)
    });
  }
  return { explored: seen.size, complete: complete.size, winnable: winnable.size, deadEnds, startReachable: winnable.has(startKey), truncated };
}

// --- The chore pass -------------------------------------------------------

/**
 * The chore-relevant actions, in the order a player would take them. This list
 * is the whole vocabulary of the chore walk: dialogue menus and clock resets
 * exist in the game, but the question here is narrower and sharper — once a
 * chore is taken, is there a pure call that closes it? Keeping the list to the
 * act and close functions is what lets the proof be read as a checklist.
 *
 * `start*` and `finish*` are the promise and the close; `trimWicks`, `walkTally`
 * and the four `recordMapReading` actions are the acts. Dawn resets are included
 * because a reset can strand a half-walked chore if the close ever depends on a
 * flag dawn clears.
 */
function choreActions() {
  const actions = [
    { key: 'startWicks', apply: (t) => S.startWicks(t) },
    { key: "trimWicks:dusk", apply: (t) => S.trimWicks(t, 'dusk') },
    { key: "trimWicks:night", apply: (t) => S.trimWicks(t, 'night') },
    { key: 'finishWicks', apply: (t) => S.finishWicks(t) },
    { key: 'startTally', apply: (t) => S.startTally(t) },
    { key: 'walkTally', apply: (t) => S.walkTally(t) },
    { key: 'finishTally', apply: (t) => S.finishTally(t) },
    { key: 'startMaps', apply: (t) => startMaps(t) },
    { key: 'drawMaps', apply: (t) => drawMaps(t) },
    { key: 'finishMaps', apply: (t) => finishMaps(t) },
    // Dawn is a clock event; both of these report `reset`. The wick round's flag
    // is the only chore flag dawn touches, and the lane lanterns are spine
    // world state rather than a chore flag, but including both is harmless and
    // keeps a future dawn rule from arriving unnoticed.
    { key: 'wicksAtDawn', apply: (t) => S.wicksAtDawn(t, 'day') },
    { key: 'laneLanternsAtDawn', apply: (t) => A.laneLanternsAtDawn(t, 'day') },
    // Pip's note is paid at the act (Mara hands the coins over when the paper
    // changes hands) and closes on the report back, so it has an act and a
    // close like every other chore and belongs in the checklist.
    { key: 'startPipnote', apply: (t) => startPipnote(t) },
    { key: 'deliverPipnote', apply: (t) => deliverPipnote(t) },
    { key: 'finishPipnote', apply: (t) => finishPipnote(t) },
    // Round 284: the Lane Wake. Its act is the dawn walk after a night; the
    // frame loop passes the previous reading, so the explorer does too.
    { key: 'startLanewake', apply: (t) => startLanewake(t) },
    { key: 'walkLanewake:dawn', apply: (t) => walkLanewake(t, 'dawn', 'night') },
    { key: 'finishLanewake', apply: (t) => finishLanewake(t) },
    // Round 286: the Porter's Round. Its act is the day reading after a dawn;
    // the explorer passes both readings exactly as the frame loop does.
    { key: 'startPorterround', apply: (t) => startPorterround(t) },
    { key: 'checkPorterround:day', apply: (t) => checkPorterround(t, 'day', 'dawn') },
    { key: 'finishPorterround', apply: (t) => finishPorterround(t) },
    { key: 'reissuePorterSlip', apply: (t) => reissuePorterSlip(t) }
  ];
  // Each reading is an action on its own. The frame loop's `lastMapReading`
  // marker advances on every frame, so the explorer advances it here too: a
  // reading that is already recorded still moves the world's hour, and without
  // modelling that, night could never be followed by dawn in the walk. The
  // marker is part of the key, so this cannot cycle.
  for (const reading of MAP_PHASES) {
    actions.push({
      key: `recordMapReading:${reading}`,
      apply: (t) => {
        const previous = t?.flags?.[MAP_PREV];
        const result = recordMapReading(t, reading, previous ?? null);
        const markerChanged = t.flags[MAP_PREV] !== reading;
        t.flags[MAP_PREV] = reading;
        return {
          changed: Boolean(result?.changed) || markerChanged,
          reset: false,
          message: result?.message
        };
      }
    });
  }
  return actions;
}

/**
 * Key for the chore pass: everything the spine key carries, plus the chores
 * (already in `stateKey`) and the map marker (also in `stateKey`). It exists as
 * a named wrapper so the seam is visible if the chore key ever needs more.
 *
 * Pip's note rides in the inventory segment like every other item (only the
 * rope is unkeyed, for the cost reason given in `stateKey`). That is the right
 * shape here anyway: delivery gates on the paper as well as the step, and the
 * chore graph is small enough to afford keying both.
 */
function choreKey(state) {
  return stateKey(state);
}

/**
 * Prove the chore state machines separately from the spine, so the spine graph
 * stays the size it was. Seeded from a real, spine-complete playthrough: the
 * chores are gated on lanterns/key/terrace, so a made-up seed would prove
 * nothing about what a player can actually reach.
 *
 * `actions` is injectable for one reason: the regression test for Round 177 is
 * the same walk with a closing action removed. If removing `finishWicks` does
 * not make this function report a wick dead end, then the proof would not have
 * caught the real bug and is not worth trusting. Everything else about the walk
 * (seed, key, reverse reachability) is identical in both modes.
 */
export function findChoreDeadEnds({ maxStates = 200000, log = () => {}, actions } = {}) {
  const seed = clone(runPlaythrough({ chores: false }).state);
  // The fourth-map errand only exists once the terrace has been reached, and
  // the spine playthrough never needs to. Visiting it here is the honest
  // unlock — the same flag `main.js` sets when the player stands up there — not
  // a bypass: nothing else about the errand is granted.
  visitTerrace(seed);
  // Start the marker as "no reading yet", the way a fresh world does before its
  // first frame. It is deliberately absent rather than guessed.
  seed.flags[MAP_PREV] = null;

  const actionList = actions ?? choreActions();
  const { startKey, seen, edges, truncated } = explore({
    start: seed,
    keyOf: choreKey,
    actionsFor: () => actionList,
    maxStates,
    log
  });

  // Per-chore completion: a chore is optional side work, so "done" means *this*
  // chore done, not all three. For each chore, seed reverse-reachability from
  // every state where it is done, then a state that has taken the chore but
  // cannot reach done is a dead end for that chore.
  const deadEnds = [];
  const perChore = {};
  let startCanFinishAll = true;
  for (const choreId of S.CHORE_ORDER) {
    const done = new Set();
    const started = new Set();
    for (const [key, state] of seen) {
      const status = state.quests?.[choreId] ?? 'none';
      if (status === 'done') done.add(key);
      // "Started" here means in progress — any step past taken and short of
      // done — not the literal first step id. Pip's note jumps straight from
      // 'none' to 'note_carried' (the promise and the paper change hands in
      // one breath), so no resting 'started' state exists for it to count;
      // the dead-end check below still walks every intermediate state.
      if (status !== 'none' && status !== 'done') started.add(key);
    }
    const winnable = reverseReachable(edges, done);
    if (!winnable.has(startKey)) startCanFinishAll = false;
    perChore[choreId] = {
      winnable: winnable.size,
      total: seen.size,
      done: done.size,
      started: started.size
    };
    if (truncated) continue;
    for (const [key, state] of seen) {
      const status = state.quests?.[choreId] ?? 'none';
      if (status === 'none' || status === 'done') continue;
      if (winnable.has(key)) continue;
      deadEnds.push({
        chore: choreId,
        status,
        quests: { ...state.quests },
        flags: { ...state.flags }
      });
    }
  }
  // One dead-end entry per state is enough to name the problem; the per-chore
  // detail above says which chores are affected, but the list stays compact.
  log(`chore dead ends: ${deadEnds.length}${truncated ? ' (run truncated: no conclusion)' : ''}`);
  return {
    explored: seen.size,
    truncated,
    seeded: { spineComplete: storyComplete(seed), terraceSeen: seenTerrace(seed) },
    deadEnds,
    perChore,
    startCanFinishAll
  };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  if (process.argv.includes('--chores')) {
    const result = findChoreDeadEnds({ log: (line) => console.log(line) });
    if (result.truncated) {
      console.log('chore exploration was truncated by maxStates: this run proves nothing about the unexplored frontier');
      process.exit(2);
    }
    console.log(`seed spine complete: ${result.seeded.spineComplete} | terrace seen: ${result.seeded.terraceSeen}`);
    for (const choreId of S.CHORE_ORDER) {
      const entry = result.perChore[choreId];
      console.log(`  ${choreId}: winnable ${entry.winnable}/${entry.total}, done ${entry.done}, started ${entry.started}`);
    }
    console.log(`seed can finish every chore: ${result.startCanFinishAll}`);
    console.log(`chore dead ends: ${result.deadEnds.length}`);
    for (const dead of result.deadEnds.slice(0, 10)) {
      console.log('  CHORE DEAD END:', JSON.stringify({ chore: dead.chore, status: dead.status }));
    }
    process.exit(result.startCanFinishAll && result.deadEnds.length === 0 ? 0 : 1);
  }

  const result = findDeadEnds({ log: (line) => console.log(line) });
  if (result.truncated) {
    console.log('exploration was truncated by maxStates: this run proves nothing about the unexplored frontier');
    process.exit(2);
  }
  console.log(`start state can reach completion: ${result.startReachable}`);
  console.log(`complete states: ${result.complete} | winnable: ${result.winnable}/${result.explored}`);
  console.log(`dead ends: ${result.deadEnds.length}`);
  for (const dead of result.deadEnds.slice(0, 10)) {
    console.log('  DEAD END:', JSON.stringify({ quests: dead.quests, coins: dead.coins, rep: dead.reputation }));
  }
  process.exit(result.startReachable && result.deadEnds.length === 0 ? 0 : 1);
}
