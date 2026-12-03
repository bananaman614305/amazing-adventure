// Round 135 browser checks: continuous blending of clouds and fireflies across
// the phase boundaries. Runs the real page in headless Chrome and reads back
// the painted values, so the evidence is DOM/material truth, not a flag.
// Run: npm run test:round135
import { resolve } from 'node:path';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

// A throw collects the PASS/FAIL lines even when a stalled boot kills the run.
const lines = [];
let runError = null;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') lines.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => lines.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => lines.push(`[failed request] ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) lines.push(`[bad response] ${r.status()} ${r.url()}`); });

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

  const api = await page.evaluate(() => {
    const e = window.amazingAdventure.environment;
    return {
      hasCloudsAt: typeof e.paintCloudsAt,
      hasFirefliesAt: typeof e.paintFirefliesAt,
      hasCloudClock: 'cloudClock' in e,
      hasFireflyClock: 'fireflyClock' in e,
      cloudGroup: !!e.cloudGroup,
      fireflies: !!e.fireflies
    };
  });

  const check = (name, ok, detail) => {
    lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : JSON.stringify(detail)}`);
  };
  check('Round 135 surface present', api.hasCloudsAt === 'function' &&
    api.hasFirefliesAt === 'function' && api.hasCloudClock && api.hasFireflyClock &&
    api.cloudGroup && api.fireflies, api);

  // Sample clocks: interiors of each phase plus one clock inside each blend
  // window. The readback is the material values, so a pass means the painted
  // scene actually moved, not that a flag said it should.
  const samples = [10, 60, 66, 67, 68, 69, 70, 71, 72, 73, 80, 100, 103, 104, 105, 106, 110, 150, 174, 175, 176, 178, 179];
  const readFull = async (c) => page.evaluate(() => {
    const e = window.amazingAdventure.environment;
    return {
      clouds: {
        opacity: e.cloudGroup.visible ? Math.round(e.cloudMeshes[0].material.opacity * 1000) / 1000 : 0,
        color: e.cloudMeshes[0].material.color.getHex().toString(16),
        visible: e.cloudGroup.visible
      },
      fireflies: {
        materialOpacity: Math.round(e.fireflies.material.opacity * 1000) / 1000,
        visible: e.fireflies.visible,
        instanceCount: e.fireflies.count
      }
    };
  });

  const full = {};
  for (const c of samples) {
    await page.evaluate((cc) => window.amazingAdventure.setClock(cc), c);
    await new Promise((r) => setTimeout(r, 80));
    full[c] = await readFull(c);
  }

  // The cloud deck stays visible through the day (its authored day opacity is
  // non-zero); the fireflies are a night thing and must be off in the day.
  check('clouds visible in the day interior', full[10].clouds.visible);
  check('clouds visible at dusk', full[80].clouds.visible);
  check('clouds visible at night', full[150].clouds.visible);
  check('fireflies off in the day interior', !full[10].fireflies.visible);
  check('fireflies on at dusk', full[80].fireflies.visible);
  check('fireflies on at night', full[150].fireflies.visible);

  // Continuity: inside each window the values must be strictly between the
  // two anchor values, so the layer is mid-blend and cannot have stepped.
  check('clouds mid-blend day->dusk (66s)',
    full[66].clouds.opacity < full[60].clouds.opacity && full[66].clouds.opacity > full[70].clouds.opacity,
    { a: full[60].clouds.opacity, b: full[66].clouds.opacity, c: full[70].clouds.opacity });
  check('clouds mid-blend dusk->night (103s)',
    full[103].clouds.opacity > full[105].clouds.opacity && full[103].clouds.opacity < full[100].clouds.opacity,
    { a: full[100].clouds.opacity, b: full[103].clouds.opacity, c: full[105].clouds.opacity });
  check('cloud tint shifts inside the window (66s)',
    full[66].clouds.color !== full[70].clouds.color && full[66].clouds.color !== full[60].clouds.color,
    { a: full[60].clouds.color, b: full[66].clouds.color, c: full[70].clouds.color });
  check('fireflies mid-blend dusk->night (103s)',
    full[103].fireflies.materialOpacity > full[80].fireflies.materialOpacity &&
      full[103].fireflies.materialOpacity < full[105].fireflies.materialOpacity,
    { a: full[80].fireflies.materialOpacity, b: full[103].fireflies.materialOpacity, c: full[105].fireflies.materialOpacity });
  // The night->day wrap: 174s is inside the window before 180, 150s is the
  // night interior. Both anchors are night (fireflies 1, clouds 0.12), so the
  // window must leave the values at the night anchors until 174s, then blend
  // back toward day.
  check('night->day wrap starts at 174s',
    full[174].clouds.opacity === full[150].clouds.opacity &&
      full[174].fireflies.materialOpacity === full[150].fireflies.materialOpacity,
    { clouds: full[174].clouds.opacity, fireflies: full[174].fireflies.materialOpacity });
  check('firefly glow reaches 1 at night', full[150].fireflies.materialOpacity === 1,
    full[150].fireflies.materialOpacity);

  // Low tier: phase interiors must hold the authored anchors, so a tier flip
  // never leaves a mid-fade dome or a frozen field. Round 176 changed the truth
  // the cloud deck is held to: the low tier now hides it outright rather than
  // matching the full tier's per-phase visibility. Fourteen dome-sized
  // translucent discs are pure fill-rate overdraw, which is exactly the cost
  // the tier exists to drop, so the deck is gone on low at every clock and the
  // check below asserts that rather than "agreeing" with full. The fireflies
  // still follow the same phase anchors on both tiers, so that comparison
  // stands on its own.
  await page.evaluate(() => window.amazingAdventure.quality.set('low'));
  const interiors = [10, 60, 70, 80, 100, 105, 110, 150, 179];
  const low = {};
  for (const c of interiors) {
    await page.evaluate((cc) => window.amazingAdventure.setClock(cc), c);
    await new Promise((r) => setTimeout(r, 80));
    low[c] = await page.evaluate(() => {
      const e = window.amazingAdventure.environment;
      return {
        clouds: e.cloudGroup.visible,
        firefliesVisible: e.fireflies.visible,
        firefliesMaterialOpacity: Math.round(e.fireflies.material.opacity * 1000) / 1000,
        quality: e.quality
      };
    });
  }
  check('low tier hides the sky-cloud deck (broad translucency is dropped on low)',
    interiors.every((c) => low[c].clouds === false), low);
  check('low tier agrees with full on firefly visibility',
    interiors.every((c) => low[c].firefliesVisible === full[c].fireflies.visible), low);
  check('low tier paints the night anchors (150s)',
    low[150].firefliesVisible && low[150].firefliesMaterialOpacity === 1, low[150]);
  check('low tier keeps day fireflies off (10s)',
    !low[10].firefliesVisible && low[10].firefliesMaterialOpacity === 0.05, low[10]);

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(true);
  });

  // Save dusk and night screenshots as visual evidence.
  for (const [name, c] of [['dusk', 80], ['night', 150]]) {
    await page.evaluate((cc) => window.amazingAdventure.setClock(cc), c);
    await new Promise((r) => setTimeout(r, 400));
    await page.screenshot({ path: resolve(outDir, `round135-${name}.png`) });
  }
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
}

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
