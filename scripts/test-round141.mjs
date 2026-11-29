// Round 141 browser check: the plaza work board. Drives the real page in
// headless Chrome and verifies the board opens as a board (not a person),
// quotes the shared intro sentence, lists the three slips in order, and that a
// Carry job spends coins without moving the clock while a Sweep job spends the
// hour and raises keepers' standing. Also checks an unaffordable slip stays on
// the board with its reason. Run: node scripts/test-round141.mjs
import { resolve } from 'node:path';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') lines.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => lines.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => lines.push(`[failed request] ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) lines.push(`[bad response] ${r.status()} ${r.url()}`); });

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await new Promise((r) => setTimeout(r, 600));

  // Remember the boot quality state so it can be restored at the end.
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });
  await page.evaluate(() => window.amazingAdventure.setClock(20));
  await new Promise((r) => setTimeout(r, 200));

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  const closeDialogue = async () => {
    await page.evaluate(() => document.getElementById('dialogue-close')?.click() ?? null);
    await new Promise((r) => setTimeout(r, 200));
  };
  const clickChoiceRegex = async (pattern) => {
    const index = await page.evaluate((p) => [...document.querySelectorAll('#dialogue-choices button')]
      .findIndex((b) => new RegExp(p, 'i').test(b.textContent)), pattern);
    if (index < 0) {
      const labels = await page.evaluate(() => [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim()));
      return { ok: false, labels };
    }
    await page.evaluate((i) => document.querySelectorAll('#dialogue-choices button')[i].click(), index);
    await new Promise((r) => setTimeout(r, 250));
    return { ok: true };
  };

  // Neutral standing, modest purse, then stand by the board.
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.reputation = { keepers: 0, trade: 0, watch: 0 };
    state.flags.coins = 30;
    api.refreshHUD();
    api.player.placeAt(-3.4, 10.4, 0, 0);
  });
  await new Promise((r) => setTimeout(r, 400));
  await page.evaluate(() => window.amazingAdventure.touch.refresh());

  const boardSeen = await page.evaluate(() => window.amazingAdventure.interactables().map((i) => i.label));
  check('the work board is a findable interactable in the plaza',
    boardSeen.includes('read the work board'), JSON.stringify(boardSeen));

  // Open the board.
  await page.evaluate(() => window.amazingAdventure.touch.interact());
  await new Promise((r) => setTimeout(r, 350));

  const boardNode = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { WORK_BOARD_INTRO, workBoard } = await import('./src/workboard.js');
    const state = api.getState();
    const slips = workBoard(state);
    return {
      name: document.getElementById('dialogue-name').textContent,
      line: document.getElementById('dialogue-line').textContent,
      choices: [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim()),
      slipLabels: slips.map((s) => s.label),
      intro: WORK_BOARD_INTRO
    };
  });
  check('the board opens as a board, not a person',
    /Work Board/i.test(boardNode.name), JSON.stringify({ name: boardNode.name }));
  check('the intro line matches WORK_BOARD_INTRO',
    boardNode.line === boardNode.intro, JSON.stringify({ line: boardNode.line, intro: boardNode.intro }));
  const norm = (t) => t.replace(/^\d+/, '').trim();
  const normChoices = boardNode.choices.map(norm);
  const slipMatchInOrder = boardNode.slipLabels.length === 3 &&
    boardNode.slipLabels.every((lab, i) => normChoices[i] === lab);
  const exactlyThreeMatch = normChoices.filter((c) => boardNode.slipLabels.includes(c)).length === 3;
  check('exactly three choice labels match the three slip labels in order',
    slipMatchInOrder && exactlyThreeMatch, JSON.stringify({ choices: boardNode.choices, slipLabels: boardNode.slipLabels }));

  // Capture the open board while it is on screen.
  await page.screenshot({ path: resolve(outDir, 'round141-work-board.png') });

  // Carry: spends 2 coins, no time, raises trade standing.
  const beforeCarry = await page.evaluate(() => ({
    coins: window.amazingAdventure.getState().flags.coins,
    phase: window.amazingAdventure.getClock().phase,
    trade: window.amazingAdventure.getState().reputation.trade
  }));
  const carryClick = await clickChoiceRegex('Carry');
  const afterCarry = await page.evaluate(() => ({
    coins: window.amazingAdventure.getState().flags.coins,
    phase: window.amazingAdventure.getClock().phase,
    trade: window.amazingAdventure.getState().reputation.trade
  }));
  check('Carry spends exactly 2 coins, keeps the phase, raises trade',
    carryClick.ok && afterCarry.coins === beforeCarry.coins - 2 &&
    afterCarry.phase === beforeCarry.phase && afterCarry.trade > beforeCarry.trade,
    JSON.stringify({ beforeCarry, afterCarry }));

  // Anything else? then Sweep: spends the hour, raises keepers.
  const anythingElse = await clickChoiceRegex('Anything else');
  const beforeSweep = await page.evaluate(() => ({
    phase: window.amazingAdventure.getClock().phase,
    keepers: window.amazingAdventure.getState().reputation.keepers
  }));
  const sweepClick = await clickChoiceRegex('Sweep');
  const afterSweep = await page.evaluate(() => ({
    phase: window.amazingAdventure.getClock().phase,
    keepers: window.amazingAdventure.getState().reputation.keepers
  }));
  check('Sweep advances the clock phase and raises keepers',
    anythingElse.ok && sweepClick.ok && afterSweep.phase !== beforeSweep.phase &&
    afterSweep.keepers > beforeSweep.keepers,
    JSON.stringify({ beforeSweep, afterSweep }));

  // Close, zero the purse, reopen: Carry must show its canWork reason.
  await closeDialogue();
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.flags.coins = 0;
    api.refreshHUD();
    api.touch.refresh();
  });
  await new Promise((r) => setTimeout(r, 200));
  await page.evaluate(() => window.amazingAdventure.touch.interact());
  await new Promise((r) => setTimeout(r, 350));

  const reopened = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { workBoard } = await import('./src/workboard.js');
    const state = api.getState();
    const slips = workBoard(state);
    const choices = [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim().replace(/^\d+/, '').trim());
    const carry = slips.find((s) => s.id === 'carry') || null;
    return { slips, choices, carry };
  });
  check('Carry slip shows its canWork reason with zero coins',
    !!reopened.carry && reopened.carry.available === false &&
    /need 2 coins/i.test(reopened.carry.reason) &&
    reopened.choices.includes(reopened.carry.label),
    JSON.stringify(reopened));
  check('the other two slips remain on the board',
    reopened.slips.length === 3 &&
    reopened.slips.filter((s) => s.id !== 'carry').every((s) => reopened.choices.includes(s.label)),
    JSON.stringify({ choices: reopened.choices, slips: reopened.slips.map((s) => s.id) }));

  // Restore quality state.
  await page.evaluate((b) => {
    window.amazingAdventure.quality.set(b.tier);
    window.amazingAdventure.quality.setAdaptive(b.adaptive);
  }, originalQuality);
  const restoredQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  check('quality tier and adaptive flag restored',
    restoredQuality.tier === originalQuality.tier && restoredQuality.adaptive === originalQuality.adaptive,
    JSON.stringify({ originalQuality, restoredQuality }));
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
  await server.stop();
}

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);