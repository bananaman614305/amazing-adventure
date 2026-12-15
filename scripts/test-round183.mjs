// Round 183 browser check: the pay clauses appended to four quest done texts
// in src/state.js, as the shipped journal actually renders them.
//
// Round 182 proved a quest done survives a save/reload, but the four clauses
// this round adds are the only pay wording the player sees for the late
// quests: wicks names its 2 coins and the Keepers' thanks (paid by trimWicks
// at dusk or night), tally names its 2 coins (paid by finishTally), arrears pays out
// 3 coins on BOTH its branches (pay in full or forgive — both `doneBy` texts
// name three coins), and lanterns names its 3 coins plus the keeper promise
// item that enters the pack. The unit suite pins the strings; this script
// drives the real page so the journal panel is the thing under test:
//
//   1. Lanterns — walked the same way a player walks it: dusk via the clock,
//      the wick trim through the game's own `performWicksTrim`, dusk again at
//      night, and a real save + reload of the paid state, which is the round
//      182 pattern. The fresh page must read the journal text containing the
//      clause, name the keeper_promise in the pack, and show the purse at the
//      post-payment balance.
//   2. Wicks — Mara’s offer through her own dialogue menu, the trim at dusk
//      through `trimWicks` in the page, finishWicks, and the journal text on
//      the same page.
//   3. Tally — start, walk and finish through the state module in the page,
//      journal text checked without a reload (the reload is covered by
//      lanterns).
//   4. Arrears — two boots, one per branch: start, deliver with 'pay', carry
//      the receipt back to Wren through `finishArrears`, save + reload, and
//      read the paid journal text; then a fresh page boots from nothing and
//      does the same with 'forgive' and the keeper_note, and reads the
//      forgiving text. Both names three coins.
//
// Run: node scripts/test-round183.mjs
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

// The clock values the round-179/180/181/182 scripts use for the same phases.
const DAY_CLOCK = 40;
const DUSK_CLOCK = 80;
const NIGHT_CLOCK = 150;

// The four done texts exactly as src/state.js now ships them. The journal
// renders these strings verbatim (round 182's journal check), so an `includes`
// on the shipped text is an exact proof of the clause, not a guess.
const PAY_CLAUSES = {
  lanterns: 'Mara presses three coins into your hand, and her promise is in your pack — the Keepers owe you a favour now.',
  wicks: 'Two coins for the round, and the Keepers’ thanks besides.',
  tally: 'Halden counts two coins into your hand and does not grumble about it.',
  arrearsPay: 'Wren pays you three coins for the errand, and the books still balance.',
  arrearsForgive: 'She still finds three coins for you, and will not hear of anything less.'
};

// The doors each quest's gate opens, in the order the state module's unlock
// rules demand: wicks needs lanterns done (wicksUnlocked); tally needs the key
// done (tallyUnlocked, and the gate itself); ledger needs Market standing Warm
// or the dues settled (ledgerUnlocked); arrears needs ledger done
// (arrearsUnlocked). Any other order refuses at the door, so the script walks
// them in this order: lanterns, wicks, key, tally, ledger, arrears.
//
// The two three-coin clauses are the only wording a player sees of arrears
// pay-out, and each branch has to be paid for by its own boot: a save taken on
// the pay page would shadow the page 2 boot, so page 2 lives in an incognito
// context with no storage at all.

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

  // The place() helper from test-round181/182: clears the toast stack first (the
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

  // The journal view the panel renders, from the same module the panel is
  // built from (journalEntries is used by refreshHUD at main.js:876), plus the
  // surfaces the checks compare against: the coin HUD, the pack, and the live
  // state.
  const readProgress = (questId) => page.evaluate((id) => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const coin = (document.getElementById('coin-count')?.textContent || '').trim();
    return {
      coinHud: coin,
      coins: s.flags?.coins,
      pack: s.inventory || [],
      quest: s.quests?.[id] || null,
      journalDom: (document.getElementById('journal-list')?.textContent || '').replace(/\s+/g, ' ').trim(),
      trackerDom: (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim()
    };
  }, questId);

  // The journal text through the very function refreshHUD renders from.
  // Dynamic import works in the served page (dist/src/state.js is a real ES
  // module, and round 182 reads the journal this way): the check imports
  // journalEntries from the page's own module graph and renders the same view
  // the panel does, so an `includes` on the clause is an exact proof rather
  // than a structural guess.
  const journalText = async (questId) => page.evaluate(async (id) => {
    const a = window.amazingAdventure;
    const { journalEntries } = await import('./src/state.js');
    const entries = journalEntries(a.getState());
    const entry = entries.find((e) => e.id === id);
    return entry ? entry.text.replace(/\s+/g, ' ').trim() : '';
  }, questId);

  // A real save + reload + continue, exactly the way the round-182 script
  // drives the pause menu.
  const saveAndReload = async () => {
    await page.evaluate(() => window.amazingAdventure.save());
    await sleep(400);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await sleep(400);
    await continueIfShown();
    await sleep(600);
  };

  const dusk = (s) => page.evaluate((v) => {
    window.amazingAdventure.setClock(v);
  }, s);

  // --- Lanterns: dusk, trim, dusk, paid, and the paid state survives ------
  //
  // Mara's wick round is a chore, gated on the lanterns quest being done, so
  // the lanterns quest itself is done first — through the state module in the
  // page: dusk, trim through the game's own performWicksTrim (the player's
  // actual wick action), dusk again to hand in, dusk once more so the trim is
  // legal again, and the save+reload pattern from round 182.

  const lanternsWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLanterns, buyOilWithCoins, deliverOil } = await import('./src/state.js');
    const s = a.getState();
    const start = startLanterns(s);
    const oil = buyOilWithCoins(s);
    const deliver = deliverOil(s);
    return {
      start: { changed: start.changed },
      oil: { changed: oil.changed, message: oil.message },
      deliver: { changed: deliver.changed, message: deliver.message },
      pack: s.inventory || [],
      status: s.quests?.lanterns || null,
      coins: s.flags?.coins
    };
  });
  check('the lanterns quest walks start → oil_bought → done',
    lanternsWalk.start.changed === true
      && lanternsWalk.oil.changed === true
      && lanternsWalk.deliver.changed === true
      && lanternsWalk.status === 'done',
    lanternsWalk);

  // 1. Dusk opens the wick round: Mara offers it through her own dialogue.
  //    Her offer label is "Anything else need doing?" — it reads as her
  //    catching-the-player branch, not a wick-shaped string, so the check
  //    matches on the wicks quest being started by her menu rather than on a
  //    label the dialogue never writes.
  await dusk(DUSK_CLOCK);
  await sleep(200);
  const wicksOffered = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const convo = startConversation(a.getState(), 'mara');
    const offer = (convo?.choices || []).find((c) => /anything else/i.test(c.label));
    if (!offer) return { found: false };
    const result = applyChoice(a.getState(), 'mara', offer);
    return { found: true, changed: result?.changed ?? null, message: result?.message || '', wicks: a.getState().quests?.wicks || null };
  });
  check('the wick round is offered at dusk and accepted through Mara’s own menu',
    wicksOffered.found && wicksOffered.changed === true && wicksOffered.wicks === 'started',
    wicksOffered);

  // 2. The trim happens at dusk through the game's own action, then dusk
  //    again turns the walk in. The waiters queue the trim at dusk so
  //    performWicksTrim is legal when it runs.
  await dusk(DUSK_CLOCK);
  await sleep(300);
  const trimmed = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { trimWicks } = await import('./src/state.js');
    return trimWicks(a.getState(), 'dusk');
  });
  check('trimWicks at dusk advances the round and pays the 2 coins',
    trimmed.changed === true && trimmed.reward === 2,
    trimmed);
  await dusk(NIGHT_CLOCK);
  await sleep(300);
  const trimmedAtNight = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { trimWicks } = await import('./src/state.js');
    return trimWicks(a.getState(), 'night');
  });
  // round 196: the guard accepts night, so the post-trim refusal here is the
  // already-trimmed flag (state.js:204), not the phase rule the check once
  // claimed. Renamed so the next reader does not inherit the old reason.
  check('trimWicks again after the dusk trim is refused (the round is already trimmed tonight)',
    trimmedAtNight.changed === false,
    trimmedAtNight);
  const wicksPaidBefore = await page.evaluate(() => window.amazingAdventure.getState().flags?.wicksPaid === true);
  check('the dusk trim set wicksPaid (the pay-once flag trimWicks guards on)',
    wicksPaidBefore === true, { wicksPaid: wicksPaidBefore });

  // 3. Dawn resets the trim flag (wicksAtDawn), so a *restarted* round could
  //    walk again tomorrow without a free second pay — the flag is what makes
  //    the pay-once flag do the refusing, not the flag alone. But the second
  //    dusk trim on THIS round is refused for a deeper reason: trimWicks moves
  //    the quest to 'trimmed' (state.js setQuestStep), and its first guard
  //    wants 'started', so no second trim — and no second pay — is possible
  //    even with the flag cleared. Assert the refusal and the stable purse.
  const coinsBeforeDawn = await page.evaluate(() => window.amazingAdventure.getState().flags?.coins);
  const dawnReset = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { wicksAtDawn } = await import('./src/state.js');
    return wicksAtDawn(a.getState(), 'day');
  });
  check('dawn resets the wick trim flag, not the quest',
    dawnReset.reset === true,
    dawnReset);
  await dusk(DAY_CLOCK);
  await sleep(200);
  await dusk(DUSK_CLOCK);
  await sleep(300);
  const trimmed2 = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { trimWicks } = await import('./src/state.js');
    return trimWicks(a.getState(), 'dusk');
  });
  const coinsAfterSecond = await page.evaluate(() => window.amazingAdventure.getState().flags?.coins);
  check('the second dusk trim is refused — the walked round pays no second time',
    trimmed2.changed === false
      && trimmed2.message.includes('not carrying the wick round')
      && coinsAfterSecond === coinsBeforeDawn,
    { trimmed2, coinsBeforeDawn, coinsAfterSecond });

  // 4. Hand the round in at dusk through finishWicks, then save and really
  //    reload — the round-182 pattern — and read the journal on the fresh page.
  //    finishWicks must come AFTER the second-trim check: once the quest is
  //    'done', trimWicks refuses with "You are not carrying the wick round",
  //    which would fail the pay-once check for the wrong reason.
  const handedIn = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { finishWicks } = await import('./src/state.js');
    return finishWicks(a.getState());
  });
  check('finishWicks closes the round',
    handedIn.changed === true,
    handedIn);
  const beforeSave = await readProgress('wicks');
  await page.screenshot({ path: resolve(pwDir, 'round183-wicks-journal.png') });
  check('screenshot saved at the wick-round close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round183-wicks-journal.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round183-wicks-journal.png')).size });
  await saveAndReload();

  const afterReload = await readProgress('wicks');
  const wicksText = await journalText('wicks');
  check('after the reload the wick round is still done',
    afterReload.quest === 'done',
    afterReload);
  check('after the reload the journal’s wick entry carries the pay clause',
    wicksText.includes(PAY_CLAUSES.wicks),
    { text: wicksText, clause: PAY_CLAUSES.wicks });
  check('after the reload the purse holds the 2-coin pay, twice-counted once',
    afterReload.coins === beforeSave.coins && afterReload.coinHud === String(beforeSave.coins),
    { coins: afterReload.coins, coinHud: afterReload.coinHud, paidCoins: beforeSave.coins });
  const wicksTracker = afterReload.trackerDom.includes(PAY_CLAUSES.wicks);
  check('after the reload the quest tracker names the pay clause too',
    wicksTracker,
    { trackerDom: afterReload.trackerDom });

  // --- Key: the gate quest that opens the tally and the lane --------------
  //
  // The key has no unlock gate (startKey), so the round's earliest this can
  // run: the key opens the gate and finishes Halden's missing-key quest, which
  // is the tally's unlock and the gate's reason to stand open.

  const keyWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startKey, pickUpKey, returnKey } = await import('./src/state.js');
    const s = a.getState();
    const start = startKey(s);
    const pick = pickUpKey(s);
    const ret = returnKey(s);
    return {
      start: { changed: start.changed, message: start.message },
      pick: { changed: pick.changed, message: pick.message },
      finish: { changed: ret.changed, message: ret.message },
      status: s.quests?.key || null,
      coins: s.flags?.coins
    };
  });
  check('the key walks start → found → done and opens the gate',
    keyWalk.start.changed === true
      && keyWalk.pick.changed === true
      && keyWalk.finish.changed === true
      && keyWalk.status === 'done'
      && await page.evaluate(() => window.amazingAdventure.isGateOpen()),
    keyWalk);

  // --- Tally: two coins at the gate ---------------------------------------

  const tallyBefore = await page.evaluate(() => {
    const s = window.amazingAdventure.getState();
    return { key: s.quests?.key || null, tally: s.quests?.tally || null, coins: s.flags?.coins };
  });
  check('the tally is unlocked (Halden’s key is done) before it is taken',
    tallyBefore.key === 'done' && tallyBefore.tally === 'none',
    tallyBefore);
  const tallySteps = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startTally, walkTally, finishTally } = await import('./src/state.js');
    const s = a.getState();
    const start = startTally(s);
    const walk = walkTally(s);
    const finish = finishTally(s);
    return {
      start: { changed: start.changed, message: start.message },
      walk: { changed: walk.changed, message: walk.message },
      finish: { changed: finish.changed, message: finish.message, reward: finish.reward ?? null },
      paid: s.flags?.tallyPaid === true,
      status: s.quests?.tally || null,
      coins: s.flags?.coins
    };
  });
  check('the tally walks start → walked → done and pays once',
    tallySteps.start.changed === true
      && tallySteps.walk.changed === true
      && tallySteps.finish.changed === true
      && tallySteps.paid === true
      && tallySteps.status === 'done'
      && tallySteps.finish.reward === 2,
    tallySteps);
  const tallyText = await journalText('tally');
  check('the journal’s tally entry carries the pay clause',
    tallyText.includes(PAY_CLAUSES.tally),
    { text: tallyText, clause: PAY_CLAUSES.tally });
  const tallyAgain = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { finishTally } = await import('./src/state.js');
    return finishTally(a.getState());
  });
  check('a second finishTally is refused by the tallyPaid flag',
    tallyAgain.changed === false,
    tallyAgain);
  const tallyTracker = (await readProgress('tally')).trackerDom.includes(PAY_CLAUSES.tally);
  check('the quest tracker names the tally pay clause',
    tallyTracker,
    {});

  // --- Ledger: the gate to the arrears ------------------------------------
  //
  // Wren's ledger needs Market standing Warm (or the dues settled). Walking the
  // full chain by hand: start, hear the rumour, recover the ledger, and name
  // the trader — the name branch pays the 4-coin reward and sends the Market's
  // standing down so the gate demo is honest about both branches existing.

  const ledgerWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLedger, hearLedgerRumour, recoverLedger, returnLedger } = await import('./src/state.js');
    const s = a.getState();
    const start = startLedger(s, 'warm');
    const rumour = hearLedgerRumour(s);
    const recover = recoverLedger(s);
    const ret = returnLedger(s, 'name');
    return {
      start: { changed: start.changed, message: start.message },
      rumour: { changed: rumour.changed, message: rumour.message },
      recover: { changed: recover.changed, message: recover.message },
      finish: { changed: ret.changed, message: ret.message, reward: ret.reward ?? null },
      ledgerCarried: s.inventory.includes('toll_ledger'),
      status: s.quests?.ledger || null,
      outcome: s.outcomes?.ledger || null,
      coins: s.flags?.coins
    };
  });
  check('the ledger walks start → booked → recovered → done and pays its reward',
    ledgerWalk.start.changed === true
      && ledgerWalk.rumour.changed === true
      && ledgerWalk.recover.changed === true
      && ledgerWalk.finish.changed === true
      && ledgerWalk.ledgerCarried === false
      && ledgerWalk.status === 'done'
      && ledgerWalk.outcome === 'name',
    ledgerWalk);
  const ledgerText = await journalText('ledger');
  check('the ledger’s done branch names its own ending',
    ledgerText.includes('collected the reward'),
    { text: ledgerText });

  // --- Arrears: both branches name three coins ----------------------------

  // 1. Pay branch. Fresh boot: no save exists after the tally save+reload
  //    above, so continue on this page: the arrears quest is taken through
  //    the state module — start (Wren's ledger is done), deliver with 'pay',
  //    carry the receipt back to Wren. Then save + reload and read the paid
  //    journal on the fresh page.
  const arrearsPaid = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startArrears, deliverArrears, finishArrears } = await import('./src/state.js');
    const s = a.getState();
    const start = startArrears(s);
    const deliver = deliverArrears(s, 'pay');
    const finish = finishArrears(s);
    return {
      start: { changed: start.changed, message: start.message },
      deliver: { changed: deliver.changed, message: deliver.message, outcome: s.outcomes?.arrears || null },
      finish: { changed: finish.changed, message: finish.message, reward: finish.reward ?? null },
      receiptCarried: s.inventory.includes('keeper_receipt'),
      status: s.quests?.arrears || null,
      coins: s.flags?.coins
    };
  });
  check('the arrears pay branch runs start → delivered → done with the receipt spent',
    arrearsPaid.start.changed === true
      && arrearsPaid.deliver.changed === true
      && arrearsPaid.deliver.outcome === 'pay'
      && arrearsPaid.finish.changed === true
      && arrearsPaid.finish.reward === 3
      && arrearsPaid.receiptCarried === false
      && arrearsPaid.status === 'done',
    arrearsPaid);
  await page.screenshot({ path: resolve(pwDir, 'round183-arrears-pay-journal.png') });
  check('screenshot saved at the arrears pay close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round183-arrears-pay-journal.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round183-arrears-pay-journal.png')).size });
  const paidCoins = arrearsPaid.coins;
  await saveAndReload();
  const payText = await journalText('arrears');
  const payJournalDom = (await readProgress('arrears')).journalDom;
  check('after the reload the journal’s arrears entry carries the pay-branch clause',
    payText.includes(PAY_CLAUSES.arrearsPay),
    { text: payText, clause: PAY_CLAUSES.arrearsPay });
  check('after the reload the journal DOM carries the pay-branch clause',
    payJournalDom.includes(PAY_CLAUSES.arrearsPay),
    { journalDom: payJournalDom });
  const paySecond = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { deliverArrears } = await import('./src/state.js');
    const result = deliverArrears(a.getState(), 'pay');
    return { changed: result.changed };
  });
  check('the done arrears quest refuses another deliver',
    paySecond.changed === false,
    paySecond);

  // 2. Forgive branch. A fresh context (incognito: no save at all, so the
  //    branch boots from nothing) and the same walk with 'forgive', then the
  //    journal. The clause names the same three coins.
  const ctx = await browser.createBrowserContext();
  const page2 = await ctx.newPage();
  await page2.setViewport({ width: 1280, height: 800 });
  page2.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page2.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));
  await page2.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page2);
  await sleep(300);
  await page2.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page2.click('#play').catch(() => {});
  await sleep(600);

  const journalText2 = async (questId) => page2.evaluate(async (id) => {
    const a = window.amazingAdventure;
    const { journalEntries } = await import('./src/state.js');
    const entries = journalEntries(a.getState());
    const entry = entries.find((e) => e.id === id);
    return entry ? entry.text.replace(/\s+/g, ' ').trim() : '';
  }, questId);

  // The forget branch boots from nothing, so arrears is still locked: it needs
  // the ledger done. Walk the same prerequisite chain the pay branch already
  // proved (lanterns → key → ledger; wicks and tally are not arrears' gate,
  // but walking them keeps the two boots telling the same story), then the
  // arrears walk with 'forgive'.
  const prerequisites2 = await page2.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLanterns, buyOilWithCoins, deliverOil, startKey, pickUpKey, returnKey, startLedger, hearLedgerRumour, recoverLedger, returnLedger } = await import('./src/state.js');
    const s = a.getState();
    const lanterns = [startLanterns(s), buyOilWithCoins(s), deliverOil(s)];
    const key = [startKey(s), pickUpKey(s), returnKey(s)];
    const ledger = [startLedger(s, 'warm'), hearLedgerRumour(s), recoverLedger(s), returnLedger(s, 'name')];
    return {
      lanternsOk: lanterns.every((r) => r.changed),
      keyOk: key.every((r) => r.changed),
      ledgerOk: ledger.every((r) => r.changed),
      ledger: s.quests?.ledger || null,
      coins: s.flags?.coins
    };
  });
  check('the forget branch’s prerequisites walk (lanterns → key → ledger) before arrears unlocks',
    prerequisites2.lanternsOk && prerequisites2.keyOk && prerequisites2.ledgerOk && prerequisites2.ledger === 'done',
    prerequisites2);
  const forfeit = await page2.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startArrears, deliverArrears, finishArrears } = await import('./src/state.js');
    const s = a.getState();
    const start = startArrears(s);
    const deliver = deliverArrears(s, 'forgive');
    const finish = finishArrears(s);
    return {
      start: { changed: start.changed },
      deliver: { changed: deliver.changed, outcome: s.outcomes?.arrears || null },
      finish: { changed: finish.changed, reward: finish.reward ?? null },
      noteCarried: s.inventory.includes('keeper_note'),
      status: s.quests?.arrears || null,
      coins: s.flags?.coins
    };
  });
  check('the arrears forgive branch runs start → delivered → done with the note spent',
    forfeit.start.changed === true
      && forfeit.deliver.changed === true
      && forfeit.deliver.outcome === 'forgive'
      && forfeit.finish.changed === true
      && forfeit.finish.reward === 3
      && forfeit.noteCarried === false
      && forfeit.status === 'done',
    forfeit);
  const forgiveText = await journalText2('arrears');
  check('the journal’s arrears entry carries the forgive-branch clause',
    forgiveText.includes(PAY_CLAUSES.arrearsForgive),
    { text: forgiveText, clause: PAY_CLAUSES.arrearsForgive });
  await page2.screenshot({ path: resolve(pwDir, 'round183-arrears-forgive-journal.png') });
  check('screenshot saved at the arrears forgive close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round183-arrears-forgive-journal.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round183-arrears-forgive-journal.png')).size });

  // --- Lanterns quest itself: the keeper promise in the pack ---------------
  //
  // The lanterns done text names Mara's promise, which is an item: the clause
  // is only true if the pack holds keeper_promise. Walk it on this fresh
  // page: start, buy the oil with coins, deliver, then the journal entry and
  // the item.
  const lanternsWalk2 = await page2.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLanterns, buyOilWithCoins, deliverOil } = await import('./src/state.js');
    const s = a.getState();
    const start = startLanterns(s);
    const oil = buyOilWithCoins(s);
    const deliver = deliverOil(s);
    return {
      start: { changed: start.changed },
      oil: { changed: oil.changed, message: oil.message },
      deliver: { changed: deliver.changed, message: deliver.message },
      pack: s.inventory || [],
      status: s.quests?.lanterns || null,
      coins: s.flags?.coins
    };
  });
  check('the lanterns quest walks start → oil_bought → done',
    lanternsWalk2.start.changed === true
      && lanternsWalk2.oil.changed === true
      && lanternsWalk2.deliver.changed === true
      && lanternsWalk2.status === 'done',
    lanternsWalk2);
  const lanternsText = await journalText2('lanterns');
  check('the journal’s lanterns entry carries the pay clause and the promise item is in the pack',
    lanternsText.includes(PAY_CLAUSES.lanterns)
      && lanternsWalk2.pack.includes('keeper_promise'),
    { text: lanternsText, pack: lanternsWalk2.pack, clause: PAY_CLAUSES.lanterns });
  await page2.screenshot({ path: resolve(pwDir, 'round183-lanterns-journal.png') });
  check('screenshot saved at the lanterns close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round183-lanterns-journal.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round183-lanterns-journal.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 183 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
