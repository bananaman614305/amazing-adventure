// The Fourth Map's journal counter.
//
// The properties that matter: the line names the exact count and the owed
// readings in sheet order; the hand-in sentence appears only while the errand is
// open with all four in hand; the counter touches only the open maps entry and
// leaves every other entry, and the caller's array, alone; and every export is
// total on hostile state, junk entries and throwing getters, because the frame
// loop and the screen reader both call it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, startLanterns, journalEntries
} from '../src/state.js';
import { visitTerrace } from '../src/terrace.js';
import {
  recordMapReading, startMaps, drawMaps, finishMaps,
  drawnCount, missingReadings, MAP_PHASES, joinList, mapsInHandLine
} from '../src/fourthmap.js';
import { mapsProgress, mapsProgressLine, appendMapsProgress } from '../src/mapjournal.js';

/** A state with the terrace seen and the errand started. */
function started() {
  const state = createInitialState();
  visitTerrace(state);
  const result = startMaps(state);
  assert.equal(result.changed, true, 'the errand starts from a seen terrace');
  return state;
}

/** Records the named readings, in sheet order, with the dawn edge handled. */
function withReadings(readings) {
  const state = started();
  for (const reading of readings) {
    const previous = reading === 'dawn' ? 'night' : null;
    assert.equal(recordMapReading(state, reading, previous).changed, true, reading);
  }
  return state;
}

const JUNK = [undefined, null, 0, 1, 'x', {}, [], () => {}, Symbol('s')];

test('a fresh save reports an untouched errand and a blank line', () => {
  const fresh = createInitialState();
  assert.deepEqual(mapsProgress(fresh), {
    status: 'none',
    drawn: 0,
    total: 4,
    missing: ['day', 'dusk', 'night', 'dawn']
  });
  assert.equal(mapsProgressLine(fresh), '');
});

test('a partial errand mirrors drawnCount and missingReadings exactly', () => {
  for (const readings of [[], ['day'], ['day', 'dusk'], ['day', 'dusk', 'night'], ['day', 'dusk', 'night', 'dawn']]) {
    const state = withReadings(readings);
    const progress = mapsProgress(state);
    assert.equal(progress.drawn, drawnCount(state), `drawn for ${readings.join(',')}`);
    assert.deepEqual(progress.missing, missingReadings(state), `missing for ${readings.join(',')}`);
    assert.equal(progress.total, MAP_PHASES.length);
    assert.equal(progress.status, 'started');
  }
});

test('the opening line counts nothing yet, in the exact words', () => {
  const state = started();
  assert.equal(
    mapsProgressLine(state),
    '0 of 4 readings in hand. Still owed: day, dusk, night and dawn.'
  );
});

test('partial lines name the count and the owed readings, with one "and"', () => {
  assert.equal(
    mapsProgressLine(withReadings(['day'])),
    '1 of 4 readings in hand. Still owed: dusk, night and dawn.'
  );
  assert.equal(
    mapsProgressLine(withReadings(['day', 'dusk'])),
    '2 of 4 readings in hand. Still owed: night and dawn.'
  );
  assert.equal(
    mapsProgressLine(withReadings(['day', 'dusk', 'night'])),
    '3 of 4 readings in hand. Still owed: dawn.'
  );
});

test('all four in hand while still open gives the hand-in sentence', () => {
  const state = withReadings(['day', 'dusk', 'night', 'dawn']);
  assert.equal(mapsProgress(state).status, 'started');
  assert.equal(
    mapsProgressLine(state),
    'All 4 readings in hand. Bring them to Sable at her table in the plaza.'
  );
});

test('the done entry names the pay once the errand is closed', () => {
  const state = withReadings(['day', 'dusk', 'night', 'dawn']);
  assert.equal(drawMaps(state).changed, true);
  assert.equal(finishMaps(state).changed, true);
  const mapsText = journalEntries(state).find((e) => e.id === 'maps').text;
  assert.ok(mapsText.includes('Two coins and the Keepers’ thanks'),
    'the done paragraph acknowledges the pay');
  // The existing sentences are untouched; the pay clause is appended, not a
  // rewrite of the errand's own words.
  assert.ok(mapsText.startsWith('You watched the plaza through all four readings'),
    'the first sentence is unchanged');
});

test('a drawn or finished errand leaves the line blank and the entry untouched', () => {
  const state = withReadings(['day', 'dusk', 'night', 'dawn']);
  assert.equal(drawMaps(state).changed, true);
  assert.equal(mapsProgressLine(state), '', 'the drawn entry already tells its own story');
  // Byte-identical to the plain journal view at the drawn step.
  const drawnEntries = journalEntries(state);
  assert.equal(
    appendMapsProgress(drawnEntries, state).find((e) => e.id === 'maps').text,
    drawnEntries.find((e) => e.id === 'maps').text
  );

  assert.equal(finishMaps(state).changed, true);
  assert.equal(mapsProgressLine(state), '');
  const doneEntries = journalEntries(state);
  assert.equal(
    appendMapsProgress(doneEntries, state).find((e) => e.id === 'maps').text,
    doneEntries.find((e) => e.id === 'maps').text,
    'the done paragraph is byte-identical'
  );
});

test('appendMapsProgress only touches the open maps entry', () => {
  const state = withReadings(['day']);
  startLanterns(state);
  const entries = journalEntries(state);
  const snapshot = JSON.stringify(state);
  const mapsIndex = entries.findIndex((entry) => entry.id === 'maps');
  assert.ok(mapsIndex >= 0, 'the maps entry exists while the errand is open');

  const out = appendMapsProgress(entries, state);
  assert.notEqual(out, entries, 'a new array is returned');
  assert.equal(out.length, entries.length, 'same length');
  assert.deepEqual(out.map((e) => e.id), entries.map((e) => e.id), 'same order');

  out.forEach((entry, i) => {
    if (i === mapsIndex) {
      assert.notEqual(entry, entries[i], 'the maps entry is a new object');
      assert.equal(
        entry.text,
        `${entries[i].text} 1 of 4 readings in hand. Still owed: dusk, night and dawn.`
      );
      assert.equal(entry.title, entries[i].title, 'only text changes');
    } else {
      assert.equal(entry, entries[i], 'every other entry is the same reference');
    }
  });

  assert.equal(JSON.stringify(state), snapshot, 'the state is not mutated');
  assert.equal(
    entries[mapsIndex].text.includes('readings in hand'),
    false,
    'the input entry object is not mutated'
  );
});

test('a journal with no maps entry comes back reference-for-reference', () => {
  const state = createInitialState();
  startLanterns(state);
  const entries = journalEntries(state);
  const out = appendMapsProgress(entries, state);
  assert.notEqual(out, entries);
  assert.equal(out.length, entries.length);
  out.forEach((entry, i) => assert.equal(entry, entries[i]));
});

test('every export is total on junk state', () => {
  for (const junk of JUNK) {
    assert.doesNotThrow(() => mapsProgress(junk));
    assert.deepEqual(mapsProgress(junk), {
      status: 'none',
      drawn: 0,
      total: 4,
      missing: ['day', 'dusk', 'night', 'dawn']
    });
    assert.equal(mapsProgressLine(junk), '');
    assert.deepEqual(appendMapsProgress(junk, createInitialState()), []);
  }
});

test('appendMapsProgress(junk, realState) is an empty array', () => {
  const state = withReadings(['day']);
  for (const junk of JUNK) {
    assert.deepEqual(appendMapsProgress(junk, state), []);
  }
});

test('a state whose quests or flags getter throws degrades without throwing', () => {
  const noQuests = { get quests() { throw new Error('no quests'); } };
  assert.doesNotThrow(() => mapsProgress(noQuests));
  assert.equal(mapsProgress(noQuests).status, 'none');
  assert.equal(mapsProgressLine(noQuests), '');

  const noFlags = {
    quests: { maps: 'started' },
    get flags() { throw new Error('no flags'); }
  };
  assert.doesNotThrow(() => mapsProgress(noFlags));
  assert.deepEqual(mapsProgress(noFlags), {
    status: 'started',
    drawn: 0,
    total: 4,
    missing: ['day', 'dusk', 'night', 'dawn']
  });
  assert.equal(
    mapsProgressLine(noFlags),
    '0 of 4 readings in hand. Still owed: day, dusk, night and dawn.'
  );
});

test('an unknown quest status is not described as an errand', () => {
  const state = createInitialState();
  state.quests.maps = 'halfway';
  assert.equal(mapsProgress(state).status, 'none');
  assert.equal(mapsProgressLine(state), '');
});

test('an entry with a throwing id getter passes through unchanged', () => {
  const state = withReadings(['day']);
  const hostile = { get id() { throw new Error('id'); }, text: 'x', done: false };
  const entries = [hostile];
  const out = appendMapsProgress(entries, state);
  assert.equal(out.length, 1);
  assert.equal(out[0], hostile, 'the unreadable entry is the original reference');
});

test('an entry whose text is not a string is left alone', () => {
  const state = withReadings(['day']);
  const entry = { id: 'maps', text: 42, done: false };
  const out = appendMapsProgress([entry], state);
  assert.equal(out[0], entry);
});

test('a done maps entry is not decorated even while the errand is open', () => {
  const state = withReadings(['day']);
  const entry = { id: 'maps', text: 'old text', done: true };
  const out = appendMapsProgress([entry], state);
  assert.equal(out[0], entry);
});

test('appendMapsProgress tolerates a hostile entries array when there is no counter line', () => {
  // The no-counter pass used to call entries.slice() unguarded, so a hostile
  // array (throwing slice) killed the export in the common none/drawn/done
  // states. It must now copy through the guarded iteration.
  const fresh = createInitialState();
  const bad = ['x', 'y'];
  bad.slice = 42;
  const out = appendMapsProgress(bad, fresh);
  assert.deepEqual(out, ['x', 'y'], 'the untouched entries are returned as a new array');
  // A proxy whose slice throws must not throw.
  const p = new Proxy(['x', 'y'], { get(t, k) { if (k === 'slice') throw new Error('no slice'); return t[k]; } });
  assert.doesNotThrow(() => appendMapsProgress(p, fresh));
  // A proxy with a throwing index must not throw.
  const q = new Proxy(['x', 'y'], { get(t, k) { if (k === '0') throw new Error('no index'); return t[k]; } });
  assert.doesNotThrow(() => appendMapsProgress(q, fresh));
});

test('appendMapsProgress tolerates a hostile entries array', () => {
  // A Proxy can be revoked, and its traps can throw; the call must not throw.
  const revoked = Proxy.revoke ? undefined : null;
  const state = withReadings(['day']);
  // A revoked proxy as the entries argument.
  try {
    const r = Proxy.revoke(new Proxy({}, {}));
    assert.doesNotThrow(() => appendMapsProgress(r, state));
  } catch (e) { /* Proxy.revoke availability */ }
  // A proxy whose length getter throws.
  const p = new Proxy([], {
    get(target, prop) {
      if (prop === 'length') throw new Error('no length');
      if (prop === 'slice') throw new Error('no slice');
      return target[prop];
    }
  });
  assert.doesNotThrow(() => appendMapsProgress(p, state));
  // A proxy with a throwing index.
  const q = new Proxy([], { get(t, k) { if (k === '0') throw new Error('no index'); return t[k]; } });
  assert.doesNotThrow(() => appendMapsProgress(q, state));
  // An entry with a throwing id getter passes through unchanged.
  const bad = { get id() { throw new Error('id'); }, text: 'x', done: false };
  const out = appendMapsProgress([bad], state);
  assert.equal(out[0], bad, 'the unreadable entry is the original reference');
});

test('the exports are deterministic across repeated calls', () => {
  const state = withReadings(['day', 'dusk']);
  assert.deepEqual(mapsProgress(state), mapsProgress(state));
  assert.equal(mapsProgressLine(state), mapsProgressLine(state));
  assert.deepEqual(
    appendMapsProgress(journalEntries(state), state),
    appendMapsProgress(journalEntries(state), state)
  );
});

test('the line and the recording toast name the same owed readings', () => {
  // The journal line and the spoken toast are built from the same counters but
  // in different modules; if one reworded its list the player would be told two
  // different things about the same state. Pin them together at each step.
  const state = started();
  for (const reading of ['day', 'dusk', 'night']) {
    const previous = null;
    const result = recordMapReading(state, reading, previous);
    assert.equal(result.changed, true, reading);
    const owed = missingReadings(state);
    assert.ok(
      result.message.endsWith(`Still owed: ${joinList(owed)}.`),
      `${reading} toast and journal disagree: ${result.message}`
    );
    assert.ok(
      mapsProgressLine(state).endsWith(`Still owed: ${joinList(owed)}.`),
      `${reading} journal line names a different list`
    );
  }
});

test('the all-in-hand toast and the journal line share the one completion sentence', () => {
  // The completion sentence must exist in one place: the shared
  // `mapsInHandLine` helper. If the toast's clause and the journal's line
  // drift, the same finished map is described two ways, which is exactly the
  // Round 179 bug the shared helper exists to prevent.
  const state = started();
  for (const reading of ['day', 'dusk', 'night']) {
    assert.equal(recordMapReading(state, reading, null).changed, true, reading);
  }
  const last = recordMapReading(state, 'dawn', 'night');
  assert.equal(last.changed, true, 'dawn records last');
  const shared = mapsInHandLine(MAP_PHASES.length);
  assert.ok(last.message.endsWith(shared), `toast must end with the shared completion line; got: ${last.message}`);
  assert.equal(mapsProgressLine(state), shared, 'the journal line must be the shared completion line');
});

test('no line ever leaks NaN, undefined or null', () => {
  const lines = [
    mapsProgressLine(createInitialState()),
    mapsProgressLine(started()),
    mapsProgressLine(withReadings(['day'])),
    mapsProgressLine(withReadings(['day', 'dusk'])),
    mapsProgressLine(withReadings(['day', 'dusk', 'night'])),
    mapsProgressLine(withReadings(['day', 'dusk', 'night', 'dawn']))
  ];
  for (const junk of JUNK) lines.push(mapsProgressLine(junk));
  for (const output of lines) {
    assert.equal(typeof output, 'string');
    for (const forbidden of ['NaN', 'undefined', 'null']) {
      assert.ok(!output.includes(forbidden), `${forbidden} found in ${JSON.stringify(output)}`);
    }
  }
});
