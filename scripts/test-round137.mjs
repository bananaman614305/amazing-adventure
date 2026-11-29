// Round 137 browser checks: the soft wall-foot shadow band along the five
// border-wall runs. Runs the real page in headless Chrome and reads back the
// scene truth: the group and the instanced band exist by their stable names,
// the decal count matches the pure module, the per-phase opacity follows
// wallShadowOpacity, the low tier drops the band, and the aim follows
// wallShadowYaw for a real sun. Run: npm run test:round137
import { resolve } from 'node:path';
import { wallShadowRuns, wallShadowDecals, wallShadowOpacity, wallShadowYaw } from '../src/wallshadows.js';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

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
  // Adaptive quality on this host can drop mid-run and hide the band, so pin
  // full before sampling and restore the previous tier and flag at the end.
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  const check = (name, ok, detail) => {
    lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
  };

  const authored = {
    runs: wallShadowRuns(),
    decals: wallShadowDecals(wallShadowRuns()),
    count: wallShadowDecals(wallShadowRuns()).length
  };

  const api = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const e = a.environment;
    const byName = (name) => {
      let found = null;
      a.scene.traverse((o) => { if (o.name === name) found = o; });
      return found;
    };
    const group = byName('border-wall-shadows');
    const band = byName('border-wall-shadow-band');
    return {
      hasEnvironmentWallShadows: !!(e && e.wallShadows && e.wallShadowCount !== undefined),
      hasPaint: typeof (e && e.paintWallShadows) === 'function',
      getOn: typeof (e && e.wallShadowsOn) === 'boolean' ? e.wallShadowsOn : null,
      group: !!group,
      band: !!band && !!band.isInstancedMesh,
      tier: a.quality.tier
    };
  });
  check('Round 137 surface present', api.hasEnvironmentWallShadows && api.hasPaint &&
    api.group && api.band && api.getOn === true, api);

  // The built band must carry exactly the pure module's decal count: the world
  // layers the whole authored field, nothing dropped, nothing added.
  const bandInfo = await page.evaluate((n) => {
    const a = window.amazingAdventure;
    const band = a.scene.getObjectByName('border-wall-shadow-band');
    const m = band.material;
    return {
      count: band.count,
      expected: n,
      visible: Boolean(band.visible),
      opacity: m ? Math.round(m.opacity * 10000) / 10000 : null,
      renderOrder: band.renderOrder,
      materialName: m ? m.name : null
    };
  }, authored.count);
  check('the band carries exactly the module\'s decal count',
    bandInfo.count === bandInfo.expected, bandInfo);

  // The band sits on the courtyard turf: read the first and last decal world
  // positions straight from the instanceMatrix buffer and confirm they stand
  // on the grass inside the wall lines, hugging the foot the way
  // wallShadowDecals authors them.
  const bandCorners = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const band = a.scene.getObjectByName('border-wall-shadow-band');
    const raw = band.instanceMatrix.array;
    const read = (i) => {
      if (i >= band.count) return null;
      const off = i * 16;
      return { x: Math.round(raw[off + 12] * 100) / 100, z: Math.round(raw[off + 14] * 100) / 100 };
    };
    return { first: read(0), last: read(Math.max(0, band.count - 1)), count: band.count };
  });
  check('the band decals sit on the courtyard turf', !!bandCorners.first &&
    Math.abs(bandCorners.first.x) <= 17.7 && Math.abs(bandCorners.first.z) <= 17.7,
    bandCorners);

  // The aim follows wallShadowYaw for the phase's real sun: read the first
  // decal's instance matrix straight from the instanceMatrix buffer (no THREE
  // classes on window) and check its rotation against the pure module's yaw
  // for the day sun. An x-run decal needs no base turn, so its rotation is
  // Ry(yaw) * Rx(-90 deg) and its world +x column is (cos(yaw), 0, -sin(yaw)).
  const aimInfo = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const band = a.scene.getObjectByName('border-wall-shadow-band');
    const raw = band.instanceMatrix.array;
    const scale = Math.hypot(raw[4], raw[5], raw[6]);
    return {
      // Column-major: the second column is now the decal's away-from-light
      // axis, scaled by the decal's width, so it is normalised back to a unit
      // vector here.
      dx: Math.round(raw[4] / scale * 10000) / 10000,
      dy: Math.round(raw[5] / scale * 10000) / 10000,
      dz: Math.round(raw[6] / scale * 10000) / 10000
    };
  });
  // The day sun is the sun light's own position, minus the shadowCentre aim
  // offset the curve adds to the light: what remains is the authored
  // PHASE_LOOKS day sun position the band's yaw is computed from.
  const daySun = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const e = a.environment;
    const sun = e && e.sun;
    const centre = e && e.shadowCentre;
    if (!sun || !sun.position) return [0, 1, 0];
    const cx = centre && Number.isFinite(centre.x) ? centre.x : 0;
    const cz = centre && Number.isFinite(centre.z) ? centre.z : 0;
    return [sun.position.x - cx, sun.position.y, sun.position.z - cz];
  });
  const authoredYaw = wallShadowYaw(daySun, authored.decals[0].x, authored.decals[0].z);
  const aimOk = Math.abs(aimInfo.dx - Math.sin(authoredYaw)) < 1e-3 &&
    Math.abs(aimInfo.dz - Math.cos(authoredYaw)) < 1e-3 && Math.abs(aimInfo.dy) < 1e-3;
  check('the band aims away from the day sun', aimOk,
    JSON.stringify({ aim: aimInfo, authoredYaw }));

  // Every decal in the field must aim the same way: the band is one shadow
  // direction, so the away-from-light axis (column 1) carries the full width
  // and column 0 (the perpendicular in-plane axis, scaled by the squash)
  // normalised must equal (cos(yaw), 0, -sin(yaw)) for the day sun, and every
  // decal must lie flat (its y component is 0).
  const fullYaw = authoredYaw;
  const fullField = await page.evaluate((y) => {
    const a = window.amazingAdventure;
    const band = a.scene.getObjectByName('border-wall-shadow-band');
    const raw = band.instanceMatrix.array;
    const cos = Math.cos(y); const sin = Math.sin(y);
    const out = { aimed: 0, off: [] };
    for (let i = 0; i < band.count; i += 1) {
      const o = i * 16;
      const s = Math.hypot(raw[o + 4], raw[o + 5], raw[o + 6]);
      const dx = raw[o + 4] / s; const dy = raw[o + 5] / s; const dz = raw[o + 6] / s;
      if (Math.abs(dy) < 1e-3 && Math.abs(dx - sin) < 1e-3 && Math.abs(dz - cos) < 1e-3) {
        out.aimed += 1;
      } else if (out.off.length < 3) {
        out.off.push({ i, dx: Math.round(dx * 1000) / 1000, dy: Math.round(dy * 1000) / 1000,
          dz: Math.round(dz * 1000) / 1000 });
      }
    }
    return out;
  }, fullYaw);
  check('every wall decal lies flat and aims along the day sun',
    fullField.aimed === authored.count, fullField);

  // The per-phase opacity table: set the clock into each phase and read the
  // material's painted strength back. The world multiplies the phase strength
  // onto the material's base opacity of 1. The environment's own phase must
  // agree with the clock that was driven, or the sample is meaningless.
  const phaseOpacities = {};
  for (const [phase, clock] of [['day', 10], ['dusk', 80], ['night', 150]]) {
    await page.evaluate((c) => window.amazingAdventure.setClock(c), clock);
    await new Promise((r) => setTimeout(r, 80));
    phaseOpacities[phase] = await page.evaluate(() => {
      const a = window.amazingAdventure;
      const band = a.scene.getObjectByName('border-wall-shadow-band');
      return { phase: a.environment.phase, clock: a.getClock().seconds,
        opacity: band.material.opacity };
    });
  }
  const phaseOk = phaseOpacities.day.opacity === wallShadowOpacity('day') &&
    phaseOpacities.dusk.opacity === wallShadowOpacity('dusk') &&
    phaseOpacities.night.opacity === wallShadowOpacity('night') &&
    phaseOpacities.day.phase === 'day' && phaseOpacities.dusk.phase === 'dusk' &&
    phaseOpacities.night.phase === 'night';
  check('the band opacity follows wallShadowOpacity per phase', phaseOk, phaseOpacities);

  // The low tier drops the band and full brings it back; the tier and adaptive
  // flag must be restored so later suites are unaffected.
  const before = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  const tierFlip = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const band = api.scene.getObjectByName('border-wall-shadow-band');
    const read = () => ({ visible: Boolean(band && band.visible), tier: api.quality.tier,
      envOn: api.environment.wallShadowsOn });
    api.quality.set('low');
    const low = read();
    api.quality.set('full');
    const full = read();
    return { low, full };
  });
  await page.evaluate((b) => {
    window.amazingAdventure.quality.set(b.tier);
    window.amazingAdventure.quality.setAdaptive(b.adaptive);
  }, before);
  const restoredQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  check('the low tier drops the band and full brings it back',
    tierFlip.low.visible === false && tierFlip.low.tier === 'low' &&
    tierFlip.full.visible === true && tierFlip.full.tier === 'full' &&
    tierFlip.low.envOn === false && tierFlip.full.envOn === true,
    JSON.stringify(tierFlip));
  check('the band tier flip restores the tier and the adaptive flag',
    restoredQuality.tier === before.tier && restoredQuality.adaptive === before.adaptive,
    JSON.stringify({ before, restored: restoredQuality }));

  // Save a dusk screenshot as evidence the band reads against the grass.
  await page.evaluate(() => window.amazingAdventure.setClock(80));
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: resolve(outDir, 'round137-dusk.png') });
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
