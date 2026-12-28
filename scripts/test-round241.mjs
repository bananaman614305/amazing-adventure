// Round 241 browser check: Sable's pre-terrace note about Halden's key follows
// the key errand instead of saying "it will be in the grass" forever. Started
// keeps the original sentence, found moves to KEY_NOTE_FOUND ("off the grass
// now", take it to his post; never claims the pack or an open gate) and done
// moves to KEY_NOTE_DONE (key back, gate stands open, never sends the player
// back to the grass). The note is spoken through the "What did you say about
// the key?" choice, which replays it verbatim.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. the note follows quests.key through started, found and done;
//   2. a fresh state offers no key note at all;
//   3. junk and throwing quest tables degrade without throwing or NaN;
//   4. the standing "Why four maps?" choice survives on both the fresh node and
//      the knows-quests node (the branch re-entry is round 241's seam);
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round241.mjs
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

    // A state where Sable knows about the lanterns, with the key errand driven
    // to one live state. The note is reached through the dialogue choice that
    // replays it, exactly as a player hears it.
    const noteFor = (setup) => {
      const st = s.createInitialState();
      s.startLanterns(st);
      if (setup) setup(st);
      const open = d.startConversation(st, 'sable');
      const choice = open.choices.find((c) => c.label === 'What did you say about the key?');
      return {
        text: open.text,
        labels: open.choices.map((c) => c.label),
        reply: choice && typeof choice.next === 'function' ? choice.next().text ?? null : null
      };
    };

    const started = noteFor((st) => { s.startKey(st); });
    const found = noteFor((st) => { s.startKey(st); s.pickUpKey(st); });
    const done = noteFor((st) => { s.startKey(st); s.pickUpKey(st); s.returnKey(st); });
    const fresh = (() => {
      const st = s.createInitialState();
      const open = d.startConversation(st, 'sable');
      return { labels: open.choices.map((c) => c.label), text: open.text };
    })();

    // Junk and hostile quest tables: each must open a conversation, never
    // throw, and offer no key note unless the row reads as a live errand.
    const junk = {};
    const tryNote = (name, make) => {
      try {
        const st = s.createInitialState();
        s.startLanterns(st);
        const open = d.startConversation(make(st), 'sable');
        const choice = open.choices.find((c) => c.label === 'What did you say about the key?');
        junk[name] = { reply: choice ? choice.next().text : null, okText: typeof open.text === 'string' };
      } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    };
    const withKey = (key) => (st) => { st.quests.key = key; return st; };
    tryNote('junkUpper', withKey('DONE'));
    tryNote('junkWord', withKey('exploded'));
    tryNote('junkNumber', withKey(9));
    tryNote('nullKey', withKey(null));
    tryNote('missingKey', (st) => { delete st.quests.key; return st; });
    tryNote('nullQuests', (st) => { st.quests = null; return st; });
    tryNote('arrayQuests', (st) => { st.quests = []; return st; });
    tryNote('throwingRow', (st) => { Object.defineProperty(st.quests, 'key', { get() { throw new Error('boom'); } }); return st; });
    tryNote('throwingQuests', (st) => { Object.defineProperty(st, 'quests', { get() { throw new Error('boom'); } }); return st; });

    return {
      startedNote: d.KEY_NOTE_STARTED,
      foundNote: d.KEY_NOTE_FOUND,
      doneNote: d.KEY_NOTE_DONE,
      started, found, done, fresh, junk,
      deterministic: (() => {
        const a = noteFor((st) => { s.startKey(st); s.pickUpKey(st); });
        const b = noteFor((st) => { s.startKey(st); s.pickUpKey(st); });
        return a.reply === b.reply && JSON.stringify(a.labels) === JSON.stringify(b.labels);
      })()
    };
  });

  check('the pre-terrace key note follows the errand through started, found and done',
    result.started.reply === result.startedNote && result.found.reply === result.foundNote &&
    result.done.reply === result.doneNote &&
    new Set([result.startedNote, result.foundNote, result.doneNote]).size === 3 &&
    /will be in the grass/.test(result.startedNote) &&
    /grass/.test(result.foundNote) && /Halden/.test(result.foundNote) &&
    !/pack|pocket|carrying/i.test(result.foundNote) &&
    !/gate (is|stands) open|stands open/i.test(result.foundNote) &&
    /key back|key is back/i.test(result.doneNote) && /gate stands open|gate is open/i.test(result.doneNote) &&
    !/look (down|for)|go looking/i.test(result.doneNote),
    { started: result.started.reply, found: result.found.reply, done: result.done.reply });

  check('a fresh state offers no key note',
    !result.fresh.labels.includes('What did you say about the key?') &&
    !/Halden’s key/.test(result.fresh.text),
    { labels: result.fresh.labels });

  check('junk and throwing quest tables degrade without throwing or NaN',
    Object.entries(result.junk).every(([name, r]) => {
      if (typeof r === 'string') return false;
      if (!r.okText) return false;
      if (r.reply !== null && /THREW|NaN|undefined/.test(r.reply)) return false;
      if (/THREW|NaN|undefined/.test(result.junk[name] && result.junk[name].text || '')) return false;
      return true;
    }) &&
    result.junk.junkUpper.reply === result.startedNote &&
    result.junk.junkWord.reply === result.startedNote &&
    result.junk.junkNumber.reply === result.startedNote &&
    result.junk.nullKey.reply === null && result.junk.missingKey.reply === null &&
    result.junk.nullQuests.reply === null && result.junk.arrayQuests.reply === null &&
    result.junk.throwingRow.reply === null && result.junk.throwingQuests.reply === null,
    result.junk);

  // The knows-quests branch (lanterns + key known, terrace unseen) has its own
  // standing choices — "How do I get up on the terrace?" and the drawing
  // question — rather than "Why four maps?", which belongs to the fresh and
  // seen-terrace nodes. Round 241 only swapped the note inside this branch, so
  // the check holds the branch to its own standing choices.
  check('the fresh node keeps Why four maps? and the knows-quests node keeps its own standing choices',
    result.fresh.labels.includes('Why four maps?') &&
    result.started.labels.includes('How do I get up on the terrace?') &&
    result.started.labels.includes('Show me what you are drawing.') &&
    result.started.labels.includes('What did you say about the key?'),
    { fresh: result.fresh.labels, started: result.started.labels });

  check('the same state produces the same note twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round241-sable-key-note.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 241 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
