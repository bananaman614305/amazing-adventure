// Round 222 browser check: the touch button names the work.
//
// Round 222 gives the two place kinds the late game is made of a real verb in
// the thumb button: `jobboard` reads Read and `wicks` reads Trim (src/touch.js
// interactLabel), so the phone button and the desktop hint strip cannot
// disagree. This boots the real game in forced touch mode and checks both
// interactables through the live page:
//   1. at the work board (JOB_BOARD at -3.4, 8.6, range 2.0) the button says Read;
//   2. at the wick lamp (WICKS_SPOT at 7, -7, range 2.2, wicks quest started)
//      the button says Trim;
//   3. the in-page touch module agrees with the DOM button for both kinds;
//   4. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round222.mjs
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
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  const jobboard = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.touch.forceTouch(true);
    a.touch.enter();
    a.player.placeAt(-3.4, 8.6 + 1.5, Math.PI, 0); // at the work board, in range
    await new Promise((r) => setTimeout(r, 400));
    const dom = document.getElementById('touch-interact');
    return {
      domLabel: (dom ? dom.textContent : null),
      refreshLabel: a.touch.refresh(),
      hintHidden: document.getElementById('hint').hidden
    };
  });
  check('at the work board the touch button says Read',
    jobboard.refreshLabel === 'Read' && jobboard.domLabel === 'Read' && jobboard.hintHidden === true, jobboard);

  const wicks = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.quests.lanterns = 'done';
    s.quests.wicks = 'started';
    a.setState(s);
    a.player.placeAt(7, -7 + 1.5, Math.PI, 0); // at the wick lamp, in range
    await new Promise((r) => setTimeout(r, 400));
    const dom = document.getElementById('touch-interact');
    return {
      domLabel: (dom ? dom.textContent : null),
      refreshLabel: a.touch.refresh(),
      hintHidden: document.getElementById('hint').hidden
    };
  });
  check('at the wick lamp the touch button says Trim',
    wicks.refreshLabel === 'Trim' && wicks.domLabel === 'Trim' && wicks.hintHidden === true, wicks);

  const moduleCheck = await page.evaluate(async () => {
    const m = await import('/src/touch.js');
    return {
      jobboard: m.interactLabel('jobboard'),
      wicks: m.interactLabel('wicks'),
      fountain: m.interactLabel('fountain')
    };
  });
  check('the in-page touch module agrees with the live buttons',
    moduleCheck.jobboard === jobboard.refreshLabel &&
    moduleCheck.wicks === wicks.refreshLabel &&
    moduleCheck.fountain === 'Look', moduleCheck);

  await page.screenshot({ path: resolve(pwDir, 'round222-touch-labels.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round222-touch-labels.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round222-touch-labels.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 222 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}