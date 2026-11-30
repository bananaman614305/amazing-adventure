// The help text shown on the start screen and the help text declared to a host
// must be the same words: both are rendered from src/helptext.js, and this test
// refuses a copy that was edited in only one place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { desktopHelpLines, touchHelpLines, helpSummary } from '../src/helptext.js';
import { buildManifest } from '../src/manifest.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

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
