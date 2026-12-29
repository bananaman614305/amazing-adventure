// Round 244 browser check: the overheard conversation answers on screen.
//
// The overheard panel only shows inside earshot (canOverhear, 5 m), so a player
// standing nearby who has not walked over has no reason to know a conversation
// exists: nothing on screen marks a running exchange. This round adds a soft
// marker sphere above the nearer in-earshot speaker. This boots the real game
// and checks, through the real page:
//   1. a staged exchange near the player shows the marker and api.ambientPlay
//      reports audible, and the mesh follows the nearer speaker;
//   2. walking beyond earshot hides the marker and the panel together — the
//      marker can never promise talk the words do not show;
//   3. walking back brings both back;
//   4. an empty exchange never shows the marker;
//   5. the low tier drops the marker even when the exchange is audible;
//   6. hostile ambient state (a speaker that resolves to nobody) never throws
//      or shows a marker;
//   7. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round244.mjs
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
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();

// Stages a mara/halden exchange with the player near mara, exactly the way the
// game fills the ambient state when a conversation starts (round 151's path).
const stageExchange = async (page) => page.evaluate(async () => {
  const api = window.amazingAdventure;
  const { buildExchange } = await import('./src/ambient.js');
  const state = api.getState();
  api.resetAmbient();
  const mara = api.npcs.find((n) => n.id === 'mara');
  const halden = api.npcs.find((n) => n.id === 'halden');
  const names = Object.fromEntries(api.npcs.map((n) => [n.id, n.name]));
  const lines = buildExchange({
    state,
    phase: api.getClock().phase,
    a: { id: mara.id },
    b: { id: halden.id },
    names
  });
  api.ambient.lines = lines;
  api.ambient.speakerIds = [mara.id, halden.id];
  api.ambient.index = 0;
  api.ambient.spokenIndex = -1;
  api.player.placeAt(mara.group.position.x + 1.2, mara.group.position.z + 1.2, 0, 0);
  return { lines: lines.length, mara: { x: mara.group.position.x, z: mara.group.position.z } };
});

const markerRead = (page) => page.evaluate(() => {
  const api = window.amazingAdventure;
  const mesh = api.scene.getObjectByName('ambient-marker');
  return {
    audible: api.ambientPlay.audible(),
    range: api.ambientPlay.EARSHOT_RANGE,
    visible: mesh ? mesh.visible : null,
    at: mesh ? { x: mesh.position.x, z: mesh.position.z } : null
  };
});

try {
  const pageErrors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // --- 1. a nearby exchange shows the marker above the nearer speaker -------
  const staged = await stageExchange(page);
  await sleep(900); // let the frame loop move and show the marker
  const near = await markerRead(page);
  const panelNear = await page.evaluate(() => ({
    hidden: document.getElementById('overheard').hidden,
    text: document.getElementById('overheard-lines').textContent
  }));
  const closeToMara = near.at && Math.hypot(near.at.x - staged.mara.x, near.at.z - staged.mara.z) < 3;
  check('an in-earshot exchange shows the marker above the nearer speaker',
    near.audible === true && near.range === 5 && near.visible === true && closeToMara &&
    !panelNear.hidden && panelNear.text.length > 10,
    { audible: near.audible, range: near.range, visible: near.visible, at: near.at, closeToMara, panel: panelNear.text.slice(0, 60) });

  // --- 2. walking beyond earshot hides marker and panel together ------------
  await page.evaluate(() => window.amazingAdventure.player.placeAt(60, 60, 0, 0));
  await sleep(700);
  const far = await markerRead(page);
  const panelFar = await page.evaluate(() => document.getElementById('overheard').hidden);
  check('walking beyond earshot hides the marker and the panel together',
    far.audible === false && far.visible === false && panelFar === true,
    { audible: far.audible, visible: far.visible, panelHidden: panelFar });

  // --- 3. walking back brings both back --------------------------------------
  // Back to the same near-mara spot the exchange was staged from.
  await page.evaluate((mara) => {
    window.amazingAdventure.player.placeAt(mara.x + 1.2, mara.z + 1.2, 0, 0);
  }, staged.mara);
  await sleep(700);
  const back = await markerRead(page);
  check('walking back brings the marker back',
    back.audible === true && back.visible === true,
    { audible: back.audible, visible: back.visible, at: back.at });

  // --- 4. an empty exchange never shows the marker ---------------------------
  await page.evaluate(() => {
    window.amazingAdventure.resetAmbient();
  });
  await sleep(700);
  const empty = await markerRead(page);
  check('an empty exchange never shows the marker',
    empty.audible === false && empty.visible === false,
    { audible: empty.audible, visible: empty.visible });

  // --- 5. the low tier drops the marker even when the exchange is audible ----
  await stageExchange(page);
  await page.evaluate(() => window.amazingAdventure.quality.set('low'));
  await sleep(700);
  const low = await markerRead(page);
  check('the low tier hides the marker even when the exchange is audible',
    low.audible === true && low.visible === false,
    { audible: low.audible, visible: low.visible });
  await page.evaluate(() => window.amazingAdventure.quality.set('full'));
  await sleep(700);
  const fullAgain = await markerRead(page);
  check('back on full the marker reappears',
    fullAgain.audible === true && fullAgain.visible === true,
    { audible: fullAgain.audible, visible: fullAgain.visible });

  // --- 6. hostile ambient state never throws and never marks -----------------
  // A realistic hostile path: an exchange whose speaker resolves to nobody in
  // the cast. exchangeSpeakers yields nothing, ambientAudible says false, and
  // the marker stays hidden — while renderAmbient runs without complaint.
  const threw = await page.evaluate(() => {
    try {
      window.amazingAdventure.ambient.lines = [{ speakerId: 'nobody', text: 'x' }];
      window.amazingAdventure.renderAmbient();
      return false;
    } catch { return true; }
  });
  await sleep(700);
  const hostile = await markerRead(page);
  check('hostile ambient state never throws and never marks',
    threw === false && hostile.audible === false && hostile.visible === false,
    { threw, audible: hostile.audible, visible: hostile.visible });

  // --- 7. screenshot and page errors -----------------------------------------
  await page.evaluate(() => {
    window.amazingAdventure.resetAmbient();
    window.amazingAdventure.player.placeAt(0, -14.5, 0, 0);
    window.amazingAdventure.setClock(87);
  });
  await sleep(400);
  await page.screenshot({ path: resolve(pwDir, 'round244-ambient-marker.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round244-ambient-marker.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round244-ambient-marker.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 244 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}