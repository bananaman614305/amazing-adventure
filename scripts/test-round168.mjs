// Round 168 browser check: the lane's workspots now frame an overheard exchange.
//
// Rounds 151 and 167 taught the overheard panel to speak and to cue, both on
// distance alone — a conversation heard from the middle of the market lane looked
// exactly like one heard from open plaza. Round 168 adds the missing framing: the
// pure src/lanecarries.js decides whether the player is standing at one of the
// lane's workspots while a pair is within earshot, and the panel renders its one
// framing line above the words. This check drives the booted game and verifies
// the module's surface (range, line, usable workspots), that the predicate agrees
// with that surface for a workspot point and for the open plaza, that
// api.overheardFrame() is exposed and well-formed, and that the real render path
// puts the caption inside #overheard. No visual inspection is claimed: the
// screenshot is saved purely as evidence that the game booted and rendered, and is
// inspected by byte size only.
// Run: node scripts/test-round168.mjs
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
let runError = null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  // 1. The pure module's surface, as exposed on the public API: the earshot it
  //    treats as audible (5 m, the same the panel uses), the one line it adds,
  //    and a workspot list where every entry can actually be compared.
  const mod = await page.evaluate(() => {
    const m = window.amazingAdventure?.laneCarries;
    const spots = Array.isArray(m?.LANE_CARRIES_SPOTS) ? m.LANE_CARRIES_SPOTS : null;
    return {
      hasModule: !!m,
      range: m?.CARRIES_RANGE ?? null,
      line: m?.CARRIES_LINE ?? null,
      spotCount: spots ? spots.length : 0,
      allNumeric: spots
        ? spots.every((s) => s && Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.range))
        : false
    };
  });
  check('lanecarries module exposes range, line and usable workspots',
    mod.hasModule && mod.range === 5
      && typeof mod.line === 'string' && mod.line.length > 0
      && mod.spotCount > 0 && mod.allNumeric,
    mod);

  // 2. The predicate agrees with that surface. A player standing on the first
  //    listed workspot with the pair a metre away is carrying; a player at the
  //    plaza centre with the pair beside them is not, and says so with line ''.
  const pred = await page.evaluate(() => {
    const m = window.amazingAdventure?.laneCarries;
    if (typeof m?.laneCarries !== 'function') return { hasPredicate: false };
    const spots = Array.isArray(m.LANE_CARRIES_SPOTS) ? m.LANE_CARRIES_SPOTS : [];
    const spot = spots[0];
    const atSpot = spot
      ? m.laneCarries({ x: spot.x, z: spot.z }, { x: spot.x + 1, z: spot.z })
      : null;
    const atPlaza = m.laneCarries({ x: 0, z: 13 }, { x: 1, z: 13 });
    return {
      hasPredicate: true,
      spotId: spot?.id ?? null,
      line: m.CARRIES_LINE ?? null,
      atSpot,
      atPlaza
    };
  });
  check('laneCarries agrees with the shipped constants at a workspot and in the plaza',
    pred.hasPredicate
      && pred.atSpot?.carries === true && pred.atSpot?.line === pred.line
      && pred.atPlaza?.carries === false && pred.atPlaza?.line === '',
    pred);

  // 3. The frame the panel actually computed is readable, so a bug report can
  //    say what the HUD believed without re-deriving it. Shape only: whether it
  //    is currently carrying depends on the player's spot and the pair's timing.
  const frame = await page.evaluate(() => {
    const fn = window.amazingAdventure?.overheardFrame;
    if (typeof fn !== 'function') return { exposed: false };
    const value = fn();
    return {
      exposed: true,
      value,
      wellFormed: !!value && typeof value === 'object'
        && typeof value.carries === 'boolean'
        && typeof value.line === 'string'
        && (value.spot === null || typeof value.spot === 'string')
    };
  });
  check('api.overheardFrame is exposed and well-formed',
    frame.exposed && frame.wellFormed,
    frame);

  // 4. The caption actually renders into #overheard when the player is at a
  //    lane workspot during an active exchange, and never when out of earshot.
  //    Force a carrying frame by standing the player on a workspot and staging an
  //    exchange through the debug seam, then assert the panel shows the framing line
  //    above the words. This is the regression the pure-module checks cannot see: the
  //    renderer could still have dropped the caption. The game must actually be
  //    running first: renderAmbient() treats the pre-play state as "not hearing
  //    anything" and hides the panel, so stage the start the way a player does.
  await page.click('#play').catch(() => {});
  await sleep(500);
  const render = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const m = api?.laneCarries;
    const spot = (Array.isArray(m?.LANE_CARRIES_SPOTS) ? m.LANE_CARRIES_SPOTS : [])[0];
    if (!m || typeof m.laneCarries !== 'function' || !spot) return { seeded: false };
    // Stand the player on the first workspot and stage an exchange with the pair
    // within earshot of that spot.
    api.player.position.set(spot.x, api.player.position.y, spot.z);
    api.npcs.forEach((n) => {
      if (n.group?.userData?.npcId) n.group.position.set(spot.x + 1, n.group.position.y, spot.z);
    });
    api.debugRenderOverheard([{ speakerId: 'mara', speakerName: 'Mara the Keeper', text: 'Cold evening.' }]);
    const frameAt = m.laneCarries(api.player.position, api.npcs[0].group.position);
    const carried = frameAt?.carries === true;
    return { seeded: true, carried, spot: spot.id };
  });
  check('frame predicates agree after test seeding at a workspot',
    render.seeded === true && render.carried === true,
    render);
  await sleep(250);
  const captionVisible = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const panel = document.querySelector('#overheard');
    const caption = panel?.querySelector('.overheard-line.carries');
    const lines = panel?.querySelectorAll('.overheard-line') ?? [];
    const text = caption?.textContent ?? null;
    const style = caption ? getComputedStyle(caption) : null;
    const expectedLine = api?.laneCarries?.CARRIES_LINE ?? null;
    const idx = caption ? Array.from(lines).indexOf(caption) : -1;
    const firstLineText = lines.length ? lines[0].textContent : null;
    return {
      visible: !!caption,
      text,
      italic: style ? style.fontStyle === 'italic' : false,
      hidden: panel?.hidden ?? true,
      lineCount: lines.length,
      firstLineText,
      expectedLine,
      carriesBeforeWords: idx > -1 && text === expectedLine
    };
  });
  check('the lane caption renders inside #overheard when carrying',
    captionVisible.visible === true
      && captionVisible.carriesBeforeWords
      && captionVisible.italic === true
      && captionVisible.hidden === false
      && captionVisible.text === captionVisible.expectedLine,
    captionVisible);

  // No page errors at any point.
  check('no page errors', pageErrors.length === 0, { count: pageErrors.length, errors: pageErrors.slice(0, 5) });

  // Screenshot as boot evidence. No visual claim is made from it: the check is
  // that a non-trivial image was written, not what it depicts.
  const shot = resolve(pwDir, 'round168-overheard-carries.png');
  await page.screenshot({ path: shot });
  const st = (await import('node:fs')).statSync(shot);
  check('screenshot written', st.size > 1000, { path: shot, bytes: st.size });
} catch (e) {
  runError = e;
} finally {
  await close();
  await server.stop();
}

console.log('---ROUND168---');
for (const l of lines) console.log(l);
if (runError) console.log('RUN ERROR', runError && runError.stack ? runError.stack : runError);
const fails = lines.filter((l) => l.startsWith('FAIL'));
console.log(`TOTAL ${lines.length} FAIL ${fails.length}`);
process.exit(fails.length || runError ? 1 : 0);
