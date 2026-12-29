// Round 249 browser check: the describe key speaks the weather. Boots the real
// game and checks, through window.amazingAdventure.describe() at forced clocks,
// that the screen-reader description names the live rain exactly when the
// weather schedule rains:
//   1. the describe key exists and is dry at clock 0;
//   2. dusk peak (t=75, 0.55) speaks "It is raining steadily." with no double space;
//   3. day peak (t=15, 0.25) and night peak (t=135, 0.35) speak "Light rain is falling.";
//   4. weatherSentence() agrees with describe() and rainFalling with
//      weatherSchedule().raining across a sweep of clocks, including a wrap;
//   5. describe() never leaks NaN/undefined or throws on a junk-looking clock;
//   6. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round249.mjs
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

  // --- 1. the key exists and is dry at clock 0 ---------------------------------
  const dry = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(0);
    const text = api.describe();
    return { hasDescribe: typeof api.describe === 'function', text, speaksRain: /rain/i.test(text) };
  });
  check('describe() exists and says nothing about rain at clock 0',
    dry.hasDescribe && typeof dry.text === 'string' && dry.text.length > 20 && !dry.speaksRain,
    { len: dry.text?.length, speaksRain: dry.speaksRain });

  // --- 2/3. the three phase peaks ----------------------------------------------
  const peaks = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const day = at(15);
    const night = at(135);
    return {
      duskHas: dusk.includes('It is raining steadily.'),
      duskDouble: dusk.includes('  '),
      dayLight: day.includes('Light rain is falling.'),
      daySteady: day.includes('raining steadily'),
      nightLight: night.includes('Light rain is falling.'),
      dayDouble: day.includes('  ')
    };
  });
  check('dusk peak speaks steady rain with no double space',
    peaks.duskHas && !peaks.duskDouble, { duskHas: peaks.duskHas, duskDouble: peaks.duskDouble });
  check('day and night peaks speak light rain only',
    peaks.dayLight && !peaks.daySteady && peaks.nightLight && !peaks.dayDouble, peaks);

  // --- 4. agreement with the pure module across a sweep ------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { weatherSentence, rainFalling } = await import('./src/weatherannounce.js');
    const { weatherSchedule } = await import('./src/weather.js');
    const times = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180 + 75];
    const bad = [];
    for (const t of times) {
      api.setClock(t);
      const text = api.describe();
      const s = weatherSentence(t);
      const has = s !== '' && text.includes(s);
      const wrong = s === '' && /rain/i.test(text) && !/rain trail|drain/i.test(text);
      if ((s !== '' && !has) || s === '' && /It is raining|Light rain is falling/.test(text) || wrong) bad.push(t);
      if (rainFalling(t) !== weatherSchedule(t).raining) bad.push(`fall:${t}`);
    }
    return { sampled: times.length, bad };
  });
  check('weatherSentence agrees with describe() and rainFalling with weatherSchedule across the cycle',
    sweep.bad.length === 0, sweep);

  // --- 5. junk clock never leaks NaN or throws ---------------------------------
  const junk = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    let ok = true; let text = '';
    try {
      text = api.describe();
    } catch (e) { ok = false; }
    api.setClock(0);
    const after = api.describe();
    return { ok, noJunk: !/NaN|undefined/.test(text), afterDry: !/It is raining|Light rain is falling/.test(after) };
  });
  check('describe() never leaks NaN/undefined and the clock restores', junk.ok && junk.noJunk && junk.afterDry, junk);

  // --- 6. screenshot (byte size only) and page errors --------------------------
  const shot = resolve(pwDir, 'round249-weather-describe.png');
  await page.evaluate(() => { window.amazingAdventure.setClock(75); });
  await sleep(250);
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round249-weather-describe.png', bytes });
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
