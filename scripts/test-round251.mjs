// Round 251 browser check: the market lane gets the visible canopy its rain
// bed and HUD pill already claim. Boots the real game and checks:
//   1. the canopy group exists with two pitched decks and a ridge beam, named
//      so later rounds find them;
//   2. the decks sit in the same plane frame the shingles read: a ray cast up
//      from inside the lane hits a deck, while the gate approach and the far
//      dark end (the lamp post) stay open sky;
//   3. the eave (lowest deck point) clears the tallest bunting dip and stays
//      under the 3 m wall tops, and the ridge beam flushes with the decks;
//   4. the same meshes are present on the low tier (static meshes, one draw
//      each, no per-frame loop);
//   5. the pure module in the page agrees (laneCeilingClear().ok);
//   6. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round251.mjs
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

  // --- 1. the canopy exists and is named ---------------------------------------
  const named = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const group = api.scene.getObjectByName('lane-canopy');
    const west = api.scene.getObjectByName('lane-canopy-deck-west');
    const east = api.scene.getObjectByName('lane-canopy-deck-east');
    const ridge = api.scene.getObjectByName('lane-canopy-ridge');
    return {
      group: !!group,
      west: !!west, east: !!east, ridge: !!ridge,
      children: group ? group.children.length : 0
    };
  });
  check('the lane canopy exists with two decks and a ridge beam',
    named.group && named.west && named.east && named.ridge && named.children === 3, named);

  // --- 2. rays from inside the lane hit the roof; the ends stay open -----------
  const rays = await page.evaluate(async () => {
    const THREE = await import('three');
    const api = window.amazingAdventure;
    const group = api.scene.getObjectByName('lane-canopy');
    const rc = new THREE.Raycaster();
    const up = new THREE.Vector3(0, 1, 0);
    const down = new THREE.Vector3(0, -1, 0);
    const castUp = (x, z) => {
      rc.set(new THREE.Vector3(x, 1.5, z), up);
      const hits = rc.intersectObject(group, true);
      return hits.length ? { y: Number(hits[0].point.y.toFixed(3)), name: hits[0].object.name } : null;
    };
    // Walk across the covered stretch at several x: all should be under a deck.
    const covered = [];
    for (const x of [7, 9, 10, 11, 13]) covered.push({ x, z: -21, hit: castUp(x, -21) });
    // The gate approach (z -17.8) and the far end (z -25.5, the post) are open.
    const gate = castUp(10, -17.8);
    const far = castUp(10, -25.5);
    return { covered, gate, far };
  });
  check('the roof covers the lane walkway',
    rays.covered.every((c) => c.hit && c.hit.y > 2.8), rays.covered);
  check('the gate approach and the far dark end stay open sky',
    rays.gate === null && rays.far === null, { gate: rays.gate, far: rays.far });

  // --- 3. the eave clears the bunting and stays under the wall tops ------------
  const bounds = await page.evaluate(async () => {
    const THREE = await import('three');
    const api = window.amazingAdventure;
    const mod = await import('./src/laneceiling.js');
    const areas = await import('./src/areas.js');
    const group = api.scene.getObjectByName('lane-canopy');
    // The world-space vertical extent of both decks.
    const box = new THREE.Box3().setFromObject(group);
    const tallestDip = Math.max(...areas.LANE_BUNTING.map((s) => s.y - s.sag));
    return {
      minY: Number(box.min.y.toFixed(3)),
      maxY: Number(box.max.y.toFixed(3)),
      tallestDip,
      clear: mod.laneCeilingClear(),
      eave: Number(mod.laneEaveHeight().toFixed(3))
    };
  });
  check('the canopy clears the bunting dips and sits under the wall tops',
    bounds.clear.ok === true && bounds.minY >= bounds.tallestDip + 0.29 &&
      bounds.minY <= 3.0 + 1e-6 && bounds.minY <= bounds.eave + 1e-6,
    bounds);

  // --- 4. the low tier keeps the static canopy --------------------------------
  const tier = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.quality.set('low');
    const low = ['lane-canopy-deck-west', 'lane-canopy-deck-east', 'lane-canopy-ridge']
      .every((n) => !!api.scene.getObjectByName(n)?.visible);
    api.quality.set('full');
    const full = ['lane-canopy-deck-west', 'lane-canopy-deck-east', 'lane-canopy-ridge']
      .every((n) => !!api.scene.getObjectByName(n)?.visible);
    return { low, full };
  });
  check('the canopy stays visible on the low tier', tier.low && tier.full, tier);

  // --- 5. the shingle pass includes the canopy planes --------------------------
  const shingles = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { shingleSpawns } = await import('./src/shingles.js');
    const { laneCeilingPlanes } = await import('./src/laneceiling.js');
    // The four planes the shingle field carried before round 251, restated
    // here so the check proves the canopy added its own courses rather than
    // just that some shingles exist.
    const plazaPlanes = [
      { x: -10.5, z: -7.467059, y: 3.861765, width: 8, depth: 3.132353, yaw: 0, pitch: 0.533333 },
      { x: -10.5, z: -10.532941, y: 3.861765, width: 8, depth: 3.132353, yaw: Math.PI, pitch: 0.533333 },
      { x: 11, z: -3.1, y: 0.94, width: 4.3, depth: 1, yaw: 0, pitch: 0.2, trim: false },
      { x: -11, z: 5.925, y: 0.846, width: 3.225, depth: 0.75, yaw: 0, pitch: 0.24, trim: false }
    ];
    const before = shingleSpawns({ planes: plazaPlanes }).length;
    const withCanopy = shingleSpawns({ planes: plazaPlanes.concat(laneCeilingPlanes()) }).length;
    const mesh = api.scene.getObjectByName('roof-shingles');
    return { count: mesh ? mesh.count : 0, before, withCanopy };
  });
  check('the roof shingle field includes the canopy courses',
    shingles.withCanopy > shingles.before && shingles.count === shingles.withCanopy, shingles);

  // --- 6. screenshot (byte size only) and page errors --------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -20, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round251-lane-canopy.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round251-lane-canopy.png', bytes });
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
