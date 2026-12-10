// Round 188 browser check: Wren, the clerk who keeps the book.
//
// The NPC-depth survey ranked Wren the thinnest of the six: one idle question,
// no remembered field ever read, and a refusal that dead-ended a new player.
// Part A gave her an idle block as pure data (src/wrenidle.js); Part C wires it
// into her talk and opens the refusal. Part B (an ambient pair) was dropped: she
// is the lane's only NPC, 16-21 m from the nearest other in every phase, so a
// pair could never be within AMBIENT_RANGE 4.5 without moving her across the
// faction gate. This script drives the real booted page and checks the three
// player-facing facts that remain:
//
//   1. Wren's idle tail offers the whole idle block (several questions), not the
//      one "How are the accounts?" it used to.
//   2. Taking an idle choice records a memory topic through applyChoice, and the
//      next visit opens on the recall of that topic — the memory read the survey
//      said was missing.
//   3. The `!unlocked` refusal offers the new substantive reply and it answers
//      without starting the ledger quest.
//
// The checks run against the pure dialogue module the page imported, the same
// way test-round187 drives src/state.js: the booted page proves the modules load
// and stay wired, and the assertions read the exact nodes the game would show.
//
// Run: node scripts/test-round188.mjs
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

  // --- 1. the idle tail offers the whole block --------------------------------
  //
  // With the ledger and the arrears both closed, Wren's talk falls through to
  // its idle tail. (A done ledger with arrears still `none` would hit the
  // arrears-intro branch instead, so the tail needs both quests terminal.)
  // Before this round that tail had exactly one idle question; now it must carry
  // the block from Part A (four questions), plus vouch and Leave. The choice
  // labels are read from the real node the game would show.
  const idle = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { DIALOGUE, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    s.quests = { ...s.quests, ledger: 'done', arrears: 'done' };
    const node = DIALOGUE.wren.talk(s);
    const labels = node.choices.map((c) => c.label);
    return { text: node.text, labels };
  });
  const idleQuestions = idle.labels.filter((label) =>
    /lane lanterns|gate toll|Oswin short|How are the accounts/.test(label));
  check('Wren’s idle tail offers the whole idle block, not one question',
    idleQuestions.length >= 4
      && idle.labels.some((l) => /Leave/.test(l)),
    { labels: idle.labels, idleQuestions });

  // --- 2. an idle choice remembers its topic, and the next visit recalls it ---
  //
  // applyChoice is the single `remember` site. Taking an idle question must write
  // memory.wren.lastTopic, and the very next talk must open on the recall of that
  // topic. This is the memory read the survey found missing for Wren.
  const recall = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { DIALOGUE, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    s.quests = { ...s.quests, ledger: 'done', arrears: 'done' };
    if (s.memory?.wren) delete s.memory.wren;
    const first = DIALOGUE.wren.talk(s);
    // Ask the lane-lanterns question (topic lane_lanterns).
    const ask = first.choices.find((c) => /lane lanterns/i.test(c.label));
    const result = applyChoice(s, 'wren', ask);
    const remembered = s.memory?.wren?.lastTopic || null;
    // The reply node is a terminal line.
    const reply = ask.next();
    // The next visit must open on the recall. Stay in the idle tail (ledger and
    // arrears still done) but clear every live fact the opening keys off, so
    // the remembered topic is the only opening candidate.
    if (s.inventory) s.inventory = s.inventory.filter((i) => i !== 'keeper_promise');
    if (s.perks) delete s.perks.oswin_debt;
    if (s.flags) delete s.flags.laneEverLit;
    const again = DIALOGUE.wren.talk(s);
    return {
      changedFalse: result.changed === false,
      remembered,
      replyText: reply?.text || '',
      againText: again.text
    };
  });
  check('taking an idle question remembers its topic through applyChoice',
    recall.changedFalse === true && recall.remembered === 'lane_lanterns',
    { changedIsFalse: recall.changedFalse, remembered: recall.remembered, reply: recall.replyText });
  check('the next visit opens on the recall of that topic',
    /You asked me about the lane lanterns/i.test(recall.againText),
    { againText: recall.againText });

  // --- 3. the refusal offers the new substantive reply -----------------------
  //
  // A brand-new save has neutral Market standing, so Wren refuses. The refusal
  // used to offer one question and Leave; it now offers a second, substantive
  // reply. Asking it must answer without starting the ledger quest.
  const refusal = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { DIALOGUE } = await import('./src/dialogue.js');
    const s = a.getState();
    // A clean standing, no ledger quest: her refusal branch.
    s.quests = { ...s.quests, ledger: 'none' };
    s.memory = { ...(s.memory || {}) };
    delete s.memory.wren;
    const node = DIALOGUE.wren.talk(s);
    const labels = node.choices.map((c) => c.label);
    const trust = node.choices.find((c) => /Market trust rest on/i.test(c.label));
    const answer = trust ? trust.next() : null;
    return {
      labels,
      hasTrust: Boolean(trust),
      answerText: answer?.text || '',
      ledgerStillNone: s.quests.ledger === 'none'
    };
  });
  check('the refusal offers a substantive reply that answers without starting the quest',
    refusal.hasTrust === true
      && /book that has not been cheated/.test(refusal.answerText)
      && refusal.ledgerStillNone === true,
    { labels: refusal.labels, answer: refusal.answerText, ledger: refusal.ledgerStillNone });

  const shotPath = resolve(pwDir, 'round188-wren-idle.png');
  await page.screenshot({ path: shotPath });
  const shotSize = statSync(shotPath).size;
  check('screenshot saved (byte size only; no visual inspection claimed)',
    shotSize > 1000, { size: shotSize });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 188 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
