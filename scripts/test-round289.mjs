// Round 289 browser check: Sable's terrace reaction to the wished fountain
// coin. Round 287 let the player toss a coin and round 288 made the plaza
// speak of it; round 289 adds the terrace's flag-keyed reaction, which is the
// one reaction with no quest row behind it. The pure contract lives in
// tests/terrace.test.mjs; this check proves the shipped page shows the same
// thing: no coin, no menu entry; a wished coin puts "What is that in the
// fountain?" at the end of Sable's terrace menu, outside the quest order,
// with no quest row written; and the coin reaction survives the menu being
// rebuilt on a second visit.
// Run: node scripts/test-round289.mjs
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

  // A fresh mid-day plaza, terrace visited, no wish yet.
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const t = await import('./src/terrace.js');
    const st = api.getState();
    st.flags.coins = 3;
    delete st.flags.fountainWish;
    t.visitTerrace(st);
    api.setClock(43200);
    api.player.placeAt(0, 2.6, Math.PI, 0);
    api.refreshHUD();
    return { seen: t.seenTerrace(st), wish: st.flags.fountainWish ?? null, phase: api.getClock().phase };
  });
  await sleep(400);

  // --- 1. No coin yet: the menu has no fountain-coin entry and the reaction is empty.
  const before = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    return {
      line: t.terraceReaction(api.getState(), t.FOUNTAIN_COIN_REACTION),
      listed: t.terraceReactions(api.getState()).some((r) => r.quest === t.FOUNTAIN_COIN_REACTION)
    };
  });
  check('before the wish there is no fountain-coin terrace reaction',
    before.line === '' && before.listed === false, before);

  const freshTalk = await talkTo(page, 'sable');
  check('before the wish Sable’s terrace menu does not mention the fountain coin',
    freshTalk !== null && !freshTalk.choices.some((c) => /fountain/i.test(c)),
    { choices: freshTalk?.choices ?? null });
  await closeTalk(page);

  // --- 2. Toss the coin through the round-287 perform path, then talk again.
  const tossed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return { r, coins: api.getState().flags.coins, flag: api.getState().flags.fountainWish ?? null };
  });
  await sleep(300);
  check('the wish is spent through the round-287 path',
    tossed.r?.changed === true && tossed.coins === 2 && tossed.flag === true, tossed);

  const afterWish = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    const list = t.terraceReactions(api.getState());
    return {
      line: t.terraceReaction(api.getState(), t.FOUNTAIN_COIN_REACTION),
      list: list.map((r) => r.quest),
      last: list[list.length - 1] ?? null,
      questRow: api.getState().quests.fountainCoin ?? null
    };
  });
  check('the wished coin becomes the last terrace reaction, with no quest row',
    afterWish.list[afterWish.list.length - 1] === 'fountainCoin'
      && /coin/i.test(afterWish.line) && /fountain/i.test(afterWish.line)
      && afterWish.questRow === null,
    { list: afterWish.list, line: afterWish.line.slice(0, 90), questRow: afterWish.questRow });

  const sawTalk = await talkTo(page, 'sable');
  const coinChoice = await chooseBy(page, 'What is that in the fountain\\?');
  const talkResult = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    return { text: api.getDialogue()?.text ?? '', open: api.isDialogueOpen() };
  });
  check('Sable answers "What is that in the fountain?" from the terrace menu',
    sawTalk !== null && sawTalk.choices.includes('What is that in the fountain?')
      && coinChoice !== null && !coinChoice.missing
      && /coin/i.test(coinChoice.text) && /fountain/i.test(coinChoice.text),
    { choices: sawTalk?.choices ?? null, reply: coinChoice?.text?.slice(0, 120) ?? null, open: talkResult.open });
  await closeTalk(page);

  // --- 3. A second look at the same menu: the coin entry stays put, after any
  // active quest's reaction (the reaction block leads the menu, and the coin
  // is the last entry of that block since it has no quest row to order it).
  const againTalk = await talkTo(page, 'sable');
  const coinIndex = againTalk ? againTalk.choices.indexOf('What is that in the fountain?') : -1;
  check('the fountain-coin choice is in the leading reaction block of the rebuilt menu',
    againTalk !== null && coinIndex >= 0 && againTalk.choices[0] === 'What is that in the fountain?',
    { count: againTalk?.choices?.length ?? 0, coinIndex, first: againTalk?.choices?.[0] ?? null });

  // With a quest reaction live, the quest's choice leads and the coin follows it.
  await page.evaluate(async () => {
    const st = await import('./src/state.js');
    st.setQuestStep(window.amazingAdventure.getState(), 'toll', 'started');
  });
  const bothTalk = await talkTo(page, 'sable');
  const bothIndex = bothTalk ? bothTalk.choices.indexOf('What is that in the fountain?') : -1;
  const tollIndex = bothTalk ? bothTalk.choices.indexOf('What about the toll house?') : -1;
  check('with a quest reaction live the quest choice leads and the coin follows it',
    bothTalk !== null && tollIndex === 0 && bothIndex === 1,
    { choices: bothTalk?.choices?.slice(0, 3) ?? null, tollIndex, bothIndex });
  await closeTalk(page);
  await page.evaluate(async () => {
    const st = await import('./src/state.js');
    st.setQuestStep(window.amazingAdventure.getState(), 'toll', 'none');
  });

  // --- 4. Clearing the flag removes the reaction again (a hand-edited save).
  const cleared = await page.evaluate(async () => {
    const t = await import('./src/terrace.js');
    const api = window.amazingAdventure;
    delete api.getState().flags.fountainWish;
    return { line: t.terraceReaction(api.getState(), t.FOUNTAIN_COIN_REACTION), listed: t.terraceReactions(api.getState()).some((r) => r.quest === t.FOUNTAIN_COIN_REACTION) };
  });
  check('clearing the wish flag silences the reaction again',
    cleared.line === '' && cleared.listed === false, cleared);

  await page.screenshot({ path: resolve(pwDir, 'round289-sable-coins.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round289-sable-coins.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round289-sable-coins.png')).size });

  check('no page errors during the fountain-coin terrace round', pageErrors.length === 0, { pageErrors });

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
  lines.push(`FAIL round 289 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
