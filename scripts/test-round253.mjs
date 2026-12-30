// Round 253 browser check: the canopy's eave drips get their tick. Round 252
// put the drips on screen; this round makes them audible -- a sparse, quiet,
// panned plink from the eave lines while the shower runs. Boots the real game
// and checks:
//   1. the sound hook exists (api.audio.drip / dripLog / eaveDrip) and the pure
//      module's voice table hangs on the two eave lines;
//   2. a raining clock in the lane schedules ticks into the audio graph
//      (dripLog count rises while the clock steps through the shower), and a dry
//      clock schedules none;
//   3. the debug hook's gain is positive near an eave in the lane, zero far
//      outside earshot, and muffled on the plaza side of the north wall;
//   4. the tick is silent when the sound is muted and comes back when unmuted;
//   5. a forced clock jump does not burst ticks;
//   6. the tick events the page reports at the player's spot match the pure
//      module's window rules (sorted, at most 3, inside the window);
//   7. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round253.mjs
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

  // --- 1. the hooks exist and the voice table is on the eaves -----------------
  const hook = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const a = api.audio;
    const { eaveDripVoices } = await import('./src/eavedripsound.js');
    const { dropsEaveXs } = await import('./src/lanecanopydrops.js');
    const voices = eaveDripVoices();
    const eaveXs = dropsEaveXs();
    const onEave = voices.every((v) => Math.min(Math.abs(v.x - eaveXs[0]), Math.abs(v.x - eaveXs[1])) <= 0.28 + 1e-6);
    const west = voices.filter((v) => Math.abs(v.x - eaveXs[0]) < Math.abs(v.x - eaveXs[1])).length;
    const east = voices.length - west;
    return {
      hasDrip: typeof a?.drip === 'function',
      hasLog: typeof a?.dripLog === 'function',
      hasClear: typeof a?.clearDripLog === 'function',
      hasEaveDrip: !!a?.eaveDrip && typeof a.eaveDrip.gain === 'function' && typeof a.eaveDrip.events === 'function',
      voices: a?.eaveDrip?.voices?.(),
      table: voices.length,
      onEave, west, east,
      started: a.started, enabled: a.enabled
    };
  });
  check('api.audio exposes the drip hooks and the voice table hangs on both eaves',
    hook.hasDrip && hook.hasLog && hook.hasClear && hook.hasEaveDrip
      && hook.voices === 12 && hook.table === 12 && hook.onEave && hook.west > 0 && hook.east > 0,
    hook);

  // In the lane, under the canopy's eave (x 5.7 side), at a raining second.
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(6.2, -21.75, 0, 0);
    api.audio.clearDripLog();
    api.setClock(10); // weatherSchedule(10).raining true, intensity ~0.1875
  });
  // Let the page hand out ticks while the clock steps through the shower.
  const before = await page.evaluate(() => window.amazingAdventure.audio.dripLog().count);
  await sleep(6000);
  const raining = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const log = api.audio.dripLog();
    const last = log.entries[log.entries.length - 1] || null;
    return {
      count: log.count, entries: log.entries.length, last,
      clock: api.getClock(), started: api.audio.started, enabled: api.audio.enabled
    };
  });
  check('a raining clock in the lane schedules drip ticks into the audio graph',
    raining.started === true && raining.count > before && raining.entries > 0
      && !!raining.last && raining.last.gain > 0 && raining.last.gain <= 0.06 + 1e-9
      && raining.last.pitch >= 900 && raining.last.pitch <= 1700,
    { before, ...raining });

  // --- 3. the debug hook: near is positive, far is zero, behind the wall is muffled ---
  const gains = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const a = api.audio;
    api.setClock(10);
    const at = (x, z) => { api.player.placeAt(x, z, 0, 0); return a.eaveDrip.gain(10); };
    const lane = at(6.2, -21.75);
    const laneWide = at(10, -21.5);
    const far = at(0, 40);
    const plaza = at(3, -15);
    const junk = a.eaveDrip.gain('nope');
    const evJunk = a.eaveDrip.events(NaN, 5);
    return { lane, laneWide, far, plaza, junk, evJunkLen: evJunk.length, dry: (api.setClock(114), a.eaveDrip.gain(114)) };
  });
  check('the eave drip gain is positive in the lane, zero far away and muffled behind the wall',
    gains.lane > 0 && gains.laneWide > 0 && gains.far === 0 && gains.plaza > 0 && gains.plaza < gains.lane
      && gains.junk === 0 && gains.evJunkLen === 0 && gains.dry === 0,
    gains);

  // --- 4. muted is silent; unmuted comes back --------------------------------
  const muted = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const a = api.audio;
    api.setClock(10);
    api.player.placeAt(6.2, -21.75, 0, 0);
    a.setEnabled(false);
    const g = a.eaveDrip.gain(10);
    a.clearDripLog();
    const beforeCount = a.dripLog().count;
    await new Promise((r) => setTimeout(r, 1500));
    const after = a.dripLog().count;
    a.setEnabled(true);
    const gOn = a.eaveDrip.gain(10);
    return { g, beforeCount, after, gOn, enabled: a.enabled };
  });
  check('a muted soundscape schedules no drip ticks and unmuting restores the gain',
    muted.g === 0 && muted.after === muted.beforeCount && muted.gOn > 0 && muted.enabled === true, muted);

  // --- 5. a forced clock jump does not burst ticks ----------------------------
  const jump = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const a = api.audio;
    api.audio.clearDripLog();
    const beforeCount = a.dripLog().count;
    api.setClock(10);
    await new Promise((r) => setTimeout(r, 100));
    api.setClock(138); // a jump of 128 s, a raining pulse
    await new Promise((r) => setTimeout(r, 120));
    const afterJump = a.dripLog().count;
    return { beforeCount, afterJump, events: a.eaveDrip.events(10, 138).length };
  });
  check('a forced clock jump schedules no stale burst of ticks',
    jump.events === 0 && jump.afterJump - jump.beforeCount <= 3, jump);

  // --- 6. the page events obey the window rules -------------------------------
  const windowed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(10);
    api.player.placeAt(6.2, -21.75, 0, 0);
    const ev = api.audio.eaveDrip.events(10, 10.5);
    const sorted = ev.every((e, i) => i === 0 || e.at >= ev[i - 1].at);
    const inside = ev.every((e) => e.at > 10 && e.at <= 10.5);
    const finite = ev.every((e) => ['at', 'x', 'z', 'gain', 'pan', 'pitch'].every((k) => Number.isFinite(e[k])));
    return { len: ev.length, sorted, inside, finite, first: ev[0] || null };
  });
  check('the page reports eave drip events inside the window, sorted and capped',
    windowed.len >= 1 && windowed.len <= 3 && windowed.sorted && windowed.inside && windowed.finite, windowed);

  // --- 7. screenshot (byte size only) and page errors -------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(138);
    api.player.placeAt(10, -20, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round253-eave-drip-sound.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round253-eave-drip-sound.png', bytes });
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
