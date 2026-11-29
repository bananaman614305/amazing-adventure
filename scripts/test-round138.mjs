// Round 138 browser checks: the contact-shadow decals (prop feet) must lie flat
// on the ground after the quaternion composition fix (yaw·flat, not flat·yaw).
// Runs the real page in headless Chrome and reads back scene truth: the mesh
// exists, every decal's normal is vertical (not standing on edge), and the aim
// still moves with the sun. Run: node scripts/test-round138.mjs
import { resolve } from 'node:path';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') lines.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => lines.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await new Promise((r) => setTimeout(r, 600));
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  const check = (name, ok, detail) => {
    lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
  };

  const api = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const e = a.environment;
    const byName = (name) => { let found = null; a.scene.traverse((o) => { if (o.name === name) found = o; }); return found; };
    const mesh = byName('contact-shadows');
    // The band's authored shape comes from the pure module, imported here so
    // the check compares the live band against a stable table rather than
    // against a hard-coded number that can drift from src/wallshadows.js.
    return import('../src/wallshadows.js').then((mod) => ({
      hasMesh: !!mesh && !!mesh.isInstancedMesh,
      count: mesh ? mesh.count : 0,
      envCount: e && e.contactCount !== undefined ? e.contactCount : null,
      visible: mesh ? Boolean(mesh.visible) : null,
      tier: a.quality.tier,
      squashMin: mod.WALL_SHADOW_MIN_SQUASH,
      squashMax: mod.WALL_SHADOW_MAX_SQUASH,
      wallCount: mod.wallShadowDecals(mod.wallShadowRuns()).length
    }));
  });
  check('contact-shadows mesh present on full tier', api.hasMesh && api.count > 0 && api.visible === true, api);

  // Every decal must lie flat: its normal is the third basis column of the
  // instance matrix (elements 8..10, the one whose y is the up axis). With the
  // yaw·flat composition that column is (0, 1, 0). Before the fix (flat·yaw)
  // the third column was (sin a, cos a, 0), i.e. horizontal, so the decal
  // stood on edge and its y was near 0.
  const flatness = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const mesh = a.scene.getObjectByName('contact-shadows');
    const raw = mesh.instanceMatrix.array;
    let flat = 0; let edge = 0; const samples = [];
    for (let i = 0; i < mesh.count; i += 1) {
      const o = i * 16;
      const ny = raw[o + 9];
      const s = Math.hypot(raw[o + 8], raw[o + 9], raw[o + 10]);
      const nny = s > 0 ? ny / s : 0;
      if (Math.abs(nny) > 0.99) flat += 1; else { edge += 1; if (samples.length < 3) samples.push({ i, nny: Math.round(nny * 1000) / 1000 }); }
    }
    return { total: mesh.count, flat, edge, samples };
  });
  check('every contact decal lies flat on the ground', flatness.flat === flatness.total && flatness.edge === 0, flatness);

  // Check A — contact decals stretch along the light line: at day (clock 10)
  // the major axis (column 1, the full-radius axis) must be collinear with the
  // sun's horizontal bearing. The test is sign-agnostic on purpose: an ellipse
  // is symmetric under a half turn, and with yaw·flat the column lands on
  // (sin yaw, 0, cos yaw) = toward the sun, while the pure module's yaw is
  // documented as the away-from-sun bearing. What must hold is alignment.
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await new Promise((r) => setTimeout(r, 120));
  const contactStretch = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const mesh = a.scene.getObjectByName('contact-shadows');
    // The yaw comes from the authored PHASE_LOOKS day sun [16, 22, 10], not
    // from the live light (which is offset by shadowCentre). Derive the
    // expected bearing from that same authored point so the comparison is
    // apples-to-apples.
    const sx = 16; const sz = 10;
    const slen = Math.hypot(sx, sz);
    const ax = slen > 0 ? -sx / slen : 0;
    const az = slen > 0 ? -sz / slen : 0;
    const raw = mesh.instanceMatrix.array;
    let minDot = 1;
    let bad = 0;
    const samples = [];
    const total = mesh ? mesh.count : 0;
    for (let i = 0; i < total; i += 1) {
      const o = i * 16;
      const cx = raw[o + 4];
      const cy = raw[o + 5];
      const cz = raw[o + 6];
      let dot = -1;
      if (Number.isFinite(cx) && Number.isFinite(cy) && Number.isFinite(cz)) {
        const l = Math.hypot(cx, cz);
        if (l > 0) {
          dot = (cx / l) * ax + (cz / l) * az;
        } else {
          bad += 1;
        }
      } else {
        bad += 1;
      }
      const aligned = Math.abs(dot);
      if (aligned < minDot) minDot = aligned;
      if (aligned <= 0.99 && samples.length < 3) samples.push({ i, dot: Math.round(aligned * 1000) / 1000 });
    }
    return { total, count: total, minDot: total > 0 ? minDot : 0, bad, samples, ax, az };
  });
  check('contact decals stretch along the sun line', contactStretch.total > 0 && contactStretch.bad === 0 && contactStretch.minDot > 0.99, contactStretch);

  // Check B — wall band is flat with its squash in the ground plane: the
  // normal (column 2) must be vertical, and the squash must land on an in-plane
  // axis (column 0), not on the normal (the old bug scaled local Z, which
  // yaw·flat puts on world up, so it was a no-op and every decal kept its
  // authored width). Assert the ratio |col0|/|col1| sits inside the pure
  // module's squash range [0.4, 1.0] and that the normal has unit length.
  const beforeB = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.set) a.quality.set('full');
  });
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await new Promise((r) => setTimeout(r, 120));
  const wallSquash = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const mesh = a.scene.getObjectByName('border-wall-shadow-band');
    const raw = mesh.instanceMatrix.array;
    let minRatio = Infinity;
    let maxRatio = -Infinity;
    let flat = 0;
    let bad = 0;
    const samples = [];
    const total = mesh ? mesh.count : 0;
    for (let i = 0; i < total; i += 1) {
      const o = i * 16;
      const lx = Math.hypot(raw[o], raw[o + 1], raw[o + 2]);
      const ly = Math.hypot(raw[o + 4], raw[o + 5], raw[o + 6]);
      const lz = Math.hypot(raw[o + 8], raw[o + 9], raw[o + 10]);
      const ratio = ly > 0 ? lx / ly : NaN;
      if (Number.isFinite(ratio)) {
        if (ratio < minRatio) minRatio = ratio;
        if (ratio > maxRatio) maxRatio = ratio;
      } else {
        bad += 1;
      }
      if (lz > 0 && Math.abs(raw[o + 9] / lz) > 0.99) flat += 1;
      if ((!Number.isFinite(ratio) || ratio < 0.39 || ratio > 1.01 || Math.abs(raw[o + 9] / lz) <= 0.99) && samples.length < 3) {
        samples.push({ i, lx: Math.round(lx * 1000) / 1000, ly: Math.round(ly * 1000) / 1000, lz: Math.round(lz * 1000) / 1000, ratio: Math.round(ratio * 1000) / 1000 });
      }
    }
    return { total, flat, minRatio: total > 0 ? minRatio : 0, maxRatio: total > 0 ? maxRatio : 0, bad, samples };
  });
  await page.evaluate((b) => {
    window.amazingAdventure.quality.set(b.tier);
    window.amazingAdventure.quality.setAdaptive(b.adaptive);
  }, beforeB);
  check('wall band is flat with its squash in the ground plane',
    wallSquash.total > 0 && wallSquash.total === api.wallCount &&
    wallSquash.bad === 0 && wallSquash.flat === wallSquash.total &&
    wallSquash.minRatio >= api.squashMin - 0.01 && wallSquash.maxRatio <= api.squashMax + 0.01, wallSquash);

  // Aim must still move with the sun: sample the extracted yaw (column 2) at
  // day and dusk clocks and confirm they differ.
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await new Promise((r) => setTimeout(r, 120));
  const yawDay = await page.evaluate(() => {
    const mesh = window.amazingAdventure.scene.getObjectByName('contact-shadows');
    const raw = mesh.instanceMatrix.array;
    // Long axis (local +x) points away from the light: (cos yaw, 0, -sin yaw).
    return Math.atan2(-raw[2], raw[0]);
  });
  await page.evaluate(() => window.amazingAdventure.setClock(80));
  await new Promise((r) => setTimeout(r, 120));
  const yawDusk = await page.evaluate(() => {
    const mesh = window.amazingAdventure.scene.getObjectByName('contact-shadows');
    const raw = mesh.instanceMatrix.array;
    return Math.atan2(-raw[2], raw[0]);
  });
  const aimMoves = Number.isFinite(yawDay) && Number.isFinite(yawDusk) && Math.abs(yawDay - yawDusk) > 0.05;
  check('contact aim still moves with the sun', aimMoves, { yawDay, yawDusk });

  // Low tier drops the decals; restore afterwards.
  const before = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  const tierFlip = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const mesh = api.scene.getObjectByName('contact-shadows');
    const read = () => ({ visible: Boolean(mesh && mesh.visible), tier: api.quality.tier, envOn: api.environment.contactShadowsOn });
    api.quality.set('low');
    const low = read();
    api.quality.set('full');
    const full = read();
    return { low, full };
  });
  await page.evaluate((b) => {
    window.amazingAdventure.quality.set(b.tier);
    window.amazingAdventure.quality.setAdaptive(b.adaptive);
  }, before);
  check('low tier drops contact decals and full restores', tierFlip.low.visible === false && tierFlip.full.visible === true, tierFlip);

  await page.evaluate(() => window.amazingAdventure.setClock(80));
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: resolve(outDir, 'round138-dusk.png') });
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
}

for (const l of lines) console.log(l);
if (runError) { console.error(runError); process.exit(1); }
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);