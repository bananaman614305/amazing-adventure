// Round 257 browser check: the describe key speaks the damp floor under the
// lane roof. The covered deck (round 256) is painted from the covered wetness
// and the weather sentence (round 254) says the rain is on the roof; this round
// makes the screen-reader describe key say the cobbles under the canopy are
// damp. Boots the real game and checks:
//   1. the pure rule is right at the node side (damp at t=75, dry at t=0,
//      silent on open ground);
//   2. in the lane at the dusk peak describe() says the roof sentence and then
//      the damp sentence, with no double space;
//   3. in the lane at the day peak the damp sentence is present; a dry clock
//      says nothing about damp or rain;
//   4. on the plaza the damp sentence never appears;
//   5. describe() agrees with groundSentence(clock, area) across a sweep;
//   6. the damp sentence follows the player's spot (lane -> open plaza -> lane);
//   7. a screenshot is saved by byte size and no page errors occur.
// Run: node scripts/test-round257.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import { groundSentence, GROUND_DAMP } from '../src/groundannounce.js';
import { coveredFloorWetness } from '../src/raincover.js';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
let page = null;

try {
  // --- 0. the pure rule (node side) --------------------------------------------
  const wet75 = coveredFloorWetness(75);
  const pureOk = groundSentence(75, 'lane') === GROUND_DAMP &&
    groundSentence(0, 'lane') === '' &&
    groundSentence(75, 'plaza') === '' &&
    wet75 > 0.05 && wet75 < 0.5;
  check('the pure ground rule speaks in the lane when the covered floor is damp', pureOk,
    { wet75, dusk: groundSentence(75, 'lane'), dry: groundSentence(0, 'lane') });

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

  // --- 1. the lane at the dusk and day peaks -----------------------------------
  const lane = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const day = at(15);
    const dry0 = at(0);
    return {
      duskRoof: dusk.includes('It is raining steadily on the roof.'),
      duskDamp: dusk.includes('The cobbles are damp under the roof.'),
      duskOrder: dusk.indexOf('on the roof.') < dusk.indexOf('The cobbles are damp under the roof.'),
      duskDouble: dusk.includes('  '),
      dayRoof: day.includes('Light rain is falling on the roof.'),
      dayDamp: day.includes('The cobbles are damp under the roof.'),
      dryQuiet: !/damp|rain/i.test(dry0)
    };
  });
  check('in the lane at the dusk peak describe() says the roof sentence then the damp floor sentence',
    lane.duskRoof && lane.duskDamp && lane.duskOrder && !lane.duskDouble, lane);
  check('in the lane the day peak is damp too, and a dry clock is quiet',
    lane.dayRoof && lane.dayDamp && lane.dryQuiet, lane);

  // --- 2. open ground is unchanged ---------------------------------------------
  const plaza = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const day = at(15);
    return {
      duskOpen: dusk.includes('It is raining steadily.'),
      dayOpen: day.includes('Light rain is falling.'),
      anyDamp: dusk.includes('damp under the roof') || day.includes('damp under the roof')
    };
  });
  check('on the plaza the damp sentence never appears', plaza.duskOpen && plaza.dayOpen && !plaza.anyDamp, plaza);

  // --- 3. sweep agreement with the pure rule -----------------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { groundSentence } = await import('./src/groundannounce.js');
    const bad = [];
    const times = [0, 15, 30, 45, 60, 68, 75, 90, 105, 120, 135, 150, 165, 180 + 75];
    for (const [x, z, area] of [[10, -21, 'lane'], [0, 0, 'plaza']]) {
      api.player.placeAt(x, z, 0, 0);
      for (const t of times) {
        api.setClock(t);
        const text = api.describe();
        const want = groundSentence(t, area);
        if (want) {
          if (!text.includes(want)) bad.push({ area, t, missing: want });
        } else if (text.includes('damp under the roof')) {
          bad.push({ area, t, unexpected: true });
        }
      }
    }
    return { bad: bad.slice(0, 5), count: bad.length };
  });
  check('describe agrees with groundSentence(clock, area) across a sweep', sweep.count === 0, sweep);

  // --- 4. the sentence follows the player's spot --------------------------------
  const spot = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -21, 0, 0);
    const inside = api.describe();
    api.player.placeAt(0, -15, 0, 0);
    const approach = api.describe();
    const approachArea = api.areaAt();
    api.player.placeAt(10, -21, 0, 0);
    const back = api.describe();
    return {
      insideDamp: inside.includes('The cobbles are damp under the roof.'),
      approachDamp: approach.includes('The cobbles are damp under the roof.'),
      approachArea,
      backDamp: back.includes('The cobbles are damp under the roof.')
    };
  });
  check('the damp sentence follows the player spot: lane, open plaza, lane again',
    spot.insideDamp && !spot.approachDamp && spot.approachArea === 'plaza' && spot.backDamp, spot);

  // --- 5. screenshot and page errors --------------------------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -21, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round257-damp-describe.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round257-damp-describe.png', bytes });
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
