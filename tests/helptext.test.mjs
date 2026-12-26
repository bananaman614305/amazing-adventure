import test from 'node:test';
import assert from 'node:assert/strict';
import {
  desktopHelpLines,
  touchHelpLines,
  helpForMode,
  helpSummary,
  dialogueKeyLine,
  dialogueKeys,
  restLabel,
  restTargetLabel
} from '../src/helptext.js';
import { CYCLE_SECONDS, PHASES, nextPhaseStart } from '../src/daynight.js';

// These are the labels that actually work in src/main.js. If a test here fails
// because a label moved, either the handler or this list is wrong -- the point
// is that both are checked, not that the handler silently renamed a key.
const KEY_LABELS = ['W A S D', 'Shift', 'E', 'J', 'C', 'L', 'G', 'M', 'P', 'Esc'];
const DESKTOP_FIRST = 'W A S D walk · mouse look · Shift run';

test('desktopHelpLines returns exactly five nonempty strings', () => {
  const lines = desktopHelpLines();
  assert.equal(lines.length, 5);
  for (const line of lines) {
    assert.equal(typeof line, 'string');
    assert.ok(line.trim().length > 0, `empty help line: ${JSON.stringify(line)}`);
  }
});

test('desktopHelpLines lists every documented key label', () => {
  const joined = desktopHelpLines().join('\n');
  for (const key of KEY_LABELS) {
    assert.ok(joined.includes(key), `missing key label: ${key}`);
  }
});

test('desktop help says what G, M and P do, matching main.js', () => {
  const joined = desktopHelpLines().join('\n');
  assert.match(joined, /G guided travel/);
  assert.match(joined, /press again to stop/);
  assert.match(joined, /M mute/);
  assert.match(joined, /P adaptive resolution/);
});

test('desktop help names C describe and L nearby', () => {
  const joined = desktopHelpLines().join('\n');
  assert.match(joined, /C describe/);
  assert.match(joined, /L nearby/);
});

test('desktop help says the bench rest lands on the next phase, not the next hour', () => {
  // restOnBench calls nextPhaseStart (src/daynight.js), which jumps to the
  // start of the next phase -- up to seven in-world hours away. The old line
  // said "the next hour", which was simply not what the code does.
  const joined = desktopHelpLines().join('\n');
  assert.match(joined, /rests to the start of the next phase/);
  assert.equal(/next hour/.test(joined), false, 'the false "next hour" claim is gone');
  assert.equal(/next hour/.test(helpSummary()), false, 'summary keeps the fixed wording');
});

test('desktop help tells the truth about Esc', () => {
  // Esc closes a conversation and a touch pause sheet; outside those it is the
  // browser releasing pointer lock, which is what shows the pause overlay. The
  // old one-word "Esc pause" implied Esc is the pause key.
  const joined = desktopHelpLines().join('\n');
  assert.match(joined, /Esc closes a conversation/);
  assert.match(joined, /releases the mouse/);
});

test('desktop help covers walk, look and run in that order', () => {
  const first = desktopHelpLines()[0];
  assert.ok(first.includes('W A S D'));
  assert.match(first, /look/);
  assert.match(first, /Shift run/);
});

test('touchHelpLines returns exactly four nonempty strings', () => {
  const lines = touchHelpLines();
  assert.equal(lines.length, 4);
  for (const line of lines) {
    assert.equal(typeof line, 'string');
    assert.ok(line.trim().length > 0, `empty help line: ${JSON.stringify(line)}`);
  }
});

test('touch help names left thumb walk and right side look', () => {
  const lines = touchHelpLines();
  assert.match(lines[0], /Left thumb/);
  assert.match(lines[0], /walk/);
  assert.match(lines[1], /right side/);
  assert.match(lines[1], /look/);
});

test('touch help names the on-screen buttons', () => {
  const joined = touchHelpLines().join('\n');
  for (const label of ['Talk', 'Journal', 'Pause', 'Where am I', 'Nearby', 'Take me', 'Read', 'Trim']) {
    assert.ok(joined.includes(label), `missing touch button: ${label}`);
  }
});

test('the action-button example list names every verb the button can say, in kind-table order', () => {
  // The list is what `interactLabel` can print (src/touch.js): npc Talk, key
  // Pick up, bench Rest, notice/jobboard Read, wicks Trim. A verb added to the
  // kind table without naming it here leaves the sheet advertising a stale set.
  assert.match(touchHelpLines()[2], /Talk, Pick up, Rest, Read, Trim/);
});

test('touch help no longer claims the action button says Talk before it says Use', () => {
  // The visible button is labelled for the action in reach (src/touch.js
  // interactLabel): "Use", "Pick up", "Rest". The old line said "Tap Talk" as
  // if that were the button's name, so a player looking for a button called
  // Talk found one called Use.
  const joined = touchHelpLines().join('\n');
  assert.equal(/Tap Talk/.test(joined), false, 'the stale "Tap Talk" name is gone');
  assert.match(joined, /names the action/i);
});

test('touch help names the sound toggle, which had no key on a phone', () => {
  const joined = touchHelpLines().join('\n');
  assert.match(joined, /mute/i);
});

test('helpForMode dispatches touch to the touch lines and desktop otherwise', () => {
  assert.deepEqual(helpForMode('touch'), touchHelpLines());
  assert.deepEqual(helpForMode('desktop'), desktopHelpLines());
});

test('helpForMode falls back to desktop for bad input', () => {
  for (const bad of [undefined, null, '', 'TOUCH', 'Touch', 0, 1, true, {}, [], () => 'touch']) {
    assert.deepEqual(helpForMode(bad), desktopHelpLines(), `bad input: ${String(bad)}`);
  }
});

test('helpSummary is one string containing every key label', () => {
  const summary = helpSummary();
  assert.equal(typeof summary, 'string');
  assert.ok(summary.length > 0);
  assert.ok(!summary.includes('\n'), 'summary should be a single line');
  for (const key of KEY_LABELS) {
    assert.ok(summary.includes(key), `summary missing key label: ${key}`);
  }
});

test('helpSummary matches the desktop help wording', () => {
  const summary = helpSummary();
  assert.match(summary, /G guided travel/);
  assert.match(summary, /M mute/);
  assert.match(summary, /P adaptive resolution/);
  assert.match(summary, /C describe/);
  assert.match(summary, /L nearby/);
});

test('every export is deterministic across calls', () => {
  assert.deepEqual(desktopHelpLines(), desktopHelpLines());
  assert.deepEqual(touchHelpLines(), touchHelpLines());
  assert.equal(helpSummary(), helpSummary());
  assert.deepEqual(helpForMode('touch'), helpForMode('touch'));
  assert.deepEqual(dialogueKeys({ choiceCount: 6 }), dialogueKeys({ choiceCount: 6 }));
  assert.equal(dialogueKeyLine({ choiceCount: 6 }), dialogueKeyLine({ choiceCount: 6 }));
  assert.equal(restLabel(70), restLabel(70));
});

test('returned arrays are copies, so mutating one does not leak into the next', () => {
  const first = desktopHelpLines();
  first.push('junk');
  first[0] = 'replaced';
  assert.equal(desktopHelpLines().length, 5);
  assert.equal(desktopHelpLines()[0], DESKTOP_FIRST);
  const touch = touchHelpLines();
  touch.length = 0;
  assert.equal(touchHelpLines().length, 4);
  const keys = dialogueKeys({ choiceCount: 3 });
  keys.length = 0;
  assert.equal(dialogueKeys({ choiceCount: 3 }).length, 4);
  assert.equal(dialogueKeys({ choiceCount: 3 })[2].key, '1–3');
});

// --- the dialogue footnote -------------------------------------------------
//
// The defect this replaces: index.html hard-coded "1–5 pick" while src/main.js
// takes /^Digit[1-9]$/ and several nodes offer more than five choices. These
// hold the module to the handler, so the footnote can never advertise a digit
// that does nothing nor hide one that works.

test('the dialogue footnote is empty on touch, where there is no key to press', () => {
  assert.equal(dialogueKeyLine({ device: 'touch', choiceCount: 6 }), '');
  assert.deepEqual(dialogueKeys({ device: 'touch', choiceCount: 6 }), []);
});

test('the pick clause is clamped to the digits the handler accepts', () => {
  assert.match(dialogueKeyLine({ device: 'keyboard', choiceCount: 4 }), /1–4 pick/);
  assert.match(dialogueKeyLine({ device: 'keyboard', choiceCount: 9 }), /1–9 pick/);
  assert.match(dialogueKeyLine({ device: 'keyboard', choiceCount: 12 }), /1–9 pick/);
  assert.equal(/1–1[0-9]/.test(dialogueKeyLine({ choiceCount: 99 })), false, 'never advertises a two-digit key');
});

test('the footnote lists exactly the keys the dialogue handler implements', () => {
  const keys = dialogueKeys({ device: 'keyboard', choiceCount: 6 }).map((entry) => entry.key);
  // src/main.js: W/ArrowUp, S/ArrowDown move the highlight; E/Enter choose;
  // Digit[1-9] choose by number; Escape closes.
  assert.deepEqual(keys, ['W / S', 'E or Enter', '1–6', 'Esc']);
  for (const label of ['select', 'confirm', 'pick', 'close']) {
    assert.ok(dialogueKeyLine({ choiceCount: 6 }).includes(label), `missing clause: ${label}`);
  }
});

test('a single-choice node gets no pick clause, because there is nothing to pick', () => {
  const keys = dialogueKeys({ device: 'keyboard', choiceCount: 1 }).map((entry) => entry.key);
  assert.deepEqual(keys, ['W / S', 'E or Enter', 'Esc']);
  assert.equal(/pick/.test(dialogueKeyLine({ choiceCount: 1 })), false);
  assert.equal(/pick/.test(dialogueKeyLine({ choiceCount: 0 })), false);
});

test('the dialogue footnote is total for junk input', () => {
  const junk = [undefined, null, '', 'TOUCH', 0, NaN, Infinity, -1, 1e9, 2.7, {}, [], () => {}];
  for (const choiceCount of junk) {
    const line = dialogueKeyLine({ device: 'keyboard', choiceCount });
    assert.equal(typeof line, 'string');
    assert.ok(!line.includes('NaN') && !line.includes('undefined'), `junk count ${String(choiceCount)}: ${line}`);
    assert.ok(!/[<>]/.test(line), `markup in footnote: ${line}`);
  }
  const hostile = {
    get device() { return 'keyboard'; },
    get choiceCount() { throw new Error('sprung'); }
  };
  const hostileLine = dialogueKeyLine(hostile);
  assert.match(hostileLine, /Esc close/, 'a throwing getter still yields the keyboard footnote');
  for (const bad of [undefined, null, 'keyboard', 0, NaN, {}, [], () => {}]) {
    assert.equal(typeof dialogueKeyLine(bad), 'string');
    assert.deepEqual(dialogueKeys(bad).map((k) => k.key), ['W / S', 'E or Enter', 'Esc'], `bad options: ${String(bad)}`);
  }
});

// --- the bench rest --------------------------------------------------------

test('the bench label names the phase the rest really lands in', () => {
  for (const phase of PHASES) {
    // One second past the phase start, so the label speaks about that phase.
    const label = restLabel(phase.start + 1);
    const target = PHASES.find((p) => p.start === nextPhaseStart(phase.start + 1));
    assert.equal(label, `rest until ${target.label.toLowerCase()}`);
    assert.equal(/hour/.test(label), false, `no hour claim from ${phase.id}: ${label}`);
  }
});

test('restTargetLabel follows nextPhaseStart, and wraps like the clock does', () => {
  assert.equal(restTargetLabel(0), 'dusk');
  assert.equal(restTargetLabel(70), 'night');
  assert.equal(restTargetLabel(105), 'day');
  // A whole cycle later is the same answer: the clock wraps.
  assert.equal(restTargetLabel(0), restTargetLabel(CYCLE_SECONDS));
  for (const junk of [undefined, null, NaN, Infinity, -Infinity, 'dusk', {}, []]) {
    assert.equal(restTargetLabel(junk), 'dusk', `junk clock ${String(junk)}`);
    assert.equal(typeof restLabel(junk), 'string');
  }
});

test('no export yields NaN, undefined or throws on any input', () => {
  const inputs = [undefined, null, '', 'desktop', 'touch', 0, NaN, Infinity, {}, []];
  for (const mode of inputs) {
    const lines = helpForMode(mode);
    assert.ok(Array.isArray(lines));
    for (const line of lines) {
      assert.equal(typeof line, 'string');
      assert.ok(!line.includes('NaN'));
      assert.ok(!line.includes('undefined'));
    }
  }
  for (const fn of [desktopHelpLines, touchHelpLines, helpSummary]) {
    const result = fn();
    assert.ok(!(typeof result === 'string' && (result.includes('NaN') || result.includes('undefined'))));
    assert.ok(result !== null && result !== undefined);
  }
});

test('help text carries no HTML markup', () => {
  const all = [...desktopHelpLines(), ...touchHelpLines(), helpSummary(), dialogueKeyLine({ choiceCount: 6 })];
  for (const line of all) {
    assert.ok(!/[<>]/.test(line), `markup in help text: ${line}`);
  }
});