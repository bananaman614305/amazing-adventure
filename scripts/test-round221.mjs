// Round 221 browser check: the trimmed plaza lamps reach the cast and the
// describe key.
//
// Round 221 makes two places that knew nothing about the wick trim say so:
// src/ambient.js gains a wicks_trimmed exchange at dusk/night (never over a lit
// lane) and src/timeannounce.js/timeannounce + announce gain plazaTrimmed so
// the describe key names the trimmed plaza lamps. Both are pure modules; this
// boots the real game and checks them through the real page:
//   1. the describe key before a trim at dusk names the phase, not the lamps;
//   2. after the real performWicksTrim() at dusk it names the trimmed lamps,
//      while a lit lane sentence is not claimed;
//   3. the in-page ambient module picks wicks_trimmed at night once trimmed,
//      and a lit lane still picks lane_lit;
//   4. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round221.mjs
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

  // Stand at the fountain (2.4 m north of the centre, outside the collider) so
  // the describe key names the fountain and the time.
  await page.evaluate(() => window.amazingAdventure.player.placeAt(0, -2.4, 0, 0));
  await sleep(200);

  // --- 1. Before the trim: dusk names the phase ----------------------------
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(200);
  const before = await page.evaluate(() => {
    const a = window.amazingAdventure;
    return { describe: a.describe(), trimmed: a.getState().flags.wicksTrimmed === true };
  });
  check('before the trim the describe key at dusk names the dusk phase',
    before.trimmed === false && /It is 18:27 and the plaza is in Dusk\./.test(before.describe) &&
    !/trimmed plaza lamps/.test(before.describe), before);

  // --- 2. Trim through the real path, then describe ------------------------
  const trimmed = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.quests.lanterns = 'done';
    s.quests.wicks = 'started';
    a.setState(s);
    const result = a.performWicksTrim();
    return { changed: result.changed, message: result.message, flag: a.getState().flags.wicksTrimmed === true };
  });
  check('performWicksTrim at dusk sets the trim flag', trimmed.changed === true && trimmed.flag === true, trimmed);
  await sleep(200);
  const after = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    // The lane stays dark here: the trim is the plaza's own lamp round.
    return { laneLit: s.flags.laneLanternsLit === true, describe: a.describe() };
  });
  // The clock ticks while the page waits, so the minute can move on: match the
  // sentence shape rather than the exact minute.
  check('after the trim the describe key at dusk names the trimmed plaza lamps',
    after.laneLit === false &&
    /It is \d{2}:\d{2} and the trimmed plaza lamps are burning steady\./.test(after.describe) &&
    !/lane lanterns are burning/.test(after.describe), after);

  // --- 3. The in-page ambient module picks the trimmed script --------------
  const ambient = await page.evaluate(async () => {
    const m = await import('/src/ambient.js');
    const a = window.amazingAdventure;
    const trimmedState = JSON.parse(JSON.stringify(a.getState()));
    const litState = JSON.parse(JSON.stringify(trimmedState));
    litState.flags.laneLanternsLit = true;
    const fresh = { quests: {}, flags: {}, outcomes: {}, perks: {} };
    const pair = { id: 'mara' }, pair2 = { id: 'halden' };
    const build = (state, phase) => {
      const key = m.scriptKeyFor(state, phase);
      return { key, lines: m.buildExchange({ state, phase, a: pair, b: pair2, names: { mara: 'Mara', halden: 'Halden' } }).map((l) => l.text) };
    };
    const untrimmedDay = JSON.parse(JSON.stringify(trimmedState));
    untrimmedDay.flags.wicksTrimmed = false;
    return {
      freshNight: build(fresh, 'night').key,
      trimmedNight: build(trimmedState, 'night'),
      litNight: build(litState, 'night').key,
      trimmedDay: build(trimmedState, 'day').key,
      untrimmedDay: build(untrimmedDay, 'day').key
    };
  });
  check('the ambient cast talks about the trimmed plaza lamps at night',
    ambient.freshNight === 'night' && ambient.trimmedNight.key === 'wicks_trimmed' &&
    ambient.trimmedNight.lines.some((t) => /plaza lamps/i.test(t)) &&
    ambient.trimmedNight.lines.every((t) => !/\blane\b/i.test(t)), ambient);
  check('a lit lane still outranks the trimmed plaza, and day ignores the trim',
    ambient.litNight === 'lane_lit' && ambient.trimmedDay === ambient.untrimmedDay, ambient);

  // --- 4. Day: the same flag changes nothing in the describe sentence ------
  // setClock(10) is day, and the game's own dawn rule clears the trim at day,
  // so the flag is put back by hand to prove the sentence itself ignores it.
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(200);
  const day = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const clearedByDawn = s.flags.wicksTrimmed !== true;
    s.flags.wicksTrimmed = true;
    a.setState(s);
    return { clearedByDawn, describe: a.describe() };
  });
  check('in day the describe key names the day phase, not the trimmed lamps',
    day.clearedByDawn && /It is \d{2}:\d{2} and the plaza is in Day\./.test(day.describe) &&
    !/trimmed plaza lamps/.test(day.describe), day);

  await page.screenshot({ path: resolve(pwDir, 'round221-trimmed-describe.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round221-trimmed-describe.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round221-trimmed-describe.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 221 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
