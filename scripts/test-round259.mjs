// Round 259 browser check: the describe key speaks the soaked paving on the
// plaza. Round 257/258 taught the key the lane's roofed damp floor and its
// eave drips; the open plaza the rain falls on had no spoken line for its wet
// stone. Boots the real game and checks:
//   1. the pure rule is right at the node side (soaked at t=75, silent at
//      t=0 and at the residue clock t=105, silent on the lane);
//   2. on the plaza at the dusk peak describe() says the weather sentence
//      then the soaked paving sentence, with no double space;
//   3. on the plaza at the night peak it is soaked too; a dry clock and a
//      residue clock are quiet about the paving;
//   4. in the lane the soaked paving sentence never appears;
//   5. describe() agrees with pavingSentence(clock, area) across a sweep;
//   6. the soaked sentence follows the player's spot (plaza -> lane -> plaza);
//   7. a screenshot is saved by byte size and no page errors occur.
// Run: node scripts/test-round259.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import { pavingSentence, PAVING_SOAKED } from '../src/pavingannounce.js';
import { surfaceWetness, WETNESS_THRESHOLD } from '../src/wetness.js';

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
  const wet75 = surfaceWetness(75);
  const pureOk = pavingSentence(75, 'plaza') === PAVING_SOAKED &&
    pavingSentence(0, 'plaza') === '' &&
    pavingSentence(105, 'plaza') === '' &&
    pavingSentence(75, 'lane') === '' &&
    wet75 >= WETNESS_THRESHOLD;
  check('the pure paving rule speaks on the plaza while the open floor is wet', pureOk,
    { wet75, dusk: pavingSentence(75, 'plaza'), dry: pavingSentence(0, 'plaza'), residue: pavingSentence(105, 'plaza') });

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

  // --- 1. the plaza at the dusk peak -------------------------------------------
  const plaza = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const night = at(135);
    const dry0 = at(0);
    const residue = at(105);
    return {
      duskRain: dusk.includes('It is raining steadily.'),
      duskSoaked: dusk.includes('The paving is soaked with rain.'),
      duskOrder: dusk.indexOf('It is raining steadily.') < dusk.indexOf('The paving is soaked with rain.'),
      duskDouble: dusk.includes('  '),
      nightSoaked: night.includes('The paving is soaked with rain.'),
      dryQuiet: !/soaked/i.test(dry0),
      residueQuiet: !/soaked/i.test(residue)
    };
  });
  check('on the plaza at the dusk peak describe() says the rain then the soaked paving',
    plaza.duskRain && plaza.duskSoaked && plaza.duskOrder && !plaza.duskDouble, plaza);
  check('on the plaza the night peak is soaked too, and a dry or residue clock is quiet about the paving',
    plaza.nightSoaked && plaza.dryQuiet && plaza.residueQuiet, plaza);

  // --- 2. the lane never hears the plaza's paving sentence ----------------------
  const lane = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const night = at(135);
    return {
      laneDamp: dusk.includes('The cobbles are damp under the roof.'),
      anySoaked: /soaked/i.test(dusk) || /soaked/i.test(night)
    };
  });
  check('in the lane the soaked paving sentence never appears', lane.laneDamp && !lane.anySoaked, lane);

  // --- 3. sweep agreement with the pure rule -----------------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { pavingSentence } = await import('./src/pavingannounce.js');
    const bad = [];
    const times = [0, 5, 15, 30, 45, 60, 65, 75, 90, 105, 120, 135, 150, 165, 180 + 75];
    for (const [x, z, area] of [[0, 0, 'plaza'], [10, -21, 'lane']]) {
      api.player.placeAt(x, z, 0, 0);
      for (const t of times) {
        api.setClock(t);
        const text = api.describe();
        const want = pavingSentence(t, area);
        if (want) {
          if (!text.includes(want)) bad.push({ area, t, missing: want });
        } else if (/soaked/i.test(text)) {
          bad.push({ area, t, unexpected: true });
        }
      }
    }
    return { bad: bad.slice(0, 5), count: bad.length };
  });
  check('describe agrees with pavingSentence(clock, area) across a sweep', sweep.count === 0, sweep);

  // --- 4. the sentence follows the player's spot --------------------------------
  const spot = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(0, 0, 0, 0);
    const open = api.describe();
    api.player.placeAt(10, -21, 0, 0);
    const inside = api.describe();
    const insideArea = api.areaAt();
    api.player.placeAt(0, 0, 0, 0);
    const back = api.describe();
    return {
      openSoaked: open.includes('The paving is soaked with rain.'),
      insideSoaked: inside.includes('The paving is soaked with rain.'),
      insideArea,
      backSoaked: back.includes('The paving is soaked with rain.')
    };
  });
  check('the soaked paving sentence follows the player spot: plaza, lane, plaza again',
    spot.openSoaked && !spot.insideSoaked && spot.insideArea === 'lane' && spot.backSoaked, spot);

  // --- 5. screenshot and page errors --------------------------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(0, 0, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round259-paving-describe.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round259-paving-describe.png', bytes });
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
