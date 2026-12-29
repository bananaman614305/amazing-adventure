// Round 247 browser check: the shower has a voice. The world already draws the
// rain pulse (streaks, splash rings, wet stone) on a 60 s cycle; this boots the
// real game and checks that the soundscape's rain bed rides the same pulse and
// is muffled under the lane's roof, through the page's own api.audio.rainBed
// hook and the pure rainbed.js module it mirrors:
//   1. the hook exists and reports a finite gain inside the bed's ceiling;
//   2. at the pulse's zero crossing (clock 0) the bed is silent;
//   3. at the dusk peak (clock 75) the gain equals rainBedGain(75, ...) and is
//      louder than at the day peak (clock 15);
//   4. every gain at the peak matches the pure formula the soundscape fades to;
//   5. inside the lane the cover factor is the covered factor and the gain is
//      the plaza gain scaled by it, not silent;
//   6. back in the plaza the cover factor is 1 again;
//   7. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round247.mjs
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

  // The player starts on the plaza; setClock drives the same syncPhase() the
  // clock does, which now reports the second to the rain bed.
  const read = (clock) => page.evaluate(async (t) => {
    const api = window.amazingAdventure;
    api.setClock(t);
    const { RAIN_BED_MAX_GAIN, RAIN_BED_COVERED_FACTOR, rainBedGain } = await import('./src/rainbed.js');
    const { rainIntensityAt } = await import('./src/weather.js');
    const gain = api.audio.rainBed.gain();
    const covered = api.audio.rainBed.covered();
    const expected = rainBedGain(t, { muted: !api.audio.enabled, volume: api.audio.volume(), area: 'plaza' });
    return { gain, covered, expected, intensity: rainIntensityAt(t), volume: api.audio.volume(), max: RAIN_BED_MAX_GAIN, coveredFactor: RAIN_BED_COVERED_FACTOR };
  }, clock);

  // --- 1. the hook exists and reports a bounded gain --------------------------
  const hook = await page.evaluate(() => {
    const rb = window.amazingAdventure?.audio?.rainBed;
    return { exists: !!rb, hasGain: typeof rb?.gain === 'function', hasCovered: typeof rb?.covered === 'function', gain: rb?.gain?.(), covered: rb?.covered?.() };
  });
  check('api.audio.rainBed exists and reports a finite, bounded gain',
    hook.exists && hook.hasGain && hook.hasCovered && Number.isFinite(hook.gain) && hook.gain >= 0 && hook.gain <= hook.gain + 1 && hook.gain <= 0.05,
    hook);

  // --- 2. dry spell: silent at the pulse's zero crossing ------------------------
  const dry = await read(0);
  check('at the pulse zero crossing (clock 0) the rain bed is silent',
    dry.gain === 0 && dry.expected === 0, { gain: dry.gain, expected: dry.expected });

  // --- 3. the peaks ride the pulse --------------------------------------------
  const dusk = await read(75);
  const day = await read(15);
  check('at the dusk peak (clock 75) the bed is loudest and matches the pure rule',
    dusk.gain > 0 && dusk.gain <= dusk.max && Math.abs(dusk.gain - dusk.expected) < 1e-12 &&
      dusk.gain > day.gain && day.gain > 0 && Math.abs(dusk.intensity - 0.55) < 1e-12 &&
      Math.abs(dusk.gain - 0.55 * dusk.max * dusk.volume) < 1e-12,
    { dusk: dusk.gain, day: day.gain, expectedDusk: dusk.expected, expectedDay: day.expected, intensityDusk: dusk.intensity, volume: dusk.volume, max: dusk.max });

  // --- 4. the hook agrees with the pure formula at the peak ------------------
  check('the hook gain equals rainBedGain(clock, { volume, muted, area }) at the peak',
    Math.abs(dusk.gain - dusk.expected) < 1e-12,
    { gain: dusk.gain, expected: dusk.expected });

  // --- 5. under the lane's roof the shower is muffled --------------------------
  await read(75);
  const lane = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21.75, 0, 0);
    api.setClock(75);
    const { LANE } = await import('./src/areas.js');
    const gain = api.audio.rainBed.gain();
    const covered = api.audio.rainBed.covered();
    return { gain, covered, inLane: 10 >= LANE.minX && 10 <= LANE.maxX && -21.75 >= LANE.minZ && -21.75 <= LANE.maxZ };
  });
  check('inside the lane the cover factor is the covered factor and the gain is scaled by it',
    lane.inLane && lane.covered === dusk.coveredFactor &&
      Math.abs(lane.gain - dusk.gain * dusk.coveredFactor) < 1e-12 && lane.gain > 0,
    { ...lane, plazaGain: dusk.gain, coveredFactor: dusk.coveredFactor });

  // --- 6. back in the open plaza ------------------------------------------------
  const plaza = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 4, 0, 0);
    api.setClock(75);
    return { gain: api.audio.rainBed.gain(), covered: api.audio.rainBed.covered() };
  });
  check('back in the plaza the cover factor is 1 and the gain returns to the open value',
    plaza.covered === 1 && Math.abs(plaza.gain - dusk.gain) < 1e-12,
    { ...plaza, plazaGain: dusk.gain });

  // --- 7. no page errors and a saved screenshot --------------------------------
  const shot = resolve(pwDir, 'round247-rain-bed.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('no page errors and a screenshot was saved', pageErrors.length === 0 && bytes > 10000,
    { pageErrors, screenshotBytes: bytes });
} catch (error) {
  lines.push(`FAIL round 247 threw ${JSON.stringify({ message: String(error && error.message) })}`);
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
