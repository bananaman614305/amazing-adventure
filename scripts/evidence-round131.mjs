// Round 131 evidence: the horizon ridge rides the atmosphere curve.
//
// Round 58 made the fog a continuous curve over the cycle, but the distant
// ridge was still repainted once per phase from three static table entries
// (HORIZON_TINTS / HORIZON_FOOT / HORIZON_OPACITY). The result was that the
// haze in front of the hills breathed through dusk while the hills themselves
// jumped tint in one frame at 70s and again at 105s -- a step in the one part of
// the frame whose whole job is to read as far-away air.
//
// Round 131 samples the ridge's tint, foot haze and opacity off the same
// bracketing key and the same eased u as the fog, and repaints the ridge every
// frame. This script measures that on the booted scene, not in a unit test:
//
//   1. The painted ridge is the curve's ridge. At key times and between them,
//      the average ridge-line vertex colour equals horizonAt()'s colour, i.e.
//      main.js really is feeding the curve through paintHorizon.
//   2. No step at a boundary, and motion inside a phase. 0.25s either side of
//      70s and 105s the painted tint and opacity barely move, while 70s and
//      100s (same phase) differ hard. Together those two rule out both the old
//      snap and a flat "always the same colour" regression.
//   3. The low tier still gets the phase constants, and a tier flip re-derives
//      from the running clock rather than leaving the last blend on the mesh.
//   4. The fog is untouched: near/far/colour at nine clocks, recomputed from the
//      shipped module, so the evidence-round58 claims cannot have been harmed.
//   5. It reaches pixels. The same pose is rendered once with the blended ridge
//      and once with the ridge pinned to the day constant; the ridge pixels
//      differ in the predicted direction. Pixels are statistics over sampled
//      frames -- nothing here claims a picture was looked at.
//
// Run: RECORD_ARTIFACTS=1 node scripts/evidence-round131.mjs
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startServer, launchBrowser, createChecks, screenshotDir, waitForBoot } from './browser.mjs';
import { ATMOSPHERE_KEYS, atmosphereAt, horizonAt, keyDistances } from '../src/atmosphere.js';
import { HORIZON_OPACITY, HORIZON_TINTS } from '../src/horizon.js';

const checks = createChecks();

// Stand in the courtyard looking north: sky above the wall, so the ridge is in
// frame at any of the sampled hours.
const VIEW = { x: 0, z: 10, yaw: Math.PI };

// The harness advances the game clock between two page reads, and at dusk the
// blended ridge moves on the order of a channel step per second of clock. These
// boundaries are where the old code stepped by tens of channels, so a couple of
// channel steps of slack still proves the step is gone.
const COLOUR_TOLERANCE = 3;
// Painted == curve is arithmetic on the same numbers, so only 8-bit rounding is
// allowed.
const PAINT_TOLERANCE = 2;

/** Channel-wise max difference between two 0xRRGGBB ints. */
function hexGap(a, b) {
  return Math.max(
    Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)),
    Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)),
    Math.abs((a & 255) - (b & 255))
  );
}

/** What the page says about the ridge and the fog, this frame. */
function readRidge() {
  const a = window.amazingAdventure;
  let ridge = null;
  a.scene.traverse((o) => { if (o.name === 'sky-horizon') ridge = o; });
  if (!ridge) return { error: 'sky-horizon missing' };
  const pos = ridge.geometry.getAttribute('position');
  const col = ridge.geometry.getAttribute('color');
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < col.count; i += 1) {
    // Vertex order per segment is [foot, foot, ridge, foot, ridge, ridge]:
    // index 3 is a foot too, so skip it or the average reads the haze instead
    // of the ridge tint.
    const slot = i % 6;
    if (slot === 0 || slot === 1 || slot === 3) continue;
    r += col.getX(i); g += col.getY(i); b += col.getZ(i); n += 1;
  }
  const toHex = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  const curve = a.atmosphere();
  const fog = a.scene.fog;
  return {
    phase: a.getClock().phase,
    clock: a.getClock().seconds,
    paintedRidge: n ? (toHex(r / n) << 16) | (toHex(g / n) << 8) | toHex(b / n) : null,
    paintedOpacity: ridge.material.opacity,
    curveRidge: curve.horizonRidge,
    curveOpacity: curve.horizonOpacity,
    fog: { near: fog.near, far: fog.far, color: fog.color.getHex() }
  };
}

/** Sets the clock and pose, then lets two frames through. */
async function pose(page, clock, view = VIEW) {
  await page.evaluate((c) => window.amazingAdventure.setClock(c), clock);
  await page.evaluate((v) => {
    const a = window.amazingAdventure;
    a.player.position.set(v.x, 0, v.z);
    a.player.yaw = v.yaw;
  }, view);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/**
 * Copies the presented frame into a 2D context and returns it downsampled.
 * Same technique as evidence-round58: the drawing buffer is not preserved, so
 * the copy has to happen in the frame task the renderer drew in.
 */
function sampleFrame() {
  return new Promise((done) => {
    requestAnimationFrame(() => {
      const src = document.querySelector('canvas');
      if (!src) return done({ error: 'no canvas' });
      const w = 480;
      const h = Math.round((src.height / src.width) * w);
      const copy = document.createElement('canvas');
      copy.width = w;
      copy.height = h;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      if (!ctx) return done({ error: 'no 2d context' });
      try {
        ctx.drawImage(src, 0, 0, w, h);
        done({ width: w, height: h, data: Array.from(ctx.getImageData(0, 0, w, h).data) });
      } catch (error) {
        done({ error: String(error) });
      }
    });
  });
}

/**
 * The screen point, in the downsampled sample frame, of the ridge crest vertex
 * closest to the centre of the view. The ridge ring surrounds the camera, so
 * picking near the frame centre lands on the crest the player is looking at
 * rather than one behind them, and keeps walls and trees out of the way.
 */
function ridgeScreenPoint() {
  const a = window.amazingAdventure;
  let ridge = null;
  a.scene.traverse((o) => { if (o.name === 'sky-horizon') ridge = o; });
  if (!ridge) return null;
  const pos = ridge.geometry.getAttribute('position');
  // Borrow a Vector3 from the scene rather than reaching for the THREE module,
  // which the game does not put on the public handle.
  const v = a.camera.position.clone();
  let best = { score: Infinity, x: null, y: null };
  for (let i = 0; i < pos.count; i += 1) {
    // Ridge line only: per segment the six slots are [foot, foot, ridge, foot,
    // ridge, ridge], so slot 3 is a foot and would put the probe low on the
    // ribbon instead of on the crest.
    const slot = i % 6;
    if (slot === 0 || slot === 1 || slot === 3) continue;
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    ridge.localToWorld(v);
    v.project(a.camera);
    if (v.z < -1 || v.z > 1) continue;
    const score = Math.abs(v.x) + Math.abs(v.y);
    if (score < best.score) {
      best = { score, x: v.x, y: v.y };
    }
  }
  if (best.x === null) return null;
  const canvas = document.querySelector('canvas');
  const sampleWidth = 480;
  const sampleHeight = Math.round((canvas.height / canvas.width) * sampleWidth);
  return {
    ndc: { x: best.x, y: best.y },
    sample: { width: sampleWidth, height: sampleHeight },
    pixel: {
      x: Math.round((best.x * 0.5 + 0.5) * sampleWidth),
      y: Math.round((-best.y * 0.5 + 0.5) * sampleHeight)
    }
  };
}

/** Mean RGB of a small square around a sample-frame pixel. */
function patchMean(frame, px, py, half = 3) {
  if (!frame || frame.error || !frame.data) return null;
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = py - half; y <= py + half; y += 1) {
    for (let x = px - half; x <= px + half; x += 1) {
      if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) continue;
      const i = (y * frame.width + x) * 4;
      r += frame.data[i]; g += frame.data[i + 1]; b += frame.data[i + 2]; n += 1;
    }
  }
  return n ? { r: r / n, g: g / n, b: b / n } : null;
}

const outDir = await screenshotDir();
const server = await startServer();
const { browser } = await launchBrowser();

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.evaluate(() => window.amazingAdventure.assetsReady());

  // The ridge only takes the blended curve on the full tier (the per-frame
  // repaint is a full-tier effect), and this run is slow enough that adaptive
  // quality may already have dropped. Pin full for the curve samples.
  const startTier = await page.evaluate(() => window.amazingAdventure.quality.tier);
  const startAdaptive = await page.evaluate(() => window.amazingAdventure.quality.adaptive);
  await page.evaluate(() => window.amazingAdventure.quality.set('full'));

  // --- 1. The painted ridge is the curve --------------------------------
  console.log('\n--- painted ridge vs shipped curve ---');
  const curveRows = [];
  for (const clock of [0, 20, 40, 70, 88, 100, 105, 130, 170]) {
    await pose(page, clock);
    const live = await page.evaluate(readRidge);
    const expected = horizonAt(clock);
    const gap = live.paintedRidge === null ? 999 : hexGap(live.paintedRidge, expected.ridge);
    const opacityGap = Math.abs(live.paintedOpacity - expected.opacity);
    curveRows.push({ clock, phase: live.phase, painted: live.paintedRidge, curve: expected.ridge, gap, opacityGap });
    checks.check(`the painted ridge is the curve's ridge at ${clock}s`,
      gap <= PAINT_TOLERANCE && opacityGap < 0.01,
      `painted 0x${(live.paintedRidge ?? 0).toString(16)} curve 0x${expected.ridge.toString(16)} ` +
      `gap ${gap}, opacity ${live.paintedOpacity?.toFixed(3)} vs ${expected.opacity.toFixed(3)}`);
  }

  // --- 2. No step at a boundary, real motion inside a phase -------------
  console.log('\n--- continuity ---');
  const boundaryRows = [];
  for (const at of [70, 105]) {
    await pose(page, at - 0.25);
    const before = await page.evaluate(readRidge);
    await pose(page, at + 0.25);
    const after = await page.evaluate(readRidge);
    const gap = hexGap(before.paintedRidge, after.paintedRidge);
    const opGap = Math.abs(before.paintedOpacity - after.paintedOpacity);
    boundaryRows.push({ at, before: before.paintedRidge, after: after.paintedRidge, gap, opGap });
    // The phase label must have turned -- otherwise this is not a boundary and
    // the check proves nothing.
    checks.check(`the phase still turns across ${at}s while the ridge stays smooth`,
      before.phase !== after.phase && gap <= COLOUR_TOLERANCE && opGap < 0.01,
      `${before.phase}->${after.phase} tint gap ${gap}, opacity ${before.paintedOpacity.toFixed(3)}` +
      `->${after.paintedOpacity.toFixed(3)}`);
  }
  await pose(page, 70);
  const duskStart = await page.evaluate(readRidge);
  await pose(page, 100);
  const duskEnd = await page.evaluate(readRidge);
  const intraGap = hexGap(duskStart.paintedRidge, duskEnd.paintedRidge);
  const intraOpacity = Math.abs(duskStart.paintedOpacity - duskEnd.paintedOpacity);
  checks.check('the ridge moves inside a single phase (dusk 70s -> 100s)',
    duskStart.phase === 'dusk' && duskEnd.phase === 'dusk' && intraGap >= 8 && intraOpacity >= 0.01,
    `0x${duskStart.paintedRidge.toString(16)} -> 0x${duskEnd.paintedRidge.toString(16)} ` +
    `(gap ${intraGap}); opacity ${duskStart.paintedOpacity.toFixed(3)} -> ${duskEnd.paintedOpacity.toFixed(3)}`);

  // --- 3. Low tier falls back to the phase table, and flips re-derive ---
  console.log('\n--- tier behaviour ---');
  await pose(page, 100);
  await page.evaluate(() => window.amazingAdventure.quality.set('low'));
  // A tier flip alone must re-derive from the running clock: no clock jump here.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const low = await page.evaluate(readRidge);
  checks.check('the low tier paints the dusk phase constant, not the last blend',
    low.phase === 'dusk' && hexGap(low.paintedRidge, HORIZON_TINTS.dusk) <= 1 &&
      Math.abs(low.paintedOpacity - HORIZON_OPACITY.dusk) < 0.01,
    `0x${(low.paintedRidge ?? 0).toString(16)} vs dusk 0x${HORIZON_TINTS.dusk.toString(16)}; ` +
    `opacity ${low.paintedOpacity.toFixed(3)} vs ${HORIZON_OPACITY.dusk}`);
  await page.evaluate(() => window.amazingAdventure.quality.set('full'));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const back = await page.evaluate(readRidge);
  checks.check('flipping back to full re-derives the blended ridge with no clock jump',
    hexGap(back.paintedRidge, horizonAt(back.clock).ridge) <= PAINT_TOLERANCE,
    `0x${(back.paintedRidge ?? 0).toString(16)} vs curve 0x${horizonAt(back.clock).ridge.toString(16)} at ` +
    `${back.clock.toFixed(2)}s`);
  // Stay on full: every section below reads the blended ridge, which is a
  // full-tier effect. The harness's own tier and adaptive flag go back at the
  // very end.

  // --- 4. The fog curve is untouched ------------------------------------
  console.log('\n--- fog regression ---');
  const fogRows = [];
  for (const clock of [0, 20, 40, 70, 88, 100, 115, 150, 179.5]) {
    await pose(page, clock);
    const live = await page.evaluate(readRidge);
    const expected = atmosphereAt(clock);
    fogRows.push({ clock, near: live.fog.near, far: live.fog.far, color: live.fog.color });
    checks.check(`the fog still matches the curve at ${clock}s`,
      Math.abs(live.fog.near - expected.near) <= 0.25 &&
        Math.abs(live.fog.far - expected.far) <= 0.25 &&
        live.fog.color === expected.color,
      `near ${live.fog.near.toFixed(2)}/${expected.near.toFixed(2)} ` +
      `far ${live.fog.far.toFixed(2)}/${expected.far.toFixed(2)} ` +
      `color 0x${live.fog.color.toString(16)}/0x${expected.color.toString(16)}`);
  }
  for (const key of ATMOSPHERE_KEYS.slice(0, -1)) {
    const { near, far } = keyDistances(key);
    const row = fogRows.find((r) => r.clock === key.at || (key.at === 180 && r.clock === 179.5));
    if (!row) continue;
    checks.check(`the scene fog still lands on the ${key.at}s keyframe`,
      Math.abs(row.near - near) <= 0.5 && Math.abs(row.far - far) <= 0.5,
      `near ${row.near.toFixed(2)} vs ${near}, far ${row.far.toFixed(2)} vs ${far}`);
  }

  // --- 5. The change reaches pixels -------------------------------------
  // Two frames in the same pose: the blended ridge at deep dusk, then the ridge
  // pinned to the day constant. Everything else in the frame is identical, so
  // the difference at the ridge crest is the ridge. This is the same shape of
  // proof round 58 used for the fog.
  //
  // The ridge is repainted from the clock every frame, so the pin cannot be a
  // one-off write: it has to wrap renderer.render, run after the game's own
  // paint and immediately before the draw, and be undone as soon as the frame
  // is sampled. Otherwise the next frame restores the blend and the two samples
  // would be the same picture.
  console.log('\n--- pixel proof ---');
  await pose(page, 100);
  const point = await page.evaluate(ridgeScreenPoint);
  const blendedFrame = await page.evaluate(sampleFrame);
  const dayFrame = await page.evaluate(() => new Promise((done) => {
    const a = window.amazingAdventure;
    const renderer = a.renderer;
    const original = renderer.render;
    let finished = false;
    renderer.render = function patched(scene, camera) {
      // Same shape the low tier uses: a bare phase id paints the phase table.
      a.environment.paintHorizon('day');
      original.call(this, scene, camera);
      if (finished) return;
      finished = true;
      const src = document.querySelector('canvas');
      const w = 480;
      const h = Math.round((src.height / src.width) * w);
      const copy = document.createElement('canvas');
      copy.width = w;
      copy.height = h;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(src, 0, 0, w, h);
      const sampled = { width: w, height: h, data: Array.from(ctx.getImageData(0, 0, w, h).data) };
      renderer.render = original;
      done(sampled);
    };
    // If the tab is throttled and no frame arrives, put the renderer back rather
    // than leaving the ridge pinned to day for ever.
    setTimeout(() => {
      if (finished) return;
      finished = true;
      renderer.render = original;
      done({ error: 'no frame rendered while the ridge was pinned' });
    }, 5000);
  }));
  // The next real frame paints the blend again; wait for it and confirm the
  // game's own path owns the mesh again.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const restored = await page.evaluate(readRidge);
  const blendedPatch = point ? patchMean(blendedFrame, point.pixel.x, point.pixel.y) : null;
  const dayPatch = point ? patchMean(dayFrame, point.pixel.x, point.pixel.y) : null;
  const patchDelta = blendedPatch && dayPatch
    ? (Math.abs(blendedPatch.r - dayPatch.r) + Math.abs(blendedPatch.g - dayPatch.g) +
      Math.abs(blendedPatch.b - dayPatch.b)) / 3
    : null;
  // Direction: the pinned day tint (0x8fa6b8, a pale blue-grey) is far brighter
  // than the blended dusk->night ridge, so the pinned frame must be brighter at
  // that pixel on average.
  const lift = blendedPatch && dayPatch
    ? ((dayPatch.r + dayPatch.g + dayPatch.b) - (blendedPatch.r + blendedPatch.g + blendedPatch.b)) / 3
    : null;
  checks.check('the ridge pixels really carry the blended tint',
    point !== null && patchDelta !== null && patchDelta > 6 && lift > 0,
    point === null ? 'no ridge crest projected into the frame'
      : `crest at ${point.pixel.x},${point.pixel.y}: blended mean ${JSON.stringify(blendedPatch && {
        r: blendedPatch.r.toFixed(1), g: blendedPatch.g.toFixed(1), b: blendedPatch.b.toFixed(1)
      })}, pinned-day ${JSON.stringify(dayPatch && {
        r: dayPatch.r.toFixed(1), g: dayPatch.g.toFixed(1), b: dayPatch.b.toFixed(1)
      })}, mean delta ${patchDelta.toFixed(2)}, pinned brighter by ${lift.toFixed(2)}`);
  checks.check('after the pixel probe the ridge is back on the game curve',
    hexGap(restored.paintedRidge, horizonAt(restored.clock).ridge) <= PAINT_TOLERANCE,
    `0x${(restored.paintedRidge ?? 0).toString(16)} vs 0x${horizonAt(restored.clock).ridge.toString(16)}`);

  // Evidence shots: the three dusk samples and one deep night, saved for the
  // record. Pixels above are the claim; these are for a human to look at later.
  for (const [clock, name] of [[70, 'round131-dusk-start'], [100, 'round131-dusk-late'], [150, 'round131-night']]) {
    await pose(page, clock);
    await page.screenshot({ path: resolve(outDir, `${name}.png`) });
  }
  await pose(page, 20);

  // Leave the harness exactly as it was found: the run pins full quality for
  // the samples, so the tier and the adaptive flag both go back here rather
  // than being left for the next script to trip over.
  await page.evaluate((tier) => window.amazingAdventure.quality.set(tier), startTier);
  await page.evaluate((on) => window.amazingAdventure.quality.setAdaptive(on), startAdaptive);

  const summary = {
    round: 131,
    title: 'the horizon ridge rides the atmosphere curve',
    generatedAt: new Date().toISOString(),
    view: VIEW,
    curve: curveRows,
    boundaries: boundaryRows,
    intraPhase: {
      from: { clock: 70, painted: duskStart.paintedRidge, opacity: duskStart.paintedOpacity },
      to: { clock: 100, painted: duskEnd.paintedRidge, opacity: duskEnd.paintedOpacity }
    },
    tier: { low: low.paintedRidge, full: back.paintedRidge },
    fog: fogRows,
    pixelProof: {
      crest: point && point.pixel,
      blended: blendedPatch,
      pinnedDay: dayPatch,
      meanDelta: patchDelta,
      pinnedBrighterBy: lift
    },
    screenshots: ['round131-dusk-start.png', 'round131-dusk-late.png', 'round131-night.png'],
    note: 'Pixel claims are statistics over sampled frames, not a visual inspection.'
  };
  await writeFile(resolve(outDir, 'round131-evidence.json'), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(`\nwrote ${resolve(outDir, 'round131-evidence.json')}`);
} finally {
  await browser.close();
  await server.stop();
}

console.log('\n--- result ---');
checks.print();
const passed = checks.results.filter((r) => r.ok).length;
const failed = checks.results.filter((r) => !r.ok).length;
console.log(`${passed} PASS, ${failed} FAIL`);
if (failed > 0 || checks.errors.length > 0) process.exit(1);