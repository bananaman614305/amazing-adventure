// Round 205 browser check: Pip's note errand is playable in the booted game.
//
// Round 205 adds the pipnote chore — Pip trusts the player with a folded note
// once the lantern favour is finished, the player carries it south to Mara by
// the fountain (who pays two coins for the walk), and reports her reaction
// back to Pip. The pure module is unit-tested (tests/pipnote.test.mjs) and
// the real menus are walked end to end in tests/playthrough.test.mjs, but
// neither proves the words survive the shipped page: the dialogue DOM, the
// touch interact path that opens a conversation, and the HUD journal. This
// check boots the live game, seeds the state the way a finishing player
// arrives (cheer done, the ribbon handed over), and drives the whole errand
// through the real Pip/Mara conversations and the real choice buttons,
// asserting the line, the purse and the journal at each step. The screenshot
// is saved as evidence and checked by byte size only; no visual inspection
// is claimed.
// Run: node scripts/test-round205.mjs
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

  // Pin the full tier (round 204's precedent) so a slow software rasteriser
  // cannot drop adaptive quality mid-check; restored before exit.
  const qualityBefore = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const before = { tier: api.quality.tier, adaptive: api.quality.adaptive };
    if (api.quality.setAdaptive) api.quality.setAdaptive(false);
    if (api.quality.set) api.quality.set('full');
    return before;
  });

  // Seed the state a player actually arrives with: the lantern favour done
  // (the ribbon handed over) and no note errand yet. Set through the shipped
  // state module so the seeding cannot drift from the pure machine.
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const state = api.getState();
    s.setQuestStep(state, 'cheer', 'done');
    state.quests.pipnote = 'none';
    state.inventory = state.inventory.filter((id) => id !== 'pip_note');
    delete state.flags.pipnotePaid;
    api.refreshHUD();
    return {
      cheer: state.quests.cheer,
      pipnote: state.quests.pipnote,
      coins: state.flags.coins ?? 0
    };
  });
  check('seeded: lantern favour done, note errand not yet taken',
    seeded.cheer === 'done' && seeded.pipnote === 'none',
    seeded);

  const talkToNpc = async (npcId) => {
    await page.evaluate((id) => {
      const api = window.amazingAdventure;
      const npc = api.npcs.find((n) => n.id === id);
      api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
    }, npcId);
    await sleep(300);
    await page.evaluate(() => window.amazingAdventure.touch.interact());
    await sleep(300);
    return page.evaluate(() => ({
      name: document.getElementById('dialogue-name').textContent,
      line: document.getElementById('dialogue-line').textContent,
      visible: !document.getElementById('dialogue').hidden,
      choices: [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim())
    }));
  };
  const clickChoice = async (pattern) => {
    const index = await page.evaluate((p) => [...document.querySelectorAll('#dialogue-choices button')]
      .findIndex((b) => new RegExp(p, 'i').test(b.textContent)), pattern);
    if (index < 0) {
      return { ok: false, labels: await page.evaluate(() => [...document.querySelectorAll('#dialogue-choices button')].map((b) => b.textContent.trim())) };
    }
    await page.evaluate((i) => document.querySelectorAll('#dialogue-choices button')[i].click(), index);
    await sleep(250);
    return { ok: true };
  };
  const closeDialogue = async () => {
    await page.evaluate(() => document.getElementById('dialogue-close')?.click() ?? null);
    await sleep(200);
  };
  const readDialogue = () => page.evaluate(() => ({
    name: document.getElementById('dialogue-name').textContent,
    line: document.getElementById('dialogue-line').textContent,
    visible: !document.getElementById('dialogue').hidden
  }));
  const readState = () => page.evaluate(() => {
    const state = window.amazingAdventure.getState();
    return {
      pipnote: state.quests.pipnote,
      holdsNote: state.inventory.includes('pip_note'),
      coins: state.flags.coins ?? 0,
      pipnotePaid: state.flags.pipnotePaid ?? false
    };
  });

  // --- 1. Pip offers the note once the favour is done -------------------------
  const pipOffer = await talkToNpc('pip');
  check('Pip offers the note errand in the done branch',
    pipOffer.visible && pipOffer.choices.some((label) => /carry/i.test(label)),
    { visible: pipOffer.visible, choices: pipOffer.choices });

  const accepted = await clickChoice('small for me to carry');
  check('the carry choice is clickable', accepted.ok === true, accepted);
  await sleep(200);
  const afterAccept = await readState();
  const pipLine = await readDialogue();
  check('taking the errand puts the paper in the pack and steps to carrying',
    afterAccept.pipnote === 'note_carried' && afterAccept.holdsNote === true,
    { afterAccept, line: pipLine.line.slice(0, 90) });
  await closeDialogue();

  // --- 2. Mara takes the note and pays for the walk ---------------------------
  const maraOffer = await talkToNpc('mara');
  check('Mara can be handed the note while it is carried',
    maraOffer.visible && maraOffer.choices.some((label) => /Pip’s/i.test(label)),
    { visible: maraOffer.visible, choices: maraOffer.choices });

  const coinsBeforeDelivery = (await readState()).coins;
  const delivered = await clickChoice('Pip’s');
  check('the hand-in choice is clickable', delivered.ok === true, delivered);
  await sleep(200);
  const afterDelivery = await readState();
  const maraLine = await readDialogue();
  check('delivery removes the paper, steps to delivered and pays two coins once',
    afterDelivery.pipnote === 'delivered'
      && afterDelivery.holdsNote === false
      && afterDelivery.coins === coinsBeforeDelivery + 2
      && afterDelivery.pipnotePaid === true
      && /Two coins for the walk/.test(maraLine.line),
    { afterDelivery, coinsBeforeDelivery, line: maraLine.line.slice(0, 90) });
  await closeDialogue();

  // --- 3. The report back to Pip closes the errand ----------------------------
  const pipBack = await talkToNpc('pip');
  check('Pip offers the report choice after delivery',
    pipBack.visible && pipBack.choices.some((label) => /Mara has your note/i.test(label)),
    { visible: pipBack.visible, choices: pipBack.choices });

  const reported = await clickChoice('Mara has your note');
  check('the report choice is clickable', reported.ok === true, reported);
  await sleep(200);
  const afterReport = await readState();
  const pipCloseLine = await readDialogue();
  check('the report closes the errand and pays nothing more',
    afterReport.pipnote === 'done' && afterReport.coins === afterDelivery.coins,
    { afterReport, line: pipCloseLine.line.slice(0, 100) });
  await closeDialogue();

  // --- 4. The journal carries the errand's done text --------------------------
  const journal = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const entry = s.journalEntries(api.getState()).find((e) => e.id === 'pipnote');
    return entry ? entry.text : null;
  });
  check('the journal shows the note errand done, naming the pay',
    typeof journal === 'string' && /made her laugh/i.test(journal) && /Two coins/.test(journal),
    { journal });

  const shot = resolve(pwDir, 'round205-pip-note.png');
  await page.screenshot({ path: shot });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shot).size > 1000,
    { path: shot, size: statSync(shot).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));

  // --- 5. Restore the quality tier and adaptive flag pinned at the start ------
  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    if (api.quality.set) api.quality.set(before.tier);
    if (api.quality.setAdaptive) api.quality.setAdaptive(before.adaptive);
    return { tier: api.quality.tier, adaptive: api.quality.adaptive };
  }, qualityBefore);
  check('quality tier and adaptive flag restored after the round',
    restored.tier === qualityBefore.tier && restored.adaptive === qualityBefore.adaptive,
    { before: qualityBefore, restored });

  await page.close();
  page = null;
} catch (error) {
  lines.push(`FAIL round 205 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
