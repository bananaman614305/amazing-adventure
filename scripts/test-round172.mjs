// Round 172 browser check: the terrace view -- recording the first time the
// player stands on the north terrace.
//
// The terrace is the one spot in the plaza where all four lanterns, the whole
// ring, is visible at once, and several quests visibly change what a watcher
// up there sees. Yet the game never recorded that the player reached it, so
// Sable's terrace lines and the visit flag had nothing to hang on. This check
// drives the real booted game: the public surface (terraceSeen, and
// checkTerraceView returning true only the moment the flag is newly set),
// that one visit flips terraceSeen on, a second call at the same spot returns
// nothing and leaves it on, and leaving the terrace and returning does not
// re-fire; and that the terrace module is total on hostile input in the page.
// Run: node scripts/test-round172.mjs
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
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);

  // Pin the low tier so the run is reproducible on the software rasteriser.
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  // 1. The terrace surface as exposed on the public API, and a fresh boot
  //    has not seen the terrace.
  const surface = await page.evaluate(() => {
    const seenFn = window.amazingAdventure?.terraceSeen;
    const checkFn = window.amazingAdventure?.checkTerraceView;
    return {
      hasSeen: typeof seenFn === 'function',
      hasCheck: typeof checkFn === 'function',
      fresh: typeof seenFn === 'function' ? seenFn() : null,
      checkFresh: typeof checkFn === 'function' ? checkFn() : null
    };
  });
  check('api.terraceSeen exists and returns false on a fresh boot',
    surface.hasSeen === true && surface.fresh === false,
    surface);

  // 2. Standing on the terrace (TERRACE in src/terrain.js) and calling
  //    checkTerraceView flips the flag on, reported as the new set.
  const first = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -15, 0, 0);
    const seenBefore = typeof a.terraceSeen === 'function' ? a.terraceSeen() : null;
    const set = typeof a.checkTerraceView === 'function' ? a.checkTerraceView() : null;
    const seenAfter = typeof a.terraceSeen === 'function' ? a.terraceSeen() : null;
    return { set, seenBefore, seenAfter };
  });
  check('standing on the terrace flips terraceSeen via checkTerraceView, once',
    first.set === true && first.seenBefore === false && first.seenAfter === true,
    first);

  // 3. A second call at the same spot is a no-op: one-time set, still seen.
  const again = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -15, 0, 0);
    const set = typeof a.checkTerraceView === 'function' ? a.checkTerraceView() : null;
    const seen = typeof a.terraceSeen === 'function' ? a.terraceSeen() : null;
    return { set, seen };
  });
  check('the same spot again returns nothing and terraceSeen stays true',
    (again.set === null || again.set === false) && again.seen === true,
    again);

  // 4. Leaving the terrace and calling again is still a no-op: once set,
  //    off the terrace does not re-fire or unset the flag.
  const away = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, 0, 0, 0);
    const set = typeof a.checkTerraceView === 'function' ? a.checkTerraceView() : null;
    const seen = typeof a.terraceSeen === 'function' ? a.terraceSeen() : null;
    return { set, seen };
  });
  check('off the terrace checkTerraceView returns nothing and terraceSeen stays true',
    (away.set === null || away.set === false) && away.seen === true,
    away);

  // 5. Total on hostile input to the terrace module's surface, in the page.
  const total = await page.evaluate(async () => {
    const m = await import('./src/terrace.js');
    const probes = [undefined, null, 0, 'x'];
    const visits = probes.map((p) => {
      try {
        const ok = m.visitTerrace(p);
        return { threw: false, returnedFalse: ok === false };
      } catch (e) { return { threw: true, error: String(e && e.message) }; }
    });
    let seen;
    try {
      seen = { threw: false, returnedFalse: m.seenTerrace({}) === false };
    } catch (e) {
      seen = { threw: true, error: String(e && e.message) };
    }
    return { visits, seen };
  });
  check('terrace.visitTerrace is total on hostile input and seenTerrace({}) is false, in the page',
    total && total.visits.every((r) => r.threw === false && r.returnedFalse === true)
      && total.seen.threw === false && total.seen.returnedFalse === true,
    total);

  // 6. Sable's terrace branch is reachable after the visit and every reaction
  //    choice is a short menu label (not the whole sentence) whose reply is the
  //    long line. The choice labels double as dialogue buttons, so a 200-char
  //    sentence as a button would be a real UI defect.
  const sable = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { setQuestStep } = await import('./src/state.js');
    const { startConversation } = await import('./src/dialogue.js');
    const { REACTIONS, REACTION_LABELS } = await import('./src/terrace.js');
    // Two quests with terrace reactions: one quest-order quest and one chore.
    if (state.quests) {
      setQuestStep(state, 'toll', 'started');
      setQuestStep(state, 'wicks', 'started');
    }
    const node = startConversation(state, 'sable');
    const labels = (node?.choices || []).map((c) => c.label);
    const reactionLabels = ['toll', 'wicks'].map((id) => REACTION_LABELS[id]);
    const stage = { labels, reactionLabels };
    const choice = (node?.choices || []).find((c) => c.label === REACTION_LABELS.toll);
    const reply = choice && typeof choice.next === 'function' ? choice.next() : null;
    return {
      reachable: Boolean(node),
      labelsShort: reactionLabels.every((l) => typeof l === 'string' && l.length <= 40),
      hasBothChoices: reactionLabels.every((l) => labels.includes(l)),
      longSentencesNotButtons: Object.values(REACTIONS).every((line) => !labels.includes(line)),
      replyIsLine: reply && reply.text === REACTIONS.toll,
      stage
    };
  });
  check('Sable offers one short-labelled terrace choice per active quest, reply is the full line',
    sable.reachable === true && sable.labelsShort === true && sable.hasBothChoices === true
      && sable.longSentencesNotButtons === true && sable.replyIsLine === true,
    sable);

  // 7. Boot evidence only: saved screenshot, measured by size.
  const shot = resolve(pwDir, 'round172-terrace-view.png');
  await page.screenshot({ path: shot });
  check('boot screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round172-terrace-view.png', bytes: statSync(shot).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 172 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
