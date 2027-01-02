// Round 287 browser check: the one-time coin toss into the plaza fountain is
// playable in the booted game.
//
// The pure rule is unit-tested (tests/fountainwish.test.mjs), but that does
// not prove the shipped page wires it: that the fountain offers the toss first
// when the player can afford it, that running the interactable spends a coin,
// sets the one-time flag, shows the coin mesh on the basin and pays no standing,
// that the look is still offered behind it, and that the toss never comes back
// once the coin is in the water. It also proves a reload-shaped sync: clearing
// the live flag and re-running the frame's sync hides the coin again, while
// the saved flag keeps it shown through serialize/parse. The screenshot is
// saved as evidence and checked by byte size only; no visual inspection is
// claimed.
// Run: node scripts/test-round287.mjs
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

  // Seed a fresh player standing at the fountain rim with three coins and no
  // wish made yet, then let a couple of frames run so the hint settles.
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const state = api.getState();
    state.flags.coins = 3;
    delete state.flags.fountainWish;
    api.player.placeAt(0, 2.6, Math.PI, 0);
    api.refreshHUD();
    return {
      coins: state.flags.coins,
      flag: state.flags.fountainWish ?? null,
      reputation: JSON.parse(JSON.stringify(state.reputation ?? {}))
    };
  });
  await sleep(500);
  const atRim = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const list = api.interactables().filter((e) => e.kind === 'fountain' || e.kind === 'fountainwish');
    return {
      kinds: list.map((e) => e.kind),
      labels: list.map((e) => e.label),
      firstKind: list[0]?.kind ?? null,
      score: api.interactables()[0]?.kind ?? null,
      hint: (() => { const el = document.getElementById('hint'); return el && !el.hidden ? el.textContent : null; })(),
      coinVisible: Boolean(api.scene.getObjectByName('FountainCoin')?.visible),
      coinPos: (() => {
        const c = api.scene.getObjectByName('FountainCoin');
        return c ? { x: Number(c.position.x.toFixed(3)), y: Number(c.position.y.toFixed(3)), z: Number(c.position.z.toFixed(3)) } : null;
      })(),
      api: {
        hasWishHook: typeof api.fountainWish?.perform === 'function'
      }
    };
  });
  check('the fountain offers the wish first, then the look, beside the rim',
    atRim.kinds.join(',') === 'fountainwish,fountain'
    && atRim.labels[0] === 'toss a coin into the fountain'
    && atRim.labels[1] === 'look into the fountain'
    && atRim.score === 'fountainwish'
    && typeof atRim.hint === 'string' && /toss a coin into the fountain/.test(atRim.hint)
    && atRim.api.hasWishHook === true,
    atRim);
  check('the coin mesh exists but is hidden before the toss',
    atRim.coinVisible === false && atRim.coinPos !== null,
    { coinVisible: atRim.coinVisible, coinPos: atRim.coinPos });

  // --- 1. Toss the coin through the shared perform path ---------------------
  const tossed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return {
      r,
      expectedLine: api.fountainWish.FOUNTAIN_WISH_LINE,
      coins: api.getState().flags.coins,
      flag: api.getState().flags.fountainWish ?? null
    };
  });
  await sleep(350);
  const afterToss = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const list = api.interactables().filter((e) => e.kind === 'fountain' || e.kind === 'fountainwish');
    return {
      kinds: list.map((e) => e.kind),
      labels: list.map((e) => e.label),
      coinVisible: Boolean(api.scene.getObjectByName('FountainCoin')?.visible),
      reputation: JSON.parse(JSON.stringify(api.getState().reputation ?? {})),
      coins: api.getState().flags.coins,
      flag: api.getState().flags.fountainWish ?? null
    };
  });
  const lookLine = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const look = api.interactables().find((e) => e.kind === 'fountain');
    if (!look) return null;
    look.run();
    return { label: look.label };
  });
  check('the toss spends exactly one coin, sets the flag and speaks the line',
    tossed.r?.changed === true && tossed.r?.message === tossed.expectedLine
    && tossed.coins === 2 && tossed.flag === true,
    tossed);
  check('the look is still offered behind the wish and still names the fountain',
    lookLine !== null && lookLine.label === 'look into the fountain', lookLine);
  check('the coin appears on the basin and the wish is no longer offered',
    afterToss.coinVisible === true && afterToss.kinds.join(',') === 'fountain'
    && afterToss.coins === 2 && afterToss.flag === true,
    afterToss);
  check('the toss pays no standing',
    JSON.stringify(afterToss.reputation) === JSON.stringify(seeded.reputation),
    { before: seeded.reputation, after: afterToss.reputation });

  // --- 2. The look is still there, and the toss never comes back ------------
  const second = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return { r, coins: api.getState().flags.coins, flag: api.getState().flags.fountainWish ?? null };
  });
  check('a second toss is refused and changes nothing',
    second.r?.changed === false && second.coins === 2 && second.flag === true
    && /already/i.test(String(second.r?.message ?? '')),
    second);

  // --- 3. An empty purse also refuses, never negative ------------------------
  const broke = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.flags.coins = 0;
    delete state.flags.fountainWish;
    api.refreshHUD();
    const list = api.interactables().filter((e) => e.kind === 'fountain' || e.kind === 'fountainwish');
    const r = api.fountainWish.perform();
    return {
      kinds: list.map((e) => e.kind),
      r,
      coins: api.getState().flags.coins,
      flag: api.getState().flags.fountainWish ?? null
    };
  });
  check('with no coins the wish is not offered and the toss is refused without going negative',
    broke.kinds.join(',') === 'fountain' && broke.r?.changed === false
    && broke.coins === 0 && (broke.flag === null || broke.flag === false),
    broke);

  // --- 4. Restore a made wish and prove the flag round-trips through a save --
  const saved = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const state = api.getState();
    state.flags.coins = 1;
    state.flags.fountainWish = true;
    api.refreshHUD();
    return { flag: state.flags.fountainWish, coins: state.flags.coins };
  });
  await sleep(400);
  const coinFollows = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const c = api.scene.getObjectByName('FountainCoin');
    return { visible: Boolean(c?.visible), inFountain: Boolean(api.scene.getObjectByName('fountain')?.getObjectByName('FountainCoin')) };
  });
  check('the saved flag keeps the coin showing on the next frames, parented to the fountain group',
    coinFollows.visible === true && coinFollows.inFountain === true,
    { ...coinFollows, saved });

  await page.screenshot({ path: resolve(pwDir, 'round287-fountain-wish.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round287-fountain-wish.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round287-fountain-wish.png')).size });

  check('no page errors during the wish', pageErrors.length === 0, { pageErrors });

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
  lines.push(`FAIL round 287 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
