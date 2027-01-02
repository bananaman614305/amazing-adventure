// Round 278 browser check: Wren's hand-built reply wording in src/dialogue.js
// now comes from seeded two-entry banks in src/wrenidle.js. The variant depends
// on the save's talk count, so the live checks assert the contract phrases
// rather than one fixed variant.
// Checks:
// 1. the pure banks in the served bundle read the original at rng 0.1, the
//    alternate at 0.9, and are total on hostile input; wrenLettersOpening
//    guards a hostile count;
// 2. live refused Wren (neutral standing) opens on the refusal line and answers
//    both trust questions;
// 3. live unlocked Wren (warm standing) offers the ledger errand, accepts and
//    answers "that sounds like your problem";
// 4. live started Wren with no letter and with two letters opens on the right
//    line and answers the rumour and deduction questions;
// 5. live booked Wren opens on the barrels line and answers where again;
// 6. live recovered Wren opens on the ledger-on-the-stall line;
// 7. live done Wren offers the arrears, hands over the pouch, answers why not
//    send it, and later opens on the still-carrying line;
// 8. live delivered Wren answers the receipt, note and nothing openings, and
//    the arrears-done receipt reply;
// 9. screenshot bytes only; 10. no page errors.
// Run: node scripts/test-round278.mjs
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

  // --- 1. pure banks --------------------------------------------------------------
  const pure = await page.evaluate(async () => {
    const m = await import('./src/wrenidle.js');
    const first = () => 0.1;
    const high = () => 0.9;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    const fns = ['wrenRefusalOpening', 'wrenEarnTrustReply', 'wrenTrustRestReply', 'wrenLookReply',
      'wrenProblemReply', 'wrenBlankPageOpening', 'wrenRumourReply', 'wrenDeductionHintReply',
      'wrenBookedOpening', 'wrenWhereAgainReply', 'wrenRecoveredOpening', 'wrenArrearsOfferOpening',
      'wrenCarryReply', 'wrenWhyNotSendReply', 'wrenArrearsStartedOpening', 'wrenDeliveredReceiptOpening',
      'wrenDeliveredNoteOpening', 'wrenDeliveredNothingOpening', 'wrenArrearsDoneReceiptReply',
      'wrenArrearsDoneNoteReply'];
    return {
      first: fns.map((n) => m[n](first)),
      alt: fns.map((n) => m[n](high)),
      hostile: fns.flatMap((n) => bad.map((b) => m[n](b))),
      letters3: m.wrenLettersOpening(3, first),
      letters1: m.wrenLettersOpening(1, first),
      lettersBad: [m.wrenLettersOpening(0, first), m.wrenLettersOpening(NaN, first), m.wrenLettersOpening(-2, first), m.wrenLettersOpening('three', first)]
    };
  });
  check('pure: Wren banks have the original first variant and a distinct alternate',
    pure.first[0] === 'Wren does not look up from her book. “Market business is for people the Market trusts. Come back when it does.”'
      && pure.first[2] === 'Wren finally looks up. “Toll paid on time. Every purse in the lane enters a column. Trust is just a book that has not been cheated yet.”'
      && pure.first[13] === '“Because whoever carries it has to look Mara in the eye and explain why it is late. Nobody here will do that.”'
      && pure.first.every((t, i) => typeof t === 'string' && t.length > 0 && t !== pure.alt[i]),
    { count: pure.first.length, first0: pure.first[0] });
  check('pure: wrenLettersOpening counts and guards, every bank is total on hostile input',
    /^“You have 3 letters already\./.test(pure.letters3) && /^“You have 1 letter already\./.test(pure.letters1)
      && pure.lettersBad.every((t) => typeof t === 'string' && /^“The ledger is somewhere in this lane\./.test(t))
      && pure.hostile.every((t) => typeof t === 'string' && t.length > 0 && !/NaN|undefined|null/.test(t)),
    { letters3: pure.letters3.slice(0, 40), lettersBad: pure.lettersBad[0].slice(0, 40), hostile: pure.hostile.length });

  // --- 2. live refused Wren ---------------------------------------------------------
  await resetAnd(page, []);
  const wRefused = await talkTo(page, 'wren');
  const wEarn = await chooseBy(page, 'What would earn that trust\\?');
  await closeTalk(page);
  await talkTo(page, 'wren');
  const wRest = await chooseBy(page, 'What does the Market trust rest on\\?');
  check('live refused Wren opens on the refusal line and answers both trust questions',
    wRefused && /^Wren does not look up from her book\. “Market business is for people the Market trusts\./.test(wRefused.text)
      && wEarn && !wEarn.missing && /^Dues paid\. Promises kept\./.test(wEarn.text)
      && wRest && !wRest.missing && /^Wren finally looks up\. “Toll paid on time\./.test(wRest.text),
    { refused: wRefused?.text?.slice(0, 60), earn: wEarn?.text?.slice(0, 40), rest: wRest?.text?.slice(0, 40) });
  await closeTalk(page);

  // --- 3. live unlocked Wren --------------------------------------------------------
  await resetAnd(page, WARM);
  const wOpen = await talkTo(page, 'wren');
  const wLook = await chooseBy(page, 'I could look for it\\.');
  await resetAnd(page, WARM);
  await talkTo(page, 'wren');
  const wProblem = await chooseBy(page, 'That sounds like your problem\\.');
  check('live unlocked Wren offers the ledger errand, accepts and answers the problem line',
    wOpen && wOpen.choices.includes('I could look for it.')
      && wLook && !wLook.missing && /^“Then look\. I want the ledger/.test(wLook.text)
      && wProblem && !wProblem.missing && /^“It is everybody’s problem\. The toll is how the gate stays lit/.test(wProblem.text),
    { look: wLook?.text?.slice(0, 50), problem: wProblem?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 4. live started Wren ---------------------------------------------------------
  await resetAnd(page, STARTED);
  const wBlank = await talkTo(page, 'wren');
  const wRumour = await chooseBy(page, 'Any idea who took it\\?');
  await resetAnd(page, STARTED);
  await talkTo(page, 'wren');
  const wHint = await chooseBy(page, 'How would I find it without being told\\?');
  await resetAnd(page, TWO_LETTERS);
  const wLetters = await talkTo(page, 'wren');
  check('live started Wren opens on the blank-page or letters line and answers the rumour and deduction questions',
    wBlank && /^“The ledger is somewhere in this lane\./.test(wBlank.text)
      && wRumour && !wRumour.missing && /^Wren lowers her voice\. “The quarter is in the ledgers by the barrels\./.test(wRumour.text)
      && wHint && !wHint.missing && /^Ask around\. Cob knows the barrels/.test(wHint.text)
      && wLetters && /^“You have 2 letters already\./.test(wLetters.text),
    { blank: wBlank?.text?.slice(0, 50), letters: wLetters?.text?.slice(0, 60), hint: wHint?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 5. live booked Wren ----------------------------------------------------------
  await resetAnd(page, BOOKED);
  const wBooked = await talkTo(page, 'wren');
  const wAgain = await chooseBy(page, 'Where was it again\\?');
  check('live booked Wren opens on the barrels line and answers where again',
    wBooked && /^“Behind the barrels by the far wall\./.test(wBooked.text)
      && wAgain && !wAgain.missing && /^Wren sighs and points\. “Barrels\. Far wall\./.test(wAgain.text),
    { booked: wBooked?.text?.slice(0, 50), again: wAgain?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 6. live recovered Wren -------------------------------------------------------
  await resetAnd(page, RECOVERED);
  const wRecovered = await talkTo(page, 'wren');
  check('live recovered Wren opens on the ledger-on-the-stall line',
    wRecovered && /^You set the toll ledger on the stall\./.test(wRecovered.text),
    { recovered: wRecovered?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 7. live done Wren: the arrears offer -----------------------------------------
  await resetAnd(page, DONE);
  const wDone = await talkTo(page, 'wren');
  const wOffer = await chooseBy(page, 'I could carry it to her\\.');
  await resetAnd(page, DONE);
  await talkTo(page, 'wren');
  const wWhy = await chooseBy(page, 'Why not send it with someone\\?');
  await resetAnd(page, ARREARS_STARTED);
  const wCarrying = await talkTo(page, 'wren');
  check('live done Wren offers the arrears, hands over the pouch, answers why not, and reminds while carrying',
    wDone && /^Wren closes the ledger and rubs her eyes\./.test(wDone.text)
      && wOffer && !wOffer.missing && /^She weighs a canvas pouch in one hand/.test(wOffer.text)
      && wWhy && !wWhy.missing && /^“Because whoever carries it has to look Mara in the eye/.test(wWhy.text)
      && wCarrying && /^“Still carrying it\? Mara is south, past the gate/.test(wCarrying.text),
    { offer: wOffer?.text?.slice(0, 50), why: wWhy?.text?.slice(0, 50), carrying: wCarrying?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 8. live delivered Wren: receipt, note, nothing, done -------------------------
  await resetAnd(page, ARREARS_STARTED);
  await page.evaluate(async () => {
    const s = await import('./src/state.js');
    s.deliverArrears(window.amazingAdventure.getState(), 'pay');
  });
  const wReceipt = await talkTo(page, 'wren');
  const wHanded = await chooseBy(page, "Hand over Mara’s receipt");
  await resetAnd(page, ARREARS_STARTED);
  await page.evaluate(async () => {
    const s = await import('./src/state.js');
    s.deliverArrears(window.amazingAdventure.getState(), 'forgive');
  });
  const wNote = await talkTo(page, 'wren');
  await resetAnd(page, ARREARS_STARTED);
  await page.evaluate(async () => {
    const s = await import('./src/state.js');
    s.setQuestStep(window.amazingAdventure.getState(), 'arrears', 'delivered');
  });
  const wNothing = await talkTo(page, 'wren');
  check('live delivered Wren opens on the receipt, note and nothing lines and pays the receipt reply',
    wReceipt && /^Wren reads Mara’s mark twice\./.test(wReceipt.text)
      && wHanded && !wHanded.missing && /^“Then the lane is square\. Take this for the walk/.test(wHanded.text)
      && wNote && /^Wren reads Mara’s note and her jaw tightens\./.test(wNote.text)
      && wNothing && /^“You came back without anything from Mara\./.test(wNothing.text),
    { receipt: wReceipt?.text?.slice(0, 50), handed: wHanded?.text?.slice(0, 50), note: wNote?.text?.slice(0, 50), nothing: wNothing?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 9. screenshot (bytes only) and page errors ---------------------------------
  const shot = resolve(pwDir, 'round278-wren-replies.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round278-wren-replies.png', bytes });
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
