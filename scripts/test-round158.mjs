// Round 158 browser check: crowd-murmur distance attenuation.
//
// Round 158 pulls the market-lane crowd bed's loudness decision into the pure
// module src/crowd-murmur.js: full inside the lane, linear falloff with distance,
// silent past MURMUR_MAX_HEAR_DISTANCE. This drives the booted game and verifies
// the module's contract in a real browser, the audio listener hookup (defensively
// — the integration may not have landed yet, and a missing hook is reported as a
// FAIL rather than a crash), the player-placement smoke path, and the surfaceAt
// regression from earlier rounds.
//
// Run: node scripts/test-round158.mjs
import { resolve } from 'node:path';
import { mkdirSync, existsSync, statSync } from 'node:fs';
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

    // --- 1. Boot + API surface ---------------------------------------------
    const booted = await page.evaluate(() => !!window.amazingAdventure);
    check('game booted and api exists', booted, { booted });

    const surfaceReg = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return typeof a.surfaceAt === 'function' ? a.surfaceAt(5, 5) : null;
    });
    check('regression: api.surfaceAt still works', surfaceReg === 'plaza', { surface: surfaceReg });

    // --- 2. Pure module contract via browser import ------------------------
    // The lane rectangle is the default in the module (minX 6 maxX 14,
    // minZ -26 maxZ -17.5), so (10, -21.75) is dead centre and (0, 0) is far
    // outside and beyond MURMUR_MAX_HEAR_DISTANCE.
    const pure = await page.evaluate(async () => {
      const mod = await import('/src/crowd-murmur.js');
      let prev = mod.murmurGainScale(0);
      let monotonic = true;
      for (let d = 0; d <= mod.MURMUR_MAX_HEAR_DISTANCE; d += 0.25) {
        const g = mod.murmurGainScale(d);
        if (g > prev + 1e-12) monotonic = false;
        prev = g;
      }
      return {
        hasGain: typeof mod.crowdMurmurGain === 'function',
        hasScale: typeof mod.murmurGainScale === 'function',
        hasDist: typeof mod.distanceToRect === 'function',
        maxHear: mod.MURMUR_MAX_HEAR_DISTANCE,
        scale0: mod.murmurGainScale(0),
        scaleMax: mod.murmurGainScale(mod.MURMUR_MAX_HEAR_DISTANCE),
        monotonic,
        distInside: mod.distanceToRect(10, -21.75),
        distOutside: mod.distanceToRect(0, 0),
        gainInside: mod.crowdMurmurGain(10, -21.75),
        gainFar: mod.crowdMurmurGain(0, 0),
        gainMuted: mod.crowdMurmurGain(10, -21.75, { muted: true }),
        gainVolume0: mod.crowdMurmurGain(10, -21.75, { volume: 0 })
      };
    });
    check('module exports crowdMurmurGain/murmurGainScale/distanceToRect and a finite max distance',
      pure.hasGain && pure.hasScale && pure.hasDist &&
        Number.isFinite(pure.maxHear) && pure.maxHear > 0, pure);
    check('murmurGainScale(0) === 1', pure.scale0 === 1, pure);
    check('murmurGainScale(MURMUR_MAX_HEAR_DISTANCE) === 0', pure.scaleMax === 0, pure);
    check('murmurGainScale is monotonically non-increasing', pure.monotonic === true, pure);
    check('distanceToRect is 0 inside and > 0 far outside the lane',
      pure.distInside === 0 && pure.distOutside > 0, pure);
    check('crowdMurmurGain > 0 inside and 0 far beyond max hear distance',
      pure.gainInside > 0 && pure.gainFar === 0, pure);
    check('crowdMurmurGain respects muted and volume 0',
      pure.gainMuted === 0 && pure.gainVolume0 === 0, pure);

    // --- 3. Audio listener integration (defensive) -------------------------
    // The murmur gain is only useful if audio exposes a listener position to
    // feed it. Round 158's module can land before the audio hookup, so a missing
    // hook is recorded as a FAIL with detail — never a crash — so the log says
    // exactly what shipped.
    const audioApi = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const audio = a && a.audio;
      return {
        audioPresent: !!audio,
        hasSetListenerPosition: !!audio && typeof audio.setListenerPosition === 'function'
      };
    });
    check('api.audio exists and exposes setListenerPosition',
      audioApi.audioPresent && audioApi.hasSetListenerPosition, audioApi);

    const listenerCalls = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = { present: false, insideThrew: null, farThrew: null, returned: null };
      if (!a || !a.audio || typeof a.audio.setListenerPosition !== 'function') return out;
      out.present = true;
      try { out.returned = a.audio.setListenerPosition(10, -22); }
      catch (e) { out.insideThrew = String(e && e.message ? e.message : e); }
      try { a.audio.setListenerPosition(10, 20); }
      catch (e) { out.farThrew = String(e && e.message ? e.message : e); }
      return out;
    });
    // If the hook is absent this is a duplicate FAIL deliberately: one line for
    // "should exist", one for "does not throw", so both facts are in the log.
    check('setListenerPosition accepts in-lane and far points without throwing',
      listenerCalls.present && listenerCalls.insideThrew === null && listenerCalls.farThrew === null,
      listenerCalls);

    // --- 3b. Debug hook reads the gain without starting audio ---------------
    // api.audio.crowdMurmur.gain() runs the same pure module audio.js drives
    // its bed with, so the number the player's spot would ask for is readable
    // without a gesture. Muted must read as silence, and it must never throw.
    const hook = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = { hasHook: false, inside: null, far: null, threw: null };
      if (!a || !a.audio || !a.audio.crowdMurmur
        || typeof a.audio.crowdMurmur.gain !== 'function') return out;
      out.hasHook = true;
      try {
        a.player.placeAt(10, -22, 0, 0);
        out.inside = a.audio.crowdMurmur.gain();
        a.player.placeAt(0, 0, 0, 0);
        out.far = a.audio.crowdMurmur.gain();
      } catch (e) { out.threw = String(e && e.message ? e.message : e); }
      return out;
    });
    check('api.audio.crowdMurmur.gain reads the distance-driven gain without throwing',
      hook.hasHook && hook.threw === null
        && hook.inside > 0 && hook.far === 0, hook);

    // --- 4. Player placement smoke (lane centre then far away) -------------
    const placement = await page.evaluate(async () => {
      const a = window.amazingAdventure;
      const before = a.player.position.clone();
      const out = { hasPlaceAt: typeof a.player.placeAt === 'function' };
      if (out.hasPlaceAt) {
        a.player.placeAt(10, -22, 0, 0);
        out.near = { x: a.player.position.x, z: a.player.position.z };
      }
      out.before = { x: before.x, z: before.z };
      return out;
    });
    check('player.placeAt is available and moves the player into the lane',
      placement.hasPlaceAt && placement.near &&
        Math.abs(placement.near.x - 10) < 1e-6 && Math.abs(placement.near.z + 22) < 1e-6,
      placement);

    await sleep(400);
    const farPlacement = await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (typeof a.player.placeAt !== 'function') return null;
      a.player.placeAt(0, 0, 0, 0);
      return { x: a.player.position.x, z: a.player.position.z };
    });
    check('player.placeAt moves the player far from the lane',
      !!farPlacement && Math.abs(farPlacement.x) < 1e-6 && Math.abs(farPlacement.z) < 1e-6,
      farPlacement);

    await sleep(400);
    check('no page errors after the near-far placement cycle',
      pageErrors.length === 0, { pageErrors });

    // --- 5. Screenshot ----------------------------------------------------
    const shotPath = resolve(pwDir, 'round158-crowd-murmur.png');
    await page.screenshot({ path: shotPath });
    const shotOk = existsSync(shotPath) && statSync(shotPath).size > 0;
    check('screenshot written to output/playwright/round158-crowd-murmur.png',
      shotOk, { path: shotPath, size: shotOk ? statSync(shotPath).size : 0 });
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