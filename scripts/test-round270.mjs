// Round 270 browser check: Sable's opening is the idle module's text.
// src/sableidle.js now owns the pre-terrace notes (the lantern/key sentences
// dialogue.js used to hand-build), and src/dialogue.js's three Sable nodes
// (pre-terrace notes, terrace-seen, fresh) open on `${idle.node.text}` plus the
// standing greeting, like Mara/Pip/Halden/Wren/Cob. Checks:
// 1. the pure ladder in the served bundle (notes, terrace, recall, dusk, generic);
// 2. a fresh live game opens on the "Mind the ink" / "You have been busy" line,
//    not the old hand-built "Mind the ink…" hand-built pair alone — actually:
//    the fresh opening must be one of sableIdle's variant texts;
// 3. starting the lantern errand live makes the opening the lantern note;
// 4. visiting the terrace and starting the fourth map live makes the opening
//    the owed-readings sentence;
// 5. the standing greeting still appends at warm Keepers standing;
// 6. screenshot bytes only; 7. no page errors.
// Run: node scripts/test-round270.mjs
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

// Reads Sable's opening off the live dialogue panel (text + choice labels).
async function sableOpening() {
  return page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return d && d.speaker === 'Sable the Cartographer'
      ? { text: d.text, choices: (d.choices || []).map((c) => (typeof c === 'string' ? c : c.label)) }
      : null;
  });
}

async function openSable() {
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(-5.2, 10.8, Math.PI, 0);
  });
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  return sableOpening();
}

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
    if (q?.set) q.set('full');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  // --- 1. the pure ladder in the served bundle -------------------------------------
  const pure = await page.evaluate(async () => {
    const si = await import('./src/sableidle.js');
    const st = await import('./src/state.js');
    const first = () => 0;
    const second = () => 0.99;
    const fresh = st.createInitialState();
    const lanternKnown = st.createInitialState();
    lanternKnown.quests.lanterns = 'started';
    const keyKnown = st.createInitialState();
    keyKnown.quests.key = 'found';
    const keyDone = st.createInitialState();
    keyDone.quests.key = 'done';
    const both = st.createInitialState();
    both.quests.lanterns = 'started';
    both.quests.key = 'started';
    const terrace = st.createInitialState();
    terrace.flags.seen_terrace = true;
    const owed = st.createInitialState();
    owed.flags.seen_terrace = true;
    owed.quests.maps = 'started';
    const recall = st.createInitialState();
    recall.memory.sable = { lastTopic: 'hours' };
    const junkKey = st.createInitialState();
    junkKey.quests.lanterns = 'started';
    junkKey.quests.key = 9;
    const hostile = si.sableNotes(null);
    return {
      freshA: si.sableIdle(fresh, first, 'day').node.text,
      freshB: si.sableIdle(fresh, second, 'day').node.text,
      lantern: si.sableIdle(lanternKnown, first, 'day').node.text,
      keyFound: si.sableIdle(keyKnown, first, 'day').node.text,
      keyDone: si.sableIdle(keyDone, first, 'day').node.text,
      both: si.sableIdle(both, first, 'day').node.text,
      bothNotes: si.sableNotes(both),
      terrace: si.sableIdle(terrace, first, 'day').node.text,
      owed: si.sableIdle(owed, first, 'day').node.text,
      recall: si.sableIdle(recall, first, 'day').node.text,
      dusk: si.sableIdle(st.createInitialState(), first, 'dusk').node.text,
      junkKey: si.sableIdle(junkKey, first, 'day').node.text,
      junkNotes: si.sableNotes(junkKey),
      hostileNotes: hostile,
      started: si.KEY_NOTE_STARTED,
      found: si.KEY_NOTE_FOUND,
      done: si.KEY_NOTE_DONE
    };
  });
  check('the served bundle: the pure ladder carries the pre-terrace notes',
    pure.lantern.startsWith('You have been busy. Mara’s lantern is the north one.')
      && pure.keyFound.startsWith('You have been busy. Halden’s key is off the grass')
      && pure.keyDone.startsWith('You have been busy. Halden has his key back')
      && pure.junkKey.startsWith('You have been busy. Halden’s key will be in the grass'),
    { lantern: pure.lantern, keyFound: pure.keyFound, junk: pure.junkKey });
  check('the served bundle: fresh and terrace openings are the module banks',
    /Mind the ink|You have been busy, but you have not been up the terrace|plaza is the same place four times a day|Dusk is the hardest/.test(pure.freshA)
      && /one more thing I could use|You came down from the terrace/.test(pure.terrace)
      && /You still owe me the day, dusk, night and dawn readings|are still missing/.test(pure.owed)
      && /You asked about the four hours the other day/.test(pure.recall)
      && pure.dusk !== pure.freshA,
    { freshA: pure.freshA, terrace: pure.terrace, owed: pure.owed, recall: pure.recall });
  check('the served bundle: two notes replay the key note as the second fact',
    pure.both.startsWith('You have been busy. Mara’s lantern')
      && pure.bothNotes.length === 2
      && pure.bothNotes[1] === pure.started
      && pure.hostileNotes.length === 0,
    { both: pure.both, notes: pure.bothNotes, hostile: pure.hostileNotes });

  // --- 2. a fresh live game opens on the idle text --------------------------------
  const freshLive = await openSable();
  check('fresh Sable opens on an idle-module opening',
    freshLive !== null
      && /Mind the ink|You have been busy, but you have not been up the terrace|plaza is the same place four times a day|Dusk is the hardest/.test(freshLive.text)
      && freshLive.choices.includes('How stands the fourth map?'),
    freshLive);
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(300);

  // --- 3. the lantern errand live makes the opening the lantern note --------------
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const st = await import('./src/state.js');
    st.startLanterns(a.getState());
  });
  await sleep(300);
  const lanternLive = await openSable();
  check('pre-terrace Sable with the lantern errand opens on the lantern note',
    lanternLive !== null && lanternLive.text.startsWith('You have been busy. Mara’s lantern is the north one.'),
    lanternLive);
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(300);

  // --- 4. the terrace + started errand live makes the opening the owed readings ----
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const terrace = await import('./src/terrace.js');
    const maps = await import('./src/fourthmap.js');
    const s = a.getState();
    terrace.visitTerrace(s);
    maps.startMaps(s);
  });
  await sleep(300);
  const owedLive = await openSable();
  check('terrace-seen Sable with the errand started opens on the owed readings',
    owedLive !== null && /day, dusk, night and dawn readings/.test(owedLive.text)
      && /You still owe me|are still missing/.test(owedLive.text),
    owedLive);
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(300);

  // --- 5. the standing greeting still appends at warm Keepers ---------------------
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const f = await import('./src/factions.js');
    f.changeReputation(a.getState(), 'keepers', 30);
  });
  await sleep(300);
  const warmLive = await openSable();
  check('warm Keepers standing still appends the greeting to the idle opening',
    warmLive !== null && warmLive.text.endsWith('The Keepers are saying good things about you.'),
    warmLive);
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(300);

  // --- 6/7. screenshot (byte size only) and page errors ---------------------------
  const shot = resolve(pwDir, 'round270-sable-opening.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round270-sable-opening.png', bytes });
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
