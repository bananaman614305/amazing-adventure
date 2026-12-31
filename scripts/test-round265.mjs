// Round 265 browser check: puddles in the lane's open ends.
// The puddle field sampled only the plaza square, so the market lane's two
// open-sky ends (gate approach z -18.4..-17.5, far dark end z -26..-24.4) had
// no standing water and the describe key never named any in the lane.
// puddles.js gains puddleLaneStrips/puddleLaneSpawns, world.js appends them to
// the same 'meadow-puddles' field, and puddleannounce takes the player's spot.
// Checks: 1. pure rule in-page; 2. the lane instances of 'meadow-puddles' sit
// at y 0.032 in the open strips, puddleCount/puddlesLane agree; 3. visible at
// clock 138 full, hidden at 114 (dry); 4. describe at the lane gate approach
// at a wet clock says 'Rainwater', under the canopy it does not; 5. screenshot
// bytes only, 6. no page errors.
// Run: node scripts/test-round265.mjs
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
    const pud = await import('./src/puddles.js');
    const pa = await import('./src/puddleannounce.js');
    const { rainCoveredPoint } = await import('./src/raincover.js');
    const strips = pud.puddleLaneStrips();
    const spawns = pud.puddleLaneSpawns();
    const again = pud.puddleLaneSpawns();
    const bad = [];
    for (const p of spawns) {
      if (rainCoveredPoint(p.x, p.z)) bad.push({ covered: [p.x, p.z] });
      const inside = strips.some((s) => p.x - p.radius >= s.minX && p.x + p.radius <= s.maxX && p.z - p.radius >= s.minZ && p.z + p.radius <= s.maxZ);
      if (!inside) bad.push({ outside: p });
    }
    const wet = pa.puddleSentence(75, 'lane', { x: 10, z: -17.8 }) === pa.PUDDLE_STANDING
      && pa.puddleSentence(75, 'lane', { x: 10, z: -25.2 }) === pa.PUDDLE_STANDING
      && pa.puddleSentence(75, 'lane', { x: 10, z: -21 }) === ''
      && pa.puddleSentence(75, 'lane') === ''
      && pa.puddleSentence(0, 'lane', { x: 10, z: -17.8 }) === ''
      && pa.puddleSentence(75, 'plaza') === pa.PUDDLE_STANDING;
    return { count: pud.PUDDLE_LANE_COUNT, spawns: spawns.length, strips: strips.length,
      plaza: pud.puddleSpawns().length, deterministic: JSON.stringify(spawns) === JSON.stringify(again),
      wet, bad: bad.slice(0, 5) };
  });
  check('the pure rule: lane puddles lie wholly in the two open strips and the sentence follows the spot',
    rule.count === 8 && rule.spawns === 8 && rule.strips === 2 && rule.plaza === 18
    && rule.deterministic && rule.wet && rule.bad.length === 0, rule);

  // --- 2. the mesh ---------------------------------------------------------------
  const mesh = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const pud = await import('./src/puddles.js');
    const strips = pud.puddleLaneStrips();
    const m = api.scene.getObjectByName('meadow-puddles');
    if (!m) return { missing: true };
    const laneN = api.environment.puddlesLane;
    const raw = m.instanceMatrix.array;
    const bad = [];
    let minY = Infinity; let maxY = -Infinity;
    for (let i = m.count - laneN; i < m.count; i += 1) {
      const o = i * 16;
      const x = raw[o + 12]; const y = raw[o + 13]; const z = raw[o + 14];
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      const inStrip = strips.some((s) => z >= s.minZ && z <= s.maxZ) && x > 6 && x < 14;
      if (!inStrip) bad.push({ i, x, z });
    }
    return { count: m.count, puddleCount: api.environment.puddleCount, laneN, minY, maxY, bad: bad.slice(0, 5) };
  });
  check('the lane puddles are appended to meadow-puddles at y 0.032 inside the open strips',
    !mesh.missing && mesh.laneN === 8 && mesh.puddleCount === mesh.count
    && Math.abs(mesh.minY - 0.032) < 1e-3 && Math.abs(mesh.maxY - 0.032) < 1e-3 && mesh.bad.length === 0, mesh);

  // --- 3. visibility follows the shower --------------------------------------------
  const gates = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const startTier = api.quality.tier; const startAdaptive = api.quality.adaptive; const startClock = api.getClock();
    api.quality.setAdaptive(false); api.quality.set('full');
    const m = api.scene.getObjectByName('meadow-puddles');
    api.setClock(138); const wet = m.visible;
    api.setClock(114); const dry = m.visible;
    api.setClock(138);
    api.quality.set(startTier); if (startAdaptive) api.quality.setAdaptive(true);
    api.setClock(startClock.seconds);
    return { wet, dry };
  });
  check('the puddle field is visible in the shower on full tier and hidden when dry', gates.wet === true && gates.dry === false, gates);

  // --- 4. describe follows the spot ------------------------------------------------
  const spoken = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const startClock = api.getClock();
    api.setClock(75);
    api.player.placeAt(10, -17.8, 0, 0);
    const gate = api.describe();
    api.player.placeAt(10, -21, 0, 0);
    const roof = api.describe();
    api.setClock(startClock.seconds);
    return { gate: gate.includes('Rainwater'), roof: roof.includes('Rainwater') };
  });
  check('describe names the lane water at the gate approach and not under the canopy',
    spoken.gate === true && spoken.roof === false, spoken);

  // --- 5/6. screenshot (byte size only) and page errors ---------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(10, -17.8, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round265-lane-puddles.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round265-lane-puddles.png', bytes });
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
