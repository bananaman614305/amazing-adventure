// Round 179 browser check: a save made mid-errand restores the owed readings
// after a real reload, and the toast and journal now name what is owed.
//
// The unit suite pins the pure strings -- `fourthmap.js`'s toast sentence and
// `mapjournal.js`'s journal counter -- against a state it builds by hand. What
// it cannot show is that the *shipped page* writes those strings: that the four
// reading flags survive a save, that a reload re-reads them and re-renders the
// same count and owed list, and that the toast a player actually sees names the
// hours still missing. So this boots the real game, takes Sable's errand through
// her own dialogue exactly as round 178 does, watches two readings, saves and
// reloads the way a player's pause would, and reads the DOM the player sees.
//
// The reload is the point. A counter derived from live state proves nothing
// about persistence; only a fresh page reading a save can say the owed readings
// came back.
//
// Run: node scripts/test-round179.mjs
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

// The terrace centre test-round174/177/178 use: inside TERRACE (x -6..6, z -16.5..-13.2).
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
  // evaluate is what lets a check state that the DOM cannot disagree.
  const readProgress = () => page.evaluate(() => {
    const flatten = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
    const a = window.amazingAdventure;
    return { tracker: flatten('quest-list'), journal: flatten('journal-list'), ...a.mapReadings() };
  });

  // The toasts are div.toast children of #toast-stack, each removed after ~3s.
  // They are collected right after the frame's reading check so a toast cannot
  // expire before it is read. Flattened so a wrapped sentence still matches.
  const readToasts = () => page.evaluate(() => {
    const stack = document.getElementById('toast-stack');
    const text = (stack?.textContent || '').replace(/\s+/g, ' ').trim();
    const count = stack ? stack.querySelectorAll('.toast').length : 0;
    return { text, count };
  });

  // Each reading is recorded by the frame loop's checkMapReadings, but the frame
  // is not guaranteed to have run in the tick after setClock, so the check is
  // driven by hand -- the same call the loop makes -- and the toast is snapshotted
  // in the same evaluate, before the 3s fade can erase it.
  const recordPhase = async (seconds, screenshotName) => {
    await page.evaluate((s) => {
      window.amazingAdventure.setClock(s);
      window.amazingAdventure.checkMapReadings();
    }, seconds);
    await sleep(200);
    const toasts = await readToasts();
    const shot = resolve(pwDir, screenshotName);
    await page.screenshot({ path: shot });
    return { toasts, shot };
  };

  // 1. See the terrace, take the errand through Sable's menu, and pin the boot
  //    clock so a slow frame cannot record a free reading before the acceptance
  //    is asserted.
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

  // 2. Day: the first reading records, and its toast names the three hours still
  //    owed in the round-179 part-A wording.
  const day = await recordPhase(40, 'round179-readings-day.png');
  const dayProgress = await readProgress();
  check('after the day reading the toast names dusk, night and dawn as still owed',
    day.toasts.count >= 1
      && day.toasts.text.includes('Still owed: dusk, night and dawn.'),
    { seen: dayProgress.seen, toasts: day.toasts });

  // 3. Dusk: the second reading records, and its toast narrows the owed list to
  //    the two hours left.
  const dusk = await recordPhase(80, 'round179-readings-dusk.png');
  const duskProgress = await readProgress();
  check('after the dusk reading the toast names night and dawn as still owed',
    dusk.toasts.count >= 1
      && dusk.toasts.text.includes('Still owed: night and dawn.'),
    { seen: duskProgress.seen, toasts: dusk.toasts });

  // 4. Two of four held, two owed: the count and the owed list the API reports,
  //    which is what the save below must round-trip.
  check('with day and dusk held the errand owes night and dawn',
    duskProgress.seen === 2 && JSON.stringify(duskProgress.missing) === JSON.stringify(['night', 'dawn']),
    { seen: duskProgress.seen, missing: duskProgress.missing });

  // 5. Save the mid-errand state exactly as the pause menu would, then really
  //    reload the page. A reload, not a setState round-trip, is the only thing
  //    that can show the flags persisted to storage and were read back.
  const savedState = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.saves.save(a.getState(), {
      x: a.player.position.x,
      z: a.player.position.z,
      yaw: a.player.yaw,
      clock: a.getClock().seconds
    });
    return { seen: a.mapReadings().seen, missing: a.mapReadings().missing, status: a.mapReadings().status };
  });
  check('the mid-errand save is written with two readings held',
    savedState.seen === 2
      && JSON.stringify(savedState.missing) === JSON.stringify(['night', 'dawn'])
      && savedState.status === 'started',
    savedState);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(600);
  // There is no auto-continue: if a save was found the game offers #continue and
  // waits. Click it (mirroring test-round2) so the saved errand is the live one.
  const continueVisible = await page.evaluate(() => {
    const el = document.getElementById('continue');
    return Boolean(el) && el.hidden === false;
  });
  if (continueVisible) {
    await page.click('#continue');
    await sleep(600);
  }

  // 6. The reloaded page re-reads the save: same status, same count, same owed
  //    list, and the journal and tracker both render the persisted count.
  const reloaded = await readProgress();
  check('after the reload the errand is still started with two readings held',
    reloaded.status === 'started'
      && reloaded.seen === 2
      && JSON.stringify(reloaded.missing) === JSON.stringify(['night', 'dawn']),
    { continue: continueVisible, status: reloaded.status, seen: reloaded.seen, missing: reloaded.missing });
  check('the reloaded journal names the count and the two owed readings',
    reloaded.journal.includes('2 of 4 readings in hand')
      && reloaded.journal.includes('Still owed: night and dawn'),
    { journal: reloaded.journal.slice(0, 200) });
  check('the reloaded tracker still names the errand',
    /readings in hand/.test(reloaded.tracker) && /Still owed: night and dawn/.test(reloaded.tracker),
    { tracker: reloaded.tracker.slice(0, 200) });

  // 7. Night then dawn *after* the reload: this also proves the dawn rule still
  //    works across a page load, because dawn only counts when the frame's last
  //    reading was night. Set night, let its frame settle, then dawn.
  await recordPhase(150, 'round179-readings-night.png');
  await page.evaluate(() => {
    window.amazingAdventure.setClock(8);
    window.amazingAdventure.checkMapReadings();
  });
  await sleep(240);
  const four = await readProgress();
  check('all four readings record after the reload and none are owed',
    four.seen === 4 && Array.isArray(four.missing) && four.missing.length === 0,
    { seen: four.seen, missing: four.missing });

  const dawnShot = resolve(pwDir, 'round179-readings-dawn.png');
  await page.screenshot({ path: dawnShot });
  check('screenshots saved per phase (byte size only; no visual inspection claimed)',
    [day.shot, dusk.shot, dawnShot].every((p) => statSync(p).size > 1000),
    {
      paths: ['round179-readings-day.png', 'round179-readings-dusk.png', 'round179-readings-night.png', 'round179-readings-dawn.png'],
      sizes: [day.shot, dusk.shot, dawnShot].map((p) => statSync(p).size)
    });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 179 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
