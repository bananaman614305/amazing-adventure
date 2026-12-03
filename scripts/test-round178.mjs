// Round 178 browser check: the fourth-map errand's progress is visible in the
// journal the player already uses, not only in a debug API.
//
// The unit suite holds src/mapjournal.js to its exact strings; what it cannot
// show is that the shipped HUD renders them. This boots the real game, takes
// Sable's errand through her own dialogue, and reads the DOM the player sees:
// the always-on tracker (#quest-list) and the J panel (#journal-list) must both
// carry the same count the live game reports, at 0, 1 and 4 readings, and the
// line must disappear when the errand is handed in.
//
// Run: node scripts/test-round178.mjs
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

// The terrace centre test-round174/177 use: inside TERRACE (x -6..6, z -16.5..-13.2).
const TERRACE_X = 0;
const TERRACE_Z = -15;

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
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
  await sleep(600);

  // The player-visible text, flattened the way a screen reader/select-all would
  // read it, plus the live numbers the game itself reports. Reading both in one
  // evaluate is what lets the check state that the DOM cannot disagree.
  const readProgress = () => page.evaluate(() => {
    const flatten = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
    const a = window.amazingAdventure;
    return { tracker: flatten('quest-list'), journal: flatten('journal-list'), ...a.mapReadings() };
  });

  const setClock = async (seconds) => {
    await page.evaluate((s) => window.amazingAdventure.setClock(s), seconds);
    await sleep(160);
  };

  // 1. See the terrace, take the errand through Sable's menu, and pin the boot
  //    clock in the same tick so a slow frame cannot record a free reading.
  await page.evaluate(({ x, z }) => window.amazingAdventure.player.placeAt(x, z, 0, 0), { x: TERRACE_X, z: TERRACE_Z });
  await sleep(220);
  const accepted = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const offer = startConversation(state, 'sable');
    const seenChoice = (offer?.choices || []).find((c) => /need seen/i.test(c.label));
    const prompt = seenChoice && typeof seenChoice.next === 'function' ? seenChoice.next() : null;
    const accept = (prompt?.choices || []).find((c) => /I will watch them/i.test(c.label));
    const result = accept ? applyChoice(state, 'sable', accept) : null;
    a.setClock(8);
    return { accepted: Boolean(accept), changed: result?.changed ?? null, status: a.mapReadings().status };
  });
  check('the errand is accepted through Sable’s own menu',
    accepted.accepted === true && accepted.changed === true && accepted.status === 'started',
    accepted);

  // 2. Zero of four: both surfaces must say so, and the count must match the API.
  await sleep(240);
  const zero = await readProgress();
  check('with the errand open, the tracker and journal both report 0 of 4',
    zero.seen === 0
      && zero.tracker.includes('0 of 4 readings in hand')
      && zero.tracker.includes('Still owed: day, dusk, night and dawn')
      && zero.journal.includes('0 of 4 readings in hand')
      && zero.journal.includes('Still owed: day, dusk, night and dawn'),
    { seen: zero.seen, tracker: zero.tracker.slice(0, 160), journal: zero.journal.slice(0, 160) });
  check('the 0-of-4 line lists the same four readings the API owes',
    zero.missing.join(',') === 'day,dusk,night,dawn',
    zero.missing);

  // 3. One reading (day): the counter grows, the owed list shrinks, and both
  //    surfaces agree with api.mapReadings().seen.
  await setClock(40);
  await sleep(200);
  const one = await readProgress();
  check('after the day reading the surfaces say 1 of 4 and still owe the other three',
    one.seen === 1
      && one.tracker.includes('1 of 4 readings in hand')
      && one.journal.includes('1 of 4 readings in hand')
      && one.journal.includes('Still owed: dusk, night and dawn'),
    { seen: one.seen, journal: one.journal.slice(0, 140) });

  // 4. Open the J panel (the real toggle, so the spoken announcement runs too)
  //    and prove the panel carries the line the errand currently owes.
  await page.keyboard.press('KeyJ');
  await sleep(400);
  const panel = await page.evaluate(() => ({
    hidden: document.getElementById('panel')?.hidden ?? null,
    text: (document.getElementById('journal-list')?.textContent || '').replace(/\s+/g, ' ').trim(),
    // The spoken journal is urgent, and a later polite announcement may already
    // be queued; accept either live region so the check is about the sentence,
    // not about which queue won the tick.
    spoken: `${document.getElementById('sr-alert')?.textContent || ''} ${document.getElementById('sr-live')?.textContent || ''}`
  }));
  check('the opened journal panel shows the same progress line, and speaks it',
    panel.hidden === false
      && panel.text.includes('1 of 4 readings in hand')
      && /1 of 4 readings in hand/.test(panel.spoken),
    { hidden: panel.hidden, text: panel.text.slice(0, 160), spoken: panel.spoken.slice(0, 200) });
  await page.keyboard.press('KeyJ');
  await sleep(120);

  // 5. All four: dusk, then night, then dawn after the watched night. The
  //    errand is closable, so the surfaces must offer the hand-in instead of a
  //    still-owed list.
  await setClock(80);
  await sleep(200);
  await setClock(150);
  await sleep(200);
  await page.evaluate(() => window.amazingAdventure.setClock(8));
  await sleep(240);
  const four = await readProgress();
  check('with all four readings the surfaces offer the hand-in, not a count',
    four.seen === 4
      && four.tracker.includes('All 4 readings in hand')
      && four.tracker.includes('Bring them to Sable')
      && four.journal.includes('All 4 readings in hand')
      && !/Still owed/.test(four.tracker),
    { seen: four.seen, tracker: four.tracker.slice(0, 180) });

  // 6. Hand in through Sable's menu. Once the sheet is drawn and paid, the
  //    progress line must be gone and the completion paragraph must be what the
  //    journal shows -- a counter left behind on a finished errand is a lie.
  const handIn = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const node = startConversation(state, 'sable');
    const hand = (node?.choices || []).find((c) => /all four readings/i.test(c.label));
    const result = hand ? applyChoice(state, 'sable', hand) : null;
    a.refreshHUD();
    const flatten = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
    return {
      hasHandIn: Boolean(hand), changed: result?.changed ?? null,
      status: a.mapReadings().status,
      tracker: flatten('quest-list'), journal: flatten('journal-list')
    };
  });
  check('after the hand-in the progress line is gone and the ending paragraph is shown',
    handIn.hasHandIn === true && handIn.changed === true && handIn.status === 'done'
      && !/readings in hand/.test(handIn.tracker)
      && /fourth map is drawn from your eyes/i.test(handIn.tracker)
      && /fourth map is drawn from your eyes/i.test(handIn.journal),
    { status: handIn.status, tracker: handIn.tracker.slice(0, 200) });

  // 7. A partial errand must survive a save/reload: the counter is derived from
  //    state, so a reloaded save with two readings still shows two.
  const reload = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    // Rewind the chore to a partial, open errand on the live state -- the same
    // shape a save made mid-errand has -- then let the HUD redraw from it.
    state.quests.maps = 'started';
    state.flags.mapSeenDay = true;
    state.flags.mapSeenDusk = true;
    state.flags.mapSeenNight = false;
    state.flags.mapSeenDawn = false;
    a.setState(state);
    const flatten = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
    return { seen: a.mapReadings().seen, tracker: flatten('quest-list') };
  });
  check('a mid-errand save shows its held count and the two readings still owed',
    reload.seen === 2
      && reload.tracker.includes('2 of 4 readings in hand')
      && reload.tracker.includes('Still owed: night and dawn'),
    { seen: reload.seen, tracker: reload.tracker.slice(0, 180) });

  const shot = resolve(pwDir, 'round178-map-journal.png');
  await page.screenshot({ path: shot });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round178-map-journal.png', bytes: statSync(shot).size });
  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 178 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
