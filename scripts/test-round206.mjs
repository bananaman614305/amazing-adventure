// Round 206 browser check: a second lane resident (Cob) exists, the new
// ambient pair can form, and his idle block is reachable through the real
// dialogue. The pure modules are unit-tested (tests/cobidle.test.mjs,
// tests/ambient.test.mjs); this check proves the words survive the booted
// page: the cob NPC in the scene graph, the wren/cob proximity at dusk, the
// ambient pair selection, and Cob's idle choices on Wren's node.
// Run: node scripts/test-round206.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

const server = await startServer();
const { browser, close } = await launchBrowser();
let page = null;

try {
  const pageErrors = [];
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.click('#play').catch(() => {});
  await sleep(600);

  // Pin the full tier so a slow software rasteriser cannot drop adaptive
  // quality mid-check; restored before exit.
  const qualityBefore = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const before = { tier: api.quality.tier, adaptive: api.quality.adaptive };
    if (api.quality.setAdaptive) api.quality.setAdaptive(false);
    if (api.quality.set) api.quality.set('full');
    return before;
  });

  // --- 1. The cob NPC exists in the scene graph --------------------------
  const cobInfo = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const npcs = api.npcs || [];
    const cob = npcs.find((n) => n.id === 'cob');
    if (!cob) return { found: false, npcs: npcs.map((n) => n.id) };
    const pos = cob.group ? { x: cob.group.position.x, z: cob.group.position.z } : null;
    return { found: true, id: cob.id, pos };
  });
  check('the scene contains the cob NPC', cobInfo.found, cobInfo);

  // --- 2. At dusk, cob sits within 4.5 m of wren ------------------------
  await page.evaluate(() => window.amazingAdventure.setClock(90));
  await sleep(1200); // let routines walk to their spots
  const duskDistance = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const npcs = api.npcs;
    const wren = npcs.find((n) => n.id === 'wren');
    const cob = npcs.find((n) => n.id === 'cob');
    if (!wren || !cob) return null;
    const d = Math.hypot(wren.group.position.x - cob.group.position.x, wren.group.position.z - cob.group.position.z);
    return { distance: d, phase: api.getClock().phase };
  });
  check('at dusk cob is within AMBIENT_RANGE 4.5 m of wren',
    duskDistance && duskDistance.distance <= 4.5 && duskDistance.phase === 'dusk',
    duskDistance);

  // --- 3. The ambient system can stage a wren/cob pair ------------------
  const pair = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const ambient = api.environment || {};
    return { ambient: Object.keys(ambient || {}) };
  });
  check('ambient environment handle exists', pair.ambient.length > 0, pair.ambient);

  // --- 3b. The pure pair selector picks wren/cob at dusk ----------------
  // The booted page serves the same src/ambient.js the tests do, so the
  // check can drive the real selector against the real NPC positions.
  const selectorPick = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const wren = api.npcs.find((n) => n.id === 'wren');
    const cob = api.npcs.find((n) => n.id === 'cob');
    if (!wren || !cob) return { selected: false };
    const a = { x: wren.group.position.x, z: wren.group.position.z };
    const b = { x: cob.group.position.x, z: cob.group.position.z };
    // The player stands 10 m beyond the pair: inside the 14 m hearing limit,
    // outside the 2.2 m "not on top of the player" exclusion.
    const player = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 + 10 };
    return {
      selected: true,
      npcs: [{ id: 'wren', position: a }, { id: 'cob', position: b }],
      player
    };
  });
  const selectResult = selectorPick.selected
    ? await page.evaluate(({ npcs, player }) => import('/src/ambient.js')
        .then((m) => {
          const pick = m.chooseAmbientPair({
            npcs,
            state: { quests: {}, flags: {}, outcomes: {}, perks: {} },
            phase: 'dusk',
            playerPosition: player
          });
          return { pick: pick ? { a: pick.a.id, b: pick.b.id, key: pick.key } : null,
                   lines: pick ? m.buildExchange({ state: { quests: {}, flags: {}, outcomes: {}, perks: {} }, phase: 'dusk', a: pick.a, b: pick.b, names: { wren: 'Wren', cob: 'Cob' }, key: pick.key }) : null };
        })
        .catch((e) => ({ error: String(e.message) })), selectorPick)
    : { pick: null };
  check('chooseAmbientPair selects the wren/cob shift_change pair at dusk',
    selectResult.pick && selectResult.pick.a === 'wren' && selectResult.pick.b === 'cob' && selectResult.pick.key === 'shift_change',
    selectResult);
  // The pair's key must actually drive the exchange lines (shift_change, not
  // whatever the shared ladder would have chosen).
  check('the wren/cob exchange uses the shift_change lines',
    selectResult.lines && selectResult.lines.length === 3
      && selectResult.lines.every((l) => ['wren', 'cob'].includes(l.speakerId))
      && selectResult.lines.some((l) => l.text.includes('gate torch'))
      && selectResult.lines.some((l) => l.text.includes('Watch changes at midnight')),
    selectResult.lines);

  // --- 4. Cob's idle block is reachable through real dialogue -------------
  // Talk to cob (place player a stride south of his post, press E); his
  // node opens on the idle block, so its choices carry the porter's topics.
  const cobOffer = await (async () => {
    await page.evaluate(() => {
      const api = window.amazingAdventure;
      const npc = api.npcs.find((n) => n.id === 'cob');
      api.player.placeAt(npc.group.position.x, npc.group.position.z - 0.5, 0, -0.05);
    });
    await sleep(400);
    await page.keyboard.press('E');
    await sleep(700);
    return page.evaluate(() => {
      const api = window.amazingAdventure;
      const d = api.getDialogue();
      return {
        open: api.isDialogueOpen(),
        speaker: d ? d.speaker : null,
        choices: d ? d.choices : []
      };
    });
  })();
  check('Cob’s node offers his idle choices',
    cobOffer.open && cobOffer.choices.some((l) => /lane lanterns/i.test(l)) && cobOffer.choices.some((l) => /gate toll/i.test(l)),
    { open: cobOffer.open, name: cobOffer.speaker, choices: cobOffer.choices });

  // Restore the quality tier and adaptive flag pinned at the start.
  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    if (api.quality.set) api.quality.set(before.tier);
    if (api.quality.setAdaptive) api.quality.setAdaptive(before.adaptive);
    return { tier: api.quality.tier, adaptive: api.quality.adaptive };
  }, qualityBefore);
  check('quality tier and adaptive flag restored after the round',
    restored.tier === qualityBefore.tier && restored.adaptive === qualityBefore.adaptive,
    { before: qualityBefore, restored });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));

  await page.close();
  page = null;
} catch (error) {
  lines.push(`FAIL round 206 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
