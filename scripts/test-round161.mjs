// Round 161 browser check: market lane crowd-murmur bed quiets by phase.
//
// Planned feature (NOT IMPLEMENTED YET at draft time):
// - src/crowd-murmur.js exports MURMUR_PHASE_GAIN = {day:1, dusk:0.7, night:0.35}
//   and murmurPhaseGain(phase) (total, returns 1 for unknown/junk).
// - api.audio.crowdMurmur.gain() (main.js) multiplies the existing distance ×
//   occlusion gain by the phase scalar for the current clock phase. It still
//   excludes master volume and is still capped at 0.03.
// - api.audio.crowdMurmur.occlusion() stays the wall factor only (unchanged).
// - api.audio.crowdMurmur.phase() (new hook) is expected to return the current
//   phase gain scalar; this draft reads it when present and falls back to
//   comparing gain() across api.setClock() phases at a fixed position.
//
// Assertions that depend on the NEW behaviour (will FAIL until implemented):
//   - "day gain > dusk gain > night gain at a fixed in-lane spot"
//   - "night gain ≈ day gain × 0.35 within tolerance"
//   - "api.audio.crowdMurmur.phase() returns the expected scalar" (only when hook exists;
//     the fallback comparison is the real proof either way)
//   - the phase-factor component of the grid-ceiling sweep is implicitly satisfied
//     once gain includes phase (gain can only go down), but the sweep itself is a
//     regression guard that should pass today.
// Assertions that should PASS against current main (regressions/guards):
//   - boot/api/quality pin-restore, occlusion unchanged by phase, far-outside silence,
//     gain never NaN and never > 0.03, screenshot written.
//
// Run (once promoted): node scripts/test-round161.mjs
import { resolve } from 'node:path';
import { mkdirSync, existsSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

try {
  const page = await browser.newPage();
  // Small viewport for speed during checks; screenshot is taken at 1280x800 below.
  await page.setViewport({ width: 480, height: 320 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  // Clean slate so persisted quality/clock/audio prefs do not skew readings.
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
    if (a.quality.set) a.quality.set('low');
  });

  // Capture original clock so we can restore it at the end of the phase checks.
  const originalClock = await page.evaluate(() => window.amazingAdventure.getClock());

  try {
    // No audio gesture/start required: crowdMurmur.gain() is a pure debug read.
    await page.click('#play').catch(() => {});
    await sleep(400);

    // --- 1. Boot and API surface --------------------------------------------
    const booted = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return !!(a && a.audio && a.audio.crowdMurmur
        && typeof a.audio.crowdMurmur.gain === 'function'
        && typeof a.audio.crowdMurmur.occlusion === 'function'
        && typeof a.setClock === 'function'
        && typeof a.getClock === 'function'
        && a.player && typeof a.player.placeAt === 'function');
    });
    check('game booted with crowdMurmur.gain/occlusion, setClock/getClock, player.placeAt', booted, { booted });

    const qualityPinned = await page.evaluate(() => {
      const q = window.amazingAdventure.quality;
      return { tier: q.tier, adaptive: q.adaptive };
    });
    check('quality pinned to low with adaptive disabled',
      qualityPinned.tier === 'low' && qualityPinned.adaptive === false, qualityPinned);

    // --- 2. Phase scaling at a fixed in-lane spot ---------------------------
    // LANE (src/areas.js:11): { minX:6, maxX:14, minZ:-26, maxZ:-17.5 }.
    // Centre is safely inside, far from edges so distance/occlusion stay constant.
    const IN_LANE = { x: 10, z: -21.75, label: 'lane centre (10, -21.75)' };
    // Day=10s, Dusk=80s, Night=150s fall inside daynight.js phase ranges.
    const PHASES = [
      { id: 'day', seconds: 10, expectedScalar: 1 },
      { id: 'dusk', seconds: 80, expectedScalar: 0.7 },
      { id: 'night', seconds: 150, expectedScalar: 0.35 }
    ];

    const phaseReadings = await page.evaluate(({ inLane, phases }) => {
      const a = window.amazingAdventure;
      a.player.placeAt(inLane.x, inLane.z, 0, 0);
      const readings = {};
      for (const p of phases) {
        a.setClock(p.seconds);
        const clock = a.getClock();
        const gain = a.audio.crowdMurmur.gain();
        const occlusion = a.audio.crowdMurmur.occlusion();
        const phaseHook = typeof a.audio.crowdMurmur.phase === 'function'
          ? a.audio.crowdMurmur.phase()
          : null;
        readings[p.id] = { seconds: p.seconds, clock, gain, occlusion, phaseHook };
      }
      return { inLane, readings, hasPhaseHook: typeof a.audio.crowdMurmur.phase === 'function' };
    }, { inLane: IN_LANE, phases: PHASES });

    const day = phaseReadings.readings.day;
    const dusk = phaseReadings.readings.dusk;
    const night = phaseReadings.readings.night;
    const ordered = Number.isFinite(day?.gain) && Number.isFinite(dusk?.gain) && Number.isFinite(night?.gain)
      && day.gain > dusk.gain && dusk.gain > night.gain;
    check('in-lane gain: day > dusk > night at fixed position (NEW BEHAVIOUR)',
      ordered,
      { inLane: IN_LANE, day: day?.gain, dusk: dusk?.gain, night: night?.gain, readings: phaseReadings.readings });

    const nightRatio = (Number.isFinite(day?.gain) && day.gain > 0) ? night.gain / day.gain : NaN;
    const nightNear = Number.isFinite(nightRatio) && Math.abs(nightRatio - 0.35) <= 0.02;
    check('in-lane night gain ≈ day × 0.35 within 0.02 ratio tolerance (NEW BEHAVIOUR)',
      nightNear,
      { day: day?.gain, night: night?.gain, ratio: nightRatio, expectedRatio: 0.35, tolerance: 0.02 });

    if (phaseReadings.hasPhaseHook) {
      const phaseHookOk = day.phaseHook === 1 && Math.abs(dusk.phaseHook - 0.7) < 1e-9
        && Math.abs(night.phaseHook - 0.35) < 1e-9;
      check('api.audio.crowdMurmur.phase() returns 1 / 0.7 / 0.35 at day/dusk/night (NEW BEHAVIOUR)',
        phaseHookOk,
        { day: day.phaseHook, dusk: dusk.phaseHook, night: night.phaseHook });
    } else {
      check('api.audio.crowdMurmur.phase() hook present (NEW BEHAVIOUR)',
        false,
        { present: false, note: 'hook missing; phase scaling verified via gain comparison only' });
    }

    // Restore original clock before moving on (also keeps later checks deterministic).
    await page.evaluate((c) => window.amazingAdventure.setClock(c.seconds), originalClock);
    const clockRestored = await page.evaluate(() => window.amazingAdventure.getClock());
    // The game clock keeps ticking while the phase readings run, so exact
    // equality is impossible; restoring means same phase and within ~2 s.
    const clockOk = clockRestored.phase === originalClock.phase
      && Math.abs(clockRestored.seconds - originalClock.seconds) < 2;
    check('clock restored to original value after phase readings',
      clockOk,
      { original: originalClock, restored: clockRestored });

    // --- 3. Far outside lane is silent at every phase ----------------------
    // MURMUR_MAX_HEAR_DISTANCE is 10 (src/crowd-murmur.js:18). (0, 0) is in the
    // plaza, far from LANE minX 6 / minZ -17.5; distance is well beyond 10.
    const FAR = { x: 0, z: 0, label: 'plaza centre (0,0), beyond MURMUR_MAX_HEAR_DISTANCE' };
    const farReadings = await page.evaluate(({ far, phases }) => {
      const a = window.amazingAdventure;
      a.player.placeAt(far.x, far.z, 0, 0);
      const readings = {};
      for (const p of phases) {
        a.setClock(p.seconds);
        readings[p.id] = { gain: a.audio.crowdMurmur.gain(), phase: a.getClock().phase };
      }
      return readings;
    }, { far: FAR, phases: PHASES });

    const farSilent = farReadings.day?.gain === 0 && farReadings.dusk?.gain === 0 && farReadings.night?.gain === 0;
    check('far outside lane: gain is 0 at day, dusk, night',
      farSilent,
      { far: FAR, readings: farReadings });

    // --- 4. Behind north wall: occlusion unchanged by phase, night > 0 ------
    // occlusion.js: gate opening minX 8 maxX 11 at z -17, wall spans x -17..17.
    // (0, -15.5) is south of the wall, outside the gate opening, so occluded.
    // Round 159 established this point reads MURMUR_OCCLUDED_GAIN (0.35).
    const BEHIND_WALL = { x: 0, z: -15.5, label: 'behind north wall (0, -15.5), outside gate' };
    const wallReadings = await page.evaluate(({ pt, phases }) => {
      const a = window.amazingAdventure;
      a.player.placeAt(pt.x, pt.z, 0, 0);
      const readings = {};
      for (const p of phases) {
        a.setClock(p.seconds);
        readings[p.id] = {
          gain: a.audio.crowdMurmur.gain(),
          occlusion: a.audio.crowdMurmur.occlusion(),
          phase: a.getClock().phase
        };
      }
      return readings;
    }, { pt: BEHIND_WALL, phases: PHASES });

    const occDay = wallReadings.day?.occlusion;
    const occDusk = wallReadings.dusk?.occlusion;
    const occNight = wallReadings.night?.occlusion;
    const occlusionStable = Number.isFinite(occDay) && occDay < 1
      && occDay === occDusk && occDusk === occNight;
    check('behind wall: occlusion() < 1 and unchanged by phase',
      occlusionStable,
      { behindWall: BEHIND_WALL, day: occDay, dusk: occDusk, night: occNight });

    const wallNightGain = wallReadings.night?.gain;
    check('behind wall: night gain is still > 0 (muffled, not silent)',
      Number.isFinite(wallNightGain) && wallNightGain > 0,
      { behindWall: BEHIND_WALL, nightGain: wallNightGain, nightOcclusion: occNight, readings: wallReadings });

    // --- 5. Gain ceiling/invariant across grid and all phases ---------------
    // gain() must never exceed 0.03 (MURMUR_MAX_GAIN) and never return NaN, for
    // any position and any phase. Grid covers lane, gate throat, behind wall,
    // plaza, and far outside.
    const gridCheck = await page.evaluate(({ phases }) => {
      const a = window.amazingAdventure;
      const xs = [-20, -10, 0, 5, 8, 9.5, 10, 11, 14, 20];
      const zs = [-30, -26, -22, -17.5, -17.25, -16, -15.5, 0, 10, 20];
      let samples = 0;
      let bad = null;
      for (const p of phases) {
        a.setClock(p.seconds);
        for (const x of xs) {
          for (const z of zs) {
            a.player.placeAt(x, z, 0, 0);
            const gain = a.audio.crowdMurmur.gain();
            samples += 1;
            if (!Number.isFinite(gain) || gain < 0 || gain > 0.03 + 1e-9) {
              bad = { phase: p.id, seconds: p.seconds, x, z, gain };
              break;
            }
          }
          if (bad) break;
        }
        if (bad) break;
      }
      return { samples, bad, cap: 0.03 };
    }, { phases: PHASES });

    check('crowdMurmur.gain() never NaN, never < 0, never > 0.03 across grid × phases',
      gridCheck.bad === null && gridCheck.samples > 0,
      gridCheck);

    // Restore clock once more after grid sweep.
    await page.evaluate((c) => window.amazingAdventure.setClock(c.seconds), originalClock);

    await sleep(300);
    check('no page errors during round161 checks',
      pageErrors.length === 0, { pageErrors: pageErrors.slice(-12) });

    // --- 6. Screenshot ------------------------------------------------------
    // Place in lane at day so the frame is the feature's "before dusk" state.
    await page.evaluate(({ inLane }) => {
      const a = window.amazingAdventure;
      a.setClock(10);
      a.player.placeAt(inLane.x, inLane.z, 0, 0);
    }, { inLane: IN_LANE });
    await sleep(500);

    await page.setViewport({ width: 1280, height: 800 });
    await sleep(300);
    const shotPath = resolve(pwDir, 'round161-lane-murmur.png');
    await page.screenshot({ path: shotPath });
    const shotOk = existsSync(shotPath) && statSync(shotPath).size > 0;
    check('screenshot written to output/playwright/round161-lane-murmur.png',
      shotOk, { path: shotPath, size: shotOk ? statSync(shotPath).size : 0 });

    // Return to small viewport not required; we're done.
  } finally {
    // Restore clock and quality regardless of check outcomes.
    await page.evaluate((c) => {
      try { window.amazingAdventure.setClock(c.seconds); } catch {}
    }, originalClock).catch(() => {});
    await page.evaluate((b) => {
      try {
        window.amazingAdventure.quality.set(b.tier);
        window.amazingAdventure.quality.setAdaptive(b.adaptive);
      } catch {}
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
