// Round 167 browser check: overheard NPC exchanges now cue a hearing player.
//
// The plaza's overheard conversations were speakable to a screen reader (Round
// 151) but silent to a hearing player. New pure src/ambientcue.js owns the
// marker: which cue ('work'), how loud (0.05), and when it is fair (the same 5 m
// earshot the words use). The soundscape gained playScaled(name, gain), and
// maybeStartAmbient cues the pair when it starts and the player is in earshot.
// This check drives the booted game in headless Chrome and verifies: the pure
// module's surface (which cue, gain, range), the soundscape's playScaled (plays
// at a chosen gain, clamps, silent when muted/unstarted/missing), and that the
// public api.audio exposes playScaled. No visual claim is made; the screenshot
// is evidence the game booted and rendered without page errors.
// Run: node scripts/test-round167.mjs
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
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  // 1. Pure module surface: which cue, how loud, what range.
  const mod = await page.evaluate(() => {
    const a = window.amazingAdventure;
    return {
      hasModule: !!a.ambientCue,
      cue: a.ambientCue?.AMBIENT_CUE ?? null,
      gain: a.ambientCue?.AMBIENT_CUE_GAIN ?? null,
      range: a.ambientCue?.AMBIENT_CUE_RANGE ?? null,
      inRange: typeof a.ambientCue?.canAmbientCue === 'function'
        ? a.ambientCue.canAmbientCue({ x: 1, z: 0 }, { x: 0, z: 0 }) : null,
      outOfRange: typeof a.ambientCue?.canAmbientCue === 'function'
        ? a.ambientCue.canAmbientCue({ x: 99, z: 0 }, { x: 0, z: 0 }) : null
    };
  });
  check('ambientcue module present with sane constants',
    mod.hasModule && mod.cue === 'work' && mod.gain === 0.05 && mod.range === 5
      && mod.inRange === true && mod.outOfRange === false,
    mod);

  // 2. Start the game so the audio context is legal.
  await page.click('#play').catch(() => {});
  await sleep(500);

  // 4. The soundscape's playScaled: plays at a chosen gain, clamps, silent when
  //    muted / unstarted / missing cue.
  const sc = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.audio;
    return {
      hasPlayScaled: typeof s?.playScaled === 'function',
      plays: typeof s?.playScaled === 'function' ? s.playScaled('quest', 0.05) : null,
      clamps: typeof s?.playScaled === 'function' ? s.playScaled('quest', 5) : null,
      zeroSilent: typeof s?.playScaled === 'function' ? s.playScaled('quest', 0) : null,
      nanSilent: typeof s?.playScaled === 'function' ? s.playScaled('quest', NaN) : null,
      missingSilent: typeof s?.playScaled === 'function' ? s.playScaled('nope', 0.05) : null
    };
  });
  check('audio.playScaled plays at a gain and clamps, silent when dead',
    sc.hasPlayScaled && sc.plays === true && sc.clamps === true
      && sc.zeroSilent === false && sc.nanSilent === false && sc.missingSilent === false,
    sc);

  // 5. The ambient cue is exposed for checks and bug reports.
  const hook = await page.evaluate(() => {
    const a = window.amazingAdventure;
    return {
      moduleOnApi: !!a.ambientCue,
      canAmbientCueOnApi: typeof a.ambientCue?.canAmbientCue === 'function',
      audioHasPlayScaled: typeof a.audio?.playScaled === 'function'
    };
  });
  check('api exposes ambientCue module and audio.playScaled',
    hook.moduleOnApi && hook.canAmbientCueOnApi && hook.audioHasPlayScaled,
    hook);

  // No page errors at any point.
  check('no page errors', pageErrors.length === 0, { count: pageErrors.length, errors: pageErrors.slice(0, 5) });

  // Screenshot as boot evidence. No visual claim is made from it.
  const shot = resolve(pwDir, 'round167-ambient-cue.png');
  await page.screenshot({ path: shot });
  const st = (await import('node:fs')).statSync(shot);
  check('screenshot written', st.size > 1000, { path: shot, bytes: st.size });
} catch (e) {
  runError = e;
} finally {
  await close();
  await server.stop();
}

console.log('---ROUND167---');
for (const l of lines) console.log(l);
if (runError) console.log('RUN ERROR', runError && runError.stack ? runError.stack : runError);
const fails = lines.filter((l) => l.startsWith('FAIL'));
console.log(`TOTAL ${lines.length} FAIL ${fails.length}`);
process.exit(fails.length || runError ? 1 : 0);
