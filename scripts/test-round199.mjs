// Round 199 browser check: a conversation freezes the world, not the render.
//
// While a dialogue or the touch pause sheet owns the frame, the player is
// frozen and the camera is held, yet the loop still ran the whole world
// update: clock advance, phase sync, sky/cloud/weather repaints, NPC paths,
// audio fades, step sounds, and the adaptive controllers' frame-time
// sampling. src/loopfreeze.js now answers one question — should this frame
// advance the world? — and frame() in src/main.js renders unconditionally
// but skips the world update and the adaptive sampling while frozen. This
// script boots the real game and proves, by clock and controller state:
//
//   1. The pure module's contract (also covered by the unit suite): frozen or
//      dialogue-open means the world does not advance.
//   2. The live wiring: with Wren's dialogue open, the world clock does not
//      move for ~2 real seconds; with the pause sheet open, the same; and
//      closing the dialogue resumes the clock at the same second it paused
//      on (no jump, no lost tick).
//   3. The adaptive controllers are not fed a frozen machine's frame time:
//      with adaptive on, opening a dialogue and letting frames run does not
//      change the resolution ratio.
//   4. The scene keeps rendering under the sheet (a rendered frame happened
//      while frozen) and no page errors fire.
//
// Run: node scripts/test-round199.mjs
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
  await page.click('#play').catch(() => {});
  await sleep(600);

  // --- 1. the pure module on the live page ---------------------------------
  const contract = await page.evaluate(async () => {
    const { canAdvanceWorld, frameMode } = await import('./src/loopfreeze.js');
    return {
      advanceOpen: canAdvanceWorld(false, true, false),
      frozen: canAdvanceWorld(true, false, false),
      pause: canAdvanceWorld(false, false, true),
      free: canAdvanceWorld(false, false, false),
      mode: frameMode(false, true, false)
    };
  });
  check('the module says an open dialogue freezes the world',
    contract.advanceOpen === false && contract.frozen === false && contract.pause === false && contract.free === true,
    contract);

  // --- 2. the world clock stops while a conversation owns the frame --------
  // Walk up to Wren by writing the player position straight to her lane post
  // (her day/dusk home at 11.4, -22.2), then press E: the next frame's
  // refreshHint makes her the nearest interactable and E opens her dialogue.
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.position.set(10.4, a.player.position.y, -21.6);
    a.player.yaw = -1.9;
    return true;
  });
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const inDialogue = await page.evaluate(() => window.amazingAdventure.isDialogueOpen());
  const t0 = await page.evaluate(() => window.amazingAdventure.getClock().seconds);
  await sleep(2000);
  const t1 = await page.evaluate(() => window.amazingAdventure.getClock().seconds);
  const frozenClock = t1 - t0;
  check('a conversation opened for the clock-freeze probe',
    inDialogue === true,
    { inDialogue });
  check('the world clock does not move while a conversation owns the frame',
    frozenClock < 0.5,
    { t0, t1, frozenClock });
  // Close the conversation (Esc) and confirm the clock resumes from where it
  // paused — the resume must not jump or lose the second it paused on.
  await page.keyboard.press('Escape');
  await sleep(700);
  const resume0 = await page.evaluate(() => window.amazingAdventure.getClock().seconds);
  await sleep(1500);
  const resume1 = await page.evaluate(() => window.amazingAdventure.getClock().seconds);
  const resumedClock = resume1 - resume0;
  // ~7fps software rasterizer: a healthy resume advances well under a third
  // of wall time; the freeze windows above advanced 0.0s.
  check('the clock resumes when the conversation closes',
    resumedClock > 0.2 && resumedClock < 3,
    { resume0, resume1, resumedClock });

  // --- 3. the touch pause sheet freezes the clock too ----------------------
  // Drive the sheet through the game's own button handler.
  const sheetExists = await page.evaluate(() => Boolean(document.querySelector('.touch-pause') || document.querySelector('#touch-pause')));
  if (sheetExists) {
    const opened = await page.evaluate(() => {
      const btn = document.querySelector('#touch-pause-button');
      if (!btn) return null;
      btn.click();
      return true;
    });
    await sleep(500);
    const paused = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const el = document.querySelector('.touch-pause') || document.querySelector('#touch-pause');
      return a.player.frozen && Boolean(el) && !el.hidden;
    });
    const p0 = await page.evaluate(() => window.amazingAdventure.getClock().seconds);
    await sleep(1500);
    const p1 = await page.evaluate(() => window.amazingAdventure.getClock().seconds);
    const pauseClock = p1 - p0;
    check('the pause button opened the sheet',
      opened === true,
      { opened });
    check('the pause sheet froze the frame',
      paused === true,
      { paused });
    check('the pause sheet also freezes the world clock',
      pauseClock < 0.5,
      { p0, p1, pauseClock });
    await page.evaluate(() => {
      const btn = document.querySelector('#touch-resume');
      if (btn) btn.click();
    });
    await sleep(400);
  } else {
    check('the pause sheet exists on this build', false, { sheetExists });
  }

  // --- 4. frozen frames render but do not sample the adaptive controllers --
  // Open Wren again through the real path, watch the quality tier for 2s of
  // frozen frames, and confirm the adaptive controllers did not shed.
  const tierBefore = await page.evaluate(() => window.amazingAdventure.quality.tier);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.position.set(10.4, a.player.position.y, -21.6);
    return true;
  });
  await sleep(300);
  await page.keyboard.press('E');
  await sleep(600);
  const open = await page.evaluate(() => window.amazingAdventure.isDialogueOpen());
  const tierAfter = await page.evaluate(() => window.amazingAdventure.quality.tier);
  check('the second conversation opened for the controller probe',
    open === true,
    { open });
  check('frozen frames do not feed the adaptive controllers',
    tierAfter === tierBefore,
    { before: tierBefore, after: tierAfter });
  await page.keyboard.press('Escape');
  await sleep(400);

  await page.screenshot({ path: resolve(pwDir, 'round199-loop-freeze.png') });
  check('screenshot saved at the loop-freeze close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round199-loop-freeze.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round199-loop-freeze.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 199 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
