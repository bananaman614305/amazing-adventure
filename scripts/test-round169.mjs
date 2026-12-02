// Round 169 browser check: a one-time hand lent at the lane's working places.
//
// Round 168 gave the lane's workspots a voice; this round gives them a use. A
// new pure module, src/lanehelp.js, decides which place the player is at,
// whether it has already been helped, and what the help costs and pays, and
// main.js offers a 'lend' interactable while the player is in reach. This check
// drives the booted game and verifies the module's exposed surface, that its
// point lookup agrees with the shipped lanecarries workspots, and that the real
// touch interaction path (not a copy of it) sets the flag, grants the token,
// moves standing, leaves coins alone and advances the clock -- then refuses a
// second time and says why. No visual inspection is claimed: the screenshot is
// saved as evidence that the game booted and rendered, and is measured by byte
// size only.
// Run: node scripts/test-round169.mjs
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

  // Pin the low tier: this suite runs on a software rasteriser, and a tier flip
  // mid-run would change nothing about the pure rules but makes the screenshot
  // and the frame timing less reproducible.
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });

  // The game must actually be running: renderAmbient() treats the pre-play state
  // as "not started", and the touch interactable only exists once play begins.
  await page.click('#play').catch(() => {});
  await sleep(600);

  // 1. The pure module's surface as exposed on the public API.
  const surface = await page.evaluate(() => {
    const m = window.amazingAdventure?.laneHelp;
    const spots = Array.isArray(m?.LANE_HELP_SPOTS) ? m.LANE_HELP_SPOTS : [];
    return {
      hasModule: !!m,
      ids: spots.map((s) => s?.id),
      wellFormed: spots.length === 3 && spots.every((s) => s
        && typeof s.name === 'string' && s.name.length > 0
        && typeof s.factionId === 'string'
        && Array.isArray(s.rivals) && s.rivals.length > 0
        && typeof s.line === 'string' && s.line.length > 10),
      points: spots.map((s) => {
        const p = typeof m?.laneHelpPoint === 'function' ? m.laneHelpPoint(s.id) : null;
        return { id: s.id, point: p, finite: !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.reach) };
      }),
      item: m?.LANE_HELP_ITEM ?? null
    };
  });
  check('api.laneHelp exposes three well-formed spots with finite points and the lane_favour item',
    surface.hasModule
      && JSON.stringify(surface.ids) === JSON.stringify(['stall', 'crates', 'barrel'])
      && surface.wellFormed
      && surface.points.length === 3 && surface.points.every((p) => p.finite)
      && surface.item === 'lane_favour',
    surface);

  // 2. The point lookup agrees with the shipped lanecarries workspots.
  const agree = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const help = a?.laneHelp;
    const carries = Array.isArray(a?.laneCarries?.LANE_CARRIES_SPOTS) ? a.laneCarries.LANE_CARRIES_SPOTS : [];
    const rows = [];
    for (const spot of carries) {
      if (!['stall', 'crates', 'barrel'].includes(spot.id)) continue;
      const at = help.laneHelpAt({ x: spot.x, z: spot.z });
      rows.push({ id: spot.id, x: spot.x, z: spot.z, answered: at?.id ?? null });
    }
    return {
      rows,
      plaza: help.laneHelpAt({ x: 0, z: 13 }),
      spotCount: rows.length
    };
  });
  check('laneHelpAt answers each shipped workspot with its own id and the plaza with null',
    agree.spotCount === 3
      && agree.rows.every((r) => r.answered === r.id)
      && agree.plaza === null,
    agree);

  // 3. The interactable is offered at the stall, labelled, and the thumb button
  //    says Help. api.touch.refresh() is the production refresh, called directly
  //    so the label does not depend on frame timing.
  const stall = agree.rows.find((r) => r.id === 'stall');
  const offered = await page.evaluate(({ x, z }) => {
    const a = window.amazingAdventure;
    // The thumb button only exists in touch mode, and its label is null when the
    // button is hidden. Enter touch mode first (forcing the controls on for a
    // desktop headless profile) so the label the phone actually shows is read.
    a.touch.forceTouch(true);
    a.touch.enter();
    a.player.placeAt(x, z, 0, 0);
    const label = a.touch.refresh();
    const list = a.interactables();
    const nearest = list[0] || null;
    const lend = list.find((entry) => entry.kind === 'lend') || null;
    return {
      label,
      nearestKind: nearest?.kind ?? null,
      lendLabel: lend?.label ?? null,
      distance: lend?.distance ?? null,
      hint: a.laneHelp.hint()
    };
  }, stall);
  check('standing at the stall offers a lend interactable labelled "lend a hand at the stall" and a Help button',
    offered.nearestKind === 'lend'
      && offered.lendLabel === 'lend a hand at the stall'
      && offered.hint === 'lend a hand at the stall'
      && offered.label === 'Help',
    offered);

  // 4. The real interaction path: the flag, the token, the standing diff, the
  //    untouched coins and the clock moved to the next phase start.
  const helped = await page.evaluate(() => {
    const a = window.amazingAdventure;
    // The area sentence announced on entering touch mode (or on the walk over)
    // is already queued; let it drain so the help's own sentence is what the
    // live region carries when this check reads it.
    const before = a.getState();
    const snapshot = {
      trade: before.reputation.trade,
      keepers: before.reputation.keepers,
      coins: Number(before.flags.coins) || 0,
      clock: a.getClock()
    };
    const flagBefore = before.flags.laneHelped_stall === true;
    const ran = a.touch.interact();
    const after = a.getState();
    return {
      ran,
      snapshot,
      flagBefore,
      flagAfter: after.flags.laneHelped_stall === true,
      hasItem: Array.isArray(after.inventory) && after.inventory.includes('lane_favour'),
      trade: after.reputation.trade,
      keepers: after.reputation.keepers,
      coins: Number(after.flags.coins) || 0,
      clock: a.getClock(),
      live: a.srLiveText()
    };
  });
  // nextPhaseStart() moves to the start of the following phase, so the clock
  // must land on a phase boundary and the phase id must change. Reading the
  // phase from getClock() keeps the assertion about behaviour, not arithmetic.
  const clockMoved = helped.clock.phase !== helped.snapshot.clock.phase;
  check('interact() helps once: flag set, token carried, Trade +2, Keepers -1, coins unchanged, clock on the next phase',
    helped.ran === true
      && helped.flagBefore === false
      && helped.flagAfter === true
      && helped.hasItem === true
      && helped.trade === helped.snapshot.trade + 2
      && helped.keepers === helped.snapshot.keepers - 1
      && helped.coins === helped.snapshot.coins
      && clockMoved,
    helped);

  // 5. A second interact at the same spot changes nothing and the prompt says why.
  const second = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const before = a.getState();
    const snapshot = { trade: before.reputation.trade, keepers: before.reputation.keepers, clock: a.getClock() };
    const ran = a.touch.interact();
    const after = a.getState();
    const label = a.touch.refresh();
    return {
      ran,
      snapshot,
      trade: after.reputation.trade,
      keepers: after.reputation.keepers,
      clock: a.getClock(),
      label,
      hint: a.laneHelp.hint()
    };
  });
  // The clock ticks in real time, so the second interaction is judged by what it
  // may not change: no phase jump (the first help moved 9.85 s -> 70 s), no
  // standing change, and the same one-time place. A sub-second drift from the
  // running loop is the game, not the interaction.
  const noPhaseJump = second.clock.phase === second.snapshot.clock.phase
    && Math.abs(second.clock.seconds - second.snapshot.clock.seconds) < 1;
  check('a second interact changes nothing and the prompt reads "the stall — already helped"',
    second.ran === true
      && second.trade === second.snapshot.trade
      && second.keepers === second.snapshot.keepers
      && noPhaseJump
      && second.hint === 'the stall — already helped'
      && second.label === 'Help',
    second);

  // 6. The successful help was spoken through the live region, not just toasted.
  //    announce() queues politely, one sentence per 1.2 s, so the help's own
  //    sentence may not be the one sitting in the region at any single instant.
  //    Poll the region across the whole queue drain and keep every distinct
  //    sentence it showed; the help counts as announced if one of them is it.
  const heard = await page.evaluate(async () => {
    const seen = [];
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      const text = window.amazingAdventure.srLiveText();
      if (text && seen[seen.length - 1] !== text) seen.push(text);
      await new Promise((done) => setTimeout(done, 100));
    }
    return seen;
  });
  check('the help is announced in the live region (srLiveText)',
    heard.some((text) => /lend a hand at the stall/i.test(text)),
    { heard: heard.map((t) => t.slice(0, 160)) });

  // 7. Totality in the page: hostile input cannot make the exposed rules throw.
  const total = await page.evaluate(() => {
    const m = window.amazingAdventure.laneHelp;
    const hostile = [
      { label: 'null position', call: () => m.laneHelpAt(null) },
      { label: 'Symbol coordinate', call: () => m.laneHelpAt({ x: Symbol('x'), z: 0 }) },
      { label: 'throwing getter', call: () => m.laneHelpAt({ get x() { throw new Error('x'); }, z: 0 }) },
      { label: 'NaN coordinate', call: () => m.laneHelpAt({ x: NaN, z: NaN }) },
      { label: 'Symbol id', call: () => m.laneHelpDone(window.amazingAdventure.getState(), Symbol('s')) },
      { label: 'null state', call: () => m.laneHelpDone(null, 'stall') }
    ];
    const results = [];
    for (const probe of hostile) {
      try {
        const value = probe.call();
        results.push({ label: probe.label, threw: false, value: value === null ? null : typeof value });
      } catch (e) {
        results.push({ label: probe.label, threw: true, error: String(e && e.message) });
      }
    }
    return results;
  });
  check('laneHelpAt and laneHelpDone are total on hostile input in the page',
    total.every((r) => r.threw === false),
    total);

  // 8. Boot evidence only: the screenshot proves the page rendered. Its size is
  //    recorded; no visual inspection is claimed.
  const shot = resolve(pwDir, 'round169-lane-help.png');
  await page.screenshot({ path: shot });
  check('boot screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: 'output/playwright/round169-lane-help.png', bytes: statSync(shot).size });

  // Page errors are a failure in their own right: a browser check that passes
  // while the console streams exceptions is not a passing check.
  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (error) {
  lines.push(`FAIL round 169 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length}`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
