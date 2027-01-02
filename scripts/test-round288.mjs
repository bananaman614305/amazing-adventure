// Round 288 browser check: the fountain coin is a fact the whole plaza can
// see, not just a mesh on the water.
//
// Round 287 let the player toss one coin into the basin. The pure rule is
// unit-tested (tests/fountainwish.test.mjs) and the round-288 wording is
// pinned in tests/fountain.test.mjs, tests/maraidle.test.mjs and
// tests/ambient.test.mjs -- but that does not prove the shipped page tells
// the same story: that the look into the fountain says the coin is there, that
// Mara's "The fountain" reply says it too, that the plaza pair can overhear
// the wished-coin exchange by day and not by night, and that none of this
// changes the look's rain behaviour or the wish's own one-time rule. It also
// proves the ordering a player meets: the wish is spent first, then the
// fountain's look, Mara's reply and the overheard pair all speak of the same
// water. The screenshot is saved as evidence and checked by byte size only;
// no visual inspection is claimed.
// Run: node scripts/test-round288.mjs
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
  // mid-check; restored before exit.
  const qualityBefore = await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
    return { tier: q?.tier ?? null, adaptive: q?.adaptive ?? null };
  });

  // Seed a fresh plaza: three coins, no wish yet, midday, player at the rim.
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.flags.coins = 3;
    delete state.flags.fountainWish;
    api.setClock(43200);
    api.player.placeAt(0, 2.6, Math.PI, 0);
    api.refreshHUD();
    return {
      coins: state.flags.coins,
      flag: state.flags.fountainWish ?? null,
      phase: api.getClock().phase
    };
  });
  await sleep(500);

  // --- 1. The wish is spent first, through the same perform path round 287 used
  const tossed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return { r, coins: api.getState().flags.coins, flag: api.getState().flags.fountainWish ?? null };
  });
  await sleep(350);
  check('the coin is spent before the look speaks of it',
    tossed.r?.changed === true && tossed.coins === 2 && tossed.flag === true, tossed);

  // --- 2. The look now says the coin is there, at noon, and keeps the rain rule.
  // The fountain run() toasts the line synchronously into #toast-stack (a
  // list of live toasts, each removed after 3.2 s), so the newest toast is
  // the line the player sees; the check reads the last toast after a short
  // wait rather than racing the live-region queue.
  const lookNoon = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const entry = api.interactables().find((e) => e.kind === 'fountain');
    entry.run();
    await new Promise((r) => setTimeout(r, 250));
    const toasts = [...document.querySelectorAll('#toast-stack .toast')];
    return { label: entry?.label ?? null, newestToast: toasts.length ? toasts[toasts.length - 1].textContent.trim() : '' };
  });
  check('at noon the look says the coin is in the water',
    /brass coin/i.test(lookNoon.newestToast), { newestToast: lookNoon.newestToast.slice(0, 140), label: lookNoon.label });

  // The wet clock still appends its sentence after the wished line.
  const lookRain = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.setClock(75);
    api.interactables().find((e) => e.kind === 'fountain').run();
    await new Promise((r) => setTimeout(r, 250));
    api.setClock(43200);
    const toasts = [...document.querySelectorAll('#toast-stack .toast')];
    return { newestToast: toasts.length ? toasts[toasts.length - 1].textContent.trim() : '' };
  });
  check('a wet clock still appends the rain sentence after the wished line',
    /It is raining steadily\.$/i.test(lookRain.newestToast) && /brass coin/i.test(lookRain.newestToast),
    { newestToast: lookRain.newestToast.slice(0, 140) });

  // --- 3. Mara's "The fountain" reply says it too, in the real dialogue UI
  const talkToNpc = async (npcId) => {
    const placed = await page.evaluate((id) => {
      const api = window.amazingAdventure;
      const npc = api.npcs.find((n) => n.id === id);
      if (!npc) return { found: false };
      api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
      return { found: true };
    }, npcId);
    await new Promise((r) => setTimeout(r, 300));
    if (!placed.found) return { name: '', line: '', visible: false, inReach: false };
    const opened = await page.evaluate((id) => {
      const api = window.amazingAdventure;
      const entry = api.interactables()
        .find((e) => e.kind === 'npc' && e.npc && e.npc.id === id);
      if (!entry) return { inReach: false };
      entry.run();
      return { inReach: true };
    }, npcId);
    await new Promise((r) => setTimeout(r, 300));
    return { ...opened, shown: await page.evaluate(() => ({
      name: document.getElementById('dialogue-name').textContent,
      line: document.getElementById('dialogue-line').textContent,
      visible: !document.getElementById('dialogue').hidden
    })) };
  };
  const clickChoice = async (pattern) => {
    const index = await page.evaluate((p) => [...document.querySelectorAll('#dialogue-choices button')]
      .findIndex((b) => new RegExp(p, 'i').test(b.textContent)), pattern);
    if (index < 0) return { ok: false, labels: await page.evaluate(() => [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim())) };
    await page.evaluate((i) => document.querySelectorAll('#dialogue-choices button')[i].click(), index);
    await new Promise((r) => setTimeout(r, 250));
    return { ok: true };
  };
  const closeDialogue = async () => {
    await page.evaluate(() => document.getElementById('dialogue-close')?.click() ?? null);
    await new Promise((r) => setTimeout(r, 200));
  };

  await page.evaluate(() => window.amazingAdventure.setClock(43200));
  const mara = await talkToNpc('mara');
  check('Mara opens a dialogue the wished plaza',
    mara.inReach && mara.shown.visible && mara.shown.name.length > 0, { inReach: mara.inReach, name: mara.shown.name, line: mara.shown.line.slice(0, 90) });
  const fountainChoice = await clickChoice('the fountain');
  const afterChoice = await page.evaluate(() => ({
    reply: document.getElementById('dialogue-line').textContent,
    labels: [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim())
  }));
  check('Mara’s "The fountain" reply names the coin and nothing else moves',
    fountainChoice.ok && /brass coin in its water/i.test(afterChoice.reply),
    { ok: fountainChoice.ok, reply: afterChoice.reply.slice(0, 140) });
  await closeDialogue();

  // --- 4. The plaza pair can overhear the wished-coin exchange, by day only
  const overheardDay = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor, buildExchange } = await import('./src/ambient.js');
    const state = api.getState();
    const mara = api.npcs.find((n) => n.id === 'mara');
    const halden = api.npcs.find((n) => n.id === 'halden');
    const names = Object.fromEntries(api.npcs.map((n) => [n.id, n.name]));
    const key = scriptKeyFor(state, 'day');
    const lines = buildExchange({ state, phase: 'day', a: { id: mara.id }, b: { id: halden.id }, names });
    api.resetAmbient();
    api.ambient.lines = lines;
    api.ambient.speakerIds = [mara.id, halden.id];
    api.ambient.index = 0;
    api.player.placeAt(mara.group.position.x + 1.2, mara.group.position.z + 1.2, 0, 0);
    api.renderAmbient();
    return {
      key,
      line0: lines[0].text,
      duskKey: scriptKeyFor(state, 'dusk'),
      nightKey: scriptKeyFor(state, 'night')
    };
  });
  await new Promise((r) => setTimeout(r, 900));
  const overheardShown = await page.evaluate(() => ({
    hidden: document.getElementById('overheard').hidden,
    text: document.getElementById('overheard-lines').textContent
  }));
  check('by day the plaza pair overheard script names the coin and renders',
    overheardDay.key === 'fountain_coin'
      && /brass coin in the fountain/i.test(String(overheardDay.line0))
      && overheardDay.duskKey !== 'fountain_coin' && overheardDay.nightKey !== 'fountain_coin'
      && !overheardShown.hidden && /brass coin/i.test(overheardShown.text),
    { key: overheardDay.key, line0: overheardDay.line0.slice(0, 90), dusk: overheardDay.duskKey, night: overheardDay.nightKey, shown: overheardShown.text.slice(0, 90) });

  // --- 5. The wish is still one-time: the saved flag keeps the coin and the wish is refused.
  // Back to the fountain rim for this: the second toss is refused anywhere, but
  // the interactable list only shows the fountain's answers when the player
  // stands at the rim.
  const wished = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 2.6, Math.PI, 0);
    const r = api.fountainWish.perform();
    const interactableKinds = api.interactables().map((e) => e.kind);
    return { r, coins: api.getState().flags.coins, flag: api.getState().flags.fountainWish ?? null, kinds: interactableKinds };
  });
  check('a second toss is refused and the look is the only fountain answer',
    wished.r?.changed === false && /already/i.test(String(wished.r?.message ?? ''))
      && wished.coins === 2 && wished.flag === true
      && wished.kinds.includes('fountain') && !wished.kinds.includes('fountainwish'),
    { changed: wished.r?.changed, message: String(wished.r?.message).slice(0, 60), kinds: wished.kinds });
  const coinStillThere = await page.evaluate(() => Boolean(window.amazingAdventure.scene.getObjectByName('FountainCoin')?.visible));
  check('the coin mesh still lies in the basin after the refused toss',
    coinStillThere === true, { visible: coinStillThere });

  await page.screenshot({ path: resolve(pwDir, 'round288-fountain-coin.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round288-fountain-coin.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round288-fountain-coin.png')).size });

  check('no page errors during the fountain-coin round', pageErrors.length === 0, { pageErrors });

  // Restore the quality tier the game was in before the check.
  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    // Tier first, then the adaptive flag: set() pins the tier, so applying
    // it last would undo an adaptive restore.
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
  lines.push(`FAIL round 288 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
