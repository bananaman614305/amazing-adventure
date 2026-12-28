// Round 225 browser check: the fourth-map errand reaches the cast and the describe key.
//
// Round 225 makes Sable's fourth-map errand audible in two places that knew
// nothing of it: the NPC-to-NPC gossip bank (src/ambient.js gains maps_owed,
// maps_hand and maps_done, chosen at day) and the describe key on the north
// terrace (src/announce.js appends the errand's progress sentence from
// src/mapjournal.js while the errand is open and the player stands on the
// gallery). This boots the real game and checks through the public API:
//   1. on the terrace with the errand open and one reading recorded, describe()
//      names the progress and the readings still owed; off the terrace it does not;
//   2. the describe key (C) on the terrace speaks the same sentence into the
//      live region;
//   3. the in-page ambient module picks maps_owed / maps_hand / maps_done at day
//      from the real errand states, and the night lane lines still win;
//   4. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round225.mjs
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

  // --- 1. The describe key on the terrace names the owed readings ----------
  const terrace = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const fm = await import('/src/fourthmap.js');
    const tm = await import('/src/terrace.js');
    const s = a.getState();
    tm.visitTerrace(s);
    const started = fm.startMaps(s);
    const first = fm.recordMapReading(s, 'day');
    a.setState(s);
    const T = a.TERRACE;
    a.player.placeAt((T.minX + T.maxX) / 2, (T.minZ + T.maxZ) / 2, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    const on = a.describe();
    a.player.placeAt(0, 4.0, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    const off = a.describe();
    // Leave the clock at the reading the errand is on so the frame loop does
    // not record another sheet while the checks below run.
    return {
      started: started.changed === true,
      first: first.changed === true,
      on,
      off,
      owed: '1 of 4 readings in hand. Still owed: dusk, night and dawn.'
    };
  });
  const owedLine = '1 of 4 readings in hand. Still owed: dusk, night and dawn.';
  check('on the terrace with the errand open, describe names the readings still owed',
    terrace.started && terrace.first && terrace.on.includes('north terrace') &&
    terrace.on.includes(owedLine) && terrace.off.includes(owedLine) === false, terrace);

  // --- 2. The C key on the terrace speaks it into the live region ----------
  const key = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const T = a.TERRACE;
    a.player.placeAt((T.minX + T.maxX) / 2, (T.minZ + T.maxZ) / 2, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    // The game listens on document; a keydown dispatched on window never reaches it.
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', cancelable: true }));
    await new Promise((r) => setTimeout(r, 150));
    return { sr: a.srAlertText(), readings: a.mapReadings() };
  });
  check('the describe key on the terrace speaks the fourth-map progress',
    key.sr.includes('north terrace') && key.sr.includes(owedLine) && key.readings.seen >= 1, key);

  // --- 3. The in-page ambient module picks the fourth-map gossip by day -----
  const ambient = await page.evaluate(async () => {
    const m = await import('/src/ambient.js');
    const fm = await import('/src/fourthmap.js');
    const tm = await import('/src/terrace.js');
    const base = () => {
      const s = { quests: { maps: 'none', lanterns: 'none', key: 'none', toll: 'none', ledger: 'none', arrears: 'none', cheer: 'none', nightlight: 'none', wicks: 'none', tally: 'none', pipnote: 'none' }, flags: {}, inventory: [], reputation: {}, outcomes: {}, perks: {} };
      tm.visitTerrace(s);
      fm.startMaps(s);
      return s;
    };
    const owed = base();
    fm.recordMapReading(owed, 'day');
    const hand = base();
    for (const r of ['day', 'dusk', 'night']) fm.recordMapReading(hand, r);
    fm.recordMapReading(hand, 'dawn', 'night');
    const done = base();
    for (const r of ['day', 'dusk', 'night']) fm.recordMapReading(done, r);
    fm.recordMapReading(done, 'dawn', 'night');
    fm.drawMaps(done);
    fm.finishMaps(done);
    const pair = { id: 'mara' }, pair2 = { id: 'halden' };
    const build = (state, phase) => {
      const key = m.scriptKeyFor(state, phase);
      return { key, lines: m.buildExchange({ state, phase, a: pair, b: pair2, names: { mara: 'Mara', halden: 'Halden' } }).map((l) => l.text) };
    };
    return {
      owedDay: build(owed, 'day'),
      handDay: build(hand, 'day'),
      doneDay: build(done, 'day'),
      doneNight: build(done, 'night').key,
      doneDusk: build(done, 'dusk').key,
      owedNight: build(owed, 'night').key
    };
  });
  check('the ambient cast talks about the fourth-map errand at day, in order',
    ambient.owedDay.key === 'maps_owed' && ambient.handDay.key === 'maps_hand' &&
    ambient.doneDay.key === 'maps_done' &&
    ambient.owedDay.lines.length >= 2 && ambient.handDay.lines.length >= 2 && ambient.doneDay.lines.length >= 2,
    { owed: ambient.owedDay.key, hand: ambient.handDay.key, done: ambient.doneDay.key,
      owedOpen: ambient.owedDay.lines[0], doneOpen: ambient.doneDay.lines[0] });
  check('the night lane lines still outrank the fourth-map gossip',
    ambient.doneNight === 'night' && ambient.doneDusk === 'lane_dark' && ambient.owedNight === 'night',
    { doneNight: ambient.doneNight, doneDusk: ambient.doneDusk, owedNight: ambient.owedNight });

  const shotPath = resolve(pwDir, 'round225-terrace-maps.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 225 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
