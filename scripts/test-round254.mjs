// Round 254 browser check: the describe key's weather sentence follows the
// roof. The HUD pill and the rain bed already treat the market lane as covered;
// this round makes the screen-reader describe sentence say the rain is on the
// roof while the player stands in the lane. Boots the real game and checks:
//   1. in the lane at the dusk peak (t=75) describe() says steady rain on the
//      roof and no open-sky "steadily." without the roof;
//   2. the lane at the day peak (t=15) says light rain on the roof;
//   3. on open plaza ground the sentence is unchanged ("It is raining
//      steadily." / "Light rain is falling.") with no roof phrase;
//   4. a dry clock says nothing about rain in the lane either;
//   5. api.describe() agrees with weatherSentence(clock, area) in both areas
//      across a sweep, and with the HUD pill's covered-area rule;
//   6. leaving the lane back to open ground restores the open sentence;
//   7. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round254.mjs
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

  // --- 1/2. the lane under the canopy ------------------------------------------
  const lane = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const day = at(15);
    return {
      duskRoof: dusk.includes('It is raining steadily on the roof.'),
      duskOpen: dusk.includes('It is raining steadily. '),
      duskDouble: dusk.includes('  '),
      dayRoof: day.includes('Light rain is falling on the roof.'),
      dayOpen: day.includes('Light rain is falling. '),
      dayUh: day.includes('on the roof on the roof')
    };
  });
  check('in the lane at the dusk peak describe() says the steady rain is on the roof',
    lane.duskRoof && !lane.duskOpen && !lane.duskDouble, lane);
  check('in the lane at the day peak describe() says light rain on the roof',
    lane.dayRoof && !lane.dayOpen && !lane.dayUh, lane);

  // --- 3. open ground is unchanged ---------------------------------------------
  const plaza = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const day = at(15);
    return {
      duskOpen: dusk.includes('It is raining steadily.'),
      dayOpen: day.includes('Light rain is falling.'),
      anyRoof: dusk.includes('on the roof') || day.includes('on the roof')
    };
  });
  check('on open plaza ground the describe weather sentence is unchanged',
    plaza.duskOpen && plaza.dayOpen && !plaza.anyRoof, plaza);

  // --- 4. dry in the lane says nothing about rain -------------------------------
  const dry = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    api.setClock(0);
    const t0 = api.describe();
    api.setClock(30);
    const t30 = api.describe();
    return { t0Rain: /rain|roof/i.test(t0), t30Rain: /rain|roof/i.test(t30) };
  });
  check('a dry clock says nothing about rain in the lane either',
    dry.t0Rain === false && dry.t30Rain === false, dry);

  // --- 5. agreement with the pure module and the HUD rule ----------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { weatherSentence } = await import('./src/weatherannounce.js');
    const { weatherHUDPhrase } = await import('./src/hudweather.js');
    const bad = [];
    for (const [x, z, area] of [[10, -21, 'lane'], [0, 0, 'plaza'], [3, -15, 'plaza']]) {
      api.player.placeAt(x, z, 0, 0);
      for (const t of [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180 + 75]) {
        api.setClock(t);
        const text = api.describe();
        const want = weatherSentence(t, area);
        const has = want ? text.includes(want) : false;
        if (want && !has) bad.push({ area, t, want });
        if (!want && /rain/i.test(text)) bad.push({ area, t, unexpected: true });
        // When it rains, the roof phrase appears in the spoken sentence
        // exactly when the HUD pill would say the rain is on the roof. A dry
        // sky speaks nothing, so there is nothing to compare.
        if (want && (weatherHUDPhrase(area) === 'on the roof') !== text.includes('on the roof')) {
          bad.push({ area, t, hudDisagrees: true });
        }
      }
    }
    return { bad: bad.slice(0, 5), count: bad.length };
  });
  check('describe agrees with weatherSentence(clock, area) and the HUD roof rule across a sweep',
    sweep.count === 0, sweep);

  // --- 6. walking out of the lane restores the open sentence -------------------
  const walkOut = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -21, 0, 0);
    const inside = api.describe();
    api.player.placeAt(0, 0, 0, 0);
    const outside = api.describe();
    return { insideRoof: inside.includes('on the roof'), outsideOpen: outside.includes('It is raining steadily.'), outsideRoof: outside.includes('on the roof') };
  });
  check('leaving the lane restores the open-sky sentence',
    walkOut.insideRoof && walkOut.outsideOpen && !walkOut.outsideRoof, walkOut);

  // --- 7. screenshot (byte size only) and page errors ---------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -21, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round254-describe-roof.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round254-describe-roof.png', bytes });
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
