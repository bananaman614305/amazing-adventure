// Round 227 browser check: the night round, Pip's note and the arrears reach
// the three keepers' idle small talk.
//
// This boots the real game and checks, through the public dialogue entry
// points on live state objects:
//   1. Oswin's live node offers "The night round" and its reply reads the
//      nightlight quest row;
//   2. Mara's live node offers "Pip’s note" and its reply reads the pipnote row;
//   3. Wren's live node offers "The arrears" and its reply reads the arrears
//      row plus the recorded outcome (forgive is never called paid);
//   4. choosing any of the three remembers its topic;
//   5. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round227.mjs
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
  await sleep(500);

  const result = await page.evaluate(async () => {
    const d = await import('/src/dialogue.js');
    const s = await import('/src/state.js');
    const open = (state, npc) => {
      const node = d.startConversation(state, npc);
      return { labels: node.choices.map((c) => c.label), node };
    };
    const replyFor = (node, label) => {
      const c = node.choices.find((x) => x.label === label);
      return c && typeof c.next === 'function' ? (c.next() || {}).text : null;
    };
    const pick = (state, npc, label) => {
      const node = d.startConversation(state, npc);
      const c = node.choices.find((x) => x.label === label);
      if (!c) return null;
      d.applyChoice(state, npc, c);
      return state.memory[npc]?.lastTopic ?? null;
    };

    // 1. Oswin: night round offered on the fresh node and on the nightlight-done node.
    const oswinFresh = open(s.createInitialState(), 'oswin');
    const oswinDone = s.createInitialState();
    s.setFlag(oswinDone, 'laneEverLit', true);
    s.startNightLight(oswinDone); s.walkNightLight(oswinDone); s.finishNightLight(oswinDone);
    const oswinDoneNode = open(oswinDone, 'oswin');
    const oswinTopic = pick(s.createInitialState(), 'oswin', 'The night round');

    // 2. Mara: Pip's note offered and reading the pipnote row.
    const maraCarried = s.createInitialState();
    s.setQuestStep(maraCarried, 'pipnote', 'note_carried');
    const maraCarriedNode = open(maraCarried, 'mara');
    const maraDone = s.createInitialState();
    s.setQuestStep(maraDone, 'pipnote', 'done');
    const maraDoneReply = replyFor(open(maraDone, 'mara').node, 'Pip’s note');
    const maraFreshReply = replyFor(open(s.createInitialState(), 'mara').node, 'Pip’s note');
    const maraTopic = pick(s.createInitialState(), 'mara', 'Pip’s note');

    // 3. Wren: the arrears offered and reading the row plus outcome. Her idle
    // block sits on the terminal node, reached only once the ledger is closed
    // and the arrears errand has finished, so the states are built that way.
    const wrenReady = () => {
      const st = s.createInitialState();
      s.setQuestStep(st, 'ledger', 'done');
      s.setQuestStep(st, 'arrears', 'done');
      return st;
    };
    const wrenPaid = wrenReady();
    wrenPaid.outcomes.arrears = 'pay';
    const wrenForgiven = wrenReady();
    wrenForgiven.outcomes.arrears = 'forgive';
    const wrenFreshNode = open(wrenReady(), 'wren');
    const wrenPaidReply = replyFor(open(wrenPaid, 'wren').node, 'The arrears');
    const wrenForgivenReply = replyFor(open(wrenForgiven, 'wren').node, 'The arrears');
    const wrenTopic = pick(wrenReady(), 'wren', 'The arrears');

    return {
      oswinFreshHas: oswinFresh.labels.includes('The night round'),
      oswinDoneHas: oswinDoneNode.labels.includes('The night round'),
      oswinFreshReply: replyFor(oswinFresh.node, 'The night round'),
      oswinDoneReply: replyFor(oswinDoneNode.node, 'The night round'),
      oswinTopic,
      maraCarriedHas: maraCarriedNode.labels.includes('Pip’s note'),
      maraCarriedReply: replyFor(maraCarriedNode.node, 'Pip’s note'),
      maraDoneReply,
      maraFreshReply,
      maraTopic,
      wrenFreshHas: wrenFreshNode.labels.includes('The arrears'),
      wrenPaidReply,
      wrenForgivenReply,
      wrenTopic
    };
  });

  check('Oswin offers the night round on the fresh and finished nodes and remembers it',
    result.oswinFreshHas && result.oswinDoneHas && result.oswinTopic === 'night',
    { fresh: result.oswinFreshHas, done: result.oswinDoneHas, topic: result.oswinTopic });
  check('Oswin’s night round reply reads the nightlight row',
    /No night round yet|Light the lane first/.test(result.oswinFreshReply || '') &&
    /walked and paid|burns on my oil/.test(result.oswinDoneReply || ''),
    { fresh: result.oswinFreshReply, done: result.oswinDoneReply });

  check('Mara offers Pip’s note and the reply reads each pipnote step',
    result.maraCarriedHas &&
    /hand it over|folded note/i.test(result.maraCarriedReply || '') &&
    /do not reach me/i.test(result.maraFreshReply || '') &&
    /made me laugh|insufferable/i.test(result.maraDoneReply || '') &&
    result.maraTopic === 'note',
    { carried: result.maraCarriedReply, fresh: result.maraFreshReply, done: result.maraDoneReply, topic: result.maraTopic });

  check('Wren offers the arrears and the reply reads the row and the outcome',
    result.wrenFreshHas &&
    /Paid in full|balance/i.test(result.wrenPaidReply || '') &&
    /Forgiven, not paid/i.test(result.wrenForgivenReply || '') &&
    !/Paid in full/i.test(result.wrenForgivenReply || '') &&
    result.wrenTopic === 'arrears',
    { paid: result.wrenPaidReply, forgiven: result.wrenForgivenReply, topic: result.wrenTopic });

  const shotPath = resolve(pwDir, 'round227-idle-errands.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 227 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
