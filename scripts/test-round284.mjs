// Round 284 browser check: Wren's dawn "Lane Wake" round is playable in the
// booted game.
//
// The pure module is unit-tested (tests/lanewake.test.mjs), and the real menus
// are walked end to end in tests/playthrough.test.mjs, but neither proves the
// words and the frame loop survive the shipped page: the Wren dialogue DOM,
// the touch interact path, and the per-frame dawn check that turns a walk in
// the lane at first light into the walked step. This check boots the live
// game, seeds the state a finishing player arrives with (the spine done, so
// the arrears are settled and Wren has the round to offer), takes the round
// through Wren's real menu, sets the clock to night and then to dawn with the
// player in the lane, and lets the real frame loop do the walking. Then it
// hands the report back through Wren's menu. The screenshot is saved as
// evidence and checked by byte size only; no visual inspection is claimed.
// Run: node scripts/test-round284.mjs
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

  // Pin the full tier so a slow software rasteriser cannot change the run
  // mid-check; restored before exit like the round 204/205 checks.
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
    state.quests.laneWake = 'none';
    delete state.flags.lanewakePaid;
    api.refreshHUD();
    return {
      arrears: state.quests.arrears,
      laneWake: state.quests.laneWake,
      coins: state.flags.coins ?? 0
    };
  });
  check('seeded: spine done, dawn round not yet taken',
    seeded.arrears === 'done' && seeded.laneWake === 'none', seeded);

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
      laneWake: state.quests.laneWake,
      coins: state.flags.coins ?? 0,
      lanewakePaid: state.flags.lanewakePaid ?? false,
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

  // --- 1. Wren offers the dawn round once the arrears are settled -----------
  const offer = await talkToNpc('wren');
  check('Wren offers the dawn round in the done branch',
    offer.visible && offer.choices.some((label) => /walk it for you/i.test(label)),
    { visible: offer.visible, choices: offer.choices });

  const accepted = await clickChoice('walk it for you');
  check('the wake choice is clickable', accepted.ok === true, accepted);
  await sleep(200);
  const afterAccept = await readState();
  check('taking the round steps it to started and pays nothing yet',
    afterAccept.laneWake === 'started' && afterAccept.coins === seeded.coins && afterAccept.lanewakePaid === false,
    { afterAccept, seededCoins: seeded.coins });
  await closeTalk();

  // --- 2. The act is a walk in the lane at dawn after a night ---------------
  await standInLane();
  const inLane = await readState();
  check('the player is in the lane for the act', inLane.area === 'lane', { area: inLane.area });

  // Daytime at 40 s, with the previous reading day: not a dawn, so the round
  // must not close. First move the world through night so the marker is night.
  await page.evaluate(() => window.amazingAdventure.setClock(150));
  await sleep(400);
  await page.evaluate(() => window.amazingAdventure.setClock(40));
  await sleep(400);
  const byDay = await readState();
  check('a daytime walk in the lane does not close the round',
    byDay.laneWake === 'started', { laneWake: byDay.laneWake, clock: byDay.clock.seconds });

  // Night, then dawn (wrapped clock 8 inside the dawn window): the reading
  // before is night, so the frame loop records the walk.
  await page.evaluate(() => window.amazingAdventure.setClock(150));
  await sleep(400);
  await page.evaluate(() => window.amazingAdventure.setClock(8));
  await sleep(600);
  const byDawn = await readState();
  check('walking the lane at dawn after a night steps the round to walked',
    byDawn.laneWake === 'walked', { laneWake: byDawn.laneWake, clock: byDawn.clock });
  await page.screenshot({ path: resolve(pwDir, 'round284-lanewake-walked.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round284-lanewake-walked.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round284-lanewake-walked.png')).size });

  // --- 3. Wren takes the report and pays for the round -------------------------
  const report = await talkToNpc('wren');
  check('Wren opens on the walk and offers the report',
    report.visible && report.choices.some((label) => /stalls were open/i.test(label)),
    { visible: report.visible, choices: report.choices });

  const handed = await clickChoice('stalls were open');
  check('the report choice is clickable', handed.ok === true, handed);
  await sleep(200);
  const afterFinish = await readState();
  const line = await page.evaluate(() => window.amazingAdventure.getDialogue()?.text ?? '');
  check('the report closes the round, pays two coins once and marks it paid',
    afterFinish.laneWake === 'done' && afterFinish.coins === seeded.coins + 2 && afterFinish.lanewakePaid === true,
    { afterFinish, seededCoins: seeded.coins, line: line.slice(0, 100) });
  await closeTalk();

  // --- 4. The tail node is back to the idle block, with no offer left --------
  const tail = await talkToNpc('wren');
  check('after the round Wren returns to her idle block with no wake offer',
    tail.visible && !tail.choices.some((label) => /walk it for you|stalls were open/i.test(label)),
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
  lines.push(`FAIL round 284 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
