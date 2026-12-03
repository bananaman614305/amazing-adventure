// Round 176 browser check: the low tier's budget is visible in the sky.
//
// Round 176 stops the low tier paying for three things that only look right on
// a full-tier frame: the per-frame star twinkle write, the fourteen full-dome
// translucent cloud discs, and the per-frame window schedule pass. None of
// those is a mesh the player would miss -- a frozen star field still reads as
// stars, a missing cloud deck is just a clearer sky, and a lit pane that stops
// breathing still glows -- but each is a per-frame cost the tier exists to
// drop. This check drives the real booted game at deep night and reads the
// actual scene objects: the star material size across two samples, the cloud
// group's visibility, the dapple dim, and the instanced window mesh. It also
// flips back to full to prove setQuality re-derives every one of them, so a
// tier flip can never leave the other tier's answer standing.
// Run: node scripts/test-round176.mjs
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

// The frozen size the low tier rests at: STAR_BASE_SIZE (0.9) times the
// twinkle's time-average (0.95). Kept as a literal here on purpose -- the
// browser harness has no import path into the pure module, and pinning the
// number in the check is what makes a silent change to either constant fail.
const FROZEN_SIZE = 0.855;

// The live twinkle's own band. starTwinkle() is 0.95 + 0.05*sin(a) + 0.05*sin(b),
// so the multiplier spans 0.85..1.05 and the material size (base 0.9) spans
// 0.765..0.945. The band is derived from those constants rather than guessed;
// importantly its lower edge is *below* the frozen 0.855, which is what lets a
// live sample be distinguished from the frozen field.
const LIVE_MIN_SIZE = 0.9 * 0.85;
const LIVE_MAX_SIZE = 0.9 * 1.05;

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);

  // Pin the full tier: every check below compares it against low, and the
  // software rasteriser may drop adaptive quality mid-run on its own.
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('full');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);
  await page.evaluate(() => window.amazingAdventure.setClock(150)); // deep night
  await sleep(500);

  // Reads the live star material. Traversed by name so the check holds the
  // scene the boot actually built, not a structure guess.
  const readStars = () => page.evaluate(() => {
    const api = window.amazingAdventure;
    let mesh = null;
    api.scene.traverse((o) => { if (o.name === 'sky-stars') mesh = o; });
    return {
      size: mesh ? mesh.material.size : null,
      opacity: mesh ? mesh.material.opacity : null,
      visible: mesh ? mesh.visible : null,
      quality: api.quality.tier
    };
  });

  // 1. On full at night the twinkle write still runs every frame: two samples
  //    a fraction of a second apart must land on different sizes, and both must
  //    sit inside the live range rather than on the frozen mean.
  const liveA = await readStars();
  await sleep(450);
  const liveB = await readStars();
  check('the star size is live on full at night (the twinkle write still runs)',
    liveA.size !== null && liveB.size !== null
      && Math.abs(liveB.size - liveA.size) > 1e-3
      && liveA.size >= LIVE_MIN_SIZE && liveA.size <= LIVE_MAX_SIZE
      && liveB.size >= LIVE_MIN_SIZE && liveB.size <= LIVE_MAX_SIZE,
    { first: liveA, second: liveB, band: [LIVE_MIN_SIZE, LIVE_MAX_SIZE] });

  // 2. Clouds stay on screen at night on full: the authored night opacity is
  //    0.12, above zero, so the deck is visible with all fourteen discs.
  const nightClouds = await page.evaluate(() => {
    const env = window.amazingAdventure.environment;
    return {
      visible: env.cloudGroup.visible,
      cloudMeshes: env.cloudMeshes.length,
      quality: env.quality,
      opacity: env.cloudMeshes.length ? env.cloudMeshes[0].material.opacity : null
    };
  });
  check('the cloud deck is visible at night on full (night opacity is above zero)',
    nightClouds.visible === true && nightClouds.cloudMeshes === 14
      && nightClouds.opacity > 0 && nightClouds.quality === 'full',
    nightClouds);

  // 3. Flip to low at night: the deck disappears, the stale dapple dim resets
  //    to the undimmed 1, and the star size snaps to the frozen mean and then
  //    stops moving -- two samples must be byte-identical, because a per-frame
  //    write would be exactly the cost the tier is dropping.
  await page.evaluate(() => window.amazingAdventure.quality.set('low'));
  await sleep(200);
  const lowState = await page.evaluate(() => {
    const env = window.amazingAdventure.environment;
    return {
      cloudVisible: env.cloudGroup.visible,
      cloudDim: env.cloudDim,
      cloudMeshes: env.cloudMeshes.length,
      quality: env.quality
    };
  });
  const lowA = await readStars();
  await sleep(450);
  const lowB = await readStars();
  check('low tier hides the cloud deck, resets the dapple dim and freezes the stars',
    lowState.cloudVisible === false && lowState.cloudDim === 1
      && lowState.quality === 'low'
      && lowA.size !== null && Math.abs(lowA.size - FROZEN_SIZE) < 1e-9
      && lowB.size === lowA.size,
    { state: lowState, first: lowA, second: lowB });

  // 4. The window deck is built but not drawn on low: the InstancedMesh is
  //    hidden while still carrying every pane, so a flip back can show it
  //    without rebuilding the schedule.
  const lowWindows = await page.evaluate(() => {
    const env = window.amazingAdventure.environment;
    return {
      visible: env.windows.visible,
      windowCount: env.windowCount,
      instanceCount: env.windows.count,
      opacity: env.windows.material.opacity,
      quality: env.quality
    };
  });
  check('low tier hides the lit-window mesh but keeps its full pane count',
    lowWindows.visible === false && lowWindows.windowCount === 12
      && lowWindows.instanceCount === 12 && lowWindows.quality === 'low',
    lowWindows);

  // 5. Flip back to full at night: setQuality must re-derive the cloud deck,
  //    the panes and the star twinkle, not wait for the next phase change.
  await page.evaluate(() => window.amazingAdventure.quality.set('full'));
  await sleep(200);
  const restored = await page.evaluate(() => {
    const env = window.amazingAdventure.environment;
    return {
      cloudVisible: env.cloudGroup.visible,
      windowVisible: env.windows.visible,
      windowOpacity: env.windows.material.opacity,
      windowCount: env.windowCount,
      quality: env.quality
    };
  });
  const fullA = await readStars();
  await sleep(450);
  const fullB = await readStars();
  check('flipping back to full re-derives clouds, windows and the twinkle',
    restored.quality === 'full'
      && restored.cloudVisible === true
      && restored.windowVisible === true && restored.windowOpacity > 0
      && restored.windowCount === 12
      && fullA.size !== null && fullB.size !== null
      && Math.abs(fullB.size - fullA.size) > 1e-3
      && fullA.size >= LIVE_MIN_SIZE && fullA.size <= LIVE_MAX_SIZE
      && fullB.size >= LIVE_MIN_SIZE && fullB.size <= LIVE_MAX_SIZE,
    { state: restored, first: fullA, second: fullB });

  // 6. At day on full the stars are hidden but the cloud deck still shows (the
  //    day clouds are the authored bright ones), then the clock goes back to
  //    night so the screenshot is the scene this round is about.
  const dayState = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(10); // day
    const env = api.environment;
    let mesh = null;
    api.scene.traverse((o) => { if (o.name === 'sky-stars') mesh = o; });
    return {
      phase: env.phase,
      starVisible: mesh ? mesh.visible : null,
      starOpacity: mesh ? mesh.material.opacity : null,
      cloudVisible: env.cloudGroup.visible,
      cloudOpacity: env.cloudMeshes.length ? env.cloudMeshes[0].material.opacity : null,
      quality: env.quality
    };
  });
  check('the star field is hidden at day while the day clouds still show on full',
    dayState.phase === 'day' && dayState.starVisible === false
      && dayState.starOpacity === 0 && dayState.cloudVisible === true
      && dayState.quality === 'full',
    dayState);
  await page.evaluate(() => window.amazingAdventure.setClock(150)); // back to night
  await sleep(300);

  // 7. Nothing threw along the way, and the screenshot is saved as evidence.
  await page.screenshot({ path: resolve(pwDir, 'round176-low-tier-budget.png') });
  check('no page errors were captured', pageErrors.length === 0, { pageErrors });
} finally {
  await close();
  await server.stop();
}

console.log(lines.join('\n'));
const failed = lines.filter((l) => l.startsWith('FAIL'));
console.log(`\n${lines.length - failed.length}/${lines.length} checks passed`);
process.exit(failed.length ? 1 : 0);
