// Round 166 browser check: plaza fountain water bed through the audio graph.
//
// Round 166 wires the fountain's water bed into the real audio graph (the bed
// node audio.js fades on start/setPhase/setArea/setListenerPosition/setEnabled)
// and exposes a debug hook api.audio.fountainWater (gain/phase) plus the pure
// module as api.fountainWater, mirroring the crowd-murmur pattern. This check
// drives the booted game in headless Chrome and verifies: the hook surface,
// the module's constants, distance falloff and phase scaling at fixed spots,
// the mute path, and that stop() flips sound.started back to false.
//
// Run: node scripts/test-round166.mjs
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

    // 1. API surface: hook, module, started flag, listener placement.
    const apiSurf = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return {
        audioPresent: !!a.audio,
        hasGain: !!(a.audio && typeof a.audio.fountainWater.gain === 'function'),
        hasPhase: !!(a.audio && typeof a.audio.fountainWater.phase === 'function'),
        hasSetListenerPosition: !!(a.audio && typeof a.audio.setListenerPosition === 'function'),
        soundStarted: !!(a.audio && a.audio.started !== undefined),
        modulePresent: !!a.fountainWater
      };
    });
    check('api surface present',
      apiSurf.audioPresent && apiSurf.hasGain && apiSurf.hasPhase
        && apiSurf.hasSetListenerPosition && apiSurf.soundStarted && apiSurf.modulePresent,
      apiSurf);

    // 2. Constants sane: maxGain 0.025, maxHear 14, phase table 1/0.85/0.7.
    const constants = await page.evaluate(() => {
      const m = window.amazingAdventure.fountainWater;
      return {
        maxGain: m.FOUNTAIN_MAX_GAIN,
        maxHear: m.FOUNTAIN_MAX_HEAR_DISTANCE,
        phaseDay: m.fountainWaterPhaseGain('day'),
        phaseDusk: m.fountainWaterPhaseGain('dusk'),
        phaseNight: m.fountainWaterPhaseGain('night')
      };
    });
    check('constants sane',
      constants.maxGain === 0.025 && constants.maxHear === 14
        && constants.phaseDay === 1 && constants.phaseDusk === 0.85 && constants.phaseNight === 0.7,
      constants);

    // 3. Start audio, teleport the player to the fountain centre (0,0), day
    // clock -> full gain 0.025. The hook reads player.position (the frame
    // loop's real source), so teleport the player mesh, not the soundscape's
    // own listener handle.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.player.position.x = 0;
      a.player.position.z = 0;
    });
    await page.evaluate(() => window.amazingAdventure.setClock(10));
    await sleep(200);
    const dayGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    const dayPhase = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.phase());
    check('day at fountain centre reads gain 0.025',
      dayGain === 0.025, { dayGain });
    check('day phase reads 1', dayPhase === 1, { dayPhase });

    // 4. Far away (100,100) -> gain 0: beyond FOUNTAIN_MAX_HEAR_DISTANCE.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.player.position.x = 100;
      a.player.position.z = 100;
    });
    await page.evaluate(() => window.amazingAdventure.setClock(10));
    await sleep(100);
    const farGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    check('far away (100,100) reads silence', farGain === 0, { farGain });

    // 5. Back at the origin: day > dusk > night, and night ≈ day × 0.7.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.player.position.x = 0;
      a.player.position.z = 0;
    });
    await page.evaluate(() => window.amazingAdventure.setClock(10));
    await sleep(200);
    const gDay = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    await page.evaluate(() => window.amazingAdventure.setClock(90));
    await sleep(200);
    const gDusk = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    await page.evaluate(() => window.amazingAdventure.setClock(130));
    await sleep(200);
    const gNight = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());

    check('day > dusk > night at fountain centre', gDay > gDusk && gDusk > gNight, { gDay, gDusk, gNight });
    check('night ≈ day × 0.7',
      Math.abs(gNight - gDay * 0.7) < 1e-9 * Math.max(1, gDay) + 1e-6, { gDay, gNight });

    // 6. Muted (sound off) reads as silence; restore after.
    await page.evaluate(() => window.amazingAdventure.audio.setEnabled(false));
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.player.position.x = 0;
      a.player.position.z = 0;
    });
    await sleep(100);
    const mutedGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    check('muted reads as silence', mutedGain === 0, { mutedGain });
    await page.evaluate(() => window.amazingAdventure.audio.setEnabled(true));

    // 7. stop() flips sound.started back to false; hook still total afterwards.
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (a.audio.stop) a.audio.stop();
      return a.audio.started;
    });
    const afterStopStarted = await page.evaluate(() => window.amazingAdventure.audio.started);
    const afterStopGain = await page.evaluate(() => window.amazingAdventure.audio.fountainWater.gain());
    check('stop() sets started false and the hook stays total',
      afterStopStarted === false && Number.isFinite(afterStopGain),
      { afterStopStarted, afterStopGain });

    // No page errors at any point.
    check('no page errors', pageErrors.length === 0, { count: pageErrors.length, errors: pageErrors.slice(0, 5) });

    // Screenshot at night, fountain in view, saved and sized.
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluate(() => {
      const a = window.amazingAdventure;
      a.setClock(130);
      a.player.position.x = 0;
      a.player.position.z = -12;
    });
    await sleep(300);
    const shot = resolve(pwDir, 'round166-fountain-water.png');
    await page.screenshot({ path: shot });
    const st = (await import('node:fs')).statSync(shot);
    check('screenshot written', st.size > 1000, { path: shot, bytes: st.size });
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
  await server.stop();
}

console.log('---ROUND166---');
for (const l of lines) console.log(l);
if (runError) console.log('RUN ERROR', runError && runError.stack ? runError.stack : runError);
const fails = lines.filter((l) => l.startsWith('FAIL'));
console.log(`TOTAL ${lines.length} FAIL ${fails.length}`);
process.exit(fails.length || runError ? 1 : 0);
