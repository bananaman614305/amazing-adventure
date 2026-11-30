// Round 136 browser checks: continuous blending of the moon disc opacity across
// the phase boundaries, mirroring the stars, clouds and fireflies. Runs the real
// page in headless Chrome and reads back the painted material values, so the
// evidence is scene truth, not a flag. The authored 12s windows are centred on
// 70/105/180 (half-width 6), so the boundaries themselves are eased midpoints
// and the window edges at 99/174 still hold the outgoing phase anchor.
// Run: npm run test:round136
import { resolve } from 'node:path';
import { moonDiscOpacityAt } from '../src/moonpath.js';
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
  // This host is slow enough that adaptive quality can drop mid-run and flatten
  // the blend reads, so pin full before taking any sample and restore at the end.
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  const api = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const e = a.environment;
    const byName = (name) => {
      let found = null;
      a.scene.traverse((o) => { if (o.name === name) found = o; });
      return found;
    };
    const core = byName('sky-moon');
    const group = byName('sky-moon-group');
    return {
      hasApplyMoonCurve: typeof e.applyMoonCurve === 'function',
      hasMoonCurve: 'moonCurve' in e,
      core: !!core && !!core.material,
      group: !!group,
      tier: a.quality.tier
    };
  });

  const check = (name, ok, detail) => {
    lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
  };
  check('Round 136 surface present', api.hasApplyMoonCurve && api.hasMoonCurve &&
    api.core && api.group, api);

  // Sample clocks: phase interiors, points inside each fade, both boundary
  // midpoints, and the night->day wrap. The readback is material truth plus the
  // clock actually in force at the read, so the numbers can be compared with the
  // pure sampler even though the frame loop advances the clock a little.
  const samples = [10, 66, 68, 70, 80, 99, 101, 103, 105, 150, 174, 175.5, 177, 179];
  const readFull = async () => page.evaluate(() => {
    const a = window.amazingAdventure;
    const e = a.environment;
    const byName = (name) => {
      let found = null;
      a.scene.traverse((o) => { if (o.name === name) found = o; });
      return found;
    };
    const core = byName('sky-moon');
    const group = byName('sky-moon-group');
    const curve = e.moonCurve;
    return {
      clock: a.getClock().seconds,
      opacity: Math.round((core ? core.material.opacity : 0) * 10000) / 10000,
      visible: group ? group.visible : false,
      curvePhase: curve && typeof curve === 'object' ? curve.phase : curve
    };
  });

  const full = {};
  for (const c of samples) {
    await page.evaluate((cc) => window.amazingAdventure.setClock(cc), c);
    await new Promise((r) => setTimeout(r, 80));
    full[c] = await readFull();
  }
  const value = (c) => full[c].opacity;

  check('disc hidden in the day interior', full[10].opacity === 0 && !full[10].visible, full[10]);
  check('disc hint at the dusk interior (80s)', full[80].visible &&
    full[80].opacity > 0 && full[80].opacity < 1 &&
    Math.abs(full[80].opacity - 0.3) < 0.001, full[80]);
  check('disc full at the night interior (150s)', full[150].opacity === 1 &&
    full[150].visible, full[150]);

  // The painted opacity must equal the pure sampler at the clock the page
  // actually read (the frame loop advances the forced clock by dt each tick).
  const painted = samples.map((c) => ({ c, clock: full[c].clock, opacity: full[c].opacity,
    authored: Math.round(moonDiscOpacityAt(full[c].clock) * 10000) / 10000 }));
  const agrees = painted.every((s) => Math.abs(s.opacity - s.authored) < 0.001);
  check('painted disc opacity follows moonDiscOpacityAt at every sample', agrees, painted);

  // Day->dusk: the rise starts inside the centred window, so 66 is between
  // the day and dusk anchors, 68 is higher, and the boundary at 70 is the
  // eased midpoint (0.15), not either authored anchor.
  check('disc rises through the day->dusk window',
    value(66) > 0 && value(66) < value(80) && value(68) > value(66) &&
      value(70) > value(68) && value(70) > 0 && value(70) < 0.3,
    { at66: value(66), at68: value(68), at70: value(70), dusk80: value(80) });

  // Dusk->night: 99 is the window's outer edge and still holds the dusk hint,
  // 101/103 are strictly inside, and the boundary at 105 is the eased midpoint
  // (0.65) rather than the night anchor. The night anchor is reached at 111.
  check('disc rises through the dusk->night window',
    value(99) >= value(80) && value(101) > value(80) &&
      value(103) > value(80) && value(103) < value(150) &&
      value(105) > value(80) && value(105) < value(150),
    { at99: value(99), at101: value(101), at103: value(103), at105: value(105),
      dusk80: value(80), night150: value(150) });

  // Night->day: the window starts at 174 (the night anchor, still full), and
  // the disc then falls through 175.5, 177 and 179 toward day.
  check('disc falls through the night->day wrap window',
    value(174) >= 0.99 && value(174) > value(175.5) &&
      value(175.5) > 0 && value(175.5) < 1 && value(175.5) < value(150) &&
      value(177) < value(175.5) && value(179) < value(177),
    { at174: value(174), at175_5: value(175.5), at177: value(177),
      at179: value(179), night150: value(150) });

  // Low tier: phase interiors must hold the authored anchors, so a tier flip
  // never leaves a half-faded disc frozen mid-window.
  await page.evaluate(() => window.amazingAdventure.quality.set('low'));
  const lowSamples = [10, 80, 150];
  const low = {};
  for (const c of lowSamples) {
    await page.evaluate((cc) => window.amazingAdventure.setClock(cc), c);
    await new Promise((r) => setTimeout(r, 80));
    low[c] = await readFull();
  }
  check('low tier keeps the night disc full (150s)',
    low[150].opacity === 1 && low[150].visible, low[150]);
  check('low tier hides the disc in the day (10s)',
    low[10].opacity === 0 && !low[10].visible, low[10]);
  check('low tier holds the authored dusk hint (80s)',
    Math.abs(low[80].opacity - 0.3) < 0.001 && low[80].visible, low[80]);

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.set) a.quality.set('full');
    if (a.quality.setAdaptive) a.quality.setAdaptive(true);
  });

  // Save dusk and night screenshots as visual evidence.
  for (const [name, c] of [['dusk', 80], ['night', 150]]) {
    await page.evaluate((cc) => window.amazingAdventure.setClock(cc), c);
    await new Promise((r) => setTimeout(r, 400));
    await page.screenshot({ path: resolve(outDir, `round136-${name}.png`) });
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
