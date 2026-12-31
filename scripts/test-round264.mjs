// Round 264 browser check: rain splash rings reach the lane's open ends.
// The plaza splash field samples only the [-17, 17] square, so the two
// open-sky strips at the lane's ends (gate approach z -18.4..-17.5, far dark
// end z -26..-24.4) got no impact rings while the plaza did. splash.js now has
// splashLaneStrips/splashLaneSpawns and world.js a second instanced field
// 'rain-splash-lane'. Boots the real game and checks:
//   1. the pure rule: splashLaneSpawns() returns SPLASH_LANE_COUNT sites, all
//      in the lane x span and one of the two open strips, none under the
//      canopy (rainCoveredPoint false), finite fields, deterministic, and the
//      plaza splashSpawns() is still 28 sites;
//   2. mesh 'rain-splash-lane' exists with count SPLASH_LANE_COUNT * 2 and
//      material 'RainSplash'; every instance sits at x in 6..14, z in an open
//      strip, y = 0.026 (LANE_SURFACE_Y 0.02 + lift 0.006); the plaza mesh
//      still has count 56;
//   3. the lane mesh is visible at clock 138 on full tier, hidden at clock 114
//      (dry) and on low tier, restored at full;
//   4. updateSplashes(0.5) moves the lane mesh's instance matrices (rings
//      animate);
//   5. a screenshot is saved (byte size only), and 6. no page errors.
// Run: node scripts/test-round264.mjs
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
let page = null;

try {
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
  await sleep(400);

  // --- 1. the pure rule ----------------------------------------------------------
  const rule = await page.evaluate(async () => {
    const splash = await import('./src/splash.js');
    const { rainCoveredPoint } = await import('./src/raincover.js');
    const { LANE } = await import('./src/areas.js');
    const strips = splash.splashLaneStrips();
    const spawns = splash.splashLaneSpawns();
    const again = splash.splashLaneSpawns();
    const inStrip = (z) => strips.some((r) => z >= r.minZ && z <= r.maxZ);
    const bad = [];
    for (const s of spawns) {
      for (const key of ['x', 'z', 'phase', 'speed', 'size']) {
        if (!Number.isFinite(s[key])) bad.push({ key, value: s[key] });
      }
      if (s.x < LANE.minX || s.x > LANE.maxX) bad.push({ x: s.x });
      if (!inStrip(s.z)) bad.push({ z: s.z });
      if (rainCoveredPoint(s.x, s.z)) bad.push({ covered: [s.x, s.z] });
    }
    return {
      count: splash.SPLASH_LANE_COUNT,
      spawns: spawns.length,
      strips: strips.length,
      plaza: splash.splashSpawns().length,
      deterministic: JSON.stringify(spawns) === JSON.stringify(again),
      bad: bad.slice(0, 5)
    };
  });
  check('the pure rule: lane sites lie only in the two open strips, never under the canopy',
    rule.count === 10 && rule.spawns === 10 && rule.strips === 2 && rule.plaza === 28
    && rule.deterministic && rule.bad.length === 0, rule);

  // --- 2. the lane mesh ----------------------------------------------------------
  const mesh = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const splash = await import('./src/splash.js');
    const { LANE } = await import('./src/areas.js');
    const strips = splash.splashLaneStrips();
    const lane = api.scene.getObjectByName('rain-splash-lane');
    const plaza = api.scene.getObjectByName('rain-splash');
    if (!lane || !plaza) return { missingLane: !lane, missingPlaza: !plaza };
    const raw = lane.instanceMatrix.array;
    let minY = Infinity; let maxY = -Infinity; const bad = [];
    for (let i = 0; i < lane.count; i += 1) {
      const o = i * 16;
      const x = raw[o + 12]; const y = raw[o + 13]; const z = raw[o + 14];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const inStrip = strips.some((r) => z >= r.minZ && z <= r.maxZ);
      if (x < LANE.minX || x > LANE.maxX || !inStrip) bad.push({ i, x, z });
    }
    return {
      laneCount: lane.count, plazaCount: plaza.count,
      materialName: lane.material ? lane.material.name : null,
      minY, maxY, bad: bad.slice(0, 5)
    };
  });
  check('the lane splash mesh exists with the expected instances and positions',
    !mesh.missingLane && !mesh.missingPlaza
    && mesh.laneCount === rule.spawns * 2 && mesh.plazaCount === 56
    && mesh.materialName === 'RainSplash'
    && Math.abs(mesh.minY - 0.026) < 1e-6 && Math.abs(mesh.maxY - 0.026) < 1e-6
    && mesh.bad.length === 0, mesh);

  // --- 3. visibility follows the shower and the tier ------------------------------
  const gates = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const startTier = api.quality.tier;
    const startAdaptive = api.quality.adaptive;
    const startClock = api.getClock();
    api.quality.setAdaptive(false);
    api.quality.set('full');
    const lane = api.scene.getObjectByName('rain-splash-lane');
    const plaza = api.scene.getObjectByName('rain-splash');
    api.setClock(138);
    const wet = { lane: lane.visible, plaza: plaza.visible };
    api.setClock(114);
    const dry = { lane: lane.visible, plaza: plaza.visible };
    api.setClock(138);
    api.quality.set('low');
    const low = { lane: lane.visible, plaza: plaza.visible };
    api.quality.set('full');
    const restored = { lane: lane.visible, plaza: plaza.visible };
    api.quality.set(startTier);
    if (startAdaptive) api.quality.setAdaptive(true);
    api.setClock(startClock.seconds);
    return { wet, dry, low, restored };
  });
  check('the lane splash mesh is visible in the shower on full tier and hidden when dry or low',
    gates.wet.lane === true && gates.wet.plaza === true
    && gates.dry.lane === false && gates.dry.plaza === false
    && gates.low.lane === false && gates.low.plaza === false
    && gates.restored.lane === true && gates.restored.plaza === true, gates);

  // --- 4. rings animate ------------------------------------------------------------
  const moved = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.quality.setAdaptive(false);
    api.quality.set('full');
    api.setClock(138);
    const lane = api.scene.getObjectByName('rain-splash-lane');
    const env = api.environment;
    const before = Float32Array.from(lane.instanceMatrix.array);
    if (env.updateSplashes) env.updateSplashes(0.5);
    let changed = 0;
    for (let k = 0; k < lane.instanceMatrix.array.length; k += 1) {
      if (Math.abs(lane.instanceMatrix.array[k] - before[k]) > 1e-9) changed += 1;
    }
    return { changed, total: lane.instanceMatrix.array.length };
  });
  check('updateSplashes expands and fades the lane rings', moved.changed > 0, moved);

  // --- 5/6. screenshot (byte size only) and page errors ---------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -18.2, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round264-lane-splash.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round264-lane-splash.png', bytes });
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
