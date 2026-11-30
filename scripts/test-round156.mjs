// Round 156 browser check: surface-aware footstep audio.
//
// Round 156 adds a pure ground classifier (src/ground.js, surfaceAt) that names
// the surface under a world point, and extends api.audio.step() to accept a
// `surface` tag so a footstep's filter colour follows the ground. This drives
// the booted game and verifies the classifier at known points, the step API's
// acceptance of a surface tag, and the integration between player position and
// the classifier.
//
// Run: node scripts/test-round156.mjs
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function pollUntil(read, matches, timeout = 20000, interval = 120) {
  const deadline = Date.now() + timeout;
  let value = null;
  while (Date.now() < deadline) {
    value = await read();
    if (matches(value)) return { ok: true, value };
    await sleep(interval);
  }
  return { ok: false, value };
}

const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(600);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  try {
    await page.click('#play');
    await sleep(700);

    // --- Surface classification at known points ---------------------------
    const cases = [
      { x: 0, z: 0, expected: 'water' },
      { x: 0.5, z: 0, expected: 'water' },
      { x: 10, z: -22, expected: 'lane' },
      { x: 0, z: -15, expected: 'terrace' },
      { x: 0, z: -11, expected: 'terrace' },
      { x: 5, z: 5, expected: 'plaza' },
      { x: 0, z: -20, expected: 'grass' },
      { x: 0, z: -40, expected: 'outside' }
    ];
    const results = await page.evaluate((cases) => {
      const a = window.amazingAdventure;
      return cases.map((c) => ({ x: c.x, z: c.z, expected: c.expected, actual: a.surfaceAt(c.x, c.z) }));
    }, cases);
    for (const r of results) {
      check(`surfaceAt(${r.x},${r.z}) === '${r.expected}'`,
        r.actual === r.expected, r);
    }

    // Totality: non-finite coordinate falls back to 'outside'.
    const junk = await page.evaluate(() => window.amazingAdventure.surfaceAt(NaN, 0));
    check('surfaceAt(NaN,0) is total and returns outside',
      junk === 'outside', { actual: junk });

    // Also confirm the returned value is a member of the allowed set for the NaN case.
    const allowed = ['water', 'lane', 'terrace', 'plaza', 'grass', 'outside'];
    check('surfaceAt(NaN,0) returns a member of the allowed set',
      allowed.includes(junk), { actual: junk, allowed });

    // --- Footstep API accepts surface -------------------------------------
    const audioRes = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = {};
      try { out.lane = a.audio.step({ speed: 4, walkSpeed: 4, variant: 0, surface: 'lane' }); }
      catch (e) { out.lane = { error: String(e && e.message ? e.message : e) }; }
      try { out.junk = a.audio.step({ speed: 4, walkSpeed: 4, variant: 0, surface: 'nope' }); }
      catch (e) { out.junk = { error: String(e && e.message ? e.message : e) }; }
      try { out.none = a.audio.step({ speed: 4, walkSpeed: 4, variant: 0 }); }
      catch (e) { out.none = { error: String(e && e.message ? e.message : e) }; }
      return { started: a.audio.started, enabled: a.audio.enabled, results: out };
    });
    check('audio is started for the footstep check',
      audioRes.started === true && audioRes.enabled === true, audioRes);
    check('step({surface:"lane"}) returns a boolean without throwing',
      typeof audioRes.results.lane === 'boolean', audioRes.results.lane);
    check('step({surface:"nope"}) returns a boolean without throwing',
      typeof audioRes.results.junk === 'boolean', audioRes.results.junk);
    check('step() with no surface returns a boolean without throwing',
      typeof audioRes.results.none === 'boolean', audioRes.results.none);

    // --- Integration spot-check -----------------------------------------
    const plaza = await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.player.placeAt(5, 5, 0, 0);
      return { x: a.player.position.x, z: a.player.position.z,
        surface: a.surfaceAt(a.player.position.x, a.player.position.z) };
    });
    check('integration: player at plaza point reports plaza',
      plaza.surface === 'plaza', plaza);

    const lane = await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.player.placeAt(10, -22, 0, 0);
      return { x: a.player.position.x, z: a.player.position.z,
        surface: a.surfaceAt(a.player.position.x, a.player.position.z) };
    });
    check('integration: player at lane point reports lane',
      lane.surface === 'lane', lane);

    await page.screenshot({ path: resolve(pwDir, 'round156-surface-footsteps.png') });
    check('no page errors were captured', pageErrors.length === 0, { pageErrors });
  } finally {
    await page.evaluate((b) => {
      window.amazingAdventure.quality.set(b.tier);
      window.amazingAdventure.quality.setAdaptive(b.adaptive);
    }, originalQuality).catch(() => {});
    const restored = await page.evaluate(() => {
      const q = window.amazingAdventure.quality;
      return { tier: q.tier, adaptive: q.adaptive };
    }).catch(() => null);
    check('quality tier and adaptive flag restored',
      !!restored && restored.tier === originalQuality.tier && restored.adaptive === originalQuality.adaptive,
      { originalQuality, restored });
  }
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
  await server.stop();
}

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);
