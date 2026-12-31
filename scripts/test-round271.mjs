// Round 271 browser check: the lane's notice board names the fourth-map errand.
// src/areas.js noticeText gains three cartographer's-hand lines (started:
// readings wanted; drawn: the map is drawn, not yet paid for; done/mapsPaid:
// finished and paid for) above the toll lines and below hostile standing.
// Drives the real board interactable in the lane and reads #sr-live, plus the
// pure lines through the served bundle.
// Run: node scripts/test-round271.mjs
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
    if (q?.set) q.set('low');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // --- 1. the pure lines via the served bundle -----------------------------------
  const pure = await page.evaluate(async () => {
    const ar = await import('./src/areas.js');
    const s = await import('./src/state.js');
    const at = (quests, flags) => {
      const st = s.createInitialState();
      Object.assign(st.quests, quests || {});
      Object.assign(st.flags, flags || {});
      return ar.noticeText(st, 'warm');
    };
    return {
      fresh: at({}),
      started: at({ maps: 'started' }),
      drawn: at({ maps: 'drawn' }),
      paid: at({}, { mapsPaid: true }),
      done: at({ maps: 'done' }),
      paidOverToll: at({ toll: 'collected' }, { mapsPaid: true }),
      hostile: (() => { const st = s.createInitialState(); st.flags.mapsPaid = true; return ar.noticeText(st, 'hostile'); })()
    };
  });
  check('the served bundle: three maps lines differ and stay off outcome words',
    pure.started !== pure.fresh && pure.drawn !== pure.fresh && pure.paid !== pure.fresh
      && pure.started !== pure.drawn
      && /dawn, day, dusk and night/.test(pure.started)
      && !/paid|drawn/i.test(pure.started)
      && /drawn/i.test(pure.drawn) && !/paid/i.test(pure.drawn)
      && /paid for/i.test(pure.paid)
      && pure.paid === pure.done
      && pure.paidOverToll === pure.paid
      && /escorted/.test(pure.hostile),
    pure);

  // --- 2. the live board speaks the maps lines through #sr-live -------------------
  // The live region can still hold the previous interaction's sentence when
  // run() returns, so each read polls until the expected sentence itself shows.
  async function readBoard(matcher) {
    await page.evaluate(() => window.amazingAdventure.player.placeAt(13.3, -22.2, -Math.PI / 2, 0));
    await sleep(400);
    await page.evaluate(() => {
      const found = window.amazingAdventure.interactables().find((i) => /notice board/i.test(i.label));
      if (found) found.run();
    });
    let after = '';
    for (let i = 0; i < 60; i += 1) {
      await sleep(200);
      after = await page.evaluate(() => window.amazingAdventure.srLiveText() || '');
      if (matcher.test(after)) break;
    }
    return after;
  }

  await page.evaluate(() => { window.amazingAdventure.getState().quests.maps = 'started'; });
  const liveStarted = await readBoard(/readings are wanted/);
  check('live board: started maps row speaks the readings-wanted line',
    /dawn, day, dusk and night/.test(liveStarted) && /readings are wanted/.test(liveStarted),
    { liveStarted });

  await page.evaluate(() => { window.amazingAdventure.getState().quests.maps = 'drawn'; });
  const liveDrawn = await readBoard(/Sable’s pen is down/);
  check('live board: drawn maps row speaks the drawn line',
    /drawn/i.test(liveDrawn) && !/paid/i.test(liveDrawn),
    { liveDrawn });

  await page.evaluate(() => {
    const st = window.amazingAdventure.getState();
    st.quests.maps = 'done';
    st.flags.mapsPaid = true;
  });
  const livePaid = await readBoard(/paid for/);
  check('live board: paid maps errand speaks the finished line',
    /paid for/i.test(livePaid),
    { livePaid });

  // --- 3. screenshot (bytes only) and page errors ---------------------------------
  const shot = resolve(pwDir, 'round271-notice-maps.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round271-notice-maps.png', bytes });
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
