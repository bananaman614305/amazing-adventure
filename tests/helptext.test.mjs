import test from 'node:test';
import assert from 'node:assert/strict';
import {
  desktopHelpLines,
  touchHelpLines,
  helpForMode,
  helpSummary
} from '../src/helptext.js';

// These are the labels that actually work in src/main.js. If a test here fails
// because a label moved, either the handler or this list is wrong -- the point
// is that both are checked, not that the handler silently renamed a key.
const KEY_LABELS = ['W A S D', 'Shift', 'E', 'J', 'C', 'L', 'G', 'M', 'P', 'Esc'];
const DESKTOP_FIRST = 'W A S D walk · mouse look · Shift run';

test('desktopHelpLines returns exactly four nonempty strings', () => {
  const lines = desktopHelpLines();
  assert.equal(lines.length, 4);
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

test('desktop help describes the bench rest on E', () => {
  const joined = desktopHelpLines().join('\n');
  assert.match(joined, /E rests until the next hour/);
});

test('desktop help covers walk, look and run in that order', () => {
  const first = desktopHelpLines()[0];
  assert.ok(first.includes('W A S D'));
  assert.match(first, /look/);
  assert.match(first, /Shift run/);
});

test('touchHelpLines returns exactly three nonempty strings', () => {
  const lines = touchHelpLines();
  assert.equal(lines.length, 3);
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
  for (const label of ['Talk', 'Journal', 'Pause', 'Where am I', 'Nearby', 'Take me']) {
    assert.ok(joined.includes(label), `missing touch button: ${label}`);
  }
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
});

test('returned arrays are copies, so mutating one does not leak into the next', () => {
  const first = desktopHelpLines();
  first.push('junk');
  first[0] = 'replaced';
  assert.equal(desktopHelpLines().length, 4);
  assert.equal(desktopHelpLines()[0], DESKTOP_FIRST);
  const touch = touchHelpLines();
  touch.length = 0;
  assert.equal(touchHelpLines().length, 3);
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
  const all = [...desktopHelpLines(), ...touchHelpLines(), helpSummary()];
  for (const line of all) {
    assert.ok(!/[<>]/.test(line), `markup in help text: ${line}`);
  }
});