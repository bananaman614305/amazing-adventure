// Round 189 browser check: Pip, the child who notices things.
//
// The round-188 NPC survey left Pip the thinnest of the six. Her whole talk is
// the `cheer` quest ladder plus two one-line questions, and the ribbon she hands
// the player on finishing it is never mentioned again. Part A gave her an idle
// block as pure data (src/pipidle.js); Part B (wired in src/dialogue.js in
// parallel) offers those questions in her default and done nodes and opens on a
// remembered topic, exactly as round 188 did for Wren. This script drives the
// real booted page and checks the player-facing facts that wiring must produce:
//
//   1. Pip's default node offers the whole idle block (four labelled questions)
//      plus Leave, and its opening line is real text.
//   2. Taking the ribbon question records memory.pip.lastTopic === 'ribbon'
//      through applyChoice -- the single remember site -- and the choice's `next`
//      node carries the same ribbon reply the pure module holds.
//   3. The very next talk opens on the recall line, which differs from the
//      fresh-state opening and mentions the ribbon: the memory read the survey
//      found missing.
//   4. With the cheer quest done, holding the ribbon opens on a different line
//      from having given it away -- the keepsake is read back at last.
//   5. The pure module stays total in the page: a null state, a garbage quest
//      table and a NaN rng each produce a clean string with no NaN/undefined.
//   6. No page errors were logged during the run.
//
// The checks read the exact modules the page loaded (imported inside
// page.evaluate, the way test-round188 does) and the live save through
// window.amazingAdventure.getState(), so they prove the wiring, not a mock.
//
// Run: node scripts/test-round189.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
// Screenshot evidence is reported on its own line by byte size only, so the six
// PASS/FAIL check lines stay exactly the six player-facing facts below. It is
// never a visual claim: the number of bytes is the whole of what is said.
const info = [];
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

  // One import of the real modules, reused by every check, so all six read the
  // exact code the page loaded instead of six separate module instances. The
  // clone helper starts from the live save but resets the fields Pip's block
  // reads, so each check mutates its own copy without leaking into the next.
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const dialogue = await import('./src/dialogue.js');
    const pipidle = await import('./src/pipidle.js');
    window.__round189 = {
      dialogue,
      pipidle,
      freshClone() {
        // A deep copy through JSON keeps the save a plain object and drops any
        // live reference, so mutating the clone cannot touch the running game.
        const s = JSON.parse(JSON.stringify(api.getState()));
        s.quests = { ...(s.quests || {}), cheer: 'none', key: 'none' };
        s.inventory = (s.inventory || []).filter((item) => item !== 'pip_ribbon');
        s.perks = {};
        s.flags = { ...(s.flags || {}), laneEverLit: false };
        // No remembered topic and no talk count: the "never spoken to" baseline.
        s.memory = {};
        return s;
      }
    };
  });

  // --- 1. the default node offers the whole idle block -----------------------
  //
  // A fresh state has never taken the cheer quest, so Pip's talk falls through
  // to her default node. Before this round that node had two one-line questions;
  // now it must carry the four idle questions from Part A, plus Leave, and an
  // opening line that is real text.
  const idle = await page.evaluate(() => {
    const { dialogue: { DIALOGUE }, freshClone } = window.__round189;
    const node = DIALOGUE.pip.talk(freshClone());
    const labels = node.choices.map((c) => c.label);
    const wanted = [
      'Do you still have my ribbon?',
      'What do you see from the wall?',
      'What is beyond the gate?',
      'Does Oswin ever pay you for messages?'
    ];
    return { text: node.text, labels, missing: wanted.filter((w) => !labels.includes(w)) };
  });
  check('Pip’s default node offers the four idle labels plus Leave',
    typeof idle.text === 'string' && idle.text.length > 0
      && idle.missing.length === 0
      && idle.labels.includes('Leave'),
    { text: idle.text, labels: idle.labels, missing: idle.missing });

  // --- 2. the ribbon question remembers its topic and returns the reply ------
  //
  // applyChoice is the single `remember` site. Taking the ribbon question must
  // write memory.pip.lastTopic, and the choice's `next` node must carry Pip's
  // ribbon answer. The pure module builds the same string without the dialogue
  // wrapper, so comparing the two pins that `next` really is the ribbon reply
  // and not some other line.
  const ribbon = await page.evaluate(() => {
    const { dialogue: { DIALOGUE, applyChoice }, pipidle: { pipIdle }, freshClone } = window.__round189;
    const s = freshClone();
    const node = DIALOGUE.pip.talk(s);
    const ask = node.choices.find((c) => c.label === 'Do you still have my ribbon?');
    if (!ask) return { found: false, labels: node.choices.map((c) => c.label) };
    const result = applyChoice(s, 'pip', ask);
    const remembered = s.memory?.pip?.lastTopic || null;
    const reply = ask.next();
    // The same state through the pure module: its ribbon choice holds the reply
    // text the dialogue wrapper should hand the player.
    const pure = pipIdle(s, () => 0.5);
    const pureRibbon = pure.node.choices.find((c) => c.topic === 'ribbon');
    return {
      found: true,
      changedIsFalse: result.changed === false,
      remembered,
      replySpeaker: reply?.speaker || '',
      replyText: reply?.text || '',
      expectedReply: pureRibbon?.reply || '',
      expectedSpeaker: pure.node.speaker
    };
  });
  check('taking the ribbon question remembers its topic and returns the ribbon reply',
    ribbon.found === true
      && ribbon.changedIsFalse === true
      && ribbon.remembered === 'ribbon'
      && typeof ribbon.replyText === 'string' && ribbon.replyText.length > 0
      && ribbon.replyText === ribbon.expectedReply
      && ribbon.replySpeaker === ribbon.expectedSpeaker,
    ribbon);

  // --- 3. the next visit opens on the recall --------------------------------
  //
  // After the topic is remembered, a second talk in the same (ribbon-less,
  // quest-less) state must open on the recall line: different from the fresh
  // opening and mentioning the ribbon. This is the memory read the NPC survey
  // found missing for Pip.
  const recall = await page.evaluate(() => {
    const { dialogue: { DIALOGUE, applyChoice }, freshClone } = window.__round189;
    // The baseline opening a first-time player would see.
    const fresh = DIALOGUE.pip.talk(freshClone());
    const s = freshClone();
    const first = DIALOGUE.pip.talk(s);
    const ask = first.choices.find((c) => c.label === 'Do you still have my ribbon?');
    if (!ask) return { found: false, labels: first.choices.map((c) => c.label) };
    applyChoice(s, 'pip', ask);
    const again = DIALOGUE.pip.talk(s);
    return {
      found: true,
      freshText: fresh.text,
      againText: again.text,
      mentionsRibbon: /ribbon/i.test(again.text || ''),
      differsFromFresh: again.text !== fresh.text
    };
  });
  check('the next visit opens on the recall of the ribbon',
    recall.found === true
      && recall.mentionsRibbon === true
      && recall.differsFromFresh === true,
    recall);

  // --- 4. the ribbon is read back once the quest is done --------------------
  //
  // With the cheer quest done, Pip holds the ribbon in view: held in the pack
  // outranks every other opening, so the line must differ from the no-ribbon
  // case. Both states are read through the real talk node, in-page.
  const ribbonCase = await page.evaluate(() => {
    const { dialogue: { DIALOGUE }, freshClone } = window.__round189;
    const held = freshClone();
    held.quests = { ...held.quests, cheer: 'done' };
    held.inventory = [...held.inventory, 'pip_ribbon'];
    const heldText = DIALOGUE.pip.talk(held).text;

    const spent = freshClone();
    spent.quests = { ...spent.quests, cheer: 'done' };
    const spentText = DIALOGUE.pip.talk(spent).text;

    return {
      heldText,
      spentText,
      heldNonEmpty: typeof heldText === 'string' && heldText.length > 0,
      differs: heldText !== spentText
    };
  });
  check('with the cheer quest done, holding the ribbon opens differently from not holding it',
    ribbonCase.heldNonEmpty === true && ribbonCase.differs === true,
    ribbonCase);

  // --- 5. the pure module stays total in the page ---------------------------
  //
  // Dialogue runs on the click frame, so hostile input must yield a node, never
  // throw. A null state, a malformed quest table and an rng that returns NaN are
  // the three guards the unit suite pins; check them against the loaded module
  // too, and confirm the text never leaks NaN or undefined.
  const total = await page.evaluate(() => {
    const { pipidle: { pipIdle }, freshClone } = window.__round189;
    const cases = {
      nullState: pipIdle(null),
      garbageQuests: pipIdle({ quests: 'garbage' }),
      nanRng: pipIdle(freshClone(), () => NaN)
    };
    const report = {};
    let ok = true;
    for (const [key, result] of Object.entries(cases)) {
      const text = result?.node?.text;
      const isString = typeof text === 'string';
      const clean = isString && !/NaN|undefined/.test(text);
      if (!isString || !clean) ok = false;
      report[key] = { isString, clean, text };
    }
    return { ok, report };
  });
  check('pipIdle is total in the page (null, garbage quests, NaN rng)',
    total.ok === true, total);

  const shotPath = resolve(pwDir, 'round189-pip-idle.png');
  await page.screenshot({ path: shotPath });
  const shotSize = statSync(shotPath).size;
  info.push(`INFO screenshot saved byte size ${shotSize} (no visual inspection claimed)`);

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 189 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of info) console.log(line);
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
