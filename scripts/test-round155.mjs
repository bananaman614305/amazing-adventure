// Round 155 browser check: guided travel must not steer through dialogue or
// the touch pause sheet.
//
// Guided travel used to write player.yaw and move input every frame with no
// guard. Because yaw rotates the camera through syncCamera even while
// player.frozen gates movement velocity, an active guided walk kept turning the
// camera underneath an open dialogue or the touch pause sheet, and the player
// lurched on exit. The fix routes the frame through canSteer(guidedActive,
// playerFrozen, dialogueOpen, pauseOpen) in src/guidedsteer.js, so steering —
// not just movement — pauses while a conversation or the pause sheet owns the
// frame.
//
// One page, no suite sprawl. Run: node scripts/test-round155.mjs
import { resolve } from 'node:path';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function pollUntil(read, matches, timeout = 20000, interval = 120) {
  const deadline = Date.now() + timeout;
  let value = null;
  while (Date.now() < deadline) {
    value = await read();
    if (matches(value)) return { ok: true, value };
    await sleep(interval);
  }
  return { ok: false, value };
}

// Sample a value over several animation frames so a single lucky read cannot
// pass a "must remain unchanged" assertion.
async function sampleFrames(page, fn, samples = 6, gapMs = 80) {
  const out = [];
  for (let i = 0; i < samples; i += 1) {
    out.push(await page.evaluate(fn));
    if (i < samples - 1) await sleep(gapMs);
  }
  return out;
}

function allEqual(samples, pick) {
  const values = samples.map(pick);
  return values.every((v) => v === values[0]);
}

function near(a, b, eps = 1e-4) {
  return Math.abs(Number(a) - Number(b)) <= eps;
}

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(600);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  try {
    await page.click('#play');
    await sleep(700);

    // Place the player beside Mara so E opens a multi-choice dialogue, then
    // start a guided walk to the fountain. The path runs from near-Mara to the
    // fountain at (0,0), so guided travel stays active while Mara is in reach.
    const placed = await page.evaluate(() => {
      const { player, npcs } = window.amazingAdventure;
      const mara = npcs.find((n) => n.id === 'mara');
      if (!mara) return null;
      player.placeAt(mara.group.position.x, mara.group.position.z + 1.5, Math.PI, 0);
      return { id: mara.id, x: mara.group.position.x, z: mara.group.position.z };
    });
    check('Mara is in the cast and the player is placed beside her', !!placed, placed);
    if (!placed) throw new Error('Mara not found; cannot open a dialogue during guided travel');

    const started = await page.evaluate(() => {
      const result = window.amazingAdventure.startGuidedTravel('fountain');
      return {
        ok: !!result && !!result.path,
        target: result?.target?.id ?? null,
        length: result?.length ?? null,
        guided: window.amazingAdventure.guidedState()
      };
    });
    check('startGuidedTravel(fountain) returns an active path', started.ok, started);

    // Confirm steering is happening while guided travel is active and the
    // player is not frozen. moveInput.forward is the direct steering signal;
    // guidedState confirms the walk is live.
    const steering = await pollUntil(
      () => page.evaluate(() => {
        const a = window.amazingAdventure;
        const g = a.guidedState();
        return {
          guided: g,
          frozen: a.player.frozen,
          dialogueOpen: a.isDialogueOpen(),
          moveForward: a.player.moveInput.forward,
          moveStrafe: a.player.moveInput.strafe,
          yaw: a.player.yaw
        };
      }),
      (v) => v && v.guided && !v.frozen && !v.dialogueOpen && v.moveForward === 1 && v.moveStrafe === 0,
      8000
    );
    check('guided travel steers while active and unblocked',
      steering.ok, steering.value);

    // --- Dialogue blocks steering -----------------------------------------
    // Open Mara's dialogue while the guided walk is active. Steering must stop:
    // yaw and move input must not change across several frames while dialogue
    // owns the frame. This is the lurch bug — steering through frozen/dialogue
    // wrote yaw every frame and the camera jumped on exit.
    await page.keyboard.press('KeyE');
    const opened = await pollUntil(
      () => page.evaluate(() => {
        const a = window.amazingAdventure;
        const d = a.getDialogue();
        return {
          open: a.isDialogueOpen(),
          frozen: a.player.frozen,
          guided: a.guidedState(),
          speaker: d?.speaker ?? null
        };
      }),
      (v) => v && v.open && v.frozen && v.guided,
      8000
    );
    check('dialogue opens while guided travel is still active',
      opened.ok, opened.value);
    if (!opened.ok) throw new Error('dialogue did not open during guided travel');

    // Let a couple of frames pass so any rogue steering would have written.
    await sleep(150);
    const duringDialogue = await sampleFrames(page, () => {
      const a = window.amazingAdventure;
      return {
        yaw: a.player.yaw,
        moveForward: a.player.moveInput.forward,
        moveStrafe: a.player.moveInput.strafe,
        frozen: a.player.frozen,
        open: a.isDialogueOpen(),
        guidedIndex: a.guidedState()?.index ?? null
      };
    }, 8, 80);

    const yawStable = allEqual(duringDialogue, (s) => s.yaw);
    const forwardStable = allEqual(duringDialogue, (s) => s.moveForward);
    const strafeStable = allEqual(duringDialogue, (s) => s.moveStrafe);
    const indexStable = allEqual(duringDialogue, (s) => s.guidedIndex);
    const allFrozen = duringDialogue.every((s) => s.frozen === true && s.open === true);
    check('player stays frozen with dialogue open during guided travel',
      allFrozen, { samples: duringDialogue });
    check('guided travel does not change yaw while dialogue is open',
      yawStable, { yaw: duringDialogue[0]?.yaw, samples: duringDialogue.map((s) => s.yaw) });
    check('guided travel does not write move input while dialogue is open',
      forwardStable && strafeStable,
      { moveForward: duringDialogue.map((s) => s.moveForward), moveStrafe: duringDialogue.map((s) => s.moveStrafe) });
    check('guided travel does not advance waypoint index while dialogue is open',
      indexStable, { index: duringDialogue[0]?.guidedIndex, samples: duringDialogue.map((s) => s.guidedIndex) });

    // --- Close dialogue, no lurch -----------------------------------------
    const beforeClose = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return {
        x: a.player.position.x, y: a.player.position.y, z: a.player.position.z,
        vx: a.player.velocity.x, vy: a.player.velocity.y, vz: a.player.velocity.z,
        yaw: a.player.yaw
      };
    });
    await page.keyboard.press('Escape');
    const closed = await pollUntil(
      () => page.evaluate(() => {
        const a = window.amazingAdventure;
        return { open: a.isDialogueOpen(), frozen: a.player.frozen, guided: !!a.guidedState() };
      }),
      (v) => v && !v.open && !v.frozen,
      5000
    );
    check('dialogue closes and player is unfrozen', closed.ok, closed.value);

    // Guided travel resumes walking after close, so the player accelerates to
    // a normal walk within this window. The lurch the fix prevents is a sudden
    // spike/teleport, not normal resumed walking: assert the velocity stays
    // bounded by a run (RUN_SPEED 7.0, guided walks at 4.2) and the position
    // is continuous. A spike or teleport would blow past either bound.
    await sleep(120);
    const afterClose = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return {
        x: a.player.position.x, y: a.player.position.y, z: a.player.position.z,
        vx: a.player.velocity.x, vy: a.player.velocity.y, vz: a.player.velocity.z,
        yaw: a.player.yaw,
        moveForward: a.player.moveInput.forward,
        guided: !!a.guidedState()
      };
    });
    const velMag = Math.hypot(afterClose.vx, afterClose.vy, afterClose.vz);
    const posDelta = Math.hypot(afterClose.x - beforeClose.x, afterClose.z - beforeClose.z);
    check('no movement lurch spike after dialogue close (velocity bounded by a run)',
      velMag < 8.0, { velMag, velocity: { x: afterClose.vx, y: afterClose.vy, z: afterClose.vz } });
    check('no teleport after dialogue close (position stable)',
      posDelta < 1.0, { posDelta, before: beforeClose, after: afterClose });

    // Steering resuming after close is fine and desired.
    const resumed = await pollUntil(
      () => page.evaluate(() => {
        const a = window.amazingAdventure;
        return {
          guided: !!a.guidedState(),
          frozen: a.player.frozen,
          open: a.isDialogueOpen(),
          moveForward: a.player.moveInput.forward
        };
      }),
      (v) => v && v.guided && !v.frozen && !v.open && v.moveForward === 1,
      5000
    );
    check('guided travel resumes steering after dialogue closes',
      resumed.ok, resumed.value);

    // --- Touch pause blocks steering --------------------------------------
    // showTouchPause(true) freezes the player and clears move input itself; the
    // canSteer guard must also prevent guided travel from writing yaw/moveInput
    // back while the pause sheet owns the frame.
    const beforePause = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return { yaw: a.player.yaw, guided: !!a.guidedState(), moveForward: a.player.moveInput.forward };
    });
    check('guided travel is active before touch pause', beforePause.guided, beforePause);

    await page.evaluate(() => window.amazingAdventure.touch.pause(true));
    const paused = await pollUntil(
      () => page.evaluate(() => ({
        pauseHidden: document.getElementById('touch-pause').hidden,
        frozen: window.amazingAdventure.player.frozen,
        guided: !!window.amazingAdventure.guidedState()
      })),
      (v) => v && !v.pauseHidden && v.frozen && v.guided,
      5000
    );
    check('touch pause opens while guided travel is active', paused.ok, paused.value);

    await sleep(150);
    const duringPause = await sampleFrames(page, () => {
      const a = window.amazingAdventure;
      return {
        yaw: a.player.yaw,
        moveForward: a.player.moveInput.forward,
        moveStrafe: a.player.moveInput.strafe,
        frozen: a.player.frozen,
        pauseHidden: document.getElementById('touch-pause').hidden,
        guidedIndex: a.guidedState()?.index ?? null
      };
    }, 8, 80);

    const pauseYawStable = allEqual(duringPause, (s) => s.yaw);
    const pauseForwardStable = allEqual(duringPause, (s) => s.moveForward);
    const pauseStrafeStable = allEqual(duringPause, (s) => s.moveStrafe);
    const pauseAllFrozen = duringPause.every((s) => s.frozen === true && s.pauseHidden === false);
    check('player stays frozen with touch pause open during guided travel',
      pauseAllFrozen, { samples: duringPause });
    check('guided travel does not change yaw while touch pause is open',
      pauseYawStable, { yaw: duringPause[0]?.yaw, samples: duringPause.map((s) => s.yaw) });
    check('guided travel does not write move input while touch pause is open',
      pauseForwardStable && pauseStrafeStable,
      { moveForward: duringPause.map((s) => s.moveForward), moveStrafe: duringPause.map((s) => s.moveStrafe) });

    await page.evaluate(() => window.amazingAdventure.touch.pause(false));
    const unpaused = await pollUntil(
      () => page.evaluate(() => ({
        pauseHidden: document.getElementById('touch-pause').hidden,
        frozen: window.amazingAdventure.player.frozen
      })),
      (v) => v && v.pauseHidden && !v.frozen,
      5000
    );
    check('touch pause closes and player is unfrozen', unpaused.ok, unpaused.value);

    await page.screenshot({ path: resolve(outDir, 'round155-guided-steer.png') });
    check('no page errors were captured', pageErrors.length === 0, { pageErrors });
  } finally {
    await page.evaluate((b) => {
      window.amazingAdventure.quality.set(b.tier);
      window.amazingAdventure.quality.setAdaptive(b.adaptive);
    }, originalQuality).catch(() => {});
    const restored = await page.evaluate(() => {
      const q = window.amazingAdventure.quality;
      return { tier: q.tier, adaptive: q.adaptive };
    }).catch(() => null);
    check('quality tier and adaptive flag restored',
      !!restored && restored.tier === originalQuality.tier && restored.adaptive === originalQuality.adaptive,
      { originalQuality, restored });
  }
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
  await server.stop();
}

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);
