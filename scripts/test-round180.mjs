// Round 180 browser check: the first climb made while the fourth-map errand is
// under way names every reading still owed, once and only once.
//
// Round 179's unit suite pins the pure strings; this shows the *shipped page*
// produces the hint at the moment it is supposed to and never repeats it. The
// hint is deliberately not tied to the one-time `seenTerrace` view: a player who
// takes the errand after they have already looked out from the terrace must
// still be told what is owed. So the case that matters is the first climb *after*
// the errand is accepted, even though the view itself was seen earlier.
//
// Two independent fresh-page scenarios, so neither depends on the other's state:
//
//   A. A climb that records nothing (boot hour, dawn) fires the hint, names all
//      four readings in sheet order, and sets the once flag. A second climb is
//      silent; the flag survives a real reload and stays silent there too.
//   B. A climb that records a reading (pinned to the day hour) delivers the owed
//      list exactly once, through the recording toast, and the hint is spent
//      silently — "Still owed:" must not appear twice.
//
// Plus the quiet branch: with the errand not started, a first climb shows the
// view and nothing is owed.
//
// Run: node scripts/test-round180.mjs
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

// The terrace centre test-round174/177/178/179 use: inside the terrace box.
const TERRACE_X = 0;
const TERRACE_Z = -15;
// A plaza spot off the terrace, used to step away and back.
const PLAZA_X = 0;
const PLAZA_Z = 0;
// Clock hours that are a reading the record would take / would not take. Dawn
// only counts after a night, so the boot hour (8s) never self-records.
const DAWN_CLOCK = 8;
const DAY_CLOCK = 40;

try {
  await openGame();

  // A page that has booted, dismissed the overlay, and is ready to drive.
  const pageErrors = [];
  async function openGame() {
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
    await sleep(600);
    return page;
  }

  // The toasts are div.toast children of #toast-stack. Flattened so a wrapped
  // sentence still matches, and counted so a duplicate (two owed lists) is seen.
  const readToasts = (page) => page.evaluate(() => {
    const stack = document.getElementById('toast-stack');
    const text = (stack?.textContent || '').replace(/\s+/g, ' ').trim();
    const count = stack ? stack.querySelectorAll('.toast').length : 0;
    // How many times the owed phrase appears in the flattened stack: a single
    // climb must never show it twice.
    const owedMentions = (text.match(/Still owed:/g) || []).length;
    return { text, count, owedMentions };
  });

  const readFlags = (page) => page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    return { hintShown: s.flags.mapHintShown === true, status: a.mapReadings().status, missing: a.mapReadings().missing };
  });

  // Place the player and let the *shipped frame loop* run its own checks. We do
  // not call checkTerraceView/checkMapReadings/checkMapHint by hand: the loop
  // already does, every frame, and hand-driving it races the loop (the loop can
  // fire the hint first, then a manual stack clear erases it). Clearing the
  // stack and placing happen in one synchronous evaluate, so nothing fires in
  // between; the wait then lets a few real frames pass. Reading well under the
  // ~3s toast fade keeps the evidence intact.
  const standAndCheck = async (page, x, z, screenshotName) => {
    await page.evaluate(({ x, z }) => {
      const stack = document.getElementById('toast-stack');
      if (stack) stack.replaceChildren();
      window.amazingAdventure.player.placeAt(x, z, 0, 0);
    }, { x, z });
    await sleep(300);
    const toasts = await readToasts(page);
    if (screenshotName) await page.screenshot({ path: resolve(pwDir, screenshotName) });
    return toasts;
  };

  // Take Sable's errand through her own dialogue, exactly as round 179 does.
  // The offer needs `seenTerrace`, so the caller must have visited the terrace.
  const acceptErrand = (page) => page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const offer = startConversation(s, 'sable');
    const seenChoice = (offer?.choices || []).find((c) => /need seen/i.test(c.label));
    const prompt = seenChoice && typeof seenChoice.next === 'function' ? seenChoice.next() : null;
    const accept = (prompt?.choices || []).find((c) => /I will watch them/i.test(c.label));
    const result = accept ? applyChoice(s, 'sable', accept) : null;
    return { accepted: Boolean(accept), changed: result?.changed ?? null, status: a.mapReadings().status };
  });

  const continueIfShown = async (page) => {
    const visible = await page.evaluate(() => {
      const el = document.getElementById('continue');
      return Boolean(el) && el.hidden === false;
    });
    if (visible) { await page.click('#continue'); await sleep(500); }
  };

  // --- Quiet branch: the errand is not started. ------------------------------
  {
    const page = await openGame();
    const first = await standAndCheck(page, TERRACE_X, TERRACE_Z, 'round180-terrace-no-errand.png');
    const flags = await readFlags(page);
    check('the first terrace visit without the errand shows the view but no owed hint',
      first.count >= 1
        && first.text.includes('From up here')
        && first.owedMentions === 0
        && flags.hintShown === false
        && flags.status === 'none',
      { toasts: first, flags });
    await page.close();
  }

  // --- Scenario A: a climb that records nothing fires the hint once. ---------
  {
    const page = await openGame();
    // First visit sets `seenTerrace`; the errand is not started yet, so no hint.
    await standAndCheck(page, TERRACE_X, TERRACE_Z);
    // Reload so a real save carries `seenTerrace` across, then take the errand
    // the way a player would: it is now offered.
    await page.evaluate(() => window.amazingAdventure.save());
    await sleep(400);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await sleep(400);
    await continueIfShown(page);
    // The save was written on the terrace, so the player respawns there. Step off
    // before taking the errand: otherwise the frame loop fires the hint the
    // instant the status flips to 'started', before this script can watch the
    // climb. The hint must be provoked by the climb, so start from the plaza.
    await page.evaluate(({ x, z }) => window.amazingAdventure.player.placeAt(x, z, 0, 0), { x: PLAZA_X, z: PLAZA_Z });
    await sleep(150);
    const accepted = await acceptErrand(page);
    check('the errand is accepted through Sable’s own menu after the reload',
      accepted.accepted === true && accepted.changed === true && accepted.status === 'started',
      accepted);
    // Pin boot-hour dawn: this climb records nothing, so the hint owns the frame.
    await page.evaluate((c) => window.amazingAdventure.setClock(c), DAWN_CLOCK);
    await sleep(120);

    const first = await standAndCheck(page, TERRACE_X, TERRACE_Z, 'round180-terrace-hint.png');
    const firstFlags = await readFlags(page);
    check('the first climb after the errand is accepted names all four readings still owed once',
      first.text.includes('Still owed: day, dusk, night and dawn.')
        && first.owedMentions === 1
        && firstFlags.hintShown === true
        && firstFlags.missing.length === 4,
      { toasts: first, flags: firstFlags });

    // The once-only rule: step off and back on; the flag is set and all four are
    // still owed, so silence proves the flag, not a drained list.
    await page.evaluate(({ x, z }) => window.amazingAdventure.player.placeAt(x, z, 0, 0), { x: PLAZA_X, z: PLAZA_Z });
    await sleep(150);
    const second = await standAndCheck(page, TERRACE_X, TERRACE_Z, 'round180-terrace-repeat.png');
    const secondFlags = await readFlags(page);
    check('the hint does not repeat on a second terrace visit',
      second.owedMentions === 0 && secondFlags.hintShown === true && secondFlags.missing.length === 4,
      { toasts: second, flags: secondFlags });

    // The flag survives a real reload, and it must get there through the game's
    // *own* autosave: the hint fires on a later climb, where checkTerraceView's
    // autosave has already run, so only checkMapHint's own autosave can persist
    // it. Deliberately do NOT call saves.save here — waiting for the debounce is
    // what proves the fix. Reload, continue, then step off and back on.
    await sleep(700);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await sleep(400);
    await continueIfShown(page);
    await page.evaluate(({ x, z }) => window.amazingAdventure.player.placeAt(x, z, 0, 0), { x: PLAZA_X, z: PLAZA_Z });
    await sleep(150);
    const afterReload = await standAndCheck(page, TERRACE_X, TERRACE_Z, 'round180-terrace-after-reload.png');
    const reloadFlags = await readFlags(page);
    check('the once flag survives a reload and the hint stays silent',
      afterReload.owedMentions === 0 && reloadFlags.hintShown === true,
      { toasts: afterReload, flags: reloadFlags });

    check('screenshots saved (byte size only; no visual inspection claimed)',
      statSync(resolve(pwDir, 'round180-terrace-hint.png')).size > 1000,
      { size: statSync(resolve(pwDir, 'round180-terrace-hint.png')).size });

    await page.close();
  }

  // --- Scenario B: a climb that records delivers the owed list once. ---------
  {
    const page = await openGame();
    await standAndCheck(page, TERRACE_X, TERRACE_Z);
    await page.evaluate(() => window.amazingAdventure.save());
    await sleep(400);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await sleep(400);
    await continueIfShown(page);
    await page.evaluate(({ x, z }) => window.amazingAdventure.player.placeAt(x, z, 0, 0), { x: PLAZA_X, z: PLAZA_Z });
    await sleep(150);
    const accepted = await acceptErrand(page);
    // Pin the day hour: this climb *records* the day reading, so the recording
    // toast owns the frame and the hint is spent silently on it.
    await page.evaluate((c) => {
      const a = window.amazingAdventure;
      a.player.placeAt(0, 0, 0, 0);
      a.setClock(c);
    }, DAY_CLOCK);
    await sleep(150);
    const recordingClimb = await standAndCheck(page, TERRACE_X, TERRACE_Z, 'round180-terrace-recording.png');
    const recFlags = await readFlags(page);
    check('a climb that records a reading delivers one owed list, not two',
      accepted.accepted === true
        && recordingClimb.text.includes('Still owed:')
        && recordingClimb.owedMentions === 1
        && recFlags.hintShown === true
        // The day reading was just taken, so three remain.
        && recFlags.missing.length === 3
        && !recFlags.missing.includes('day'),
      { accepted, toasts: recordingClimb, flags: recFlags });
    await page.close();
  }

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 180 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
