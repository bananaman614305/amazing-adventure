// Round 240 browser check: Sable's terrace line for the key errand now reads
// where the key is. The fresh and started states keep REACTIONS.key (Halden's
// hint names the crates south-east), 'found' moves to KEY_FOUND_LINE ("off the
// grass by the east wall", take it to Halden, never claims the pack or an open
// gate) and 'done' moves to KEY_DONE_LINE (key back, gate stands open, never
// sends the player back to the grass). The label and the rest of the list stay.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. terraceReaction follows quests.key through started, found and done;
//   2. junk and throwing quest tables degrade without throwing or NaN;
//   3. terraceReactions picks the state-aware line and keeps the short label;
//   4. the wired Sable dialogue offers the key choice and speaks that line;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round240.mjs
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
    const t = await import('/src/terrace.js');
    const d = await import('/src/dialogue.js');
    const s = await import('/src/state.js');

    const seenState = (keyStatus) => {
      const st = s.createInitialState();
      t.visitTerrace(st);
      if (keyStatus !== undefined) st.quests.key = keyStatus;
      return st;
    };
    const lineFor = (status) => {
      const st = seenState(status);
      const line = t.terraceReaction(st, 'key');
      const entry = t.terraceReactions(st).find((r) => r.quest === 'key') || null;
      return { line, entry };
    };

    // Junk and hostile quest tables.
    const junk = {};
    const tryLine = (name, make) => {
      try { junk[name] = t.terraceReaction(make(), 'key'); }
      catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    };
    const base = s.createInitialState();
    const withQuests = (quests) => ({ ...base, flags: { ...base.flags, seen_terrace: true }, quests });
    tryLine('junkNumber', () => withQuests({ key: 9 }));
    tryLine('upperDone', () => withQuests({ key: 'DONE' }));
    tryLine('unknownStatus', () => withQuests({ key: 'teleported' }));
    tryLine('nullQuests', () => withQuests(null));
    tryLine('nullKey', () => withQuests({ key: null }));
    tryLine('throwingTable', () => withQuests({ get key() { throw new Error('boom'); } }));
    const throwing = s.createInitialState();
    t.visitTerrace(throwing);
    Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
    tryLine('throwingQuests', () => throwing);

    // The wired Sable dialogue: the key choice speaks the found line.
    let wired = null;
    try {
      const st = seenState('found');
      const open = d.startConversation(st, 'sable');
      const ch = open.choices.find((x) => x.label === t.REACTION_LABELS.key);
      wired = {
        has: !!ch,
        reply: ch && typeof ch.next === 'function' ? (ch.next() || {}).text ?? null : null
      };
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    const started = lineFor('started');
    const found = lineFor('found');
    const done = lineFor('done');
    // Fresh state with the key untouched has no reaction at all.
    const fresh = t.terraceReaction(seenState(undefined), 'key');

    return {
      reactionKey: t.REACTIONS.key,
      label: t.REACTION_LABELS.key,
      foundConst: t.KEY_FOUND_LINE,
      doneConst: t.KEY_DONE_LINE,
      started, found, done, fresh,
      junk, wired,
      deterministic: (() => {
        const a = seenState('found');
        const b = seenState('found');
        return t.terraceReaction(a, 'key') === t.terraceReaction(b, 'key') &&
          JSON.stringify(t.terraceReactions(a)) === JSON.stringify(t.terraceReactions(b));
      })()
    };
  });

  check('the key reaction follows the key errand through started, found and done',
    result.started.line === result.reactionKey && /south-east|crates/.test(result.started.line) &&
    result.found.line === result.foundConst && result.found.line !== result.reactionKey &&
    /grass/.test(result.found.line) && /east wall/.test(result.found.line) && /Halden/.test(result.found.line) &&
    !/pack|pocket|carrying/i.test(result.found.line) && !/gate (is|stands) open|stands open/i.test(result.found.line) &&
    result.done.line === result.doneConst && result.done.line !== result.reactionKey &&
    result.done.line !== result.found.line &&
    /key back|key is back/i.test(result.done.line) && /gate stands open|gate is open/i.test(result.done.line) &&
    !/look (down|for)|go looking/i.test(result.done.line) &&
    new Set([result.reactionKey, result.foundConst, result.doneConst]).size === 3,
    { started: result.started.line, found: result.found.line, done: result.done.line });

  check('a fresh state with the key untouched has no key reaction',
    result.fresh === '',
    { fresh: result.fresh });

  check('junk and throwing quest tables fall back without throwing or NaN',
    Object.values(result.junk).every((r) => typeof r === 'string' && !/THREW|NaN|undefined/.test(r)) &&
    result.junk.junkNumber === result.reactionKey &&
    result.junk.upperDone === result.reactionKey &&
    result.junk.unknownStatus === result.reactionKey &&
    result.junk.nullQuests === '' && result.junk.nullKey === '' &&
    result.junk.throwingTable === '' && result.junk.throwingQuests === '',
    result.junk);

  check('terraceReactions carries the state-aware line and the short label',
    result.found.entry && result.found.entry.line === result.foundConst &&
    result.found.entry.label === result.label &&
    result.label.length > 0 && result.label.length <= 40 && result.label.length < result.foundConst.length &&
    result.done.entry && result.done.entry.line === result.doneConst,
    { foundEntry: result.found.entry, doneEntry: result.done.entry });

  check('the wired Sable dialogue offers the key choice and speaks the found line',
    result.wired && result.wired.has === true && result.wired.reply === result.foundConst,
    result.wired);

  check('the same state produces the same reaction twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round240-terrace-key.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 240 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
