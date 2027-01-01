// Round 285 browser check: Cob the Lane Porter is a modelled cast member in the
// booted game.
//
// The GLB and the rig contract are unit-tested (tests/cast.test.mjs), but that
// never proves the shipped page upgrades him through the same background cast
// pass as the other six, that his live limb pivots are actually driven by the
// frame loop's animateCast(), or that the modelled rig does not break his real
// dialogue node in the lane. This boots the live game, awaits the documented
// settle points (assetsReady() and castReady), reads the cast modes and Cob's
// scene graph, samples his live limb pivots across real frames while standing
// in the lane, walks his real dialogue node through one choice, and saves a
// screenshot as evidence. The screenshot is checked by byte size only; no
// visual inspection is claimed.
// Run: node scripts/test-round285.mjs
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

  // Capture the tier the game was in BEFORE pinning it, so the restore at the
  // end puts back what the player actually had. Pinned low: this check only
  // reads geometry and animation state, and a slow software rasteriser must
  // not flip tiers mid-run.
  const qualityBefore = await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    const before = { tier: q?.tier ?? null, adaptive: q?.adaptive ?? null };
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
    return before;
  });

  // Put the clock in full day so Cob stands at his day spot (x 8.0, z -21.6)
  // rather than walking between phase spots; a walk swing would also move his
  // limbs, but the idle sway is the harder case to prove, so test it.
  await page.evaluate(() => window.amazingAdventure.setClock(20));
  await sleep(200);

  // --- 1. Cast: all seven modelled, Cob's rig and crate in the scene graph ----
  const cast = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const assets = await api.assetsReady();
    const summary = await api.castReady;
    const npcs = api.npcs;
    const cob = npcs.find((n) => n.id === 'cob');
    if (!cob) return { count: npcs.length, modes: [], summary, assets, cob: null };

    // upgradeNPCs leaves the fallback's empty pivot groups as siblings under
    // npc.group, so names alone are ambiguous: collect the MESHES by name and
    // check the live pivots through cob.limbs (the handles animateCast uses).
    const meshNames = [];
    cob.group.traverse((o) => { if (o.isMesh) meshNames.push(o.name); });
    const crate = [];
    cob.group.traverse((o) => { if (o.isMesh && o.name === 'PropCrate') crate.push(o); });
    let ancestors = null;
    if (crate[0]) {
      ancestors = [];
      for (let p = crate[0].parent; p; p = p.parent) ancestors.push(p.name);
    }
    const livePivots = {};
    for (const key of ['armL', 'armR', 'legL', 'legR']) {
      const pivot = cob.limbs?.[key];
      livePivots[key] = pivot
        ? { name: pivot.name, meshes: (() => {
            let n = 0;
            pivot.traverse((o) => { if (o.isMesh) n += 1; });
            return n;
          })() }
        : null;
    }
    return {
      count: npcs.length,
      ids: npcs.map((n) => n.id),
      modes: npcs.map(({ id, mode }) => ({ id, mode })),
      summary: { loaded: summary.loaded, total: summary.total, mode: summary.mode },
      assets: Boolean(assets),
      cob: {
        mode: cob.mode,
        hasLimbs: Boolean(cob.limbs),
        livePivots,
        meshNames: meshNames.sort(),
        crateAncestors: ancestors
      }
    };
  });
  const wantedMeshes = ['LimbArmL', 'LimbArmR', 'LimbLegL', 'LimbLegR', 'PropCrate', 'PropCrateBand'];
  check('api.npcs has 7 entries and every one is a modelled rig',
    cast.count === 7 && Array.isArray(cast.modes) && cast.modes.length === 7 &&
    cast.modes.every((n) => n.mode === 'model'),
    { count: cast.count, ids: cast.ids, modes: cast.modes, summary: cast.summary });
  check('Cob carries the modelled limb and crate meshes',
    Boolean(cast.cob) && cast.cob.mode === 'model' &&
    wantedMeshes.every((name) => cast.cob.meshNames.includes(name)),
    { mode: cast.cob?.mode, meshes: cast.cob?.meshNames, livePivots: cast.cob?.livePivots });
  check('the PropCrate mesh rides the right arm pivot (LimbArmR), not LimbArmL',
    Boolean(cast.cob?.crateAncestors) &&
    cast.cob.crateAncestors.includes('LimbArmR') &&
    !cast.cob.crateAncestors.includes('LimbArmL'),
    { ancestors: cast.cob?.crateAncestors, liveArmR: cast.cob?.livePivots?.armR });

  // --- 2. Animation: Cob's live limb pivots move while the frame loop runs ---
  // What and why: animateCast() overwrites limb rotations every frame. Standing
  // still (idle branch), armL.rotation.x and armR.rotation.x get
  // +/-sin(t * 1.4) * 0.06 and legL/legR.rotation.z get the weight shift; near a
  // player the neck turns toward them. Sampling the live handles (npc.limbs,
  // not a name lookup, because of the fallback's leftover empty pivot groups)
  // across real frames measures the shipped animation rather than the pure
  // idle maths. The player is placed beside Cob first so the lane, the rig and
  // the attention turn are all in their normal state; the day clock keeps him
  // standing at his spot (idle sway), which is slower than the walk swing and
  // therefore the stronger proof.
  const anim = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const cob = api.npcs.find((n) => n.id === 'cob');
    if (!cob) return null;
    const pos = cob.group.position;
    // Face the porter from the lane: camera looks down -Z at yaw 0, so standing
    // due south (+z) and facing yaw 0 points the view at him.
    api.player.placeAt(pos.x, pos.z + 1.7, 0, -0.05);
    const channels = [
      ['armL', 'x'], ['armR', 'x'], ['legL', 'z'], ['legR', 'z'], ['neck', 'y']
    ];
    const ranges = Object.fromEntries(channels.map(([k, axis]) => [`${k}.${axis}`, { min: Infinity, max: -Infinity }]));
    const walking = [];
    const samples = 18;
    for (let i = 0; i < samples; i += 1) {
      await new Promise((r) => setTimeout(r, 250));
      walking.push(Boolean(cob.walking));
      for (const [k, axis] of channels) {
        const pivot = cob.limbs?.[k];
        if (!pivot) continue;
        const value = pivot.rotation[axis];
        if (!Number.isFinite(value)) continue;
        const slot = ranges[`${k}.${axis}`];
        if (value < slot.min) slot.min = value;
        if (value > slot.max) slot.max = value;
      }
    }
    const spans = {};
    for (const [name, slot] of Object.entries(ranges)) {
      spans[name] = Number.isFinite(slot.min) && Number.isFinite(slot.max)
        ? Number((slot.max - slot.min).toFixed(6))
        : 0;
    }
    return {
      samples,
      walking: walking.some(Boolean),
      spans,
      maxSpan: Math.max(...Object.values(spans)),
      position: { x: Number(pos.x.toFixed(2)), z: Number(pos.z.toFixed(2)) }
    };
  });
  check('Cob’s live limb pivots change rotation across real frames',
    Boolean(anim) && anim.maxSpan > 0.001,
    { samples: anim?.samples, spans: anim?.spans, maxSpan: anim?.maxSpan, walking: anim?.walking, position: anim?.position });

  // --- 3. Talk: the modelled rig leaves his real dialogue node working --------
  const talk = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const entry = api.interactables().find((e) => e.kind === 'npc' && e.npc && e.npc.id === 'cob');
    if (!entry) return { found: false };
    entry.run();
    const open = api.getDialogue();
    const result = {
      found: true,
      isOpen: api.isDialogueOpen(),
      speaker: open?.speaker ?? null,
      text: open?.text ?? '',
      choices: open?.choices ?? [],
      choiceIndex: -1,
      replySpeaker: null,
      replyText: '',
      replyChoices: 0
    };
    // Take the first non-leave choice (the idle small-talk replies are plain
    // text nodes); it must exist or the dialogue is not really playable.
    const index = result.choices.findIndex((label) => !/^\s*leave\s*$/i.test(String(label)));
    result.choiceIndex = index;
    if (index >= 0) {
      api.choose(index);
      const reply = api.getDialogue();
      result.replySpeaker = reply?.speaker ?? null;
      result.replyText = reply?.text ?? '';
      result.replyChoices = reply?.choices?.length ?? 0;
    }
    return result;
  });
  check('Cob is interactable and opens on his real dialogue node',
    talk.found && talk.isOpen && talk.speaker === 'Cob the Lane Porter' &&
    typeof talk.text === 'string' && talk.text.trim().length > 0 &&
    Array.isArray(talk.choices) && talk.choices.length > 0,
    { found: talk.found, isOpen: talk.isOpen, speaker: talk.speaker, textLength: talk.text?.length, choices: talk.choices?.length });
  await sleep(200);
  const reply = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const d = api.getDialogue();
    return d
      ? { speaker: d.speaker, text: d.text, choices: d.choices.length, open: api.isDialogueOpen() }
      : { speaker: null, text: '', choices: 0, open: api.isDialogueOpen() };
  });
  const replyText = String(reply.text ?? '');
  check('taking a choice returns real reply text with no NaN/undefined',
    talk.choiceIndex >= 0 && reply.open &&
    reply.speaker === 'Cob the Lane Porter' &&
    replyText.trim().length > 0 &&
    !/NaN|undefined/.test(replyText),
    { choiceIndex: talk.choiceIndex, speaker: reply.speaker, length: replyText.length, reply: replyText.slice(0, 120) });

  // --- 4. Screenshot while facing Cob ---------------------------------------
  await sleep(400);
  const shot = resolve(pwDir, 'round285-cob.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved while facing Cob (byte size only; no visual inspection claimed)',
    bytes > 1000, { path: shot, bytes });

  // --- 5. Close the conversation with Escape ---------------------------------
  await page.keyboard.press('Escape');
  await sleep(250);
  const closed = await page.evaluate(() => ({
    open: window.amazingAdventure.isDialogueOpen(),
    dialogue: window.amazingAdventure.getDialogue()
  }));
  check('Escape closes Cob’s conversation',
    closed.open === false && closed.dialogue === null,
    closed);

  // --- 6. Assets settled -----------------------------------------------------
  check('assetsReady resolved and all seven cast GLBs loaded through castReady',
    cast.assets === true && cast.summary.loaded === 7 && cast.summary.total === 7,
    { assets: cast.assets, summary: cast.summary });

  check('no page errors during the round', pageErrors.length === 0, { pageErrors });

  // Restore the quality tier the game was in before the check.
  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    // Tier first, then the adaptive flag: set() pins the tier, so applying
    // it last would undo an adaptive restore.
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
  lines.push(`FAIL round 285 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
