// Round 262 browser check: the lane's covered readings follow the player's
// spot. The gate approach and the far dark end of the lane are open sky under
// the canopy's ends, so the describe key's roof/damp/eave sentences and the
// HUD pill phrase must switch to the open-sky reading there while the covered
// stretch keeps them. Boots the real game and checks:
//   a. covered lane spot (10, -21) at t=75 says rain on the roof, damp cobbles
//      under the roof and dripping eaves, and no soaked paving;
//   b. open gate approach (10, -17.8) at t=75 says open-sky steady rain and
//      soaked paving, with no roof sentences;
//   c. open far dark end (10, -25) at t=75 reads the same as (b);
//   d. the open end at t=15 says light rain (no roof phrase); dry clocks say
//      nothing about rain there;
//   e. the HUD pill says 'Rain falling' at both open ends and 'Rain on the
//      roof' under the canopy;
//   f. describe and the HUD phrase agree with weatherSentence / weatherHUDPhrase
//      on (clock, area, point) across a sweep of spots and clock seconds;
//   g. a screenshot is saved (byte size only), and h. no page errors.
// Run: node scripts/test-round262.mjs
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

  // --- a. covered stretch ------------------------------------------------------
  const covered = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    api.setClock(75);
    const text = api.describe();
    return {
      roof: text.includes('It is raining steadily on the roof.'),
      damp: text.includes('The cobbles are damp under the roof.'),
      eaves: text.includes('Water drips from the eaves of the roof.'),
      paving: text.includes('The paving is soaked with rain.')
    };
  });
  check('under the canopy the describe key keeps the roof, damp and eave sentences',
    covered.roof && covered.damp && covered.eaves && !covered.paving, covered);

  // --- b. open gate approach ---------------------------------------------------
  const gate = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -17.8, 0, 0);
    api.setClock(75);
    const text = api.describe();
    return {
      open: text.includes('It is raining steadily.'),
      roof: text.includes(' on the roof'),
      damp: text.includes('damp under the roof'),
      eaves: text.includes('eaves of the roof'),
      paving: text.includes('The paving is soaked with rain.'),
      double: text.includes('  ')
    };
  });
  check('the open gate approach reads as open sky with soaked paving',
    gate.open && !gate.roof && !gate.damp && !gate.eaves && gate.paving && !gate.double, gate);

  // --- c. far dark end ---------------------------------------------------------
  const far = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -25, 0, 0);
    api.setClock(75);
    const text = api.describe();
    return {
      open: text.includes('It is raining steadily.'),
      roof: text.includes(' on the roof'),
      damp: text.includes('damp under the roof'),
      eaves: text.includes('eaves of the roof'),
      paving: text.includes('The paving is soaked with rain.')
    };
  });
  check('the far dark end reads as open sky with soaked paving',
    far.open && !far.roof && !far.damp && !far.eaves && far.paving, far);

  // --- d. light rain and dry clocks at the open end ----------------------------
  const light = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -17.8, 0, 0);
    api.setClock(15);
    const day = api.describe();
    api.setClock(0);
    const dry0 = api.describe();
    api.setClock(30);
    const dry30 = api.describe();
    return {
      lightOpen: day.includes('Light rain is falling.'),
      roof: day.includes('on the roof'),
      dry0: /rain is falling|raining|on the roof|eaves of the roof/.test(dry0),
      dry30: /rain is falling|raining|on the roof|eaves of the roof/.test(dry30)
    };
  });
  check('the open end at day peak says light rain in the open, and a dry clock is quiet',
    light.lightOpen && !light.roof && !light.dry0 && !light.dry30, light);

  // --- e. the HUD pill ---------------------------------------------------------
  const hud = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    const at = (z) => { api.player.placeAt(10, z, 0, 0); const h = api.weatherHUD(); return { text: h.text, visible: h.visible }; };
    return { gate: at(-17.8), covered: at(-21), far: at(-25) };
  });
  check('the HUD pill follows the covered spot',
    hud.gate.text === 'Rain falling' && hud.gate.visible === true
    && hud.covered.text === 'Rain on the roof'
    && hud.far.text === 'Rain falling', hud);

  // --- f. sweep agreement with the pure rules ----------------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { weatherSentence } = await import('./src/weatherannounce.js');
    const { weatherHUDPhrase } = await import('./src/hudweather.js');
    const { groundSentence } = await import('./src/groundannounce.js');
    const { eaveSentence } = await import('./src/eaveannounce.js');
    const { pavingSentence } = await import('./src/pavingannounce.js');
    const spots = [[10, -21], [10, -17.8], [10, -25], [10, -17.5], [10, -18.4], [10, -24.4], [10, -26], [0, 0]];
    const clocks = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 255];
    const bad = [];
    let sampled = 0;
    for (const [x, z] of spots) {
      api.player.placeAt(x, z, 0, 0);
      const area = api.areaAt();
      const point = { x, z };
      for (const t of clocks) {
        api.setClock(t);
        sampled += 1;
        const text = api.describe();
        const weather = weatherSentence(t, area, point);
        const phrase = weatherHUDPhrase(area, point);
        const hudText = api.weatherHUD().text;
        if (weather ? !text.includes(weather) : /rain is falling|raining|on the roof|eaves of the roof/i.test(text)) bad.push({ x, z, t, weather });
        if (weather && (phrase === 'on the roof') !== text.includes('on the roof')) bad.push({ x, z, t, hudDisagrees: true });
        if (weather && !hudText.endsWith(phrase)) bad.push({ x, z, t, hudText, phrase });
        for (const sentence of [groundSentence(t, area, point), eaveSentence(t, area, point), pavingSentence(t, area, point)]) {
          if (sentence && !text.includes(sentence)) bad.push({ x, z, t, sentence });
        }
      }
    }
    return { bad: bad.slice(0, 5), count: bad.length, sampled };
  });
  check('describe and the HUD agree with the position-aware pure rules across a sweep',
    sweep.count === 0 && sweep.sampled === 8 * 14, sweep);

  // --- g/h. screenshot (byte size only) and page errors ------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -17.8, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round262-lane-ends.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round262-lane-ends.png', bytes });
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
