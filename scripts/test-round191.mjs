// Round 191 browser check: the controls speak the device in the player's hands.
//
// An audit found five spots where the game told a blind or touch player about a
// control they did not have, or told them nothing at all. This script drives the
// real booted page to prove each wiring point:
//
//   1. On a keyboard, standing in reach of an NPC, the hint strip still shows the
//      E key and the action label (the behaviour round 170 depends on).
//   2. On touch, the same spot keeps the hint strip hidden: the thumb button is
//      the control, and it is offered instead.
//   3. Guided travel on touch names the Take me button as the stop control,
//      never a G key the phone does not have.
//   4. A refused wick round (walked at noon) is spoken through the live region,
//      not only shown as a toast that a screen reader never hears.
//   5. The spoken journal says each open step's objective ("Next: ..."), the
//      same sentence the tracker panel shows.
//   6. The wick-round sentence no longer claims Mara stands north of the
//      fountain; her routine is south of it.
//   7. The pure module is total in the page, and no page errors were logged.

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

async function pollUntil(read, matches, timeout = 12000, interval = 120) {
  const deadline = Date.now() + timeout;
  let value = null;
  while (Date.now() < deadline) {
    value = await read();
    if (matches(value)) return { ok: true, value };
    await sleep(interval);
  }
  return { ok: false, value };
}

const spoken = (page) => page.evaluate(() => ({
  live: window.amazingAdventure.srLiveText(),
  alert: window.amazingAdventure.srAlertText()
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
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(700);

  await page.evaluate(async () => {
    const controlwording = await import('./src/controlwording.js');
    const objective = await import('./src/objective.js');
    window.__r191 = { controlwording, objective };
  });

  // --- 1. keyboard: the hint strip still names E and the action ------------
  const keyboard = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const mara = a.npcs.find((n) => n.id === 'mara');
    a.player.placeAt(mara.group.position.x, mara.group.position.z + 1.2, Math.PI, 0);
    // The frame loop refreshes the hint, but ask for it directly so the check
    // does not race the renderer on a software-rasterised host.
    a.touch.refresh();
    return {
      hidden: document.getElementById('hint').hidden,
      text: (document.getElementById('hint').textContent || '').replace(/\s+/g, ' ').trim(),
      expected: window.__r191.controlwording.interactionHint({ device: 'keyboard', label: 'Talk to Mara' })
    };
  });
  check('on keyboard the hint strip still shows E over the action label',
    keyboard.hidden === false
      && /\bE\b/.test(keyboard.text)
      // The strip's label is its own lower-case descriptor ("talk to Mara the
      // Keeper"), not the thumb button's bare verb; assert the key and the
      // person, not a copy of wording this check does not own.
      && /talk to mara/i.test(keyboard.text)
      && keyboard.expected.key === 'E',
    keyboard);

  // --- 2. a refused wick round is spoken, not just toasted ----------------
  const refused = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.setClock(10); // day: the wick round is walked at dusk
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests = { ...s.quests, wicks: 'started' };
    a.setState(s);
    const spot = a.WICKS_SPOT;
    a.player.placeAt(spot.x, spot.z, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    const hint = (document.getElementById('hint').textContent || '').replace(/\s+/g, ' ').trim();
    const result = a.performWicksTrim();
    const toasts = [...document.querySelectorAll('#toast-stack .toast')].map((t) => t.textContent);
    return {
      phase: document.getElementById('clock')?.textContent?.trim() || '',
      hint,
      changed: result.changed,
      message: result.message,
      toasts
    };
  });
  const refusedSpoken = await pollUntil(
    () => spoken(page),
    (v) => (v.live + ' ' + v.alert).includes(refused.message),
    6000, 100
  );
  check('a refused wick round speaks its reason through the live region',
    refused.changed === false
      && /dusk/i.test(refused.message)
      && refused.toasts.some((t) => t === refused.message)
      && refusedSpoken.ok === true,
    { ...refused, spoken: refusedSpoken.value });

  // --- 3. the tracked objective matches the spoken journal ----------------
  const journal = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.setClock(100); // night, so no phase announcement races the journal
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests = { ...s.quests, lanterns: 'started', key: 'done' };
    a.setState(s);
    const screenannounce = await import('./src/screenannounce.js');
    const { stepObjective } = window.__r191.objective;
    const live = a.getState();
    return {
      announcement: screenannounce.journalAnnouncement(live),
      objective: stepObjective(live, 'lanterns'),
      tracker: (document.getElementById('quest-list')?.textContent || '').replace(/\s+/g, ' ').trim()
    };
  });
  check('the spoken journal says the open step objective the panel shows',
    journal.objective.length > 0
      && journal.announcement.includes('Next: ' + journal.objective)
      && journal.tracker.includes(journal.objective)
      && journal.announcement.includes('Halden’s Missing Key: done.'),
    journal);

  // Opening the journal for real speaks the same sentence, so this is wiring,
  // not just a pure function.
  const journalLive = await page.evaluate(() => {
    const node = document.getElementById('sr-alert');
    node.textContent = '';
    return true;
  });
  await page.keyboard.press('j');
  const journalSpoken = await pollUntil(
    () => page.evaluate(async () => {
      const screenannounce = await import('./src/screenannounce.js');
      return {
        expected: screenannounce.journalAnnouncement(window.amazingAdventure.getState()),
        alert: window.amazingAdventure.srAlertText(),
        open: !document.getElementById('panel').hidden
      };
    }),
    (v) => v.open === true && v.alert.includes('Next: '),
    8000, 120
  );
  await page.keyboard.press('j').catch(() => {});
  await sleep(300);
  check('opening the journal speaks the objective line',
    journalLive === true && journalSpoken.ok === true,
    journalSpoken.value);

  // --- 4. the wick sentence no longer places Mara north of the fountain ---
  const wording = await page.evaluate(() => {
    const { STEP_OBJECTIVES, stepObjective } = window.__r191.objective;
    const s = { quests: { wicks: 'trimmed' } };
    return {
      line: stepObjective(s, 'wicks'),
      table: STEP_OBJECTIVES.wicks.trimmed,
      hasNorth: /north/i.test(STEP_OBJECTIVES.wicks.trimmed)
    };
  });
  check('the wick round sends the player to Mara by the fountain, with no false north',
    /by the fountain/i.test(wording.line) && wording.hasNorth === false,
    wording);

  // --- 5. touch: the strip stays hidden and the thumb button is offered ---
  const touch = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.touch.forceTouch(true);
    a.touch.enter();
    const mara = a.npcs.find((n) => n.id === 'mara');
    a.player.placeAt(mara.group.position.x, mara.group.position.z + 1.2, Math.PI, 0);
    await new Promise((r) => setTimeout(r, 400));
    const label = a.touch.refresh();
    return {
      active: a.touch.active,
      hintHidden: document.getElementById('hint').hidden,
      hintText: (document.getElementById('hint').textContent || '').replace(/\s+/g, ' ').trim(),
      interactLabel: label,
      expected: window.__r191.controlwording.interactionHint({ device: 'touch', label: 'Talk to Mara' })
    };
  });
  check('in touch mode the E-key strip stays hidden while the thumb button is offered',
    touch.active === true
      && touch.hintHidden === true
      // The thumb button's label is the bare verb from touch.js ("Talk"), not
      // the hint strip's sentence: assert the verb the player can act on.
      && /^Talk$/.test(touch.interactLabel || '')
      && touch.expected === null,
    touch);

  // --- 6. guided travel on touch names the Take me button, not G ----------
  const travel = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const result = a.startGuidedTravel('fountain');
    const line = window.__r191.controlwording.travelStartLine({
      label: 'the fountain',
      distance: 0,
      device: 'touch'
    });
    return {
      returned: Boolean(result && result.target),
      line,
      expectedStop: line.includes('tap Take me again to stop'),
      noG: !/press G/.test(line)
    };
  });
  const travelSpoken = await pollUntil(
    () => spoken(page),
    (v) => (v.alert + ' ' + v.live).includes('tap Take me again to stop'),
    6000, 100
  );
  await page.evaluate(() => window.amazingAdventure.stopGuidedTravel({ announceIt: false }));
  check('guided travel on touch stops by Take me, never by a G key',
    travel.returned === true
      && travel.expectedStop === true
      && travel.noG === true
      && travelSpoken.ok === true,
    { ...travel, spoken: travelSpoken.value });

  // --- 7. the pure module is total in the page ----------------------------
  const total = await page.evaluate(() => {
    const { interactionHint, travelStartLine, useAction, isTouch } = window.__r191.controlwording;
    const hostile = {};
    Object.defineProperty(hostile, 'label', { get() { throw new Error('boom'); } });
    const cases = {
      hintJunk: interactionHint(null),
      hintHostile: interactionHint(hostile),
      lineJunk: travelStartLine(undefined),
      lineHostile: travelStartLine(hostile),
      action: useAction('touch'),
      touch: isTouch('keyboard')
    };
    const expected = {
      hintJunk: null,
      hintHostile: null,
      lineJunk: '',
      lineHostile: '',
      action: 'tap Use',
      touch: false
    };
    return { cases, expected, ok: JSON.stringify(cases) === JSON.stringify(expected) };
  });
  check('the control-wording module is total in the page',
    total.ok === true, total);

  const shotPath = resolve(pwDir, 'round191-controls.png');
  await page.screenshot({ path: shotPath });
  const shotSize = statSync(shotPath).size;
  info.push(`INFO screenshot saved byte size ${shotSize} (no visual inspection claimed)`);

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));

  await page.evaluate((b) => {
    window.amazingAdventure.quality.set(b.tier);
    window.amazingAdventure.quality.setAdaptive(b.adaptive);
  }, originalQuality).catch(() => {});
  await page.close();
} catch (error) {
  lines.push(`FAIL round 191 threw ${JSON.stringify({ message: String(error && error.message) })}`);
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