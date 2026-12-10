// Round 190 browser check: the game never stops saying what to do next.
//
// Three player-facing gaps motivated the round, and this script drives the real
// booted page to prove each wiring point:
//
//   1. Before the first quest the tracker no longer shows the dead "No quests
//      yet" sentence; it shows an objective that names the real control (E on a
//      keyboard, Use on touch).
//   2. Each active quest step gets its own objective line in the tracker, and
//      the line changes when the step changes — the guidance follows the save.
//   3. Closing the spine turns the tracker line into a free-play sentence that
//      claims no work remains.
//   4. Pressing E with nothing in reach now answers (a toast plus a spoken
//      live-region line from useMissed) instead of doing nothing silently.
//   5. Standing outside talking range of a named NPC, pressing E names that NPC.
//   6. The pure module is total in the page and no page errors were logged.
//
// The checks read the modules the page loaded (imported in page.evaluate) and
// the live DOM/save, so they prove the wiring, not a mock.

import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const info = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
const tracker = (page) => page.evaluate(() => ({
  text: (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim(),
  hidden: document.getElementById('quest-tracker')?.hidden
}));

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

  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const objective = await import('./src/objective.js');
    window.__r190 = {
      objective,
      fresh() {
        // JSON round-trip through the live save, then reset every quest, so a
        // check mutates its own copy without touching the running game.
        const s = JSON.parse(JSON.stringify(api.getState()));
        s.quests = {};
        return s;
      }
    };
  });

  // --- 1. the empty tracker is an instruction, not a dead sentence ----------
  const empty = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests = {};
    a.setState(s);
    return {
      text: (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim(),
      trackerHidden: document.getElementById('quest-tracker')?.hidden,
      pressE: window.__r190.objective.objectiveLine(s),
      tapUse: window.__r190.objective.objectiveLine(s, { device: 'touch' })
    };
  });
  check('the empty tracker states a next move instead of "No quests yet"',
    empty.trackerHidden === false
      && /Walk up to one of the people in the plaza/.test(empty.text)
      && /press E/.test(empty.text)
      && !/No quests yet/.test(empty.text)
      && /tap Use/.test(empty.tapUse),
    empty);

  // --- 2. the line follows the active step --------------------------------
  const steps = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { stepObjective } = window.__r190.objective;
    const read = (id, step) => {
      const s = JSON.parse(JSON.stringify(a.getState()));
      s.quests = { [id]: step };
      a.setState(s);
      return (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim();
    };
    const started = read('lanterns', 'started');
    const bought = read('lanterns', 'oil_bought');
    const found = read('key', 'found');
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests = { lanterns: 'oil_bought' };
    return {
      started, bought, found,
      expectedBought: stepObjective(s, 'lanterns'),
      changed: started !== bought,
      real: /oil to Mara/i.test(bought)
    };
  });
  check('each quest step puts its own objective line in the tracker',
    steps.changed === true
      && steps.real === true
      && steps.bought.includes(steps.expectedBought)
      && /brass key to Halden/i.test(steps.found),
    steps);

  // --- 3. a closed spine reads as free play --------------------------------
  const closed = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { QUEST_ORDER } = window.__r190.objective;
    return { order: Array.isArray(QUEST_ORDER) };
  }).catch(() => ({ order: false }));
  const closedLine = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { QUEST_ORDER } = await import('./src/state.js');
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests = {};
    for (const id of QUEST_ORDER) s.quests[id] = 'done';
    a.setState(s);
    return {
      text: (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim()
    };
  });
  check('a closed spine welcomes free play and claims no open work',
    /Every errand in the plaza is closed/i.test(closedLine.text)
      && !/Walk up to one of the people/i.test(closedLine.text),
    { ...closedLine, orderProbe: closed });

  // --- 4. E with nothing in reach names the nearest person ------------------
  // The "nothing close enough" branch (no name) only triggers when EVERY npc is
  // inside talk range, which cannot happen with six NPCs spread across the map.
  // The reachable behaviour is the other branch: the missed-use answer names
  // the NEAREST out-of-range npc. This spot is alone (nearest is Pip at ~10m)
  // and Pip is NOT first in the npc array, so the answer proves the
  // nearest-selection rather than array order.
  const missed = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests = {};
    a.setState(s);
    // South lawn, well clear of every routine spot and every interactable.
    a.player.placeAt(0, -15, Math.PI, 0);
    await new Promise((r) => setTimeout(r, 250));
    const hintHidden = document.getElementById('hint')?.hidden;
    // Read the live npc list so the expectation is the live nearest, not a copy.
    const nearest = a.npcs
      .map((n) => ({ name: n.name, d: Math.hypot(n.group.position.x - 0, n.group.position.z + 15) }))
      .sort((a2, b) => a2.d - b.d)[0];
    return { hintHidden, nearestName: nearest.name, nearestD: +nearest.d.toFixed(2) };
  });
  await page.keyboard.press('e');
  await sleep(900);
  const missedOut = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { useMissed } = window.__r190.objective;
    // Recompute the nearest from the live npcs for the expected sentence.
    const nearest = a.npcs
      .map((n) => ({ name: n.name, d: Math.hypot(n.group.position.x - 0, n.group.position.z + 15) }))
      .sort((a2, b) => a2.d - b.d)[0];
    const expected = useMissed({ nearbyName: nearest.name });
    const toasts = [...document.querySelectorAll('#toast-stack .toast')].map((t) => t.textContent);
    return {
      toasts,
      expected,
      namedNearest: toasts.some((t) => t === expected),
      liveHas: a.srLiveText().includes(expected),
      alertHas: a.srAlertText().includes(expected)
    };
  });
  check('E with nothing in reach names the nearest person instead of doing nothing',
    missed.hintHidden === true
      && missedOut.namedNearest
      && (missedOut.liveHas || missedOut.alertHas),
    { ...missed, ...missedOut });

  // --- 5. E out of talking range names the person -------------------------
  const far = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const mara = a.npcs.find((n) => n.id === 'mara');
    // Four metres south of Mara: seen, named by the compass, out of talk range.
    a.player.placeAt(mara.group.position.x, mara.group.position.z + 4, Math.PI, 0);
    await new Promise((r) => setTimeout(r, 300));
    return { maraName: mara.name };
  });
  await page.keyboard.press('e');
  await sleep(900);
  const farOut = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const { useMissed } = window.__r190.objective;
    const maraName = a.npcs.find((n) => n.id === 'mara').name;
    const expected = useMissed({ nearbyName: maraName });
    const toasts = [...document.querySelectorAll('#toast-stack .toast')].map((t) => t.textContent);
    return {
      toasts,
      expected,
      namedMara: toasts.some((t) => t === expected),
      liveHas: a.srLiveText().includes(expected),
      alertHas: a.srAlertText().includes(expected)
    };
  });
  check('E out of range names the nearest person and says to walk closer',
    farOut.namedMara
      && (farOut.liveHas || farOut.alertHas),
    { ...far, ...farOut });

  // --- 6. the pure module stays total in the page -------------------------
  const total = await page.evaluate(() => {
    const { objectiveLine, useMissed, stepObjective } = window.__r190.objective;
    const cases = {
      nullState: objectiveLine(null),
      junkState: objectiveLine({ quests: 'garbage' }),
      junkOptions: objectiveLine(null, null),
      junkUse: useMissed(null),
      junkStep: stepObjective(null, 'lanterns')
    };
    let ok = true;
    const report = {};
    for (const [key, text] of Object.entries(cases)) {
      const isString = typeof text === 'string';
      const clean = isString && !/NaN|undefined|null/.test(text);
      if (!isString || !clean) ok = false;
      report[key] = text;
    }
    return { ok, report };
  });
  check('the objective module is total in the page',
    total.ok === true, total);

  const shotPath = resolve(pwDir, 'round190-objective.png');
  await page.screenshot({ path: shotPath });
  const shotSize = statSync(shotPath).size;
  info.push(`INFO screenshot saved byte size ${shotSize} (no visual inspection claimed)`);

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 190 threw ${JSON.stringify({ message: String(error && error.message) })}`);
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