// Round 217 browser check: the describe key learns the time.
//
// Round 217 adds a pure time sentence (src/timeannounce.js) to the describe
// paragraph, so a blind player hears the hour and the phase instead of only
// the fading toast. This script boots the real game, drives the clock with
// api.setClock, and checks the describe key through the exposed api.describe()
// and through the KeyC keypress itself. The game's clock ticks every frame, so
// each assertion is matched against the pure module at the API's own clock at
// the moment of reading, not a hard-coded label; the pure modules are loaded
// once up front so no await yields to the game loop between the clock read and
// the describe call. At dusk the lane lanterns are lit so the sentence names
// them burning, at day it names the phase, and a junk clock reads as day
// rather than NaN. api.timeSentence() is checked against the same words at the
// same clocks.
// Run: node scripts/test-round217.mjs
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

try {
  const pageErrors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.click('#play').catch(() => {});
  await sleep(600);

  // Load the pure modules once and keep them on window, so the checks below
  // can read the clock and call describe() in one synchronous turn.
  await page.evaluate(async () => {
    const time = await import('./src/timeannounce.js');
    const day = await import('./src/daynight.js');
    window.__r217 = { timeSentence: time.timeSentence, lanternsLit: day.lanternsLit };
  });

  // --- 1. api.timeSentence matches the pure module at known clocks ----------
  const modTimes = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { timeSentence } = window.__r217;
    const clocks = [0, 35, 70, 87, 105, 142];
    return clocks.map((s) => ({
      clock: s,
      api: a.timeSentence(s),
      mod: timeSentence(s),
      modLane: timeSentence(s, { laneLit: true })
    }));
  });
  check('api.timeSentence agrees with the pure module',
    modTimes.every((t) => t.api === t.mod),
    modTimes);

  // --- 2. Day: the describe key names the phase ---------------------------
  // The game's clock ticks from boot, so a fixed label drifts a minute or
  // two across the sleeps. Compare against the pure module at the API's own
  // current clock, read and used in the same synchronous turn.
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(300);
  const dayCheck = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { timeSentence } = window.__r217;
    const clock = a.getClock().seconds;
    return { describe: a.describe(), expect: timeSentence(clock), clock };
  });
  check('day describe names the plaza in Day',
    dayCheck.describe.includes(dayCheck.expect) && /in Day\./.test(dayCheck.expect), dayCheck);

  // --- 3. Dusk: the lane lanterns are lit, so the sentence names them ------
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(300);
  const duskCheck = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { timeSentence, lanternsLit } = window.__r217;
    const clock = a.getClock().seconds;
    return {
      describe: a.describe(),
      expect: timeSentence(clock, { laneLit: lanternsLit(clock) }),
      clock
    };
  });
  check('dusk describe names the burning lanterns, not the phase',
    duskCheck.describe.includes(duskCheck.expect) && !/in Dusk/.test(duskCheck.describe), duskCheck);

  // --- 4. Night: the lanterns are still burning ----------------------------
  await page.evaluate(() => window.amazingAdventure.setClock(142));
  await sleep(300);
  const nightCheck = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { timeSentence, lanternsLit } = window.__r217;
    const clock = a.getClock().seconds;
    return {
      describe: a.describe(),
      expect: timeSentence(clock, { laneLit: lanternsLit(clock) }),
      clock
    };
  });
  check('night describe names the burning lanterns',
    nightCheck.describe.includes(nightCheck.expect), nightCheck);

  // --- 5. KeyC speaks the describe through the real alert region -----------
  // The urgent path writes sr-alert, not sr-live, and the game's keydown
  // handler listens on document, so dispatch there. The handler reads the
  // clock synchronously during dispatch, so the clock recorded just before
  // the dispatch is exactly the one the sentence is built from.
  await page.evaluate(() => window.amazingAdventure.setClock(35));
  await sleep(300);
  const keyC = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { timeSentence, lanternsLit } = window.__r217;
    const clock = a.getClock().seconds;
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', cancelable: true }));
    // announce() clears the region and sets it on the next animation frame.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return {
      alert: a.srAlertText(),
      expect: timeSentence(clock, { laneLit: lanternsLit(clock) }),
      clock
    };
  });
  check('KeyC announces the describe time to the alert region',
    keyC.alert.includes(keyC.expect), keyC);

  // --- 6. A junk clock reads as day, never as NaN or undefined -------------
  // setClock sanitizes through wrapClock, so NaN lands on day at 07:00; the
  // module's own guard is checked directly through the API.
  const junkTime = await page.evaluate(() => window.amazingAdventure.timeSentence(NaN));
  check('a junk clock reads as day, never NaN or undefined',
    junkTime === 'It is 07:00 and the plaza is in Day.' && !/NaN|undefined/.test(junkTime), junkTime);
  await page.evaluate(() => window.amazingAdventure.setClock(NaN));
  await sleep(300);
  const junkDescribe = await page.evaluate(() => window.amazingAdventure.describe());
  check('the describe key survives the junk clock',
    junkDescribe.includes('It is 07:00 and the plaza is in Day.') && /NaN|undefined/.test(junkDescribe) === false, junkDescribe);

  await page.screenshot({ path: resolve(pwDir, 'round217-describe-time.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round217-describe-time.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round217-describe-time.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 217 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
