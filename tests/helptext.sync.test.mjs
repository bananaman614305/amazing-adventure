// The help text shown on the start screen and the help text declared to a host
// must be the same words: both are rendered from src/helptext.js, and this test
// refuses a copy that was edited in only one place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { desktopHelpLines, touchHelpLines, helpSummary, dialogueKeyLine } from '../src/helptext.js';
import { buildManifest } from '../src/manifest.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const INDEX = readFileSync(join(ROOT, 'index.html'), 'utf8');
const MAIN = readFileSync(join(ROOT, 'src', 'main.js'), 'utf8');

/** Strip the line breaks and HTML spacing the overlay uses for display. */
function overlayText(id) {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const match = html.match(new RegExp(`<p class="controls[^"]*" id="${id}">([\\s\\S]*?)</p>`));
  assert.ok(match, `overlay paragraph ${id} exists`);
  return match[1].replace(/<br\s*\/?>/gi, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

test('the manifest control strings come from the help module', () => {
  const m = buildManifest();
  assert.equal(m.controls.desktop, helpSummary());
  assert.equal(m.controls.touch, touchHelpLines().join(' · '));
});

test('the desktop overlay says the same shortcuts as the module', () => {
  const shown = overlayText('overlay-controls-desktop');
  for (const line of desktopHelpLines()) {
    assert.ok(shown.includes(line.replace(/\s+/g, ' ')), `overlay omits: ${line}`);
  }
});

test('the touch overlay says the same controls as the module', () => {
  const shown = overlayText('overlay-controls-touch');
  for (const line of touchHelpLines()) {
    assert.ok(shown.includes(line.replace(/\s+/g, ' ')), `overlay omits: ${line}`);
  }
});

test('the README documents every keyboard shortcut the module lists', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  for (const key of ['W A S D', 'Shift', 'E', 'J', 'C', 'L', 'G', 'M', 'P', 'Esc']) {
    assert.ok(readme.includes(key), `README omits the ${key} shortcut`);
  }
  assert.equal(/R on the bench/.test(readme), false, 'the stale R-to-rest claim is gone');
});

// The dialogue footnote used to be a copy of the handler's keys written by hand
// in index.html, and it had drifted: "1–5 pick" while the handler takes 1–9 and
// nodes offer six options. These refuse the copy coming back.

test('the dialogue footnote is rendered, not written into the markup', () => {
  const foot = INDEX.match(/<div class="foot"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(foot, 'the dialogue footnote element exists');
  assert.equal(foot[1].trim(), '', `index.html writes the footnote by hand: ${foot[1].trim()}`);
  assert.match(INDEX, /<div class="foot" id="dialogue-foot" hidden><\/div>/, 'the footnote carries an id and starts hidden');
  assert.equal(/\d+–\d+ pick/.test(INDEX), false, 'no hard-coded digit range is left in index.html');
});

test('main.js fills the footnote from the module and hides it when empty', () => {
  assert.match(MAIN, /dialogueKeyLine\(\{/, 'renderNode asks the module for the footnote');
  assert.match(MAIN, /dialogueFoot\.hidden = line === ''/, 'an empty footnote hides the element');
});

test('the device-dependent overlay rules cannot outrank each other', () => {
  // CSS cascade, checked as text because the bug is one of ORDER and specificity,
  // not of values: `.touch-only { display: initial }` used to sit inside the
  // coarse-pointer media block, with `.touch-only { display: none }` declared
  // after it at equal specificity, so the "none" won everywhere and a phone's
  // start screen showed no controls paragraph at all.
  const base = INDEX.indexOf('.touch-only { display: none; }');
  const coarse = INDEX.indexOf('@media (pointer: coarse) { .touch-only { display: initial; } }');
  assert.ok(base !== -1, '.touch-only has an unconditional display:none rule');
  assert.ok(coarse !== -1, '.touch-only is turned back on for a coarse pointer');
  assert.ok(coarse > base, 'the coarse-pointer "on" rule must come after the base "off" rule');
  // The one `!important` backstop must stay inside the fine-pointer query, so it
  // can only hide the touch paragraph on a device that really has a fine pointer.
  const finePointer = INDEX.indexOf('@media (hover: hover) and (pointer: fine)');
  assert.ok(finePointer > coarse, 'the fine-pointer backstop comes after the coarse "on" rule');
  // Every !important that hides .touch-only must be inside that fine-pointer block:
  // there must be exactly one such rule, and it must sit between the block's
  // opening brace and the next closing brace. The `[hidden] { display: none
  // !important }` rules elsewhere in the sheet are unrelated and are not counted.
  const touchImportant = /\.touch-only\s*\{[^}]*display:\s*none\s*!important/g;
  const importants = [...INDEX.matchAll(touchImportant)].map((m) => m.index);
  const blockEnd = INDEX.indexOf('}', INDEX.indexOf('{', finePointer));
  assert.equal(importants.length, 1, `exactly one !important hide rule for .touch-only, found ${importants.length}`);
  assert.ok(importants[0] > finePointer && importants[0] < blockEnd,
    'the !important hide sits inside the fine-pointer query, not in the base sheet');
});

test('the overlay and README carry the same bench and Esc wording as the module', () => {
  const shown = overlayText('overlay-controls-desktop');
  const summary = helpSummary();
  for (const line of desktopHelpLines()) {
    assert.ok(shown.includes(line.replace(/\s+/g, ' ')), `overlay omits: ${line}`);
  }
  assert.match(summary, /rests to the start of the next phase/);
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.equal(/next hour/.test(readme), false, 'README keeps the corrected bench wording');
  const release = readFileSync(join(ROOT, 'RELEASE.md'), 'utf8');
  assert.equal(/next hour/.test(release), false, 'RELEASE.md keeps the corrected bench wording');
  // Strip Markdown emphasis before matching: RELEASE.md bolds its key names
  // (`**Esc** pause`), which a plain `/Esc pause/` regex cannot see through --
  // so the old check passed while the file still told players Esc was the pause
  // key. Removing `*` and backticks makes the phrase match however it is styled.
  const plainRelease = release.replace(/[*`]/g, '');
  assert.equal(/Esc pause/.test(plainRelease), false,
    'RELEASE.md no longer says Esc is the pause key (bold/backtick markers removed first)');
  assert.match(plainRelease, /Esc closes a conversation/,
    'RELEASE.md gives the real Esc meaning, the same one the overlay carries');
});
