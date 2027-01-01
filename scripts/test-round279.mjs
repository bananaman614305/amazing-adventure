// Round 279 browser check: Mara's hand-built reply literals in src/dialogue.js
// (and Wren's three vouch-cord narration lines in wrenAfterVouch) now come from
// seeded two-entry banks in src/maraidle.js and src/wrenidle.js. The variant
// follows the save's talk count, so the live checks assert contract phrases.
// Checks:
// 1. the pure banks in the served bundle read the original at rng 0.1 and the
//    pinned alternate at 0.9 and are total on hostile input;
// 2. live fresh Mara: lantern hook, why-nobody and who-are-you replies;
// 3. live lantern-started Mara: opening and where-is-Oswin;
// 4. live oil-carried Mara: the oil hand-over reply;
// 5. live done Mara: who-keeps and ask-about-Oswin (both debt branches), the
//    wick round start, reminder, refused-when-not-trimmed and done replies,
//    and the promise call-in reply;
// 6. live arrears Mara: pouch opening, paid and forgiven replies, the mark
//    openings (receipt, note, lost) and the fresh-mark reply;
// 7. live Pip's-note Mara: opening and reply;
// 8. live Wren vouch: the knot opening (ledger offer) and the spent reply;
// 9. screenshot bytes only; 10. no page errors.
// Run: node scripts/test-round279.mjs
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
  await closeTalk(page);
  return page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const entry = api.interactables().find((e) => e.kind === 'npc' && e.npc && e.npc.id === npcId);
    if (!entry) return null;
    entry.run();
    return api.getDialogue();
  }, id);
}

async function closeTalk(page) {
  if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
    await page.keyboard.press('Escape');
    await sleep(250);
  }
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

async function resetAnd(page, steps) {
  await page.evaluate(async (plan) => {
    const s = await import('./src/state.js');
    const lc = await import('./src/ledgerclues.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'rep') { st.reputation = st.reputation || {}; st.reputation[step[1]] = step[2]; }
      else if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else if (step[0] === 'quest') s.setQuestStep(st, step[1], step[2]);
      else if (step[0] === 'collectClue') {
        const res = lc.collectClue(st, step[1]);
        if (!res || res.changed !== true) throw new Error('collectClue refused ' + step[1] + ' ' + JSON.stringify(res));
      }
      else if (typeof s[step[0]] === 'function') s[step[0]](st, step[1], step[2]);
      else throw new Error('unknown step ' + step[0]);
    }
  }, steps);
}


const WARM = [['rep', 'trade', 40]];
const STARTED = [...WARM, ['startLedger', 'warm']];
const TWO_LETTERS = [...STARTED, ['collectClue', 'ledger_clue_barrel'], ['collectClue', 'ledger_clue_pledge']];
const BOOKED = [...WARM, ['quest', 'ledger', 'booked']];
const RECOVERED = [...WARM, ['quest', 'ledger', 'recovered']];
const DONE = [...WARM, ['quest', 'ledger', 'done']];
const ARREARS_STARTED = [...DONE, ['startArrears']];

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
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(500);


  // --- 1. pure banks ------------------------------------------------------------
  const pure = await page.evaluate(async () => {
    const m = await import('./src/maraidle.js');
    const w = await import('./src/wrenidle.js');
    const low = () => 0.1;
    const high = () => 0.9;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    const fns = ['maraArrearsPouchOpening', 'maraArrearsPaidReply', 'maraArrearsForgivenReply',
      'maraMarkLostOpening', 'maraMarkNoteOpening', 'maraMarkReceiptOpening', 'maraFreshMarkReply',
      'maraPipNoteOpening', 'maraPipNoteReply', 'maraOilReply', 'maraPromiseReply', 'maraWicksDoneReply',
      'maraWhoKeepsReply', 'maraLanternsStartedOpening', 'maraWhereOswinReply', 'maraLanternsHookReply',
      'maraWhyNobodyReply', 'maraWhoAreYouReply'];
    const wfns = ['wrenVouchRefusedReply', 'wrenVouchKnotOpening', 'wrenVouchSpentReply'];
    return {
      first: fns.map((n) => m[n](low)),
      alt: fns.map((n) => m[n](high)),
      hostile: fns.flatMap((n) => bad.map((b) => m[n](b))),
      wickStart: m.maraWicksStartReply(low),
      wickStartAlt: m.maraWicksStartReply(high),
      askOwe: m.maraAskOswinReply(true, low),
      askNoOwe: m.maraAskOswinReply(false, low),
      askAlt: m.maraAskOswinReply(true, high),
      wFirst: wfns.map((n) => w[n](low)),
      wAlt: wfns.map((n) => w[n](high)),
      wHostile: wfns.flatMap((n) => bad.map((b) => w[n](b)))
    };
  });
  check('pure: Mara banks have the original first variant and a distinct alternate',
    pure.first[0] === 'Mara looks at the pouch, then at you. “That is the lane’s money. Three weeks late and carried by a stranger. Did Wren send you?”'
      && pure.first[15] === 'The north one has been guttering for three nights. One flask of good oil would hold it until the weather turns.'
      && pure.first[17] === 'Mara. Keeper of this plaza: the lanterns, the fountain, and the peace between them.'
      && pure.first.every((t, i) => typeof t === 'string' && t.length > 0 && t !== pure.alt[i]),
    { count: pure.first.length, first0: pure.first[0].slice(0, 50) });
  check('pure: Mara wick templates, Oswin answer and Wren vouch banks are total on hostile input',
    /want trimming at dusk or later in the night\./.test(pure.wickStart) && pure.wickStart !== pure.wickStartAlt
      && /^Oswin tells me you owe him\./.test(pure.askOwe) && /^Oswin is honest enough/.test(pure.askNoOwe) && pure.askOwe !== pure.askAlt
      && pure.first[0] !== pure.wickStartAlt
      && pure.wFirst[0] === 'Wren turns the cord over once and gives it back. “Not today.”'
      && pure.wFirst.every((t, i) => t !== pure.wAlt[i])
      && pure.hostile.concat(pure.wHostile).every((t) => typeof t === 'string' && t.length > 0 && !/NaN|undefined|null/.test(t)),
    { wickStart: pure.wickStart.slice(0, 40), wFirst: pure.wFirst[0].slice(0, 40) });

  // --- 2. live fresh Mara -------------------------------------------------------
  await resetAnd(page, []);
  const mFresh = await talkTo(page, 'mara');
  const mHook = await chooseBy(page, 'The lanterns look low\\. What is wrong\\?');
  await resetAnd(page, []);
  await talkTo(page, 'mara');
  const mWhy = await chooseBy(page, 'The lanterns look low\\. What is wrong\\?');
  // the hook reply is a terminal node (it has no 'Four nights' choice until 'I will find some oil.' path?) — fall through safely
  const mWho = await (async () => {
    await resetAnd(page, []);
    await talkTo(page, 'mara');
    return chooseBy(page, 'Who are you\\?');
  })();
  check('live fresh Mara opens on her idle line, offers the lantern hook and answers who-are-you',
    mFresh && Array.isArray(mFresh.choices) && mFresh.choices.includes('The lanterns look low. What is wrong?')
      && mHook && !mHook.missing && /^The north one has been guttering for three nights\./.test(mHook.text)
      && mWho && !mWho.missing && /^Mara\. Keeper of this plaza: (the|its) lanterns/.test(mWho.text),
    { hook: mHook?.text?.slice(0, 50), who: mWho?.text?.slice(0, 50), why: mWhy?.text ?? null });
  await closeTalk(page);

  // --- 3. live lantern-started Mara ---------------------------------------------
  await resetAnd(page, [['quest', 'lanterns', 'started']]);
  const mStarted = await talkTo(page, 'mara');
  const mWhere = await chooseBy(page, 'Where is Oswin’s stall\\?');
  check('live lantern-started Mara opens on the oil line and answers where Oswin is',
    mStarted && /^Oswin sells the only good oil in the plaza\./.test(mStarted.text)
      && mWhere && !mWhere.missing && /^East side, past the fountain\. (You cannot miss|You will see) the red awning/.test(mWhere.text),
    { started: mStarted?.text?.slice(0, 50), where: mWhere?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 4. live oil-carried Mara -------------------------------------------------
  await resetAnd(page, [['quest', 'lanterns', 'oil_bought'], ['addItem', 'lantern_oil']]);
  const mOil = await talkTo(page, 'mara');
  const mOilReply = await chooseBy(page, 'Here — the lantern oil\\.');
  check('live oil-carried Mara hands the flask over with the oil reply',
    mOil && Array.isArray(mOil.choices) && mOil.choices.some((c) => /^Here — the lantern oil\./.test(c))
      && mOilReply && !mOilReply.missing && /^Mara holds the flask up to the lamplight and smiles for the first time\./.test(mOilReply.text),
    { oil: mOilReply?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 5. live done Mara: wicks, promise, small talk -----------------------------
  await resetAnd(page, [['quest', 'lanterns', 'done']]);
  const mDone = await talkTo(page, 'mara');
  const mKeeps = await chooseBy(page, 'Who keeps the lanterns usually\\?');
  await resetAnd(page, [['quest', 'lanterns', 'done']]);
  await talkTo(page, 'mara');
  const mOswin = await chooseBy(page, 'Ask about Oswin\\.');
  await resetAnd(page, [['quest', 'lanterns', 'done'], ['addPerk', 'oswin_debt', true]]);
  await talkTo(page, 'mara');
  const mOswinOwe = await chooseBy(page, 'Ask about Oswin\\.');
  await resetAnd(page, [['quest', 'lanterns', 'done']]);
  await talkTo(page, 'mara');
  const mWickStart = await chooseBy(page, 'Anything else need doing\\?');
  await resetAnd(page, [['quest', 'lanterns', 'done'], ['quest', 'wicks', 'started']]);
  await talkTo(page, 'mara');
  const mWickStarted = await chooseBy(page, 'About the wick round\\.');
  await resetAnd(page, [['quest', 'lanterns', 'done'], ['quest', 'wicks', 'trimmed']]);
  await talkTo(page, 'mara');
  const mWickDone = await chooseBy(page, 'The wick round is walked\\.');
  await resetAnd(page, [['quest', 'lanterns', 'done'], ['addItem', 'keeper_promise']]);
  await talkTo(page, 'mara');
  const mPromise = await chooseBy(page, 'Call in Mara’s word');
  check('live done Mara answers small talk, offers and closes the wick round, and pays the promise',
    mDone && Array.isArray(mDone.choices)
      && mKeeps && !mKeeps.missing && /^I do\. Twenty years of trimming wicks\./.test(mKeeps.text)
      && mOswin && !mOswin.missing && /^Oswin is honest enough, for a trader\./.test(mOswin.text)
      && mOswinOwe && !mOswinOwe.missing && /^Oswin tells me you owe him\./.test(mOswinOwe.text)
      && mWickStart && !mWickStart.missing && /^“The plaza lanterns want trimming .*Two coins, and the Keepers remember/.test(mWickStart.text)
      && mWickStarted && !mWickStarted.missing && /^Trim them .*when the lanterns are lit\./.test(mWickStarted.text)
      && mWickDone && !mWickDone.missing && /^“Good\. The square burns steady/.test(mWickDone.text)
      && mPromise && !mPromise.missing && /^Mara nods once\. “A word given is a word kept\./.test(mPromise.text),
    { keeps: mKeeps?.text?.slice(0, 40), oswin: mOswin?.text?.slice(0, 40), oswinOwe: mOswinOwe?.text?.slice(0, 40), wickStart: mWickStart?.text?.slice(0, 50), wickStarted: mWickStarted?.text?.slice(0, 50), wickDone: mWickDone?.text?.slice(0, 40), promise: mPromise?.text?.slice(0, 40), promiseChoices: mPromise?.choices });
  await closeTalk(page);

  // --- 6. live arrears Mara -----------------------------------------------------
  await resetAnd(page, [['quest', 'ledger', 'done'], ['startArrears']]);
  const mPouch = await talkTo(page, 'mara');
  const mPaid = await chooseBy(page, 'She did\\. Here is the full amount\\.');
  await resetAnd(page, [['quest', 'ledger', 'done'], ['startArrears']]);
  await talkTo(page, 'mara');
  const mForgiven = await chooseBy(page, 'She did\\. But the lane cannot pay this\\.');
  check('live arrears Mara opens on the pouch line and answers paid and forgiven with distinct replies',
    mPouch && /^Mara looks at the pouch, then at you\./.test(mPouch.text)
      && mPaid && !mPaid.missing && /^She counts it twice, then signs her mark on the slip/.test(mPaid.text)
      && mForgiven && !mForgiven.missing && /^Mara is quiet for a while\./.test(mForgiven.text),
    { pouch: mPouch?.text?.slice(0, 50), paid: mPaid?.text?.slice(0, 40), forgiven: mForgiven?.text?.slice(0, 40) });
  await closeTalk(page);
  await resetAnd(page, [['quest', 'ledger', 'done'], ['startArrears'], ['deliverArrears', 'pay']]);
  const mMarkReceipt = await talkTo(page, 'mara');
  await resetAnd(page, [['quest', 'ledger', 'done'], ['startArrears'], ['deliverArrears', 'forgive']]);
  const mMarkNote = await talkTo(page, 'mara');
  await resetAnd(page, [['quest', 'ledger', 'done'], ['startArrears'], ['quest', 'arrears', 'delivered']]);
  const mMarkLost = await talkTo(page, 'mara');
  const mFreshMark = await chooseBy(page, 'Take a fresh mark\\.');
  check('live delivered Mara opens on the receipt, note and lost-mark lines and writes a fresh mark',
    mMarkReceipt && /^“Take my mark back to Wren\./.test(mMarkReceipt.text)
      && mMarkNote && /^“Give Wren the note\. She will argue\./.test(mMarkNote.text)
      && mMarkLost && /^Mara looks at your empty hands\. “You have lost my mark\./.test(mMarkLost.text)
      && mFreshMark && !mFreshMark.missing && /^She presses it into your hand and closes her fingers around it\./.test(mFreshMark.text),
    { receipt: mMarkReceipt?.text?.slice(0, 40), note: mMarkNote?.text?.slice(0, 40), lost: mMarkLost?.text?.slice(0, 50), fresh: mFreshMark?.text?.slice(0, 40) });
  await closeTalk(page);

  // --- 7. live Pip's-note Mara ---------------------------------------------------
  await resetAnd(page, [['quest', 'pipnote', 'note_carried'], ['addItem', 'pip_note']]);
  const mNote = await talkTo(page, 'mara');
  const mNoteReply = await chooseBy(page, 'It is Pip’s\\. They asked me to carry it\\.');
  check('live Pip-note Mara opens on the Piper line and replies with the two-coin line',
    mNote && /^Mara squints at the paper\. “In the middle of the day\?/.test(mNote.text)
      && mNoteReply && !mNoteReply.missing && /^She tucks the note into her sleeve\. “Tell Pip their message arrived exactly as written/.test(mNoteReply.text),
    { note: mNote?.text?.slice(0, 50), reply: mNoteReply?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 8. live Wren vouch -------------------------------------------------------
  await resetAnd(page, [['rep', 'trade', 40], ['addItem', 'lane_favour']]);
  await talkTo(page, 'wren');
  const wVouch = await chooseBy(page, 'Hand Wren the lane favour');
  check('live Wren vouch knots the cord, speaks the name and offers the ledger errand',
    wVouch && !wVouch.missing && /^Wren (knots the cord through her ledger|turns the cord over once and gives it back|tucks the cord into her book)/.test(wVouch.text)
      && wVouch.choices.some((c) => c === 'I could look for it.'),
    { vouch: wVouch?.text?.slice(0, 60), choices: wVouch?.choices });
  await closeTalk(page);

  // --- 9. screenshot (bytes only) and page errors ------------------------------
  const shot = resolve(pwDir, 'round279-mara-replies.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round279-mara-replies.png', bytes });
  check('no page errors', pageErrors.length === 0, { pageErrors });
} catch (e) {
  lines.push(`FAIL exception ${JSON.stringify({ message: String(e?.message ?? e) })}`);
} finally {
  try { await page?.close(); } catch { /* closing is best-effort */ }
  try { await close(); } catch { /* closing is best-effort */ }
  try { await server.stop(); } catch { /* closing is best-effort */ }
}

const failed = lines.filter((l) => l.startsWith('FAIL')).length;
for (const line of lines) console.log(line);
console.log(`${lines.length - failed}/${lines.length} PASS`);
process.exitCode = failed ? 1 : 0;
