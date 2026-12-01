// Round 157 browser check: surface-aware NPC footsteps.
//
// Round 157 makes NPC footsteps audible: when NPCs walk, they emit quiet,
// distance-attenuated, surface-aware footsteps through the same sound.step()
// path. This drives the booted game and verifies the pure decision module in
// the browser, the audio.js gainScale exports, and the integration smoke (no
// page errors, NPCs present, debug hook optional).
//
// Run: node scripts/test-round157.mjs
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

    // --- 1. Boot + API surface ---------------------------------------------
    const booted = await page.evaluate(() => !!window.amazingAdventure);
    check('game booted and api exists', booted, { booted });

    const surfaceReg = await page.evaluate(() => {
      const a = window.amazingAdventure;
      return typeof a.surfaceAt === 'function' ? a.surfaceAt(5, 5) : null;
    });
    check('regression: api.surfaceAt still works', surfaceReg === 'plaza', { surface: surfaceReg });

    // --- 2. Pure module behaviour via browser import ------------------------
    const pure = await page.evaluate(async () => {
      const mod = await import('/src/npc-footsteps.js');
      let prev = mod.npcStepGainScale(0);
      let monotonic = true;
      for (let d = 0; d <= mod.NPC_STEP_MAX_HEAR_DISTANCE; d += 0.5) {
        const g = mod.npcStepGainScale(d);
        if (g > prev + 1e-12) monotonic = false;
        prev = g;
      }
      return {
        g0: mod.npcStepGainScale(0),
        g12: mod.npcStepGainScale(12),
        monotonic,
        maxHear: mod.NPC_STEP_MAX_HEAR_DISTANCE,
        hasCollect: typeof mod.collectNpcSteps === 'function',
        hasCreate: typeof mod.createNpcStepState === 'function',
        hasGainScale: typeof mod.npcStepGainScale === 'function'
      };
    });
    check('npcStepGainScale(0) === 1', pure.g0 === 1, pure);
    check('npcStepGainScale(12) >= 0', pure.g12 >= 0, pure);
    check('npcStepGainScale(12) === 0', pure.g12 === 0, pure);
    check('npcStepGainScale is monotonic', pure.monotonic === true, pure);
    check('NPC_STEP_MAX_HEAR_DISTANCE finite > 0', Number.isFinite(pure.maxHear) && pure.maxHear > 0, pure);
    check('pure module exports collect/create/gainScale', pure.hasCollect && pure.hasCreate && pure.hasGainScale, pure);

    // --- 3. collectNpcSteps basic -----------------------------------------
    const collectRes = await page.evaluate(async () => {
      const mod = await import('/src/npc-footsteps.js');
      const state = mod.createNpcStepState(['near']);
      const steps = mod.collectNpcSteps({
        npcs: [{ id: 'near', x: 1, z: 0, walking: true, speed: 1.25 }],
        playerPosition: { x: 0, z: 0 },
        dt: 1.0,
        state,
        surfaceAtFn: (x, z) => 'lane'
      });
      const farState = mod.createNpcStepState(['far']);
      const farSteps = mod.collectNpcSteps({
        npcs: [{ id: 'far', x: 20, z: 0, walking: true, speed: 1.25 }],
        playerPosition: { x: 0, z: 0 },
        dt: 1.0,
        state: farState
      });
      return { steps, farSteps };
    });
    const nearStep = Array.isArray(collectRes.steps) && collectRes.steps.length >= 1 ? collectRes.steps[0] : null;
    check('collectNpcSteps returns >=1 step for near walking NPC',
      Array.isArray(collectRes.steps) && collectRes.steps.length >= 1, collectRes);
    check('near step has gainScale > 0',
      !!nearStep && nearStep.gainScale > 0, collectRes);
    check('near step has a surface string',
      !!nearStep && typeof nearStep.surface === 'string', collectRes);
    const farOk = !Array.isArray(collectRes.farSteps) || collectRes.farSteps.length === 0 ||
      (collectRes.farSteps.length >= 1 && collectRes.farSteps[0].gainScale === 0);
    check('far NPC returns gainScale 0 or empty', farOk, collectRes);

    // --- 4. audio.js exports ----------------------------------------------
    const audioMod = await page.evaluate(async () => {
      const m = await import('/src/audio.js');
      return {
        hasNpcStepGainScale: typeof m.npcStepGainScale === 'function',
        hasMaxHear: Number.isFinite(m.NPC_STEP_MAX_HEAR_DISTANCE),
        hasFullGain: Number.isFinite(m.NPC_STEP_FULL_GAIN_DISTANCE),
        g0: m.npcStepGainScale(0),
        g12: m.npcStepGainScale(12)
      };
    });
    check('audio.js exports npcStepGainScale', audioMod.hasNpcStepGainScale, audioMod);
    check('audio.js exports NPC_STEP_MAX_HEAR_DISTANCE', audioMod.hasMaxHear, audioMod);

    const audioRes = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const out = {};
      try { out.gainScale = a.audio.step({ speed: 4, walkSpeed: 4, variant: 0, surface: 'lane', gainScale: 0.5 }); }
      catch (e) { out.gainScale = { error: String(e && e.message ? e.message : e) }; }
      return { started: a.audio.started, enabled: a.audio.enabled, result: out.gainScale };
    });
    check('audio is started for the footstep check',
      audioRes.started === true && audioRes.enabled === true, audioRes);
    check('audio.step accepts gainScale and returns a boolean',
      typeof audioRes.result === 'boolean', audioRes.result);

    // --- 5. Integration smoke ---------------------------------------------
    await sleep(500);
    const npcsInfo = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const ns = a.npcs || [];
      return { count: ns.length, hasPosition: ns.length > 0 && !!ns[0].position && Number.isFinite(ns[0].position.x) };
    });
    check('NPCs exist with positions', npcsInfo.count > 0 && npcsInfo.hasPosition, npcsInfo);

    // --- 6. Optional NPC step state hook -----------------------------------
    const hook = await page.evaluate(() => {
      const a = window.amazingAdventure;
      if (!a.npcFootsteps) return { present: false };
      let state = null;
      let config = null;
      try { state = a.npcFootsteps.state(); } catch (e) { state = { error: String(e && e.message ? e.message : e) }; }
      try { config = a.npcFootsteps.config(); } catch (e) { config = { error: String(e && e.message ? e.message : e) }; }
      return { present: true, state, config };
    });
    if (hook.present) {
      check('npcFootsteps debug hook state is an object',
        !!hook.state && typeof hook.state === 'object' && !hook.state.error, hook);
    } else {
      check('npcFootsteps debug hook absent (non-essential, skipped)',
        true, { note: 'hook not exposed; pure-module checks are sufficient' });
    }

    await page.screenshot({ path: resolve(pwDir, 'round157-npc-footsteps.png') });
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
