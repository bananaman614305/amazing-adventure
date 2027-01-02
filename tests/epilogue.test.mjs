// The ending. The properties that matter: it never appears before the story is
// actually finished, it never claims a branch the player did not take, and two
// different playthroughs do not produce the same text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, QUEST_ORDER, QUESTS, hasPerk, addPerk } from '../src/state.js';
import {
  buildEpilogue, storyComplete, storyProgress, branchLines,
  standingSummary, factionClosers, hasAllOutcomes, sideWorkLines, booksClause, mementoLines
} from '../src/epilogue.js';
import { wrenVouchesForYou, LANE_VOUCH_FLAG } from '../src/lanevouch.js';
import { FACTIONS } from '../src/factions.js';

/** A finished game with the given branches and standing. */
function finished(outcomes = {}, reputation = { keepers: 0, trade: 0, watch: 0 }) {
  const state = createInitialState();
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  state.outcomes = outcomes;
  state.reputation = reputation;
  return state;
}

test('there is no ending before the story is finished', () => {
  const fresh = createInitialState();
  assert.equal(storyComplete(fresh), false);
  assert.equal(buildEpilogue(fresh), null, 'a new game has no ending to show');
});

test('one missing quest is enough to withhold the ending', () => {
  const state = createInitialState();
  for (const questId of QUEST_ORDER.slice(1)) state.quests[questId] = 'done';
  assert.equal(storyComplete(state), false);
  assert.equal(buildEpilogue(state), null);
});

test('the ending appears once every quest is done', () => {
  const state = finished();
  assert.equal(storyComplete(state), true);
  const epilogue = buildEpilogue(state);
  assert.ok(epilogue, 'the ending exists');
  assert.equal(typeof epilogue.title, 'string');
  assert.ok(epilogue.opening.length > 40);
  assert.ok(epilogue.closing.length > 40);
});

test('the ending counts the quests the game actually has', () => {
  // The opening used to say "Six errands" while QUEST_ORDER held seven, so the
  // ending lied about the size of the game. Lock the count to the quest list.
  const epilogue = buildEpilogue(finished());
  const words = ['One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
  const expected = words[QUEST_ORDER.length - 1];
  assert.match(epilogue.opening, new RegExp(`^${expected} errands,`),
    `opening must count the ${QUEST_ORDER.length} quests, not a stale number`);
});

test('progress counts match the quest list', () => {
  const state = createInitialState();
  assert.deepEqual(storyProgress(state), { done: 0, total: QUEST_ORDER.length, complete: false });
  state.quests.lanterns = 'done';
  assert.equal(storyProgress(state).done, 1);
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  const done = storyProgress(state);
  assert.equal(done.complete, true);
  assert.equal(done.done, done.total);
});

test('branch lines only describe branches that were actually taken', () => {
  const state = finished({ ledger: 'name' });
  const lines = branchLines(state);
  assert.equal(lines.length, 1, 'only the ledger branch was taken');
  assert.match(lines[0].text, /wrote the trader’s name/i);
  assert.equal(/kept the trader’s name out/i.test(lines[0].text), false, 'the other branch is not mentioned');
});

test('the opposite branches produce different text', () => {
  const named = branchLines(finished({ ledger: 'name' }))[0].text;
  const covered = branchLines(finished({ ledger: 'cover' }))[0].text;
  assert.notEqual(named, covered);

  const collected = branchLines(finished({ toll: 'collected' }))[0].text;
  const waived = branchLines(finished({ toll: 'waived' }))[0].text;
  assert.notEqual(collected, waived);

  const paid = branchLines(finished({ arrears: 'pay' }))[0].text;
  const forgiven = branchLines(finished({ arrears: 'forgive' }))[0].text;
  assert.notEqual(paid, forgiven);
});

test('the waived-toll line reads on the live favour', () => {
  // The favour is one-time: spent before the story ends, the ending must not
  // claim a debt that no longer exists. `finished()` leaves perks empty, so
  // the default waived line is already the spent form.
  const spent = branchLines(finished({ toll: 'waived' }))[0].text;
  assert.match(spent, /paid the favour back grudgingly/);
  assert.ok(!spent.includes('owes you a favour'), 'the spent ending does not claim a live debt');

  const heldState = finished({ toll: 'waived' });
  addPerk(heldState, 'oswin_favour', true);
  assert.equal(hasPerk(heldState, 'oswin_favour'), true);
  const held = branchLines(heldState)[0].text;
  assert.match(held, /owes you a favour he will not enjoy repaying/);
});

test('an unknown outcome is ignored rather than invented', () => {
  // A hand-edited save could carry anything; the ending must not repeat it back.
  const lines = branchLines(finished({ ledger: 'teleported', toll: 42, arrears: null }));
  assert.deepEqual(lines, []);
});

test('two full playthroughs end differently', () => {
  const a = buildEpilogue(finished(
    { ledger: 'name', toll: 'collected', arrears: 'pay' },
    { keepers: 50, trade: 10, watch: 60 }
  ));
  const b = buildEpilogue(finished(
    { ledger: 'cover', toll: 'waived', arrears: 'forgive' },
    { keepers: 20, trade: 70, watch: -80 }
  ));
  assert.notDeepEqual(a.branches.map((x) => x.text), b.branches.map((x) => x.text));
  assert.notDeepEqual(a.closers.map((x) => x.text), b.closers.map((x) => x.text),
    'where you stand with people changes the ending too');
});

test('the standing summary names a best and a worst faction', () => {
  const summary = standingSummary(finished({}, { keepers: 10, trade: 70, watch: -40 }));
  assert.equal(summary.best.factionId, 'trade');
  assert.equal(summary.worst.factionId, 'watch');
  assert.equal(summary.all.length, Object.keys(FACTIONS).length);
  assert.equal(summary.best.tier, 'trusted');
  assert.equal(summary.worst.tier, 'cold');
});

test('every faction gets a closer in every tier, so none is ever blank', () => {
  for (const tier of ['hostile', 'cold', 'neutral', 'warm', 'trusted']) {
    const score = { hostile: -90, cold: -40, neutral: 0, warm: 40, trusted: 80 }[tier];
    const closers = factionClosers(finished({}, { keepers: score, trade: score, watch: score }));
    assert.equal(closers.length, Object.keys(FACTIONS).length, `all factions speak at ${tier}`);
    for (const closer of closers) {
      assert.ok(closer.text.length > 10, `${closer.factionId} at ${tier} needs real text`);
      assert.equal(closer.tier, tier);
    }
  }
});

test('the ending is honest about hostility rather than congratulating everyone', () => {
  const hostile = buildEpilogue(finished({}, { keepers: -90, trade: -90, watch: -90 }));
  for (const closer of hostile.closers) {
    assert.match(closer.text, /will not|keeps the fountain|closes as you approach|written your description/i,
      `${closer.factionId} should not sound warm when hostile`);
  }
  const trusted = buildEpilogue(finished({}, { keepers: 90, trade: 90, watch: 90 }));
  for (const closer of trusted.closers) {
    assert.match(closer.text, /lantern to you|sets aside a crate|salutes you/i,
      `${closer.factionId} should feel earned when trusted`);
  }
});

test('the ending names the late chores only when they were actually walked', () => {
  // The wick round and the gate tally live outside QUEST_ORDER. They exist so the
  // Keepers and the Watch still matter at the end of the game, which only lands if
  // the ending says so -- but only for a player who did the work.
  assert.deepEqual(sideWorkLines(finished()), [], 'a spine-only ending claims no side work');

  const halfWalked = finished();
  halfWalked.quests.wicks = 'trimmed'; // walked but not yet closed with Mara
  halfWalked.quests.tally = 'started';
  assert.deepEqual(sideWorkLines(halfWalked), [],
    'an unfinished chore is not congratulated as if it were done');

  const all = finished();
  all.quests.wicks = 'done';
  all.quests.tally = 'done';
  all.quests.maps = 'done';
  all.quests.pipnote = 'done';
  all.quests.laneWake = 'done';
  all.quests.porterRound = 'done';
  const lines = sideWorkLines(all);
  assert.deepEqual(lines.map((l) => l.choreId), ['wicks', 'tally', 'maps', 'pipnote', 'laneWake', 'porterRound'], 'chores keep a stable order');
  assert.match(lines[0].text, /wick round/i);
  assert.match(lines[1].text, /gate count/i);
  assert.match(lines[2].text, /fourth map/i);
  assert.match(lines[3].text, /Pip’s note/i);
  assert.match(lines[4].text, /^You walked Wren’s dawn wake/);
  assert.match(lines[4].text, /lane stalls opening on time/i);
  assert.match(lines[5].text, /^You walked Cob’s porter round/);
  assert.match(lines[5].text, /crates standing/i);
  for (const line of lines) assert.ok(line.text.length > 30, 'each chore gets a real sentence');

  assert.deepEqual(buildEpilogue(all).sidework.map((l) => l.choreId), ['wicks', 'tally', 'maps', 'pipnote', 'laneWake', 'porterRound']);
  assert.deepEqual(buildEpilogue(finished()).sidework, []);

  // The map errand alone gets its line, and the ending stays in chore order.
  const justMap = finished();
  justMap.quests.maps = 'done';
  assert.deepEqual(sideWorkLines(justMap).map((l) => l.choreId), ['maps']);
});

test('side work is not counted as part of the main quests', () => {
  // Story progress drives the ending trigger and the "N errands" line. A chore
  // must never make the spine look finished early or inflate the count.
  const state = createInitialState();
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  state.quests.wicks = 'done';
  state.quests.tally = 'done';
  state.quests.maps = 'done';
  state.quests.pipnote = 'done';
  state.quests.laneWake = 'done';
  state.quests.porterRound = 'done';
  const progress = storyProgress(state);
  assert.equal(progress.total, QUEST_ORDER.length);
  assert.equal(progress.done, QUEST_ORDER.length);
});

test('the epilogue never describes a quest as unfinished', () => {
  const epilogue = buildEpilogue(finished());
  const text = [
    epilogue.opening, epilogue.closing,
    ...epilogue.branches.map((b) => b.text),
    ...epilogue.sidework.map((s) => s.text),
    ...epilogue.closers.map((c) => c.text)
  ].join(' ');
  assert.equal(/need to|still waiting|not yet|find the|go and/i.test(text), false,
    'the ending should not issue instructions');
});

test('branch lines are ordered consistently', () => {
  const lines = branchLines(finished({ ledger: 'name', toll: 'waived', arrears: 'pay' }));
  assert.deepEqual(lines.map((l) => l.questId), ['ledger', 'toll', 'arrears']);
});

test('every branching quest in the game is covered by the epilogue', () => {
  // If a quest gains a branch and the ending does not know about it, the ending
  // would silently omit what the player did.
  const branching = QUEST_ORDER.filter((questId) => QUESTS[questId].doneBy);
  for (const questId of branching) {
    for (const outcome of Object.keys(QUESTS[questId].doneBy)) {
      const lines = branchLines(finished({ [questId]: outcome }));
      assert.equal(lines.length, 1, `${questId}/${outcome} must produce a line`);
    }
  }
});

test('a save with no recorded outcomes admits it instead of omitting the story', () => {
  // A game finished before branches were recorded, or a hand-edited save, has no
  // outcomes. Presenting a shorter ending as the whole story would be a quiet lie.
  const state = createInitialState();
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  assert.equal(hasAllOutcomes(state), false);
  const epilogue = buildEpilogue(state);
  assert.equal(epilogue.branches.length, 0, 'nothing is invented');
  assert.equal(epilogue.branchesUnrecorded, true, 'and the ending says so');
});

test('a fully recorded ending is not flagged as incomplete', () => {
  const state = finished({ ledger: 'name', toll: 'collected', arrears: 'pay' });
  assert.equal(hasAllOutcomes(state), true);
  const epilogue = buildEpilogue(state);
  assert.equal(epilogue.branchesUnrecorded, false);
  assert.equal(epilogue.branches.length, 3);
});

test('the ending tells the time it is actually read at', () => {
  // The ending used to say "the lanterns are lit" at noon and offer the walk
  // out "while the light is still good" at midnight. Both claims are now
  // composed from the live phase AND the lane the player actually lit, and
  // the default (no phase) leans cautious. finished() has not walked Oswin's
  // lamp round, so its lane is dark: night and dusk read the dark wording.
  const day = buildEpilogue(finished(), 'day');
  assert.equal(/lanterns are lit/.test(day.opening), false, 'a day finish has no lit lanterns');
  assert.match(day.opening, /lanterns are out until dusk/);
  assert.match(day.closing, /while the light is still good/);

  const night = buildEpilogue(finished(), 'night');
  assert.match(night.opening, /The lane is dark/, 'a fresh save at night has a dark lane');
  assert.equal(/still good/.test(night.closing), false, 'a night finish has no good light left');
  assert.match(night.closing, /in the dark/);

  const dusk = buildEpilogue(finished(), 'dusk');
  assert.match(dusk.opening, /The lane is dark/, 'a fresh save at dusk has a dark lane');
  assert.match(dusk.closing, /while the light is still good/, 'dusk still has light');

  // A player who walked the lamp round has a lit lane, and the ending says so.
  const lit = finished();
  lit.flags = { laneLanternsLit: true };
  const litNight = buildEpilogue(lit, 'night');
  assert.match(litNight.opening, /The lanterns are lit/);
  assert.match(litNight.closing, /under the lanterns/);
  const litDusk = buildEpilogue(lit, 'dusk');
  assert.match(litDusk.opening, /The lanterns are lit/);
  assert.match(litDusk.closing, /while the light is still good/);

  // With no phase, the ending is a valid string and the quest count still leads.
  const bare = buildEpilogue(finished());
  assert.match(bare.opening, /^Seven errands,/);
  assert.ok(bare.opening.length > 40 && bare.closing.length > 40);
});

test('the opening books clause follows the recorded arrears outcome', () => {
  // Round 228: the opening used to say the books were straightened whoever
  // took the arrears south, contradicting the forgive branch line.
  const paid = buildEpilogue(finished({ arrears: 'pay' })).opening;
  const forgiven = buildEpilogue(finished({ arrears: 'forgive' })).opening;
  assert.match(paid, /books are as straight as they have been in a month/);
  assert.equal(/as straight as they have been in a month/.test(forgiven), false,
    'a forgiven shortfall is not claimed as straight books');
  assert.match(forgiven, /shortfall written off/);
  assert.notEqual(paid, forgiven);

  const bare = buildEpilogue(finished()).opening;
  assert.match(bare, /books are closed for the season/);
  assert.equal(/as straight as/.test(bare), false, 'no record means no straight-books claim');
  assert.equal(/need to|still waiting|not yet|find the|go and/i.test(forgiven + bare), false);
});

test('booksClause survives junk input', () => {
  for (const junk of [null, undefined, 42, 'x', {}, { outcomes: null }, { outcomes: { arrears: 7 } }]) {
    const clause = booksClause(junk);
    assert.equal(typeof clause, 'string');
    assert.ok(clause.length > 10);
  }
  assert.match(booksClause({ outcomes: { arrears: 'pay' } }), /straight as they have been/);
});

test('the ending accepts a phase object and a clock reading as well as an id', () => {
  const fromId = buildEpilogue(finished(), 'night');
  const fromObject = buildEpilogue(finished(), { id: 'night', label: 'Night' });
  const fromClock = buildEpilogue(finished(), 150);
  assert.equal(fromId.opening, fromObject.opening);
  assert.equal(fromId.opening, fromClock.opening);
  assert.equal(fromId.closing, fromClock.closing);
});

test('memento lines stay silent unless the wished fountain coin is strictly set', () => {
  // The coin is not an errand: no quest row, only the round-287 flag. An ending
  // without the coin claims nothing, and a finished story with it remembers it.
  assert.deepEqual(mementoLines(finished()), []);
  assert.deepEqual(buildEpilogue(finished()).mementos, [], 'no coin, no memento');

  const wished = finished();
  wished.flags.fountainWish = true;
  const lines = mementoLines(wished);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].mementoId, 'fountainCoin');
  assert.match(lines[0].text, /coin/i);
  assert.match(lines[0].text, /fountain/i);
  assert.ok(lines[0].text.length > 40, 'a memento gets a real sentence');
  assert.equal(/still lies|still in the water|keep/i.test(lines[0].text), true);
});

test('a memento is never claimed from a truthy non-true flag or a hostile save', () => {
  for (const value of ['true', 1, 'yes', {}, [], 'fountainCoin', NaN]) {
    const state = finished();
    state.flags.fountainWish = value;
    assert.deepEqual(mementoLines(state), [], `flag ${JSON.stringify(value)} must not count`);
  }
  const falsy = finished();
  falsy.flags.fountainWish = false;
  assert.deepEqual(mementoLines(falsy), []);
  assert.doesNotThrow(() => mementoLines(null));
  assert.doesNotThrow(() => mementoLines(undefined));
  assert.doesNotThrow(() => mementoLines('junk'));
  assert.doesNotThrow(() => mementoLines({}));
  assert.doesNotThrow(() => mementoLines({ flags: null }));
  const hostile = { get flags() { throw new Error('flags'); } };
  assert.doesNotThrow(() => mementoLines(hostile));
  assert.deepEqual(mementoLines(hostile), []);
  const hostileFlag = finished();
  Object.defineProperty(hostileFlag, 'flags', { get() { throw new Error('flags'); } });
  assert.deepEqual(mementoLines(hostileFlag), []);
  const { flags } = wishedProxy();
  assert.deepEqual(mementoLines({ get flags() { return flags; } }), []);
});

/** A flags object whose fountainWish getter throws, to prove the guard holds. */
function wishedProxy() {
  const flags = { coins: 2 };
  Object.defineProperty(flags, 'fountainWish', { get() { throw new Error('fountainWish'); } });
  return { flags };
}

/** A flags object whose laneBuntingHitched getter throws, frozen to prove the guard holds either way. */
function hitchedProxy() {
  const flags = { coins: 2 };
  Object.defineProperty(flags, 'laneBuntingHitched', { get() { throw new Error('laneBuntingHitched'); } });
  Object.freeze(flags);
  return { flags };
}

test('the bunting memento survives junk flags and hostile saves', () => {
  // Same totality promise as the coin: a hand-edited save, a frozen flags table
  // or a getter that throws reads as "not set", never as a thrown ending.
  for (const value of ['true', 1, 'yes', {}, [], NaN, false, null, undefined]) {
    const state = finished();
    state.flags.laneBuntingHitched = value;
    assert.deepEqual(mementoLines(state), [], `flag ${JSON.stringify(value)} must not count`);
  }
  assert.doesNotThrow(() => mementoLines(null));
  assert.doesNotThrow(() => mementoLines(undefined));
  assert.doesNotThrow(() => mementoLines('junk'));
  assert.doesNotThrow(() => mementoLines({}));
  assert.doesNotThrow(() => mementoLines({ flags: null }));
  assert.doesNotThrow(() => mementoLines({ flags: [] }));
  const hostile = { get flags() { throw new Error('flags'); } };
  assert.doesNotThrow(() => mementoLines(hostile));
  assert.deepEqual(mementoLines(hostile), []);
  assert.deepEqual(mementoLines(hitchedProxy()), [], 'a throwing, frozen flag reads as absent');
  const hostileState = finished();
  Object.defineProperty(hostileState, 'flags', { get() { throw new Error('flags'); } });
  assert.deepEqual(mementoLines(hostileState), []);
});

test('the bunting memento is remembered only when the hitch flag is strictly true', () => {
  // The hitch is round 291's answer to the coin: a spent coil of rope, no quest
  // row behind it, only the one-time flag. An ending without it claims nothing.
  assert.deepEqual(mementoLines(finished()), [], 'no hitch, no memento');
  assert.deepEqual(buildEpilogue(finished()).mementos, []);

  const hitched = finished();
  hitched.flags.laneBuntingHitched = true;
  const lines = mementoLines(hitched);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].mementoId, 'buntingTaut');
  assert.match(lines[0].text, /bunting/i);
  assert.match(lines[0].text, /rope/i);
  assert.match(lines[0].text, /square/i);
  assert.ok(lines[0].text.length > 40, 'the hitch gets a real sentence');
  const wished = finished();
  wished.flags.fountainWish = true;
  const coin = mementoLines(wished).find((line) => line.mementoId === 'fountainCoin').text;
  assert.notEqual(lines[0].text, coin, 'the hitch is not the coin sentence re-worded');
  assert.equal(/coin|fountain/i.test(lines[0].text), false, 'the hitch line does not speak for the coin');
});

test('the mementos keep a fixed order and never mix with the side work', () => {
  const state = finished();
  state.quests.wicks = 'done';
  state.flags.fountainWish = true;
  const epilogue = buildEpilogue(state);
  assert.deepEqual(epilogue.sidework.map((l) => l.choreId), ['wicks']);
  assert.deepEqual(epilogue.mementos.map((l) => l.mementoId), ['fountainCoin']);
  assert.equal(epilogue.sidework.some((l) => /coin/i.test(l.text)), false);
  const a = JSON.stringify(buildEpilogue(state));
  const b = JSON.stringify(buildEpilogue(state));
  assert.equal(a, b, 'two identical runs produce the same ending, mementos included');
});

test('both mementos keep the coin first and never become a chore', () => {
  // The coin is the older round and the older flag, so it speaks first whatever
  // order the save happens to hold its keys in; the hitch follows. Neither is
  // a chore: the hitch spent a coil of rope, it did not walk an errand, so it
  // must stay out of the side work list.
  const state = finished();
  state.quests.wicks = 'done';
  state.flags.fountainWish = true;
  state.flags.laneBuntingHitched = true;
  const epilogue = buildEpilogue(state);
  assert.deepEqual(epilogue.mementos.map((l) => l.mementoId), ['fountainCoin', 'buntingTaut']);
  assert.deepEqual(epilogue.sidework.map((l) => l.choreId), ['wicks']);
  assert.equal(epilogue.sidework.some((l) => /bunting|rope/i.test(l.text)), false);
  // Reversing the key insertion order must not reorder the mementos.
  const reversed = finished();
  reversed.flags.laneBuntingHitched = true;
  reversed.flags.fountainWish = true;
  assert.deepEqual(mementoLines(reversed).map((l) => l.mementoId), ['fountainCoin', 'buntingTaut']);
  const a = JSON.stringify(buildEpilogue(state));
  const b = JSON.stringify(buildEpilogue(state));
  assert.equal(a, b, 'two identical runs produce the same ending, both mementos included');
});

/** A flags object whose laneVouched getter throws, frozen to prove the guard holds either way. */
function vouchedProxy() {
  const flags = { coins: 2 };
  Object.defineProperty(flags, 'laneVouched', { get() { throw new Error('laneVouched'); } });
  Object.freeze(flags);
  return { flags };
}

test('the vouch memento survives junk flags and hostile saves', () => {
  // Same totality promise as the coin and the hitch: a hand-edited save, a
  // frozen flags table or a getter that throws reads as "not set".
  for (const value of ['true', 1, 'yes', {}, [], NaN, false, null, undefined]) {
    const state = finished();
    state.flags.laneVouched = value;
    assert.deepEqual(mementoLines(state), [], `flag ${JSON.stringify(value)} must not count`);
  }
  assert.deepEqual(mementoLines(vouchedProxy()), [], 'a throwing, frozen flag reads as absent');
  const hostileState = finished();
  Object.defineProperty(hostileState, 'flags', { get() { throw new Error('flags'); } });
  assert.deepEqual(mementoLines(hostileState), []);
});

test('the vouch memento is remembered only when Wren actually spoke and the flag is strictly true', () => {
  // Round 293: the vouch has no quest row and no outcome, only the one-time
  // flag and the standing gain the ledger already reports. Without the vouch
  // the ending claims nothing about Wren or the lane's favour.
  assert.deepEqual(mementoLines(finished()), [], 'no vouch, no memento');
  assert.deepEqual(buildEpilogue(finished()).mementos, []);

  // Through the real round-169/170 path: a hand lends the cord, Wren takes it
  // and speaks. The memento follows the flag, never the token still in the pack.
  const state = finished();
  state.inventory = [...state.inventory, 'lane_favour'];
  assert.deepEqual(mementoLines(state), [], 'holding the cord is not yet a vouch');
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, true, result.message);
  assert.equal(state.flags[LANE_VOUCH_FLAG], true);
  const lines = mementoLines(state);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].mementoId, 'laneVouched');
  assert.match(lines[0].text, /Wren/);
  assert.match(lines[0].text, /lane/);
  assert.ok(lines[0].text.length > 40, 'the vouch gets a real sentence');
  assert.equal(/coin|fountain|bunting|rope/i.test(lines[0].text), false, 'the vouch line speaks only of itself');
  assert.equal((state.quests?.lanevouched ?? null), null, 'the vouch is no quest row');
});

test('all three mementos keep their fixed order and never become chores', () => {
  // The order is the order the rounds grew them: coin, hitch, vouch. It must
  // not depend on key insertion order, and none of the three is a chore.
  const state = finished();
  state.quests.wicks = 'done';
  state.flags.laneVouched = true;
  state.flags.fountainWish = true;
  state.flags.laneBuntingHitched = true;
  const epilogue = buildEpilogue(state);
  assert.deepEqual(epilogue.mementos.map((l) => l.mementoId), ['fountainCoin', 'buntingTaut', 'laneVouched']);
  assert.deepEqual(epilogue.sidework.map((l) => l.choreId), ['wicks']);
  assert.equal(epilogue.sidework.some((l) => /vouch|wren|favour/i.test(l.text)), false);
  assert.equal(epilogue.branches.some((l) => /vouch|Wren/i.test(l.text)), false, 'the vouch is not a branch line');
  const subset = finished();
  subset.flags.laneBuntingHitched = true;
  subset.flags.laneVouched = true;
  assert.deepEqual(mementoLines(subset).map((l) => l.mementoId), ['buntingTaut', 'laneVouched']);
  const a = JSON.stringify(buildEpilogue(state));
  const b = JSON.stringify(buildEpilogue(state));
  assert.equal(a, b, 'two identical runs produce the same ending, every memento included');
});
