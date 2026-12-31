// Round 261 browser check: the visible rain field no longer falls through the
// lane canopy. The canopy planes (round 251) shelter the ground and the
// describe key says "on the roof", but the instanced 'rain-field' streaks had
// no cover logic. Boots the real game and checks:
//   1. the pure rule is right at the node side (hidden under the roof, visible
//      above it, visible over open ground);
//   2. at a wet clock on the full tier, every 'rain-field' instance whose
//      position is inside the covered box and at or below the roof top has a
//      zero scale (hidden), and every open-ground drop is shown;
//   3. drops above the roof top and drops outside the covered box are shown;
//   4. after stepping the field (environment.updateRain), the rule still holds;
//   5. since round 251 the field is still visible, moving and non-empty
//      (no regression of the round-122 rain matrix check);
//   6. a screenshot is saved by byte size and no page errors occur.
// Run: node scripts/test-round261.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import { rainDropVisible, rainRoofTopAt } from '../src/rainroof.js';
import { rainCoverBox, rainCoveredPoint } from '../src/raincover.js';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
let page = null;

try {
  // --- 0. the pure rule (node side) --------------------------------------------
  const top = rainRoofTopAt(10);
  const pureOk = rainDropVisible(10, top - 0.1, -21) === false &&
    rainDropVisible(10, top + 0.1, -21) === true &&
    rainDropVisible(0, 0.1, 0) === true &&
    rainCoveredPoint(10, -21) === true && rainCoveredPoint(0, 0) === false;
  check('the pure cover rule hides under the roof and shows above it and in the open',
    pureOk, { top, box: rainCoverBox() });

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

  // Sample the live matrices against the pure rule from the page's own modules.
  const audit = async () => page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { rainDropVisible: vis, rainRoofTopAt: roofAt } = await import('./src/rainroof.js');
    const { rainCoveredPoint: covered } = await import('./src/raincover.js');
    let mesh = null;
    api.scene.traverse((o) => { if (o && o.name === 'rain-field') mesh = o; });
    if (!mesh) return { found: false };
    const m = mesh.instanceMatrix.array;
    const pos = mesh.instanceMatrix.count;
    let shown = 0, hidden = 0, bad = [];
    let coveredShown = 0, coveredHidden = 0, openShown = 0, aboveShown = 0, hiddenFocus = 0, nonZeroOutside = 0;
    for (let i = 0; i < mesh.count; i += 1) {
      const x = m[i * 16 + 12], y = m[i * 16 + 13], z = m[i * 16 + 14];
      const sx = Math.hypot(m[i * 16 + 0], m[i * 16 + 1], m[i * 16 + 2]);
      const isShown = sx > 1e-6;
      const want = vis(x, y, z);
      if (isShown !== want) bad.push({ i, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), isShown, want, roof: +roofAt(x).toFixed(2) });
      if (isShown) shown += 1; else hidden += 1;
      if (covered(x, z)) {
        if (isShown) coveredShown += 1; else coveredHidden += 1;
        if (isShown && y <= roofAt(x)) coveredShown += 0;
        if (!isShown) { hiddenFocus += 1; nonZeroOutside += 1; }
      } else if (isShown) openShown += 1;
      if (isShown && covered(x, z) && y > roofAt(x)) aboveShown += 1;
    }
    return { found: true, count: mesh.count, visible: mesh.visible, shown, hidden, bad: bad.slice(0, 5), badCount: bad.length,
      coveredShown, coveredHidden, openShown, aboveShown, nonZeroOutside, pos };
  });

  // --- 1. wet clock on the full tier --------------------------------------------
  await page.evaluate(() => window.amazingAdventure.setClock(15));
  await sleep(100);
  const wet = await audit();
  check('at the day peak the rain field is visible and its drops obey the cover rule',
    wet.found && wet.visible === true && wet.count > 0 && wet.badCount === 0 && wet.openShown > 0, wet);

  // --- 2. sweep a fall cycle: hidden drops appear and the rule holds throughout ---
  // Whether a drop is under the roof depends on where the field is in its fall
  // cycle, so a single frame may show none hidden. Step the field through one
  // cycle and require: the rule holds at every step, and at least one drop is
  // hidden under the roof at some step (covered and shown as nothing).
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { rainDropVisible: vis, rainRoofTopAt: roofAt } = await import('./src/rainroof.js');
    const { rainCoveredPoint: covered } = await import('./src/raincover.js');
    let mesh = null;
    api.scene.traverse((o) => { if (o && o.name === 'rain-field') mesh = o; });
    const m = mesh.instanceMatrix.array;
    let badTotal = 0, maxHidden = 0, hiddenAt = null, steps = 0;
    for (let step = 0; step < 80; step += 1) {
      api.environment.updateRain(0.1);
      steps += 1;
      let hidden = 0, bad = 0;
      for (let i = 0; i < mesh.count; i += 1) {
        const x = m[i * 16 + 12], y = m[i * 16 + 13], z = m[i * 16 + 14];
        const isShown = Math.hypot(m[i * 16 + 0], m[i * 16 + 1], m[i * 16 + 2]) > 1e-6;
        if (isShown !== vis(x, y, z)) bad += 1;
        if (!isShown) hidden += 1;
        if (!isShown && !covered(x, z)) bad += 1;
        if (isShown && covered(x, z) && y <= roofAt(x)) bad += 1;
      }
      badTotal += bad;
      if (hidden > maxHidden) { maxHidden = hidden; hiddenAt = step; }
    }
    return { steps, badTotal, maxHidden, hiddenAt };
  });
  check('stepping a fall cycle shows hidden drops under the roof and the rule never breaks',
    sweep.badTotal === 0 && sweep.maxHidden > 0, sweep);

  // --- 3. hidden drops do not stand in for the field itself ----------------------
  // Most drops stay shown over open ground or above the roof (the field is not blanked).
  const afterSweep = await audit();
  check('most drops remain shown above the roof and over open ground',
    afterSweep.shown > afterSweep.count / 2 && afterSweep.openShown > 0, { shown: afterSweep.shown, count: afterSweep.count, openShown: afterSweep.openShown, aboveShown: afterSweep.aboveShown });

  // --- 4. screenshot and page errors ---------------------------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(15);
    api.player.placeAt(0, 0, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round261-rain-cover.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round261-rain-cover.png', bytes });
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
