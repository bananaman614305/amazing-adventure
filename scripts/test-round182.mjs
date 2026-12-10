// Round 182 browser check: the Fourth Map's reward path, end to end across a
// reload, in the shipped page.
//
// Round 179 saves mid-errand and reloads, but never pays. Round 177 pays the
// errand, but never reloads after paying, so the paid end state — coins, the
// Keepers' standing, the mapsPaid flag, the quest flipping to 'done' — has never
// been browser-tested across a save/reload. A counter read from live state
// proves nothing about persistence; only a fresh page reading a save can say
// the payment came back.
//
// So this script drives the real game: terrace visit, a real save + reload +
// #continue, Sable's errand taken through her own dialogue, all four readings
// recorded through the game's own frame loop (night, then dawn, then day and
// dusk — night-before-dawn is the guard that keeps the boot hour from gifting
// a dawn), the hand-in through Sable's own menu with its pay-once refusal, and
// finally a real save + reload of the *paid* state: the new page must find the
// quest done, the purse and standing where the payment left them, the journal
// entry closed, and Sable's reminder gone, replaced by "How is the fourth map
// coming?".
//
// Run: node scripts/test-round182.mjs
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

// The terrace centre test-round174/177/178/179/180/181 use: inside TERRACE
// (x -6..6, z -16.5..-13.2). The plaza spot in front of Sable's table, where
// the hand-in happens.
const TERRACE_X = 0;
const TERRACE_Z = -15;
const PLAZA_X = 0;
const PLAZA_Z = 0;
// The four readings Sable draws. Dawn only records after night, so the pair
// must come first, and day/dusk follow in either order — this script uses
// day then dusk because round 179 established that order works through the
// real frame loop. NIGHT_CLOCK/DAWN_CLOCK/DAY_CLOCK/DUSK_CLOCK are the clock
// values the earlier scripts use for the same phases.
const NIGHT_CLOCK = 150;
const DAWN_CLOCK = 8;
const DAY_CLOCK = 40;
const DUSK_CLOCK = 80;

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
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  // The place() helper from test-round181: clears the toast stack first (the
  // stack's texts carry the errand's surface and the 3s fade would erase the
  // evidence), then calls the player's own placeAt. Both happen in one
  // synchronous evaluate so no frame fires between them.
  const place = (x, z) => page.evaluate(({ x, z }) => {
    const stack = document.getElementById('toast-stack');
    if (stack) stack.replaceChildren();
    window.amazingAdventure.player.placeAt(x, z, 0, 0);
  }, { x, z });

  const continueIfShown = async () => {
    const visible = await page.evaluate(() => {
      const el = document.getElementById('continue');
      return Boolean(el) && el.hidden === false;
    });
    if (visible) { await page.click('#continue'); await sleep(500); }
  };

  // Sable's errand taken through her own dialogue, the way the round-179/180
  // scripts do: find the offer, open the prompt, take the "I will watch them."
  // choice. Returns what the choice did to the live state.
  const acceptErrand = () => page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const offer = startConversation(s, 'sable');
    const seenChoice = (offer?.choices || []).find((c) => /need seen/i.test(c.label));
    const prompt = seenChoice && typeof seenChoice.next === 'function' ? seenChoice.next() : null;
    const accept = (prompt?.choices || []).find((c) => /I will watch them/i.test(c.label));
    const result = accept ? applyChoice(s, 'sable', accept) : null;
    return { accepted: Boolean(accept), changed: result?.changed ?? null, status: a.mapReadings().status };
  });

  // Each reading is recorded by the frame loop's checkMapReadings, but the
  // frame is not guaranteed to have run in the tick after setClock, so the
  // check is driven by hand — the same call the loop makes — exactly as
  // round 179 does. The reading is advanced on every frame, not just on the
  // terrace, so what matters is what clock the world stood in when this ran.
  const recordPhase = async (seconds) => {
    await page.evaluate((s) => {
      window.amazingAdventure.setClock(s);
      window.amazingAdventure.checkMapReadings();
    }, seconds);
    await sleep(400);
  };

  // Read the numbers the game itself reports, plus the surface texts: the
  // coin HUD (which refreshes from state on every change), the journal list
  // and the tracker.
  const readProgress = () => page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const coin = (document.getElementById('coin-count')?.textContent || '').trim();
    return {
      coinHud: coin,
      coins: s.flags?.coins,
      keepers: s.reputation?.keepers,
      quests: s.quests?.maps,
      mapsPaid: s.flags?.mapsPaid === true,
      journal: (document.getElementById('journal-list')?.textContent || '').replace(/\s+/g, ' ').trim(),
      tracker: (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim(),
      ...a.mapReadings()
    };
  });

  // Sable's menu, read from her own conversation: which map branch she offers
  // at the current quest status, and the line the chosen choice speaks.
  const sableMenu = () => page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const convo = startConversation(s, 'sable');
    const mapChoices = (convo?.choices || []).filter((c) => /fourth map|readings/i.test(c.label));
    const seenOffer = (convo?.choices || []).some((c) => /need seen/i.test(c.label));
    const coming = mapChoices.find((c) => /coming/i.test(c.label));
    const handed = mapChoices.find((c) => /all four readings/i.test(c.label));
    const spoken = [];
    for (const c of mapChoices) {
      if (typeof c.next === 'function') {
        const node = c.next();
        if (node && node.text) spoken.push(node.text);
      }
    }
    return { seenOffer, coming: Boolean(coming), handed: Boolean(handed), spoken };
  });

  // --- Scenario A: one page, terrace to paid. -------------------------------

  // 1. See the terrace (unlocks the errand), then save and really reload the
  //    way a player's pause would. The reload proves the terrace flag, not
  //    the errand, is what survives — the errand is still untaken on the new
  //    page.
  await place(TERRACE_X, TERRACE_Z);
  await sleep(300);
  await page.evaluate(() => window.amazingAdventure.save());
  await sleep(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(400);
  await continueIfShown();
  await place(PLAZA_X, PLAZA_Z);
  await sleep(150);
  const accepted = await acceptErrand();
  check('the errand is accepted through Sable’s own menu after the reload',
    accepted.accepted === true && accepted.changed === true && accepted.status === 'started',
    accepted);

  // 2. All four readings through the real frame loop. Night first, then dawn
  //    on the night's heels — the edge case this order proves: dawn only
  //    records when the world's previous reading was night, so DAWN_CLOCK
  //    (8s) would be a free gift at boot but records here. Day and dusk then
  //    follow, either order; the script uses the round-179 order.
  await page.evaluate((c) => window.amazingAdventure.setClock(c), NIGHT_CLOCK);
  await sleep(120);
  await place(TERRACE_X, TERRACE_Z);
  await sleep(400);
  await recordPhase(DAWN_CLOCK);
  await recordPhase(DAY_CLOCK);
  await recordPhase(DUSK_CLOCK);
  const readings = await readProgress();
  check('all four readings were recorded by the shipped loop',
    readings.seen === 4 && readings.missing.length === 0 && readings.status === 'started',
    readings);

  // 3. Hand in through Sable's real menu ("I have all four readings."), which
  //    performs drawMaps then finishMaps in the one click, pays once, and
  //    flips the quest to 'done'.
  const before = await readProgress();
  const handedIn = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const convo = startConversation(s, 'sable');
    const handed = (convo?.choices || []).find((c) => /all four readings/i.test(c.label));
    if (!handed) return { found: false };
    const result = applyChoice(s, 'sable', handed);
    const after = startConversation(s, 'sable');
    const coming = (after?.choices || []).find((c) => /coming/i.test(c.label));
    return {
      found: true,
      changed: result?.changed ?? null,
      message: result?.message ?? '',
      questStatus: a.mapReadings().status,
      mapsPaid: a.getState().flags?.mapsPaid === true
    };
  });
  const after = await readProgress();
  check('the hand-in pays: status done, mapsPaid set, +2 coins, +4 Keepers standing',
    handedIn.found && handedIn.changed === true
      && handedIn.questStatus === 'done'
      && handedIn.mapsPaid === true
      && handedIn.message.includes('Quest complete: The Fourth Map (+2 coins)')
      && after.coins === before.coins + 2
      && after.keepers === before.keepers + 4,
    { before: { coins: before.coins, keepers: before.keepers }, handedIn, after: { coins: after.coins, keepers: after.keepers } });

  // 4. The pay-once guard is structural: once the errand is done, Sable's menu
  //    no longer offers the hand-in choice at all, so a second payment is
  //    unreachable through the dialogue. Assert the offer is gone; the
  //    `mapsPaid` flag refusing `finishMaps` directly is pinned by round 177.
  const second = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const convo = startConversation(s, 'sable');
    const handed = (convo?.choices || []).find((c) => /all four readings/i.test(c.label));
    return { offered: Boolean(handed) };
  });
  const secondCheck = await readProgress();
  check('a second finishMaps is unreachable: the paid menu drops the hand-in',
    second.offered === false
      && secondCheck.coins === after.coins
      && secondCheck.keepers === after.keepers
      && secondCheck.mapsPaid === true,
    { second, coins: secondCheck.coins, keepers: secondCheck.keepers, mapsPaid: secondCheck.mapsPaid });

  // 5. Sable's paid-quest line: with the errand done her reminder becomes
  //    "How is the fourth map coming?", and the offer to take the errand is
  //    gone — no "Anything you need seen?".
  const menuAfterPay = await sableMenu();
  check('Sable’s paid menu offers "How is the fourth map coming?" and not the errand offer',
    menuAfterPay.coming === true && menuAfterPay.seenOffer === false,
    menuAfterPay);

  // 6. Walk to Sable's plaza spot (0,0 — the save put the player at the
  //    plaza) and read the line itself, from her own dialogue.
  const comingLine = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const convo = startConversation(s, 'sable');
    const coming = (convo?.choices || []).find((c) => /coming/i.test(c.label));
    const node = coming && typeof coming.next === 'function' ? coming.next() : null;
    return { found: Boolean(node), text: node?.text || '' };
  });
  check('Sable’s "How is the fourth map coming?" line exists and is spoken',
    comingLine.found === true && comingLine.text.length > 0,
    comingLine);

  await page.screenshot({ path: resolve(pwDir, 'round182-map-paid.png') });
  check('screenshot saved at the hand-in (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round182-map-paid.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round182-map-paid.png')).size });

  // --- Scenario B: the paid state survives a real reload. --------------------

  // On the same page, save the paid state exactly as the pause menu would,
  // reload for real, and continue.
  const paid = await readProgress();
  await page.evaluate(() => window.amazingAdventure.save());
  await sleep(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(400);
  await continueIfShown();
  await sleep(600);

  const reloaded = await readProgress();
  check('after the reload the quest is still done',
    reloaded.quests === 'done' && reloaded.status === 'done',
    { quests: reloaded.quests, status: reloaded.status });
  check('after the reload the purse holds the post-payment balance',
    reloaded.coins === paid.coins && reloaded.coinHud === String(paid.coins),
    { coins: reloaded.coins, coinHud: reloaded.coinHud, paidCoins: paid.coins });
  check('after the reload the Keepers’ standing is the post-payment value',
    reloaded.keepers === paid.keepers,
    { keepers: reloaded.keepers, paidKeepers: paid.keepers });
  check('after the reload mapsPaid is still true',
    reloaded.mapsPaid === true,
    reloaded);
  check('after the reload all four readings are still in hand',
    reloaded.seen === 4 && reloaded.missing.length === 0,
    { seen: reloaded.seen, missing: reloaded.missing });

  // The journal's maps entry, on the fresh page, must be the closed one: its
  // text ends with the quest's done sentence. Read from the journal module in
  // the page, the same view the journal panel renders.
  const journalCheck = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { journalEntries } = await import('./src/state.js');
    const entries = journalEntries(a.getState());
    const maps = entries.find((e) => e.id === 'maps');
    return {
      found: Boolean(maps),
      done: maps?.done === true,
      text: maps?.text || '',
      endsWithDone: Boolean(maps) && maps.text.endsWith('You watched the plaza through all four readings and brought them back to Sable. The fourth map is drawn from your eyes. Two coins and the Keepers’ thanks is not a lot of money, but it is a promise kept.')
    };
  });
  check('after the reload the journal’s maps entry is done and ends with the done sentence',
    journalCheck.found && journalCheck.done && journalCheck.endsWithDone,
    journalCheck);

  // Sable's reminder no longer offers the errand: no "Anything you need
  // seen?", and instead the paid "How is the fourth map coming?".
  const reloadedMenu = await sableMenu();
  check('after the reload Sable no longer offers the errand',
    reloadedMenu.seenOffer === false && reloadedMenu.coming === true,
    reloadedMenu);

  const reloadedComing = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startConversation } = await import('./src/dialogue.js');
    const convo = startConversation(a.getState(), 'sable');
    const coming = (convo?.choices || []).find((c) => /coming/i.test(c.label));
    const node = coming && typeof coming.next === 'function' ? coming.next() : null;
    return { found: Boolean(node), text: node?.text || '' };
  });
  check('after the reload Sable’s "How is the fourth map coming?" line still exists',
    reloadedComing.found === true && reloadedComing.text.length > 0,
    reloadedComing);

  await page.screenshot({ path: resolve(pwDir, 'round182-after-reload.png') });
  check('screenshot saved after the reload (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round182-after-reload.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round182-after-reload.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 182 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
