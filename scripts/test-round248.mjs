// Round 248 browser check: footsteps on soaked paving read wetter. The world
// already carries the wetness visually (wetness.js) and the step colours by
// surface (audio.js FOOTSTEP_SURFACES); this boots the real game and checks,
// through api.audio.wetStep and the pure wetstep.js it mirrors:
//   1. the hook exists and reports a finite shift;
//   2. the page's wetness() equals surfaceWetness at the clock just set;
//   3. at wetness 0 and wetness 1 the shift equals wetFootstep(base, w): dry
//      is the stone entry unchanged, wet is brighter, louder and lower Q;
//   4. at the wettest clock in the cycle the default shift (no wetness arg) is
//      wet and its cutoff rises above the driest second's shift;
//   5. a junk surface/wetness degrades without NaN or throw;
//   6. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round248.mjs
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

  // --- 1. the hook exists and reports a finite shift ---------------------------
  const hook = await page.evaluate(() => {
    const ws = window.amazingAdventure?.audio?.wetStep;
    const s = ws?.shift?.('plaza', 0.5);
    return { exists: !!ws, hasShift: typeof ws?.shift === 'function', hasWetness: typeof ws?.wetness === 'function', shift: s };
  });
  check('api.audio.wetStep exists and reports a finite shift',
    hook.exists && hook.hasShift && hook.hasWetness && hook.shift &&
      ['cutoff', 'q', 'gain', 'wet'].every((k) => Number.isFinite(hook.shift[k])), hook);

  // --- 2/3/4. wetness and shift agree with the pure modules --------------------
  const probe = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { surfaceWetness } = await import('./src/wetness.js');
    const { wetFootstep } = await import('./src/wetstep.js');
    const { FOOTSTEP_SURFACES } = await import('./src/audio.js');
    let min = { t: 0, w: 2 }, max = { t: 0, w: -1 };
    for (let t = 0; t < 180; t += 1) {
      const w = surfaceWetness(t);
      if (w < min.w) min = { t, w };
      if (w > max.w) max = { t, w };
    }
    api.setClock(min.t);
    const wetnessAtMin = api.audio.wetStep.wetness();
    const shiftMin = api.audio.wetStep.shift('plaza');
    const expectedMin = wetFootstep(FOOTSTEP_SURFACES.plaza, surfaceWetness(min.t));
    api.setClock(max.t);
    const wetnessAtMax = api.audio.wetStep.wetness();
    const shiftMax = api.audio.wetStep.shift('plaza');
    const expectedMax = wetFootstep(FOOTSTEP_SURFACES.plaza, surfaceWetness(max.t));
    const dryShift = api.audio.wetStep.shift('plaza', 0);
    const soakedShift = api.audio.wetStep.shift('plaza', 1);
    const pureDry = wetFootstep(FOOTSTEP_SURFACES.plaza, 0);
    const pureSoaked = wetFootstep(FOOTSTEP_SURFACES.plaza, 1);
    return { min, max, wetnessAtMin, wetnessAtMax, shiftMin, expectedMin, shiftMax, expectedMax, dryShift, soakedShift, pureDry, pureSoaked, base: FOOTSTEP_SURFACES.plaza };
  });
  check('wetness() equals surfaceWetness at the clock just set',
    Math.abs(probe.wetnessAtMin - probe.min.w) < 1e-12 && Math.abs(probe.wetnessAtMax - probe.max.w) < 1e-12 &&
      probe.min.w <= 0.05 && probe.max.w > 0.05,
    { min: probe.min, max: probe.max, atMin: probe.wetnessAtMin, atMax: probe.wetnessAtMax });

  const same = (a, b) => ['cutoff', 'q', 'gain', 'wet'].every((k) => Math.abs(a[k] - b[k]) < 1e-12);
  check('dry is the stone entry unchanged and soaked is brighter, louder and lower Q',
    same(probe.dryShift, probe.pureDry) && same(probe.soakedShift, probe.pureSoaked) &&
      probe.dryShift.cutoff === probe.base.cutoff && probe.dryShift.gain === probe.base.gain && probe.dryShift.wet === 0 &&
      probe.soakedShift.cutoff > probe.dryShift.cutoff && probe.soakedShift.gain > probe.dryShift.gain &&
      probe.soakedShift.q < probe.dryShift.q && probe.soakedShift.wet === 1,
    { dry: probe.dryShift, soaked: probe.soakedShift, base: probe.base });

  check('at the wettest clock the default shift follows the ground and beats the driest second',
    same(probe.shiftMax, probe.expectedMax) && same(probe.shiftMin, probe.expectedMin) &&
      probe.shiftMax.wet === probe.wetnessAtMax && probe.shiftMax.cutoff > probe.shiftMin.cutoff,
    { max: probe.shiftMax, min: probe.shiftMin, wetnessMax: probe.wetnessAtMax, wetnessMin: probe.wetnessAtMin });

  // --- 5. junk degrades without NaN or throw -----------------------------------
  const junk = await page.evaluate(() => {
    const ws = window.amazingAdventure.audio.wetStep;
    return { noSurface: ws.shift(null, 1), junkWet: ws.shift('plaza', 'wet'), nanWet: ws.shift('plaza', NaN), proto: ws.shift('__proto__', 1) };
  });
  const finiteOrZero = (s) => ['cutoff', 'q', 'gain', 'wet'].every((k) => Number.isFinite(s[k]));
  check('junk surface and wetness degrade to dry stone without NaN',
    finiteOrZero(junk.noSurface) && junk.noSurface.wet === 1 && junk.junkWet.wet === 0 && junk.nanWet.wet === 0 && finiteOrZero(junk.proto),
    junk);

  // --- 6. no page errors and a saved screenshot -------------------------------
  const shot = resolve(pwDir, 'round248-wet-step.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('no page errors and a screenshot was saved', pageErrors.length === 0 && bytes > 10000,
    { pageErrors, screenshotBytes: bytes });
} catch (error) {
  lines.push(`FAIL round 248 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`\n${failed === 0 ? 'PASS' : 'FAIL'} ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await page?.close().catch(() => {});
  await close();
  await server.stop();
}
