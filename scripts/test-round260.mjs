// Round 260 browser check: the describe key speaks the standing rainwater in
// the plaza's hollows. Round 259 taught the key the soaked paving on the
// plaza; the puddle field the eye sees is a separate thing, and the key never
// named the water a blind player would step through. Boots the real game and
// checks:
//   1. the pure rule is right at the node side (standing water at t=75, silent
//      at t=0 and at the residue clock t=105, silent on the lane);
//   2. on the plaza at the dusk peak describe() says the soaked paving then
//      the standing water, with no double space;
//   3. on the plaza at the night peak water stands too; a dry clock and a
//      residue clock are quiet about it;
//   4. in the lane the standing-water sentence never appears;
//   5. describe() agrees with puddleSentence(clock, area) across a sweep;
//   6. the standing-water sentence follows the player's spot (plaza -> lane
//      -> plaza);
//   7. the spoken sentence agrees with the visible 'meadow-puddles' mesh on
//      the full tier (visible and spoken at t=75, hidden and silent at t=0);
//   8. a screenshot is saved by byte size and no page errors occur.
// Run: node scripts/test-round260.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import { puddleSentence, PUDDLE_STANDING } from '../src/puddleannounce.js';
import { surfaceWetness, WETNESS_THRESHOLD } from '../src/wetness.js';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
let page = null;

try {
  // --- 0. the pure rule (node side) --------------------------------------------
  const wet75 = surfaceWetness(75);
  const pureOk = puddleSentence(75, 'plaza') === PUDDLE_STANDING &&
    puddleSentence(0, 'plaza') === '' &&
    puddleSentence(105, 'plaza') === '' &&
    puddleSentence(75, 'lane') === '' &&
    wet75 >= WETNESS_THRESHOLD;
  check('the pure puddle rule speaks on the plaza while the open floor is wet', pureOk,
    { wet75, dusk: puddleSentence(75, 'plaza'), dry: puddleSentence(0, 'plaza'), residue: puddleSentence(105, 'plaza') });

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

  // --- 1. the plaza at the dusk peak -------------------------------------------
  const plaza = await page.evaluate((standing) => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const night = at(135);
    const dry0 = at(0);
    const residue = at(105);
    const iPaving = dusk.indexOf('The paving is soaked with rain.');
    const iStanding = dusk.indexOf(standing);
    return {
      duskStanding: iStanding >= 0,
      duskOrder: iPaving >= 0 && iPaving < iStanding,
      duskDouble: dusk.includes('  '),
      nightStanding: night.includes(standing),
      dryQuiet: !/Rainwater/.test(dry0),
      residueQuiet: !/Rainwater/.test(residue)
    };
  }, PUDDLE_STANDING);
  check('on the plaza at the dusk peak describe() says the soaked paving then the standing water',
    plaza.duskStanding && plaza.duskOrder && !plaza.duskDouble, plaza);
  check('on the plaza the night peak holds water too, and a dry or residue clock is quiet about it',
    plaza.nightStanding && plaza.dryQuiet && plaza.residueQuiet, plaza);

  // --- 2. the lane never hears the plaza's standing water ----------------------
  const lane = await page.evaluate((standing) => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    const at = (t) => { api.setClock(t); return api.describe(); };
    const dusk = at(75);
    const night = at(135);
    return {
      laneDamp: dusk.includes('The cobbles are damp under the roof.'),
      anyStanding: dusk.includes(standing) || night.includes(standing)
    };
  }, PUDDLE_STANDING);
  check('in the lane the standing-water sentence never appears', lane.laneDamp && !lane.anyStanding, lane);

  // --- 3. sweep agreement with the pure rule -----------------------------------
  const sweep = await page.evaluate(async (standing) => {
    const api = window.amazingAdventure;
    const { puddleSentence: pure } = await import('./src/puddleannounce.js');
    const bad = [];
    const times = [0, 5, 15, 30, 45, 60, 65, 75, 90, 105, 120, 135, 150, 165, 180 + 75];
    for (const [x, z, area] of [[0, 0, 'plaza'], [10, -21, 'lane']]) {
      api.player.placeAt(x, z, 0, 0);
      for (const t of times) {
        api.setClock(t);
        const text = api.describe();
        const want = pure(t, area);
        if (want) {
          if (!text.includes(want)) bad.push({ area, t, missing: want });
        } else if (text.includes(standing)) {
          bad.push({ area, t, unexpected: true });
        }
      }
    }
    return { bad: bad.slice(0, 5), count: bad.length };
  }, PUDDLE_STANDING);
  check('describe agrees with puddleSentence(clock, area) across a sweep', sweep.count === 0, sweep);

  // --- 4. the sentence follows the player's spot --------------------------------
  const spot = await page.evaluate((standing) => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(0, 0, 0, 0);
    const open = api.describe();
    api.player.placeAt(10, -21, 0, 0);
    const inside = api.describe();
    const insideArea = api.areaAt();
    api.player.placeAt(0, 0, 0, 0);
    const back = api.describe();
    return {
      openStanding: open.includes(standing),
      insideStanding: inside.includes(standing),
      insideArea,
      backStanding: back.includes(standing)
    };
  }, PUDDLE_STANDING);
  check('the standing-water sentence follows the player spot: plaza, lane, plaza again',
    spot.openStanding && !spot.insideStanding && spot.insideArea === 'lane' && spot.backStanding, spot);

  // --- 5. spoken and visible agree on the full tier -----------------------------
  const seen = await page.evaluate((standing) => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    api.setClock(75);
    let mesh = null;
    api.scene.traverse((o) => { if (o && o.name === 'meadow-puddles') mesh = o; });
    const wantMesh = Boolean(mesh);
    const wetVisible = mesh ? Boolean(mesh.visible) : null;
    const wetSpoken = api.describe().includes(standing);
    api.setClock(0);
    const dryVisible = mesh ? Boolean(mesh.visible) : null;
    const drySpoken = api.describe().includes(standing);
    api.setClock(75);
    return { wantMesh, wetVisible, wetSpoken, dryVisible, drySpoken, tier: api.quality.tier };
  }, PUDDLE_STANDING);
  check('the spoken water agrees with the visible puddle mesh on the full tier',
    seen.wantMesh && seen.wetVisible === true && seen.wetSpoken === true &&
    seen.dryVisible === false && seen.drySpoken === false, seen);

  // --- 6. screenshot and page errors --------------------------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.player.placeAt(0, 0, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round260-puddle-describe.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round260-puddle-describe.png', bytes });
  check('no page errors', pageErrors.length === 0, { pageErrors });
} catch (e) {
  lines.push(`FAIL exception ${JSON.stringify({ message: String(e?.message ?? e) })}`);
} finally {
  try { await page?.close(); } catch { /* closing is best-effort */ }
  try { await close(); } catch { /* closing is best-effort */ }
  try { await server.stop(); } catch { /* closing is best-effort */ }
}

const failed = lines.filter((l) => l.startsWith('FAIL')).length;
for (const line of lines) console.log(line);
console.log(`${lines.length - failed}/${lines.length} PASS`);
process.exitCode = failed ? 1 : 0;
