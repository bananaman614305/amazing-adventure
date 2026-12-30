// Round 258 browser check: the describe key speaks the lane canopy's eave
// drips. Round 254 made the describe key say the rain is on the roof and round
// 257 made it say the cobbles underfoot are damp; the drip field (round 252)
// and its sound (round 253) were still unspoken. Boots the real game and checks:
//   1. the pure rule is right at the node side (drip at t=75, silent at t=0 and
//      at the residue clock t=90, silent on open ground);
//   2. in the lane at the dusk peak describe() says the roof sentence, then
//      the damp floor sentence, then the eave drip sentence, with no double space;
//   3. in the lane at the night peak the eave sentence is present; at a dry
//      clock and at the residue clock it is absent;
//   4. on the plaza the eave sentence never appears;
//   5. describe() agrees with eaveSentence(clock, area) across a sweep;
//   6. the eave sentence follows the player's spot (lane -> open plaza -> lane);
//   7. a screenshot is saved by byte size and no page errors occur.
// Run: node scripts/test-round258.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import { eaveSentence, EAVE_DRIP } from '../src/eaveannounce.js';
import { dropsIntensity, DROPS_MIN_INTENSITY } from '../src/lanecanopydrops.js';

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
  const duskIntensity = dropsIntensity(75);
  const pureOk = eaveSentence(75, 'lane') === EAVE_DRIP &&
    eaveSentence(0, 'lane') === '' &&
    eaveSentence(90, 'lane') === '' &&
    eaveSentence(75, 'plaza') === '' &&
    duskIntensity >= DROPS_MIN_INTENSITY;
  check('the pure eave rule speaks in the lane while the drip field draws beads', pureOk,
    { duskIntensity, dusk: eaveSentence(75, 'lane'), dry: eaveSentence(0, 'lane'), residue: eaveSentence(90, 'lane') });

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

  // --- 1. the lane at the dusk peak --------------------------------------------
  const lane = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const night = at(135);
    const dry0 = at(0);
    const residue = at(90);
    return {
      duskRoof: dusk.includes('It is raining steadily on the roof.'),
      duskDamp: dusk.includes('The cobbles are damp under the roof.'),
      duskEave: dusk.includes('Water drips from the eaves of the roof.'),
      duskOrder: dusk.indexOf('on the roof.') < dusk.indexOf('The cobbles are damp under the roof.') &&
        dusk.indexOf('The cobbles are damp under the roof.') < dusk.indexOf('Water drips from the eaves of the roof.'),
      duskDouble: dusk.includes('  '),
      nightEave: night.includes('Water drips from the eaves of the roof.'),
      dryQuiet: !/eaves/i.test(dry0),
      residueQuiet: !/eaves/i.test(residue)
    };
  });
  check('in the lane at the dusk peak describe() says roof, then damp floor, then eave drips',
    lane.duskRoof && lane.duskDamp && lane.duskEave && lane.duskOrder && !lane.duskDouble, lane);
  check('in the lane the night peak drips too, and a dry or residue-only clock is quiet about the eaves',
    lane.nightEave && lane.dryQuiet && lane.residueQuiet, lane);

  // --- 2. open ground is unchanged ---------------------------------------------
  const plaza = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const night = at(135);
    return {
      duskOpen: dusk.includes('It is raining steadily.'),
      anyEave: /eaves/i.test(dusk) || /eaves/i.test(night)
    };
  });
  check('on the plaza the eave sentence never appears', plaza.duskOpen && !plaza.anyEave, plaza);

  // --- 3. sweep agreement with the pure rule -----------------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { eaveSentence } = await import('./src/eaveannounce.js');
    const bad = [];
    const times = [0, 5, 15, 30, 45, 60, 65, 68, 75, 87, 90, 105, 120, 124, 135, 146, 150, 165, 180 + 75];
    for (const [x, z, area] of [[10, -21, 'lane'], [0, 0, 'plaza']]) {
      api.player.placeAt(x, z, 0, 0);
      for (const t of times) {
        api.setClock(t);
        const text = api.describe();
        const want = eaveSentence(t, area);
        if (want) {
          if (!text.includes(want)) bad.push({ area, t, missing: want });
        } else if (/eaves/i.test(text)) {
          bad.push({ area, t, unexpected: true });
        }
      }
    }
    return { bad: bad.slice(0, 5), count: bad.length };
  });
  check('describe agrees with eaveSentence(clock, area) across a sweep', sweep.count === 0, sweep);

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
      insideEave: inside.includes('Water drips from the eaves of the roof.'),
      approachEave: approach.includes('Water drips from the eaves of the roof.'),
      approachArea,
      backEave: back.includes('Water drips from the eaves of the roof.')
    };
  });
  check('the eave sentence follows the player spot: lane, open plaza, lane again',
    spot.insideEave && !spot.approachEave && spot.approachArea === 'plaza' && spot.backEave, spot);

  // --- 5. screenshot and page errors --------------------------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -21, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round258-eave-describe.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round258-eave-describe.png', bytes });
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
