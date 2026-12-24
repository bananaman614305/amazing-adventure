// Round 217 browser check: the describe key learns the time.
//
// Round 217 adds a pure time sentence (src/timeannounce.js) to the describe
// paragraph, so a blind player hears the hour and the phase instead of only
// the fading toast. This script boots the real game, drives the clock with
// api.setClock, and checks the describe key through both the exposed
// api.describe() and the KeyC keypress: at dusk the lane lanterns are lit so
// the sentence names them burning, at day it names the phase, and a junk clock
// appends nothing rather than a broken sentence. api.timeSentence() is checked
// against the same words at the same clocks.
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

  // --- 1. api.timeSentence matches the pure module at known clocks ----------
  const modTimes = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const mod = await import('./src/timeannounce.js');
    const clocks = [0, 35, 70, 87, 105, 142];
    return clocks.map((s) => ({
      clock: s,
      api: a.timeSentence(s),
      mod: mod.timeSentence(s),
      modLane: mod.timeSentence(s, { laneLit: true })
    }));
  });
  check('api.timeSentence agrees with the pure module',
    modTimes.every((t) => t.api === t.mod),
    modTimes);

  // --- 2. Day: the describe key names the phase ---------------------------
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(300);
  const dayDescribe = await page.evaluate(() => window.amazingAdventure.describe());
  check('day describe names the plaza in Day',
    /It is 08:25 and the plaza is in Day\./.test(dayDescribe), dayDescribe);
  await page.keyboard.press('c');
  await sleep(600);
  const dayLive = await page.evaluate(() => window.amazingAdventure.srLiveText());
  check('KeyC announces the day time to the live region',
    /It is 08:25 and the plaza is in Day\./.test(dayLive), dayLive);

  // --- 3. Dusk: the lane lanterns are lit, so the sentence names them ------
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(300);
  const duskDescribe = await page.evaluate(() => window.amazingAdventure.describe());
  check('dusk describe names the burning lanterns, not the phase',
    /It is 18:27 and the lane lanterns are burning\./.test(duskDescribe) && !/in Dusk/.test(duskDescribe), duskDescribe);
  await page.keyboard.press('c');
  await sleep(600);
  const duskLive = await page.evaluate(() => window.amazingAdventure.srLiveText());
  check('KeyC announces the dusk lantern time to the live region',
    /It is 18:27 and the lane lanterns are burning\./.test(duskLive), duskLive);

  // --- 4. Night: the lanterns are still burning ----------------------------
  await page.evaluate(() => window.amazingAdventure.setClock(142));
  await sleep(300);
  const nightDescribe = await page.evaluate(() => window.amazingAdventure.describe());
  check('night describe names the burning lanterns',
    /It is 01:25 and the lane lanterns are burning\./.test(nightDescribe), nightDescribe);

  // --- 5. A junk clock reads as day, never as NaN or undefined -------------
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