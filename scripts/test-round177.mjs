// Round 177 browser check: Sable's fourth-map errand, driven through the real
// booted game rather than the pure module in isolation.
//
// The unit suite holds fourthmap.js to its contract; what it cannot show is that
// the shipped frame loop wires that contract correctly. This drives the actual
// game: the errand is offered only after the terrace is seen, the clock's reading
// is recorded while the player stands there, the mid-morning boot clock does not
// hand over dawn for free, and the hand-in pays exactly once.
//
// Run: node scripts/test-round177.mjs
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

// The terrace centre test-round174 uses: inside TERRACE (x -6..6, z -16.5..-13.2).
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

  // Pin the low tier so the software rasteriser gives a reproducible run.
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  // The errand's live view plus the toast it is expected to raise. mapToasts
  // counts only the sheet messages, so a lingering welcome or terrace toast does
  // not stand in for a recorded reading.
  const readMaps = () => page.evaluate(() => {
    const a = window.amazingAdventure;
    const toasts = [...document.querySelectorAll('.toast')].map((el) => el.textContent || '');
    return { ...a.mapReadings(), mapToasts: toasts.filter((t) => /sheet is in your head/i.test(t)).length };
  });
  const setClock = async (seconds) => {
    await page.evaluate((s) => window.amazingAdventure.setClock(s), seconds);
    await sleep(160);
  };

  // 1. Before the terrace is seen there is no errand, in any of Sable's openings,
  //    and the chore still reads 'none'.
  const beforeTerrace = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const node = startConversation(state, 'sable');
    const labels = (node?.choices || []).map((c) => c.label);
    return { seen: a.terraceSeen(), status: a.mapReadings().status, offers: labels.some((l) => /need seen/i.test(l)), labels };
  });
  check('Sable offers no fourth-map errand before the terrace is seen',
    beforeTerrace.seen === false && beforeTerrace.status === 'none' && beforeTerrace.offers === false,
    beforeTerrace);

  // 2. Stand on the terrace through the real frame-tick path, so the visit flag
  //    and the clock reading are the game's own, not the harness's.
  await page.evaluate(({ x, z }) => window.amazingAdventure.player.placeAt(x, z, 0, 0), { x: TERRACE_X, z: TERRACE_Z });
  await sleep(220);
  const onTerrace = await readMaps();
  check('standing on the terrace sets the visit flag and reports a clock reading',
    (await page.evaluate(() => window.amazingAdventure.terraceSeen())) === true
      && typeof onTerrace.reading === 'string',
    onTerrace);

  // 3. Take the errand through Sable's dialogue: only the explicit acceptance
  //    starts it.
  const accepted = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const { questStatus } = await import('./src/state.js');
    const offer = startConversation(state, 'sable');
    const seenChoice = (offer?.choices || []).find((c) => /need seen/i.test(c.label));
    const prompt = seenChoice && typeof seenChoice.next === 'function' ? seenChoice.next() : null;
    const accept = (prompt?.choices || []).find((c) => /I will watch them/i.test(c.label));
    const result = accept ? applyChoice(state, 'sable', accept) : null;
    // Pin the clock to the boot time in the same tick: a slow host must not get
    // a free frame between accepting and the boot-clock guard, or a recording
    // could slip in and the guard would be testing nothing.
    a.setClock(8);
    return {
      offered: Boolean(seenChoice), accepted: Boolean(accept),
      changed: result?.changed ?? null,
      status: questStatus(state, 'maps'), live: a.mapReadings().status
    };
  });
  check('accepting Sable’s offer starts the fourth map, and the live game agrees',
    accepted.offered === true && accepted.accepted === true && accepted.changed === true
      && accepted.status === 'started' && accepted.live === 'started',
    accepted);

  // 4. The boot-clock guard, first: with the quest started and nothing recorded,
  //    dropping the clock straight to 8 (the spawn time, inside the dawn window)
  //    must not record dawn -- there was no watched night before it.
  await page.evaluate(() => window.amazingAdventure.setClock(8));
  await sleep(360); // a few frames
  const guard = await readMaps();
  check('dawn at clock 8 is refused while no night has been watched',
    guard.seen === 0 && guard.reading === 'dawn' && guard.missing.length === 4,
    guard);

  // 5. Day, then dusk, then night: each records once through the frame loop, one
  //    toast per sheet, and the owed list shrinks by one each time.
  for (const [seconds, name] of [[40, 'day'], [80, 'dusk'], [150, 'night']]) {
    const before = await readMaps();
    await setClock(seconds);
    const after = await readMaps();
    check(`the ${name} reading is recorded on the frame tick and toasts`,
      after.seen === before.seen + 1 && after.missing.length === before.missing.length - 1
        && after.reading === name && after.mapToasts >= 1,
      { name, before: { seen: before.seen, missing: before.missing }, after: { seen: after.seen, missing: after.missing, toasts: after.mapToasts } });
  }

  // 6. With three sheets in hand, Sable's reminder names the one still owed.
  const reminder = await page.evaluate(async () => {
    const state = window.amazingAdventure.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const node = startConversation(state, 'sable');
    const about = (node?.choices || []).find((c) => /fourth map/i.test(c.label));
    const reply = about && typeof about.next === 'function' ? about.next() : null;
    return { hasAbout: Boolean(about), text: reply?.text || '', seen: window.amazingAdventure.mapReadings().seen };
  });
  check('Sable’s fourth-map reminder names the dawn reading still owed',
    reminder.hasAbout === true && reminder.seen === 3 && /dawn reading/i.test(reminder.text),
    reminder);

  // 7. Dawn only lands after a watched night: stay on night, let the frame loop
  //    see it, then roll to 8. All four sheets, nothing owed.
  await setClock(150);
  await page.evaluate(() => window.amazingAdventure.setClock(8));
  await sleep(160);
  const dawn = await readMaps();
  check('dawn records after the night and completes all four readings',
    dawn.seen === 4 && dawn.missing.length === 0 && dawn.reading === 'dawn',
    dawn);

  // 8. Hand in through Sable's own menu, with nothing else calling the pure act
  //    first. That is the point of this check: an errand whose closing step has
  //    no in-game caller is a soft-lock, so the button must do all of it.
  const handIn = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const { finishMaps } = await import('./src/fourthmap.js');
    const { coins, questStatus } = await import('./src/state.js');
    const { reputation } = await import('./src/factions.js');
    const before = questStatus(state, 'maps');
    const node = startConversation(state, 'sable');
    const hand = (node?.choices || []).find((c) => /all four readings/i.test(c.label));
    const coinsBefore = coins(state);
    const keepersBefore = reputation(state, 'keepers');
    const result = hand ? applyChoice(state, 'sable', hand) : null;
    const coinsAfter = coins(state);
    const keepersAfter = reputation(state, 'keepers');
    const again = finishMaps(state);
    return {
      before, hasHandIn: Boolean(hand),
      resultChanged: result?.changed ?? null, resultMessage: result?.message ?? '',
      status: questStatus(state, 'maps'),
      coinsBefore, coinsAfter, keepersBefore, keepersAfter,
      againChanged: again.changed, coinsAfterAgain: coins(state)
    };
  });
  check('the in-game hand-in closes the errand, pays 2 coins once and lifts Keepers by 4',
    handIn.before === 'started' && handIn.hasHandIn === true
      && handIn.resultChanged === true && handIn.status === 'done'
      && handIn.coinsAfter === handIn.coinsBefore + 2
      && handIn.keepersAfter === handIn.keepersBefore + 4
      && handIn.againChanged === false && handIn.coinsAfterAgain === handIn.coinsAfter,
    handIn);
  check('the hand-in message names the completion and the coins',
    /Quest complete: The Fourth Map \(\+2 coins\)/.test(handIn.resultMessage),
    handIn.resultMessage);

  // 9. The ending remembers the errand. sideWorkLines keys by choreId ('maps').
  const epilogue = await page.evaluate(async () => {
    const state = window.amazingAdventure.getState();
    const { QUEST_ORDER } = await import('./src/state.js');
    for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
    const { sideWorkLines } = await import('./src/epilogue.js');
    const lines = sideWorkLines(state);
    const mapLine = lines.find((l) => (l.choreId || l.chorusId) === 'maps');
    return { choreIds: lines.map((l) => l.choreId || l.chorusId), text: mapLine?.text || '' };
  });
  check('the epilogue names the fourth map among the side work',
    epilogue.choreIds.includes('maps') && /fourth map/i.test(epilogue.text),
    epilogue);

  // 10. Boot evidence only: a saved screenshot measured by size, and no page
  //     errors across the whole run.
  const shot = resolve(pwDir, 'round177-fourth-map.png');
  await page.screenshot({ path: shot });
  check('boot screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round177-fourth-map.png', bytes: statSync(shot).size });
  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 177 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
