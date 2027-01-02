// Round 292 browser check: Sable's terrace reaction to the hitched lane bunting.
// Round 267 let the player hitch Oswin's rope taut across the lane's middle
// bunting strand; round 291 made the ending remember it, and round 292 gives
// Sable the line the terrace can see: the strand hangs square. The pure
// contract lives in tests/terrace.test.mjs; this check proves the shipped page
// shows the same thing: no hitch, no menu entry; the rope hitched through the
// real round-267 path puts "Who fixed the bunting?" at the end of Sable's
// terrace menu with no quest row written; with the coin it comes after the
// coin; with a quest reaction live the quest leads; and clearing the flag
// silences it again.
// Run: node scripts/test-round292.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

async function talkTo(page, id) {
  const placed = await page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const npc = api.npcs.find((n) => n.id === npcId);
    if (!npc) return false;
    api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
    return true;
  }, id);
  if (!placed) return null;
  await sleep(350);
  if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
    await page.keyboard.press('Escape');
    await sleep(250);
  }
  return page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const entry = api.interactables().find((e) => e.kind === 'npc' && e.npc && e.npc.id === npcId);
    if (!entry) return null;
    entry.run();
    return api.getDialogue();
  }, id);
}

async function chooseBy(page, pattern) {
  return page.evaluate((src) => {
    const api = window.amazingAdventure;
    const d = api.getDialogue();
    if (!d) return null;
    const re = new RegExp(src);
    const index = d.choices.findIndex((label) => re.test(label));
    if (index < 0) return { missing: true, choices: d.choices };
    api.choose(index);
    return api.getDialogue();
  }, pattern);
}

async function closeTalk(page) {
  if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
    await page.keyboard.press('Escape');
    await sleep(250);
  }
}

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

  const qualityBefore = await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
    return { tier: q?.tier ?? null, adaptive: q?.adaptive ?? null };
  });

  // A fresh mid-day plaza, terrace visited, no hitch yet.
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const t = await import('./src/terrace.js');
    const st = api.getState();
    delete st.flags.laneBuntingHitched;
    delete st.flags.fountainWish;
    t.visitTerrace(st);
    api.setClock(43200);
    api.player.placeAt(0, 2.6, Math.PI, 0);
    api.refreshHUD();
    return { seen: t.seenTerrace(st), hitch: st.flags.laneBuntingHitched ?? null, phase: api.getClock().phase };
  });
  await sleep(400);

  // --- 1. No hitch: no bunting reaction and no bunting choice in Sable's menu.
  const before = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    return {
      line: t.terraceReaction(api.getState(), t.BUNTING_REACTION),
      listed: t.terraceReactions(api.getState()).some((r) => r.quest === t.BUNTING_REACTION)
    };
  });
  check('before the hitch there is no bunting terrace reaction',
    before.line === '' && before.listed === false, before);

  const freshTalk = await talkTo(page, 'sable');
  check('before the hitch Sable’s terrace menu does not mention the bunting',
    freshTalk !== null && !freshTalk.choices.some((c) => /bunting/i.test(c)),
    { choices: freshTalk?.choices ?? null });
  await closeTalk(page);

  // --- 2. Hitch the rope through the real round-267 path.
  const hitched = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.inventory = [...(state.inventory || []), 'rope'];
    const point = api.buntingRepair.buntingRepairPoint();
    const r = api.buntingRepair.hitchRope(state, point);
    return { changed: r?.changed === true, flag: api.getState().flags.laneBuntingHitched === true,
      done: api.buntingRepair.buntingRepairDone(api.getState()) };
  });
  check('the rope is hitched through the round-267 path and the flag is strictly true',
    hitched.changed === true && hitched.flag === true && hitched.done === true, hitched);

  const afterHitch = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    const list = t.terraceReactions(api.getState());
    return {
      line: t.terraceReaction(api.getState(), t.BUNTING_REACTION),
      label: t.REACTION_LABELS[t.BUNTING_REACTION] ?? null,
      list: list.map((r) => r.quest),
      last: list[list.length - 1]?.quest ?? null,
      questRow: api.getState().quests.buntingTaut ?? null
    };
  });
  check('the hitched bunting becomes the last terrace reaction, with no quest row',
    afterHitch.last === 'buntingTaut' && /bunting/i.test(afterHitch.line) && /lane/i.test(afterHitch.line)
      && afterHitch.questRow === null,
    { list: afterHitch.list, line: afterHitch.line.slice(0, 90), questRow: afterHitch.questRow });

  const sawTalk = await talkTo(page, 'sable');
  const label = afterHitch.label || '';
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const buntChoice = await chooseBy(page, escaped);
  check('Sable answers the bunting choice from the terrace menu',
    sawTalk !== null && label.length > 0 && sawTalk.choices.includes(label)
      && buntChoice !== null && !buntChoice.missing
      && /bunting/i.test(buntChoice.text) && /lane/i.test(buntChoice.text),
    { choices: sawTalk?.choices ?? null, label, reply: buntChoice?.text?.slice(0, 120) ?? null });
  await closeTalk(page);

  // --- 3. With a quest reaction live the quest leads and the bunting follows.
  await page.evaluate(async () => {
    const st = await import('./src/state.js');
    st.setQuestStep(window.amazingAdventure.getState(), 'toll', 'started');
  });
  const bothTalk = await talkTo(page, 'sable');
  const tollIndex = bothTalk ? bothTalk.choices.indexOf('What about the toll house?') : -1;
  const buntIndex = bothTalk ? bothTalk.choices.indexOf(label) : -1;
  check('with a quest reaction live the quest choice leads and the bunting follows it',
    bothTalk !== null && tollIndex === 0 && buntIndex === 1,
    { choices: bothTalk?.choices?.slice(0, 3) ?? null, tollIndex, buntIndex });
  await closeTalk(page);
  await page.evaluate(async () => {
    const st = await import('./src/state.js');
    st.setQuestStep(window.amazingAdventure.getState(), 'toll', 'none');
  });

  // --- 4. With the coin tossed too the coin comes first, the hitch second.
  const ordered = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    api.getState().flags.coins = 3;
    const r = api.fountainWish.perform();
    const list = t.terraceReactions(api.getState()).map((x) => x.quest);
    api.getState().flags.coins = 0;
    return { tossed: r?.changed === true, list };
  });
  check('with the coin tossed the coin entry comes before the bunting entry',
    ordered.tossed === true && JSON.stringify(ordered.list) === JSON.stringify(['fountainCoin', 'buntingTaut']),
    ordered);

  // --- 5. Clearing the hitch flag silences the reaction again.
  const cleared = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    delete api.getState().flags.laneBuntingHitched;
    return { line: t.terraceReaction(api.getState(), t.BUNTING_REACTION),
      listed: t.terraceReactions(api.getState()).some((r) => r.quest === t.BUNTING_REACTION) };
  });
  check('clearing the hitch flag silences the reaction again',
    cleared.line === '' && cleared.listed === false, cleared);

  await page.screenshot({ path: resolve(pwDir, 'round292-sable-bunting.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round292-sable-bunting.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round292-sable-bunting.png')).size });
  check('no page errors during the bunting terrace round', pageErrors.length === 0, { pageErrors });

  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    if (api.quality.set) api.quality.set(before.tier);
    if (api.quality.setAdaptive) api.quality.setAdaptive(before.adaptive);
    return { tier: api.quality.tier, adaptive: api.quality.adaptive };
  }, qualityBefore);
  check('quality tier and adaptive flag restored after the check',
    restored.tier === qualityBefore.tier && restored.adaptive === qualityBefore.adaptive,
    { before: qualityBefore, restored });

  await page.close();
  page = null;
} catch (error) {
  lines.push(`FAIL round 292 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
