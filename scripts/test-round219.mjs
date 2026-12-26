// Round 219 browser check: the fountain answers, and the compass names the chores.
//
// The plaza's fountain had no interactable at all until round 219, and the
// spoken compass could not name the lane lamp post or the plaza wick lamp.
// This boots the real game and checks, through the real page:
//   1. standing at the fountain's edge, the nearest interactable is the
//      fountain, labelled 'look into the fountain';
//   2. pressing E speaks the day line to the live region and toasts the same
//      sentence; at dusk the line speaks the plaza lamps, with the trimmed-wick
//      wording only when the wicks are trimmed;
//   3. the compass carries the lamp post always, the wick lamp only while the
//      wick round is open, and announceRouteTo / startGuidedTravel resolve them;
//   4. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round219.mjs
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
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();

// The collider holds the player at 2.15 m from the centre, so the edge of the
// reach is where a real player stands: 2.4 m north of the fountain.
const AT_FOUNTAIN = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(0, -2.4, 0, 0);
  return true;
};

const nearest = (page) => page.evaluate(() => {
  const list = window.amazingAdventure.interactables();
  return list[0] ? { kind: list[0].kind, label: list[0].label } : null;
});

const pressUse = async (page) => {
  // The live region is a polite queue that holds each sentence ~1.2 s so a
  // reader can finish it; the 'you can look…' prompt was queued on arrival, so
  // wait past one drain before reading the answer's sentence.
  await page.keyboard.press('E');
  await sleep(1700);
  return page.evaluate(() => {
    const toasts = [...document.querySelectorAll('.toast')].map((el) => el.textContent);
    const a = window.amazingAdventure;
    return { toast: toasts[toasts.length - 1] ?? null, live: a.srLiveText(), alert: a.srAlertText() };
  });
};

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

  // --- 1. the fountain is the nearest interactable at its rim ---------------
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(200);
  await page.evaluate(AT_FOUNTAIN);
  await sleep(500);
  const atRim = await nearest(page);
  check('standing at the fountain rim the fountain is the nearest interactable',
    atRim && atRim.kind === 'fountain' && atRim.label === 'look into the fountain', atRim);

  // --- 2. pressing E speaks the same sentence as the toast, day line --------
  const day = await pressUse(page);
  check('E at the fountain in daylight toasts and announces the day line',
    /face/i.test(day.toast || '') && /daylight/i.test(day.toast || '') && squash(day.live) === squash(day.toast) && !/lamp/i.test(day.live || ''),
    { toast: day.toast, live: squash(day.live).slice(0, 160) });

  // --- 3. dusk: plaza lamps in the water; trimmed wording only when trimmed -
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(300);
  await page.evaluate(AT_FOUNTAIN);
  await sleep(400);
  const dusk = await pressUse(page);
  check('at dusk the fountain speaks of the plaza lamps, untrimmed bank',
    /four plaza lamps/i.test(dusk.live || '') && !/trimmed/i.test(dusk.live || '') && /plaza lamps/i.test(dusk.toast || ''),
    { live: squash(dusk.live).slice(0, 160) });

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.wicksTrimmed = true;
    a.setState(s);
    a.setClock(87);
  });
  await sleep(300);
  await page.evaluate(AT_FOUNTAIN);
  await sleep(400);
  const trimmed = await pressUse(page);
  check('with the wicks trimmed the fountain says the trimmed flames burn steady and bright',
    /trimmed flames burning steady and bright/i.test(trimmed.live || ''),
    { live: squash(trimmed.live).slice(0, 160) });

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.wicksTrimmed = false;
    s.quests.wicks = 'none';
    a.setState(s);
    a.setClock(10);
  });
  await sleep(200);

  // --- 4. the compass names the lamp post and, while open, the wick lamp ----
  const compass = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const ids = () => a.compassTargets().map((t) => t.id);
    const before = ids();
    const lamp = a.compassTargets().find((t) => t.id === 'lamppost');
    return { before, lamp };
  });
  check('the compass lists the lane lamp post at the post, never the wick lamp while the chore is shut',
    compass.before.includes('lamppost') && !compass.before.includes('wicks') &&
    Math.abs(compass.lamp.x - 13.4) < 0.01 && Math.abs(compass.lamp.z + 24.8) < 0.01,
    { lamp: compass.lamp, hasWicks: compass.before.includes('wicks') });

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.quests.wicks = 'started';
    s.quests.key = 'done';
    a.setState(s);
    a.syncGate();
  });
  await sleep(200);
  const wicks = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const t = a.compassTargets().find((x) => x.id === 'wicks');
    return t ? { x: t.x, z: t.z, label: t.label } : null;
  });
  check('once the wick round is open the compass lists the plaza wick lamp at its lamp',
    wicks && Math.abs(wicks.x - 7) < 0.01 && Math.abs(wicks.z + 7) < 0.01 && /wick lamp/.test(wicks.label),
    wicks);

  // --- 5. route and guided travel resolve both by name ----------------------
  const routes = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -2.0, 0, 0);
    const lamp = a.announceRouteTo('lamp post');
    const wick = a.announceRouteTo('wick lamp');
    return { lamp: lamp?.id ?? null, wick: wick?.id ?? null };
  });
  check('the route query names the lamp post and the wick lamp',
    routes.lamp === 'lamppost' && routes.wick === 'wicks', routes);

  const travel = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const started = a.startGuidedTravel('lamp post');
    const state = a.guidedState();
    a.stopGuidedTravel();
    return { target: started?.target?.id ?? null, guided: state?.target ?? null, path: started?.path ? started.path.length : 0 };
  });
  check('guided travel walks to the lamp post along a real path',
    travel.target === 'lamppost' && travel.guided === 'lamppost' && travel.path > 2, travel);

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -2.4, 0, 0);
    a.setClock(87);
  });
  await sleep(400);
  await page.screenshot({ path: resolve(pwDir, 'round219-fountain.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round219-fountain.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round219-fountain.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 219 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
