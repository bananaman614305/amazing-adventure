// The journal and the ending are drawn as DOM text, which a screen reader never
// hears. These tests hold the spoken versions to the exact words the panels
// show, and to the two promises the module makes: it never throws on a hostile
// payload, and it never emits 'NaN', 'undefined' or 'null' into the live region.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  journalAnnouncement,
  journalClosedAnnouncement,
  epilogueAnnouncement,
  epilogueClosedAnnouncement,
  screenAnnouncement
} from '../src/screenannounce.js';
import { createInitialState, QUEST_ORDER, startLanterns, startKey, addPerk } from '../src/state.js';
import { visitTerrace } from '../src/terrace.js';
import { startMaps, recordMapReading } from '../src/fourthmap.js';
import { buildEpilogue } from '../src/epilogue.js';

const JOURNAL_EMPTY = 'Journal. No quests yet. Talk to the people in the plaza.';
const JOURNAL_UNREADABLE = 'Journal. Nothing is written down yet.';
const UNRECORDED = 'Some of what you did here was not written down, and the record of it is gone.';

/** A finished game with every branch recorded and some standing. */
function finished(overrides = {}) {
  const state = createInitialState();
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  state.outcomes = { ledger: 'name', toll: 'collected', arrears: 'pay' };
  state.reputation = { keepers: 80, trade: 40, watch: -40 };
  return Object.assign(state, overrides);
}

test('an empty journal speaks the exact empty-panel sentence', () => {
  const state = createInitialState();
  assert.equal(journalAnnouncement(state), JOURNAL_EMPTY);
  assert.equal(journalAnnouncement(state), 'Journal. No quests yet. Talk to the people in the plaza.');
});

test('a journal whose non-finite counts are guarded falls back cleanly', () => {
  // The state view itself throws on a missing quest table; the fallback is the
  // same neutral sentence, never a half-built summary containing NaN.
  const state = createInitialState();
  state.quests.lanterns = 'started';
  state.quests = null;
  assert.equal(journalAnnouncement(state), JOURNAL_UNREADABLE);
});

test('a known active quest gives the exact summary line', () => {
  const state = createInitialState();
  startLanterns(state);
  assert.equal(
    journalAnnouncement(state),
    'Journal. 1 active quest, 0 completed. The Failing Lantern: Mara says the north lantern is failing. Oswin sells the only oil in the plaza. ' +
    'Next: Ask Oswin at the market stall for the only oil in the plaza.'
  );
});

test('quest counts pluralise correctly for zero, one and many active quests', () => {
  const none = createInitialState();
  none.quests.lanterns = 'done';
  assert.equal(
    journalAnnouncement(none),
    'Journal. 0 active quests, 1 completed. The Failing Lantern: done.'
  );

  const one = createInitialState();
  startLanterns(one);
  assert.match(journalAnnouncement(one), /^Journal\. 1 active quest, 0 completed\. /);

  const many = createInitialState();
  startLanterns(many);
  startKey(many);
  const text = journalAnnouncement(many);
  assert.match(text, /^Journal\. 2 active quests, 0 completed\. /);
  assert.ok(text.includes('The Failing Lantern:'), 'first active quest is read');
  assert.ok(text.includes('Halden’s Missing Key:'), 'second active quest is read');
});

test('the spoken journal carries the Fourth Map counter the written one shows', () => {
  // Spoken and written must agree: the screen reader reads the same appended
  // sentence the journal panel prints, not just the static how-to text.
  const state = createInitialState();
  visitTerrace(state);
  assert.equal(startMaps(state).changed, true);
  assert.equal(recordMapReading(state, 'day', null).changed, true);
  const text = journalAnnouncement(state);
  assert.ok(
    text.includes('1 of 4 readings in hand. Still owed:'),
    `spoken journal missing the counter: ${text}`
  );
  assert.ok(text.includes('The Fourth Map:'), 'the map entry is still read by title');
});

test('a completed quest is announced as done rather than repeating its paragraph', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  const text = journalAnnouncement(state);
  assert.ok(text.includes('The Failing Lantern: done.'));
  assert.equal(text.includes('burn all night'), false, 'the resolution paragraph is not repeated');
});

test('the journal summary matches the real journal views for a mixed state', () => {
  const state = createInitialState();
  state.quests.lanterns = 'done';
  state.quests.key = 'started';
  assert.equal(
    journalAnnouncement(state),
    'Journal. 1 active quest, 1 completed. The Failing Lantern: done. ' +
    'Halden’s Missing Key: Halden dropped the brass gate key near the crates south-east of the fountain. ' +
    'Next: Look for the brass key in the grass by the crates south-east of the fountain.'
  );
});

test('a malformed state falls back to the unreadable sentence instead of throwing', () => {
  for (const bad of [null, undefined, 5, 'state', true, Symbol('s'), {}]) {
    assert.equal(journalAnnouncement(bad), JOURNAL_UNREADABLE, `state ${String(bad)}`);
  }
});

test('a state whose quest table throws a getter still yields the fallback', () => {
  const hostile = { get quests() { throw new Error('no quests'); } };
  assert.doesNotThrow(() => journalAnnouncement(hostile));
  assert.equal(journalAnnouncement(hostile), JOURNAL_UNREADABLE);
});

test('the spoken journal names the favours the panel lists', () => {
  // The panel gained a "Favours" section; a blind player must hear the same
  // section a sighted player sees, appended after the quest entries.
  const state = createInitialState();
  startLanterns(state);
  addPerk(state, 'oswin_favour', true);
  const text = journalAnnouncement(state);
  assert.ok(
    text.endsWith('Favours: Oswin’s Favour.'),
    `spoken journal must end with the favours: ${text}`
  );
  assert.ok(text.startsWith('Journal. 1 active quest, 0 completed. '), 'the summary still leads');
});

test('the same journal without favours is byte-identical to before', () => {
  const state = createInitialState();
  startLanterns(state);
  assert.equal(
    journalAnnouncement(state),
    'Journal. 1 active quest, 0 completed. The Failing Lantern: Mara says the north lantern is failing. Oswin sells the only oil in the plaza. ' +
    'Next: Ask Oswin at the market stall for the only oil in the plaza.'
  );
  assert.equal(journalAnnouncement(state).includes('Favours'), false);
});

test('a malformed perk table neither throws nor changes the quest summary', () => {
  // A throwing `perks` getter must read as "no favours", not take the whole
  // journal down. Merged with defineProperty so the getter survives the merge
  // instead of being invoked at setup.
  const state = createInitialState();
  startLanterns(state);
  const baseline = journalAnnouncement(state);
  Object.defineProperty(state, 'perks', {
    get() { throw new Error('x'); },
    configurable: true
  });
  assert.doesNotThrow(() => journalAnnouncement(state));
  assert.equal(journalAnnouncement(state), baseline, 'the quest summary is unchanged');
  assert.equal(journalAnnouncement(state).includes('Favours'), false);
});

test('the journal close announcement is the exact sentence', () => {
  assert.equal(journalClosedAnnouncement(), 'Journal closed.');
});

test('a realistic epilogue is spoken in panel order: opening, branches, side work, closers, closing', () => {
  const state = finished();
  state.quests.wicks = 'done';
  state.quests.tally = 'done';
  const epilogue = buildEpilogue(state);
  assert.ok(epilogue, 'the finished game has an ending');
  assert.equal(epilogue.branches.length, 3);
  assert.equal(epilogue.sidework.length, 2);
  assert.equal(epilogue.closers.length, 3);
  assert.equal(epilogue.branchesUnrecorded, false);

  const expected = [
    'The plaza at closing.',
    epilogue.opening,
    ...epilogue.branches.map((branch) => branch.text),
    ...epilogue.sidework.map((work) => work.text),
    ...epilogue.closers.map((closer) => `${closer.name}. ${closer.text}`),
    epilogue.closing
  ].join(' ');
  assert.equal(epilogueAnnouncement(epilogue), expected);
});

test('a recorded ending never claims its choices went unrecorded', () => {
  const epilogue = buildEpilogue(finished());
  assert.equal(epilogue.branchesUnrecorded, false);
  assert.equal(epilogueAnnouncement(epilogue).includes(UNRECORDED), false);
});

test('an ending with unrecorded choices appends the admission last', () => {
  const state = createInitialState();
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  const epilogue = buildEpilogue(state);
  assert.equal(epilogue.branchesUnrecorded, true);
  assert.equal(epilogue.branches.length, 0);
  const spoken = epilogueAnnouncement(epilogue);
  assert.ok(spoken.startsWith('The plaza at closing. '), 'starts with the header');
  assert.ok(spoken.endsWith(UNRECORDED), 'closes with the admission');
});

test('a closer is introduced by its own name, falling back to Keepers when unnamed', () => {
  assert.equal(
    epilogueAnnouncement({ closers: [{ name: 'Mara', text: 'She nods.' }] }),
    'The plaza at closing. Mara. She nods.'
  );
  assert.equal(
    epilogueAnnouncement({ closers: [{ text: 'She nods.' }] }),
    'The plaza at closing. Keepers. She nods.'
  );
  assert.equal(
    epilogueAnnouncement({ closers: [{ name: '   ', text: 'She nods.' }] }),
    'The plaza at closing. Keepers. She nods.'
  );
});

test('missing and blank fields are skipped rather than spoken as blanks', () => {
  const epilogue = {
    opening: '   ',
    branches: [{ text: '  ' }, {}, { text: 'A branch.' }],
    sidework: [null, { text: 'Side work.' }],
    closers: [{ name: '  ', text: 'A closer.' }],
    closing: '\n'
  };
  assert.equal(
    epilogueAnnouncement(epilogue),
    'The plaza at closing. A branch. Side work. Keepers. A closer.'
  );
});

test('a null or blank epilogue speaks nothing', () => {
  for (const blank of [null, undefined, '', '   ', 0, false, [], {}, { opening: '  ', closing: '  ' }]) {
    assert.equal(epilogueAnnouncement(blank), '', `epilogue ${JSON.stringify(blank)}`);
  }
});

test('a hostile epilogue with throwing getters does not throw', () => {
  const hostile = {
    get opening() { throw new Error('opening'); },
    get branches() { throw new Error('branches'); },
    get sidework() { throw new Error('sidework'); },
    get closers() { throw new Error('closers'); },
    get closing() { throw new Error('closing'); },
    get branchesUnrecorded() { throw new Error('flag'); }
  };
  assert.doesNotThrow(() => epilogueAnnouncement(hostile));
  assert.equal(epilogueAnnouncement(hostile), '');
});

test('a closer whose text getter throws is skipped, not fatal', () => {
  const epilogue = { closers: [{ get text() { throw new Error('text'); } }, { text: 'A real line.' }] };
  assert.equal(epilogueAnnouncement(epilogue), 'The plaza at closing. Keepers. A real line.');
});

test('the epilogue close announcement is the exact sentence', () => {
  assert.equal(epilogueClosedAnnouncement(), 'Back to the plaza.');
});

test('screenAnnouncement dispatches all four kinds and silences unknown ones', () => {
  const state = createInitialState();
  startLanterns(state);
  const epilogue = buildEpilogue(finished());
  assert.equal(screenAnnouncement('journal', { state }), journalAnnouncement(state));
  assert.equal(screenAnnouncement('journal-closed', {}), 'Journal closed.');
  assert.equal(screenAnnouncement('epilogue', { epilogue }), epilogueAnnouncement(epilogue));
  assert.equal(screenAnnouncement('epilogue-closed', {}), 'Back to the plaza.');
  for (const kind of ['nope', '', undefined, null, 0, Symbol('k')]) {
    assert.equal(screenAnnouncement(kind, { state }), '');
  }
});

test('screenAnnouncement coerces null and non-object payloads to an empty object', () => {
  assert.equal(screenAnnouncement('journal', null), JOURNAL_UNREADABLE);
  assert.equal(screenAnnouncement('journal', 'x'), JOURNAL_UNREADABLE);
  assert.equal(screenAnnouncement('epilogue', null), '');
  assert.equal(screenAnnouncement('epilogue', 5), '');
  assert.equal(screenAnnouncement('journal-closed', undefined), 'Journal closed.');
  assert.equal(screenAnnouncement('epilogue-closed', undefined), 'Back to the plaza.');
});

test('screenAnnouncement reads a state or epilogue through a hostile getter safely', () => {
  const payload = { get state() { throw new Error('state'); }, get epilogue() { throw new Error('epilogue'); } };
  assert.doesNotThrow(() => screenAnnouncement('journal', payload));
  assert.equal(screenAnnouncement('journal', payload), JOURNAL_UNREADABLE);
  assert.equal(screenAnnouncement('epilogue', payload), '');
});

test('every export is deterministic across repeated calls', () => {
  const state = createInitialState();
  startLanterns(state);
  const epilogue = buildEpilogue(finished());
  assert.equal(journalAnnouncement(state), journalAnnouncement(state));
  assert.equal(journalClosedAnnouncement(), journalClosedAnnouncement());
  assert.equal(epilogueAnnouncement(epilogue), epilogueAnnouncement(epilogue));
  assert.equal(epilogueClosedAnnouncement(), epilogueClosedAnnouncement());
  assert.equal(screenAnnouncement('journal', { state }), screenAnnouncement('journal', { state }));
});

test('no announcement ever leaks NaN, undefined or null', () => {
  const epilogue = buildEpilogue(finished());
  const outputs = [
    journalAnnouncement(createInitialState()),
    journalAnnouncement({}),
    journalAnnouncement(null),
    journalClosedAnnouncement(),
    epilogueAnnouncement(epilogue),
    epilogueAnnouncement(null),
    epilogueAnnouncement({ closers: [{ text: 'x' }] }),
    epilogueClosedAnnouncement(),
    screenAnnouncement('journal', null),
    screenAnnouncement('epilogue', { epilogue })
  ];
  for (const output of outputs) {
    assert.equal(typeof output, 'string');
    for (const forbidden of ['NaN', 'undefined', 'null']) {
      assert.ok(!output.includes(forbidden), `${forbidden} found in ${JSON.stringify(output)}`);
    }
  }
});

test('the spoken journal carries each open step\'s next move, never a done quest\'s', () => {
  // The panel prints the objective under every open entry and none under a
  // finished one; the spoken journal must agree line for line.
  const state = createInitialState();
  state.quests.lanterns = 'oil_bought';
  state.quests.key = 'done';
  const text = journalAnnouncement(state);
  assert.ok(text.includes('The Failing Lantern:'), 'the open quest is read');
  assert.ok(text.includes('Next: Take the oil to Mara by the fountain.'),
    `open step objective is spoken: ${text}`);
  assert.equal(text.includes('Halden’s Missing Key: done. Next:'), false,
    'a done quest carries no next move');
  // One "Next:" per open entry, never one per done entry.
  assert.equal((text.match(/Next:/g) || []).length, 1, text);
});

test('a step whose objective is unknown leaves the journal readable', () => {
  // A hand-edited save can hold a status the OBJECTIVES table does not know.
  // stepObjective is total and returns '', so the journal still reads the prose
  // rather than dropping the whole entry or inventing an instruction.
  const state = createInitialState();
  startLanterns(state);
  state.quests.lanterns = 'halfway-ish';
  assert.doesNotThrow(() => journalAnnouncement(state));
  const text = journalAnnouncement(state);
  assert.ok(text.includes('The Failing Lantern:'), text);
  assert.equal(text.includes('Next:'), false, text);
});

test('the spoken journal carries the trimmed-lamp night only in the lit window', () => {
  // Round 223: the written panel appends the trimmed-night sentence to the wick
  // entry through appendWicksNight; the spoken journal takes the same path and
  // the phase from its payload, so the two views cannot disagree.
  // The wick round is open at the 'trimmed' step when the trim is burning; a
  // done entry is shortened to 'done.' by the spoken journal, as for any quest.
  const state = createInitialState();
  state.quests.wicks = 'trimmed';
  state.flags.wicksTrimmed = true;
  const atDusk = journalAnnouncement(state, 'dusk');
  assert.ok(atDusk.includes('The plaza lanterns are trimmed and burning steady tonight.'), atDusk);
  assert.equal(journalAnnouncement(state, 'day').includes('trimmed and burning'),
    false, 'a stale flag by day speaks no night claim');
  assert.equal(journalAnnouncement(state).includes('trimmed and burning'),
    false, 'no phase means no claim');
  // The payload path the toggle uses carries the phase through.
  const viaPayload = screenAnnouncement('journal', { state, phase: 'night' });
  assert.ok(viaPayload.includes('trimmed and burning steady tonight.'), viaPayload);
  // Junk phase in the payload degrades, never throws.
  assert.doesNotThrow(() => screenAnnouncement('journal', { state, phase: null }));
});

test('a wished fountain coin is spoken after the side work and before the closers', () => {
  const state = finished();
  state.quests.wicks = 'done';
  state.flags.fountainWish = true;
  const epilogue = buildEpilogue(state);
  assert.equal(epilogue.mementos.length, 1);
  const expected = [
    'The plaza at closing.',
    epilogue.opening,
    ...epilogue.branches.map((branch) => branch.text),
    ...epilogue.sidework.map((work) => work.text),
    ...epilogue.mementos.map((work) => work.text),
    ...epilogue.closers.map((closer) => `${closer.name}. ${closer.text}`),
    epilogue.closing
  ].join(' ');
  assert.equal(epilogueAnnouncement(epilogue), expected);
  // No coin, no memento sentence in the spoken ending either.
  assert.equal(epilogueAnnouncement(buildEpilogue(finished())).includes('plaza fountain'), false);
});

test('a hitched bunting memento is spoken after the coin and before the closers', () => {
  // Round 291: the hitch joins the coin as a memento. Both are spoken after the
  // side work, coin first because it is the older round, and both stay ahead of
  // the faction closers that close the panel.
  const state = finished();
  state.quests.wicks = 'done';
  state.flags.fountainWish = true;
  state.flags.laneBuntingHitched = true;
  const epilogue = buildEpilogue(state);
  assert.deepEqual(epilogue.mementos.map((line) => line.mementoId), ['fountainCoin', 'buntingTaut']);
  const expected = [
    'The plaza at closing.',
    epilogue.opening,
    ...epilogue.branches.map((branch) => branch.text),
    ...epilogue.sidework.map((work) => work.text),
    ...epilogue.mementos.map((work) => work.text),
    ...epilogue.closers.map((closer) => `${closer.name}. ${closer.text}`),
    epilogue.closing
  ].join(' ');
  assert.equal(epilogueAnnouncement(epilogue), expected);

  const spoken = epilogueAnnouncement(epilogue);
  const coin = spoken.indexOf(epilogue.mementos[0].text);
  const bunting = spoken.indexOf(epilogue.mementos[1].text);
  const sidework = spoken.indexOf(epilogue.sidework[0].text);
  const closer = spoken.indexOf(epilogue.closers[0].name);
  assert.ok(sidework < coin && coin < bunting && bunting < closer,
    'side work, then the coin, then the bunting, then the closers');
  assert.equal(epilogueAnnouncement(buildEpilogue(finished())).includes('bunting'), false,
    'no hitch, no bunting sentence');
});

test('a hostile mementos getter does not throw the spoken ending', () => {
  const epilogue = {
    opening: 'Opening.',
    get mementos() { throw new Error('mementos'); },
    closing: 'Closing.'
  };
  assert.doesNotThrow(() => epilogueAnnouncement(epilogue));
  assert.equal(epilogueAnnouncement(epilogue), 'The plaza at closing. Opening. Closing.');
});

test('a vouch memento is spoken after the bunting and before the closers', () => {
  // Round 293: the vouch is the third memento. It is spoken after the side
  // work, in round order (coin, hitch, vouch), and stays ahead of the closers.
  const state = finished();
  state.quests.wicks = 'done';
  state.flags.fountainWish = true;
  state.flags.laneBuntingHitched = true;
  state.flags.laneVouched = true;
  const epilogue = buildEpilogue(state);
  assert.deepEqual(epilogue.mementos.map((line) => line.mementoId), ['fountainCoin', 'buntingTaut', 'laneVouched']);
  const spoken = epilogueAnnouncement(epilogue);
  const coin = spoken.indexOf(epilogue.mementos[0].text);
  const bunting = spoken.indexOf(epilogue.mementos[1].text);
  const vouch = spoken.indexOf(epilogue.mementos[2].text);
  const closer = spoken.indexOf(epilogue.closers[0].name);
  assert.ok(coin > 0 && coin < bunting && bunting < vouch && vouch < closer,
    'coin, then the bunting, then the vouch, then the closers');
  // Without the vouch the ending may still name Wren through the ledger branch
  // line, so the check is that the vouch's own sentence is never spoken.
  const plain = buildEpilogue(finished());
  assert.deepEqual(plain.mementos, []);
  const spokenPlain = epilogueAnnouncement(plain);
  assert.equal(spokenPlain.includes(epilogue.mementos[2].text), false, 'no vouch, no vouch sentence');
  assert.equal(/spoke your name|knotted through her ledger/i.test(spokenPlain), false, 'no vouch, no cord sentence');
});
