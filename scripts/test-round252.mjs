// Round 252 browser check: the market lane's canopy gets its rainy-day read.
// Round 251 closed the lane's last claim gap with a visible roof; this is the
// roof's one honest duty made visible too -- when the shower comes, water
// runs to the eaves and falls. Boots the real game and checks:
//   1. the drip field exists as one named instanced mesh, 96 beads, both
//      eave lines covered;
//   2. a raining clock shows the drips and the beads actually fall (instance
//      matrices move between updateDrips calls);
//   3. a dry clock hides them;
//   4. every bead hangs under its gutter, inside its eave band, inside the
//      covered span;
//   5. the shipped keep-outs hold: no bead stands over a lantern strand or a
//      lane prop (the pure module's guarantee, restated in the page);
//   6. the density follows the shower's own intensity;
//   7. the low tier hides the field and full restores it (per-frame pass);
//   8. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round252.mjs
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

  // --- 1. the drip field exists and is named ----------------------------------
  const named = await page.evaluate(async () => {
    const { DROPS_COUNT, dropsGutterY, dropsEaveXs, dropsDefaultKeepOuts, dropsSpawns }
      = await import('./src/lanecanopydrops.js');
    const api = window.amazingAdventure;
    const mesh = api.scene.getObjectByName('lane-canopy-drips');
    return {
      mesh: !!mesh,
      count: mesh ? mesh.count : 0,
      envCount: api.environment.dripCount,
      expected: DROPS_COUNT,
      frustumCulled: mesh ? mesh.frustumCulled : null,
      materialName: mesh ? mesh.material.name : null,
      // The page can also confirm the two eave lines the module claims.
      gutters: dropsEaveXs(),
      gutterY: dropsGutterY(),
      keepOuts: dropsDefaultKeepOuts().length,
      spawns: dropsSpawns({ count: DROPS_COUNT, keepOuts: dropsDefaultKeepOuts() }).length
    };
  });
  check('the eave drip field exists, named, full count, unculled',
    named.mesh && named.count === named.expected && named.envCount === named.expected
      && named.frustumCulled === false && named.materialName === 'LaneCanopyDrips'
      && named.spawns === named.expected,
    named);

  // --- 2. a raining clock shows the drips and the beads fall ------------------
  const raining = await page.evaluate(async () => {
    const { dropsGutterY, dropsBead, DROPS_LIFE } = await import('./src/lanecanopydrops.js');
    const api = window.amazingAdventure;
    const mesh = api.scene.getObjectByName('lane-canopy-drips');
    api.setClock(138); // a night rain pulse: weatherSchedule(138).raining is true
    const visible = mesh.visible;
    const opacity = Number(mesh.material.opacity.toFixed(4));
    // The bead motion: read an instance matrix, advance the bead clock, read
    // it again. The instance matrix rows are column-major in a flat
    // Float32Array: entry 12/13/14 of each 16-float block are x/y/z.
    const arr = mesh.instanceMatrix.array;
    const readY = (i) => Number(arr[i * 16 + 13].toFixed(6));
    const before = [readY(0), readY(1)];
    api.environment.updateDrips(DROPS_LIFE / 2);
    api.environment.updateDrips(0.016);
    const after = [readY(0), readY(1)];
    const moved = (Math.abs(after[0] - before[0]) > 1e-4) || (Math.abs(after[1] - before[1]) > 1e-4);
    const gutter = dropsGutterY();
    return { visible, opacity, before, after, moved, gutter };
  });
  check('a raining clock shows the drips',
    raining.visible === true && raining.opacity > 0, raining);
  check('the beads fall between updates',
    raining.moved === true, { before: raining.before, after: raining.after });

  // --- 3. a dry clock hides the drips -----------------------------------------
  const dry = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const mesh = api.scene.getObjectByName('lane-canopy-drips');
    api.setClock(114); // dry: weatherSchedule(114).raining is false
    const hidden = !mesh.visible;
    const dripsOn = api.environment.dripsOn;
    return { hidden, dripsOn };
  });
  check('a dry clock hides the drips', dry.hidden && dry.dripsOn === false, dry);

  // --- 4. every bead hangs under its gutter, in its band, in the span ----------
  const placing = await page.evaluate(async () => {
    const { dropsGutterY, dropsEaveXs, DROPS_MAX_DEPTH, DROPS_COUNT, dropsDefaultKeepOuts, dropsSpawns }
      = await import('./src/lanecanopydrops.js');
    const api = window.amazingAdventure;
    const mesh = api.scene.getObjectByName('lane-canopy-drips');
    api.setClock(138); // raining again, so the field is placed and shown
    api.environment.updateDrips(0.05);
    const gutter = dropsGutterY();
    const [west, east] = dropsEaveXs();
    const eps = 1e-6;
    const sample = Math.min(mesh.count, 96);
    let worstY = 0;
    let worstBand = 0;
    let outOfSpan = 0;
    for (let i = 0; i < sample; i += 1) {
      const arr = mesh.instanceMatrix.array;
      const x = arr[i * 16 + 12];
      const y = arr[i * 16 + 13];
      const z = arr[i * 16 + 14];
      // Under the gutter but never more than the max depth below it.
      const dyTop = gutter - y;
      const dyBottom = y - (gutter - DROPS_MAX_DEPTH - 0.001);
      worstY = Math.max(worstY, -dyTop, -dyBottom);
      // In one of the two eave bands.
      const band = Math.min(Math.abs(x - west), Math.abs(x - east));
      worstBand = Math.max(worstBand, band - 0.28 - eps);
      // Inside the covered span the canopy actually covers.
      if (z < -24.4 - eps || z > -18.4 + eps) outOfSpan += 1;
    }
    return {
      gutter, sample,
      worstY: Number(worstY.toFixed(6)),
      worstBand: Number(worstBand.toFixed(6)),
      outOfSpan,
      spawnCount: dropsSpawns({ count: DROPS_COUNT, keepOuts: dropsDefaultKeepOuts() }).length
    };
  });
  check('every bead hangs under its gutter inside its eave band and the span',
    placing.worstY <= 1e-6 && placing.worstBand <= 1e-6 && placing.outOfSpan === 0,
    placing);

  // --- 5. the shipped keep-outs hold ------------------------------------------
  const kept = await page.evaluate(async () => {
    const { DROPS_COUNT, dropsDefaultKeepOuts, dropsSpawns } = await import('./src/lanecanopydrops.js');
    const keep = dropsDefaultKeepOuts();
    const spawns = dropsSpawns({ count: DROPS_COUNT, keepOuts: keep });
    let violations = 0;
    const worst = { x: 0, z: 0 };
    for (const s of spawns) {
      for (const k of keep) {
        const zHalf = Number.isFinite(k.zHalf) ? k.zHalf : k.half;
        const dz = Math.abs(s.z - k.z);
        const dx = Math.abs(s.x - k.x);
        if (dz < zHalf && dx < k.half) {
          violations += 1;
          worst.x = Math.max(worst.x, k.half - dx);
          worst.z = Math.max(worst.z, zHalf - dz);
        }
      }
    }
    return { spawns: spawns.length, keepOuts: keep.length, violations,
      worst: { x: Number(worst.x.toFixed(4)), z: Number(worst.z.toFixed(4)) } };
  });
  check('no bead stands over a lantern strand or a lane prop',
    kept.violations === 0, kept);

  // --- 6. the density follows the shower's own intensity ----------------------
  const density = await page.evaluate(async () => {
    const { dropsIntensity, dropsDensity, DROPS_MIN_INTENSITY, DROPS_COUNT }
      = await import('./src/lanecanopydrops.js');
    const api = window.amazingAdventure;
    const at138 = dropsIntensity(138);
    const shown = dropsDensity(at138, api.environment.dripCount);
    const at114 = dropsIntensity(114);
    const hidden = dropsDensity(at114, api.environment.dripCount);
    return {
      at138, shown, at114, hidden,
      raining: at138 >= DROPS_MIN_INTENSITY,
      dryBelow: at114 < DROPS_MIN_INTENSITY
    };
  });
  check('the density follows the shower and hides on the dry clock',
    density.raining && density.shown > 0 && density.dryBelow && density.hidden === 0,
    density);

  // --- 7. the low tier hides the field and full restores it -------------------
  const tier = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const mesh = api.scene.getObjectByName('lane-canopy-drips');
    api.setClock(138); // raining, so the full tier shows the field
    const fullShown = mesh.visible;
    api.quality.set('low');
    const lowHidden = !mesh.visible;
    api.quality.set('full');
    const backShown = mesh.visible;
    return { fullShown, lowHidden, backShown };
  });
  check('the drips drop on the low tier and return on full',
    tier.fullShown && tier.lowHidden && tier.backShown, tier);

  // --- 8. screenshot (byte size only) and page errors -------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(138);
    api.player.placeAt(10, -20, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round252-lane-canopy-drips.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round252-lane-canopy-drips.png', bytes });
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
