// Round 246 browser check: the screen-reader describe key tells the gate's
// key-errand step honestly through the real booted game.
//
// Round 245 taught the gate label, the spoken gate answer, Halden's idle
// reply, the notice board and the ambient exchanges about the errand while
// it is in flight. The describe key (api.describe(), the H key) read
// questStatus directly and said only "The north gate is locked." until the
// key was returned. This boots the real game and checks, through the page's
// own describe path:
//   1. on a fresh save it still says the plain locked sentence;
//   2. after the real startKey action it names the lost key and never claims
//      the gate is open;
//   3. after the real pickUpKey action it says the key is in hand to return;
//   4. after the real returnKey action it says the gate is open;
//   5. the pure describeState agrees with the page and stays total on junk;
//   6. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round246.mjs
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
    if (q?.set) q.set('full');
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  const describe = (page) => page.evaluate(() => window.amazingAdventure?.describe?.() ?? '');

  // --- 1. fresh save: plain locked sentence --------------------------------
  const fresh = await describe(page);
  check('on a fresh save the describe key says the plain locked sentence',
    /The north gate is locked\.( |$)/.test(fresh) &&
      !/Halden has lost|brass key to return|gate is open/.test(fresh),
    { gate: fresh.match(/The north gate[^.]*\./)?.[0] ?? null });

  // --- 2. started: the lost key ---------------------------------------------
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { startKey } = await import('./src/state.js');
    startKey(api.getState());
  });
  await sleep(200);
  const started = await describe(page);
  check('after startKey the describe key names the lost key',
    started.includes('The north gate is locked. Halden has lost the brass key.') &&
      !/gate is open/.test(started),
    { gate: started.match(/The north gate[^.]*\.[^.]*\./)?.[0] ?? null });

  // --- 3. found: the key in hand ---------------------------------------------
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { pickUpKey } = await import('./src/state.js');
    pickUpKey(api.getState());
  });
  await sleep(200);
  const found = await describe(page);
  check('after pickUpKey the describe key says to return the key',
    found.includes('The north gate is locked. You have the brass key to return to Halden.') &&
      !/Halden has lost|gate is open/.test(found),
    { gate: found.match(/The north gate[^.]*\.[^.]*\./)?.[0] ?? null });

  // --- 4. done: the gate stands open ------------------------------------------
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { returnKey } = await import('./src/state.js');
    returnKey(api.getState());
  });
  await sleep(200);
  const open = await describe(page);
  check('after returnKey the describe key says the gate is open',
    open.includes('The north gate is open.') && !/locked|brass key to return|Halden has lost/.test(open),
    { gate: open.match(/The north gate[^.]*\./)?.[0] ?? null });

  // --- 5. the pure module agrees and is total on junk -------------------------
  const pure = await page.evaluate(async () => {
    const { describeState, GATE_SENTENCES } = await import('./src/announce.js');
    const bare = describeState({ inventory: [], reputation: {}, flags: { coins: 6 } }, 'plaza', null);
    const hostile = describeState({ quests: { get key() { throw new Error('hostile'); } }, inventory: [], reputation: {}, flags: { coins: 6 } }, 'plaza', null);
    const junk = describeState({ quests: { key: 7 }, inventory: [], reputation: {}, flags: { coins: 6 } }, 'plaza', null);
    const shapes = {
      none: GATE_SENTENCES.none, started: GATE_SENTENCES.started, found: GATE_SENTENCES.found, done: GATE_SENTENCES.done
    };
    return { bare, hostile, junk, shapes, now: window.amazingAdventure.describe() };
  });
  check('the pure describeState is total on junk and shares its sentences with the page',
    pure.bare.includes(pure.shapes.none) &&
      pure.hostile.includes(pure.shapes.none) &&
      pure.junk.includes(pure.shapes.none) &&
      !/NaN|undefined/.test(pure.bare + pure.hostile + pure.junk) &&
      pure.now.includes(pure.shapes.done),
    { shapes: pure.shapes });

  // --- 6. screenshot and page errors -------------------------------------------
  await page.evaluate(() => window.amazingAdventure.player?.placeAt(9.5, -15.6, 0, 0));
  await sleep(400);
  await page.screenshot({ path: resolve(pwDir, 'round246-describe-gate.png') });
  const shotSize = statSync(resolve(pwDir, 'round246-describe-gate.png')).size;
  check('screenshot saved (byte size only; no visual inspection claimed)', shotSize > 1000, { size: shotSize });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 246 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
