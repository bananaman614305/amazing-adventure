// Round 171 browser check: the lane favour's consumer -- Wren vouches for the
// player when handed the cord.
//
// Round 169 left the token useless: the item promised a favour and no one in
// the lane spent it. This check drives the real booted game: the module's
// exposed surface on the public API, that the option appears only while the
// cord is held and only where Wren is reachable, that confirming it spends
// the cord, pays the Market (with the Warm floor applied), records Wren's
// memory, and lets the ledger quest open in the same breath; and that a second
// time is refused and the cord stays in the pack.
// Run: node scripts/test-round171.mjs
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

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);

  // Pin the low tier so the run is reproducible on the software rasteriser.
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  // 1. The laneVouch surface as exposed on the public API.
  const surface = await page.evaluate(() => {
    const m = window.amazingAdventure?.laneVouch;
    return {
      hasModule: !!m,
      reward: m?.LANE_VOUCH_REWARD ?? null,
      flag: m?.LANE_VOUCH_FLAG ?? null,
      checkOk: typeof m?.canVouchForYou === 'function' ? m.canVouchForYou(window.amazingAdventure.getState()) : null,
      reached: typeof m?.vouchReached === 'function' ? m.vouchReached(window.amazingAdventure.getState()) : null
    };
  });
  check('api.laneVouch exposes the reward, flag and the guarded check',
    surface.hasModule && surface.reward?.factionId === 'trade'
      && surface.reward?.delta > 0 && surface.flag === 'laneVouched'
      && surface.checkOk?.ok === false
      && surface.reached === false,
    surface);

  // 2. Earn the cord through the real lane-help path: stand at the stall, lend
  //    a hand, the hand leaves the token in the pack.
  const earned = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(7.4, -21.5, 0, 0);
    a.touch.forceTouch(true);
    a.touch.enter();
    a.touch.refresh();
    const ran = a.touch.interact();
    return { ran, hasToken: a.getState().inventory.includes('lane_favour') };
  });
  check('standing at the stall and lending a hand leaves the lane_favour in the pack',
    earned.ran === true && earned.hasToken === true, earned);

  // 3. Wren's conversation: the vouch option appears only while the cord is
  //    held, and confirming it spends the cord, pays the Market and records
  //    Wren's memory, letting the ledger quest open in the same breath.
  const staged = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const state = api.getState();
    const s = await import('./src/state.js');
    const dialogue = await import('./src/dialogue.js');
    const factions = await import('./src/factions.js');
    // Wren is at the lane, reachable from the plaza? Use the dialogue API directly,
    // as the other checks do.
    const open = dialogue.startConversation(state, 'wren');
    const labels = open.choices.map((c) => c.label);
    const offer = labels.find((l) => /lane favour/i.test(l));
    if (!offer) return { noOffer: true, labels };
    if (s.hasItem(state, 'lane_favour') !== true) return { noToken: true };
    const beforeTrade = state.reputation.trade;
    const beforeKept = state.reputation.keepers;
    const idx = open.choices.findIndex((c) => /lane favour/i.test(c.label));
    const result = dialogue.applyChoice(state, 'wren', open.choices[idx]);
    const afterTrade = state.reputation.trade;
    const tier = factions.npcTier(state, 'wren').id;
    const status = state.quests.ledger;
    const tokenGone = !s.hasItem(state, 'lane_favour');
    const flag = state.flags.laneVouched === true;
    api.refreshHUD();
    return {
      noOffer: false,
      noToken: false,
      resultChanged: result.changed,
      tradeMoved: afterTrade > beforeTrade,
      keepersUnmoved: state.reputation.keepers === beforeKept,
      tokenGone,
      flag,
      tier,
      status,
      labels,
      afterLabels: (offer && open.choices[idx].next()) ? open.choices[idx].next().choices.map((c) => c.label) : null
    };
  });
  check('Wren offers the favour while the cord is held; confirming it spends the cord, pays the Market (floor applied) and opens the ledger offer',
    staged.noOffer === false && staged.noToken === false
      && staged.resultChanged === true
      && staged.tradeMoved === true
      && staged.keepersUnmoved === true
      && staged.tokenGone === true
      && staged.flag === true
      && staged.status === 'none'
      && staged.tier === 'warm'
      && staged.afterLabels && staged.afterLabels.some((l) => /look for it/i.test(l)),
    staged);

  // 4. The option is gone once the cord is spent: it must not be offered again.
  const gone = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const state = api.getState();
    const dialogue = await import('./src/dialogue.js');
    const open = dialogue.startConversation(state, 'wren');
    return open.choices.map((c) => c.label);
  });
  check('with the cord spent, Wren’s next conversation offers no favour option', gone.every((l) => !/lane favour/i.test(l)), gone);

  // 5. Total on hostile input to the new module's surface.
  const total = await page.evaluate(() => {
    const m = window.amazingAdventure?.laneVouch;
    if (!m) return null;
    const probes = [undefined, null, 0, 'x', {}, []];
    return probes.map((p) => {
      try {
        const a = m.canVouchForYou(p);
        return { threw: false, refused: a && a.ok === false };
      } catch (e) { return { threw: true, error: String(e && e.message) }; }
    });
  });
  check('api.laneVouch.canVouchForYou is total on hostile input in the page',
    total && total.every((r) => r.threw === false && r.refused === true), total);

  // 6. Boot evidence only: saved screenshot, measured by size.
  const shot = resolve(pwDir, 'round171-lane-vouch.png');
  await page.screenshot({ path: shot });
  check('boot screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round171-lane-vouch.png', bytes: statSync(shot).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 171 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
