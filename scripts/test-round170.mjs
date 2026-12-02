// Round 170 browser check: which interactable the E hint names when two are in
// reach, on the real booted game.
//
// Round 169 put a "lend a hand" work spot at the lane's barrel. Its reach
// overlapped the nook where the toll ledger lies, and because the hint sorted by
// distance alone the nearer chore hid the one-shot pickup: standing at the spot
// the desktop suite uses, the hint read "lend a hand at the barrel" and pressing
// E lent a hand instead of taking the ledger. This check drives the same
// positions through the real game and proves the ordering rule fixes it without
// taking the chore away: the pickup wins where the two overlap, the chore still
// answers from its own side, and both remain in the list so neither is lost.
//
// No visual inspection is claimed. The screenshot is saved as evidence that the
// page booted and rendered, and is measured by byte size only.
// Run: node scripts/test-round170.mjs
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

  // 1. The rule's surface, as exposed on the public API.
  const surface = await page.evaluate(() => {
    const m = window.amazingAdventure?.interactOrder;
    const kinds = Array.isArray(m?.ONE_SHOT_KINDS) ? [...m.ONE_SHOT_KINDS] : null;
    const probe = m && typeof m.interactPriority === 'function'
      ? ['key', 'ledger', 'lend', 'npc', 'notice', 'wicks', undefined, 42]
        .map((k) => ({ k: String(k), p: m.interactPriority(k) }))
      : null;
    return { hasModule: !!m, frozen: Array.isArray(m?.ONE_SHOT_KINDS) && Object.isFrozen(m.ONE_SHOT_KINDS), kinds, probe };
  });
  check('api.interactOrder exposes the frozen one-shot kinds and ranks them above every place action',
    surface.hasModule && surface.frozen
      && JSON.stringify(surface.kinds) === JSON.stringify(['key', 'ledger'])
      && Array.isArray(surface.probe)
      && surface.probe.slice(0, 2).every((r) => r.p === 0)
      && surface.probe.slice(2).every((r) => r.p === 1),
    surface);

  // 2. Stage the ledger quest honestly: the toll waive earns Warm Market, which
  //    unlocks Wren's quest, and the rumour step points at the barrels.
  const staged = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const state = api.getState();
    const s = await import('./src/state.js');
    const dialogue = await import('./src/dialogue.js');
    const factions = await import('./src/factions.js');
    s.startKey(state); s.pickUpKey(state); s.returnKey(state);
    s.startToll(state); s.waiveToll(state, 'warm');
    const open = dialogue.startConversation(state, 'wren');
    const offer = open.choices.find((c) => /look for it/i.test(c.label));
    if (!offer) return { error: 'no offer' };
    dialogue.applyChoice(state, 'wren', offer);
    const step2 = dialogue.startConversation(state, 'wren');
    const rumour = step2.choices.find((c) => /who took it/i.test(c.label));
    if (!rumour) return { error: 'no rumour' };
    dialogue.applyChoice(state, 'wren', rumour);
    api.refreshHUD();
    api.syncPickups();
    return {
      tier: factions.npcTier(state, 'wren').id,
      status: state.quests.ledger,
      ledgerVisible: api.environment.ledgerGroup.visible === true
    };
  });
  check('the ledger is in the lane and visible after Wren points at the barrels',
    staged.tier === 'warm' && staged.status === 'booked' && staged.ledgerVisible === true,
    staged);

  // 3. The regression itself: at the spot where the two overlap the pickup must
  //    be named, and the chore must still be listed behind it.
  await page.evaluate(() => window.amazingAdventure.player.placeAt(7.6, -23.6, Math.PI, 0));
  await sleep(500);
  const overlap = await page.evaluate(() => {
    const list = window.amazingAdventure.interactables();
    return {
      hint: document.querySelector('#hint')?.textContent?.trim() || '',
      top: list.slice(0, 3).map((i) => ({ kind: i.kind, label: i.label, d: Number(i.distance.toFixed(3)) })),
      kinds: list.map((i) => i.kind),
      pure: window.amazingAdventure.interactOrder.orderInteractables(
        [{ kind: 'lend', distance: 1.063 }, { kind: 'ledger', distance: 1.4 }]
      ).map((e) => e.kind)
    };
  });
  check('where the barrel chore and the ledger overlap, the hint names the ledger',
    /toll ledger/.test(overlap.hint)
      && overlap.top[0]?.kind === 'ledger'
      && overlap.top[0]?.d > overlap.top[1]?.d
      && overlap.kinds.includes('lend'),
    overlap);
  check('the rule is the live one, not a copy: pure ordering puts the further ledger first',
    JSON.stringify(overlap.pure) === JSON.stringify(['ledger', 'lend']),
    overlap.pure);

  // 4. Pressing E at that spot now actually takes the ledger.
  await page.keyboard.press('KeyE');
  await sleep(800);
  const picked = await page.evaluate(() => {
    const s = window.amazingAdventure.getState();
    return {
      status: s.quests.ledger,
      hasItem: s.inventory.includes('toll_ledger'),
      hidden: window.amazingAdventure.environment.ledgerGroup.visible === false,
      coins: s.flags.coins
    };
  });
  check('E at the overlapping spot recovers the ledger, puts it in the pack and hides it',
    picked.status === 'recovered' && picked.hasItem === true && picked.hidden === true,
    picked);

  // 5. The chore is not lost: from the barrel's own side, with nothing else in
  //    reach, the hint still offers the hand.
  await page.evaluate(() => window.amazingAdventure.player.placeAt(5.6, -24.4, Math.PI, 0));
  await sleep(500);
  const chore = await page.evaluate(() => {
    const list = window.amazingAdventure.interactables();
    return {
      hint: document.querySelector('#hint')?.textContent?.trim() || '',
      kinds: list.map((i) => i.kind),
      ledgers: list.filter((i) => i.kind === 'ledger').length
    };
  });
  check('with the ledger gone the barrel still offers a hand, and no phantom ledger is listed',
    /lend a hand at the barrel/.test(chore.hint) && chore.kinds.includes('lend') && chore.ledgers === 0,
    chore);

  // 6. The one-shot pickup does not outrank a place action when it is out of
  //    reach: standing at the stall, the stall's own hand is what is named.
  await page.evaluate(() => window.amazingAdventure.player.placeAt(7.4, -21.5, 0, 0));
  await sleep(400);
  const stall = await page.evaluate(() => ({
    hint: document.querySelector('#hint')?.textContent?.trim() || '',
    top: window.amazingAdventure.interactables()[0]?.kind ?? null
  }));
  check('standing at the stall still names the stall hand, so the rule is not a blanket pickup bias',
    stall.top === 'lend' && /lend a hand at the stall/.test(stall.hint),
    stall);

  // 7. The ending the three failing checks were reaching now works on the live
  //    state: the ledger is in the pack, so Wren offers the cover choice and it
  //    moves both factions.
  const ending = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const state = api.getState();
    const dialogue = await import('./src/dialogue.js');
    const before = { ...state.reputation };
    const open = dialogue.startConversation(state, 'wren');
    const cover = open.choices.find((c) => /Cover for the trader/i.test(c.label));
    if (!cover) return { noCover: true, labels: open.choices.map((c) => c.label) };
    const result = dialogue.applyChoice(state, 'wren', cover);
    api.refreshHUD();
    return {
      status: state.quests.ledger,
      before, after: { ...state.reputation },
      message: result.message,
      stillHasItem: state.inventory.includes('toll_ledger')
    };
  });
  check('covering for the trader ends the quest, moves Market up and Watch down, and spends the ledger',
    ending.status === 'done'
      && ending.after.trade > ending.before.trade
      && ending.after.watch < ending.before.watch
      && ending.stillHasItem === false,
    ending);

  // 8. Total on the page: hostile input to the ordered rule never throws.
  const total = await page.evaluate(() => {
    const m = window.amazingAdventure.interactOrder;
    const probes = [undefined, null, 0, 'x', {}, [], [null, 5, { kind: 'ledger', distance: 'x' }],
      { get length() { throw new Error('boom'); } }];
    return probes.map((probe) => {
      try {
        const out = m.orderInteractables(probe);
        return { threw: false, array: Array.isArray(out), length: out.length };
      } catch (e) {
        return { threw: true, error: String(e && e.message) };
      }
    });
  });
  check('orderInteractables is total on hostile input in the page',
    total.every((r) => r.threw === false && r.array === true),
    total);

  // 9. Boot evidence only: saved screenshot, measured by size.
  const shot = resolve(pwDir, 'round170-interact-order.png');
  await page.screenshot({ path: shot });
  check('boot screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round170-interact-order.png', bytes: statSync(shot).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 170 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
