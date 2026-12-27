// Round 226 browser check: the last four errands reach the cast and Sable.
//
// Round 226 closes two gaps: the NPC-to-NPC gossip bank (src/ambient.js) had no
// script for the night-light, the lantern favour, the gate tally or Pip's note,
// and Sable's terrace reactions (src/terrace.js) had no line for cheer or
// pipnote. This boots the real game and checks through the public API:
//   1. the in-page ambient module picks the four done scripts at day from the
//      real errand states, and the night/dusk lane lines still win;
//   2. Sable's live dialogue offers the cheer and pipnote terrace reactions
//      once the terrace has been seen and the errands are under way;
//   3. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round226.mjs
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

  // --- 1. The ambient cast picks the four done scripts by day --------------
  const ambient = await page.evaluate(async () => {
    const m = await import('/src/ambient.js');
    const s = await import('/src/state.js');
    const pn = await import('/src/pipnote.js');
    const areas = await import('/src/areas.js');
    const fresh = () => s.createInitialState();
    const cheerDone = () => {
      const st = fresh();
      s.startCheer(st); s.watchLanterns(st, 'dusk'); s.tellPipAboutLanterns(st);
      return st;
    };
    const noteDone = () => {
      const st = cheerDone();
      pn.startPipnote(st); pn.deliverPipnote(st); pn.finishPipnote(st);
      return st;
    };
    const tallyDone = () => {
      const st = fresh();
      s.startKey(st); s.pickUpKey(st); s.returnKey(st);
      s.startTally(st); s.walkTally(st); s.finishTally(st);
      return st;
    };
    const nightDone = () => {
      const st = fresh();
      areas.lightLaneLanterns(st, 'dusk');
      s.startNightLight(st); s.walkNightLight(st); s.finishNightLight(st);
      return st;
    };
    const a = { id: 'mara' }, b = { id: 'halden' };
    const build = (state, phase) => {
      const key = m.scriptKeyFor(state, phase);
      const ex = m.buildExchange({ state, phase, a, b, names: { mara: 'Mara', halden: 'Halden' } });
      return { key, first: ex[0]?.text, count: ex.length };
    };
    const note = noteDone();
    return {
      quests: { cheer: cheerDone().quests.cheer, pipnote: note.quests.pipnote, tally: tallyDone().quests.tally, nightlight: nightDone().quests.nightlight },
      cheerDay: build(cheerDone(), 'day'),
      noteDay: build(note, 'day'),
      tallyDay: build(tallyDone(), 'day'),
      nightDay: build(nightDone(), 'day'),
      nightDusk: build(note, 'dusk').key,
      nightNight: build(note, 'night').key,
      defaultFirst: build(fresh(), 'day').first
    };
  });
  check('the ambient cast talks about the four done errands at day, in order',
    ambient.quests.pipnote === 'done' && ambient.quests.cheer === 'done' && ambient.quests.tally === 'done' && ambient.quests.nightlight === 'done' &&
    ambient.cheerDay.key === 'cheer_done' && ambient.noteDay.key === 'pipnote_done' &&
    ambient.tallyDay.key === 'tally_done' && ambient.nightDay.key === 'nightlight_done' &&
    ambient.cheerDay.count >= 2 && ambient.noteDay.count >= 2 && ambient.tallyDay.count >= 2 && ambient.nightDay.count >= 2 &&
    ambient.noteDay.first !== ambient.defaultFirst,
    { cheer: ambient.cheerDay.key, note: ambient.noteDay.key, tally: ambient.tallyDay.key, nightlight: ambient.nightDay.key });
  check('the night lane lines still outrank the four done errands',
    ambient.nightDusk === 'lane_dark' && ambient.nightNight === 'night',
    { dusk: ambient.nightDusk, night: ambient.nightNight });

  // --- 2. Sable's live dialogue offers the cheer and pipnote reactions -----
  const sable = await page.evaluate(async () => {
    const d = await import('/src/dialogue.js');
    const tm = await import('/src/terrace.js');
    const s = await import('/src/state.js');
    const st = s.createInitialState();
    s.startCheer(st); s.startTally(st);
    const before = d.startConversation(st, 'sable');
    const labelsBefore = before.choices.map((c) => c.label);
    tm.visitTerrace(st);
    // pipnote has a state step of its own; set the note carried alongside cheer.
    s.setQuestStep(st, 'pipnote', 'note_carried');
    const after = d.startConversation(st, 'sable');
    const labels = after.choices.map((c) => c.label);
    const cheerChoice = after.choices.find((c) => c.label === tm.REACTION_LABELS.cheer);
    const noteChoice = after.choices.find((c) => c.label === tm.REACTION_LABELS.pipnote);
    const reply = cheerChoice ? (typeof cheerChoice.next === 'function' ? cheerChoice.next() : cheerChoice.next) : null;
    return {
      labelsBefore,
      labels,
      cheerLabel: tm.REACTION_LABELS.cheer,
      noteLabel: tm.REACTION_LABELS.pipnote,
      cheerReplyIsLine: reply ? reply.text === tm.REACTIONS.cheer : false
    };
  });
  check('Sable offers the cheer and pipnote terrace reactions once the terrace is seen',
    !sable.labelsBefore.includes(sable.cheerLabel) && !sable.labelsBefore.includes(sable.noteLabel) &&
    sable.labels.includes(sable.cheerLabel) && sable.labels.includes(sable.noteLabel) &&
    sable.cheerReplyIsLine,
    { before: sable.labelsBefore.length, after: sable.labels.length, cheer: sable.cheerLabel, note: sable.noteLabel });

  const shotPath = resolve(pwDir, 'round226-gossip-terrace.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 226 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
