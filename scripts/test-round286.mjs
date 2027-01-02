// Round 286 browser check: Cob the Lane Porter's "Porter's Round" is playable
// in the booted game.
//
// The pure module is unit-tested (tests/porterround.test.mjs), and the menus
// are walked in tests/playthrough.test.mjs, but neither proves the shipped
// page survives the whole route: Cob's menu DOM, the touch interact path, and
// the per-frame check that turns a walk in the lane in the first day after a
// dawn into the checked step. This boots the live game, seeds the state a
// finishing player arrives with (the spine done, Wren's wake walked, so Cob has
// the round to offer), takes the round through Cob's real menu, confirms a
// plain day after a day does not count, then sends the clock through night and
// dawn into day with the player in the lane so the real frame loop can count
// the crates. Then it hands the slip back through Cob's menu and checks the
// purse, the standing and the one-time flag. The screenshot is saved as
// evidence and checked by byte size only; no visual inspection is claimed.
// Run: node scripts/test-round286.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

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

  // Pin the low tier so a slow software rasteriser cannot change the run
  // mid-check; restored before exit like the round 284 check.
  const qualityBefore = await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
    return { tier: q?.tier ?? null, adaptive: q?.adaptive ?? null };
  });
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const state = api.getState();
    for (const id of s.QUEST_ORDER) state.quests[id] = 'done';
    state.quests.laneWake = 'done';
    state.quests.porterRound = 'none';
    delete state.flags.lanewakePaid;
    delete state.flags.porterroundPaid;
    api.refreshHUD();
    return {
      laneWake: state.quests.laneWake,
      porterRound: state.quests.porterRound,
      coins: state.flags.coins ?? 0,
      watch: state.reputation?.watch ?? 0
    };
  });
  check('seeded: spine and lane wake done, porter round not yet taken',
    seeded.laneWake === 'done' && seeded.porterRound === 'none', seeded);

  const closeTalk = async () => {
    if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
      await page.keyboard.press('Escape');
      await sleep(250);
    }
  };
  const talkToNpc = async (npcId) => {
    await closeTalk();
    const placed = await page.evaluate((id) => {
      const api = window.amazingAdventure;
      const npc = api.npcs.find((n) => n.id === id);
      if (!npc) return false;
      api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
      return true;
    }, npcId);
    if (!placed) return { visible: false, name: '', line: '', choices: [] };
    await sleep(400);
    return page.evaluate((id) => {
      const api = window.amazingAdventure;
      const entry = api.interactables().find((e) => e.kind === 'npc' && e.npc && e.npc.id === id);
      if (!entry) return { visible: false, name: '', line: '', choices: [] };
      entry.run();
      const d = api.getDialogue();
      return d
        ? { name: d.speaker, line: d.text, visible: true, choices: d.choices.map((c) => String(c)) }
        : { visible: false, name: '', line: '', choices: [] };
    }, npcId);
  };
  const clickChoice = async (pattern) => {
    return page.evaluate((src) => {
      const api = window.amazingAdventure;
      const d = api.getDialogue();
      if (!d) return { ok: false, labels: [] };
      const index = d.choices.findIndex((label) => new RegExp(src, 'i').test(label));
      if (index < 0) return { ok: false, labels: d.choices };
      api.choose(index);
      return { ok: true };
    }, pattern);
  };
  const readState = () => page.evaluate(() => {
    const state = window.amazingAdventure.getState();
    return {
      porterRound: state.quests.porterRound,
      coins: state.flags.coins ?? 0,
      porterroundPaid: state.flags.porterroundPaid ?? false,
      slip: Array.isArray(state.inventory) && state.inventory.includes('porter_slip'),
      watch: state.reputation?.watch ?? 0,
      area: document.body.dataset.area,
      clock: window.amazingAdventure.getClock()
    };
  });
  // Place the player in the middle of the market lane, away from any
  // interactable, so the frame loop's area check reads 'lane'.
  const standInLane = async () => {
    await page.evaluate(() => window.amazingAdventure.player.placeAt(10, -22, 0, 0));
    await sleep(400);
  };

  // --- 1. Cob offers the crate round once the lane wake is walked ----------
  const offer = await talkToNpc('cob');
  check('Cob offers the porter round once the wake is done',
    offer.visible && offer.choices.some((label) => /walk your crates/i.test(label)),
    { visible: offer.visible, choices: offer.choices, line: offer.line.slice(0, 80) });

  const accepted = await clickChoice('walk your crates');
  check('the offer is clickable', accepted.ok === true, accepted);
  await sleep(200);
  const afterAccept = await readState();
  check('taking the round steps it to started, hands over the slip and pays nothing yet',
    afterAccept.porterRound === 'started' && afterAccept.slip === true && afterAccept.coins === seeded.coins
    && afterAccept.porterroundPaid === false,
    { afterAccept, seededCoins: seeded.coins });
  await closeTalk();

  // --- 2. A day after a day does not count ---------------------------------
  await standInLane();
  const inLane = await readState();
  check('the player is in the lane for the count', inLane.area === 'lane', { area: inLane.area });

  // Through the night to a plain day (40 s), whose previous reading is night,
  // then round the clock again through the day: a second day is not the first
  // day after a dawn and must not close the round.
  await page.evaluate(() => window.amazingAdventure.setClock(150));
  await sleep(400);
  await page.evaluate(() => window.amazingAdventure.setClock(40));
  await sleep(500);
  await page.evaluate(() => window.amazingAdventure.setClock(20));
  await sleep(400);
  await page.evaluate(() => window.amazingAdventure.setClock(40));
  await sleep(500);
  const byDay = await readState();
  const readingsAfterDay = await page.evaluate(() => window.amazingAdventure.mapReadings());
  check('a second day in the lane does not close the round',
    byDay.porterRound === 'started',
    { porterRound: byDay.porterRound, readings: readingsAfterDay });

  // --- 3. The first day after a dawn: the frame loop counts the crates ------
  // Night, then dawn (clock 8 inside the dawn window), then day (clock 40):
  // the frame loop sees the dawn reading and then the day whose previous
  // reading was dawn, and records the count.
  await page.evaluate(() => window.amazingAdventure.setClock(150));
  await sleep(500);
  await page.evaluate(() => window.amazingAdventure.setClock(8));
  await sleep(600);
  await page.evaluate(() => window.amazingAdventure.setClock(40));
  await sleep(700);
  const byDawnDay = await readState();
  const readingsAfterCheck = await page.evaluate(() => window.amazingAdventure.mapReadings());
  check('walking the lane in the day after a dawn steps the round to checked',
    byDawnDay.porterRound === 'checked',
    { porterRound: byDawnDay.porterRound, readings: readingsAfterCheck });
  await page.screenshot({ path: resolve(pwDir, 'round286-porter.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round286-porter.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round286-porter.png')).size });

  // --- 4. Cob takes the slip and pays for the round once --------------------
  const report = await talkToNpc('cob');
  const handLabel = report.choices.find((label) => /crates are standing/i.test(label)) || '';
  check('Cob opens on the count and offers the report for 2 coins',
    report.visible && /crates are standing/i.test(handLabel) && /\(2 coins\)/.test(handLabel),
    { visible: report.visible, choices: report.choices, line: report.line.slice(0, 80) });

  const handed = await clickChoice('crates are standing');
  check('the report choice is clickable', handed.ok === true, handed);
  await sleep(200);
  const afterFinish = await readState();
  const line = await page.evaluate(() => window.amazingAdventure.getDialogue()?.text ?? '');
  check('the report closes the round, pays two coins once, marks it paid and takes the slip',
    afterFinish.porterRound === 'done' && afterFinish.coins === seeded.coins + 2
    && afterFinish.porterroundPaid === true && afterFinish.slip === false
    && afterFinish.watch === seeded.watch + 4,
    { afterFinish, seededCoins: seeded.coins, seededWatch: seeded.watch, line: line.slice(0, 100) });
  check('Cob speaks his thanks about the two coins', /two coins/i.test(line), { line: line.slice(0, 120) });
  await closeTalk();

  // --- 5. The tail node is back to the idle block, with no offer left --------
  const tail = await talkToNpc('cob');
  check('after the round Cob returns to his idle block with no offer left',
    tail.visible && !tail.choices.some((label) => /walk your crates|crates are standing/i.test(label)),
    { choices: tail.choices.length });
  await closeTalk();

  check('no page errors during the round', pageErrors.length === 0, { pageErrors });

  // Restore the quality tier the game was in before the check.
  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    // Tier first, then the adaptive flag: set() pins the tier, so applying
    // it last would undo an adaptive restore.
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
  lines.push(`FAIL round 286 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
