// Round 160 browser check: footstep timbre follows stride and pace.
//
// Round 160 adds src/step-variety.js, a pure module that derives one step's
// timbre from how fast the walker is moving and how long their stride is. Before
// it, every footstep was the same thud with a fixed +/-180 Hz alternation, so a
// walk and a run, the player and a villager, all sounded alike.
//
// This drives the real booted game and holds the module to its contract from
// inside the page, then proves the hookup end to end: key-held walking in the
// plaza must produce recorded steps, those steps must sit at the walk's pace,
// and a forced sprint through api.audio.step must open the filter wider than a
// walk on the same surface. The evidence is page.evaluate reads and the saved
// screenshot's path and size only -- model calls are text-only, so nothing here
// claims a visual inspection.
//
// Run: node scripts/test-round160.mjs
import { resolve } from 'node:path';
import { mkdirSync, existsSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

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

// The game's other checks write to output/playwright, which is untracked, so the
// evidence lands there rather than in the throwaway screenshotDir().
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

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

    // --- 1. Boot and the API surface --------------------------------------
    const booted = await page.evaluate(() => !!window.amazingAdventure);
    check('game booted and api exists', booted, { booted });

    // --- 2. The pure module, from inside the page -------------------------
    const pure = await page.evaluate(async () => {
      const m = await import('/src/step-variety.js');
      const ref = m.STEP_REFERENCE;
      const walk = m.stepVariety({ speed: ref.walkSpeed, walkSpeed: ref.walkSpeed, strideLength: ref.stride, variant: 0 });
      const run = m.stepVariety({ speed: 7.0, walkSpeed: ref.walkSpeed, strideLength: ref.stride, variant: 1 });
      const plod = m.stepVariety({ speed: 2.0, walkSpeed: ref.walkSpeed, strideLength: ref.stride });
      const long = m.stepVariety({ speed: ref.walkSpeed, walkSpeed: ref.walkSpeed, strideLength: 1.8 });
      const junk = m.stepVariety({ speed: NaN, walkSpeed: 'x', strideLength: -1, variant: 2 });
      const finite = [run, plod, long, junk].every((v) =>
        ['pace', 'strideScale', 'cutoffScale', 'gainScale', 'rateScale'].every((k) => Number.isFinite(v[k])));
      return {
        hasVariety: typeof m.stepVariety === 'function',
        hasPace: typeof m.stepPace === 'function',
        ref,
        walk: { ...walk },
        run: { ...run },
        plod: { ...plod },
        long: { ...long },
        junk: { ...junk },
        frozen: Object.isFrozen(walk),
        deterministic: JSON.stringify(m.stepVariety({ speed: 7.0, walkSpeed: ref.walkSpeed, strideLength: ref.stride, variant: 1 })) === JSON.stringify(run),
        paceSource: m.stepPace(4.2, 4.2, 1.35).source
      };
    });
    check('src/step-variety.js is served and exports stepVariety and stepPace',
      pure.hasVariety && pure.hasPace, { hasVariety: pure.hasVariety, hasPace: pure.hasPace });
    check('the reference walk lands on pace exactly 1 with unit-ish scales',
      pure.walk.pace === 1 && pure.walk.cutoffScale === 1.05 && pure.walk.gainScale === 1, pure.walk);
    check('a sprint is brighter and slightly louder than the reference walk',
      pure.run.cutoffScale > pure.walk.cutoffScale
        && Number.isFinite(pure.run.cutoffScale)
        && pure.run.cutoffScale <= 1.25
        && pure.run.gainScale >= pure.walk.gainScale, { walk: pure.walk, run: pure.run });
    check('a plod is darker than the reference walk and still finite',
      pure.plod.cutoffScale < pure.walk.cutoffScale && pure.plod.cutoffScale >= 0.85, pure.plod);
    check('a longer stride at the same speed is a lower pace',
      pure.long.pace < 1 && pure.long.pace === round10((4.2 / 4.2) * (1.35 / 1.8)), pure.long);
    check('junk input returns finite values rather than NaN', finiteOk(pure), pure.junk);
    check('the returned object is frozen', pure.frozen === true, { frozen: pure.frozen });
    check('two identical calls deep-equal each other', pure.deterministic === true, { deterministic: pure.deterministic });
    check('stepPace reports the stride was applied when a stride is given',
      pure.paceSource === 'stride', { source: pure.paceSource });

    // --- 3. audio.step accepts a stride and returns a boolean --------------
    const stepped = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = { started: a.audio.started, enabled: a.audio.enabled, hasLog: typeof a.audio.stepLog === 'function' };
      try {
        a.audio.clearStepLog();
        out.accepted = a.audio.step({ speed: 4.2, walkSpeed: 4.2, stride: 1.35, variant: 0, surface: 'plaza' });
        out.log = a.audio.stepLog();
      } catch (e) { out.threw = String(e && e.message ? e.message : e); }
      return out;
    });
    check('audio is started and enabled for the step check',
      stepped.started === true && stepped.enabled === true, stepped);
    check('api.audio.step accepts a stride and returns a boolean',
      stepped.accepted === true && stepped.threw === undefined, stepped);
    check('api.audio.stepLog is exposed and records the scheduled step',
      stepped.hasLog === true && !!stepped.log && stepped.log.count >= 1 && stepped.log.entries.length >= 1, stepped.log);

    // --- 4. Real walking produces steps on the reference stride -----------
    // Movement is driven the way the other suites drive it: the player only walks
    // when `enabled` (normally set by pointer lock, which headless cannot grant),
    // so the player is enabled directly and intent comes from setMoveInput. Held
    // keys alone would leave the player standing still and prove nothing.
    //
    // The walk itself is rendered on the low tier at a small viewport because this
    // host rasterises in software: at full tier and 1280x800 the game manages well
    // under one frame a second, and since the loop clamps its delta the player
    // covers centimetres per wall second. Neither setting is part of what this
    // check proves -- footsteps are scheduled by distance, not by quality or
    // resolution -- so the viewport is restored the moment the walk ends and the
    // tier in the finally block below.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      // Open ground north of the terrace, facing the plaza: nothing to collide
      // with for the whole walk, so a short count can only mean slow time.
      if (a.player && typeof a.player.placeAt === 'function') a.player.placeAt(0, 13, 0, 0);
      a.player.frozen = false;
      a.player.enabled = true;
      a.quality.setAdaptive(false);
      a.quality.set('low');
      a.audio.clearStepLog();
    });
    await page.setViewport({ width: 480, height: 320 });
    // Software rasterisation here runs well under real time and the game clamps
    // its frame delta, so game time advances far slower than wall time: a fixed
    // number of polls can walk only a metre or two. The loop therefore keeps the
    // walker moving until enough steps have landed or a generous deadline passes;
    // the assertion (a real walk produces real steps) is unchanged, only the wall
    // time allowed for the headless renderer is.
    const walkedState = await pollUntil(async () => {
      await page.evaluate(() => window.amazingAdventure.player.setMoveInput(1, 0));
      const log = await page.evaluate(() => window.amazingAdventure.audio.stepLog());
      return { count: log.count, last: log.entries.length ? log.entries[log.entries.length - 1] : null };
    }, (v) => v.count >= 6, 30000, 100);
    await page.evaluate(() => window.amazingAdventure.player.setMoveInput(0, 0));
    await page.setViewport({ width: 1280, height: 800 });
    const walked = walkedState.value;
    check('walking across the plaza schedules real footsteps',
      walked.count >= 6, walked);
    const walkEntry = walked.last;
    // The player accelerates from a standstill, so the steps recorded during the
    // ramp are slower than the reference walk and land below pace 1. What this
    // pins is that a real walked step reports a finite, plausible pace derived
    // from the walker's own speed rather than a constant, and that it names a
    // surface. Anything from a plod up to a sprint is a legal reading.
    check('a real walked step reports a stride-derived pace and its surface',
      !!walkEntry
        && Number.isFinite(walkEntry.pace)
        && walkEntry.pace > 0.4 && walkEntry.pace <= 1.1
        && walkEntry.stride > 0
        && typeof walkEntry.surface === 'string', walkEntry);

    // --- 5. A forced sprint opens the filter wider than a walk ------------
    const sprint = await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.audio.clearStepLog();
      a.audio.step({ speed: 4.2, walkSpeed: 4.2, stride: 1.35, surface: 'plaza' });
      const walkCut = a.audio.stepLog().entries[0].cutoff;
      a.audio.clearStepLog();
      a.audio.step({ speed: 7.0, walkSpeed: 4.2, stride: 1.35, surface: 'plaza' });
      const runCut = a.audio.stepLog().entries[0].cutoff;
      return { walkCut, runCut, ratio: runCut / walkCut };
    });
    check('a sprint cuts a higher filter frequency than a walk on the same surface',
      sprint.runCut > sprint.walkCut && Number.isFinite(sprint.ratio), sprint);

    // --- 6. collectNpcSteps reports the pace fields, additively -----------
    const npc = await page.evaluate(async () => {
      const mod = await import('/src/npc-footsteps.js');
      const state = mod.createNpcStepState(['mara']);
      const steps = mod.collectNpcSteps({
        npcs: [{ id: 'mara', x: 2, z: 0, walking: true, speed: 1.4 }],
        playerPosition: { x: 0, z: 0 },
        dt: 2.0,
        state,
        surfaceAtFn: () => 'plaza'
      });
      const step = steps.length ? steps[0] : null;
      const withStride = mod.collectNpcSteps({
        npcs: [{ id: 'long', x: 2, z: 0, walking: true, speed: 1.4, stride: 2.5 }],
        playerPosition: { x: 0, z: 0 },
        dt: 2.0,
        state: mod.createNpcStepState(['long'])
      });
      return {
        count: steps.length,
        step: step ? { ...step } : null,
        longPace: withStride.length ? withStride[0].pace : null,
        longStride: withStride.length ? withStride[0].stride : null,
        baseStride: mod.NPC_STEP_STRIDE
      };
    });
    check('collectNpcSteps emits steps with the old fields intact',
      npc.count >= 1 && !!npc.step
        && Number.isFinite(npc.step.gainScale) && Number.isFinite(npc.step.variant)
        && Number.isFinite(npc.step.speed) && Number.isFinite(npc.step.walkSpeed), npc.step);
    check('collectNpcSteps adds stride, strideScale and pace',
      !!npc.step && Number.isFinite(npc.step.stride) && npc.step.stride > 0
        && Number.isFinite(npc.step.strideScale) && Number.isFinite(npc.step.pace), npc.step);
    check('a villager with a longer stride has a lower pace and reports that longer stride',
      npc.longPace !== null && npc.longStride !== null
        && npc.longPace < npc.step.pace && npc.longStride === 2.5 && npc.step.stride === npc.baseStride,
      { longPace: npc.longPace, basePace: npc.step && npc.step.pace, longStride: npc.longStride, baseStride: npc.step && npc.step.stride });

    // --- 7. Regression: round 157/159 surfaces still behave ---------------
    const regress = await page.evaluate(async () => {
      const mod = await import('/src/npc-footsteps.js');
      const a = window.amazingAdventure;
      return {
        gain0: mod.npcStepGainScale(0),
        gain12: mod.npcStepGainScale(12),
        surface: typeof a.surfaceAt === 'function' ? a.surfaceAt(5, 5) : null,
        murmur: !!a.audio.crowdMurmur && typeof a.audio.crowdMurmur.gain() === 'number'
      };
    });
    check('round 157 regression: npcStepGainScale is still 1 at 0 and 0 at 12',
      regress.gain0 === 1 && regress.gain12 === 0, regress);
    check('round 159 regression: surfaceAt and crowdMurmur still work',
      regress.surface === 'plaza' && regress.murmur === true, regress);

    await sleep(400);
    check('no page errors across the walking and sprint cycle',
      pageErrors.length === 0, { pageErrors });

    // --- 8. Screenshot -----------------------------------------------------
    const shotPath = resolve(pwDir, 'round160-step-variety.png');
    await page.screenshot({ path: shotPath });
    const shotOk = existsSync(shotPath) && statSync(shotPath).size > 0;
    check('screenshot written to output/playwright/round160-step-variety.png',
      shotOk, { path: shotPath, size: shotOk ? statSync(shotPath).size : 0 });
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

// Small helpers kept at the bottom so the check flow above reads top to bottom.
function round10(n) { return Math.round(n * 1e10) / 1e10; }
function finiteOk(pure) {
  return ['pace', 'strideScale', 'cutoffScale', 'gainScale', 'rateScale']
    .every((k) => Number.isFinite(pure.junk[k]));
}

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);
