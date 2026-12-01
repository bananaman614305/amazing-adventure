// Round 165 browser check: plaza fountain water bed (pure module + debug hook).
//
// Round 165 adds a pure positional ambience module for the plaza fountain's
// water bed, mirroring the crowd-murmur pattern, plus an api.audio.fountainWater
// debug hook (gain/phase) reading the same pure module. No new audio node, no
// visual mesh; the check holds the hook to the module's constants and phase
// table and verifies distance falloff + phase scaling at fixed spots.
//
// Run: node scripts/test-round165.mjs
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
let runError = null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 480, height: 320 });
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

  const originalClock = await page.evaluate(() => window.amazingAdventure.getClock());

  try {
    await page.click('#play').catch(() => {});
    await sleep(400);

    const apiSurf = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return !!(a && a.audio && a.audio.fountainWater && typeof a.audio.fountainWater.gain === 'function'
        && typeof a.audio.fountainWater.phase === 'function' && a.fountainWater);
    });
    check('api surface present', apiSurf, { apiSurf });

    const constants = await page.evaluate(() => {
      const m = window.amazingAdventure.fountainWater;
      return {
        maxGain: m.FOUNTAIN_MAX_GAIN,
        maxHear: m.FOUNTAIN_MAX_HEAR_DISTANCE,
        phaseDay: m.fountainWaterPhaseGain('day'),
        phaseDusk: m.fountainWaterPhaseGain('dusk'),
        phaseNight: m.fountainWaterPhaseGain('night'),
      };
    });
    check('constants sane', constants.maxGain > 0 && constants.maxGain <= 0.08 && constants.maxHear > 0
      && constants.phaseDay === 1 && constants.phaseDusk === 0.85 && constants.phaseNight === 0.7, constants);

    // Teleport player to fountain centre and test phase scaling.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (a.player && a.player.position) { a.player.position.x = 0; a.player.position.z = 0; }
    });
    await page.evaluate(() => window.amazingAdventure.setClock(10));
    await sleep(200);
    const dayGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    const dayPhase = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.phase());
    await page.evaluate(() => window.amazingAdventure.setClock(90));
    await sleep(200);
    const duskGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    const duskPhase = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.phase());
    await page.evaluate(() => window.amazingAdventure.setClock(130));
    await sleep(200);
    const nightGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    const nightPhase = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.phase());

    check('day > dusk > night gain at fountain', dayGain > duskGain && duskGain > nightGain, { dayGain, duskGain, nightGain });
    check('night gain ≈ day gain × 0.7', Math.abs(nightGain - dayGain * 0.7) < 1e-9 * Math.max(1, dayGain) + 1e-6, { dayGain, nightGain });
    check('phase hook values', dayPhase === 1 && duskPhase === 0.85 && nightPhase === 0.7, { dayPhase, duskPhase, nightPhase });

    // Far away should be silent.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (a.player && a.player.position) { a.player.position.x = 100; a.player.position.z = 100; }
    });
    await page.evaluate(() => window.amazingAdventure.setClock(10));
    await sleep(100);
    const farGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    check('far away silent', farGain === 0, { farGain });

    // Muted (sound off) reads as silence.
    await page.evaluate(() => window.amazingAdventure.audio.setEnabled(false));
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (a.player && a.player.position) { a.player.position.x = 0; a.player.position.z = 0; }
    });
    await sleep(100);
    const mutedGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    check('muted reads as silence', mutedGain === 0, { mutedGain });
    await page.evaluate(() => window.amazingAdventure.audio.setEnabled(true));

    // Total: hook never throws for junk; check no page errors.
    check('no page errors', pageErrors.length === 0, { count: pageErrors.length, errors: pageErrors.slice(0, 5) });

    // Screenshot
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluate(() => window.amazingAdventure.setClock(130));
    await sleep(300);
    const shot = resolve(pwDir, 'round165-fountain-water.png');
    await page.screenshot({ path: shot });
    const st = (await import('node:fs')).statSync(shot);
    check('screenshot written', st.size > 1000, { bytes: st.size });

  } finally {
    await page.evaluate((c) => window.amazingAdventure.setClock(c.seconds), originalClock);
    await page.evaluate((q) => {
      const a = window.amazingAdventure;
      if (a.quality.set) a.quality.set(q.tier);
      if (a.quality.setAdaptive) a.quality.setAdaptive(q.adaptive);
    }, originalQuality);
  }
} catch (e) {
  runError = e;
} finally {
  await close();
}

console.log('---ROUND165---');
for (const l of lines) console.log(l);
if (runError) console.log('RUN ERROR', runError && runError.stack ? runError.stack : runError);
const fails = lines.filter((l) => l.startsWith('FAIL'));
console.log(`TOTAL ${lines.length} FAIL ${fails.length}`);
process.exit(fails.length || runError ? 1 : 0);
