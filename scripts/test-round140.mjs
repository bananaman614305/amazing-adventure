// Round 140 browser check: window-spill pools must lie flat on the paving
// after the yaw·flat composition fix. Run: node scripts/test-round140.mjs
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
  await page.evaluate(() => window.amazingAdventure.setClock(120));
  await new Promise((r) => setTimeout(r, 200));

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  const flatness = await page.evaluate(() => {
    const mesh = window.amazingAdventure.scene.getObjectByName('window-spill');
    const raw = mesh.instanceMatrix.array;
    let flat = 0; let tilted = 0; const samples = [];
    for (let i = 0; i < mesh.count; i += 1) {
      const o = i * 16;
      const nx = raw[o + 8], ny = raw[o + 9], nz = raw[o + 10];
      const l = Math.hypot(nx, ny, nz);
      const nny = l > 0 ? ny / l : 0;
      if (Math.abs(nny) > 0.99) flat += 1; else { tilted += 1; if (samples.length < 3) samples.push({ i, nny: Math.round(nny * 1000) / 1000 }); }
    }
    return { total: mesh.count, flat, tilted, samples };
  });
  check('every spill pool lies flat on the paving', flatness.total > 0 && flatness.flat === flatness.total && flatness.tilted === 0, flatness);

  const visible = await page.evaluate(() => {
    const mesh = window.amazingAdventure.scene.getObjectByName('window-spill');
    return { visible: mesh.visible, count: mesh.count };
  });
  check('spill mesh present on full tier at night', visible.visible === true && visible.count > 0, visible);

  await page.screenshot({ path: resolve(outDir, 'round140-spill.png') });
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
