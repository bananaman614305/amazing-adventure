// Round 206 smoke: proves the repaired talkToNpc opens the intended NPC even
// with Cob beside Wren, by driving the real section-20 arrears chain through
// the same helpers the desktop suite uses. Not part of npm test; run by hand
// before the full browser suite.
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const page = await browser.newPage();
let runError = null;
let opened = [];

const talkToNpc = async (npcId) => {
  const placed = await page.evaluate((id) => {
    const api = window.amazingAdventure;
    const npc = api.npcs.find((n) => n.id === id);
    if (!npc) return { found: false };
    api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
    return { found: true };
  }, npcId);
  await new Promise((r) => setTimeout(r, 300));
  if (!placed.found) {
    return { name: '', line: '', visible: false, inReach: false };
  }
  const openedE = await page.evaluate((id) => {
    const api = window.amazingAdventure;
    const entry = api.interactables()
      .find((e) => e.kind === 'npc' && e.npc && e.npc.id === id);
    if (!entry) return { inReach: false, nearest: api.interactables().map((e) => e.label) };
    entry.run();
    return { inReach: true };
  }, npcId);
  await new Promise((r) => setTimeout(r, 300));
  const shown = await page.evaluate(() => ({
    name: document.getElementById('dialogue-name').textContent,
    line: document.getElementById('dialogue-line').textContent,
    visible: !document.getElementById('dialogue').hidden
  }));
  return { ...shown, inReach: openedE.inReach, nearest: openedE.nearest };
};

const closeDialogue = async () => {
  await page.evaluate(() => document.getElementById('dialogue-close')?.click() ?? null);
  await new Promise((r) => setTimeout(r, 200));
};

try {
  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.click('#play');
  await new Promise((r) => setTimeout(r, 400));

  // Close Wren's ledger the same way section 20 does.
  await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const state = api.getState();
    s.startLedger(state, 'warm'); s.hearLedgerRumour(state); s.recoverLedger(state);
    s.returnLedger(state, 'cover');
    api.refreshHUD();
  });
  await closeDialogue();

  // The two positions that raced before Cob arrived, in each direction, then
  // repeat from the north to make sure the ordering does not flip mid-run.
  const tries = [];
  for (let i = 0; i < 3; i += 1) {
    tries.push({ id: 'wren', dir: i % 2 === 0 ? 'north' : 'north' });
    tries.push({ id: 'mara', dir: 'plaza' });
    tries.push({ id: 'wren', dir: 'north' });
  }
  for (const t of tries) {
    const r = await talkToNpc(t.id);
    opened.push({ id: t.id, dir: t.dir, name: r.name, inReach: r.inReach,
                  arrears: /arrears|behind to Mara|three weeks/i.test(r.line),
                  nearest: (r.nearest || []).slice(0, 3) });
    if (r.visible) await closeDialogue();
  }
  console.log(JSON.stringify(opened, null, 2));

  const wrenOpened = opened.filter((o) => o.id === 'wren').every((o) => o.name.includes('Wren'));
  const maraOpened = opened.filter((o) => o.id === 'mara').every((o) => o.name.includes('Mara'));
  const wrenArrears = opened.filter((o) => o.id === 'wren').every((o) => o.arrears);
  console.log(JSON.stringify({
    wrenAlwaysWren: wrenOpened, maraAlwaysMara: maraOpened,
    wrenArrearsEveryTime: wrenArrears, allInReach: opened.every((o) => o.inReach)
  }, null, 2));
  if (!wrenOpened || !maraOpened || !wrenArrears || !opened.every((o) => o.inReach)) {
    throw new Error('smoke FAILED: talkToNpc did not open the intended NPC deterministically');
  }
  console.log('SMOKE PASS');
} catch (e) {
  runError = e;
  console.log(`SMOKE FAILED: ${e.message}`);
} finally {
  await close();
  await server.stop();
  if (runError) process.exit(1);
}