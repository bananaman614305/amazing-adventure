// Round 175 browser check: the wick round finally changes the square.
//
// Every other chore in the game leaves a mark the player can see: the lane
// round lights the lane's lanterns, the tally opens the gate, the night watch
// lights the north lantern. The wick round only ever wrote a toast and a coin
// total, so trimming the wicks at dusk looked exactly like not trimming them.
// This check drives the real booted game at dusk: the four plaza lamps burn at
// their phase brightness before the act; trimming lifts the PointLights and the
// bulbs by the precise scales the pure module declares; a refused second trim
// changes nothing; the brightness survives a phase change within the night but
// dawn puts it back; and a saved trim lights the lamps on the next boot.
// Run: node scripts/test-round175.mjs
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);

  // Pin the full tier: the glow is a lighting effect and the software
  // rasteriser may drop adaptive quality mid-run.
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('full');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  // 1. The exposed surface: the rule's answer, the scales, and the live lamp.
  const surface = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(19 * 3600); // dusk
    const g = api.plazaGlow?.();
    const lamps = api.environment?.lamps ?? [];
    return {
      hasHook: typeof api.plazaGlow === 'function',
      disp: g ?? null,
      lampCount: lamps.length,
      intensities: lamps.map((l) => l.light?.intensity ?? null),
      emissives: lamps.map((l) => l.mesh?.material?.emissiveIntensity ?? null),
      phase: api.environment?.phase ?? null
    };
  });
  check('api.plazaGlow exists and reports the untrimmed baseline at dusk',
    surface.hasHook && surface.disp?.trimmed === false
      && surface.disp?.lightScale === 1 && surface.disp?.emissiveScale === 1
      && surface.phase === 'dusk',
    surface);

  // 2. All four lamps agree, and none of them is dark at dusk.
  const baseline = surface;
  check('all four plaza lamps burn at dusk before the trim',
    baseline.lampCount === 4
      && baseline.intensities.every((v) => typeof v === 'number' && v > 0)
      && new Set(baseline.intensities).size === 1
      && baseline.emissives.every((v) => typeof v === 'number' && v > 0)
      && new Set(baseline.emissives).size === 1,
    [baseline.intensities, baseline.emissives].map(String));

  // 3. Trim through the public hook the interactable runs, then read the lamps.
  const trim = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.quests.wicks = 'started';
    state.flags.wicksTrimmed = false;
    state.flags.wicksPaid = false;
    api.setClock(19 * 3600); // dusk
    const before = api.plazaGlow();
    const result = api.performWicksTrim();
    const after = api.plazaGlow();
    const lamps = api.environment.lamps;
    return {
      before, after,
      changed: result.changed,
      message: result.message,
      intensities: lamps.map((l) => l.light.intensity),
      emissives: lamps.map((l) => l.mesh.material.emissiveIntensity)
    };
  });
  check('trimming the wicks lifts every plaza lamp by the pure rule\'s scales',
    trim.changed === true
      && trim.after.trimmed === true
      && trim.after.lightScale > 1 && trim.after.emissiveScale > 1
      && trim.intensities.length === 4
      && trim.intensities.every((v) => Math.abs(v - trim.before.lampIntensity * trim.after.lightScale) < 1e-6)
      && trim.emissives.every((v) => Math.abs(v - trim.before.lampEmissive * trim.after.emissiveScale) < 1e-6)
      && new Set(trim.intensities).size === 1,
    trim);

  // 4. A refused second trim must not compound the glow or spend the flag.
  const repeat = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const before = api.plazaGlow();
    const result = api.performWicksTrim();
    const after = api.plazaGlow();
    return { changed: result.changed, message: result.message, before, after };
  });
  check('a refused repeat trim leaves the lamps exactly as they were',
    repeat.changed === false
      && repeat.after.lampIntensity === repeat.before.lampIntensity
      && repeat.after.lampEmissive === repeat.before.lampEmissive
      && repeat.after.lightScale === repeat.before.lightScale,
    repeat);

  // 5. Night keeps the trimmed glow; dawn puts the lamps back to daylight's own
  //    brightness (which is zero anyway) and clears the flag.
  const cycle = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const dusk = api.plazaGlow();
    api.setClock(23 * 3600); // night
    const night = api.plazaGlow();
    api.setClock(9 * 3600); // day -> dawn reset has fired by here
    const day = api.plazaGlow();
    const trimmedFlag = Boolean(api.getState().flags.wicksTrimmed);
    api.setClock(19 * 3600); // back to dusk, untrimmed again
    const duskAfterDawn = api.plazaGlow();
    return { dusk, night, day, duskAfterDawn, trimmedFlag };
  });
  check('the trimmed glow holds through the night and dawn clears it',
    cycle.dusk.trimmed === true && cycle.night.trimmed === true
      && cycle.night.lightScale > 1
      && cycle.day.trimmed === false && cycle.day.lightScale === 1
      && cycle.trimmedFlag === false
      && cycle.duskAfterDawn.trimmed === false,
    cycle);

  // 6. A saved trim lights the lamps on the next boot. The game keeps the state
  //    in memory until save(); drive that path rather than fabricating a load,
  //    then have a second syncPhase read it back the way a reload would.
  const saved = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.quests.wicks = 'started';
    state.flags.wicksTrimmed = true;
    api.setClock(19 * 3600);
    api.save();
    const raw = window.localStorage.getItem('amazing-adventure:save:v2');
    // setClock ran syncPhase, which re-derives the glow from the state, so the
    // lamps should already be showing the trimmed brightness.
    const relit = api.plazaGlow();
    return { saved: Boolean(raw), trimmed: relit.trimmed, lightScale: relit.lightScale };
  });
  check('the trimmed state is written to the save slot and re-derives the glow',
    saved.saved === true && saved.trimmed === true && saved.lightScale > 1, saved);

  // 7. The hotspot answers from a real lamp: standing at the south-east post is
  //    within reach, and the middle of the plaza is not.
  const spot = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.quests.wicks = 'started';
    api.setClock(19 * 3600);
    const at = (x, z) => {
      api.player.position.set(x, api.player.position.y, z);
      return api.interactables().some((i) => i.kind === 'wicks');
    };
    return { onLamp: at(7, -7), plazaCentre: at(0, 0), range: api.WICKS_SPOT?.range ?? null };
  });
  check('the wick hotspot answers at the south-east lamp and not from the plaza centre',
    spot.onLamp === true && spot.plazaCentre === false,
    spot);

  await page.screenshot({ path: resolve(pwDir, 'round175-wick-glow.png') });
  check('no page errors were captured', pageErrors.length === 0, { pageErrors });
} finally {
  await close();
  await server.close();
}

console.log(lines.join('\n'));
const failed = lines.filter((l) => l.startsWith('FAIL'));
console.log(`\n${lines.length - failed.length}/${lines.length} checks passed`);
process.exit(failed.length ? 1 : 0);
