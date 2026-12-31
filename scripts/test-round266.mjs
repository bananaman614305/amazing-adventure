// Round 266 browser check: the lane's entry line follows the player's spot.
// The area-entry announcement called the whole lane "a covered corridor", but
// the canopy only spans its middle: the gate approach (where a player usually
// enters) and the far dark end are open sky, and announce.js said a roof was
// overhead while the player stood in the open. announce.js areaAnnouncement
// now takes the player's position and appends the open-end sentence when
// laneends.js laneOpen says the spot is outside the canopy; describeState
// passes options.spot through, and main.js announceArea passes player.position.
// Checks: 1. the pure rule in the served bundle; 2. the real entry announce
// fires with the open sentence at the gate approach; 3. entering under the
// canopy still says the covered corridor; 4. the describe key agrees; 5.
// screenshot bytes only; 6. no page errors.
// Run: node scripts/test-round266.mjs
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

// The polite queue drains one sentence per ~1.2 s, so poll the live region
// until the line we expect has had its turn (or give up).
async function awaitLive(text, budgetMs = 9000) {
  const api = await page.evaluate(() => window.amazingAdventure);
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    const live = await page.evaluate(() => window.amazingAdventure.srLiveText());
    if (live && live.includes(text)) return live;
    await sleep(200);
  }
  return api ? await page.evaluate(() => window.amazingAdventure.srLiveText()) : null;
}

// The area label is written by the frame loop, so wait for the frame that
// sees the teleport rather than reading it in the same tick.
async function awaitArea(area, budgetMs = 4000) {
  const deadline = Date.now() + budgetMs;
  let seen = null;
  while (Date.now() < deadline) {
    seen = await page.evaluate(() => document.body.dataset.area);
    if (seen === area) return seen;
    await sleep(100);
  }
  return seen;
}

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

  // --- 1. the pure rule in the served bundle --------------------------------------
  const rule = await page.evaluate(async () => {
    const an = await import('./src/announce.js');
    const state = null; // areaAnnouncement only uses the area and the point.
    const covered = 'The Market Lane. A covered corridor of stalls running north from the gate.';
    const open = 'The Market Lane. A corridor of stalls running north from the gate. Here you stand out in the open, with no canopy overhead.';
    const good = an.areaAnnouncement(state, 'lane') === covered
      && an.areaAnnouncement(state, 'lane', { x: 10, z: -21 }) === covered
      && an.areaAnnouncement(state, 'lane', { x: 10, z: -17.8 }) === open
      && an.areaAnnouncement(state, 'lane', { x: 10, z: -25.2 }) === open
      && an.areaAnnouncement(state, 'lane', { x: NaN, z: -17.8 }) === covered
      && an.areaAnnouncement(state, 'lane', 7) === covered
      && an.areaAnnouncement(state, 'plaza', { x: 10, z: -17.8 }) === 'The Plaza. An open courtyard with a fountain at the centre. Shops and people stand around it.';
    // describeState passes options.spot to the entry line as well.
    const st = window.amazingAdventure.getState();
    const described = an.describeState(st, 'lane', null, 10, { spot: { x: 10, z: -17.8 } });
    const describedOld = an.describeState(st, 'lane', null, 10);
    return { good, describeOpen: described.startsWith(open), describeOld: describedOld.startsWith(covered) };
  });
  check('areaAnnouncement names an open end and keeps the covered line elsewhere',
    rule.good && rule.describeOpen && rule.describeOld, rule);

  // --- 2. the real entry announce at the gate approach ----------------------------
  await page.evaluate(() => { window.amazingAdventure.player.placeAt(0, 5, 0, 0); });
  await sleep(250);
  await page.evaluate(() => { window.amazingAdventure.player.placeAt(10, -17.8, 0, 0); });
  const openArea = await awaitArea('lane');
  const openLive = await awaitLive('no canopy overhead');
  check('entering the lane through the gate announces the open sky overhead',
    openArea === 'lane' && Boolean(openLive) && openLive.includes('no canopy overhead'),
    { area: openArea, live: openLive });

  // --- 3. entering under the canopy keeps the covered corridor line ---------------
  await page.evaluate(() => { window.amazingAdventure.player.placeAt(0, 5, 0, 0); });
  await sleep(250);
  await page.evaluate(() => { window.amazingAdventure.player.placeAt(10, -21, 0, 0); });
  const coveredArea = await awaitArea('lane');
  await sleep(300);
  const coveredLive = await awaitLive('covered corridor');
  check('entering the lane under the canopy still announces the covered corridor',
    coveredArea === 'lane' && Boolean(coveredLive) && coveredLive.includes('covered corridor'),
    { area: coveredArea, live: coveredLive });

  // --- 4. the describe key agrees ---------------------------------------------------
  const spoken = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -17.8, 0, 0);
    const gate = api.describe();
    api.player.placeAt(10, -21, 0, 0);
    const roof = api.describe();
    return {
      gateOpen: gate.startsWith('The Market Lane. A corridor of stalls running north from the gate. Here you stand out in the open'),
      roofCovered: roof.startsWith('The Market Lane. A covered corridor of stalls running north from the gate.')
    };
  });
  check('the describe key opens with the open-end line at the gate and the covered line under the canopy',
    spoken.gateOpen === true && spoken.roofCovered === true, spoken);

  // --- 5/6. screenshot (byte size only) and page errors ----------------------------
  await page.evaluate(() => { window.amazingAdventure.player.placeAt(10, -17.8, 0, 0); });
  await sleep(250);
  const shot = resolve(pwDir, 'round266-lane-entry.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round266-lane-entry.png', bytes });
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
