import * as THREE from 'three';
import { buildWorld, applyPhase, KEY_SPOT, KEY_PICKUP_RANGE, floorHeightAt, surfaceHeightAt, TERRACE, STEP_HEIGHT, BENCH } from './world.js';
import { surfaceAt } from './ground.js';
import { Player } from './player.js';
import { createNPCs, updateNPCs, setNPCRoutine, upgradeNPCs, upgradeCastCloth, upgradeCastSkin, upgradeCastAccent, upgradeCastBoot, upgradeCastPaper, upgradeCastSteel, upgradeCastWood, animateCast, TALK_RANGE } from './npcs.js';
import { welcome } from './onboard.js';
import {
  createInitialState,
  createSaveStore,
  questStatus,
  coins,
  pickUpKey,
  recoverLedger,
  watchLanterns,
  hasItem,
  nightLightUnlocked,
  wicksAtDawn,
  trimWicks,
  tallyUnlocked,
  walkTally,
  journalEntries,
  inventoryItems,
  questCounts,
  getFlag
} from './state.js';
// The journal's Fourth Map counter, pure so the HUD and the screen reader both
// append the same sentence to the same entry.
import { appendMapsProgress } from './mapjournal.js';
import { appendWicksNight } from './wicksnight.js';
import { startConversation, applyChoice, JOB_BOARD_SPEAKER } from './dialogue.js';
import { reputationView, npcTier } from './factions.js';
import { classifyChoiceResult } from './choicerefusal.js';
import {
  GATE, isGateOpen, gateHint, areaAt, NOTICE_BOARD, LEDGER_SPOT, JOB_BOARD,
  LANE, LANE_LIGHTING_POST, laneLightingStatus, laneLightingHint, laneLanternsShouldGlow,
  laneLanternsAtDawn, lightLaneLanterns, WICKS_SPOT, wicksActive, wicksHint
} from './areas.js';
import {
  chooseAmbientPair,
  buildExchange,
  canOverhear,
  noteExchange,
  AMBIENT_CHANCE
} from './ambient.js';
// Round 253: the canopy's eave drip ticks, from the pure module.
import { eaveDripEvents, eaveDripVoices, eaveDripGain, DRIP_SOUND_MAX_WINDOW } from './eavedripsound.js';
import { phaseAt, clockLabel, wrapClock, nextPhaseStart, nightFraction } from './daynight.js';
import { loadGlb } from './glb.js';
import { createAdaptiveResolution, MIN_RATIO } from './perf.js';
import { createQualityTier, QUALITY_LOW, QUALITY_FULL } from './quality.js';
import { applyAtmosphere, atmosphereAt } from './atmosphere.js';
import { sunAt } from './sunpath.js';
import { moonAt } from './moonpath.js';
import {
  configureRenderer, applyPhaseLook, buildEnvironmentMap, ambientRoomFor, shadowSettings
} from './graphics.js';
import { createRecovery, shouldPanicShed } from './resilience.js';
import { createSoundscape, readPreference, createStepClock, STEP_MIN_SPEED, footstepSurface as surfaceEntry } from './audio.js';
import { crowdMurmurGain, murmurPhaseGain } from './crowd-murmur.js';
import { fountainWaterGain, fountainWaterPhaseGain, FOUNTAIN_MAX_GAIN, FOUNTAIN_MAX_HEAR_DISTANCE } from './fountain-water.js';
import { murmurOcclusion } from './occlusion.js';
// Round 247: the rain bed's pure gain rule, for the api.audio debug hook too.
import { rainBedGain, rainCoverFactor } from './rainbed.js';
// Round 250: the HUD clock pill's weather slot, from the same schedule as the rain.
import { weatherHUDText, weatherHUDVisible } from './hudweather.js';
// Round 248: the wet-step shift, for the api.audio debug hook.
import { wetFootstep } from './wetstep.js';
import { surfaceWetness } from './wetness.js';
import { groundWetness } from './raincover.js';
import { createNpcStepState, collectNpcSteps, NPC_STEP_STRIDE, NPC_STEP_MIN_SPEED } from './npc-footsteps.js';
import { stepPan } from './step-pan.js';
import {
  lanternPools, lanternPoolStrength, lanternPoolShimmer, lanternPoolLit,
  lanternPoolAmount, lanternPoolEnabled,
  LANTERN_POOL_MAX_OPACITY, LANTERN_POOL_SHIMMER_DEPTH
} from './lanternpool.js';
import { WALK_SPEED_EXPORT } from './player.js';
import { STEP_REFERENCE } from './step-variety.js';
import { buildEpilogue, storyComplete, storyProgress } from './epilogue.js';
import { describeState, questChanges, coinAnnouncement, interactableAnnouncement, areaAnnouncement } from './announce.js';
import { timeSentence } from './timeannounce.js';
import { stateChanges, flagChanges } from './statechanges.js';
// The single wording source for the favours the pack holds and what changed when
// one flips, so the panel and the live region say the same thing.
import { PERK_ORDER, PERKS, perkItems, perkName, owedPerks, perkChanges } from './perks.js';
import { choreAnnouncement } from './choreannounce.js';
import { phaseAnnouncement } from './phaseannounce.js';
import { gateAnnouncement, noticeAnnouncement, restAnnouncement } from './interactannounce.js';
import {
  restoredAnnouncement,
  saveAnnouncement,
  adaptiveAnnouncement,
  ledgerAnnouncement
} from './statusannounce.js';
import { pickupToastPair } from './pickupannounce.js';
import { screenAnnouncement } from './screenannounce.js';
import { RESTART_TOAST, RESTART_SPOKEN, RESTART_WORLD, hasProgress, restartOffer } from './restart.js';
import { ambientAnnouncementBatch } from './ambientannounce.js';
import { canAmbientCue, AMBIENT_CUE, AMBIENT_CUE_GAIN, AMBIENT_CUE_RANGE } from './ambientcue.js';
import { laneCarries, CARRIES_LINE, CARRIES_RANGE, LANE_CARRIES_SPOTS } from './lanecarries.js';
// Round 244: the pure "a conversation is running and close enough to notice"
// decision. The overheard panel only shows inside earshot; this marker mesh is
// the same rule on screen, so a player who has not walked over yet knows the
// exchange exists.
import { ambientAudible, exchangeSpeakers, speakerDistance, EARSHOT_RANGE as AMBIENT_EARSHOT } from './ambientplay.js';
import { orderInteractables, interactPriority, ONE_SHOT_KINDS } from './interactorder.js';
import {
  LANE_HELP_SPOTS, LANE_HELP_ITEM, laneHelpSpot, laneHelpAt, laneHelpDone,
  canLendHand, lendHand, spendLaneFavour, laneHelpHint, laneHelpPoint
} from './lanehelp.js';
import { canVouchForYou, vouchReached, wrenVouchesForYou, LANE_VOUCH_REWARD, LANE_VOUCH_FLAG } from './lanevouch.js';
import {
  BUNTING_REPAIR_ITEM, BUNTING_REPAIR_FLAG, BUNTING_REPAIR_LINE,
  buntingRepairPoint, buntingRepairAt, buntingRepairDone,
  canHitchRope, hitchRope, buntingRepairHint
} from './buntingrepair.js';
import { controlAnnouncement } from './controlannounce.js';
import { dialogueAnnouncement } from './dialogueannounce.js';
import { helpForMode, dialogueKeyLine, restLabel } from './helptext.js';
import { nearbyTargets, routeHint, describeTarget, compassBearing } from './compass.js';
import { FOUNTAIN_LOOK, fountainHint, fountainLook } from './fountain.js';
import {
  FOUNTAIN_WISH_FLAG, FOUNTAIN_WISH_COST, FOUNTAIN_WISH_LINE,
  FOUNTAIN_WISH_ALREADY_LINE, FOUNTAIN_WISH_BROKE_LINE,
  fountainWishDone, canTossCoin, tossCoin, fountainWishHint
} from './fountainwish.js';
import { TERRACE_LOOK, terraceHint, terraceLook } from './terracerail.js';
import { buildGrid, findPath, pathLength, BOUNDS } from './pathfind.js';
import { canSteer } from './guidedsteer.js';
import { frameMode } from './loopfreeze.js';
import {
  stickVector, knobOffset, lookDelta, clampPitch, wantsTouchControls,
  interactLabel, STICK_RADIUS
} from './touch.js';
import { onTerrace } from './terrain.js';
import { visitTerrace, seenTerrace } from './terrace.js';
import { mapReadingAt, recordMapReading, drawnCount, missingReadings, nextReadingHint, mapHintShown, offerMapHint } from './fourthmap.js';
import { walkLanewake } from './lanewake.js';
import { checkPorterround } from './porterround.js';
import { CLUE_FLAG, recoverViaDeduction } from './ledgerclues.js';
// The sentence that says what to do next: the tracker's fallback line and the
// answer to a use key pressed with nothing in reach. Pure, so the live DOM and
// the spoken live region always read the same words.
import { stepObjective, objectiveLine, useMissed } from './objective.js';
import { interactionHint, travelStartLine } from './controlwording.js';
import { VERSION, BUILD_NAME, RELEASE_CHANNEL, ENTRY_POINT } from './version.js';
import { buildManifest } from './manifest.js';

// --- DOM ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const container = $('game');
const overlay = $('overlay');
const overlayControlsDesktop = $('overlay-controls-desktop');
const overlayControlsTouch = $('overlay-controls-touch');
const playButton = $('play');
const soundToggle = $('sound-toggle');
const endingSection = $('ending-section');
const endingText = $('ending-text');
const endingOpen = $('ending-open');
const beginAgainButton = $('begin-again');
const endingBeginAgain = $('ending-begin-again');
const epilogueEl = $('epilogue');
const epilogueTitle = $('epilogue-title');
const epilogueOpening = $('epilogue-opening');
const epilogueBranches = $('epilogue-branches');
const epilogueSidework = $('epilogue-sidework');
const epilogueMementos = $('epilogue-mementos');
const epilogueClosers = $('epilogue-closers');
const epilogueClosing = $('epilogue-closing');
const epilogueClose = $('epilogue-close');
const srLive = $('sr-live');
const compassInput = $('compass-input');
const compassResults = $('compass-results');
const compassList = $('compass-list');
const touchDescribe = $('touch-describe');
const touchNearby = $('touch-nearby');
const touchTravel = $('touch-travel');
const compassOptions = $('compass-options');
const srAlert = $('sr-alert');

// --- Guided travel ---------------------------------------------------------
// Walking the player to a place, not just telling them where it is. The route is a
// real A* path around the world's colliders, and it is driven through the same
// movement and collision code a keyboard uses, so a guided walk cannot end up
// inside a wall that manual walking would have stopped at.
let guided = null;

/** Rebuild the navigation grid from the live collider list, gate included. */
function navigationGrid() {
  return buildGrid(player.colliders, { cell: 0.5 });
}

/**
 * Start walking to a named place. Returns a spoken summary, or a refusal. A refusal
 * matters: telling a blind player "cannot get there" is better than walking them
 * into a gate and leaving them confused.
 */
function startGuidedTravel(query) {
  const wanted = String(query || '').trim().toLowerCase();
  if (!wanted) return null;
  const match = compassTargets().find((target) =>
    target.label.toLowerCase().includes(wanted) || target.id.includes(wanted));
  if (!match) {
    announce(`There is nothing called ${query} that I know of.`, { urgent: true });
    return null;
  }
  const grid = navigationGrid();
  const path = findPath(grid, { x: player.position.x, z: player.position.z }, { x: match.x, z: match.z });
  if (!path || path.length < 2) {
    announce(`${match.label[0].toUpperCase()}${match.label.slice(1)} cannot be reached from here.`, { urgent: true });
    return { target: match, path: null };
  }
  guided = { target: match, path, index: 1, grid };
  const length = pathLength(path);
  // Spoken distances are phrases, never numerals -- these are read aloud. The
  // stop instruction comes from the device: a phone stops by tapping Take me
  // again, not by pressing a G key it does not have.
  const device = touchState.active || touchEnabled() ? 'touch' : 'keyboard';
  announce(travelStartLine({ label: match.label, distance: length, device }), { urgent: true });
  return { target: match, path, length };
}

/** Stop guided travel wherever the player has got to. */
function stopGuidedTravel({ announceIt = true } = {}) {
  if (!guided) return false;
  const name = guided.target.label;
  guided = null;
  player.setMoveInput(0, 0);
  if (announceIt) announce(`Stopped. ${name[0].toUpperCase()}${name.slice(1)} is still where it was.`);
  return true;
}

/**
 * Advance guided travel by one frame. Steering is expressed as movement intent in
 * the player's own frame so the existing acceleration, collision and step-height
 * code does all the work.
 *
 * Guided travel used to steer through dialogue and freeze states and then lurch on
 * exit because writing player.yaw rotates the camera through syncCamera even while
 * player.frozen gates only movement velocity. Steering, not just movement, must
 * therefore pause whenever a conversation or the touch pause sheet owns the frame;
 * we return without mutating yaw or move input so the route and arrival logic stay
 * intact but the camera holds still until the frame is steerable again.
 */
function updateGuidedTravel() {
  if (!guided) return;
  if (!canSteer(guided, player.frozen, !dialogueEl.hidden, !touchPause.hidden)) return;
  const path = guided.path;
  // Skip waypoints already reached, so a path with dense corners does not stall.
  while (guided.index < path.length) {
    const waypoint = path[guided.index];
    const dx = waypoint.x - player.position.x;
    const dz = waypoint.z - player.position.z;
    if (Math.hypot(dx, dz) > 0.55) break;
    guided.index += 1;
  }
  if (guided.index >= path.length) {
    const name = guided.target.label;
    guided = null;
    player.setMoveInput(0, 0);
    announce(`You have arrived at ${name}.`, { urgent: true });
    cue('quest');
    return;
  }
  const waypoint = path[guided.index];
  // Turn to face the waypoint, then walk forward. Setting yaw keeps the camera,
  // and therefore the player's own sense of direction, consistent with travel.
  player.yaw = Math.atan2(-(waypoint.x - player.position.x), -(waypoint.z - player.position.z));
  player.setMoveInput(1, 0);
}

// --- The spoken compass ----------------------------------------------------
// The world's walkable places, as coordinates. Built fresh on each use so an NPC
// is reported where they actually are at this hour, not where they spawned.
function compassTargets() {
  const targets = [
    { id: 'fountain', label: 'the fountain', x: 0, z: 0 },
    { id: 'gate', label: 'the north gate', x: GATE.x, z: GATE.z },
    { id: 'bench', label: 'the bench', x: BENCH.x, z: BENCH.z },
    { id: 'ledger', label: 'the ledger spot', x: LEDGER_SPOT.x, z: LEDGER_SPOT.z },
    { id: 'jobboard', label: 'the job board', x: JOB_BOARD.x, z: JOB_BOARD.z },
    { id: 'noticeboard', label: 'the notice board', x: NOTICE_BOARD.x, z: NOTICE_BOARD.z },
    { id: 'key', label: 'the place the key was lost', x: KEY_SPOT.x, z: KEY_SPOT.z },
    // The two phase-gated chore hotspots. Neither is a landmark a player can
    // stumble onto by sight alone, and a blind player needs the compass to be
    // able to name them. The lamp post always exists (its interactable answers
    // at any hour); the wick spot is only listed while the wick round is open,
    // because before that there is no chore at that lamp to walk to.
    { id: 'lamppost', label: 'the lane lamp post', x: LANE_LIGHTING_POST.x, z: LANE_LIGHTING_POST.z },
    // The north terrace is the one landmark Sable's map errand sends the player
    // to ("Watch the plaza from the north terrace") and the one spot where the
    // whole ring of lamps is visible, yet it has no interactable or NPC to
    // stumble onto. Its point is the gallery's own centre, derived from the
    // TERRACE box so it cannot drift off the slab; the parapet colliders sit on
    // the box edges and the ramp meets the lip south of this point, so a route
    // there climbs the ramp naturally through the pathfinder's step-height rule.
    { id: 'terrace', label: 'the north terrace', x: (TERRACE.minX + TERRACE.maxX) / 2, z: (TERRACE.minZ + TERRACE.maxZ) / 2 }
  ];
  if (wicksActive(state)) {
    targets.push({ id: 'wicks', label: 'the plaza wick lamp', x: WICKS_SPOT.x, z: WICKS_SPOT.z });
  }
  for (const npc of npcs) {
    targets.push({
      id: npc.id,
      label: npc.name,
      x: npc.group.position.x,
      z: npc.group.position.z
    });
  }
  return targets;
}

/** Where the player is and which way they face, as the compass needs it. */
function compassOrigin() {
  return { from: { x: player.position.x, z: player.position.z }, yaw: player.yaw };
}

/** Speak the nearest things worth walking to. */
function announceNearby(count = 4) {
  const { from, yaw } = compassOrigin();
  const list = nearbyTargets(yaw, from, compassTargets(), count);
  if (!list.length) {
    announce('Nothing marked is close by.');
    return [];
  }
  announce(list.map((entry) => entry.phrase).join(' '));
  return list;
}

/** Speak the way to one named thing, which is what a stuck player actually needs. */
function announceRouteTo(query) {
  const { from, yaw } = compassOrigin();
  const wanted = String(query || '').trim().toLowerCase();
  if (!wanted) return null;
  const match = compassTargets().find((target) =>
    target.label.toLowerCase().includes(wanted) || target.id.includes(wanted));
  if (!match) {
    announce(`There is nothing called ${query} that I know of.`, { urgent: true });
    return null;
  }
  announce(routeHint(yaw, from, match) || `${match.label} is right where you are.`, { urgent: true });
  return match;
}

// --- Screen-reader announcements -----------------------------------------
// The game is first-person and drawn to a canvas, so nearly everything it
// communicates is invisible to assistive technology. These helpers put the same
// facts into live regions. `polite` for ordinary progress, `assertive` for things
// the player must not miss.
let lastAnnouncedArea = null;
let lastAnnouncedInteractable = null;

// Quiet announcements are queued rather than set immediately. Setting the region
// directly meant a "quest complete" could be replaced a frame later by a passing
// "you can talk to Mara", and the player would never hear the thing that mattered.
const politeQueue = [];
let politeBusy = false;

function announce(text, { urgent = false } = {}) {
  if (!text) return;
  if (urgent) {
    // Urgent beats the queue: clearing and re-setting lets a repeated message
    // re-announce instead of being treated as unchanged text.
    srAlert.textContent = '';
    requestAnimationFrame(() => { srAlert.textContent = text; });
    return;
  }
  // Do not queue the same sentence twice: a player who walks back and forth past
  // the same bench should not hear it repeated every time.
  if (politeQueue[politeQueue.length - 1] !== text) politeQueue.push(text);
  if (!politeBusy) drainPoliteQueue();
}

function drainPoliteQueue() {
  const next = politeQueue.shift();
  if (next === undefined) { politeBusy = false; return; }
  politeBusy = true;
  srLive.textContent = '';
  requestAnimationFrame(() => {
    srLive.textContent = next;
    // Give the reader time to speak it before the next one replaces it.
    setTimeout(drainPoliteQueue, 1200);
  });
}

function announceArea(areaId) {
  if (areaId === lastAnnouncedArea) return;
  lastAnnouncedArea = areaId;
  // Round 266: the lane's entry line names an open end when the player
  // steps into the lane there (the gate approach is the usual case).
  announce(areaAnnouncement(state, areaId, player.position));
}

function announceInteractable(interactable) {
  const label = interactable ? interactable.label : null;
  if (label === lastAnnouncedInteractable) return;
  lastAnnouncedInteractable = label;
  if (label) announce(interactableAnnouncement(interactable));
}

// Quest, coin, item and standing changes are announced by diffing the state
// around a mutating action, because those are the only places progression
// actually happens. Item and standing wording comes from statechanges.js, the
// same module the describe key uses, so the two can never disagree.
function withAnnouncements(mutate) {
  const before = snapshotForAnnouncements();
  const result = mutate();
  const after = snapshotForAnnouncements();
  for (const change of questChanges(before, after)) {
    announce(change.text, { urgent: change.kind === 'done' });
  }
  const coins = coinAnnouncement(before, after);
  if (coins) announce(coins);
  for (const change of stateChanges(before, after)) announce(change.text);
  // World flags are progression too: a flag that flips true opens content (a
  // ledger, a night order, a map errand) and must speak at the moment it flips,
  // in the module's own words. This covers dues_paid, which collectToll sets
  // inside the dialogue choice that runs under withAnnouncements, with zero
  // extra call-site code.
  for (const change of flagChanges(before.flags, after.flags)) {
    announce(change.text, { urgent: change.kind === 'gain' });
  }
  // A favour is progression too, so a granted or spent perk is spoken at the
  // moment it flips, in the module's own words.
  for (const change of perkChanges(before, after)) {
    announce(change.text, { urgent: change.kind === 'gain' });
  }
  return result;
}

/** Just the parts of state announcements care about, copied so they cannot change under us. */
function snapshotForAnnouncements() {
  return {
    quests: { ...state.quests },
    flags: { ...state.flags },
    // Arrays and the reputation table are copied the same way: a mutation that
    // replaces or edits them in place must not be visible to `before`.
    inventory: [...(Array.isArray(state.inventory) ? state.inventory : [])],
    reputation: { ...(state.reputation || {}) },
    // A favour change must be visible to the diff, so copy the perk table too.
    perks: { ...(state.perks || {}) }
  };
}
const continueButton = $('continue');
const saveNote = $('save-note');
const crosshair = $('crosshair');
const hint = $('hint');
const clockEl = $('clock');
const clockTime = $('clock-time');
const clockPhase = $('clock-phase');
const clockWeather = $('clock-weather');
const coinCount = $('coin-count');
const tracker = $('quest-tracker');
const questList = $('quest-list');
const panel = $('panel');
const inventoryList = $('inventory-list');
const favoursList = $('favours-list');
const journalList = $('journal-list');
const standingList = $('standing-list');
const overheardEl = $('overheard');
const overheardLines = $('overheard-lines');
const toastStack = $('toast-stack');
const dialogueEl = $('dialogue');
const dialogueName = $('dialogue-name');
const dialogueRole = $('dialogue-role');
const dialogueLine = $('dialogue-line');
const dialogueChoices = $('dialogue-choices');
const dialogueFoot = $('dialogue-foot');
const dialogueClose = $('dialogue-close');
const touchRoot = $('touch');
const stickZone = $('stick-zone');
const stickBase = $('stick-base');
const stickKnob = $('stick-knob');
const lookZone = $('look-zone');
const touchInteract = $('touch-interact');
const touchJournal = $('touch-journal');
const touchPauseButton = $('touch-pause-button');
const touchPause = $('touch-pause');
const touchResume = $('touch-resume');
const touchSave = $('touch-save');
const contextLostEl = $('context-lost');
const contextLostMessage = $('context-lost-message');
const contextLostReload = $('context-lost-reload');

// --- World, player, state -------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
// Three's WebGLProgram does `getProgramInfoLog(...).trim()` before it checks
// the link status, but a null log is legal: the spec allows it for a program
// with no diagnostics, WebGL hands it back for programs created while the
// context is lost, and for stale programs after a context restore. Without
// this shim the `.trim()` on null throws
// `TypeError: Cannot read properties of null (reading 'trim')` and kills the
// render loop for good: without it, a phone that dropped its context under
// memory pressure showed the recovery sheet and then never recovered, even
// after the browser handed the context back. Return '' for null
// unconditionally: a program with no log is indistinguishable from one whose
// log is empty, and three treats an empty log as "nothing to print".
const gl = renderer.getContext();
const rawProgramInfoLog = gl.getProgramInfoLog.bind(gl);
gl.getProgramInfoLog = (program) => {
  const log = rawProgramInfoLog(program);
  return log === null ? '' : log;
};
const rawShaderInfoLog = gl.getShaderInfoLog.bind(gl);
gl.getShaderInfoLog = (shader) => {
  const log = rawShaderInfoLog(shader);
  return log === null ? '' : log;
};
const basePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(basePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);

// Resolution scales down automatically when frames are slow. That is what keeps
// the game playable on weak hardware, where it is fill-rate bound rather than
// draw-call bound (measured: shadows and materials barely matter, pixel count
// matters a lot). The setting is remembered so a choice sticks.
const RESOLUTION_KEY = 'amazing-adventure:resolution';
const resolution = createAdaptiveResolution({ start: basePixelRatio });
let adaptiveResolution = localStorage.getItem(RESOLUTION_KEY) !== 'fixed';
function applyResolution(ratio) {
  const next = Number(ratio.toFixed(2));
  if (renderer.getPixelRatio() === next) return;
  renderer.setPixelRatio(next);
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.body.dataset.pixelRatio = String(next);
}
applyResolution(resolution.ratio);
document.body.dataset.pixelRatio = String(resolution.ratio);
// Quality is the second lever, used only once resolution has reached its floor
// and frames are still badly slow. Measured on a Pixel 7 profile: resolution
// dominates (2.5 -> 10.5 fps from ratio 2 to 0.5), shadows and point lights are
// worth ~1.4x and ~1.3x on top. The choice is remembered like resolution's.
const QUALITY_KEY = 'amazing-adventure:quality';
const savedQuality = localStorage.getItem(QUALITY_KEY);
const quality = createQualityTier({ start: savedQuality === QUALITY_LOW ? QUALITY_LOW : QUALITY_FULL });
let adaptiveQuality = savedQuality !== 'fixed';
function applyQuality(tier) {
  if (environment.quality === tier) return;
  environment.setQuality(tier);
  document.body.dataset.quality = tier;
}
document.body.dataset.quality = quality.tier;

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Film tone curve, explicit sRGB output and a per-phase exposure. Without this
// the scene renders linear-to-canvas: highlights clip to flat white and night
// is unreadably dark. See src/graphics.js for the reasoning and the tables.
configureRenderer(renderer, THREE);
// The canvas is where play happens and where focus returns after a conversation
// closes, so it has to be able to hold focus. It is not in the tab order (a keyboard
// user reaches the game through the Play button) but programmatic focus needs it
// to be focusable at all.
renderer.domElement.tabIndex = -1;
container.appendChild(renderer.domElement);

// --- Sound ---------------------------------------------------------------
// Synthesised, so there is nothing to download. Browsers refuse to start audio
// without a gesture, so start() is called from the play/tap handlers below.
const stepClock = createStepClock({ stride: STEP_REFERENCE.stride, minSpeed: STEP_MIN_SPEED });
const sound = createSoundscape({
  AudioContextClass: window.AudioContext || window.webkitAudioContext,
  preference: readPreference((key) => localStorage.getItem(key)),
  persist: (key, value) => localStorage.setItem(key, value)
});
function cue(name) {
  // Never let a sound problem surface as a game error, but do report whether a
  // cue actually played so tests are not left asserting on nothing.
  try { return sound.play(name); } catch { return false; }
}

// The cue table is quiet on purpose; the ambient exchange is even quieter, so it
// passes a fixed gain down rather than borrowing the table's louder default.
function cueWithGain(name, gain) {
  try {
    // sound.play uses the cue's own gain, so a scaled call needs its own path:
    // this is a thin overlay that fades the cue's envelope to the requested
    // level. When audio is off or unstarted it is a no-op, like cue().
    return sound.playScaled?.(name, gain) ?? sound.play(name);
  } catch { return false; }
}
function syncSoundToggle() {
  const muted = !sound.enabled;
  soundToggle.textContent = muted ? '♪̸' : '♪';
  soundToggle.classList.toggle('muted', muted);
  soundToggle.setAttribute('aria-pressed', String(!muted));
  soundToggle.title = muted ? 'Sound off (M)' : 'Sound on (M)';
}
syncSoundToggle();
soundToggle.addEventListener('click', (event) => {
  event.stopPropagation();
  // The first press is also a valid gesture to open the audio context.
  sound.start();
  sound.toggle();
  syncSoundToggle();
  announce(controlAnnouncement('sound', { on: sound.enabled }), { urgent: false });
  if (sound.enabled) cue('choose');
});

// --- Graphics context loss -----------------------------------------------
// Phones drop the WebGL context when the tab is backgrounded under memory
// pressure or the GPU process restarts. Three.js cannot recover on its own, so
// without this the canvas stays blank forever with no explanation.
const recovery = createRecovery();
let contextWatchdog = 0;

function showContextLost(show) {
  contextLostEl.hidden = !show;
  if (show && recovery.message()) contextLostMessage.textContent = recovery.message();
}

renderer.domElement.addEventListener('webglcontextlost', (event) => {
  // Preventing the default is what lets the browser hand the context back.
  event.preventDefault();
  if (!recovery.begin('webglcontextlost')) return;
  showContextLost(true);
  // Saving here is deliberate: the save data is plain JSON and the player
  // should never lose progress to a renderer fault.
  saveGame();
  clearTimeout(contextWatchdog);
  contextWatchdog = setTimeout(() => {
    if (!recovery.lost) return;
    contextLostMessage.textContent =
      'The graphics context could not be restored. Reload to carry on where you left off.';
  }, recovery.timeoutMs);
});

renderer.domElement.addEventListener('webglcontextrestored', () => {
  clearTimeout(contextWatchdog);
  recovery.restored();
  showContextLost(false);
  toastAndSpeak('Restored.', restoredAnnouncement());
});

// A reload is the only guaranteed way back once the context is gone, and the
// save made at the moment of loss is what makes that safe.
contextLostReload.addEventListener('click', () => {
  window.location.reload();
});

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 200);
const world = buildWorld(renderer);
const { scene, colliders, environment } = world;

// Procedural image-based lighting. A gradient room built from the current sky
// and ground colours is prefiltered into a PMREM and set as scene.environment,
// so every standard material picks up real ambient specular and a directional
// ambient tint. The sky colour is what the ambient light should agree with, so
// the map follows the phase.
//
// The build is deliberately NOT done on the phase-change path. PMREM prefiltering
// is real GPU work - on a weak phone it is tens of milliseconds, and on a
// software rasteriser far worse - and paying it synchronously in the frame that
// also repaints the sky is how a lighting upgrade becomes a stutter at every
// dusk. Instead the phase change records which map is wanted and the work is
// scheduled for the next idle moment; the scene renders immediately with the
// hemisphere light and picks the map up a frame or two later. Maps are cached
// per phase, so a full day/night cycle builds at most three and every later
// cycle reuses them.
const envMaps = new Map();
let pendingEnvPhase = null;
let envMapScheduled = false;
let envMapsBuilt = 0;
let resolveEnvMapReady;
const envMapReady = new Promise((resolve) => { resolveEnvMapReady = resolve; });

function environmentRoom(phaseId) {
  const look = environment.phaseLook?.(phaseId);
  if (!look) return null;
  return ambientRoomFor(look.zenith ?? look.sky, look.sky, look.hemiGround ?? 0x5d5340);
}

function buildPendingEnvironmentMap() {
  envMapScheduled = false;
  const phaseId = pendingEnvPhase;
  if (!phaseId) return null;
  pendingEnvPhase = null;
  let texture = envMaps.get(phaseId) || null;
  if (!texture) {
    const room = environmentRoom(phaseId);
    if (!room) return null;
    texture = buildEnvironmentMap(renderer, THREE, room);
    // A failed build is not cached: a later phase change on a recovered context
    // should be allowed to try again rather than be stuck without ambient.
    if (!texture) return null;
    envMaps.set(phaseId, texture);
    envMapsBuilt += 1;
  }
  // The current phase may have moved on while the build was queued; in that
  // case the lighting still wants the phase we just built for, so only swap in
  // the map when it matches what the sky is showing now.
  if (currentPhase === phaseId) {
    scene.environment = texture;
    applyPhaseLook(renderer, scene, phaseId);
  }
  resolveEnvMapReady?.(envMapsBuilt);
  return texture;
}

/** Queues the current phase's map for the next idle slot, at most once. */
function scheduleEnvironmentMap(phaseId) {
  pendingEnvPhase = phaseId;
  if (envMapScheduled) return;
  envMapScheduled = true;
  // requestIdleCallback is not available everywhere; a zero-delay timeout does
  // the same job of getting off the phase-change frame.
  //
  // The deadline is not optional. A plain requestIdleCallback waits for the
  // browser to report an idle period, and the continuous requestAnimationFrame
  // loop means that never happens: measured on this build, a bare callback was
  // still unfulfilled after 8 s and the environment map was never built in
  // play, so every metal, glass and water surface went unreflected. A 1 s
  // deadline guarantees the build a slot without pulling PMREM work into the
  // frame that repaints the sky.
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 0));
  idle(() => buildPendingEnvironmentMap(), { timeout: 1000 });
}

// The idle queue alone is not enough for the opening seconds of play: even a
// deadline can land a second in, and the first view of the plaza is the one a
// player judges. So once the first frame has been rendered -- the shaders are
// compiled and the cost of one more task is no longer on the critical path --
// the current phase's map is built on a zero-delay timeout if it is still
// missing. Both paths funnel through buildPendingEnvironmentMap, which caches
// per phase and clears pendingEnvPhase, so whichever runs first wins and the
// other is a no-op; nothing can build twice.
let firstFrameRendered = false;
function ensureFirstEnvironmentMap() {
  if (envMapsBuilt > 0) return;
  if (!pendingEnvPhase) pendingEnvPhase = currentPhase;
  setTimeout(() => {
    if (envMapsBuilt === 0) buildPendingEnvironmentMap();
  }, 0);
}
const npcs = createNPCs(scene);
const npcStepState = createNpcStepState(npcs.map((n) => n.id));
// Round 163: the stereo placement of recent villager steps, for the browser
// checks. Same ring-and-counter shape as the soundscape's stepLog: the counter
// never resets so a check can tell "nothing stepped" from "log was cleared".
const NPC_PAN_LOG_CAP = 32;
const npcPanLog = [];
let npcPanCount = 0;
function noteNpcPan(id, x, z, pan) {
  npcPanCount += 1;
  npcPanLog.push(Object.freeze({
    id: typeof id === 'string' ? id : String(id),
    x: Number.isFinite(Number(x)) ? Number(x) : 0,
    z: Number.isFinite(Number(z)) ? Number(z) : 0,
    pan: Number.isFinite(pan) ? pan : 0
  }));
  if (npcPanLog.length > NPC_PAN_LOG_CAP) npcPanLog.shift();
}
// Upgrade the cast from procedural figures to the modelled rigs in the
// background, the same way the plaza props upgrade. Resolves to a count, so
// tests can tell the truth about which mode actually rendered.
//
// Round 67: the modelled coats are dressed with the neutral cloth maps right
// after the rigs swap in. It is chained onto `castReady` (not awaited earlier)
// because the cloth pass needs the modelled meshes to exist, and because
// awaiting `castReady` is already the documented settle point for tests and
// evidence scripts -- so a dress result is visible exactly where a caller
// expects the cast to be final. A failed cloth download leaves the coats flat
// painted, which is the same coat colour the cast shipped with before. Round 76
// chains the skin and hair pass after it on the same promise, for the same
// reason: a caller that awaited `castReady` sees the fully dressed cast.
const castReady = upgradeNPCs(npcs, { THREE, loadGlb })
  .then((summary) => {
    // Round 76: the faces and hair are dressed after the coats. The three passes
    // are independent downloads, but they are sequenced through one promise so
    // `await castReady` remains the single settle point tests and evidence rely
    // on. A failure in any one leaves that family flat and the others dressed.
    return upgradeCastCloth(npcs, { THREE })
      .then((cloth) => Object.assign(summary, { cloth }))
      .catch((error) => Object.assign(summary, { cloth: { dressed: 0, reason: String(error) } }))
      .then(() => upgradeCastSkin(npcs, { THREE }))
      .then((skin) => Object.assign(summary, { skin }))
      .catch((error) => Object.assign(summary, { skin: { dressed: 0, reason: String(error) } }))
      .then(() => upgradeCastAccent(npcs, { THREE }))
      .then((accent) => Object.assign(summary, { accent }))
      .catch((error) => Object.assign(summary, { accent: { dressed: 0, reason: String(error) } }))
      // Round 82: boots last, for the same settle-point reason.
      .then(() => upgradeCastBoot(npcs, { THREE }))
      .then((boot) => Object.assign(summary, { boot }))
      .catch((error) => Object.assign(summary, { boot: { dressed: 0, reason: String(error) } }))
      // Round 84: the cast's paper props (Oswin's apron, Wren's ledger pages),
      // after boots on the same chain so `await castReady` still sees the
      // fully dressed cast.
      .then(() => upgradeCastPaper(npcs, { THREE }))
      .then((paper) => Object.assign(summary, { paper }))
      .catch((error) => Object.assign(summary, { paper: { dressed: 0, reason: String(error) } }))
      // Round 110: the cast's armour (halden's helmet, nasal, pauldrons and
      // spear tip) picks up the lamp metal normal + roughness maps.
      .then(() => upgradeCastSteel(npcs, { THREE }))
      .then((steel) => Object.assign(summary, { steel }))
      .catch((error) => Object.assign(summary, { steel: { dressed: 0, reason: String(error) } }))
      // Round 111: the cast's carried timber (mara's pole, pip's hoop, halden's
      // spear shaft, wren's ledger board) picks up the crate plank maps.
      .then(() => upgradeCastWood(npcs, { THREE }))
      .then((wood) => Object.assign(summary, { wood }))
      .catch((error) => Object.assign(summary, { wood: { dressed: 0, reason: String(error) } }));
  })
  .catch((error) => {
    return { loaded: 0, total: npcs.length, mode: 'boxes', reason: String(error) };
  });

// Start the optional asset upgrade in the background. It is deliberately not
// awaited: the plaza is fully playable with the procedural stand-ins, and making
// the first frame wait on a network round trip would cost more than the upgrade
// is worth. `assetsReady` exists so tests can await the settle point instead of
// sleeping and hoping.
const assetsReady = environment.loadAssets().catch((error) => {
  // loadAssets is written not to reject; if it ever does, record it rather than
  // letting an unhandled rejection surface as a console error in the browser.
  return { fountain: 'stand-in', plazaFloor: 'flat', terrace: 'flat', fountainDetail: String(error) };
});

const saves = createSaveStore();
let state = createInitialState();
let started = false;

// --- Clock ---------------------------------------------------------------
let clockSeconds = 8; // start a little into the day
let currentPhase = null;

function syncPhase(force = false) {
  const phase = phaseAt(clockSeconds);
  if (phase.id === currentPhase && !force) return;
  currentPhase = phase.id;
  // Dawn puts the lane lanterns out: the round is walked again each night, so a
  // previous night's help cannot light tonight's lane for free. The wick
  // round's act is dusk-scoped the same way, so dawn clears its walk.
  const dawn = laneLanternsAtDawn(state, phase.id);
  const wicksDawn = wicksAtDawn(state, phase.id);
  // The plaza lamps' trim glow is derived from the state and the phase, so it is
  // settled before the phase is painted: a saved trim lights the square on boot,
  // dawn puts it back to the phase's own brightness, and the phase change carries
  // the right number into applyPhase()'s lamp loop.
  if (environment.setPlazaGlow) environment.setPlazaGlow(state, phase.id);
  applyPhase(environment, phase.id, laneLanternsShouldGlow(state, phase.id));
  // Exposure follows the same phase as the sky and sun, so the tone curve can
  // never disagree with the lighting it is exposing. The environment map is
  // queued rather than built here: see scheduleEnvironmentMap above.
  applyPhaseLook(renderer, scene, phase.id);
  scheduleEnvironmentMap(phase.id);
  // Install the curve value for this instant as well: applyPhase() wrote the
  // phase constant, and a harness that jumps the clock then reads the fog in
  // the same tick should see the blended value, not the constant. The same
  // value also tints the ridge, so the skyline tracks the fog rather than
  // stepping at a phase boundary; applyPhase() above still installed the
  // per-phase baseline first for a single forced phase.
  const skyCurve = applyAtmosphere(environment, clockSeconds);
  if (environment.paintHorizon) environment.paintHorizon(skyCurve);
  // Round 132: the visible disc, key light and contact shadows now ride the
  // same curve as the fog. A forced clock reads the curve in this tick.
  if (environment.applySunCurve) environment.applySunCurve(sunAt(clockSeconds), environment.quality);
  // Round 133: the moon disc and the moonlight key share one continuous path,
  // so a forced clock reads both in this tick and they can never drift apart.
  // Round 136: the disc opacity also blends across phase boundaries, so the
  // clock rides along for the exact boundary sample.
  if (environment.applyMoonCurve) environment.applyMoonCurve(moonAt(clockSeconds), environment.quality, clockSeconds);
  // Round 134: the star field blends across phase boundaries, so a forced
  // clock paints the blended opacity in this tick rather than the phase
  // anchor applyPhase() installed.
  if (environment.paintStars) environment.paintStars(clockSeconds);
  // Round 135: clouds and fireflies blend across phase boundaries too.
  if (environment.paintCloudsAt) environment.paintCloudsAt(clockSeconds);
  if (environment.paintFirefliesAt) environment.paintFirefliesAt(clockSeconds);
  // Round 122: the shower has a clock-shaped pulse, so painting from the exact
  // seconds (not just the phase) makes a forced clock show the right rain and a
  // tier flip re-derive it from the same number.
  if (environment.paintWeather) environment.paintWeather(clockSeconds);
  // Round 247: what the player can see falling, they can hear too.
  reportRain(clockSeconds);
  // Round 93: the lit windows need the clock, not just the phase, because a
  // bedtime falls inside a phase. syncPhase() is what a harness's setClock()
  // runs, so refining here makes a forced clock paint the right village at once
  // rather than waiting for the next frame.
  if (environment.updateWindows) environment.updateWindows(nightFraction(clockSeconds));
  if (environment.paintWindowSpill) environment.paintWindowSpill(environment.phase, nightFraction(clockSeconds));
  if (environment.paintWindowBleed) environment.paintWindowBleed(environment.phase, nightFraction(clockSeconds));
  if (environment.paintRoomGlow) environment.paintRoomGlow(environment.phase, nightFraction(clockSeconds));
  if (environment.paintWetStreak) environment.paintWetStreak(environment.phase, nightFraction(clockSeconds));
  if (environment.paintLampHalo) environment.paintLampHalo(environment.phase, nightFraction(clockSeconds));
  // Round 164: the lane lanterns throw warm pools on the lane floor, driven by
  // the same night ramp as the window spill; updateLaneDapple then breathes
  // each pool on its own seeded shimmer clock.
  if (environment.paintLaneDapple) environment.paintLaneDapple(environment.phase, nightFraction(clockSeconds));
  if (environment.updateLaneDapple) environment.updateLaneDapple(0);
  if (environment.paintMoonHalo) environment.paintMoonHalo(environment.phase, nightFraction(clockSeconds));
  setNPCRoutine(npcs, phase.id);
  clockPhase.textContent = phase.label;
  // The drone shifts root and level with the time of day.
  sound.setPhase(phase.id);
  if (started && phase.id === 'dusk') {
    const line = phaseAnnouncement('dusk', { laneLanternsShouldGlow: laneLanternsShouldGlow(state, phase.id) });
    toast(line);
    // The toast is the sighted player's only cue that the day has turned, and it
    // is never sent to the live region, so a blind player crosses the boundary
    // in silence. Speak the same sentence the toast shows.
    announce(line);
  } else if (started && (dawn.reset || wicksDawn.reset)) {
    const line = phaseAnnouncement('dawn', { dawnReset: dawn.reset, wicksReset: wicksDawn.reset });
    toast(line);
    announce(line);
  }
}

// --- Player --------------------------------------------------------------
const player = new Player(camera, colliders, {
  floorHeight: floorHeightAt,
  stepHeight: STEP_HEIGHT,
  onLock: () => {
    overlay.hidden = true;
    for (const el of [crosshair, hint, clockEl, tracker]) el.hidden = false;
    if (touchState.active) {
      // No pointer lock on a phone, so show the touch HUD instead of the
      // mouse crosshair and keyboard hint.
      crosshair.hidden = true;
      hint.hidden = true;
      touchRoot.hidden = false;
    }
    refreshHUD();
    refreshTouchInteract();
  },
  onUnlock: () => {
    crosshair.hidden = true;
    if (!dialogueEl.hidden) closeDialogue();
    overlay.hidden = false;
    playButton.textContent = started ? 'Click to resume' : 'Click to play';
    if (started) saveGame();
  }
});

// --- HUD -----------------------------------------------------------------
function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  toastStack.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// A toast fades in three seconds and is invisible to a screen reader. For the
// few status changes that are not quest or item diffs, speak the same sentence
// through the live region. The wording lives in statusannounce.js so the toast
// and the announcement cannot drift apart.
function toastAndSpeak(message, spoken) {
  toast(message);
  announce(spoken);
}

function syncGate() {
  const open = isGateOpen(state);
  environment.setGateOpen(open);
  return open;
}

function refreshHUD() {
  clockTime.textContent = clockLabel(clockSeconds);
  // Round 250: the pill names the live weather from the same schedule the
  // streaks, the sound and the describe key ride. The slot is hidden while the
  // sky is dry, so the pill stays as quiet as it always was on a clear day, and
  // inside the roofed lane it says where the rain is rather than pretending it
  // falls on the player's head.
  const hudWeather = weatherHUDText(clockSeconds, areaAt(player.position.x, player.position.z) || 'plaza', player.position);
  if (clockWeather) {
    clockWeather.textContent = hudWeather;
    clockWeather.hidden = !weatherHUDVisible(clockSeconds);
  }
  coinCount.textContent = String(coins(state));
  // The gate is derived from quest state, so every HUD refresh re-applies it.
  // setGateOpen is idempotent, which keeps this safe to call often.
  syncGate();

  const entries = appendWicksNight(appendMapsProgress(journalEntries(state), state), state, phaseAt(clockSeconds).id);
  const counts = questCounts(state);
  const device = touchState.active || touchEnabled() ? 'touch' : 'keyboard';
  if (entries.length === 0) {
    // The tracker used to say "No quests yet", which told the player what is NOT
    // happening and nothing about what to do. The objective module always has a
    // sentence: the invitation when no quest is open, or a claim that nothing is
    // owed once the spine is closed.
    questList.innerHTML = `<p class="empty">${escapeHtml(objectiveLine(state, { device }))}</p>`;
    tracker.hidden = !started;
  } else {
    const activeIds = entries.filter((entry) => !entry.done).map((entry) => entry.id);
    questList.innerHTML = entries
      .map((entry) => {
        // Each open quest carries the next move under its own prose, so several
        // threads can be open at once and every one of them still says what to do.
        // The id comes from the journal entry, so a malformed save cannot make us
        // name a step that does not exist.
        const objective = entry.done ? '' : stepObjective(state, entry.id);
        return `<div class="quest${entry.done ? ' done' : ''}">
        <div class="title">${entry.done ? '✓ ' : '· '}${escapeHtml(entry.title)}</div>
        <div class="text">${escapeHtml(entry.text)}</div>
        ${objective ? `<div class="objective">${escapeHtml(objective)}</div>` : ''}
      </div>`;
      })
      .join('');
    // Nothing open at all: say so in the words of the objective module rather than
    // leaving a list of finished work with no answer to "what now?".
    if (activeIds.length === 0) {
      questList.innerHTML += `<p class="objective">${escapeHtml(objectiveLine(state, { device }))}</p>`;
    }
    tracker.hidden = !started;
  }
  questList.dataset.active = String(counts.active);
  questList.dataset.done = String(counts.done);

  inventoryList.innerHTML = inventoryItems(state).length
    ? inventoryItems(state)
        .map((item) => `<li><span class="item-name">${escapeHtml(item.name)}</span><br>${escapeHtml(item.description)}</li>`)
        .join('')
    : '<li class="muted">Nothing yet.</li>';
  const favours = perkItems(state);
  favoursList.innerHTML = favours.length
    ? favours
        .map((item) => `<li><span class="item-name">${escapeHtml(item.name)}</span><br>${escapeHtml(item.description)}</li>`)
        .join('')
    : '<li class="muted">None yet.</li>';
  // A browser check can read the count without parsing the prose above.
  favoursList.dataset.count = String(favours.length);
  journalList.innerHTML = entries.length
    ? entries
        .map((entry) => `<li><span class="journal-title${entry.done ? ' done' : ''}">${escapeHtml(entry.title)}</span><br>${escapeHtml(entry.text)}</li>`)
        .join('')
    : '<li class="muted">No quests started.</li>';

  standingList.innerHTML = reputationView(state)
    .map((faction) => `<li class="standing-row">
      <span class="standing-name">${escapeHtml(faction.name)}</span>
      <span class="standing-tier tier-${faction.tier}">${escapeHtml(faction.tierName)}${
        faction.score === 0 ? '' : ` ${faction.score > 0 ? '+' : ''}${faction.score}`
      }</span>
    </li>`)
    .join('');
  standingList.dataset.tiers = reputationView(state).map((f) => f.tier).join(',');

  // The compass panel. Derived from the same function the spoken compass uses, so
  // the written list and the spoken directions can never disagree.
  const { from, yaw } = compassOrigin();
  const headings = nearbyTargets(yaw, from, compassTargets(), 6);
  compassList.innerHTML = headings.length
    ? headings
        .map((entry) => `<li><span>${escapeHtml(entry.label)}</span><span class="compass-bearing">${
          escapeHtml(entry.relative)} · ${escapeHtml(entry.bearing)}</span></li>`)
        .join('')
    : '<li class="muted">Nothing marked nearby.</li>';
  if (compassOptions) {
    compassOptions.innerHTML = compassTargets()
      .map((target) => `<option value="${escapeHtml(target.label)}"></option>`)
      .join('');
  }

  // The ending. Shown only when every quest is finished, and read out once as an
  // overlay so a player who completes the story is actually told they finished it
  // rather than being left in silence.
  const progress = storyProgress(state);
  const epilogue = buildEpilogue(state, phaseAt(clockSeconds).id);
  endingSection.hidden = !progress.complete;
  if (progress.complete) {
    endingText.textContent = `All ${progress.total} errands are done. There is nothing left that the plaza needs from you.`;
  }
  syncRestartButtons();
  if (epilogue && !endingSeen) {
    endingSeen = true;
    showEpilogue(epilogue);
  }
}

// Set once per session so the ending does not reappear every HUD refresh, but a
// player can always reopen it from the journal with the button.
let endingSeen = false;

// Both paths into the journal (J and the phone button) go through this one
// toggle. The panel is plain DOM text, which a screen reader never reads just
// because it appeared, so the same view that fills the panel also supplies an
// urgent sentence. Announce before refreshHUD: a HUD refresh can discover the
// finished story and open the epilogue, whose own announcement should win.
function toggleJournal() {
  panel.hidden = !panel.hidden;
  announce(screenAnnouncement(panel.hidden ? 'journal-closed' : 'journal', { state, phase: phaseAt(clockSeconds).id }), { urgent: true });
  refreshHUD();
}

function showEpilogue(epilogue) {
  announce(screenAnnouncement('epilogue', { epilogue }), { urgent: true });
  epilogueTitle.textContent = epilogue.title;
  epilogueOpening.textContent = epilogue.opening;
  const branchHtml = epilogue.branches
    .map((branch) => `<p class="epilogue-line">${escapeHtml(branch.text)}</p>`)
    .join('');
  // If the save has no record of the choices made, say so rather than presenting
  // a shorter ending as if it were the whole story.
  epilogueBranches.innerHTML = epilogue.branchesUnrecorded
    ? `${branchHtml}<p class="epilogue-line">Some of what you did here was not written down, and the record of it is gone.</p>`
    : branchHtml;
  // The late faction chores sit outside the main quest list, so they get their
  // own block. It stays empty (no heading, no blank space) for a player who
  // never took them, and never claims a chore that was only half-walked.
  epilogueSidework.innerHTML = (epilogue.sidework || [])
    .map((line) => `<p class="epilogue-line">${escapeHtml(line.text)}</p>`)
    .join('');
  epilogueSidework.hidden = epilogueSidework.innerHTML === '';
  // The small things that were never errands (the wished fountain coin) get
  // their own block just after the side work; hidden when there are none.
  epilogueMementos.innerHTML = (epilogue.mementos || [])
    .map((line) => `<p class="epilogue-line">${escapeHtml(line.text)}</p>`)
    .join('');
  epilogueMementos.hidden = epilogueMementos.innerHTML === '';
  epilogueClosers.innerHTML = epilogue.closers
    .map((closer) => `<p class="epilogue-standing"><strong>${escapeHtml(closer.name)}.</strong> ${escapeHtml(closer.text)}</p>`)
    .join('');
  epilogueClosing.textContent = epilogue.closing;
  epilogueEl.hidden = false;
  cue('quest');
}

function closeEpilogue() {
  epilogueEl.hidden = true;
  announce(screenAnnouncement('epilogue-closed'), { urgent: true });
}

// The "walk to" box is the written form of the same spoken command. Typing a place
// and pressing enter reports the route in the panel and out loud.
function runCompassQuery() {
  const query = compassInput.value.trim();
  if (!query) return;
  const { from, yaw } = compassOrigin();
  const wanted = query.toLowerCase();
  const match = compassTargets().find((target) =>
    target.label.toLowerCase().includes(wanted) || target.id.includes(wanted));
  if (!match) {
    compassResults.textContent = `Nothing called “${query}” is known.`;
    announce(`There is nothing called ${query} that I know of.`, { urgent: true });
    return;
  }
  const described = describeTarget(yaw, from, match);
  compassResults.textContent = described.phrase;
  announce(described.phrase, { urgent: true });
}

compassInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  event.stopPropagation();
  runCompassQuery();
});
compassInput.addEventListener('change', () => {
  compassResults.textContent = '';
});

endingOpen.addEventListener('click', () => {
  const epilogue = buildEpilogue(state, phaseAt(clockSeconds).id);
  if (epilogue) showEpilogue(epilogue);
});
epilogueClose.addEventListener('click', closeEpilogue);

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

// --- Dialogue ------------------------------------------------------------
let activeNPC = null;
let activeNode = null;
// Which choice the keyboard is pointing at. E/Enter/click all go through
// choose(); W/S or arrow keys move the highlight.
let choiceIndex = 0;

function openDialogue(npc) {
  activeNPC = npc;
  // The work board is a notice, not a person: it reuses the dialogue UI but has
  // no memory, so it provides its own opening node.
  const ctx = { clock: clockSeconds, phase: phaseAt(clockSeconds).id };
  activeNode = npc.talk ? npc.talk(state, ctx) : startConversation(state, npc.id, ctx);
  if (!activeNode) return;
  dialogueEl.hidden = false;
  touchRoot.classList.add('dialogue-open');
  hint.hidden = true;
  // Stand still while talking: no walking away mid-sentence.
  player.frozen = true;
  choiceIndex = 0;
  renderNode();
  // Move focus into the dialog. The panel declares aria-modal, which tells assistive
  // tech that everything outside it is inert -- but that is only true if focus is
  // actually inside. It used to stay on <body>, so a screen reader user was told the
  // dialog existed and then left with no way to reach its choices. tabindex="-1"
  // makes the panel itself focusable without adding it to the tab order.
  dialogueEl.focus({ preventScroll: true });
  cue('talk');
}

function renderNode() {
  if (!activeNode) return closeDialogue();
  dialogueName.textContent = activeNode.speaker || activeNPC?.name || '';
  dialogueRole.textContent = activeNPC?.role || '';
  dialogueLine.textContent = activeNode.text;
  dialogueChoices.innerHTML = '';
  dialogueChoices.setAttribute('role', 'radiogroup');
  dialogueChoices.setAttribute('aria-label', 'Replies');
  choiceIndex = Math.max(0, Math.min(choiceIndex, (activeNode.choices?.length || 1) - 1));

  const choices = activeNode.choices?.length ? activeNode.choices : [{ label: 'Leave', end: true }];

  // Speak the line and the options. The dialogue panel is a role=dialog, so a
  // screen reader reads it on focus, but the options are rebuilt every node and
  // are not otherwise announced. The pure module owns the sentence so the
  // written panel and the live region cannot drift.
  const speaker = activeNode.speaker || activeNPC?.name || '';
  const nodeAnnouncement = dialogueAnnouncement('node', {
    speaker,
    text: activeNode.text,
    choices
  });
  if (nodeAnnouncement) announce(nodeAnnouncement, { urgent: true });

  choices.forEach((choice, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice';
    button.dataset.index = String(index);
    button.innerHTML = `<span class="num" aria-hidden="true">${index + 1}</span>${escapeHtml(choice.label)}`;
    // The visible digit is a key hint, not part of the sentence. Left in the
    // accessible name it ran straight into the label -- a screen reader said
    // "two-who are you" -- so it is hidden from assistive tech and spelled out
    // properly instead. "Choice 2 of 3" tells the reader where they are; the key
    // itself is covered by the footer hint and the aria-keyshortcuts attribute.
    button.setAttribute('aria-label', `Choice ${index + 1} of ${choices.length}: ${choice.label}`);
    button.setAttribute('aria-keyshortcuts', String(index + 1));
    // The options behave as a single-choice set: W/S move the highlight, E confirms.
    // role=radio with aria-checked is the pattern Chrome actually exposes in the
    // accessibility tree (verified against the CDP AX tree: aria-selected on a plain
    // button and aria-current are both dropped, while radio/checked survives). Without
    // it the keyboard highlight was invisible to a screen reader.
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(index === choiceIndex));
    // The pointer is normally locked, so this click is a convenience for
    // players who pause first; keyboard selection is the primary path.
    button.addEventListener('click', (event) => {
      event.preventDefault();
      choiceIndex = index;
      choose(index);
    });
    dialogueChoices.appendChild(button);
  });
  highlightChoice();
  renderDialogueFoot(choices.length);
}

/**
 * The dialogue panel's key footnote, from the pure module so it names the
 * digits this node really has. It used to be a static "1–5 pick" in index.html
 * while the handler takes Digit[1-9] and a full-purse node offers six options,
 * so a live key went unadvertised. On touch it is empty: the choices are
 * tapped and #dialogue-close is the way out, which the sheet CSS already
 * assumes by hiding the footnote on a coarse pointer.
 */
function renderDialogueFoot(choiceCount) {
  if (!dialogueFoot) return;
  // The device, not "touch mode is currently entered": a phone player who has
  // entered touch mode and then opened a conversation still has no keyboard,
  // while a desktop test that force-toggles touch mode off has one. Reading the
  // capability also keeps a stale `touchState.active` from hiding the keyboard
  // footnote on the next desktop dialogue.
  const device = touchEnabled() ? 'touch' : 'keyboard';
  const line = dialogueKeyLine({ device, choiceCount });
  // Clear before the early return. Leaving the previous node's keyboard words
  // in a hidden element is invisible, but they stay in the accessibility tree
  // of anything that ignores `display: none`, and the next test or screen
  // reader would read a footnote that does not belong to the open node.
  dialogueFoot.textContent = '';
  dialogueFoot.hidden = line === '';
  if (!line) return;
  // The keys are separated by a middot in the module; spaced the same way the
  // old static footnote was, so it reads as one short row of instructions.
  dialogueFoot.innerHTML = escapeHtml(line).replace(/ · /g, ' &nbsp;·&nbsp; ');
}

/** Marks the keyboard-selected choice and scrolls it into view. */
function highlightChoice() {
  const buttons = dialogueChoices.querySelectorAll('.choice');
  buttons.forEach((button, index) => {
    button.classList.toggle('selected', index === choiceIndex);
    // aria-selected is only valid on certain roles and was ignored on a plain
    // <button>: the AX tree exposed no state at all, so the keyboard highlight
    // was invisible to a screen reader. aria-current is honoured on any element.
    button.setAttribute('aria-checked', String(index === choiceIndex));
    if (index === choiceIndex) button.scrollIntoView({ block: 'nearest' });
  });
}

/** Moves the keyboard highlight by `delta`, wrapping at both ends. */
function moveChoice(delta) {
  const count = dialogueChoices.querySelectorAll('.choice').length;
  if (count === 0) return;
  choiceIndex = (choiceIndex + delta + count) % count;
  highlightChoice();
  // The visual highlight moved, but a screen reader only hears the focused
  // dialog content once. Announce the newly highlighted choice so keyboard
  // navigation has an audible cue, using the same pure sentence as tests.
  const choices = activeNode?.choices?.length ? activeNode.choices : [{ label: 'Leave', end: true }];
  const focusAnnouncement = dialogueAnnouncement('choice-focus', { choices, index: choiceIndex });
  if (focusAnnouncement) announce(focusAnnouncement, { urgent: false });
}

function choose(index) {
  if (!activeNode || !activeNPC) return;
  const choices = activeNode.choices?.length ? activeNode.choices : [{ label: 'Leave', end: true }];
  const choice = choices[index];
  if (!choice) return;

  const npcId = activeNPC.id;
  // Wrapping the mutation is what makes quest and coin changes audible. It is
  // the only place in the game where progression actually happens.
  const result = withAnnouncements(() => applyChoice(state, npcId, choice));
  // Odd jobs take a stretch of the day, and only this side owns the clock.
  if (result.advanceTime) {
    clockSeconds = nextPhaseStart(clockSeconds);
    syncPhase(true);
  }
  // Distinct sounds for the outcomes a player can tell apart: a refusal, a quest
  // finishing, a job done, and an ordinary acknowledgement. The classifier is
  // the single rule for what counts as a refusal — a refusal is an unchanged
  // result that still has something to say — so the cue cannot drift from the
  // dialogue texts the way the old regex did.
  const cueKind = classifyChoiceResult(result);
  if (cueKind === 'refuse') cue('refuse');
  else if (cueKind === 'quest') cue('quest');
  else if (cueKind === 'work') cue('work');
  else cue('choose');

  if (result.changed) {
    toast(result.message);
    // The toast carries real information and vanishes after three seconds; put
    // the same sentence into the live region so it is not lost.
    announce(result.message);
    refreshHUD();
    autoSave();
  }

  if (choice.end) return closeDialogue();
  const next = typeof choice.next === 'function' ? choice.next() : choice.next;
  if (!next) return closeDialogue();
  activeNode = next;
  choiceIndex = 0;
  renderNode();
}

function closeDialogue() {
  const hadFocus = dialogueEl.contains(document.activeElement);
  dialogueEl.hidden = true;
  touchRoot.classList.remove('dialogue-open');
  activeNode = null;
  activeNPC = null;
  player.frozen = false;
  hint.hidden = !player.enabled;
  // Hand focus back rather than leaving it on a hidden element, where keystrokes go
  // nowhere. The canvas is the game, so that is where it belongs.
  if (hadFocus) renderer.domElement?.focus?.({ preventScroll: true });
  else document.activeElement?.blur?.();
  cue('close');
}

// --- Begin again ----------------------------------------------------------
// The way back to the first morning. Offering it is only fair once the player
// has something to lose, so the offer comes from the pure restart module's
// hasProgress; and because one click must never wipe a save, the first press
// only arms the control and the second one does the restart.
let restartArmed = false;

/** Re-paint both "Begin again" controls from the pure offer for the live state. */
function syncRestartButtons() {
  const offer = restartOffer(state, restartArmed);
  for (const button of [beginAgainButton, endingBeginAgain]) {
    if (!button) continue;
    button.hidden = !offer.show;
    button.textContent = offer.label;
  }
}

/** The second press: clear the save and put the plaza back as it was found. */
function restartGame() {
  restartArmed = false;
  if (!dialogueEl.hidden) closeDialogue();
  if (guided) stopGuidedTravel({ announceIt: false });
  clearTimeout(autoSaveTimer);
  saves.clear();
  state = createInitialState();
  clockSeconds = RESTART_WORLD.clock;
  player.setMoveInput(0, 0);
  player.placeAt(RESTART_WORLD.x, RESTART_WORLD.z, RESTART_WORLD.yaw);
  // The ending sequence is once per session; a new story may show its epilogue again.
  endingSeen = false;
  // Round 284: the new story starts at the boot clock, so the hour before it
  // is unknown. Keeping the old marker would let a restart at dawn count as a
  // dawn the player never watched end a night.
  lastMapReading = null;
  lastAnnouncedArea = null;
  lastAnnouncedInteractable = null;
  syncPickups();
  syncPhase(true);
  refreshHUD();
  if (typeof refreshTouchInteract === 'function') refreshTouchInteract();
  toast(RESTART_TOAST);
  announce(RESTART_SPOKEN, { urgent: true });
}

/** One press of either "Begin again" control. Arming is the first press, the restart the second. */
function pressBeginAgain() {
  const offer = restartOffer(state, restartArmed);
  if (!offer.show) {
    restartArmed = false;
    syncRestartButtons();
    return { began: false, armed: false };
  }
  if (!restartArmed) {
    restartArmed = true;
    syncRestartButtons();
    return { began: false, armed: true };
  }
  restartGame();
  return { began: true, armed: false };
}

if (beginAgainButton) {
  beginAgainButton.addEventListener('click', (event) => {
    event.stopPropagation();
    pressBeginAgain();
  });
}
if (endingBeginAgain) {
  endingBeginAgain.addEventListener('click', (event) => {
    event.stopPropagation();
    pressBeginAgain();
  });
}

// --- Interactables -------------------------------------------------------
// One list drives the hint, the crosshair and the E key: NPCs, the key pickup
// and the bench all answer to the same interaction.
function interactables() {
  const list = [];
  for (const npc of npcs) {
    const distance = Math.hypot(
      npc.group.position.x - player.position.x,
      npc.group.position.z - player.position.z
    );
    if (distance < TALK_RANGE) {
      list.push({
        kind: 'npc',
        npc,
        distance,
        label: `talk to ${npc.name}`,
        run: () => openDialogue(npc)
      });
    }
  }

  if (environment.ledgerGroup.visible) {
    const distance = Math.hypot(LEDGER_SPOT.x - player.position.x, LEDGER_SPOT.z - player.position.z);
    if (distance < LEDGER_SPOT.range) {
      list.push({
        kind: 'ledger',
        distance,
        label: 'take the toll ledger',
        run: () => {
          // Pickups are a state change too: wrapping them gives the live region
          // the item's name instead of leaving a blind player to guess.
          // Two routes reach this barrel: the rumour booked the spot, and the
          // deduction opened the barrels on its own. recoverLedger only knows
          // the booked route, so the deduction's route walks the quest to
          // 'booked' first inside recoverViaDeduction; both land on the same
          // 'recovered' state and the same toll_ledger item.
          const result = withAnnouncements(() => {
            return questStatus(state, 'ledger') === 'booked'
              ? recoverLedger(state)
              : recoverViaDeduction(state);
          });
          // The item diff is already spoken by withAnnouncements; the pickup line
          // itself says where the ledger was, which is why it needs its own voice.
          toastAndSpeak(result.message, ledgerAnnouncement(result.message));
          if (result.changed) {
            refreshHUD();
            autoSave();
          }
        }
      });
    }
  }

  if (environment.keyGroup.visible) {
    const distance = Math.hypot(KEY_SPOT.x - player.position.x, KEY_SPOT.z - player.position.z);
    if (distance < KEY_PICKUP_RANGE) {
      list.push({
        kind: 'key',
        distance,
        label: 'pick up the brass key',
        run: () => {
          const result = withAnnouncements(() => pickUpKey(state));
          // The state diff says the item was gained, but the pickup's own exact
          // sentence was only ever on screen. Derive the toast and the spoken
          // line together so a blind player hears what everyone else read.
          const pair = pickupToastPair('key', { message: result.message });
          toastAndSpeak(pair.toast, pair.spoken);
          if (result.changed) cue('pickup');
          if (result.changed) {
            environment.setKeyVisible(false);
            refreshHUD();
            autoSave();
          }
        }
      });
    }
  }

  // The north gate: report why it is shut, or just note that it is open.
  const gateDistance = Math.hypot(GATE.x - player.position.x, GATE.z - player.position.z);
  if (gateDistance < GATE.range) {
    list.push({
      kind: 'gate',
      distance: gateDistance,
      label: gateHint(state),
      run: () => {
        const open = isGateOpen(state);
        // Round 245: while the key errand is in flight the shut-gate sentence
        // says which step it is, rather than claiming Halden still keeps it.
        const line = gateAnnouncement(open, questStatus(state, 'key'));
        toast(line);
        // The gate's answer is the whole point of walking up to it, and the toast
        // vanishes in three seconds; give the live region the same sentence.
        announce(line);
      }
    });
  }

  // The notice board in the lane.
  const boardDistance = Math.hypot(NOTICE_BOARD.x - player.position.x, NOTICE_BOARD.z - player.position.z);
  if (boardDistance < NOTICE_BOARD.range) {
    list.push({
      kind: 'notice',
      distance: boardDistance,
      label: 'read the notice board',
      run: () => {
        const line = noticeAnnouncement(state, npcTier(state, 'halden').id);
        toast(line);
        announce(line);
      }
    });
  }

  // The plaza fountain: the centre of the map, with no interaction until round
  // 219. It answers at any hour; the line the module returns is the toast and
  // the announcement at once, so the two cannot drift. No draw call, light or
  // loop is involved, so no quality-tier gating.
  const fountainDistance = Math.hypot(FOUNTAIN_LOOK.x - player.position.x, FOUNTAIN_LOOK.z - player.position.z);
  if (fountainDistance < FOUNTAIN_LOOK.range) {
    // Round 287: with a coin in the purse and the wish not yet made, the
    // fountain also offers the one-time toss. It is pushed first because the
    // two entries share the same distance and the ordering rule only breaks
    // ties by caller order: a wish that can be missed must never be hidden
    // behind a look that can always be repeated.
    const wishHint = fountainWishHint(state);
    if (wishHint) {
      list.push({
        kind: 'fountainwish',
        distance: fountainDistance,
        label: wishHint,
        run: () => performTossCoin()
      });
    }
    list.push({
      kind: 'fountain',
      distance: fountainDistance,
      label: fountainHint(state, phaseAt(clockSeconds).id),
      run: () => {
        // Every other interactable speaks a cue; the look gets its own low
        // figure so the fountain is not the one silent interaction.
        cue('look');
        const line = fountainLook(state, phaseAt(clockSeconds).id, clockSeconds).line;
        toast(line);
        announce(line);
      }
    });
  }

  // The plaza work board: available at any standing, which is the point. A
  // player can earn goodwill here before they need it, instead of only after a
  // refusal makes it urgent.
  const boardJobDistance = Math.hypot(JOB_BOARD.x - player.position.x, JOB_BOARD.z - player.position.z);
  if (boardJobDistance < JOB_BOARD.range) {
    list.push({
      kind: 'jobboard',
      distance: boardJobDistance,
      label: 'read the work board',
      run: () => openDialogue({ ...JOB_BOARD_SPEAKER, role: 'Odd jobs, posted daily' })
    });
  }

  // Bench: rest to skip to the next phase.
  const benchDistance = Math.hypot(BENCH.x - player.position.x, BENCH.z - player.position.z);
  if (benchDistance < BENCH.range) {
    list.push({
      kind: 'bench',
      distance: benchDistance,
      label: restLabel(clockSeconds),
      run: () => restOnBench()
    });
  }

  // The lane's lamp post: the only place the bunting lanterns can be lit. The
  // post always answers when the player is in reach, even in daylight, so a
  // player who walks back at noon is told why there is nothing to do rather
  // than finding a post that has quietly gone inert.
  const lampDistance = Math.hypot(LANE_LIGHTING_POST.x - player.position.x, LANE_LIGHTING_POST.z - player.position.z);
  if (lampDistance < LANE_LIGHTING_POST.range) {
    list.push({
      kind: 'lanterns',
      distance: lampDistance,
      label: laneLightingHint(state, phaseAt(clockSeconds).id) || 'the lane lanterns',
      run: () => performLaneLighting()
    });
  }

  // Round 267: the lane's middle bunting strand. Standing under it with
  // Oswin's rope in the pack offers the one-time repair; once hitched, there
  // is no hint and the strand simply hangs taut overhead.
  const hitchPoint = buntingRepairPoint();
  if (hitchPoint) {
    const hitchAt = buntingRepairAt(player.position);
    const hitchHint = buntingRepairHint(state, player.position);
    if (hitchAt && hitchHint) {
      list.push({
        kind: 'bunting',
        distance: hitchAt.distance,
        label: hitchHint,
        run: () => performHitchRope()
      });
    }
  }

  // The lane's working places: the stall, the crates and the barrel. A hand is
  // lent once per place, ever, so the entry is pushed only when the player is
  // actually within reach of a workspot -- an area with no reachable spot must
  // not offer a phantom interaction, and laneHelpHint returns '' for one, which
  // would render as a blank prompt. The distance is measured to the spot the
  // player is at (the one laneHelpAt returned), not to a fixed point, so the
  // hint sorts truthfully against the other interactables.
  const helpSpot = laneHelpAt(player.position);
  if (helpSpot) {
    list.push({
      kind: 'lend',
      distance: Math.hypot(helpSpot.x - player.position.x, helpSpot.z - player.position.z),
      label: laneHelpHint(state, player.position),
      run: () => performLendHand()
    });
  }

  // The wick round's hotspot: the plaza lanterns, trimmed at dusk. It answers
  // at any hour so a player who walks up at noon is told why there is nothing
  // to trim rather than finding an inert lantern.
  const wicksDistance = Math.hypot(WICKS_SPOT.x - player.position.x, WICKS_SPOT.z - player.position.z);
  if (wicksDistance < WICKS_SPOT.range && wicksActive(state)) {
    list.push({
      kind: 'wicks',
      distance: wicksDistance,
      label: wicksHint(state, phaseAt(clockSeconds).id),
      run: () => performWicksTrim()
    });
  }

  // The terrace railing: the north terrace is the one landmark with no answer
  // until round 243 — three errands stand on this slab (the first climb, Pip's
  // dusk watch, Sable's four readings), yet pressing use up there said there
  // was nothing to use. Same shape as the fountain: the module's line is the
  // toast and the announcement at once, and no draw call, light or loop is
  // involved, so no quality-tier gating.
  const terraceLookDistance = Math.hypot(TERRACE_LOOK.x - player.position.x, TERRACE_LOOK.z - player.position.z);
  if (terraceLookDistance < TERRACE_LOOK.range) {
    list.push({
      kind: 'terrace',
      distance: terraceLookDistance,
      label: terraceHint(state, phaseAt(clockSeconds).id),
      run: () => {
        cue('look');
        const line = terraceLook(state, phaseAt(clockSeconds).id, clockSeconds).line;
        toast(line);
        announce(line);
      }
    });
  }

  // Order by the rule in interactorder.js, not by distance alone: a one-shot
  // world pickup (the brass key, the toll ledger) outranks a place action that
  // stays available forever. Round 169's barrel work spot sat closer to the
  // ledger's nook than the ledger did, so distance alone hid the pickup behind
  // a chore that could never be missed.
  return orderInteractables(list);
}

/**
 * The lamp round, from the interaction to the screen. Kept beside the rest of
 * the world actions so the interactable and the exposed test hook run the same
 * code rather than two copies that can drift.
 */
function performLaneLighting() {
  const phase = phaseAt(clockSeconds).id;
  // The chore's own sentence already names the coins it pays, so the diff only
  // adds what that sentence leaves out: the standing change. Wrapping the
  // mutation is what makes the two chores speak through the same path as every
  // other progression, instead of a hand-written line that can drift.
  const before = snapshotForAnnouncements();
  const result = lightLaneLanterns(state, phase);
  toast(result.message);
  // Speak every outcome, not just the paid one: a refused round (wrong hour, or
  // already done) used to be a toast alone, which a screen-reader player never
  // hears, so the control looked broken rather than early.
  announce(result.message);
  if (result.changed) {
    // lightLaneLanterns() also walks Oswin's night order, because lighting the
    // lane is the round: a dawn reset or a refused attempt cannot finish it.
    // applyPhase is cheap and phase-scoped; calling it directly avoids replaying
    // syncPhase's dusk announcement on top of the lighting message.
    applyPhase(environment, phase, laneLanternsShouldGlow(state, phase));
    cue('pickup');
    announce(choreAnnouncement(before.reputation, snapshotForAnnouncements().reputation));
    // The standing diff speaks the standing change; flagChanges adds what it
    // leaves out — the world flag that opened Oswin's night work, which
    // lightLaneLanterns set inside the same call.
    for (const change of flagChanges(before.flags, snapshotForAnnouncements().flags)) {
      announce(change.text, { urgent: change.kind === 'gain' });
    }
    refreshHUD();
    autoSave();
  }
  return result;
}

/**
 * The wick round, from the interaction to the screen. Same shape as the lamp
 * round: the interactable and the exposed test hook run the same code.
 */
function performWicksTrim() {
  const phase = phaseAt(clockSeconds).id;
  // Same shape as the lamp round: the chore names its coins, the diff adds the
  // standing change the chore's sentence leaves out.
  const before = snapshotForAnnouncements();
  const result = trimWicks(state, phase);
  toast(result.message);
  // The refusal speaks as well; see the lamp round above.
  announce(result.message);
  if (result.changed) {
    // The act's only world-visible payoff: the four plaza lamps burn brighter for
    // the rest of the night. This is the same repaint path a phase change uses,
    // so the trim is visible in the same tick as its toast rather than waiting
    // for dusk to tick over.
    if (environment.setPlazaGlow) environment.setPlazaGlow(state, phase);
    cue('pickup');
    announce(choreAnnouncement(before.reputation, snapshotForAnnouncements().reputation));
    refreshHUD();
    autoSave();
  }
  return result;
}

/**
 * Lend a hand at one of the lane's working places, from the interaction to the
 * screen. Same shape as the lamp and wick rounds: the interactable and the
 * exposed test hook run the same code rather than two copies that can drift.
 */
function performLendHand() {
  // The help's own sentence names the place and what was done there, but it
  // cannot know the standing the act moved, so the reputation diff is spoken on
  // top of it exactly as the lamp and wick rounds do.
  const before = snapshotForAnnouncements();
  const result = lendHand(state, player.position);
  if (result.changed) {
    // A hand costs the stretch of day up to the next phase -- the same currency
    // the bench and the work board spend -- so the act itself is what moves the
    // clock, and the new phase has to be painted in the same tick.
    clockSeconds = nextPhaseStart(clockSeconds);
    syncPhase(true);
    cue('work');
    toast(result.message);
    announce(result.message);
    announce(choreAnnouncement(before.reputation, snapshotForAnnouncements().reputation));
    refreshHUD();
    autoSave();
  } else {
    // A returning player is told why the place has gone quiet rather than being
    // left with a prompt that silently refuses them.
    toast(result.message);
    announce(result.message);
  }
  return result;
}

/**
 * Round 267: string Oswin's rope across the middle bunting strand, from the
 * interaction to the screen. Same shape as the other world actions: the
 * interactable and the exposed test hook share this one function. The repair
 * costs no time, so the clock is left alone; the strand hangs taut the moment
 * the knot is tied, and the refusal speaks why nothing changed.
 */
function performHitchRope() {
  const result = hitchRope(state, player.position);
  toast(result.message);
  announce(result.message);
  if (result.changed) {
    environment.setBuntingHitch(true);
    cue('work');
    refreshHUD();
    autoSave();
  }
  return result;
}

/**
 * Round 287: toss a coin into the plaza fountain, from the interaction to the
 * screen. Same shape as every other world action: the interactable and the
 * exposed test hook share this one function. The toss costs no time, so the
 * clock is left alone; the coin appears on the water the moment the wish is
 * made, and a refusal speaks why nothing changed.
 */
function performTossCoin() {
  const result = tossCoin(state);
  toast(result.message);
  announce(result.message);
  if (result.changed) {
    if (environment.setFountainCoin) environment.setFountainCoin(true);
    if (typeof refreshTouchInteract === 'function') refreshTouchInteract();
    cue('quest');
    refreshHUD();
    autoSave();
  }
  return result;
}

/**
 * The lantern round and Oswin's night order, exposed for the browser checks so
 * they can prove the gate on the same code the player uses rather than a copy.
 */
function nightLightWork() {
  return {
    unlocked: nightLightUnlocked(state),
    status: questStatus(state, 'nightlight'),
    hasOrder: hasItem(state, 'night_order')
  };
}

function restOnBench() {
  clockSeconds = nextPhaseStart(clockSeconds);
  syncPhase(true);
  const line = restAnnouncement(clockSeconds);
  toast(line);
  // Resting jumps the clock, which is exactly the kind of change a blind player
  // cannot see; speak the new time through the same live region.
  announce(line);
  refreshHUD();
  autoSave();
}

let nearestInteractable = null;

function refreshHint() {
  if (!dialogueEl.hidden) return;
  const list = interactables();
  nearestInteractable = list[0] || null;
  announceInteractable(nearestInteractable);
  // The device decides whether a hint strip exists at all. On touch the thumb
  // button IS the control, and it already says Talk / Pick up / Light; a strip
  // above it drawing a bold E names a key the phone does not have. touch mode
  // hid the strip once at entry and this function put it back on the next
  // frame, which is exactly the bug this now cannot reintroduce.
  const device = touchState.active || touchEnabled() ? 'touch' : 'keyboard';
  const prompt = nearestInteractable
    ? interactionHint({ device, label: nearestInteractable.label })
    : null;
  if (prompt) {
    hint.innerHTML = `<b>${escapeHtml(prompt.key)}</b> — ${escapeHtml(prompt.label)}`;
    hint.hidden = !player.enabled;
  } else {
    hint.hidden = true;
  }
  if (nearestInteractable) {
    crosshair.classList.toggle('active', nearestInteractable.kind === 'npc');
  } else {
    hint.hidden = true;
    crosshair.classList.remove('active');
  }

  syncPickups();
}

/**
 * The NPC closest to the player who is not already in talking range, or null
 * when every NPC is within reach. The missed-use sentence points at someone the
 * player can actually walk to, and the closest one is the shortest walk, which
 * is what makes "Walk closer" actionable rather than a wild-goose chase.
 */
function nearestNPCOutsideTalkRange() {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const npc of npcs) {
    const distance = Math.hypot(
      npc.group.position.x - player.position.x,
      npc.group.position.z - player.position.z
    );
    if (distance >= TALK_RANGE && distance < nearestDistance) {
      nearest = npc;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/**
 * World pickups follow quest state. This runs every frame rather than from
 * refreshHint, because refreshHint returns early while a dialogue is open — and
 * a dialogue is exactly what reveals the ledger.
 */
function syncPickups() {
  environment.setKeyVisible(questStatus(state, 'key') === 'started');
  // The ledger has two doors: the rumour books the spot, and the deduction
  // flag opens it on its own — a player who gathered Cob's and Oswin's three
  // letters never asked Wren where to look. The flag, not the third letter,
  // opens the barrels: the deduction is "the lane knew before the clerk said
  // it", so the ledger shows the moment the first letter lands.
  environment.setLedgerVisible(
    questStatus(state, 'ledger') === 'booked' || ledgerCluesOpen(state)
  );
  // Round 267: the hitched bunting follows the saved flag, so a reload keeps
  // the strand taut. Idempotent, so running it every frame costs nothing.
  if (environment.setBuntingHitch) environment.setBuntingHitch(buntingRepairDone(state));
  // Round 287: the tossed coin follows the saved flag the same way, so a reload
  // keeps it in the basin. Idempotent, so running it every frame costs nothing.
  if (environment.setFountainCoin) environment.setFountainCoin(fountainWishDone(state));
}

/** The deduction flag: the barrels open without the rumour once a letter lands. */
function ledgerCluesOpen(state) {
  return getFlag(state, CLUE_FLAG) === true;
}

// --- Dusk watch (Pip's quest) --------------------------------------------
// The favour is dusk-only: the lanterns light once, and that moment is what
// Pip wants watched. But a night visitor to the wall used to get silence,
// which reads as "nothing works here". The wall now answers once per night
// with watchLanterns' truthful refusal (the lanterns are lit; the moment was
// dusk), then goes quiet again so standing there never spams toasts.
let nightWallTold = false;
function checkDuskWatch() {
  const phase = phaseAt(clockSeconds);
  if (phase.id !== 'night') nightWallTold = false;
  if (phase.id !== 'dusk' && phase.id !== 'night') return;
  if (!onTerrace(player.position.x, player.position.z)) return;
  const result = watchLanterns(state, phase.id);
  if (result.changed) {
    toast(result.message);
    // The toast carries real information and vanishes after three seconds; put
    // the same sentence into the live region so it is not lost.
    announce(result.message);
    refreshHUD();
    autoSave();
  } else if (phase.id === 'night' && !nightWallTold
    && questStatus(state, 'cheer') === 'started' && result.message) {
    // The refusal speaks once, so the player is told why the wall gives
    // nothing — the same way the lamp and wick rounds speak their refusals.
    nightWallTold = true;
    toast(result.message);
    announce(result.message);
  }
}

// --- The fourth map (Sable's errand) -------------------------------------
// Sable asks the player to watch the plaza through four readings — dawn, day,
// dusk, night — from the terrace. The reading itself is decided by the pure
// fourthmap module; this only decides when a reading counts: the player must be
// on the terrace with the errand under way, and the reading is recorded once.
//
// `lastMapReading` is updated on EVERY frame, not just on the terrace. Dawn only
// counts when the reading before it was night, and "before" has to mean the
// world's previous hour, not the player's previous hour on the terrace: if it
// only advanced while standing there, a player could walk up at noon, wait for
// the wrap, and collect a dawn they never watched.
let lastMapReading = null;

function checkMapReadings() {
  const reading = mapReadingAt(clockSeconds);
  if (reading && questStatus(state, 'maps') === 'started'
    && onTerrace(player.position.x, player.position.z)) {
    const result = recordMapReading(state, reading, lastMapReading);
    if (result.changed) {
      toast(result.message);
      // The toast vanishes after three seconds and is invisible to a screen
      // reader; the same sentence goes to the live region so it is not lost.
      announce(result.message);
      // This message already names the readings still owed, which is exactly
      // what `checkMapHint` would say on the same climb. Mark the hint spent so
      // the player never sees the owed list twice back to back.
      offerMapHint(state);
      refreshHUD();
      autoSave();
    }
  }
  // Advancing on every frame is what makes dawn honest; see the comment above.
  if (reading) lastMapReading = reading;
}

// --- The Lane Wake (Wren's dawn round, round 284) --------------------------
// The act is a walk in the lane in the dawn reading, the same window Sable's
// fourth map calls dawn (the first twenty seconds of daylight after a night).
// It is checked from the same `lastMapReading` the map errand keeps, and it
// must run BEFORE checkMapReadings, which advances that marker at the end of
// the frame: the previous reading is what makes this dawn a real one and not
// the boot clock's leftover light. Walking the lane is the whole act — the
// player does not have to be anywhere in particular inside it, only in it.
function checkLaneWake() {
  if (questStatus(state, 'laneWake') !== 'started') return;
  if (document.body.dataset.area !== 'lane') return;
  const reading = mapReadingAt(clockSeconds);
  if (reading !== 'dawn') return;
  const result = walkLanewake(state, reading, lastMapReading);
  if (result.changed) {
    toast(result.message);
    announce(result.message);
    refreshHUD();
    autoSave();
  }
}

// --- The Porter's Round (Cob's crate check, round 286) ---------------------
// The act is a walk in the lane in the first day after a dawn — the day reading
// whose previous reading was dawn, the same pair of map readings the lane wake
// uses, shifted one window on. Like checkLaneWake it reads `lastMapReading` and
// must run BEFORE checkMapReadings, which advances that marker at the end of
// the frame. The player only has to be in the lane; the count is the walk.
function checkPorterRound() {
  if (questStatus(state, 'porterRound') !== 'started') return;
  if (document.body.dataset.area !== 'lane') return;
  const reading = mapReadingAt(clockSeconds);
  if (reading !== 'day') return;
  const result = checkPorterround(state, reading, lastMapReading);
  if (result.changed) {
    toast(result.message);
    announce(result.message);
    refreshHUD();
    autoSave();
  }
}

// --- Terrace view ---------------------------------------------------------
// Sable the Cartographer's map is four drawings of the same plaza because the
// view changes with the hour, so her late-game reactions key on whether the
// player ever reached the terrace at all. The game previously recorded nothing
// about reaching it, so there was nothing for those reactions to hang on. This
// is a one-time flag: the first frame the player stands on the terrace at any
// hour sets it, and every later frame is a cheap boolean read.
function checkTerraceView() {
  if (seenTerrace(state)) return null;
  if (!onTerrace(player.position.x, player.position.z)) return null;
  // The flag that records the first view flips inside visitTerrace, and the
  // flag wording needs a before/after pair, so snapshot the flags here — this
  // function is the one flip site that does not already snapshot them.
  const flagsBefore = snapshotForAnnouncements().flags;
  const visited = visitTerrace(state);
  if (visited) {
    const line = 'From up here you can see the whole ring — all four lanterns, the lane, the gate.';
    toast(line);
    // The toast carries real information and vanishes after three seconds; put
    // the same sentence into the live region so it is not lost.
    announce(line);
    // The scenic line names what the view shows; flagChanges adds what it
    // leaves out — the flag that opened Sable's fourth-map errand.
    for (const change of flagChanges(flagsBefore, snapshotForAnnouncements().flags)) {
      announce(change.text, { urgent: change.kind === 'gain' });
    }
    refreshHUD();
    autoSave();
    // Sable's errand and the terrace are made for each other — the chore is to
    // watch the plaza from here — but a player who takes the errand after this
    // first climb would learn what is owed only from the recording toasts, which
    // fire one reading at a time. The owed-list hint therefore lives in its own
    // `checkMapHint` rather than here: that function fires on the first climb
    // that happens after the errand is under way, whether that is this visit or
    // a later one, and it names every reading still owed in one line so it can
    // never contradict the toasts or the journal.
    return true;
  }
  return null;
}

/**
 * The once-only offer of the full owed list, on whichever climb first happens
 * after the errand is under way. Deliberately separate from the `seenTerrace`
 * branch above: that flag records the *view*, and a player who has already seen
 * the view but takes the errand afterwards still deserves to be told what is
 * owed without walking back to Sable. Gates nothing and changes nothing the
 * reachability graph reads, which is why its flag stays out of the stateKey.
 */
function checkMapHint() {
  if (questStatus(state, 'maps') !== 'started') return null;
  if (mapHintShown(state)) return null;
  if (!onTerrace(player.position.x, player.position.z)) return null;
  // A climb that records a reading is already told what is owed: round 179's
  // recording toast names the post-recording owed list. `checkMapReadings`
  // consumes this flag on such a frame so the same list is never shown twice,
  // and this early-return then finds the hint already spent.
  // Only a state with readings still owed gets a hint line; all in hand is
  // already described by the recording toasts and the journal.
  if (!missingReadings(state).length) return null;
  const hint = nextReadingHint(state);
  toast(hint);
  announce(hint);
  // Persist the once flag here rather than relying on a later autosave: this
  // branch is reached on a *later* climb, where `checkTerraceView`'s own
  // autosave has long since run, so without this a player could see the hint,
  // quit immediately and be shown it again after the reload.
  if (offerMapHint(state)) autoSave();
  return hint;
}

// --- Saving --------------------------------------------------------------
/** Where the player is and what time it is, bundled with the quest state. */
function worldSnapshot() {
  return {
    x: player.position.x,
    z: player.position.z,
    yaw: player.yaw,
    clock: clockSeconds
  };
}

function saveGame() {
  if (!saves.available) return;
  saves.save(state, worldSnapshot());
  saveNote.textContent = 'Progress saved.';
}

let autoSaveTimer = 0;
function autoSave() {
  if (!saves.available) return;
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(saveGame, 250);
}

// --- Start ---------------------------------------------------------------
const savedGame = saves.loadSave();

if (savedGame) {
  continueButton.hidden = false;
  saveNote.textContent = 'A saved game was found.';
  continueButton.addEventListener('click', (event) => {
    event.stopPropagation();
    state = savedGame.state;
    if (savedGame.world) {
      clockSeconds = savedGame.world.clock;
      player.placeAt(savedGame.world.x, savedGame.world.z, savedGame.world.yaw);
      syncPhase(true);
    }
    started = true;
    syncPickups();
    refreshHUD();
    beginTouchMode();
    player.requestLock();
  });
}

// Says what to do on arrival. The plaza drops you a few metres from anyone, so the
// interaction hint stays hidden at spawn and a first-time player was told nothing.
let welcomed = false;
function welcomeIfFresh() {
  if (welcomed) return null;
  welcomed = true;
  const nearestNpc = npcs
    .map((npc) => ({
      name: npc.name,
      distance: Math.hypot(npc.group.position.x - player.position.x, npc.group.position.z - player.position.z)
    }))
    .sort((a, b) => a.distance - b.distance)[0];
  const message = welcome({
    state,
    nearest: nearestNpc ? { name: nearestNpc.name } : null,
    device: touchState.active ? 'touch' : 'keyboard'
  });
  if (!message) return null;
  // Both lines go on screen: the controls are as much a part of the welcome as the
  // goal, and a player who cannot hear the live region would otherwise only ever see
  // where to go, never how to get there.
  toast(message.opening);
  toast(message.goal);
  announce(message.spoken, { urgent: false });
  return message;
}

playButton.addEventListener('click', (event) => {
  event.stopPropagation();
  started = true;
  // A real gesture, so this is where the audio context may legally open.
  sound.start();
  beginTouchMode();
  player.requestLock();
  welcomeIfFresh();
});
overlay.addEventListener('click', () => {
  // Any tap on the overlay is a request to start, so this path must set up
  // touch mode too -- otherwise a phone player who taps beside the button
  // gets an overlay that never goes away.
  started = true;
  sound.start();
  beginTouchMode();
  player.requestLock();
  welcomeIfFresh();
});

// --- Touch controls -------------------------------------------------------
// Pointer lock does not exist on a phone, so touch drives the same Player:
// the left thumb sets analog movement and a right-side drag turns the view.
// The maths lives in touch.js; this is the DOM plumbing.
const touchState = {
  active: false,
  stickId: null,
  lookId: null,
  originX: 0,
  originY: 0,
  lookX: 0,
  lookY: 0
};

function touchEnabled() {
  if (touchState.forceTouch) return true;
  return wantsTouchControls({
    maxTouchPoints: navigator.maxTouchPoints || 0,
    coarsePointer: window.matchMedia?.('(pointer: coarse)')?.matches || false
  });
}

// The overlay is the only place many players look for the controls. Render both
// paragraphs from the same module the manifest and the README use, so a key that
// works can never be absent from the screen that teaches it. CSS decides which
// paragraph a device sees; the words themselves are never copied by hand.
function renderHelp() {
  const render = (element, mode) => {
    if (!element) return;
    element.innerHTML = helpForMode(mode)
      .map((line) => escapeHtml(line))
      .join(' <br> ');
  };
  render(overlayControlsDesktop, 'desktop');
  render(overlayControlsTouch, 'touch');
}

renderHelp();

function beginTouchMode() {
  if (!touchEnabled()) return false;
  touchState.active = true;
  player.setTouchMode(true);
  touchRoot.hidden = false;
  crosshair.hidden = true;
  // The interact hint is replaced by a thumb button on touch.
  hint.hidden = true;
  return true;
}

function showTouchPause(show) {
  const wasPaused = !touchPause.hidden;
  touchPause.hidden = !show;
  if (show) {
    // The sheet covers the screen, so the controls underneath must not keep
    // receiving thumbs -- otherwise a player can walk while "paused".
    touchState.stickId = null;
    touchState.lookId = null;
    player.setMoveInput(0, 0);
    resetStick();
    // Close any conversation FIRST: closeDialogue() clears `frozen`, so setting
    // it before this call would leave the world running behind the pause sheet.
    if (!dialogueEl.hidden) closeDialogue();
    player.frozen = true;
    saveGame();
    if (!wasPaused) announce(controlAnnouncement('pause'), { urgent: false });
  } else if (!dialogueEl.hidden) {
    player.frozen = true;
  } else {
    player.frozen = false;
    if (wasPaused) announce(controlAnnouncement('resume'), { urgent: false });
  }
}

/** Places the stick base where the thumb first touched, within the zone. */
function placeStick(clientX, clientY) {
  const rect = stickZone.getBoundingClientRect();
  const localX = Math.min(Math.max(clientX - rect.left, 64), rect.width - 24);
  const localY = Math.min(Math.max(clientY - rect.top, 64), rect.height - 24);
  stickBase.style.left = `${localX}px`;
  stickBase.style.top = `${localY}px`;
  stickBase.style.bottom = 'auto';
  stickBase.style.margin = '-56px 0 0 -56px';
  stickBase.classList.add('active');
  return { x: rect.left + localX, y: rect.top + localY };
}

function resetStick() {
  touchState.stickId = null;
  stickBase.classList.remove('active');
  stickKnob.style.transform = 'translate(0px, 0px)';
  player.setMoveInput(0, 0);
}

function touching(id, list) {
  for (const touch of list) if (touch.identifier === id) return touch;
  return null;
}

stickZone.addEventListener('pointerdown', (event) => {
  if (!player.enabled || player.frozen || !dialogueEl.hidden) return;
  if (touchState.stickId !== null) return;
  event.preventDefault();
  touchState.stickId = event.pointerId;
  const centre = placeStick(event.clientX, event.clientY);
  touchState.originX = centre.x;
  touchState.originY = centre.y;
  stickZone.setPointerCapture?.(event.pointerId);
});

stickZone.addEventListener('pointermove', (event) => {
  if (event.pointerId !== touchState.stickId) return;
  event.preventDefault();
  const dx = event.clientX - touchState.originX;
  const dy = event.clientY - touchState.originY;
  const vector = stickVector(dx, dy);
  player.setMoveInput(vector.forward, vector.strafe);
  const knob = knobOffset(dx, dy);
  stickKnob.style.transform = `translate(${knob.x}px, ${knob.y}px)`;
});

// Deliberately NOT listening for pointerleave: with pointer capture the thumb
// keeps controlling the stick even when it crosses the zone edge, and treating
// a leave as a release made the walk stutter mid-drag on real devices.
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stickZone.addEventListener(type, (event) => {
    if (event.pointerId !== touchState.stickId) return;
    resetStick();
  });
}

lookZone.addEventListener('pointerdown', (event) => {
  if (!player.enabled || player.frozen || !dialogueEl.hidden) return;
  if (touchState.lookId !== null) return;
  event.preventDefault();
  touchState.lookId = event.pointerId;
  touchState.lookX = event.clientX;
  touchState.lookY = event.clientY;
  lookZone.setPointerCapture?.(event.pointerId);
});

lookZone.addEventListener('pointermove', (event) => {
  if (event.pointerId !== touchState.lookId) return;
  event.preventDefault();
  const dx = event.clientX - touchState.lookX;
  const dy = event.clientY - touchState.lookY;
  touchState.lookX = event.clientX;
  touchState.lookY = event.clientY;
  const delta = lookDelta(dx, dy);
  player.applyLook(delta.yaw, delta.pitch);
  player.pitch = clampPitch(player.pitch);
});

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  lookZone.addEventListener(type, (event) => {
    if (event.pointerId !== touchState.lookId) return;
    touchState.lookId = null;
  });
}

// Touch events are the fallback only when Pointer Events are missing. On a
// browser that supports both (every current iOS and Android release does) the
// same finger would otherwise drive both handlers and the stick would jitter
// between two origins. Feature-detect rather than fire both.
const usesPointerEvents = typeof window.PointerEvent === 'function';
if (!usesPointerEvents) touchEventsFallback();
else {
  // Nothing to add: pointer events already cover mouse, touch and pen.
}

function touchEventsFallback() {
stickZone.addEventListener('touchstart', (event) => {
  if (!player.enabled || player.frozen || touchState.stickId !== null || !dialogueEl.hidden) return;
  const touch = event.changedTouches[0];
  if (!touch) return;
  event.preventDefault();
  touchState.stickId = `touch-${touch.identifier}`;
  const centre = placeStick(touch.clientX, touch.clientY);
  touchState.originX = centre.x;
  touchState.originY = centre.y;
}, { passive: false });

stickZone.addEventListener('touchmove', (event) => {
  if (touchState.stickId === null) return;
  const touch = event.changedTouches[0];
  if (!touch) return;
  event.preventDefault();
  const dx = touch.clientX - touchState.originX;
  const dy = touch.clientY - touchState.originY;
  const vector = stickVector(dx, dy);
  player.setMoveInput(vector.forward, vector.strafe);
  const knob = knobOffset(dx, dy);
  stickKnob.style.transform = `translate(${knob.x}px, ${knob.y}px)`;
}, { passive: false });

for (const type of ['touchend', 'touchcancel']) {
  stickZone.addEventListener(type, () => {
    if (String(touchState.stickId).startsWith('touch-')) resetStick();
  }, { passive: false });
}

// Same drag-to-look behaviour for browsers without Pointer Events.
lookZone.addEventListener('touchstart', (event) => {
  if (!player.enabled || player.frozen || !dialogueEl.hidden) return;
  const t = event.changedTouches[0];
  if (!t) return;
  touchState.lookId = `touch-${t.identifier}`;
  touchState.lookX = t.clientX;
  touchState.lookY = t.clientY;
}, { passive: true });

lookZone.addEventListener('touchmove', (event) => {
  if (touchState.lookId === null) return;
  const t = event.changedTouches[0];
  if (!t) return;
  event.preventDefault();
  const delta = lookDelta(t.clientX - touchState.lookX, t.clientY - touchState.lookY);
  touchState.lookX = t.clientX;
  touchState.lookY = t.clientY;
  player.applyLook(delta.yaw, delta.pitch);
  player.pitch = clampPitch(player.pitch);
}, { passive: false });

for (const type of ['touchend', 'touchcancel']) {
  lookZone.addEventListener(type, () => { touchState.lookId = null; }, { passive: true });
}
}

dialogueClose.addEventListener('click', (event) => {
  event.preventDefault();
  closeDialogue();
});

touchInteract.addEventListener('click', (event) => {
  event.preventDefault();
  if (nearestInteractable) {
    nearestInteractable.run();
    refreshHint();
    refreshTouchInteract();
  } else {
    // The touch counterpart of the keyboard branch: tap Use with nothing in
    // reach answers instead of doing nothing.
    const nearby = nearestNPCOutsideTalkRange();
    toastAndSpeak(useMissed({ nearbyName: nearby?.name, device: 'touch' }), useMissed({ nearbyName: nearby?.name, device: 'touch' }));
    refreshTouchInteract();
  }
});

// The phone equivalents of C, L and G. Without these the accessibility work of
// rounds 13-15 simply did not exist on a phone, which is where VoiceOver -- the
// most widely used screen reader -- actually runs.
touchDescribe.addEventListener('click', (event) => {
  event.preventDefault();
  if (!started) return;
  announce(describeState(state, areaAt(player.position.x, player.position.z) || 'outside', nearestInteractable, clockSeconds, { onTerrace: onTerrace(player.position.x, player.position.z), spot: player.position }), { urgent: true });
});

touchNearby.addEventListener('click', (event) => {
  event.preventDefault();
  if (!started) return;
  announceNearby();
});

touchTravel.addEventListener('click', (event) => {
  event.preventDefault();
  if (!started) return;
  if (guided) { stopGuidedTravel(); return; }
  const query = compassInput?.value?.trim();
  if (query) { startGuidedTravel(query); return; }
  const { from } = compassOrigin();
  const nearest = nearbyTargets(0, from, compassTargets(), 1)[0];
  if (nearest) startGuidedTravel(nearest.id);
});

touchJournal.addEventListener('click', (event) => {
  event.preventDefault();
  toggleJournal();
});

touchPauseButton.addEventListener('click', (event) => {
  event.preventDefault();
  showTouchPause(true);
});
touchResume.addEventListener('click', (event) => {
  event.preventDefault();
  showTouchPause(false);
});
touchSave.addEventListener('click', (event) => {
  event.preventDefault();
  saveGame();
  toastAndSpeak('Progress saved.', saveAnnouncement());
});

/** Keeps the thumb button label in sync with whatever is in reach. */
function refreshTouchInteract() {
  if (!touchState.active) return;
  const target = player.enabled ? nearestInteractable : null;
  const show = Boolean(target) && dialogueEl.hidden;
  touchInteract.hidden = !show;
  if (show) touchInteract.textContent = interactLabel(target.kind);
}

// --- Input ---------------------------------------------------------------
document.addEventListener('keydown', (event) => {
  // While the player is typing in the "walk to" box, every global hotkey must stay
  // out of the way: W/A/S/D moved the player, and M, J, C and L all fired mid-word
  // (typing "bench" arrived as "benh"). Escape still works, to leave the field.
  if (event.target instanceof HTMLInputElement) {
    if (event.code === 'Escape') event.target.blur();
    return;
  }
  if (event.code === 'Escape') {
    if (!touchPause.hidden) {
      showTouchPause(false);
      event.preventDefault();
      return;
    }
    if (!dialogueEl.hidden) {
      closeDialogue();
      event.preventDefault();
    }
    return;
  }
  if (event.code === 'KeyC') {
    // "Where am I?" A blind player cannot glance around, so this reports the same
    // facts a sighted player would take in at a glance: the area, the gate, the
    // nearest thing to use, their money, and the hour and day phase.
    // Silent before the game starts, when there is genuinely nowhere to be.
    if (!started) return;
    announce(describeState(state, areaAt(player.position.x, player.position.z) || 'outside', nearestInteractable, clockSeconds, { onTerrace: onTerrace(player.position.x, player.position.z), spot: player.position }), { urgent: true });
    event.preventDefault();
    return;
  }
  if (guided && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    // The player grabbed the controls, so stop steering for them.
    stopGuidedTravel();
  }
  if (event.code === 'KeyG') {
    // Guided travel: walk me to whatever is most useful, or to a named place from
    // the journal box. Pressing it again while walking stops.
    if (!started) return;
    if (!dialogueEl.hidden) return;
    if (guided) { stopGuidedTravel(); event.preventDefault(); return; }
    const query = compassInput?.value?.trim();
    if (query) { startGuidedTravel(query); event.preventDefault(); return; }
    // No name given: head for the nearest thing worth walking to.
    const { from } = compassOrigin();
    const nearest = nearbyTargets(0, from, compassTargets(), 1)[0];
    if (nearest) startGuidedTravel(nearest.id);
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyL') {
    // "What is near me?" The spoken equivalent of looking around.
    if (!started) return;
    if (!dialogueEl.hidden) return;
    announceNearby();
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyM') {
    // Works mid-conversation too: if a sound is bothering you, you should not
    // have to leave the dialogue to silence it.
    sound.start();
    sound.toggle();
    syncSoundToggle();
    announce(controlAnnouncement('sound', { on: sound.enabled }), { urgent: false });
    if (sound.enabled) cue('choose');
    event.preventDefault();
    return;
  }
  if (!player.enabled) return;

  if (!dialogueEl.hidden) {
    if (event.code === 'KeyE' || event.code === 'Enter') {
      // E confirms the highlighted choice, which starts on the natural next step.
      const index = choiceIndex;
      choiceIndex = 0;
      choose(index);
      event.preventDefault();
    } else if (event.code === 'KeyS' || event.code === 'ArrowDown') {
      moveChoice(1);
      event.preventDefault();
    } else if (event.code === 'KeyW' || event.code === 'ArrowUp') {
      moveChoice(-1);
      event.preventDefault();
    } else if (/^Digit[1-9]$/.test(event.code)) {
      choose(Number(event.code.slice(5)) - 1);
      event.preventDefault();
    }
    return;
  }

  if (event.code === 'KeyE' || event.code === 'Enter') {
    if (nearestInteractable) {
      nearestInteractable.run();
      refreshHint();
      event.preventDefault();
    } else {
      // A use key with nothing in reach was a silent no-op. Say what to do next:
      // walk closer to the person the compass names, or walk up to anyone.
      const nearby = nearestNPCOutsideTalkRange();
      toastAndSpeak(useMissed({ nearbyName: nearby?.name, device: 'keyboard' }), useMissed({ nearbyName: nearby?.name, device: 'keyboard' }));
    }
    return;
  }

  if (event.code === 'KeyJ') {
    toggleJournal();
    return;
  }

  // Manual escape hatch: P toggles adaptive resolution off/on. Worth having
  // because the automatic behaviour is invisible, and a player on a fast
  // machine may prefer a fixed, sharp image.
  if (event.code === 'KeyP') {
    const on = window.amazingAdventure.resolution.setAdaptive(!adaptiveResolution);
    toastAndSpeak(
      on ? 'Adaptive resolution on.' : 'Adaptive resolution off — fixed at native.',
      adaptiveAnnouncement(on)
    );
    return;
  }
});

// --- Ambient conversations -----------------------------------------------
// Two nearby NPCs occasionally strike up an exchange. The player can walk over
// and overhear it. The exchange itself is pure data from ambient.js; this is
// only the timing and display.
const ambient = {
  lines: [],
  index: 0,
  timer: 0,
  speakerIds: [],
  cooldown: 4,
  nextPairCheck: 0,
  // Highest line index already sent to the live region. Lines are rendered again
  // every frame the player is in earshot, but a screen reader must speak each one
  // only once; -1 means no line from this exchange has been spoken yet.
  spokenIndex: -1,
  // An exchange whose final line elapsed while the player was away waits here
  // instead of resetting: its queued words still have to be spoken on return.
  finished: false
};

// The lane-framing decision from the last time the panel rendered, so a browser
// check can ask what the player would actually see rather than recomputing it.
// Reset to the all-false answer whenever the panel hides.
let overheardFrame = { carries: false, line: '', spot: null };
// Whether the framing line has already been sent to the live region for the
// current exchange. The panel re-renders on every line, but the frame is the
// setting rather than the words, so a screen reader should hear it once when it
// first applies instead of before each line.
let framingSpoken = false;
// The marker's own audible flag, kept next to the panel's so a browser check
// can ask what the marker last showed without reaching into the scene graph.
// The rule mirrors the panel exactly: the exchange exists and a speaker is
// inside earshot.
let ambientMarkerAudible = false;

function ambientBusyIds() {
  return ambient.lines.length ? ambient.speakerIds : [];
}

function resetAmbient() {
  ambient.lines = [];
  ambient.index = 0;
  ambient.speakerIds = [];
  ambient.spokenIndex = -1;
  ambientMarkerAudible = false;
  if (environment.ambientMarker) environment.ambientMarker.visible = false;
  ambient.finished = false;
  framingSpoken = false;
  ambientElHide();
}

function ambientElHide() {
  overheardEl.hidden = true;
  overheardLines.innerHTML = '';
  // Nothing is on screen, so nothing is being framed. A debug read should not
  // report a stale lane line for a panel the player cannot see.
  overheardFrame = { carries: false, line: '', spot: null };
}

/** Starts an exchange between the pair ambient.js picks for this moment. */
function maybeStartAmbient(dt) {
  if (ambient.lines.length) return;
  if (ambient.cooldown > 0) {
    ambient.cooldown = Math.max(0, ambient.cooldown - dt);
    return;
  }
  ambient.nextPairCheck -= dt;
  if (ambient.nextPairCheck > 0) return;
  ambient.nextPairCheck = 1.2;

  if (activeNPC) return; // do not talk over the player's own conversation
  const snapshot = npcs.map((npc) => ({
    id: npc.id,
    name: npc.name,
    position: { x: npc.group.position.x, z: npc.group.position.z }
  }));
  const pair = chooseAmbientPair({
    npcs: snapshot,
    state,
    phase: currentPhase,
    playerPosition: player.position,
    busyIds: ambientBusyIds(),
    activeId: activeNPC?.id ?? null
  });
  if (!pair) return;

  // A little deliberate chance so conversations feel occasional, not scripted.
  ambient.nextPairCheck = 1.2;
  if (deterministicChance(`${pair.a.id}|${pair.b.id}|${Math.floor(clockSeconds)}`) > AMBIENT_CHANCE) return;

  const names = Object.fromEntries(npcs.map((npc) => [npc.id, npc.name]));
  ambient.lines = buildExchange({ state, phase: currentPhase, a: pair.a, b: pair.b, names, key: pair.key });
  ambient.speakerIds = [pair.a.id, pair.b.id];
  ambient.index = 0;
  ambient.spokenIndex = -1;
  ambient.finished = false;
  ambient.timer = 0;
  noteExchange(state, pair.a.id, pair.b.id);
  // A hearing player gets a marker too, not just the screen reader. The pair is
  // silent in the soundscape otherwise, so a soft cue says "two people are
  // talking" without pretending to be either voice. It only fires when the
  // player is inside the same earshot the words use, so the sound and the text
  // can never disagree about whether the exchange is audible.
  if (canAmbientCue(pair.a.position, player.position, AMBIENT_CUE_RANGE)) {
    const gain = AMBIENT_CUE_GAIN;
    cueWithGain(AMBIENT_CUE, gain);
  }
  renderAmbient();
}

/** A stable pseudo-random 0..1 value, so the sim is reproducible from a save. */
function deterministicChance(seed) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10000) / 10000;
}

function ambientSpeakerPosition(index) {
  const line = ambient.lines[index];
  const speaker = line ? npcs.find((npc) => npc.id === line.speakerId) : null;
  return speaker ? speaker.group.position : null;
}

function canHearAmbient(index) {
  const position = ambientSpeakerPosition(index);
  return player.enabled && (!position || canOverhear(position, player.position));
}

/**
 * Sends every line that became audible since the last spoken one, in order.
 * The game keeps an exchange running while the player is away, so the caller
 * must not move the spoken cursor until the player can actually hear; the pure
 * helper returns both the batch and the cursor it is safe to keep.
 */
function speakAmbientThrough(index, canSpeak) {
  const batch = ambientAnnouncementBatch({
    lines: ambient.lines,
    spokenIndex: ambient.spokenIndex,
    throughIndex: index,
    canSpeak
  });
  for (const text of batch.texts) announce(text, { urgent: false });
  ambient.spokenIndex = batch.spokenIndex;
}

function finishAmbientIfHeard() {
  if (!ambient.finished) return false;
  const last = ambient.lines.length - 1;
  if (ambient.spokenIndex < last) return false;
  resetAmbient();
  ambient.cooldown = 8;
  return true;
}

function advanceAmbient(dt) {
  if (!ambient.lines.length) return;

  // A finished exchange waits at its last line until the player can hear all
  // the words it owes them. Rendering the finished line also calls this path.
  if (ambient.finished) {
    const last = ambient.lines.length - 1;
    speakAmbientThrough(last, canHearAmbient(last));
    if (finishAmbientIfHeard()) return;
  } else {
    ambient.timer += dt;
  }

  // Re-check earshot every tick so walking away hides the text immediately and
  // walking back brings it in again, rather than waiting for the next line.
  const inEarshot = canHearAmbient(ambient.index);
  if (!inEarshot) {
    ambientElHide();
  } else if (overheardEl.hidden || !overheardLines.innerHTML) {
    renderAmbient();
  }

  if (ambient.finished || ambient.timer < 2.4) return;
  ambient.timer = 0;
  const next = ambient.index + 1;
  if (next >= ambient.lines.length || !ambient.lines[next]) {
    // A line that elapsed out of earshot still has to be spoken on return, so
    // stop at the last real line instead of clearing an exchange with unheard
    // words. A malformed tail is consumed silently by the batch helper.
    const last = next < ambient.lines.length ? next : ambient.lines.length - 1;
    speakAmbientThrough(last, canHearAmbient(last));
    ambient.finished = true;
    if (finishAmbientIfHeard()) return;
  } else {
    ambient.index = next;
  }
  renderAmbient();
}

function renderAmbient() {
  const current = Math.min(ambient.index, ambient.lines.length - 1);
  const line = ambient.lines[current];
  if (!line) return ambientElHide();
  if (!canHearAmbient(current)) {
    // Out of earshot: keep the conversation running but hide the text.
    ambientElHide();
    speakAmbientThrough(current, false);
    return;
  }
  // Whether the words are being said where the player is standing. The overheard
  // panel already fires on distance alone, so the lane's own working places never
  // entered into it; this frames the same words as the lane's talk when the
  // player is at one of them. Kept to a single line so it reads as the setting,
  // not as another speaker, and computed from the current speaker's position so
  // it can never disagree with what the panel is actually showing.
  const frame = laneCarries(player.position, ambientSpeakerPosition(current));
  overheardFrame = frame;
  const frameLine = frame.carries
    ? `<div class="overheard-line carries">${escapeHtml(frame.line)}</div>`
    : '';
  // Speak the framing once per exchange: it describes the setting the words are
  // spoken in, so repeating it before every line would bury the words it frames.
  if (frame.carries && !framingSpoken) {
    framingSpoken = true;
    announce(frame.line, { urgent: false });
  }
  overheardEl.hidden = false;
  overheardLines.innerHTML = frameLine + ambient.lines
    .slice(0, current + 1)
    .map((entry, index) => `<div class="overheard-line${index === current ? ' speaking' : ''}"><b>${escapeHtml(entry.speakerName)}</b> — ${escapeHtml(entry.text)}</div>`)
    .join('');

  // The panel is canvas-adjacent DOM that a screen reader never reads just
  // because it appeared. Speak each line once, in order, as its exchange comes
  // into earshot; walking away keeps the conversation running silently and
  // walking back resumes with the next unheard line rather than replaying the
  // whole exchange. A finished exchange stays on its last line until all of its
  // queued words have been heard.
  speakAmbientThrough(current, true);
  if (ambient.finished) finishAmbientIfHeard();
}

/**
 * Moves the overheard marker and shows or hides it. The pure rule is the same
 * one the overheard panel uses (src/ambientplay.js): the exchange has lines and
 * at least one speaker is inside earshot — so the words appear exactly where
 * the marker does, never wider. The sphere parks above the nearer in-earshot
 * speaker; it is a full-tier draw call, so the low tier never shows it. While a
 * dialogue owns the frame the player is frozen and advanceAmbient() never runs,
 * so the marker is held rather than re-derived mid-sentence.
 */
function updateAmbientMarker() {
  const marker = environment.ambientMarker;
  if (!marker) {
    ambientMarkerAudible = false;
    return;
  }
  const audible = player.enabled && ambientAudible({
    lines: ambient.lines,
    cast: npcs,
    playerPosition: player.position
  });
  ambientMarkerAudible = audible;
  if (!audible) {
    marker.visible = false;
    return;
  }
  const speakers = exchangeSpeakers(ambient.lines, npcs)
    .filter((entry) => speakerDistance(entry.group.position, player.position) <= AMBIENT_EARSHOT);
  if (!speakers.length) {
    // ambientAudible() found one; exchangeSpeakers() could not place one (a
    // junk position). A marker above nobody is worse than none.
    marker.visible = false;
    return;
  }
  let near = speakers[0];
  for (const entry of speakers) {
    if (speakerDistance(entry.group.position, player.position)
      < speakerDistance(near.group.position, player.position)) {
      near = entry;
    }
  }
  const position = near.group.position;
  marker.position.set(
    Math.min(24, Math.max(-24, position.x)),
    0.85,
    Math.min(24, Math.max(-24, position.z))
  );
  // Full tier only: the sphere is an extra draw call the low tier drops.
  marker.visible = environment.quality === 'full';
}

// --- Loop ----------------------------------------------------------------
const clock = new THREE.Clock();
let hudTimer = 0;
// The area the player occupied on the previous frame, for the Gate Tally's
// crossing detection. Seeded to the starting area so the first frame cannot
// count as a walk.
let prevArea = 'plaza';
// The last position reported to the crowd bed. The bed fades with distance from
// the lane, so it only needs re-reporting once the player has actually moved a
// little; re-fading every frame would cancel and reschedule the ramp endlessly.
let lastListener = null;
const LISTENER_STEP = 0.3;

// Round 247: the rain bed rides the weather pulse the streaks and splashes ride,
// so main.js reports the clock to the soundscape. setRain() schedules a fade on
// the audio thread; re-reporting every frame would cancel and reschedule that
// ramp endlessly, so like the crowd bed it is only sent when the clock has
// moved on by a quarter second (a forced setClock() jumps straight past that).
let lastRainSecond = null;
const RAIN_REPORT_STEP = 0.25;
// Round 256: the wetness the player's own footsteps read. The ground at the
// player's feet takes the open-sky wetness, except under the lane canopy where
// raincover.js scales it by the covered factor -- the roof the sound, HUD and
// describe key already name now reaches the steps and the saved step wetness.
function playerGroundWetness(seconds) {
  try {
    const p = player && player.position;
    return groundWetness(seconds, p ? p.x : NaN, p ? p.z : NaN);
  } catch { return surfaceWetness(seconds); }
}
function reportRain(seconds) {
  if (!sound || typeof sound.setRain !== 'function') return;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return;
  if (lastRainSecond !== null && Math.abs(seconds - lastRainSecond) < RAIN_REPORT_STEP) return;
  lastRainSecond = seconds;
  try { sound.setRain(seconds); } catch { /* audio is optional */ }
  // Round 248: the ground's wetness rides the same clock, so footsteps on the
  // soaked paving read wetter. Same quarter-second gate as the rain bed.
  // Round 256: reported for the player's spot, so the saved step wetness
  // follows the roof when the player walks under the canopy. The per-step call
  // below re-reads the position anyway; this keeps the debug hook honest too.
  try { if (typeof sound.setStepWetness === 'function') sound.setStepWetness(playerGroundWetness(seconds)); } catch { /* audio is optional */ }
}

// Round 253: the canopy's eave drip ticks. Each frame reports the clock span
// it just covered, and the pure module returns the few ticks due inside it; the
// span is capped at DRIP_SOUND_MAX_WINDOW so a forced setClock() jump (or a
// long pause) re-bases the pointer instead of bursting stale ticks at once.
let lastDripSecond = null;
const dripVoices = eaveDripVoices();
function reportDripTicks(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return;
  const from = lastDripSecond;
  lastDripSecond = seconds;
  if (from === null || !sound.started || !sound.enabled) return;
  const d = seconds - from;
  if (!(d > 0) || d > DRIP_SOUND_MAX_WINDOW) return;
  let events = [];
  try {
    events = eaveDripEvents({
      from, to: seconds, seconds, voices: dripVoices,
      listener: { x: player.position.x, z: player.position.z },
      yaw: player.yaw, muted: !sound.enabled, volume: sound.volume(), phase: sound.phase
    });
  } catch { events = []; }
  for (const ev of events) {
    try { sound.drip({ gain: ev.gain, pan: ev.pan, pitch: ev.pitch }); } catch { /* audio is optional */ }
  }
}

let lastFrameMs = 16;
function frame() {
  // Round 199: a frame no UI state can act on renders but does not advance the
  // world. While a conversation or the pause sheet owns the frame, the player
  // is frozen and the camera is held, so the clock, sky, clouds, NPCs, audio
  // fades and step sounds would all run for nothing — and a paused machine's
  // frame time must not feed the adaptive controllers, which read it as
  // hardware speed. The render call below is unconditional so the sheet stays
  // composited over a stable scene, and the world resumes at the same clock it
  // paused on the frame the sheet closes.
  const mode = frameMode(player.frozen, !dialogueEl.hidden, !touchPause.hidden);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  updateGuidedTravel();
  if (mode.advance) {
  player.update(dt);

  // Footsteps: distance-driven, so pushing into a wall is silent and half-speed
  // walking gives half the steps. Cadence rises with speed (walk vs run).
  if (started && sound.started) {
    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    const steps = stepClock.advance(speed, dt);
    if (steps > 0) {
      for (let i = 0; i < steps; i += 1) {
        // `stride` is the ground this walker covers per step, so the step's timbre
        // follows pace: the same step clock that decides *when* a foot lands now
        // also tells the sound how heavy it should be. A run is faster and
        // brighter; a slow creep is darker. `variant` still alternates which foot.
        sound.step({
          speed,
          walkSpeed: WALK_SPEED_EXPORT,
          variant: i % 2,
          stride: STEP_REFERENCE.stride,
          surface: surfaceAt(player.position.x, player.position.z),
          // Round 256: the step's timbre follows the ground under the foot --
          // soaked in the open, damp under the lane canopy (raincover.js).
          wetness: playerGroundWetness(clockSeconds)
        });
      }
    }
    // Reset the accumulator when the player stops, so the next step lands on a
    // fresh stride rather than mid-stride.
    if (speed < STEP_MIN_SPEED) stepClock.reset();
  }

  clockSeconds = wrapClock(clockSeconds + dt);
  syncPhase();
  // Round 164: breathe the lane pools on their seeded shimmer clock. Done here,
  // outside syncPhase(), so a dt that is only in scope in frame() is used and
  // the non-frame syncPhase() call sites (boot, setClock) stay safe.
  if (environment.updateLaneDapple) environment.updateLaneDapple(dt);
  // Fog follows a smooth curve over the whole cycle rather than the per-phase
  // constants applyPhase() installs, so the distance haze never steps at a
  // phase boundary. applyPhase() still sets the baseline (so a single forced
  // phase looks right immediately); this keeps it breathing between keyframes.
  // The ridge is tinted from the same curve so the skyline tracks the fog
  // instead of snapping once per phase; paintHorizon() ignores a curve that has
  // not moved and drops the blend entirely on the low tier, so this is free
  // most frames and costs nothing on a struggling phone.
  const skyCurve = applyAtmosphere(environment, clockSeconds);
  if (environment.paintHorizon) environment.paintHorizon(skyCurve);
  // Round 132: the visible disc, key light and contact shadows now ride the
  // same curve as the fog. A forced clock reads the curve in this tick.
  if (environment.applySunCurve) environment.applySunCurve(sunAt(clockSeconds), environment.quality);
  // Round 133: the moon disc and the moonlight key share one continuous path,
  // so a forced clock reads both in this tick and they can never drift apart.
  // Round 136: the disc opacity also blends across phase boundaries, so the
  // clock rides along for the exact boundary sample.
  if (environment.applyMoonCurve) environment.applyMoonCurve(moonAt(clockSeconds), environment.quality, clockSeconds);
  // Round 134: the star field blends across phase boundaries, so a forced
  // clock paints the blended opacity in this tick rather than the phase
  // anchor applyPhase() installed.
  if (environment.paintStars) environment.paintStars(clockSeconds);
  // Round 135: clouds and fireflies blend across phase boundaries too.
  if (environment.paintCloudsAt) environment.paintCloudsAt(clockSeconds);
  if (environment.paintFirefliesAt) environment.paintFirefliesAt(clockSeconds);
  // Round 123: rain is clock-shaped and wetness follows it, so the shower and
  // the damp stone must repaint every frame. syncPhase() returns early when the
  // phase is unchanged, so without this the rain froze at one pulse per phase
  // and the ground never dried between showers.
  if (environment.paintWeather) environment.paintWeather(clockSeconds);
  // Round 247: what the player can see falling, they can hear too.
  reportRain(clockSeconds);
  // Round 253: the eave drips' tick, paced by the same clock window.
  reportDripTicks(clockSeconds);
  // Round 75: the fountain's ripples travel. One call, after the phase has
  // settled so a phase jump cannot leave the surface on the wrong tick.
  if (environment.updateWater) environment.updateWater(dt);
  // Round 85: the star field twinkles once per frame, next to the water it
  // shares the sky with.
  if (environment.updateStars) environment.updateStars(dt);
  // Round 88: the cloud layer drifts once per frame.
  if (environment.updateClouds) environment.updateClouds(dt);
  // Round 98: the near passer clouds drift with the same frame, and skip
  // themselves entirely when the layer is off (low tier, or night).
  if (environment.updatePassers) environment.updatePassers(dt);
  // Round 90: the meadow leans in the same wind field, once per frame (full
  // tier only -- setQuality switches the sway off on low).
  if (environment.updateMeadow) environment.updateMeadow(dt);
  // Round 91: the bunting and banner cloth flutter once per frame (full tier).
  if (environment.updateFlutter) environment.updateFlutter(dt);
  // Round 128: the tree canopies lean and turn in the same wind field (full
  // tier only -- setQuality puts them back upright on low).
  if (environment.updateCanopies) environment.updateCanopies(dt);
  // Round 91: the night firefly field drifts and blinks once per frame.
  if (environment.updateFireflies) environment.updateFireflies(dt);
  // Round 92: the daytime bird flock orbits and flaps, and the chimney columns
  // climb. Both are instanced-quad passes and both stop on the low tier.
  if (environment.updateBirds) environment.updateBirds(dt);
  if (environment.updateSmoke) environment.updateSmoke(dt);
  // Round 93: the daytime butterflies and the drifting dust motes are per-frame
  // instanced passes; both stop on the low tier. The lit windows are not a
  // per-frame pass -- their schedule only moves when a bedtime passes, so the
  // call is cheap and the guard lives inside updateWindows.
  if (environment.updateButterflies) environment.updateButterflies(dt);
  if (environment.updateMotes) environment.updateMotes(dt);
  if (environment.updateWindows) environment.updateWindows(nightFraction(clockSeconds));
  if (environment.paintWindowSpill) environment.paintWindowSpill(environment.phase, nightFraction(clockSeconds));
  if (environment.paintWindowBleed) environment.paintWindowBleed(environment.phase, nightFraction(clockSeconds));
  if (environment.paintRoomGlow) environment.paintRoomGlow(environment.phase, nightFraction(clockSeconds));
  if (environment.paintWetStreak) environment.paintWetStreak(environment.phase, nightFraction(clockSeconds));
  if (environment.paintLampHalo) environment.paintLampHalo(environment.phase, nightFraction(clockSeconds));
  if (environment.paintMoonHalo) environment.paintMoonHalo(environment.phase, nightFraction(clockSeconds));
  if (environment.updateIvy) environment.updateIvy(dt);
  if (environment.updateSpray) environment.updateSpray(dt);
  if (environment.updateMist) environment.updateMist(dt);
  if (environment.updateHaze) environment.updateHaze(dt);
  if (environment.updateRain) environment.updateRain(dt);
  // Round 94: fountain ripples travel, night moths orbit the lantern heads, puddles
  // shimmer and roof shingles are static (paint only).
  if (environment.updateRipples) environment.updateRipples(dt);
  if (environment.updateMoths) environment.updateMoths(dt);
  if (environment.updatePuddles) environment.updatePuddles(dt);
  // Round 126: rain splash rings expand and fade from their impact sites.
  if (environment.updateSplashes) environment.updateSplashes(dt);
  // Round 252: the lane canopy's eave drips run their bead clocks.
  if (environment.updateDrips) environment.updateDrips(dt);
  // Round 95: the wildflower and reed clumps sway in the same wind field. Both
  // are per-frame instanced passes and both stop on the low tier.
  if (environment.updateWildflowers) environment.updateWildflowers(dt);
  if (environment.updateReeds) environment.updateReeds(dt);
  updateNPCs(npcs, dt, player.position);
  // NPC footsteps: distance-driven, surface-aware, attenuated by distance from
  // the player. Runs after updateNPCs so the walking flag and positions reflect
  // this frame's movement. Only plays when the soundscape has started.
  if (started && sound.started) {
    const npcStepEvents = collectNpcSteps({
      npcs: npcs.map((n) => ({
        id: n.id,
        x: n.group.position.x,
        z: n.group.position.z,
        walking: n.walking,
        speed: n.walking ? 1.4 : 0,
        walkSpeed: 1.4
      })),
      playerPosition: { x: player.position.x, z: player.position.z },
      dt,
      state: npcStepState,
      surfaceAtFn: surfaceAt,
      stride: NPC_STEP_STRIDE,
      minSpeed: NPC_STEP_MIN_SPEED
    });
    const listenerSpot = { x: player.position.x, z: player.position.z };
    for (const ev of npcStepEvents) {
      if (ev.gainScale <= 0) continue;
      // Stereo placement from the same pure module the debug hook reads, so the
      // check and the mixer cannot disagree. The yaw is the player's facing, not
      // the camera's pitch-adjusted look, because a head tilted down should not
      // move a villager across the stereo field.
      const placement = stepPan(listenerSpot, { x: ev.x, z: ev.z }, player.yaw);
      sound.step({
        speed: ev.speed,
        walkSpeed: ev.walkSpeed,
        variant: ev.variant,
        // collectNpcSteps reports the villager's own gait length, and the
        // soundscape's step() derives the pace timbre from it exactly once. A
        // plodding villager reads as heavier than a player running through the
        // same square because the pure maths sees the same numbers both ways.
        stride: ev.stride,
        surface: ev.surface,
        gainScale: ev.gainScale,
        pan: placement.pan
      });
      noteNpcPan(ev.id, ev.x, ev.z, placement.pan);
    }
  }
  checkTerraceView();
  checkDuskWatch();
  // After the readings check on purpose: a frame that records a reading toasts
  // the owed list itself, and marks the one-time hint spent, so the hint below
  // stays quiet and the player never sees the two owed lists back to back.
  checkLaneWake();
  checkPorterRound();
  checkMapReadings();
  checkMapHint();
  maybeStartAmbient(dt);
  advanceAmbient(dt);
  updateAmbientMarker();

  for (const npc of npcs) {
    const near = nearestInteractable?.npc === npc;
    npc.marker.rotation.y += dt * (near ? 2.2 : 0.6);
    npc.marker.position.y = 2.15 + Math.sin(performance.now() / 500 + npc.group.position.x) * 0.05;
    npc.marker.material.emissiveIntensity = near ? 1.8 : 0.9;
    npc.marker.visible = true;
  }

  syncPickups();
  refreshHint();
  refreshTouchInteract();

  // Track which area the player is in every frame, so area-gated UI and tests
  // see the change immediately rather than on the next throttled HUD refresh.
  const area = areaAt(player.position.x, player.position.z) || 'outside';
  if (document.body.dataset.area !== area) {
    document.body.dataset.area = area;
    // The market lane has its own low bed; everywhere else it fades out.
    sound.setArea(area);
    if (started) announceArea(area);
  }
  // The crowd bed follows the player by distance, not just the area label: it is
  // full inside the lane and fades to silence a few metres outside, so walking
  // towards the gate starts to hear the market before crossing it. We only
  // re-report on real movement to avoid rescheduling the fade every frame.
  if (sound && typeof sound.setListenerPosition === 'function') {
    const lx = player.position.x;
    const lz = player.position.z;
    if (!lastListener
      || Math.abs(lx - lastListener.x) > LISTENER_STEP
      || Math.abs(lz - lastListener.z) > LISTENER_STEP) {
      lastListener = { x: lx, z: lz };
      try { sound.setListenerPosition(lx, lz); } catch { /* ignore */ }
    }
  }

  // The Gate Tally: the act is the walk. Stepping from the plaza through the
  // north gate into the lane while carrying Halden's tally is the count he
  // asked for, so the chore cannot be paid for by talk alone. Halden stands in
  // the plaza, so the outward crossing is the only one a player can make after
  // taking the tally; one crossing is enough.
  if (questStatus(state, 'tally') === 'started' && document.body.dataset.area === 'lane' && prevArea === 'plaza') {
    const walked = walkTally(state);
    if (walked.changed) {
      toast(walked.message);
      announce(walked.message);
      autoSave();
    }
  }
  prevArea = area;
  } // end the mode.advance world update: frozen frames render, but do not advance

  hudTimer += dt;
  if (hudTimer > 0.2) {
    hudTimer = 0;
    if (started) refreshHUD();
  }

  renderer.render(scene, camera);

  // The first rendered frame is the earliest safe moment to prefilter the
  // environment map: shaders are compiled, and this is where the "no idle slot
  // ever arrives" fallback starts (see ensureFirstEnvironmentMap).
  if (!firstFrameRendered) {
    firstFrameRendered = true;
    ensureFirstEnvironmentMap();
  }

  // Adapt resolution from the real frame time, not the clamped game delta. The
  // first few frames are dropped by the controller itself so shader compiles do
  // not count against the machine. A frozen frame is skipped entirely: the
  // machine paused, not the hardware, so its frame time says nothing about
  // either controller's target.
  lastFrameMs = rawDt * 1000;
  if (!mode.frozen) {
  if (adaptiveResolution) {
    // If a frame is catastrophically long, shed resolution immediately instead
    // of waiting for the smoothed average to catch up.
    if (shouldPanicShed(lastFrameMs, resolution.ratio <= MIN_RATIO)) {
      // Go through the controller so its reported ratio stays truthful.
      applyResolution(resolution.force(MIN_RATIO));
    } else {
      applyResolution(resolution.sample(lastFrameMs));
    }
  }
  // Quality only gets a vote once resolution is spent. Feeding it the same
  // smoothed frame time keeps the two controllers in agreement about how slow
  // this machine is, and the tier's own hysteresis stops it flapping.
  if (adaptiveQuality) {
    const atFloor = resolution.ratio <= MIN_RATIO;
    applyQuality(quality.sample(atFloor ? resolution.smoothed : NaN));
  }
  }

  requestAnimationFrame(frame);
}

// Set when the world was stopped because the tab or app went away, so coming back
// knows whose job it is to un-stop it.
let frozenByVisibility = false;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!started) return;
    if (touchState.active) {
      // Do not tear down an open conversation: a phone user checking a message
      // should find their dialogue where they left it. Just stop the world.
      player.setMoveInput(0, 0);
      frozenByVisibility = true;
      player.frozen = true;
    } else if (player.enabled) {
      document.exitPointerLock?.();
    }
    return;
  }

  // Coming back. This branch used to be missing entirely, so on a phone the app
  // froze the player on background and never unfroze them: the game was silently
  // stuck, with no pause sheet to resume from. Only undo a freeze we applied, and
  // leave the world stopped if a conversation or the pause sheet owns it.
  if (!frozenByVisibility) return;
  frozenByVisibility = false;
  if (!dialogueEl.hidden || !touchPause.hidden) return;
  player.frozen = false;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

syncPhase(true);
refreshHUD();
frame();

// Exposed for the browser smoke test.
window.amazingAdventure = {
  version: VERSION,
  buildName: BUILD_NAME,
  releaseChannel: RELEASE_CHANNEL,
  entryPoint: ENTRY_POINT,
  // A dashboard can read this to learn how to serve the preview.
  manifest: buildManifest(),
  player,
  npcs,
  renderer,
  scene,
  camera,
  environment,
  // The paved surface under a point, which is not the same as the walking floor:
  // the plaza disc, the lane floor and the terrace stand at three different
  // heights. Round 105 places every ground overlay on it, so the browser suite
  // can recompute where a decal should have gone instead of pinning one height.
  surfaceHeightAt,
  surfaceAt,
  npcFootsteps: {
    state: () => npcStepState,
    config: () => ({ stride: NPC_STEP_STRIDE, minSpeed: NPC_STEP_MIN_SPEED }),
    // Debug hooks for the stereo checks (Round 163). panOf answers "where would a
    // sound at this world point sit for the player right now", from the same pure
    // stepPan the frame loop uses, so a check can compare a real scheduled step
    // against the maths without starting audio. Total: junk reports 0.
    panOf: (x, z) => {
      try {
        return stepPan({ x: player.position.x, z: player.position.z }, { x, z }, player.yaw).pan;
      } catch { return 0; }
    },
    // The most recent villager steps and the pan each was given. Only steps that
    // really reached the mixer are recorded, and only when sound has started, so
    // an empty log means "no villager stepped audibly", not "panning is off".
    panLog: () => ({ count: npcPanCount, entries: npcPanLog.slice() })
  },
  // The pure stereo maths itself, for a check that wants to compare the hook
  // above against the module rather than against a hard-coded number.
  stepPan: (listener, source, yaw) => stepPan(listener, source, yaw),
  // Round 164: the pure lane-lantern pool maths, for a browser check that wants
  // to compare the painted field against the module rather than a constant.
  lanternPool: {
    lanternPools,
    lanternPoolStrength,
    lanternPoolShimmer,
    lanternPoolLit,
    lanternPoolAmount,
    lanternPoolEnabled,
    LANTERN_POOL_MAX_OPACITY,
    LANTERN_POOL_SHIMMER_DEPTH
  },
  // Round 217: the pure time sentence, so a check can compare the describe key
  // against the module rather than a hard-coded string.
  timeSentence: (seconds, opts) => timeSentence(seconds, opts),
  // Round 165: the pure plaza-fountain water bed maths, for a browser check
  // that wants to compare the hook against the module rather than a constant.
  fountainWater: {
    fountainWaterGain,
    fountainWaterPhaseGain,
    FOUNTAIN_MAX_GAIN,
    FOUNTAIN_MAX_HEAR_DISTANCE
  },
  // Round 167: the pure audible-cue rule for overheard exchanges, so a browser
  // check can compare the hook against the module rather than a constant.
  ambientCue: {
    canAmbientCue,
    AMBIENT_CUE,
    AMBIENT_CUE_GAIN,
    AMBIENT_CUE_RANGE
  },
  // Round 168: the lane-workspot framing rule for overheard words, plus the
  // decision from the panel's last render, so a browser check can compare the
  // hook against the module without guessing.
  laneCarries: {
    laneCarries,
    CARRIES_LINE,
    CARRIES_RANGE,
    LANE_CARRIES_SPOTS
  },
  // Round 169: the lane-help rule and its state mutators, exposed so a browser
  // check drives the same functions the player does rather than copies of them.
  laneHelp: {
    LANE_HELP_SPOTS,
    LANE_HELP_ITEM,
    laneHelpSpot,
    laneHelpAt,
    laneHelpDone,
    canLendHand,
    lendHand,
    spendLaneFavour,
    laneHelpHint,
    laneHelpPoint,
    hint: () => laneHelpHint(state, player.position)
  },
  // Round 267: the one-time use of Oswin's rope on the lane's middle bunting
  // strand, exposed so a browser check drives the same functions the player does.
  buntingRepair: {
    BUNTING_REPAIR_ITEM,
    BUNTING_REPAIR_FLAG,
    BUNTING_REPAIR_LINE,
    buntingRepairPoint,
    buntingRepairAt,
    buntingRepairDone,
    canHitchRope,
    hitchRope,
    buntingRepairHint,
    perform: () => performHitchRope(),
    hint: () => buntingRepairHint(state, player.position)
  },
  // Round 287: the one-time coin toss into the plaza fountain, exposed so a
  // browser check drives the same functions the player does rather than copies.
  fountainWish: {
    FOUNTAIN_WISH_FLAG,
    FOUNTAIN_WISH_COST,
    FOUNTAIN_WISH_LINE,
    FOUNTAIN_WISH_ALREADY_LINE,
    FOUNTAIN_WISH_BROKE_LINE,
    fountainWishDone,
    canTossCoin,
    tossCoin,
    fountainWishHint,
    perform: () => performTossCoin(),
    hint: () => fountainWishHint(state),
    coinVisible: () => Boolean(environment.fountainCoinVisible)
  },
  // Round 171: the lane-favour consumer, exposed for a browser check that drives
  // the same functions the dialogue choice runs rather than a copy.
  laneVouch: {
    canVouchForYou,
    vouchReached,
    wrenVouchesForYou,
    LANE_VOUCH_REWARD,
    LANE_VOUCH_FLAG
  },
  // Round 186: the favour wording itself, exposed so a browser check can compare
  // the panel against the module rather than a copy.
  perks: {
    PERK_ORDER,
    PERKS,
    perkItems,
    perkName,
    owedPerks,
    perkChanges
  },
  // Round 170: the ordering rule itself, so a check can ask the live game why
  // the hint named what it did instead of re-implementing the sort.
  interactOrder: {
    ONE_SHOT_KINDS,
    interactPriority,
    orderInteractables
  },
  overheardFrame: () => ({ ...overheardFrame }),
  // Test-only seam: stage a known ambient exchange and render it through the real
  // panel path, so a browser check can assert that the lane caption actually lands
  // in the DOM without waiting on the real conversation scheduler. Not part of the
  // public gameplay surface.
  debugRenderOverheard: (lines) => {
    ambient.lines = Array.isArray(lines) ? lines : [];
    ambient.speakerIds = ambient.lines.length ? [ambient.lines[0].speakerId] : [];
    ambient.index = 0;
    ambient.spokenIndex = -1;
    ambient.finished = false;
    ambient.timer = 0;
    renderAmbient();
  },
  // Lets a test (or a bug report) ask what actually shipped rather than guessing.
  assetState: () => environment.assetState,
  assetsReady: () => assetsReady,
  // Resolves once every environment map built so far has been applied. Tests
  // await this instead of guessing how many frames PMREM needs.
  environmentMapReady: () => envMapReady,
  environmentMapsBuilt: () => envMapsBuilt,
  // Builds the current phase's map synchronously, for checks that need the
  // final look in the same tick rather than after an idle callback.
  buildEnvironmentMapNow: () => {
    pendingEnvPhase = currentPhase;
    return buildPendingEnvironmentMap();
  },
  // Round 283: the "Begin again" control, exposed so a browser check drives the
  // same arming and restart the buttons do rather than a copy.
  restart: {
    hasProgress: () => hasProgress(state),
    offer: () => restartOffer(state, restartArmed),
    press: () => pressBeginAgain(),
    begin: () => pressBeginAgain()
  },
  saves,
  getState: () => state,
  setState: (next) => {
    state = next;
    refreshHUD();
  },
  interactables: () => interactables(),
  getClock: () => ({ seconds: clockSeconds, phase: phaseAt(clockSeconds).id }),
  // The fog curve, as the game actually computed it this frame.
  atmosphere: () => atmosphereAt(clockSeconds),
  setClock: (seconds) => {
    clockSeconds = wrapClock(seconds);
    syncPhase(true);
    refreshHUD();
  },
  checkTerraceView,
  checkMapHint,
  terraceSeen: () => seenTerrace(state),
  // Sable's fourth-map errand, read from the live game: the reading the clock is
  // in right now, the reading the frame loop last saw, and how many of the four
  // the player has recorded. A browser check drives the real frame path instead
  // of re-implementing the dawn rule.
  mapReadings: () => ({
    status: questStatus(state, 'maps'),
    reading: mapReadingAt(clockSeconds),
    last: lastMapReading,
    seen: drawnCount(state),
    missing: missingReadings(state)
  }),
  checkMapReadings,
  restOnBench,
  refreshHUD,
  // The journal toggle itself, so a check opens the panel through the same
  // handler both keys call rather than by unhiding a node behind the game's back.
  toggleJournal,
  ambient,
  isDialogueOpen: () => !dialogueEl.hidden,
  resetAmbient,
  renderAmbient,
  advanceAmbient,
  // Round 244: what the overheard marker is showing, read from the same pure
  // earshot rule the frame loop applies — a browser check holds the mesh and
  // this answer to one radius. EARSHOT_RANGE is the panel's own rule so words
  // and marker can never disagree about where talk starts.
  ambientPlay: {
    audible: () => ambientMarkerAudible,
    EARSHOT_RANGE: AMBIENT_EARSHOT
  },
  getDialogue: () => (activeNode ? { speaker: activeNode.speaker, text: activeNode.text, choices: activeNode.choices?.map((c) => c.label) ?? [] } : null),
  // The dialogue footnote as rendered, so a browser check can hold the visible
  // keys to the module's answer and to the node's real choice count.
  dialogueFoot: () => {
    try {
      return {
        hidden: dialogueFoot?.hidden ?? true,
        text: dialogueFoot?.textContent?.trim() ?? '',
        choices: activeNode?.choices?.length ?? 0
      };
    } catch { return { hidden: true, text: '', choices: 0 }; }
  },
  choose: (index) => choose(index),
  KEY_SPOT,
  // The wick round's hotspot, so a check can stand at it and ask the game
  // which interactable answers, rather than hard-coding the coordinate.
  WICKS_SPOT,
  TERRACE,
  areaAt: () => areaAt(player.position.x, player.position.z),
  // Round 250: the HUD clock pill's weather slot as the player sees it --
  // text, visibility and the area the phrase was picked for -- from the same
  // hudweather.js rule refreshHUD paints with. Total: junk reads as dry.
  weatherHUD: () => {
    try {
      return {
        text: weatherHUDText(clockSeconds, areaAt(player.position.x, player.position.z) || 'plaza', player.position),
        visible: weatherHUDVisible(clockSeconds),
        area: areaAt(player.position.x, player.position.z) || 'plaza'
      };
    } catch {
      return { text: '', visible: false, area: 'plaza' };
    }
  },
  describe: () => describeState(state, areaAt(player.position.x, player.position.z) || 'outside', nearestInteractable, clockSeconds, { onTerrace: onTerrace(player.position.x, player.position.z), spot: player.position }),
  compassTargets,
  announceNearby,
  announceRouteTo,
  startGuidedTravel,
  stopGuidedTravel,
  guidedState: () => (guided ? { target: guided.target.id, index: guided.index, total: guided.path.length } : null),
  navigationGrid,
  announce,
  // Exposed so tests can drive the same announcement path production uses,
  // rather than re-implementing the diff and testing the copy.
  withAnnouncements,
  srLiveText: () => srLive.textContent,
  srAlertText: () => srAlert.textContent,
  isGateOpen: () => isGateOpen(state),
  syncGate,
  syncPickups,
  LANE_LIGHTING_POST,
  laneLightingStatus: () => laneLightingStatus(state, phaseAt(clockSeconds).id),
  laneLanternsShouldGlow: () => laneLanternsShouldGlow(state, phaseAt(clockSeconds).id),
  performLaneLighting,
  performWicksTrim,
  // What the plaza lamps are actually showing right now, so a browser check can
  // prove the wick round's payoff without reaching into the scene graph: the
  // rule's answer plus the numbers the four PointLights carry.
  plazaGlow: () => ({
    ...(environment.plazaGlow || { trimmed: false, lightScale: 1, emissiveScale: 1 }),
    lampIntensity: environment.lamps?.[0]?.light?.intensity ?? null,
    lampEmissive: environment.lamps?.[0]?.mesh?.material?.emissiveIntensity ?? null
  }),
  nightLightWork,
  save: saveGame,
  touch: {
    get active() { return touchState.active; },
    get rootHidden() { return touchRoot.hidden; },
    get moveInput() { return { ...player.moveInput }; },
    enter: beginTouchMode,
    pause: showTouchPause,
    interact: () => {
      if (nearestInteractable) {
        nearestInteractable.run();
        refreshHint();
        refreshTouchInteract();
        return true;
      }
      // Programmatic interact with nothing in reach speaks the same sentence a
      // tap would have, so a screen-reader user hears the answer either way.
      const nearby = nearestNPCOutsideTalkRange();
      toastAndSpeak(useMissed({ nearbyName: nearby?.name, device: 'touch' }), useMissed({ nearbyName: nearby?.name, device: 'touch' }));
      refreshTouchInteract();
      return false;
    },
    get interactLabel() { return touchInteract.hidden ? null : touchInteract.textContent; },
    /** Recomputes what the thumb button offers right now.
     *  The frame loop calls this every tick; tests and touch handlers call it
     *  directly so the label never depends on frame timing. */
    refresh() {
      refreshHint();
      refreshTouchInteract();
      return touchInteract.hidden ? null : touchInteract.textContent;
    },
    forceTouch: (on) => { touchState.forceTouch = Boolean(on); }
  },
  audio: {
    get enabled() { return sound.enabled; },
    get started() { return sound.started; },
    get phase() { return sound.phase; },
    stop: () => { try { sound.stop(); return true; } catch { return false; } },
    volume: () => { try { return sound.volume(); } catch { return 0.7; } },
    play: (name) => cue(name),
    playScaled: (name, gain) => { try { return sound.playScaled?.(name, gain); } catch { return false; } },
    step: (opts) => { try { return sound.step(opts); } catch { return false; } },
    get area() { return sound.area; },
    setArea: (area) => { try { return sound.setArea(area); } catch { return null; } },
    get listener() { return sound.listener; },
    setListenerPosition: (x, z) => { try { return sound.setListenerPosition(x, z); } catch { return null; } },
    // Debug hook: the timbre of the last real footsteps, from the recording the
    // soundscape keeps when it schedules one. A step that was silent (muted,
    // unstarted, no buffer) is deliberately absent, so a check can tell "the
    // step was played and chose this cut-off" from "the step never happened".
    // Total: a missing hook reports empty rather than throwing.
    stepLog: () => {
      try {
        return typeof sound.stepLog === 'function' ? sound.stepLog() : { count: 0, entries: [] };
      } catch { return { count: 0, entries: [] }; }
    },
    clearStepLog: () => {
      try {
        if (typeof sound.clearStepLog === 'function') sound.clearStepLog();
      } catch { /* a broken hook must never break the caller */ }
    },
    // Debug hook: the cue names actually requested through play(), for the same
    // reason as stepLog.
    cueLog: () => {
      try {
        return typeof sound.cueLog === 'function' ? sound.cueLog() : { count: 0, entries: [] };
      } catch { return { count: 0, entries: [] }; }
    },
    clearCueLog: () => {
      try {
        if (typeof sound.clearCueLog === 'function') sound.clearCueLog();
      } catch { /* a broken hook must never break the caller */ }
    },
    // Round 253: the eave drip ticks actually scheduled (count + latest entries)
    // and the one-shot drip path, for checks that need a real schedule.
    drip: (opts) => { try { return sound.drip(opts); } catch { return false; } },
    dripLog: () => {
      try {
        return typeof sound.dripLog === 'function' ? sound.dripLog() : { count: 0, entries: [] };
      } catch { return { count: 0, entries: [] }; }
    },
    clearDripLog: () => {
      try {
        if (typeof sound.clearDripLog === 'function') sound.clearDripLog();
      } catch { /* a broken hook must never break the caller */ }
    },
    // Debug hook: the eave drip tick the pure module asks for at the player's
    // spot, from eavedripsound.js's own voices and rules (no AudioContext). Total:
    // junk reports 0 or [], never throws.
    eaveDrip: {
      voices: () => dripVoices.length,
      gain: (seconds) => {
        try {
          const t = seconds === undefined ? (lastRainSecond ?? clockSeconds) : seconds;
          let total = 0;
          const listener = { x: player.position.x, z: player.position.z };
          for (const v of dripVoices) {
            total += eaveDripGain(v, listener, {
              seconds: t, muted: !sound.enabled, volume: sound.volume(), phase: sound.phase
            });
          }
          return total;
        } catch { return 0; }
      },
      events: (from, to) => {
        try {
          return eaveDripEvents({
            from, to, seconds: to, voices: dripVoices,
            listener: { x: player.position.x, z: player.position.z },
            yaw: player.yaw, muted: !sound.enabled, volume: sound.volume(), phase: sound.phase
          });
        } catch { return []; }
      }
    },
    // Debug hook: the crowd-bed gain the player's current spot asks for, from the
    // same pure modules audio.js drives its bed with. Lets a bug report or a
    // browser check read the number without starting audio (which needs a
    // gesture). Muted is folded in so "sound off" reads as silence.
    //
    // The number is the bed gain at the default full volume: the soundscape's
    // master gain node scales everything by its stored volume (0.7 at startup),
    // so the audible bed is this value times api.audio's master, not this value
    // alone. The hook deliberately excludes the master so it reads the pure
    // modules' answer rather than a mixer setting. Total: a broken position or
    // module never throws out of here, it reports 0.
    crowdMurmur: {
      // The lane-bed gain at the player's spot before the master volume:
      // distance falloff from crowd-murmur.js times the phase gain for the current
      // clock phase (day/dusk/night) times the north wall's occlusion from
      // occlusion.js, the same three factors audio.js's laneBedGainAt multiplies.
      // The distance call omits the lane rectangle and the ceiling, which
      // crowd-murmur.js defaults to exactly LANE and its own 0.03 cap, so the
      // product is laneBedGainAt's answer at volume 1. Behind the wall it is the
      // distance gain scaled down, never silenced.
      gain: () => {
        try {
          const distanceGain = crowdMurmurGain(player.position.x, player.position.z, { muted: !sound.enabled, phase: sound.phase });
          return distanceGain * murmurOcclusion(player.position.x, player.position.z, { lane: LANE });
        } catch { return 0; }
      },
      // Just the current phase scalar, so a check can read the phase factor
      // without depending on position or occlusion.
      phase: () => {
        try {
          return murmurPhaseGain(sound.phase);
        } catch { return 1; }
      },
      // Just the wall factor, so a check can tell "far away" from "behind stone".
      occlusion: () => {
        try {
          return murmurOcclusion(player.position.x, player.position.z, { lane: LANE });
        } catch { return 1; }
      }
    },
    // Debug hook: the rain bed gain the player's spot and the current clock
    // ask for, from rainbed.js (the same rule audio.js's setRain() fades to).
    // Read at the last clock second reported to the soundscape, so it answers
    // "what does the bed sound like right now" while the audio needs a gesture.
    // Total: a broken position or clock reports 0, never throws.
    rainBed: {
      gain: () => {
        try {
          return rainBedGain(lastRainSecond ?? clockSeconds, {
            muted: !sound.enabled,
            volume: sound.volume(),
            area: areaAt(player.position.x, player.position.z) || 'plaza',
            point: player.position
          });
        } catch { return 0; }
      },
      // Just the area's cover factor: 1 in the open, the covered factor in the lane.
      covered: () => {
        try {
          return rainCoverFactor(areaAt(player.position.x, player.position.z) || 'plaza', player.position);
        } catch { return 1; }
      }
    },
    // Round 248 debug hook: the wet-step shift the soundscape applies to a
    // surface's filter at a given wetness, from the pure wetstep.js. Total:
    // a broken surface or wetness reads as dry stone, never throws.
    wetStep: {
      shift: (surface, wetness) => {
        try {
          const base = surfaceEntry(surface);
          const shift = wetFootstep(base, wetness === undefined ? playerGroundWetness(lastRainSecond ?? clockSeconds) : wetness);
          return { cutoff: Number.isFinite(shift.cutoff) ? shift.cutoff : 0, q: Number.isFinite(shift.q) ? shift.q : 0, gain: Number.isFinite(shift.gain) ? shift.gain : 0, wet: shift.wet };
        } catch { return { cutoff: 0, q: 0, gain: 0, wet: 0 }; }
      },
      // Round 256: the wetness at the player's feet -- open-sky on the plaza,
      // the covered damp under the lane canopy.
      wetness: () => {
        try { return playerGroundWetness(lastRainSecond ?? clockSeconds); } catch { return 0; }
      }
    },
    // Debug hook: the plaza fountain's water bed gain at the player's spot, from
    // the same pure module. Total: never throws, reports 0 on a broken position.
    fountainWater: {
      gain: () => {
        try {
          return fountainWaterGain(player.position.x, player.position.z, { muted: !sound.enabled, phase: sound.phase });
        } catch { return 0; }
      },
      phase: () => {
        try {
          return fountainWaterPhaseGain(sound.phase);
        } catch { return 1; }
      }
    },
    toggle: () => { const on = sound.toggle(); syncSoundToggle(); announce(controlAnnouncement('sound', { on }), { urgent: false }); return on; },
    setEnabled: (on) => { const value = sound.setEnabled(on); syncSoundToggle(); announce(controlAnnouncement('sound', { on: value }), { urgent: false }); return value; }
  },
  recovery: {
    get lost() { return recovery.lost; },
    get attempts() { return recovery.attempts; },
    begin: (reason) => recovery.begin(reason),
    restored: () => recovery.restored(),
    message: () => recovery.message()
  },
  resolution: {
    get ratio() { return resolution.ratio; },
    get changes() { return resolution.changes; },
    get adaptive() { return adaptiveResolution; },
    setAdaptive(on) {
      adaptiveResolution = Boolean(on);
      localStorage.setItem(RESOLUTION_KEY, adaptiveResolution ? 'auto' : 'fixed');
      // Turning adaptive off pins the image at native sharpness. That has to go
      // through the controller rather than straight to the renderer: otherwise the
      // controller keeps reporting whatever ratio it last chose, and `resolution.ratio`
      // silently disagrees with the pixels actually being drawn. Anyone reading the
      // reported value — the HUD, a test, a future bug report — would be misled.
      if (!adaptiveResolution) applyResolution(resolution.force(basePixelRatio));
      return adaptiveResolution;
    }
  },
  castReady,
  quality: {
    get tier() { return quality.tier; },
    get changes() { return quality.changes; },
    get adaptive() { return adaptiveQuality; },
    /** Forces a tier and pins it, so a manual choice is not undone by the loop. */
    set(tier) {
      adaptiveQuality = false;
      localStorage.setItem(QUALITY_KEY, 'fixed');
      applyQuality(quality.force(tier));
      return quality.tier;
    },
    /** Hands control back to the frame loop, keeping the current tier. */
    setAdaptive(on) {
      adaptiveQuality = Boolean(on);
      localStorage.setItem(QUALITY_KEY, adaptiveQuality ? quality.tier : 'fixed');
      return adaptiveQuality;
    }
  },
  basePixelRatio
};
