// Round 245 browser check: the key errand in flight is told honestly, by
// every surface that mentions the gate.
//
// The key errand has three live steps before it settles (started, found,
// done) and the toll records its outcome when it is handed in, but the five
// text surfaces that speak about the gate only knew "shut" and "done":
// the interactable label, the spoken gate answer, Halden's own idle reply,
// the lane notice board, and the overheard exchanges. This boots the real
// game and checks through the real page:
//   1. at `started` the gate's interactable label names the lost key, and
//      its spoken answer (the same run() the keypress calls) reaches
//      #sr-live with the new sentence;
//   2. at `found` (key in hand) both follow the step again, and never claim
//      Halden still keeps the key;
//   3. the notice board keeps the recorded outcome after finishToll, read
//      through the board's own run();
//   4. the ambient exchange the game itself picks for a `found` state is
//      the new key_found script, staged exactly the way the frame loop
//      stages one;
//   5. Halden's idle gate choice, driven through his real talk path, says
//      "hand it here" at `found` instead of refusing to say where;
//   6. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round245.mjs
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

async function pollUntil(read, matches, timeout = 20000, interval = 120) {
  const deadline = Date.now() + timeout;
  let value = null;
  while (Date.now() < deadline) {
    value = await read();
    if (matches(value)) return { ok: true, value };
    await sleep(interval);
  }
  return { ok: false, value };
}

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
    if (q?.set) q.set('full');
  });
  await page.evaluate(() => {
    const node = document.getElementById('sr-live');
    window.__round245Live = [];
    const record = () => window.__round245Live.push(node.textContent);
    record();
    new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // The gate interactable, found in the real list the same way the keypress
  // does, plus the label the HUD would show. Standing inside GATE.range.
  const gateRead = (page) => page.evaluate(() => {
    const found = window.amazingAdventure.interactables().find((i) => i.kind === 'gate');
    return { label: found ? found.label : null, present: Boolean(found) };
  });

  // Runs the gate (or notice) interactable through its own run(), the exact
  // function the interact keypress calls, and returns a mark for the live
  // region history so a short-lived sentence cannot be missed.
  const runInteractable = (page, kind) => page.evaluate((k) => {
    const mark = window.__round245Live.length;
    const found = window.amazingAdventure.interactables().find((i) => i.kind === k);
    if (found) found.run();
    return mark;
  }, kind);

  const spokenSince = (page, mark) => page.evaluate((m) => ({
    live: window.amazingAdventure.srLiveText?.() ?? document.getElementById('sr-live').textContent,
    history: window.__round245Live.slice(m)
  }), mark);

  // --- 1. started: the label and the spoken answer follow the errand -------
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { startKey } = await import('./src/state.js');
    startKey(api.getState());
  });
  await page.evaluate(() => window.amazingAdventure.player.placeAt(9.5, -15.6, 0, 0));
  await sleep(400);
  const startedLabel = await gateRead(page);
  const startedMark = await runInteractable(page, 'gate');
  const startedSpoken = await pollUntil(
    () => spokenSince(page, startedMark),
    (v) => v.history.some((t) => /Halden has lost his brass key/.test(t)) ||
      /Halden has lost his brass key/.test(v.live)
  );
  check('at started the gate label and spoken answer name the lost key',
    startedLabel.present &&
      /Halden lost the key/.test(startedLabel.label) &&
      !/keeps the key/.test(startedLabel.label) &&
      startedSpoken.ok,
    { label: startedLabel.label, ok: startedSpoken.ok, live: startedSpoken.value?.live });

  // --- 2. found: the key is in hand, and the gate says so ------------------
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { pickUpKey } = await import('./src/state.js');
    pickUpKey(api.getState());
  });
  await sleep(300);
  const foundLabel = await gateRead(page);
  const foundMark = await runInteractable(page, 'gate');
  const foundSpoken = await pollUntil(
    () => spokenSince(page, foundMark),
    (v) => v.history.some((t) => /Halden is at his post to take it back/.test(t)) ||
      /Halden is at his post to take it back/.test(v.live)
  );
  check('at found the gate answer says to return the key, never that Halden keeps it',
    foundLabel.present &&
      /Return the brass key to Halden/.test(foundLabel.label) &&
      foundSpoken.ok &&
      !foundSpoken.value.history.concat([foundSpoken.value.live]).some((t) => /keeps the brass key/.test(t)),
    { label: foundLabel.label, ok: foundSpoken.ok, live: foundSpoken.value?.live });

  // --- 3. the ambient script the game itself picks at `found` ---------------
  // Stage an exchange the way the frame loop does, with the state really in
  // the found step, and ask the module which script it chose.
  const ambientKey = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor, buildExchange } = await import('./src/ambient.js');
    const state = api.getState();
    const names = Object.fromEntries(api.npcs.map((n) => [n.id, n.name]));
    const exchange = buildExchange({
      state,
      phase: api.getClock().phase,
      a: { id: 'mara' },
      b: { id: 'halden' },
      names
    });
    return {
      key: scriptKeyFor(state, api.getClock().phase),
      lines: exchange.map((l) => l.text),
      picked: exchange.length > 0
    };
  });
  check('the ambient exchange for a found key is the new key_found script',
    ambientKey.key === 'key_found' &&
      ambientKey.picked &&
      ambientKey.lines.some((t) => /found Halden’s key/.test(t)) &&
      ambientKey.lines.some((t) => /Found is not returned/.test(t)),
    { key: ambientKey.key, lines: ambientKey.lines });

  // --- 4. Halden's own gate reply at found ----------------------------------
  // Open Halden's talk through the game's own dialogue path and read the
  // gate choice's reply out of the node the game really built.
  const haldenReply = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { haldenIdle } = await import('./src/haldenidle.js');
    const rng = () => 0.1;
    const node = haldenIdle(api.getState(), rng, 'day').node;
    const choice = node.choices.find((c) => c.label === 'The gate');
    return { reply: choice ? choice.reply : null, opening: node.text };
  });
  check('Halden idle says hand it here at found, not that he will not say where',
    /my key you are holding/.test(haldenReply.reply) &&
      !/will not say where/.test(haldenReply.reply),
    { reply: haldenReply.reply, opening: haldenReply.opening.slice(0, 60) });

  // --- 5. the notice board keeps the recorded toll outcome ------------------
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = api.getState();
    const { returnKey, startToll, collectToll, finishToll } = await import('./src/state.js');
    // startToll refuses until the key errand is done, so finish the gate first.
    returnKey(s); startToll(s); collectToll(s); finishToll(s);
    api.setState(s);
    api.player.placeAt(13.3, -22.2, -Math.PI / 2, 0);
  });
  await sleep(400);
  const tollState = await page.evaluate(() => {
    const s = window.amazingAdventure.getState();
    return { toll: s.quests.toll, outcome: s.outcomes.toll, coins: s.flags.coins };
  });
  check('the real toll actions reached the handed-in state',
    tollState.toll === 'done' && tollState.outcome === 'collected' && tollState.coins === 1,
    tollState);
  const noticeMark = await runInteractable(page, 'notice');
  const noticeSpoken = await pollUntil(
    () => spokenSince(page, noticeMark),
    (v) => v.history.some((t) => /Market toll collected in full/.test(t)) ||
      /Market toll collected in full/.test(v.live)
  );
  check('the notice board keeps the collected toll after finishToll',
    noticeSpoken.ok &&
      !noticeSpoken.value.history.some((t) => /Toll waived by the Watch/.test(t)),
    { ok: noticeSpoken.ok, live: noticeSpoken.value?.live });

  // --- 6. screenshot and page errors -----------------------------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.resetAmbient();
    api.player.placeAt(9.5, -15.6, 0, 0);
  });
  await sleep(400);
  await page.screenshot({ path: resolve(pwDir, 'round245-gate-in-flight.png') });
  const shotSize = statSync(resolve(pwDir, 'round245-gate-in-flight.png')).size;
  check('screenshot saved (byte size only; no visual inspection claimed)',
    shotSize > 1000, { size: shotSize });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 245 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
