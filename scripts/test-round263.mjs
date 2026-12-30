// Round 263 browser check: the rain bed's covered factor follows the player's
// spot. Rounds 261/262 made the visible streaks and the spoken/HUD readings
// positional; the rain sound bed still muted the shower for the whole lane
// rectangle, so at the open gate approach and the far dark end the player
// heard a muffled bed while the rain hit them. Boots the real game and checks:
//   1. the pure rule: rainCoverFactor('lane', point) is 1 at the open ends and
//      RAIN_BED_COVERED_FACTOR under the canopy, via an in-page import;
//   2. api.audio.rainBed.gain() on the plaza at t=75 equals rainBedGain with
//      the plaza area and the player's position;
//   3. under the canopy (10, -21) the gain is muffled by the covered factor;
//   4. the open gate approach (10, -17.8) hears the open-sky gain;
//   5. the far dark end (10, -25) hears the open-sky gain;
//   6. api.audio.rainBed.covered() agrees with rainCoverFactor(area, position)
//      across a sweep of spots;
//   7. a screenshot is saved (byte size only), and no page errors.
// Run: node scripts/test-round263.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
let page = null;

try {
  const pageErrors = [];
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('full');
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  // --- 1. the pure rule --------------------------------------------------------
  const rule = await page.evaluate(async () => {
    const { rainCoverFactor, RAIN_BED_COVERED_FACTOR } = await import('./src/rainbed.js');
    return {
      covered: rainCoverFactor('lane', { x: 10, z: -21 }),
      gate: rainCoverFactor('lane', { x: 10, z: -17.8 }),
      far: rainCoverFactor('lane', { x: 10, z: -25 }),
      factor: RAIN_BED_COVERED_FACTOR
    };
  });
  check('the pure rule: the open ends are open, the canopy is covered',
    rule.covered === rule.factor && rule.gate === 1 && rule.far === 1, rule);

  // --- 2. plaza baseline -------------------------------------------------------
  const plaza = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 4, 0, 0);
    api.setClock(75);
    const { rainBedGain } = await import('./src/rainbed.js');
    const gain = api.audio.rainBed.gain();
    const expected = rainBedGain(75, {
      muted: !api.audio.enabled, volume: api.audio.volume(), area: 'plaza', point: api.player.position
    });
    return { gain, expected, covered: api.audio.rainBed.covered() };
  });
  check('on the plaza the bed matches rainBedGain with the position',
    Math.abs(plaza.gain - plaza.expected) < 1e-12 && plaza.covered === 1, plaza);

  // --- 3. under the canopy -----------------------------------------------------
  const covered = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    api.setClock(75);
    const { rainBedGain, RAIN_BED_COVERED_FACTOR } = await import('./src/rainbed.js');
    const gain = api.audio.rainBed.gain();
    const expected = rainBedGain(75, {
      muted: !api.audio.enabled, volume: api.audio.volume(), area: 'lane', point: api.player.position
    });
    return { gain, expected, covered: api.audio.rainBed.covered(), factor: RAIN_BED_COVERED_FACTOR };
  });
  check('under the canopy the bed is muffled by the covered factor',
    Math.abs(covered.gain - covered.expected) < 1e-12 && covered.covered === covered.factor
    && covered.gain > 0 && covered.gain < plaza.gain, covered);

  // --- 4/5. the open ends ------------------------------------------------------
  const ends = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.setClock(75);
    const { rainBedGain } = await import('./src/rainbed.js');
    const read = async (z) => {
      api.player.placeAt(10, z, 0, 0);
      const gain = api.audio.rainBed.gain();
      const expected = rainBedGain(75, {
        muted: !api.audio.enabled, volume: api.audio.volume(), area: 'lane', point: api.player.position
      });
      return { z, gain, expected, covered: api.audio.rainBed.covered() };
    };
    return { gate: await read(-17.8), far: await read(-25) };
  });
  check('the open gate approach and far end hear the open-sky bed',
    Math.abs(ends.gate.gain - ends.gate.expected) < 1e-12 && ends.gate.covered === 1
    && Math.abs(ends.far.gain - ends.far.expected) < 1e-12 && ends.far.covered === 1
    && Math.abs(ends.gate.gain - plaza.gain) < 1e-12, ends);

  // --- 6. sweep agreement ------------------------------------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { rainCoverFactor } = await import('./src/rainbed.js');
    const spots = [[10, -21], [10, -17.8], [10, -25], [10, -17.5], [10, -18.4], [10, -24.4], [10, -26], [0, 0]];
    const bad = [];
    let sampled = 0;
    for (const [x, z] of spots) {
      api.player.placeAt(x, z, 0, 0);
      api.setClock(75);
      sampled += 1;
      const want = rainCoverFactor(api.areaAt(), { x, z });
      const got = api.audio.rainBed.covered();
      if (want !== got) bad.push({ x, z, want, got });
    }
    return { bad: bad.slice(0, 5), count: bad.length, sampled };
  });
  check('rainBed.covered() agrees with rainCoverFactor(area, position) across a sweep',
    sweep.count === 0 && sweep.sampled === 8, sweep);

  // --- 7. screenshot (byte size only) and page errors --------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -17.8, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round263-rain-bed-ends.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round263-rain-bed-ends.png', bytes });
  check('no page errors', pageErrors.length === 0, { pageErrors });
} catch (e) {
  lines.push(`FAIL exception ${JSON.stringify({ message: String(e?.message ?? e) })}`);
} finally {
  try { await page?.close(); } catch { /* closing is best-effort */ }
  try { await close(); } catch { /* closing is best-effort */ }
  try { await server.stop(); } catch { /* closing is best-effort */ }
}

const failed = lines.filter((l) => l.startsWith('FAIL')).length;
for (const line of lines) console.log(line);
console.log(`${lines.length - failed}/${lines.length} PASS`);
process.exitCode = failed ? 1 : 0;
