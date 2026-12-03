// Round 174 browser check: Sable's terrace reactions now reachable, and Halden
// no longer calls the open gate locked.
//
// Round 172 added Sable's terrace reactions, but they hung off the "no quest
// started yet" branch, so any player who had spoken to Mara or Halden (everyone,
// within a minute of play — quest status never resets) never saw a single one.
// This check drives the real booted game: with the terrace seen and a quest
// under way, Sable's opening offers the reaction choices as short menu buttons
// whose reply is the full line; before the terrace is seen, they are absent.
// It also confirms Halden's post-key line no longer claims the gate is locked.
// Run: node scripts/test-round174.mjs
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

  // 1. Before the terrace is seen, a player with a quest under way gets no
  //    terrace reaction choice. (This is the old behaviour that must hold.)
  const unseen = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const { REACTION_LABELS } = await import('./src/terrace.js');
    // Fresh boot: no quest started yet. Start the lantern quest only.
    const { startLanterns } = await import('./src/state.js');
    startLanterns(state);
    const node = startConversation(state, 'sable');
    const labels = (node?.choices || []).map((c) => c.label);
    return {
      seen: typeof a.terraceSeen === 'function' ? a.terraceSeen() : null,
      hasLanternChoice: labels.includes(REACTION_LABELS.lanterns),
      labels
    };
  });
  check('before the terrace is seen, Sable offers no terrace reaction even with a quest started',
    unseen.seen === false && unseen.hasLanternChoice === false,
    unseen);

  // 2. Stand on the terrace (TERRACE in src/terrain.js) so the visit flag is
  //    set through the real frame-tick path.
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -15, 0, 0);
    if (typeof a.checkTerraceView === 'function') a.checkTerraceView();
  });
  await sleep(150);

  // 3. With the terrace seen and both opening quests under way, Sable's opening
  //    offers the lantern and key reactions as short menu labels, and choosing
  //    one replies with the full terrace line.
  const seen = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const { REACTION_LABELS, REACTIONS } = await import('./src/terrace.js');
    const { startKey } = await import('./src/state.js');
    startKey(state);
    const node = startConversation(state, 'sable');
    const labels = (node?.choices || []).map((c) => c.label);
    const lanternChoice = (node?.choices || []).find((c) => c.label === REACTION_LABELS.lanterns);
    const reply = lanternChoice && typeof lanternChoice.next === 'function' ? lanternChoice.next() : null;
    return {
      seen: a.terraceSeen(),
      hasLantern: labels.includes(REACTION_LABELS.lanterns),
      hasKey: labels.includes(REACTION_LABELS.key),
      labelsShort: [REACTION_LABELS.lanterns, REACTION_LABELS.key].every((l) => l.length <= 40),
      longNotButtons: [REACTIONS.lanterns, REACTIONS.key].every((line) => !labels.includes(line)),
      replyIsLine: reply && reply.text === REACTIONS.lanterns,
      labels
    };
  });
  check('with the terrace seen and quests under way, Sable offers lantern + key reactions as short buttons',
    seen.seen === true && seen.hasLantern === true && seen.hasKey === true
      && seen.labelsShort === true && seen.longNotButtons === true && seen.replyIsLine === true,
    seen);

  // 4. Halden, with the key returned, no longer calls the gate locked.
  const halden = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    const { startConversation } = await import('./src/dialogue.js');
    const { startKey, pickUpKey, returnKey, questStatus } = await import('./src/state.js');
    startKey(state); pickUpKey(state); returnKey(state);
    const node = startConversation(state, 'halden');
    return {
      key: questStatus(state, 'key'),
      text: node?.text || '',
      saysLocked: /locked/i.test(node?.text || ''),
      saysOpen: /open/i.test(node?.text || '')
    };
  });
  check('Halden recognises the gate stands open once the key is returned, and never says it is locked',
    halden.key === 'done' && halden.saysLocked === false && halden.saysOpen === true,
    halden);

  // 5. The rope item no longer promises a use the game does not have.
  const rope = await page.evaluate(async () => {
    const { ITEMS } = await import('./src/state.js');
    const description = ITEMS?.rope?.description || '';
    return { description, promisesGate: /gate shut/i.test(description) };
  });
  check('the rope description no longer claims it can hold a gate shut',
    rope.promisesGate === false,
    rope);

  // 6. Boot evidence only: saved screenshot, measured by size.
  const shot = resolve(pwDir, 'round174-terrace-reach.png');
  await page.screenshot({ path: shot });
  check('boot screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round174-terrace-reach.png', bytes: statSync(shot).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 174 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
