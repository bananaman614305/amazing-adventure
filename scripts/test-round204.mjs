// Round 204 browser check: the ledger and arrears gossip reaches the panel.
//
// Round 204 adds five ambient scripts to src/ambient.js — ledger_recovered,
// ledger_named, ledger_covered, arrears_paid and arrears_forgiven — so the cast
// now talks about how the player settled Wren's ledger and the lane's arrears.
// A script sitting in the bank proves nothing on its own: the words still have
// to survive buildExchange, the debug staging seam, the earshot test and the
// lane-carries framing before a player standing in the lane can read them.
// This check walks real state to each key in Node, boots the live game, and
// stages each new exchange through api.debugRenderOverheard at a lane workspot
// (and, for one key, deliberately off it) to prove the panel shows the lines,
// with the carries caption only where the player is actually standing at the
// work. No visual inspection is claimed: the screenshot is saved as evidence
// that the exchange was on screen and is checked by byte size only.
// Run: node scripts/test-round204.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';
import { buildExchange, scriptKeyFor, SCRIPTS } from '../src/ambient.js';
import {
  createInitialState, startLedger, hearLedgerRumour, recoverLedger,
  returnLedger, startArrears, deliverArrears
} from '../src/state.js';
import { LANE_CARRIES_SPOTS, CARRIES_LINE, CARRIES_RANGE, laneCarries } from '../src/lanecarries.js';

const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

// --- 0. Walk real state to each new key and build its exchange in Node -------
// The walks mirror how a player reaches each stage: the ledger needs a warm
// Market tier to start, recovered stops with the book in hand, named/covered
// return it to Wren, and the arrears outcomes follow a named ledger.
const NAMES = { mara: 'Mara', halden: 'Halden' };
const PAIR = { a: { id: 'mara' }, b: { id: 'halden' } };

const ledgerWalk = (settle) => {
  const state = createInitialState();
  startLedger(state, 'warm');
  hearLedgerRumour(state);
  recoverLedger(state);
  if (settle) returnLedger(state, settle);
  return state;
};
const arrearsWalk = (choice) => {
  const state = ledgerWalk('name');
  startArrears(state);
  deliverArrears(state, choice);
  return state;
};

const WALK_TO_KEY = {
  ledger_recovered: () => ledgerWalk(null),
  ledger_named: () => ledgerWalk('name'),
  ledger_covered: () => ledgerWalk('cover'),
  arrears_paid: () => arrearsWalk('pay'),
  arrears_forgiven: () => arrearsWalk('forgive')
};

const exchanges = {};
for (const key of Object.keys(WALK_TO_KEY)) {
  const state = WALK_TO_KEY[key]();
  const builtKey = scriptKeyFor(state, 'day');
  const built = buildExchange({ state, phase: 'day', a: PAIR.a, b: PAIR.b, names: NAMES });
  exchanges[key] = built;
  const wantTexts = (SCRIPTS[key] || []).map(([, text]) => text);
  check(`node: state walk builds the ${key} exchange`,
    builtKey === key
      && built.length === 3
      && built.every((line, i) => line.text === wantTexts[i])
      && built.map((l) => l.speakerId).join() === 'mara,halden,mara'
      && built.every((l) => l.speakerName === NAMES[l.speakerId]),
    { key: builtKey, lines: built.length, speakers: built.map((l) => l.speakerName), first: built[0]?.text?.slice(0, 50) });
}

// Seed geometry, derived from the shipped constants rather than hard-coded:
// the pair stands 1 m east of the first workspot with the player on the spot
// itself (carrying), and the off-spot player stands 3.5 m west of the pair —
// inside the 5 m earshot both canOverhear and CARRIES_RANGE use, but 2.5 m
// from the spot centre, outside every workspot radius there.
const spot = LANE_CARRIES_SPOTS[0];
const SPEAKER_POS = { x: spot.x + 1, z: spot.z };
const AT_SPOT = { x: spot.x, z: spot.z };
const OFF_SPOT = { x: SPEAKER_POS.x - 3.5, z: spot.z };
check('node: seed geometry carries on the workspot and not 3.5 m west of the pair',
  laneCarries(AT_SPOT, SPEAKER_POS).carries === true
    && laneCarries(OFF_SPOT, SPEAKER_POS).carries === false
    && Math.hypot(SPEAKER_POS.x - OFF_SPOT.x, SPEAKER_POS.z - OFF_SPOT.z) <= CARRIES_RANGE,
  {
    spot: spot.id,
    atSpot: laneCarries(AT_SPOT, SPEAKER_POS),
    offSpot: laneCarries(OFF_SPOT, SPEAKER_POS),
    earshotDistance: Math.hypot(SPEAKER_POS.x - OFF_SPOT.x, SPEAKER_POS.z - OFF_SPOT.z)
  });

// Stage one exchange through the real panel path: player and NPC groups are
// seeded as round 168 seeds them, then the index is parked on the last line
// so all three lines render at once (the panel shows lines up to the current
// index), with the timer reset so the exchange cannot finish and hide itself
// before the DOM is read.
const stageExchange = async (page, exchange, playerPos) => page.evaluate(({ exchange: linesToStage, player, speaker }) => {
  const api = window.amazingAdventure;
  api.player.position.set(player.x, api.player.position.y, player.z);
  api.npcs.forEach((n) => {
    if (n.group?.userData?.npcId) n.group.position.set(speaker.x, n.group.position.y, speaker.z);
  });
  api.debugRenderOverheard(linesToStage);
  api.ambient.index = linesToStage.length - 1;
  api.ambient.timer = 0;
  api.renderAmbient();
  return { frame: api.overheardFrame() };
}, { exchange, player: { x: playerPos.x, z: playerPos.z }, speaker: SPEAKER_POS });

const readPanel = (page) => page.evaluate(() => {
  const api = window.amazingAdventure;
  const panel = document.querySelector('#overheard');
  const linesEl = document.querySelector('#overheard-lines');
  const carryEl = panel?.querySelector('.overheard-line.carries');
  return {
    hidden: panel?.hidden ?? null,
    panelText: (panel?.textContent || '').replace(/\s+/g, ' ').trim(),
    linesText: (linesEl?.textContent || '').replace(/\s+/g, ' ').trim(),
    wordLines: panel?.querySelectorAll('.overheard-line:not(.carries)')?.length ?? 0,
    hasCarry: !!carryEl,
    carryText: carryEl?.textContent ?? null,
    frame: api.overheardFrame()
  };
});

const foundLines = (read, exchange) => exchange.map((l) => read.panelText.includes(l.text));

const server = await startServer();
const { browser, close } = await launchBrowser();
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
  await page.click('#play').catch(() => {});
  await sleep(600);

  // Pin dusk and the full tier (round 175's precedent) so a slow software
  // rasteriser cannot drop adaptive quality mid-check; the previous tier and
  // adaptive flag are restored before exit.
  const qualityBefore = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const before = { tier: api.quality.tier, adaptive: api.quality.adaptive };
    api.setClock(75); // dusk
    if (api.quality.setAdaptive) api.quality.setAdaptive(false);
    if (api.quality.set) api.quality.set('full');
    return before;
  });

  // --- 1. ledger_covered at a lane workspot: words plus the carries frame ---
  const coveredExchange = exchanges.ledger_covered;
  const coveredStage = await stageExchange(page, coveredExchange, AT_SPOT);
  await sleep(300);
  const covered = await readPanel(page);
  const coveredFound = foundLines(covered, coveredExchange);
  check('ledger_covered reaches the panel at a workspot, framed by the lane',
    covered.hidden === false
      && coveredFound.every(Boolean)
      && covered.panelText.includes('Mara') && covered.panelText.includes('Halden')
      && covered.wordLines === 3
      && covered.frame.carries === true
      && covered.hasCarry === true
      && covered.carryText === CARRIES_LINE,
    {
      hidden: covered.hidden, found: coveredFound, wordLines: covered.wordLines,
      frame: covered.frame, stageFrame: coveredStage.frame, carryText: covered.carryText
    });

  const shot = resolve(pwDir, 'round204-ledger-gossip.png');
  await page.screenshot({ path: shot });
  check('screenshot saved while the new-key exchange shows at the workspot (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: shot, size: statSync(shot).size });

  // --- 2. arrears_forgiven off the workspot: same words, no frame -----------
  // The pair stays seeded; the player stands inside earshot but off every
  // workspot, so the panel must show the lines without the carries caption —
  // the gossip is heard, just not framed as lane talk.
  const forgivenExchange = exchanges.arrears_forgiven;
  await stageExchange(page, forgivenExchange, OFF_SPOT);
  await sleep(300);
  const offSpot = await readPanel(page);
  const forgivenFound = foundLines(offSpot, forgivenExchange);
  check('arrears_forgiven reaches the panel off the workspot without the lane frame',
    offSpot.hidden === false
      && forgivenFound.every(Boolean)
      && offSpot.wordLines === 3
      && offSpot.hasCarry === false
      && offSpot.frame.carries === false,
    {
      hidden: offSpot.hidden, found: forgivenFound, wordLines: offSpot.wordLines,
      hasCarry: offSpot.hasCarry, frame: offSpot.frame
    });

  // --- 3. The remaining keys at the workspot --------------------------------
  for (const key of ['ledger_recovered', 'ledger_named', 'arrears_paid']) {
    const exchange = exchanges[key];
    await stageExchange(page, exchange, AT_SPOT);
    await sleep(300);
    const read = await readPanel(page);
    const found = foundLines(read, exchange);
    check(`${key} reaches #overheard-lines at the workspot`,
      read.hidden === false && found.every(Boolean) && read.wordLines === 3 && read.frame.carries === true,
      { hidden: read.hidden, found, wordLines: read.wordLines, frame: read.frame });
  }

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));

  // --- 4. Restore the quality tier and adaptive flag pinned at the start ----
  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    if (api.quality.set) api.quality.set(before.tier);
    if (api.quality.setAdaptive) api.quality.setAdaptive(before.adaptive);
    return { tier: api.quality.tier, adaptive: api.quality.adaptive };
  }, qualityBefore);
  check('quality tier and adaptive flag restored after the round',
    restored.tier === qualityBefore.tier && restored.adaptive === qualityBefore.adaptive,
    { before: qualityBefore, restored });

  await page.close();
  page = null;
} catch (error) {
  lines.push(`FAIL round 204 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
