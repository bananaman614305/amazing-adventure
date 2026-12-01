// Pure NPC footstep timing: decides when a walking villager's stride boundary is
// crossed, which surface they are on and how loud the step should be.
//
// Same contract as createStepClock in audio.js: distance-driven, not time-driven,
// so a half-pushed animation makes no sound and a stalled NPC never triggers.
// This module keeps no Three.js or DOM; the world layer feeds it plain {x,z,speed}
// descriptors and applies the returned events to the soundscape.
//
// The state is a plain object mapping npcId -> { travelled, variant } so the
// caller can own it across frames without a class. Mutating in place keeps the
// accumulator continuous between frames; resetting to 0 on stop avoids a backlog
// burst when the NPC resumes. The variant flips 0<->1 per emitted step so the
// caller can alternate foot timbre deterministically.

import { stepVariety } from './step-variety.js';

export const NPC_STEP_FULL_GAIN_DISTANCE = 2.0;   // metres: at or within this, gainScale = 1
export const NPC_STEP_MAX_HEAR_DISTANCE = 12.0;   // metres: at or beyond this, gainScale = 0
export const NPC_STEP_STRIDE = 1.25;              // metres per step, slightly shorter than player 1.35
export const NPC_STEP_MIN_SPEED = 0.4;            // m/s, ignore damping tail

/**
 * Linear falloff: distance <= FULL_GAIN_DISTANCE => 1, distance >= MAX_HEAR_DISTANCE => 0,
 * linear between. Non-finite/negative distance => 1 (treat as at player). Total.
 */
export function npcStepGainScale(distance) {
  const d = Number(distance);
  if (!Number.isFinite(d) || d <= NPC_STEP_FULL_GAIN_DISTANCE) return 1;
  if (d >= NPC_STEP_MAX_HEAR_DISTANCE) return 0;
  const span = NPC_STEP_MAX_HEAR_DISTANCE - NPC_STEP_FULL_GAIN_DISTANCE;
  return span > 0 ? 1 - (d - NPC_STEP_FULL_GAIN_DISTANCE) / span : 0;
}

/**
 * Per-NPC step clock state. Pure data, no classes required but a factory is fine.
 * createNpcStepState(npcIds) => state object
 * The state maps npcId -> { travelled: number }.
 * npcIds may be empty/missing; return an empty state. Unknown ids in collectNpcSteps
 * should be initialised on the fly.
 */
export function createNpcStepState(npcIds) {
  // A plain `{}` (not `Object.create(null)`) so the state is an ordinary object
  // callers and tests can deep-equal. Ids like "constructor" are a theoretical
  // collision, but NPC ids are authored names, not user input.
  const state = {};
  if (Array.isArray(npcIds)) {
    for (const id of npcIds) {
      if (id != null) state[id] = { travelled: 0, variant: 0 };
    }
  }
  return state;
}

/**
 * collectNpcSteps({ npcs, playerPosition, dt, state, surfaceAtFn, stride, minSpeed })
 *
 * npcs: array of { id: string, x: number, z: number, walking: boolean, speed?: number }
 *       - x,z are the NPC world position (use as provided)
 *       - walking: if false, reset that NPC's travelled accumulator to 0 and emit nothing
 *       - speed: m/s; if missing/non-finite, treat as 0
 * playerPosition: { x: number, z: number } (or {x,z} like object). If missing/non-finite, treat as origin.
 * dt: seconds. If non-finite or <= 0, return [] (no steps, no state mutation except maybe none).
 * state: object returned by createNpcStepState / previously mutated. Mutate in place by accumulating travelled.
 * surfaceAtFn: function(x,z) => surface name string. If missing/not a function, default to returning 'plaza'.
 * stride: default NPC_STEP_STRIDE. If non-finite/<=0 use NPC_STEP_STRIDE.
 * minSpeed: default NPC_STEP_MIN_SPEED. If non-finite/<=0 use NPC_STEP_MIN_SPEED.
 *
 * Each npc descriptor may also carry `stride` (metres per step). It is the length
 * the villager's own gait covers, and it feeds the pace/timbre maths; a missing,
 * non-finite or non-positive value falls back to NPC_STEP_STRIDE (villagers take
 * shorter strides than the player). This is separate from the top-level `stride`
 * argument, which only sets the distance accumulator that decides *when* a step
 * is emitted.
 *
 * Returns array of step events:
 *   { id, surface, gainScale, variant, speed, walkSpeed, stride, strideScale, pace }
 * - gainScale from npcStepGainScale(distance from player to NPC)
 * - surface from surfaceAtFn(npc.x, npc.z)
 * - variant: 0 or 1 alternating per emitted step globally in this call? Or per-npc? Either is fine as long as deterministic; prefer per-npc alternating based on step count (track variant in state as variant: 0|1, flip on each emitted step).
 * - speed: the npc speed passed in (sanitised)
 * - walkSpeed: the npc speed passed in as "walkSpeed" reference (use same value or 1.4 default) - actually better pass walkSpeed through; include walkSpeed in npc descriptor as optional, default 1.4.
 * - stride: the villager's own gait length (its descriptor `stride`, or
 *   NPC_STEP_STRIDE), reported raw. The sound layer re-derives the same pace maths
 *   from it, so pre-multiplying by strideScale here would apply the stride ratio
 *   twice and report a pace for a fictitious longer-legged villager.
 * - strideScale, pace: from stepVariety({ speed, walkSpeed, strideLength }) in
 *   src/step-variety.js, so the pure maths is never re-implemented here.
 *
 * Deterministic: same inputs + same state => same result and same state mutation.
 * Total: never throws.
 *
 * Each emitted step corresponds to crossing a stride boundary, same as createStepClock. travelled accumulates speed*dt when walking && speed >= minSpeed; subtract stride per step. If not walking or speed < minSpeed, reset travelled to 0.
 */
export function collectNpcSteps({ npcs, playerPosition, dt, state, surfaceAtFn, stride, minSpeed } = {}) {
  const d = Number(dt);
  if (!Number.isFinite(d) || d <= 0) return [];

  const s = Number(stride);
  const strideLen = Number.isFinite(s) && s > 0 ? s : NPC_STEP_STRIDE;
  const m = Number(minSpeed);
  const minSpd = Number.isFinite(m) && m > 0 ? m : NPC_STEP_MIN_SPEED;

  const surfaceFn = typeof surfaceAtFn === 'function' ? surfaceAtFn : () => 'plaza';

  const pxRaw = playerPosition && Number(playerPosition.x);
  const pzRaw = playerPosition && Number(playerPosition.z);
  const px = Number.isFinite(pxRaw) ? pxRaw : 0;
  const pz = Number.isFinite(pzRaw) ? pzRaw : 0;

  const steps = [];
  if (!Array.isArray(npcs) || npcs.length === 0) return steps;
  if (!state || typeof state !== 'object') return steps;

  for (const npc of npcs) {
    if (!npc || typeof npc !== 'object') continue;
    const id = npc.id;
    if (id == null) continue;

    const nx = Number(npc.x);
    const nz = Number(npc.z);
    const wx = Number.isFinite(nx) ? nx : 0;
    const wz = Number.isFinite(nz) ? nz : 0;

    const spdRaw = Number(npc.speed);
    const spd = Number.isFinite(spdRaw) ? spdRaw : 0;

    const walkRaw = Number(npc.walkSpeed);
    const walkSpd = Number.isFinite(walkRaw) && walkRaw > 0 ? walkRaw : 1.4;

    let entry = state[id];
    if (!entry || typeof entry !== 'object') {
      entry = { travelled: 0, variant: 0 };
      state[id] = entry;
    }
    if (!Number.isFinite(entry.travelled)) entry.travelled = 0;
    if (entry.variant !== 0 && entry.variant !== 1) entry.variant = 0;

    if (!npc.walking || spd < minSpd) {
      entry.travelled = 0;
      continue;
    }

    entry.travelled += spd * d;
    const count = Math.floor(entry.travelled / strideLen);
    if (count <= 0) continue;
    entry.travelled -= count * strideLen;

    const dx = wx - px;
    const dz = wz - pz;
    const dist = Math.hypot(dx, dz);
    const gain = npcStepGainScale(dist);
    const surface = surfaceFn(wx, wz);

    // The villager's own stride, or the module default. A junk stride falls back
    // rather than poisoning the pace maths, which is total anyway but would read
    // source 'speed' and give a misleadingly pace-looking result.
    const strideRaw = Number(npc.stride);
    const strideLength = Number.isFinite(strideRaw) && strideRaw > 0 ? strideRaw : NPC_STEP_STRIDE;
    // The pace/timbre decision is the same for every foot in this batch (the
    // NPC does not change speed or stride mid-event), so compute it once.
    //
    // `stride` here is the villager's own gait length, NOT pre-multiplied by
    // strideScale. The sound layer runs the same pure maths on whatever it is
    // given, so handing it an already-scaled length would apply the stride ratio
    // twice and quietly report a pace that belongs to a fictitious longer-legged
    // villager. Round 160 originally did exactly that; the audit caught it.
    const v = stepVariety({ speed: spd, walkSpeed: walkSpd, strideLength });

    for (let i = 0; i < count; i += 1) {
      steps.push({
        id,
        // The villager's world position, echoed back so the caller can place the
        // step in the stereo field without re-looking-up the NPC. It is a copy of
        // what was measured for distance, so the pan and the attenuation always
        // describe the same spot.
        x: wx,
        z: wz,
        surface,
        gainScale: gain,
        variant: entry.variant,
        speed: spd,
        walkSpeed: walkSpd,
        stride: strideLength,
        strideScale: v.strideScale,
        pace: v.pace
      });
      entry.variant = entry.variant === 0 ? 1 : 0;
    }
  }

  return steps;
}