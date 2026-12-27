// Round 230 browser check: the two late errands are now spoken about while
// they are still in flight, not only once they are settled. Halden's idle
// replies read the in-flight quest steps (ledger: started/booked/recovered;
// arrears: started/delivered) below the recorded outcome, and the lane's
// notice board posts an in-flight arrears line in the same precedence.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. the idle block still has six choices in order;
//   2. Halden's ledger reply reads the three in-flight steps, and each keeps
//      its wording and stays off the settled words;
//   3. Halden's arrears reply reads the two in-flight steps likewise;
//   4. a recorded outcome outranks the in-flight step in both replies;
//   5. junk quest tables (null, junk values, a throwing getter) never throw;
//   6. the notice board posts the started/delivered arrears lines, and a
//      recorded outcome outranks the step there too;
//   7. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round230.mjs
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
    const h = await import('/src/haldenidle.js');
    const a = await import('/src/areas.js');
    const s = await import('/src/state.js');
    const rng = () => 0.5;
    const withQuests = (quests, outcomes) => {
      const st = s.createInitialState();
      Object.assign(st.quests, quests || {});
      st.outcomes = { ...(outcomes || {}) };
      return st;
    };
    const replyFor = (st, topic) => {
      const { node } = h.haldenIdle(st, rng, 'day');
      const choice = node.choices.find((c) => c.topic === topic);
      return choice ? choice.reply : null;
    };

    const ledgerAt = (status) => replyFor(withQuests({ ledger: status }), 'ledger');
    const arrearsAt = (status) => replyFor(withQuests({ arrears: status }), 'arrears');

    const junk = {};
    for (const [name, st] of Object.entries({
      nullQuests: { ...s.createInitialState(), quests: null },
      junkQuests: { ...s.createInitialState(), quests: { ledger: 7, arrears: null } }
    })) {
      try {
        junk[name] = [replyFor(st, 'ledger'), replyFor(st, 'arrears')];
      } catch (e) {
        junk[name] = `THREW: ${e && e.message}`;
      }
    }
    const hostile = s.createInitialState();
    Object.defineProperty(hostile, 'quests', { get() { throw new Error('boom'); } });
    try {
      junk.throwingQuests = [replyFor(hostile, 'ledger'), replyFor(hostile, 'arrears')];
    } catch (e) {
      junk.throwingQuests = `THREW: ${e && e.message}`;
    }

    const noticeJunk = {};
    const noticeWith = (mutate) => {
      const st = s.createInitialState();
      mutate(st);
      try {
        return a.noticeText(st, 'warm');
      } catch (e) {
        return `THREW: ${e && e.message}`;
      }
    };
    noticeJunk.nullQuests = noticeWith((st) => { st.quests = null; });
    noticeJunk.junkValue = noticeWith((st) => { st.quests.arrears = 7; });
    noticeJunk.throwing = noticeWith((st) => { Object.defineProperty(st, 'quests', { get() { throw new Error('boom'); } }); });

    return {
      topics: h.haldenIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.topic),
      ledgerStarted: ledgerAt('started'),
      ledgerBooked: ledgerAt('booked'),
      ledgerRecovered: ledgerAt('recovered'),
      ledgerNamedWins: replyFor(withQuests({ ledger: 'recovered' }, { ledger: 'name' }), 'ledger'),
      arrearsStarted: arrearsAt('started'),
      arrearsDelivered: arrearsAt('delivered'),
      arrearsPaidWins: replyFor(withQuests({ arrears: 'delivered' }, { arrears: 'pay' }), 'arrears'),
      junk,
      noticeStarted: a.noticeText(withQuests({ arrears: 'started' }), 'warm'),
      noticeDelivered: a.noticeText(withQuests({ arrears: 'delivered' }), 'warm'),
      noticePaidWins: a.noticeText(withQuests({ arrears: 'started' }, { arrears: 'pay' }), 'warm'),
      noticeDefault: a.noticeText(s.createInitialState(), 'warm'),
      noticeJunk,
      deterministic: JSON.stringify(h.haldenIdle(withQuests({ ledger: 'recovered', arrears: 'delivered' }), rng, 'day')) ===
        JSON.stringify(h.haldenIdle(withQuests({ ledger: 'recovered', arrears: 'delivered' }), rng, 'day'))
    };
  });

  check('the idle block still has six choices in order',
    JSON.stringify(result.topics) === JSON.stringify(['gate', 'tally', 'toll', 'ledger', 'arrears', 'walls']),
    { topics: result.topics });

  check('the ledger reply reads the in-flight steps',
    /missing/i.test(result.ledgerStarted) && /ledger/i.test(result.ledgerStarted) &&
    /barrels/i.test(result.ledgerBooked) && /Wren/.test(result.ledgerBooked) &&
    /carry/i.test(result.ledgerRecovered) && /Wren/.test(result.ledgerRecovered) &&
    new Set([result.ledgerStarted, result.ledgerBooked, result.ledgerRecovered]).size === 3 &&
    [result.ledgerStarted, result.ledgerBooked, result.ledgerRecovered].every((r) => !/named|no names/i.test(r)),
    { started: result.ledgerStarted, booked: result.ledgerBooked, recovered: result.ledgerRecovered });

  check('the arrears reply reads the in-flight steps',
    /pouch/i.test(result.arrearsStarted) && /Mara/.test(result.arrearsStarted) &&
    /mark/i.test(result.arrearsDelivered) && /Mara|Wren/.test(result.arrearsDelivered) &&
    result.arrearsStarted !== result.arrearsDelivered &&
    [result.arrearsStarted, result.arrearsDelivered].every((r) => !/paid|written off|forgiven/i.test(r)),
    { started: result.arrearsStarted, delivered: result.arrearsDelivered });

  check('a recorded outcome outranks the in-flight step',
    /named/i.test(result.ledgerNamedWins) && !/carry/i.test(result.ledgerNamedWins) &&
    /paid/i.test(result.arrearsPaidWins) && !/mark/i.test(result.arrearsPaidWins),
    { ledger: result.ledgerNamedWins, arrears: result.arrearsPaidWins });

  const junkOk = Object.values(result.junk).every((replies) =>
    Array.isArray(replies) && replies.length === 2 && replies.every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined/.test(r)));
  check('junk and throwing quest tables never throw', junkOk, result.junk);

  check('the notice board posts the in-flight arrears lines',
    /arrears/i.test(result.noticeStarted) && /pouch|fountain/i.test(result.noticeStarted) &&
    /mark/i.test(result.noticeDelivered) && /Wren|column/i.test(result.noticeDelivered) &&
    result.noticeStarted !== result.noticeDelivered &&
    result.noticeStarted !== result.noticeDefault && result.noticeDelivered !== result.noticeDefault &&
    [result.noticeStarted, result.noticeDelivered].every((n) => !/paid in full|written off|forgiven/i.test(n)),
    { started: result.noticeStarted, delivered: result.noticeDelivered, default: result.noticeDefault });

  check('a recorded outcome outranks the in-flight step on the board',
    /paid in full/i.test(result.noticePaidWins) && !/pouch/i.test(result.noticePaidWins),
    { line: result.noticePaidWins });

  check('junk quest tables fall through to the default notice',
    Object.values(result.noticeJunk).every((n) => n === result.noticeDefault),
    result.noticeJunk);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round230-inflight-errands.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 230 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
