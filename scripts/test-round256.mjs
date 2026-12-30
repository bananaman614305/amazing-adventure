// Round 256 browser check: the lane floor stays damp under the canopy.
//
// The lane canopy (round 251) is what the rain bed, the HUD pill and the
// describe key already name; round 256 gives the ground under it its own
// wetness. This boots the real game and checks:
//   1. the covered deck mesh 'lane-floor-covered' exists, spans the canopy z
//      span, and the whole-mesh 'lane-floor' is still there;
//   2. at the dusk shower peak (t=75) the covered deck is matte — glossier
//      than a dry floor, matte-er than the open lane floor and the plaza;
//   3. a dry clock returns the covered deck to its base roughness;
//   4. the covered deck keeps its damp wetness on the low tier too;
//   5. api.audio.wetStep.wetness() and shift('plaza') follow the player's spot:
//      covered damp under the canopy, open-sky wetness on the plaza;
//   6. a real walk under the canopy schedules lane steps whose recorded wetness
//      is damp (above dry, below the open-sky wetness);
//   7. a screenshot is saved by byte size and no page errors occur.
// Run: node scripts/test-round256.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import {
  rainCoverBox, coverFactorAt, groundWetness, coveredFloorWetness
} from '../src/raincover.js';
import { surfaceWetness, floorFinishForWetness } from '../src/wetness.js';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
let page = null;

const pollUntil = async (fn, done, timeoutMs, stepMs) => {
  const end = Date.now() + timeoutMs;
  let value = null;
  while (Date.now() < end) {
    value = await fn();
    if (done(value)) return { ok: true, value };
    await sleep(stepMs);
  }
  return { ok: false, value };
};

try {
  // --- 0. the pure rule (node side) ------------------------------------------
  const box = rainCoverBox();
  const wet75 = surfaceWetness(75);
  const covered75 = coveredFloorWetness(75);
  const pureOk = covered75 > 0.05 && covered75 < wet75 &&
    coverFactorAt(10, -21) === 0.35 && coverFactorAt(10, -18.0) === 1 &&
    Math.abs(groundWetness(75, 10, -21) - covered75) < 1e-12;
  check('the pure cover rule scales the open-sky wetness under the canopy', pureOk,
    { box, wet75, covered75 });

  const pageErrors = [];
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('full');
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // --- 1. the covered deck exists where the canopy is -------------------------
  const meshes = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { laneCeilingSpan, LANE_CEILING_Z_MIN, LANE_CEILING_Z_MAX } = await import('./src/laneceiling.js');
    const byName = (name) => { let f = null; a.scene.traverse((o) => { if (o.name === name) f = o; }); return f; };
    const covered = byName('lane-floor-covered');
    const lane = byName('lane-floor');
    const span = laneCeilingSpan();
    const cover = covered ? {
      position: { x: covered.position.x, y: covered.position.y, z: covered.position.z },
      geometry: covered.geometry ? covered.geometry.parameters : null,
      roughness: covered.material ? covered.material.roughness : null,
      baseRoughness: covered.material?.userData?.wetBaseRoughness ?? null,
      hasMap: !!covered.material?.map
    } : null;
    return {
      covered: cover,
      lane: lane ? { roughness: lane.material.roughness, hasMap: !!lane.material.map } : null,
      span: { minZ: span.minZ, maxZ: span.maxZ, consts: [LANE_CEILING_Z_MIN, LANE_CEILING_Z_MAX] }
    };
  });
  const cg = meshes.covered?.geometry;
  check('lane-floor-covered spans the canopy z span and sits over the lane floor',
    !!meshes.covered && !!meshes.lane && !!cg &&
      Math.abs(cg.height - (meshes.span.maxZ - meshes.span.minZ)) < 1e-6 &&
      Math.abs(cg.width - 8) < 1e-6 &&
      Math.abs(meshes.covered.position.z - (meshes.span.minZ + meshes.span.maxZ) / 2) < 1e-6 &&
      meshes.covered.position.x === 10 && meshes.covered.position.y > 0.02,
    { meshes });
  check('the covered deck shares the cobble family of the lane floor',
    meshes.covered?.hasMap === true && meshes.lane?.hasMap === true,
    { coveredMap: meshes.covered?.hasMap, laneMap: meshes.lane?.hasMap });

  // --- 2/3. the covered deck wears the covered finish --------------------------
  const finish = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { coveredFloorWetness, coveredFloorBase } = await import('./src/raincover.js');
    const { floorFinishForWetness, surfaceWetness } = await import('./src/wetness.js');
    const byName = (name) => { let f = null; a.scene.traverse((o) => { if (o.name === name) f = o; }); return f; };
    const covered = byName('lane-floor-covered');
    const lane = byName('lane-floor');
    const plaza = byName('plaza-floor');
    const sample = () => ({
      coveredRoughness: covered.material.roughness,
      coveredColor: covered.material.color.getHexString(),
      laneRoughness: lane.material.roughness,
      plazaRoughness: plaza.material.roughness
    });
    a.setClock(75);
    const wet = sample();
    const want = floorFinishForWetness(coveredFloorWetness(75), covered.material.userData.wetBaseRoughness ?? 0.93);
    const openWant = floorFinishForWetness(surfaceWetness(75), lane.material.userData.wetBaseRoughness ?? 0.93);
    a.setClock(0);
    const dry = sample();
    a.setClock(75);
    a.quality.set('low');
    const low = sample();
    a.quality.set('full');
    const restored = sample();
    return {
      wet, dry, low, restored,
      wantCovered: want, wantOpen: openWant,
      coveredBase: covered.material.userData.wetBaseRoughness ?? 0.93
    };
  });
  check('at the shower peak the covered deck is damp: matte-er than the open lane floor and plaza',
    finish.wet.coveredRoughness < finish.coveredBase &&
      finish.wet.coveredRoughness > finish.wet.laneRoughness &&
      finish.wet.coveredRoughness > finish.wet.plazaRoughness &&
      Math.abs(finish.wet.coveredRoughness - finish.wantCovered.roughness) < 1e-6,
    { wet: finish.wet, want: finish.wantCovered, coveredBase: finish.coveredBase });
  check('a dry clock returns the covered deck to its base roughness',
    Math.abs(finish.dry.coveredRoughness - finish.coveredBase) < 1e-6 &&
      finish.dry.coveredRoughness > finish.wet.coveredRoughness,
    { dry: finish.dry, wet: finish.wet.coveredRoughness });
  check('the covered deck keeps its damp finish on the low tier',
    Math.abs(finish.low.coveredRoughness - finish.wet.coveredRoughness) < 1e-6 &&
      Math.abs(finish.restored.coveredRoughness - finish.wet.coveredRoughness) < 1e-6,
    { low: finish.low, restored: finish.restored, wet: finish.wet.coveredRoughness });

  // --- 4. the step wetness follows the spot ------------------------------------
  const steps = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { coveredFloorWetness, groundWetness } = await import('./src/raincover.js');
    const { surfaceWetness } = await import('./src/wetness.js');
    const { wetFootstep } = await import('./src/wetstep.js');
    const { FOOTSTEP_SURFACES } = await import('./src/audio.js');
    a.setClock(75);
    a.player.placeAt(10, -21, 0, 0);
    const under = { wetness: a.audio.wetStep.wetness(), shift: a.audio.wetStep.shift('plaza'),
      want: coveredFloorWetness(75), wantShift: wetFootstep(FOOTSTEP_SURFACES.plaza, coveredFloorWetness(75)) };
    a.player.placeAt(0, 13, 0, 0);
    const open = { wetness: a.audio.wetStep.wetness(), want: surfaceWetness(75),
      shift: a.audio.wetStep.shift('plaza'),
      wantShift: wetFootstep(FOOTSTEP_SURFACES.plaza, surfaceWetness(75)) };
    a.player.placeAt(10, -17.8, 0, 0);
    const approach = { wetness: a.audio.wetStep.wetness(), want: groundWetness(75, 10, -17.8) };
    return { under, open, approach };
  });
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  check('api.audio.wetStep.wetness() reports the covered damp under the canopy and the open wetness on the plaza',
    close(steps.under.wetness, steps.under.want) && close(steps.open.wetness, steps.open.want) &&
      steps.under.wetness < steps.open.wetness && close(steps.approach.wetness, steps.approach.want),
    steps);
  check('the default step shift follows the covered wetness under the canopy',
    close(steps.under.shift.wet, steps.under.wetness) && steps.under.shift.wet > 0 &&
      close(steps.under.shift.cutoff, steps.under.wantShift.cutoff) &&
      steps.under.shift.cutoff < steps.open.shift.cutoff,
    { underShift: steps.under.shift, underWetness: steps.under.wetness, openShift: steps.open.shift });

  // --- 5. a real walk under the canopy schedules damp steps -------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.setClock(75);
    if (a.player && typeof a.player.placeAt === 'function') a.player.placeAt(10, -23.9, Math.PI, 0);
    a.player.frozen = false;
    a.player.enabled = true;
    a.quality.setAdaptive(false);
    a.quality.set('low');
    a.audio.clearStepLog();
  });
  await page.setViewport({ width: 480, height: 320 });
  const walked = await pollUntil(async () => {
    await page.evaluate(() => window.amazingAdventure.player.setMoveInput(1, 0));
    const log = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const l = a.audio.stepLog();
      const e = l.entries.length ? l.entries[l.entries.length - 1] : null;
      return { count: l.count, last: e, pos: { x: a.player.position.x, z: a.player.position.z }, clock: a.getClock().seconds };
    });
    return log;
  }, (v) => v.count >= 2, 30000, 100);
  await page.evaluate(() => window.amazingAdventure.player.setMoveInput(0, 0));
  await page.setViewport({ width: 1280, height: 800 });
  const laneSteps = walked.value;
  const openNow = surfaceWetness(laneSteps.clock ?? 75);
  check('a real walk under the canopy schedules lane steps recorded as damp, not soaked',
    walked.ok && laneSteps.last && laneSteps.last.surface === 'lane' &&
      Number.isFinite(laneSteps.last.wetness) && laneSteps.last.wetness > 0.05 &&
      laneSteps.last.wetness < openNow &&
      laneSteps.pos.z < -18.4 && laneSteps.pos.z > -24.4,
    { laneSteps, openNow });

  // --- 6. screenshot and page errors ------------------------------------------
  const shot = resolve(pwDir, 'round256-covered-floor.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round256-covered-floor.png', bytes });
  check('no page errors', pageErrors.length === 0, { pageErrors });
} catch (e) {
  lines.push(`FAIL exception ${JSON.stringify({ message: String(e?.message ?? e) })}`);
} finally {
  try { await page?.close(); } catch { /* closing is best-effort */ }
  try { await close(); } catch { /* closing is best-effort */ }
  try { await server.stop(); } catch { /* closing is best-effort */ }
}

const failed = lines.filter((l) => l.startsWith('FAIL')).length;
for (const line of lines) console.log(line);
console.log(`${lines.length - failed}/${lines.length} PASS`);
process.exitCode = failed ? 1 : 0;
