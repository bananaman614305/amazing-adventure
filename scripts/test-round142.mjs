// Round 142 browser check: every instanced ground decal must lie flat on the
// paving. The flat·yaw vs yaw·flat bug class was fixed field by field in rounds
// 137-140; this check re-verifies all seven instanced decal fields in one
// repeatable run so a future composition regression is caught instead of
// noticed by eye. Run: node scripts/test-round142.mjs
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
  // Remember the boot quality state so the temporary pin can be undone exactly;
  // adaptive's default varies by host, so it must be observed, not assumed.
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });
  await page.evaluate(() => window.amazingAdventure.setClock(20));
  await new Promise((r) => setTimeout(r, 300));

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  // Flatness of one instanced decal field: column 2 of each instance matrix is
  // the disc's normal; it must point straight up (world +Y) for a ground decal.
  const auditField = async (meshName) => page.evaluate((name) => {
    const mesh = window.amazingAdventure.scene.getObjectByName(name);
    if (!mesh || !mesh.instanceMatrix) return { name, missing: true, total: 0, flat: 0, tilted: 0, samples: [] };
    const raw = mesh.instanceMatrix.array;
    let flat = 0; let tilted = 0; const samples = [];
    for (let i = 0; i < mesh.count; i += 1) {
      const o = i * 16;
      const nx = raw[o + 8], ny = raw[o + 9], nz = raw[o + 10];
      const l = Math.hypot(nx, ny, nz);
      const nny = l > 0 ? ny / l : 0;
      if (Math.abs(nny) > 0.99) flat += 1;
      else { tilted += 1; if (samples.length < 3) samples.push({ i, nny: Math.round(nny * 1000) / 1000 }); }
    }
    return { name, missing: false, total: mesh.count, flat, tilted, samples, visible: mesh.visible };
  }, meshName);

  const fields = [
    'window-spill', 'border-wall-shadow-band', 'contact-shadows',
    'courtyard-moss', 'meadow-puddles', 'ground-cloud-shadows', 'rain-splash'
  ];
  for (const f of fields) {
    const r = await auditField(f);
    check(`${f}: every instance lies flat`, !r.missing && r.total > 0 && r.flat === r.total && r.tilted === 0,
      { total: r.total, flat: r.flat, tilted: r.tilted, samples: r.samples, missing: r.missing });
  }

  // Squash-axis check for the three fields that squash their width: the squash
  // must land on local X (column 0), never on local Z (column 2, the normal),
  // otherwise it is a no-op. Contact and wall use a per-instance squash < 1;
  // spill uses no squash, so its two in-plane axes stay equal.
  const squashCheck = await page.evaluate(() => {
    const out = {};
    for (const name of ['contact-shadows', 'border-wall-shadow-band']) {
      const mesh = window.amazingAdventure.scene.getObjectByName(name);
      // A missing field is a structural failure, not an exception: report it so
      // the check can FAIL with evidence instead of aborting the whole run.
      if (!mesh || !mesh.instanceMatrix) {
        out[name] = { instances: 0, minRatio: null, maxRatio: null, missing: true };
        continue;
      }
      const raw = mesh.instanceMatrix.array;
      let minRatio = Infinity; let maxRatio = -Infinity; let n = 0;
      for (let i = 0; i < mesh.count; i += 1) {
        const o = i * 16;
        const lx = Math.hypot(raw[o + 0], raw[o + 1], raw[o + 2]);
        const ly = Math.hypot(raw[o + 4], raw[o + 5], raw[o + 6]);
        if (ly > 0) { const ratio = lx / ly; minRatio = Math.min(minRatio, ratio); maxRatio = Math.max(maxRatio, ratio); n += 1; }
      }
      out[name] = { instances: n, minRatio: Math.round(minRatio * 1000) / 1000, maxRatio: Math.round(maxRatio * 1000) / 1000 };
    }
    const spill = window.amazingAdventure.scene.getObjectByName('window-spill');
    if (!spill || !spill.instanceMatrix) {
      out['window-spill'] = { instances: 0, maxInPlaneDiff: null, missing: true };
      return out;
    }
    const raw = spill.instanceMatrix.array;
    let maxDiff = 0;
    for (let i = 0; i < spill.count; i += 1) {
      const o = i * 16;
      const lx = Math.hypot(raw[o + 0], raw[o + 1], raw[o + 2]);
      const ly = Math.hypot(raw[o + 4], raw[o + 5], raw[o + 6]);
      maxDiff = Math.max(maxDiff, Math.abs(lx - ly));
    }
    out['window-spill'] = { instances: spill.count, maxInPlaneDiff: Math.round(maxDiff * 1000) / 1000 };
    return out;
  });
  check('contact-shadows squash lands on local X (ratio < 1 somewhere)',
    !squashCheck['contact-shadows'].missing && squashCheck['contact-shadows'].minRatio < 0.999,
    squashCheck['contact-shadows']);
  check('border-wall-shadow-band squash lands on local X (ratio < 1 somewhere)',
    !squashCheck['border-wall-shadow-band'].missing && squashCheck['border-wall-shadow-band'].minRatio < 0.999,
    squashCheck['border-wall-shadow-band']);
  check('window-spill keeps equal in-plane axes (no squash)',
    !squashCheck['window-spill'].missing && squashCheck['window-spill'].maxInPlaneDiff < 0.001,
    squashCheck['window-spill']);

  await page.screenshot({ path: resolve(outDir, 'round142-decals.png') });

  // Put back the observed boot values instead of assuming adaptive was on; that
  // default varies by host and the temporary pin must not leak past this run.
  await page.evaluate((b) => {
    window.amazingAdventure.quality.set(b.tier);
    window.amazingAdventure.quality.setAdaptive(b.adaptive);
  }, originalQuality);
  const restoredQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  check('quality tier and adaptive flag restored',
    restoredQuality.tier === originalQuality.tier && restoredQuality.adaptive === originalQuality.adaptive,
    JSON.stringify({ originalQuality, restoredQuality }));
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
  await server.stop();
}
for (const l of lines) console.log(l);
if (runError) { console.error(runError); process.exit(1); }
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);
