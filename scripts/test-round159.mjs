// Round 159 browser check: the plaza's north wall muffles the market-lane bed.
//
// Round 159 adds src/occlusion.js, a pure gain multiplier on the crowd-murmur
// bed (round 158's crowd-murmur.js) that answers "how much of the lane's murmur
// survives the plaza's north wall?" — full in the lane, in the gateway throat,
// or anywhere with clear sight through the opening, and MURMUR_OCCLUDED_GAIN
// when the wall stands between the listener and the lane. api.audio.crowdMurmur
// should fold that scalar into its distance-attenuated gain.
//
// This drives the booted game and holds the module to its contract from inside
// the page, verifies the audio hookup defensively (the integration may not have
// landed yet — a missing hook is a FAIL with detail, never a crash), and checks
// the audible-gain relation: behind the wall the lane is quieter than in the
// gateway and in the lane, but never silenced.
//
// Evidence is page.evaluate reads and the saved screenshot's path/size only:
// model calls are text-only, so nothing here claims a visual inspection.
//
// Run: node scripts/test-round159.mjs
import { resolve } from 'node:path';
import { mkdirSync, existsSync, statSync } from 'node:fs';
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

// The game's other checks write to output/playwright, which is untracked, so
// the evidence lands there rather than in the throwaway screenshotDir().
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

    // --- 1. Boot + API surface ---------------------------------------------
    const booted = await page.evaluate(() => !!window.amazingAdventure);
    check('game booted and api exists', booted, { booted });

    const surfaceReg = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return typeof a.surfaceAt === 'function' ? a.surfaceAt(5, 5) : null;
    });
    check('regression: api.surfaceAt still returns plaza at (5,5)',
      surfaceReg === 'plaza', { surface: surfaceReg });

    // --- 2. Pure module contract via browser import ------------------------
    // The geometry this round is agreed on: the gate opening spans x 8..11 on
    // the wall plane z = -17. The sample points below are chosen so each rule
    // of the module is exercised by a real world coordinate.
    const pure = await page.evaluate(async () => {
      const mod = await import('/src/occlusion.js');
      const finite = (v) => Number.isFinite(v);
      return {
        hasCrossingX: typeof mod.crossingX === 'function',
        hasLinePassesGate: typeof mod.linePassesGate === 'function',
        hasMurmurOcclusion: typeof mod.murmurOcclusion === 'function',
        hasOccludedGain: typeof mod.occludedMurmurGain === 'function',
        opening: mod.GATE_OPENING,
        wallSpan: mod.WALL_SPAN,
        occludedGain: mod.MURMUR_OCCLUDED_GAIN,
        openingFinite: !!mod.GATE_OPENING
          && finite(Number(mod.GATE_OPENING.minX))
          && finite(Number(mod.GATE_OPENING.maxX))
          && finite(Number(mod.GATE_OPENING.z)),
        wallSpanFinite: !!mod.WALL_SPAN
          && finite(Number(mod.WALL_SPAN.minX))
          && finite(Number(mod.WALL_SPAN.maxX)),
        occludedInRange: finite(mod.MURMUR_OCCLUDED_GAIN)
          && mod.MURMUR_OCCLUDED_GAIN > 0 && mod.MURMUR_OCCLUDED_GAIN < 1
      };
    });
    check('module exports crossingX/linePassesGate/murmurOcclusion/occludedMurmurGain',
      pure.hasCrossingX && pure.hasLinePassesGate && pure.hasMurmurOcclusion && pure.hasOccludedGain,
      pure);
    check('GATE_OPENING and WALL_SPAN are finite and MURMUR_OCCLUDED_GAIN is in (0,1)',
      pure.openingFinite && pure.wallSpanFinite && pure.occludedInRange, pure);

    // --- 3. The occlusion rules at real world points -----------------------
    // lane centre, gateway throat, plaza dead behind the gate opening, plaza
    // behind the wall and far plaza — one point per rule the module documents.
    const rules = await page.evaluate(async () => {
      const mod = await import('/src/occlusion.js');
      return {
        lane: mod.murmurOcclusion(10, -22),
        throat: mod.murmurOcclusion(9.5, -17.25),
        behindGate: mod.murmurOcclusion(9.5, -15.5),
        behindWall: mod.murmurOcclusion(0, -15.5),
        behindWallWest: mod.murmurOcclusion(-7, -15.5),
        farPlaza: mod.murmurOcclusion(0, 12),
        occluded: mod.MURMUR_OCCLUDED_GAIN
      };
    });
    check('murmurOcclusion is 1 in the lane, the throat and behind the gate opening',
      rules.lane === 1 && rules.throat === 1 && rules.behindGate === 1, rules);
    check('murmurOcclusion is MURMUR_OCCLUDED_GAIN behind the wall and in the far plaza',
      rules.behindWall === rules.occluded && rules.behindWallWest === rules.occluded
        && rules.farPlaza === rules.occluded, rules);

    // --- 4. Sight-line helpers --------------------------------------------
    // Both test pairs share x on each side, so crossingX is trivially the shared
    // x and the gate test is purely "does that x fall in the opening".
    const lines5 = await page.evaluate(async () => {
      const mod = await import('/src/occlusion.js');
      return {
        throughGate: mod.linePassesGate(9.5, -15.5, 9.5, -20),
        blockedByWall: mod.linePassesGate(0, -15.5, 0, -20),
        crossGate: mod.crossingX(9.5, -15.5, 9.5, -20, -17),
        crossWall: mod.crossingX(0, -15.5, 0, -20, -17)
      };
    });
    check('linePassesGate is true through the gate and false through the wall',
      lines5.throughGate === true && lines5.blockedByWall === false, lines5);
    check('crossingX lands at x 9.5 and x 0 on the wall plane z = -17',
      lines5.crossGate === 9.5 && lines5.crossWall === 0, lines5);

    // --- 5. Grid sweep over lane + plaza -----------------------------------
    // Every result must be finite and inside [MURMUR_OCCLUDED_GAIN, 1]; the
    // model is deliberately binary here, so exactly two distinct values should
    // appear across the whole grid (full, and the wall's muffled fraction).
    const sweep = await page.evaluate(async () => {
      const mod = await import('/src/occlusion.js');
      const lo = mod.MURMUR_OCCLUDED_GAIN;
      const values = new Set();
      let bad = null;
      let samples = 0;
      for (let x = -17; x <= 17; x += 1) {
        for (let z = -26; z <= 17; z += 1) {
          samples += 1;
          const v = mod.murmurOcclusion(x, z);
          if (!Number.isFinite(v) || v < lo - 1e-9 || v > 1 + 1e-9) {
            bad = { x, z, v };
            break;
          }
          values.add(v);
        }
        if (bad) break;
      }
      return { samples, distinct: [...values], bad, lo };
    });
    check('grid sweep: every murmurOcclusion result is finite and in range',
      sweep.bad === null && sweep.samples > 0, sweep);
    check('grid sweep: exactly two distinct values appear (full and occluded)',
      sweep.distinct.length === 2, { distinct: sweep.distinct, lo: sweep.lo });

    // --- 6. Bad-input totality in the page ---------------------------------
    // Nothing a caller can pass may throw or return NaN/out-of-range: a broken
    // position reads as "nothing blocking" (1), and a malformed opts object
    // falls back to the real gate rather than inventing silence.
    const totality = await page.evaluate(async () => {
      const mod = await import('/src/occlusion.js');
      const badCoords = [NaN, Infinity, -Infinity, undefined, null, 'x', '', {}, []];
      const badOpts = [null, undefined, {}, { opening: null }, { opening: 'x' },
        { opening: { minX: NaN, maxX: 11, z: -17 } }, { lane: 'x' }, { lane: null }];
      const out = { coordinateThrew: null, optsThrew: null, badValues: [], outOfRange: [] };
      const lo = mod.MURMUR_OCCLUDED_GAIN;
      const inRange = (v) => Number.isFinite(v) && v >= lo - 1e-9 && v <= 1 + 1e-9;
      try {
        for (const x of badCoords) {
          for (const z of badCoords) {
            const v = mod.murmurOcclusion(x, z);
            if (!inRange(v)) out.badValues.push({ x: String(x), z: String(z), v });
          }
        }
      } catch (e) { out.coordinateThrew = String(e && e.message ? e.message : e); }
      try {
        // A finite listener with every flavour of broken opts must still answer.
        for (const o of badOpts) {
          const v = mod.murmurOcclusion(0, -15.5, o);
          if (!inRange(v)) out.outOfRange.push({ opts: String(o), v });
        }
      } catch (e) { out.optsThrew = String(e && e.message ? e.message : e); }
      return out;
    });
    check('bad coordinates return an in-range number without throwing',
      totality.coordinateThrew === null && totality.badValues.length === 0, totality);
    check('bad opts return an in-range number without throwing',
      totality.optsThrew === null && totality.outOfRange.length === 0, totality);

    // --- 7. Audio occlusion hook (defensive) -------------------------------
    // The integration step adds api.audio.crowdMurmur.occlusion(); if it has not
    // landed, record a FAIL with the whole hook shape rather than crashing, the
    // way round 158 treats a missing setListenerPosition.
    const hookShape = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const cm = a && a.audio && a.audio.crowdMurmur;
      return {
        audioPresent: !!(a && a.audio),
        crowdMurmurPresent: !!cm,
        hasGain: !!cm && typeof cm.gain === 'function',
        hasOcclusion: !!cm && typeof cm.occlusion === 'function'
      };
    });
    check('api.audio.crowdMurmur exposes gain() and occlusion()',
      hookShape.audioPresent && hookShape.crowdMurmurPresent
        && hookShape.hasGain && hookShape.hasOcclusion, hookShape);

    const occlHook = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = { present: false, lane: null, throat: null, behindWall: null, threw: null };
      const cm = a && a.audio && a.audio.crowdMurmur;
      if (!cm || typeof cm.occlusion !== 'function') return out;
      out.present = true;
      try {
        a.player.placeAt(10, -22, 0, 0);
        out.lane = cm.occlusion();
        a.player.placeAt(9.5, -17.25, 0, 0);
        out.throat = cm.occlusion();
        a.player.placeAt(0, -15.5, 0, 0);
        out.behindWall = cm.occlusion();
      } catch (e) { out.threw = String(e && e.message ? e.message : e); }
      return out;
    });
    // Expected occluded value comes from the pure module, not a literal, so the
    // check tracks the constant rather than a copy of it.
    const expectedOccluded = await page.evaluate(async () => {
      const mod = await import('/src/occlusion.js');
      return mod.MURMUR_OCCLUDED_GAIN;
    });
    check('occlusion() reads 1 in lane and gateway and MURMUR_OCCLUDED_GAIN behind the wall',
      occlHook.present && occlHook.threw === null
        && occlHook.lane === 1 && occlHook.throat === 1
        && occlHook.behindWall === expectedOccluded, occlHook);

    // --- 8. Audible-gain relation ------------------------------------------
    // The wall must muffle, not silence: behind the wall the audible bed gain is
    // strictly below both the gateway and the lane, and strictly above zero.
    const audible = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = { hasGain: false, lane: null, throat: null, behindWall: null, threw: null };
      const cm = a && a.audio && a.audio.crowdMurmur;
      if (!cm || typeof cm.gain !== 'function') return out;
      out.hasGain = true;
      try {
        a.player.placeAt(10, -22, 0, 0);
        out.lane = cm.gain();
        a.player.placeAt(9.5, -17.25, 0, 0);
        out.throat = cm.gain();
        a.player.placeAt(0, -15.5, 0, 0);
        out.behindWall = cm.gain();
      } catch (e) { out.threw = String(e && e.message ? e.message : e); }
      return out;
    });
    check('behind the wall gain() is below the gateway and the lane, and still above 0',
      audible.hasGain && audible.threw === null
        && Number.isFinite(audible.behindWall)
        && audible.behindWall > 0
        && audible.behindWall < audible.throat
        && audible.behindWall < audible.lane, audible);

    await sleep(400);
    check('no page errors across the placement cycle',
      pageErrors.length === 0, { pageErrors });

    // --- 9. Screenshot -----------------------------------------------------
    // Placed in the plaza behind the wall first, so the saved frame is the
    // occluded spot the round is about.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (a.player && typeof a.player.placeAt === 'function') a.player.placeAt(0, -15.5, 0, 0);
    });
    await sleep(400);
    const shotPath = resolve(pwDir, 'round159-wall-muffle.png');
    await page.screenshot({ path: shotPath });
    const shotOk = existsSync(shotPath) && statSync(shotPath).size > 0;
    check('screenshot written to output/playwright/round159-wall-muffle.png',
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

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);
