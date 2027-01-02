// The machine-readable release description. A dashboard "Play" tab can read
// this instead of hard-coding file lists, so the game stays the single source of
// truth for how it is served. Kept pure so a test can hold it to the real files.
import { VERSION, BUILD_NAME, RELEASE_CHANNEL, ENTRY_POINT } from './version.js';
import { helpSummary, touchHelpLines } from './helptext.js';

/** Files that must be served for the game to run, relative to the repo root. */
export const REQUIRED_FILES = [
  'index.html',
  'src/version.js',
  'src/manifest.js',
  'src/main.js',
  'src/player.js',
  'src/touch.js',
  'src/graphics.js',
  'src/perf.js',
  'src/quality.js',
  'src/resilience.js',
  'src/world.js',
  'src/areas.js',
  // The four plaza lamp posts and what a trimmed wick does to their glow, pure
  // so world.js builds the posts and main.js derives the night from one list.
  'src/lamps.js',
  // The wick round's time window: the open phases, the predicate and the one
  // shared phrase the dialogue, journal, objective, terrace and epilogue quote,
  // so the guard and the prose cannot drift apart again.
  'src/wickwindow.js',
  'src/terrain.js',
  'src/terrace.js',
  // Sable's four-reading terrace errand: the dawn rule, the per-reading flags
  // and the one-time payment, pure so main.js and the dialogue only do timing.
  'src/fourthmap.js',
  // The journal's counter for that errand: the same four readings as a written
  // sentence, appended to the open map entry so the player need not ask Sable.
  'src/mapjournal.js',
  // The trimmed-lamp night's journal sentence: kept behind the wick window's
  // own owner so the per-night flag cannot claim a lit night by day.
  'src/wicksnight.js',
  // The ledger deduction's letters: each clue records under its own flag, the
  // first letter opens the deduction, and the whole-set line is shared by the
  // toast and Wren's reaction.
  'src/ledgerclues.js',
  // Pip's note errand: the lantern favour's follow-up, paying at the act and
  // closing at the report, pure so the dialogue only wires the choices.
  'src/pipnote.js',
  'src/lanewake.js',
  'src/porterround.js',
  // Round 287: the one-time coin toss into the plaza fountain.
  'src/fountainwish.js',
  'src/ground.js',
  'src/npc-footsteps.js',
  // The pace/stride maths every footstep reads, pure and importless so both the
  // player's step clock and the NPC walkers can ask the same question.
  'src/step-variety.js',
  // The stereo placement of a step heard from somewhere else in the square,
  // shared by the mixer and the NPC-footstep debug hook.
  'src/step-pan.js',
  // The warm pools under the lane's bunting lanterns: where each pool sits, how
  // big it is and the slow shimmer that makes three flames breathe apart.
  'src/lanternpool.js',
  'src/crowd-murmur.js',
  'src/fountain-water.js',
  // The plaza fountain's answer: the hint and the phase-aware, truthful line
  // it speaks, so the plaza's centre is no longer mute to the use key.
  'src/fountain.js',
  // The north terrace's answer: the same phase-aware look for the game's one
  // viewpoint, so the slab that three errands stand on is not mute either.
  'src/terracerail.js',
  'src/occlusion.js',
  'src/npcs.js',
  'src/skin.js',
  'src/steel.js',
  'src/woodprop.js',
  'src/accent.js',
  'src/boot.js',
  'src/paper.js',
  'src/idle.js',
  'src/dialogue.js',
  // Wren's idle small talk as pure data, so her lines key off live world state
  // and stay testable without a browser; dialogue.js owns when it is offered.
  'src/wrenidle.js',
  // Cob the Lane Porter's idle small talk, mirroring the Wren block (round 206).
  'src/cobidle.js',
  // Pip's idle small talk, mirroring the Wren block (round 189).
  'src/pipidle.js',
  // Halden's idle small talk, mirroring the Wren/Pip block (round 200).
  'src/haldenidle.js',
  // Mara's idle small talk, the plaza's own keeper (round 201).
  'src/maraidle.js',
  // Oswin's idle small talk, the trader every errand runs through (round 202).
  'src/oswinidle.js',
  // Sable's idle small talk, the last cast member to get one, and the one whose
  // four-stage terrace errand makes a guessed line likeliest to lie (round 203).
  'src/sableidle.js',
  // The dusk light's phase predicate and its one shared lantern-opening bank,
  // so all seven idle blocks remark on the plaza's one nightly event (round 211).
  'src/duskidle.js',
  'src/state.js',
  'src/restart.js',
  'src/refusal.js',
  'src/repair.js',
  'src/workboard.js',
  // Round 281: the work-board outcome lines and Halden's toll prompt as seeded
  // two-entry banks, pure so each pair is held to the original literal.
  'src/joblines.js',
  // The sentences priced-choice actions quote, derived from the same clamps the
  // actions apply so a label can never promise what the action cannot pay.
  'src/choicelabel.js',
  // The single classifier that turns every choice result into the cue it
  // deserves, so the refusal sound can never drift from the dialogue texts.
  'src/choicerefusal.js',
  'src/endingtime.js',
  'src/statechanges.js',
  // The favours the pack holds and the sentences for granting or spending one,
  // pure so the panel and the live region cannot drift.
  'src/perks.js',
  'src/choreannounce.js',
  'src/phaseannounce.js',
  'src/interactannounce.js',
  'src/statusannounce.js',
  'src/pickupannounce.js',
  'src/screenannounce.js',
  'src/ambientannounce.js',
  'src/ambientcue.js',
  'src/ambientplay.js',
  'src/lanecarries.js',
  'src/lanehelp.js',
  'src/buntingrepair.js',
  // The lane's visible canopy: where the pitched decks and the ridge beam sit,
  // in the same plane frame shingles.js and roofedge.js read.
  'src/laneceiling.js',
  // The canopy's rainy-day read: the eave drips the shower sheds, pure so the
  // world's bead field and the tests share one seeded clock.
  'src/lanecanopydrops.js',
  // Round 253: the canopy's eave drips as sound -- sparse seeded drip ticks
  // whose pitch, gain and pan come from the drip field and the listener's spot.
  'src/eavedripsound.js',
  // The lane favour's consumer: Wren speaks for the player when handed the cord.
  'src/lanevouch.js',
  // The rule for which interactable the hint names when two are in reach: a
  // one-shot pickup outranks a place action that stays available forever.
  'src/interactorder.js',
  'src/controlannounce.js',
  'src/dialogueannounce.js',
  'src/helptext.js',
  'src/audio.js',
  // Round 247: the pure gain rule for the rain bed the soundscape fades.
  'src/rainbed.js',
  // Round 248: the wet-step shift, so a step on soaked stone reads wetter.
  'src/wetstep.js',
  // Round 256: which ground stays dry under the lane canopy.
  'src/raincover.js',
  // Round 261: which rain streaks the lane canopy hides.
  'src/rainroof.js',
  // Round 262: whether the lane spot is under the canopy or in an open end.
  'src/laneends.js',
  // Round 257: the spoken sentence for the damp floor under the lane roof.
  'src/groundannounce.js',
  // Round 258: the spoken sentence for the lane canopy's dripping eaves.
  'src/eaveannounce.js',
  // Round 259: the spoken sentence for the soaked open paving on the plaza.
  'src/pavingannounce.js',
  'src/puddleannounce.js',
  'src/weatherannounce.js',
  'src/hudweather.js',
  'src/epilogue.js',
  'src/announce.js',
  // Round 217: the pure time sentence the describe key speaks.
  'src/timeannounce.js',
  'src/compass.js',
  'src/pathfind.js',
  'src/guidedsteer.js',
  // The guard for the per-frame world update: a frame a conversation or the
  // pause sheet owns renders but does not advance the clock, sky, NPCs or
  // adaptive controllers (round 199).
  'src/loopfreeze.js',
  'src/factions.js',
  'src/ambient.js',
  'src/daynight.js',
  'src/atmosphere.js',
  'src/sunpath.js',
  'src/stars.js',
  'src/moon.js',
  'src/moonhalo.js',
  'src/clouds.js',
  'src/moonpath.js',
  'src/moonlight.js',
  'src/cloudshadow.js',
  'src/cloudpassers.js',
  'src/horizon.js',
  'src/treeline.js',
  'src/canopysway.js',
  'src/treelayout.js',
  'src/scatter.js',
  'src/tuft.js',
  'src/wind.js',
  'src/flutter.js',
  'src/fireflies.js',
  'src/birds.js',
  'src/chimney.js',
  'src/butterflies.js',
  'src/windows.js',
  'src/litter.js',
  'src/motes.js',
  'src/ripples.js',
  'src/moths.js',
  'src/puddles.js',
  'src/puddleedge.js',
  'src/splash.js',
  'src/shingles.js',
  'src/roofedge.js',
  'src/wildflowers.js',
  'src/reeds.js',
  'src/moss.js',
  'src/walltrim.js',
  'src/wallshadows.js',
  'src/contactshadows.js',
  'src/lightspill.js',
  'src/windowbleed.js',
  'src/roomglow.js',
  'src/roomtone.js',
  'src/wetstreak.js',
  'src/lamphalo.js',
  'src/kerb.js',
  'src/paving.js',
  'src/ivy.js',
  'src/spray.js',
  'src/mist.js',
  'src/haze.js',
  'src/weather.js',
  'src/wetness.js',
  'src/rope.js',
  'src/housing.js',
  'src/sacktie.js',
  'src/lanedress.js',
  'src/noticeface.js',
  'src/onboard.js',
  'src/objective.js',
  'src/controlwording.js',
  'src/glb.js',
  'src/glass.js',
  'src/glasshalo.js',
  'src/water.js',
  'src/assets.js',
  'src/scenerylayers.js',
  'assets/fountain.glb',
  'assets/barrel.glb',
  'assets/stall.glb',
  'assets/market_stall.glb',
  'assets/bench.glb',
  'assets/notice.glb',
  'assets/crates.glb',
  'assets/tree.glb',
  'assets/tree_v2.glb',
  'assets/gate_door.glb',
  'assets/house.glb',
  'assets/npc_mara.glb',
  'assets/npc_oswin.glb',
  'assets/npc_pip.glb',
  'assets/npc_halden.glb',
  'assets/npc_sable.glb',
  'assets/npc_wren.glb',
  'assets/npc_cob.glb',
  'assets/lamp.glb',
  'assets/banner.glb',
  'assets/terrace-detail.glb',
  'assets/house-detail.glb',
  'assets/textures/grass_albedo.webp',
  'assets/textures/grass_normal.webp',
  'assets/textures/grass_rough.webp',
  'assets/textures/cobble_albedo.webp',
  'assets/textures/cobble_normal.webp',
  'assets/textures/cobble_rough.webp',
  'assets/textures/plaza_floor_albedo.webp',
  'assets/textures/plaza_floor_normal.webp',
  'assets/textures/plaza_floor_rough.webp',
  'assets/textures/plaza_floor_v2_albedo.webp',
  'assets/textures/plaza_floor_v2_normal.webp',
  'assets/textures/plaza_floor_v2_rough.webp',
  // Round 129: the third-generation weathered flagstone family from the Kaggle
  // terrain job. The world tries these maps first and falls back to v2/v1.
  'assets/textures/terrain_v3_albedo.webp',
  'assets/textures/terrain_v3_normal.webp',
  'assets/textures/terrain_v3_rough.webp',
  'assets/textures/wood_albedo.webp',
  'assets/textures/wood_normal.webp',
  'assets/textures/wood_rough.webp',
  'assets/textures/brick_albedo.webp',
  'assets/textures/brick_normal.webp',
  'assets/textures/brick_rough.webp',
  'assets/textures/bark_albedo.webp',
  'assets/textures/bark_normal.webp',
  'assets/textures/bark_rough.webp',
  'assets/textures/stone_albedo.webp',
  'assets/textures/stone_normal.webp',
  'assets/textures/stone_rough.webp',
  'assets/textures/plaster_albedo.webp',
  'assets/textures/plaster_normal.webp',
  'assets/textures/plaster_rough.webp',
  'assets/textures/lamp_albedo.webp',
  'assets/textures/lamp_normal.webp',
  'assets/textures/lamp_rough.webp',
  'assets/textures/banner_albedo.webp',
  'assets/textures/banner_normal.webp',
  'assets/textures/banner_rough.webp',
  'assets/textures/roof_albedo.webp',
  'assets/textures/roof_normal.webp',
  'assets/textures/roof_rough.webp',
  'assets/textures/roof_shingle_albedo.webp',
  'assets/textures/roof_shingle_normal.webp',
  'assets/textures/roof_shingle_rough.webp',
  'assets/textures/leaf_albedo.webp',
  'assets/textures/leaf_normal.webp',
  'assets/textures/leaf_rough.webp',
  'assets/textures/cloth_albedo.webp',
  'assets/textures/cloth_normal.webp',
  'assets/textures/cloth_rough.webp',
  'assets/textures/felt_albedo.webp',
  'assets/textures/felt_normal.webp',
  'assets/textures/felt_rough.webp',
  'assets/textures/paper_albedo.webp',
  'assets/textures/paper_normal.webp',
  'assets/textures/paper_rough.webp',
  'assets/textures/rope_albedo.webp',
  'assets/textures/rope_normal.webp',
  'assets/textures/rope_rough.webp',
  'assets/textures/water_albedo.webp',
  'assets/textures/water_normal.webp',
  'assets/textures/water_rough.webp',
  'assets/textures/skin_albedo.webp',
  'assets/textures/skin_normal.webp',
  'assets/textures/skin_rough.webp',
  'assets/textures/hair_albedo.webp',
  'assets/textures/hair_normal.webp',
  'assets/textures/hair_rough.webp',
  // Round 111's bespoke ground bakes. These were added to assets.js and shipped
  // in the repository but missing from this list for a release, which is exactly
  // the kind of gap that leaves the deployed preview silently flat (the load
  // fails, the family reports 'flat', and the game still plays). The guard test
  // in tests/manifest.test.mjs now derives the texture list from assets.js, so a
  // future family cannot repeat it.
  'assets/textures/doormat_albedo.webp',
  'assets/textures/doormat_normal.webp',
  'assets/textures/doormat_rough.webp',
  'assets/textures/soil_albedo.webp',
  'assets/textures/soil_normal.webp',
  'assets/textures/soil_rough.webp',
  // The cast's boot leather, referenced by CAST_BOOT_TEXTURE_FILES since round
  // 82 but never listed here -- same gap, same guard.
  'assets/textures/leather_albedo.webp',
  'assets/textures/leather_normal.webp',
  'assets/textures/leather_rough.webp',
  'vendor/three.module.min.js',
  'vendor/THREE-LICENSE.txt'
];

/** Directories and files that are not needed to play. */
export const OMITTED_PREFIXES = [
  'tests/', 'scripts/', 'artifacts/', 'node_modules/', '.git/'
];

export function buildManifest() {
  return {
    name: 'Amazing Adventure',
    version: VERSION,
    build: BUILD_NAME,
    channel: RELEASE_CHANNEL,
    entryPoint: ENTRY_POINT,
    serveRoot: '.',
    buildStep: null,
    requiredFiles: REQUIRED_FILES,
    omittedPrefixes: OMITTED_PREFIXES,
    controls: {
      desktop: helpSummary(),
      touch: touchHelpLines().join(' · ')
    },
    notes: [
      'Static files only. Serve the repository root over HTTP; ES modules need a directory index.',
      'No runtime dependency on node_modules and no network requests to third-party origins.',
      'Three.js r160 is vendored under vendor/ (MIT).'
    ]
  };
}

/**
 * Checks a manifest against a set of available paths.
 * Returns { ok, missing } so a release step can fail loudly rather than serving
 * a preview that 404s on a source file.
 */
export function verifyManifest(manifest, availablePaths) {
  const available = new Set(availablePaths);
  const missing = manifest.requiredFiles.filter((file) => !available.has(file));
  return { ok: missing.length === 0, missing };
}
