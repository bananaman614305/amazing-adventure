// Round 234 browser check: once the lane has been walked at least once and no
// errand is news, the shared ambient ladder falls back to the road beyond the
// gate (`beyond_gate`) instead of the generic sky lines (`default`).
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. a fresh state's day key is still the generic default; the live player
//      state's day key is one of the keys the ladder can produce;
//   2. walking the real lamp round (lightLaneLanterns at dusk) sets laneEverLit
//      and moves the day key to beyond_gate;
//   3. an errand or perk still outranks the fallback and the lane still keeps
//      dusk and night;
//   4. junk / missing / throwing flags never throw and never pick the fallback;
//   5. the exchange is deterministic and its lines are the beyond_gate lines.
// Run: node scripts/test-round234.mjs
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

  const result = await page.evaluate(async () => {
    const amb = await import('/src/ambient.js');
    const s = await import('/src/state.js');
    const areas = await import('/src/areas.js');
    const api = window.amazingAdventure;

    const live = api && typeof api.getState === 'function' ? api.getState() : null;
    const fresh = s.createInitialState();
    const walked = s.createInitialState();
    const walkResult = areas.lightLaneLanterns(walked, 'dusk');

    const busy = s.createInitialState();
    busy.flags.laneEverLit = true;
    busy.quests.toll = 'collected';

    const junk = {};
    for (const [name, flags] of Object.entries({
      nullFlags: null,
      emptyFlags: {},
      falseFlag: { laneEverLit: false },
      numberFlag: { laneEverLit: 1 },
      stringFlag: { laneEverLit: 'yes' }
    })) {
      try {
        const st = s.createInitialState();
        st.flags = flags;
        junk[name] = amb.scriptKeyFor(st, 'day');
      } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwing = s.createInitialState();
    Object.defineProperty(throwing, 'flags', { get() { throw new Error('boom'); } });
    try { junk.throwingFlags = amb.scriptKeyFor(throwing, 'day'); } catch (e) { junk.throwingFlags = `THREW: ${e && e.message}`; }

    const a = { id: 'mara' };
    const b = { id: 'halden' };
    const ex1 = amb.buildExchange({ state: walked, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } });
    const ex2 = amb.buildExchange({ state: walked, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } });
    const freshEx = amb.buildExchange({ state: fresh, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } });

    let liveKey = null;
    try { liveKey = live ? amb.scriptKeyFor(live, 'day') : null; } catch (e) { liveKey = `THREW: ${e && e.message}`; }

    return {
      hasLive: !!live,
      liveKey,
      freshDay: amb.scriptKeyFor(fresh, 'day'),
      walkChanged: walkResult.changed,
      walkFlag: walked.flags.laneEverLit,
      walkedDay: amb.scriptKeyFor(walked, 'day'),
      walkedDusk: amb.scriptKeyFor(walked, 'dusk'),
      walkedNight: amb.scriptKeyFor(walked, 'night'),
      busyDay: amb.scriptKeyFor(busy, 'day'),
      junk,
      lines: ex1.map((l) => ({ speaker: l.speakerId, name: l.speakerName, text: l.text })),
      deterministic: JSON.stringify(ex1) === JSON.stringify(ex2),
      freshFirst: freshEx[0].text,
      scriptFirst: amb.SCRIPTS.beyond_gate[0][1],
      hasScript: Array.isArray(amb.SCRIPTS.beyond_gate) && amb.SCRIPTS.beyond_gate.length === 3
    };
  });

  check('a fresh state still falls back to the generic day lines',
    result.freshDay === 'default', { freshDay: result.freshDay });

  check('the live booted state produces a real ladder key',
    result.liveKey !== null && typeof result.liveKey === 'string' && !/THREW/.test(result.liveKey) && result.liveKey.length > 0,
    { hasLive: result.hasLive, liveKey: result.liveKey });

  check('walking the lamp round moves the day fallback to beyond_gate',
    result.walkChanged === true && result.walkFlag === true &&
    result.walkedDay === 'beyond_gate' && result.walkedDusk === 'lane_lit' && result.walkedNight === 'lane_lit',
    { walkChanged: result.walkChanged, walkFlag: result.walkFlag, walkedDay: result.walkedDay, walkedDusk: result.walkedDusk, walkedNight: result.walkedNight });

  check('a real errand outranks the beyond-gate fallback',
    result.busyDay === 'toll_collected', { busyDay: result.busyDay });

  check('junk, missing and throwing flags never throw and never pick the fallback',
    Object.values(result.junk).every((k) => k === 'default'), result.junk);

  check('the beyond-gate exchange is the three beyond_gate lines, the same twice, and not the generic lines',
    result.hasScript && result.lines.length === 3 &&
    result.lines[0].speaker === 'mara' && result.lines[1].speaker === 'halden' &&
    result.lines[0].text === result.scriptFirst &&
    result.lines[0].text !== result.freshFirst &&
    result.deterministic,
    { lines: result.lines, deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round234-beyond-gate.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 234 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
