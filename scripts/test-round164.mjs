// Round 164 browser check: lantern light pools on the lane floor at night.
//
// Round 164 adds warm pools of light on the lane paving under the three bunting
// lanterns, with a slow shimmer so the floor reads as lit by a hanging flame
// rather than painted with a static halo. The pure module src/lantern-pool.js
// decides the geometry (one pool per lantern), the per-phase strength, the
// shimmer multiplier and the quality gate. The world turns it into one additive
// InstancedMesh named `lane-lantern-dapple`, exposed through
// `environment.laneDapple`, `environment.laneDappleCount`, `environment.laneDappleOn`,
// `environment.paintLaneDapple(phaseId, laneLit)` and
// `environment.updateLaneDapple(dt)`. The pure module is re-exported as
// `window.amazingAdventure.lanternPool` so a check can hold the world to it.
//
// The groups of assertions prove, in order:
//   - the mesh exists, sits in the scene, has three finite instances and is drawn
//     as an additive, transparent, depthWrite:false decal late in the frame;
//   - the field is dark by day, lit at night only when the lane round was walked,
//     dark on a dark lane at night, and dimmer at dusk than at night -- the
//     "a dark lane never glows" rule, phased like the windows and lamps;
//   - no pool ever exceeds the module's opacity cap;
//   - the shimmer is bounded in [1 - depth, 1] and actually moves, and the
//     per-frame accumulator advances by the dt it is fed;
//   - the low tier drops the field and a flip back to full re-derives it from the
//     current phase WITHOUT a repaint (the setQuality re-derivation rule);
//   - the pure hook returns three finite descriptors for the real lantern spots;
//   - no page errors, and a night screenshot down the lane is written.
//
// Run: node scripts/test-round164.mjs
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
  await page.setViewport({ width: 480, height: 320 });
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

  // Runs a probe in the page and never lets a missing API throw out of the
  // check: a contract name that does not exist yet should fail its own line with
  // a clear detail, not kill the run. Returns { ok, value } or { ok:false, error }.
  const probe = async (fn) => {
    try {
      return { ok: true, value: await page.evaluate(fn) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  };
  const failDetail = (r) => (r.ok ? r.value : { error: r.error });

  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  const originalClock = await page.evaluate(() => window.amazingAdventure.getClock());

  try {
    // --- 1. Mesh exists, in scene, finite instances ----------------------
    const r1 = await probe(() => {
      const a = window.amazingAdventure;
      const env = a && a.environment;
      if (!env) return { error: 'no environment' };
      if (!env.laneDapple) return { error: 'environment.laneDapple missing' };
      const m = env.laneDapple;
      let inScene = false;
      let p = m;
      while (p) { if (p === a.scene) { inScene = true; break; } p = p.parent; }
      if (!inScene) {
        try { a.scene.traverse((o) => { if (o === m) inScene = true; }); } catch { /* keep false */ }
      }
      const arr = m.instanceMatrix && m.instanceMatrix.array;
      let nonFiniteIndex = -1;
      if (arr) {
        for (let i = 0; i < arr.length; i += 1) {
          if (!Number.isFinite(arr[i])) { nonFiniteIndex = i; break; }
        }
      } else {
        nonFiniteIndex = -2; // no matrix array to inspect
      }
      return {
        name: m.name,
        inScene,
        count: m.count,
        laneDappleCount: env.laneDappleCount,
        lampsLen: env.laneLamps ? env.laneLamps.length : null,
        matrixLength: arr ? arr.length : null,
        nonFiniteIndex
      };
    });
    check('lane-lantern-dapple mesh exists in scene with finite instance matrices and count == laneLamps',
      r1.ok
        && r1.value.name === 'lane-lantern-dapple'
        && r1.value.inScene === true
        && r1.value.count === r1.value.laneDappleCount
        && r1.value.count === r1.value.lampsLen
        && r1.value.count === 3
        && r1.value.nonFiniteIndex === -1,
      failDetail(r1));

    // --- 2. Additive, transparent, no depth write, drawn late ------------
    const r2 = await probe(() => {
      const env = window.amazingAdventure.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      const m = env.laneDapple;
      const mat = m.material;
      return {
        transparent: mat.transparent,
        depthWrite: mat.depthWrite,
        blending: mat.blending,
        renderOrder: m.renderOrder
      };
    });
    check('lane dapple material is additive, transparent, no depth write, drawn late',
      r2.ok
        && r2.value.transparent === true
        && r2.value.depthWrite === false
        && r2.value.blending === 2
        && r2.value.renderOrder >= 1,
      failDetail(r2));

    // --- 3. Day paints it dark -------------------------------------------
    // Day is 0..70 s of the 180 s cycle. Try noon, fall back to 20 if the phase
    // read back is not 'day' (a stale clock or a wrapped cycle).
    let dayClock = await probe(() => {
      const a = window.amazingAdventure;
      a.setClock(30);
      return a.getClock();
    });
    if (dayClock.ok && dayClock.value.phase !== 'day') {
      dayClock = await probe(() => {
        const a = window.amazingAdventure;
        a.setClock(20);
        return a.getClock();
      });
    }
    await sleep(200);
    const r3 = await probe(() => {
      const a = window.amazingAdventure;
      const env = a.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (!env.paintLaneDapple) return { error: 'environment.paintLaneDapple missing' };
      env.paintLaneDapple('day', true);
      return {
        visible: env.laneDapple.visible,
        laneOn: env.laneOn,
        phase: env.phase,
        clockPhase: a.getClock().phase
      };
    });
    check('day paints the lane dapple dark',
      r3.ok && r3.value.phase === 'day' && r3.value.visible === false,
      failDetail(r3));

    // --- 4. Night with the lane lit shows the field ----------------------
    // Paint and read in the same synchronous evaluate so a per-frame repaint
    // from the real clock cannot slip in between and mask the direct call.
    const r4 = await probe(() => {
      const a = window.amazingAdventure;
      const env = a.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (!env.paintLaneDapple) return { error: 'environment.paintLaneDapple missing' };
      env.paintLaneDapple('night', true);
      return {
        visible: env.laneDapple.visible,
        opacity: env.laneDapple.material.opacity,
        laneOn: env.laneOn
      };
    });
    check('night with the lane lit shows the dapple',
      r4.ok
        && r4.value.visible === true
        && Number.isFinite(r4.value.opacity)
        && r4.value.opacity > 0,
      failDetail(r4));

    // --- 5. Night on a dark lane is dark ---------------------------------
    const r5 = await probe(() => {
      const env = window.amazingAdventure.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (!env.paintLaneDapple) return { error: 'environment.paintLaneDapple missing' };
      env.paintLaneDapple('night', false);
      return { visible: env.laneDapple.visible, opacity: env.laneDapple.material.opacity };
    });
    check('night with the lane dark hides the dapple',
      r5.ok && r5.value.visible === false,
      failDetail(r5));

    // --- 6. Dusk is dimmer than night ------------------------------------
    const r6 = await probe(() => {
      const env = window.amazingAdventure.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (!env.paintLaneDapple) return { error: 'environment.paintLaneDapple missing' };
      env.paintLaneDapple('dusk', true);
      const dusk = env.laneDapple.material.opacity;
      env.paintLaneDapple('night', true);
      const night = env.laneDapple.material.opacity;
      return { dusk, night };
    });
    check('dusk is dimmer than night',
      r6.ok
        && Number.isFinite(r6.value.dusk)
        && Number.isFinite(r6.value.night)
        && r6.value.night > 0
        && r6.value.dusk < r6.value.night,
      failDetail(r6));

    // --- 7. Opacity cap ---------------------------------------------------
    const r7 = await probe(() => {
      const a = window.amazingAdventure;
      const env = a.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (!a.lanternPool) return { error: 'api.lanternPool missing' };
      const cap = a.lanternPool.LANTERN_POOL_MAX_OPACITY;
      // Paint at the brightest phase so the material opacity is at its top.
      if (env.paintLaneDapple) env.paintLaneDapple('night', true);
      const opacity = env.laneDapple.material.opacity;
      let maxChannelTimesOpacity = null;
      let instanceColorsUsed = false;
      if (env.laneDapple.instanceColor && env.laneDapple.instanceColor.array) {
        instanceColorsUsed = true;
        const arr = env.laneDapple.instanceColor.array;
        let maxChannel = 0;
        for (let i = 0; i < arr.length; i += 1) {
          if (Number.isFinite(arr[i]) && arr[i] > maxChannel) maxChannel = arr[i];
        }
        maxChannelTimesOpacity = maxChannel * opacity;
      }
      return { cap, opacity, instanceColorsUsed, maxChannelTimesOpacity };
    });
    let capOk = false;
    if (r7.ok) {
      const { cap, opacity, instanceColorsUsed, maxChannelTimesOpacity } = r7.value;
      const capSane = Number.isFinite(cap) && cap > 0 && cap <= 1;
      if (instanceColorsUsed) {
        capOk = capSane && Number.isFinite(maxChannelTimesOpacity)
          && maxChannelTimesOpacity <= cap + 1e-6;
      } else {
        capOk = capSane && Number.isFinite(opacity) && opacity <= cap + 1e-6;
      }
    }
    check('per-pool colour times material opacity stays under the cap',
      capOk, failDetail(r7));

    // --- 8. Shimmer bounded, moving; accumulator advances ----------------
    const r8 = await probe(() => {
      const a = window.amazingAdventure;
      const env = a.environment;
      if (!a.lanternPool) return { error: 'api.lanternPool missing' };
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (typeof a.lanternPool.lanternPoolShimmer !== 'function') {
        return { error: 'lanternPoolShimmer missing' };
      }
      const depth = a.lanternPool.LANTERN_POOL_SHIMMER_DEPTH;
      const ts = [0, 1.3, 2.9, 5.3, 8.7, 13.1, 21.4];
      const values = ts.map((t) => a.lanternPool.lanternPoolShimmer(t, 0));
      if (typeof env.updateLaneDapple !== 'function') {
        return { error: 'environment.updateLaneDapple missing', depth, values };
      }
      const first = env.updateLaneDapple(0.25);
      const second = env.updateLaneDapple(0.25);
      return { depth, values, first, second };
    });
    let shimmerOk = false;
    if (r8.ok && Array.isArray(r8.value.values)) {
      const { depth, values, first, second } = r8.value;
      const lo = 1 - depth;
      const inBand = Number.isFinite(depth)
        && values.every((v) => Number.isFinite(v) && v >= lo - 1e-9 && v <= 1 + 1e-12);
      let maxSpread = 0;
      for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
          maxSpread = Math.max(maxSpread, Math.abs(values[i] - values[j]));
        }
      }
      const moves = maxSpread > 1e-6;
      const accumOk = Number.isFinite(first) && Number.isFinite(second) && second > first;
      shimmerOk = inBand && moves && accumOk;
    }
    check('shimmer is bounded and moves; the accumulator advances',
      shimmerOk, failDetail(r8));

    // --- 9. Low drops the field; full re-derives it ----------------------
    // Put the clock on night so environment.phase is what setQuality re-derives
    // from, then paint/set/read atomically: no per-frame repaint can race it.
    await probe(() => { window.amazingAdventure.setClock(140); });
    await sleep(100);
    const r9 = await probe(() => {
      const a = window.amazingAdventure;
      const env = a.environment;
      if (!env || !env.laneDapple) return { error: 'environment.laneDapple missing' };
      if (!env.paintLaneDapple) return { error: 'environment.paintLaneDapple missing' };
      env.paintLaneDapple('night', true);
      const visibleBefore = env.laneDapple.visible;
      a.quality.set('low');
      const low = { on: env.laneDappleOn, visible: env.laneDapple.visible, tier: a.quality.tier };
      a.quality.set('full');
      const full = { on: env.laneDappleOn, visible: env.laneDapple.visible, tier: a.quality.tier };
      return { visibleBefore, low, full, phase: env.phase };
    });
    check('low tier drops the field and full re-derives it without a repaint',
      r9.ok
        && r9.value.visibleBefore === true
        && r9.value.low.on === false
        && r9.value.low.visible === false
        && r9.value.full.on === true
        && r9.value.full.visible === true,
      failDetail(r9));

    // --- 10. The pure hook is exposed ------------------------------------
    const r10 = await probe(() => {
      const a = window.amazingAdventure;
      if (!a.lanternPool) return { error: 'api.lanternPool missing' };
      const isFn = typeof a.lanternPool.lanternPools === 'function';
      // The real lane lantern spots (LANE_LANTERNS: x from the lantern, z from
      // the strand it hangs from). environment.laneLamps carries no x/z.
      const spots = [{ x: 9.1, z: -19.4 }, { x: 8.3, z: -21.6 }, { x: 9.9, z: -23.8 }];
      const out = isFn ? a.lanternPool.lanternPools(spots) : null;
      return {
        isFn,
        length: Array.isArray(out) ? out.length : null,
        descriptors: Array.isArray(out)
          ? out.map((d) => ({ radius: d.radius, opacity: d.opacity, yaw: d.yaw, phase: d.phase }))
          : null
      };
    });
    const r10fieldsOk = r10.ok
      && r10.value.isFn === true
      && r10.value.length === 3
      && Array.isArray(r10.value.descriptors)
      && r10.value.descriptors.every((d) => Number.isFinite(d.radius)
        && Number.isFinite(d.opacity) && Number.isFinite(d.yaw) && Number.isFinite(d.phase));
    check('the pure lanternPool hook returns three finite descriptors',
      r10fieldsOk, failDetail(r10));

    // --- 11. No page errors ----------------------------------------------
    check('no page errors during round164 checks',
      pageErrors.length === 0,
      { pageErrors: pageErrors.slice(-12) });

    // --- 12. Screenshot down the lane at night ---------------------------
    // placeAt on this rig is (x, z, yaw, pitch), not (x, y, z, yaw): the player
    // owns the camera and sets yaw/pitch directly. yaw 0 faces -Z, down the lane
    // toward the lanterns at z -19.4 .. -23.8.
    await probe(() => {
      const a = window.amazingAdventure;
      a.setClock(140);
      a.player.placeAt(9.5, -18.2, 0, 0);
      const env = a.environment;
      if (env && env.paintLaneDapple) env.paintLaneDapple('night', true);
    });
    await sleep(600);
    await page.setViewport({ width: 1280, height: 800 });
    await sleep(300);
    // Repaint just before the capture so a per-frame repaint from the unwalked
    // lane cannot hide the field in the final frame; report the readback.
    const shotReadback = await probe(() => {
      const a = window.amazingAdventure;
      const env = a.environment;
      if (env && env.paintLaneDapple) env.paintLaneDapple('night', true);
      return {
        visible: env && env.laneDapple ? env.laneDapple.visible : null,
        opacity: env && env.laneDapple ? env.laneDapple.material.opacity : null,
        phase: env ? env.phase : null
      };
    });
    await sleep(120);
    const shotPath = resolve(pwDir, 'round164-lane-dapple.png');
    await page.screenshot({ path: shotPath });
    const shotSize = existsSync(shotPath) ? statSync(shotPath).size : 0;
    check('screenshot written to output/playwright/round164-lane-dapple.png',
      shotSize > 20000,
      { path: shotPath, size: shotSize, visibleAtCapture: failDetail(shotReadback) });
  } finally {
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
