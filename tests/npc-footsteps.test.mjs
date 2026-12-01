// NPC footstep timing tests. Pure logic only: no Three.js, no DOM, no clock.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NPC_STEP_FULL_GAIN_DISTANCE, NPC_STEP_MAX_HEAR_DISTANCE,
  NPC_STEP_STRIDE, NPC_STEP_MIN_SPEED,
  npcStepGainScale, createNpcStepState, collectNpcSteps
} from '../src/npc-footsteps.js';

test('the constants match the documented contract', () => {
  assert.equal(NPC_STEP_FULL_GAIN_DISTANCE, 2.0);
  assert.equal(NPC_STEP_MAX_HEAR_DISTANCE, 12.0);
  assert.equal(NPC_STEP_STRIDE, 1.25);
  assert.equal(NPC_STEP_MIN_SPEED, 0.4);
});

test('npcStepGainScale is 1 at or within the full-gain distance', () => {
  assert.equal(npcStepGainScale(0), 1);
  assert.equal(npcStepGainScale(NPC_STEP_FULL_GAIN_DISTANCE), 1);
  assert.equal(npcStepGainScale(NPC_STEP_FULL_GAIN_DISTANCE - 0.5), 1);
});

test('npcStepGainScale is 0 at or beyond the max-hear distance', () => {
  assert.equal(npcStepGainScale(NPC_STEP_MAX_HEAR_DISTANCE), 0);
  assert.equal(npcStepGainScale(NPC_STEP_MAX_HEAR_DISTANCE + 5), 0);
  assert.equal(npcStepGainScale(1e9), 0);
});

test('npcStepGainScale falls linearly between the two distances', () => {
  const mid = (NPC_STEP_FULL_GAIN_DISTANCE + NPC_STEP_MAX_HEAR_DISTANCE) / 2;
  assert.ok(Math.abs(npcStepGainScale(mid) - 0.5) < 1e-9, 'midpoint is half gain');
  // Quarter and three-quarter points are linear too.
  const q1 = NPC_STEP_FULL_GAIN_DISTANCE + (NPC_STEP_MAX_HEAR_DISTANCE - NPC_STEP_FULL_GAIN_DISTANCE) * 0.25;
  const q3 = NPC_STEP_FULL_GAIN_DISTANCE + (NPC_STEP_MAX_HEAR_DISTANCE - NPC_STEP_FULL_GAIN_DISTANCE) * 0.75;
  assert.ok(Math.abs(npcStepGainScale(q1) - 0.75) < 1e-9);
  assert.ok(Math.abs(npcStepGainScale(q3) - 0.25) < 1e-9);
});

test('npcStepGainScale is monotonically decreasing across the audible range', () => {
  let prev = npcStepGainScale(NPC_STEP_FULL_GAIN_DISTANCE);
  for (let d = NPC_STEP_FULL_GAIN_DISTANCE; d <= NPC_STEP_MAX_HEAR_DISTANCE; d += 0.5) {
    const g = npcStepGainScale(d);
    assert.ok(g <= prev + 1e-12, `gain at ${d} must not increase`);
    prev = g;
  }
});

test('npcStepGainScale treats non-finite and negative distance as full gain', () => {
  assert.equal(npcStepGainScale(NaN), 1);
  assert.equal(npcStepGainScale(Infinity), 1);
  assert.equal(npcStepGainScale(-Infinity), 1);
  assert.equal(npcStepGainScale(-1), 1);
  assert.equal(npcStepGainScale(undefined), 1);
  assert.equal(npcStepGainScale(null), 1);
  assert.equal(npcStepGainScale('nonsense'), 1);
});

test('createNpcStepState returns an empty state for missing or empty ids', () => {
  assert.deepEqual(createNpcStepState(), {});
  assert.deepEqual(createNpcStepState([]), {});
  assert.deepEqual(createNpcStepState(undefined), {});
});

test('createNpcStepState creates an entry per id', () => {
  const state = createNpcStepState(['mara', 'oswin']);
  assert.deepEqual(state.mara, { travelled: 0, variant: 0 });
  assert.deepEqual(state.oswin, { travelled: 0, variant: 0 });
});

test('createNpcStepState ignores nullish ids without throwing', () => {
  const state = createNpcStepState(['mara', null, undefined, 'oswin']);
  assert.deepEqual(Object.keys(state), ['mara', 'oswin']);
});

test('collectNpcSteps returns no steps for an empty or missing npc list', () => {
  const state = createNpcStepState();
  assert.deepEqual(collectNpcSteps({ npcs: [], dt: 0.1, state }), []);
  assert.deepEqual(collectNpcSteps({ npcs: undefined, dt: 0.1, state }), []);
  assert.deepEqual(collectNpcSteps({ dt: 0.1, state }), []);
  assert.deepEqual(collectNpcSteps(), []);
});

test('collectNpcSteps returns no steps for a non-positive or non-finite dt', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.4 }];
  assert.deepEqual(collectNpcSteps({ npcs, dt: 0, state }), []);
  assert.deepEqual(collectNpcSteps({ npcs, dt: -1, state }), []);
  assert.deepEqual(collectNpcSteps({ npcs, dt: NaN, state }), []);
  assert.deepEqual(collectNpcSteps({ npcs, dt: Infinity, state }), []);
  assert.deepEqual(state.mara.travelled, 0);
});

test('a walking NPC accumulates travelled and emits on a stride crossing', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  // 1.0 s at 1.25 m/s = 1.25 m = one stride.
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, playerPosition: { x: 0, z: 0 } });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].id, 'mara');
  assert.ok(Math.abs(state.mara.travelled) < 1e-9, 'travelled wraps to the remainder');
});

test('travelled carries the remainder across frames', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 0.5 }];
  // 0.5 m/s * 1 s = 0.5 m, short of the 1.25 m stride.
  const first = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(first.length, 0);
  assert.ok(Math.abs(state.mara.travelled - 0.5) < 1e-9);
  // Another 1.5 s adds 0.75 m, crossing the 1.25 m boundary.
  const second = collectNpcSteps({ npcs, dt: 1.5, state });
  assert.equal(second.length, 1);
  assert.ok(Math.abs(state.mara.travelled - 0.0) < 1e-9);
});

test('a non-walking NPC emits nothing and resets travelled to 0', () => {
  const state = createNpcStepState(['mara']);
  state.mara.travelled = 0.9;
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: false, speed: 1.4 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.deepEqual(steps, []);
  assert.equal(state.mara.travelled, 0);
});

test('an NPC below the minimum speed is treated as stopped and resets travelled', () => {
  const state = createNpcStepState(['mara']);
  state.mara.travelled = 0.9;
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: NPC_STEP_MIN_SPEED - 0.1 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.deepEqual(steps, []);
  assert.equal(state.mara.travelled, 0);
});

test('a missing or non-finite speed is treated as 0', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [
    { id: 'mara', x: 0, z: 0, walking: true },
    { id: 'mara', x: 0, z: 0, walking: true, speed: NaN },
    { id: 'mara', x: 0, z: 0, walking: true, speed: 'nonsense' }
  ];
  for (const npc of npcs) {
    assert.deepEqual(collectNpcSteps({ npcs: [npc], dt: 1.0, state }), []);
  }
});

test('distance attenuation is reflected in the emitted gainScale', () => {
  const state = createNpcStepState(['near', 'far']);
  const npcs = [
    { id: 'near', x: 1, z: 0, walking: true, speed: 1.25 },
    { id: 'far', x: 20, z: 0, walking: true, speed: 1.25 }
  ];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, playerPosition: { x: 0, z: 0 } });
  assert.equal(steps.length, 2);
  const near = steps.find((s) => s.id === 'near');
  const far = steps.find((s) => s.id === 'far');
  assert.equal(near.gainScale, 1, 'within full-gain distance');
  assert.equal(far.gainScale, 0, 'beyond max-hear distance still reports 0');
});

test('an NPC beyond the max-hear distance still emits steps with gainScale 0', () => {
  const state = createNpcStepState(['far']);
  const npcs = [{ id: 'far', x: 100, z: 100, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, playerPosition: { x: 0, z: 0 } });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].gainScale, 0);
});

test('the surfaceAtFn is called and its return value is used', () => {
  const calls = [];
  const surfaceAtFn = (x, z) => {
    calls.push([x, z]);
    return x > 0 ? 'lane' : 'plaza';
  };
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 5, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, surfaceAtFn });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].surface, 'lane');
  assert.deepEqual(calls, [[5, 0]]);
});

test('a missing surfaceAtFn defaults to plaza', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 5, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].surface, 'plaza');
});

test('a non-function surfaceAtFn also defaults to plaza', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 5, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, surfaceAtFn: 'not a function' });
  assert.equal(steps[0].surface, 'plaza');
});

test('the variant alternates per emitted step for a single NPC', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 2.5 }];
  // 2.5 m/s * 1 s = 2.5 m = two strides at 1.25 m.
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps.length, 2);
  assert.equal(steps[0].variant, 0);
  assert.equal(steps[1].variant, 1);
  assert.equal(state.mara.variant, 0, 'flipped twice back to 0');
});

test('the variant persists across frames', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  const first = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(first[0].variant, 0);
  const second = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(second[0].variant, 1);
});

test('unknown npc ids are initialised on the fly', () => {
  const state = createNpcStepState();
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps.length, 1);
  assert.deepEqual(state.mara, { travelled: 0, variant: 1 });
});

test('state is mutated in place and returned steps reflect the mutation', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 0.5 }];
  const before = state.mara;
  collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(state.mara, before, 'same object reference');
  assert.ok(Math.abs(state.mara.travelled - 0.5) < 1e-9);
});

test('non-finite player position falls back to the origin', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 3, z: 4, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, playerPosition: { x: NaN, z: Infinity } });
  assert.equal(steps.length, 1);
  // Distance from origin to (3,4) is 5, which is mid-falloff.
  assert.ok(steps[0].gainScale > 0 && steps[0].gainScale < 1);
});

test('non-finite npc positions are treated as the origin', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: NaN, z: undefined, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, playerPosition: { x: 0, z: 0 } });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].gainScale, 1, 'treated as at the player');
});

test('a non-finite or non-positive stride falls back to the default', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: NPC_STEP_STRIDE }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, stride: NaN });
  assert.equal(steps.length, 1, 'default stride used');
  const state2 = createNpcStepState(['mara']);
  const steps2 = collectNpcSteps({ npcs, dt: 1.0, state: state2, stride: -1 });
  assert.equal(steps2.length, 1);
});

test('a non-finite or non-positive minSpeed falls back to the default', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: NPC_STEP_MIN_SPEED }];
  // NaN minSpeed falls back to the default 0.4, so speed 0.4 is not below it.
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, minSpeed: NaN });
  assert.equal(steps.length, 0, 'not enough distance for a step yet');
  assert.ok(state.mara.travelled > 0, 'travelled still accumulates');
});

test('the emitted event carries speed and walkSpeed', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25, walkSpeed: 1.4 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps[0].speed, 1.25);
  assert.equal(steps[0].walkSpeed, 1.4);
});

test('walkSpeed defaults to 1.4 when missing or invalid', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [
    { id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 },
    { id: 'mara', x: 0, z: 0, walking: true, speed: 1.25, walkSpeed: NaN },
    { id: 'mara', x: 0, z: 0, walking: true, speed: 1.25, walkSpeed: -1 }
  ];
  for (const npc of npcs) {
    const s = createNpcStepState(['mara']);
    const steps = collectNpcSteps({ npcs: [npc], dt: 1.0, state: s });
    assert.equal(steps[0].walkSpeed, 1.4);
  }
});

test('a stall of several strides emits several steps in one call', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 5.0 }];
  // 5 m/s * 1 s = 5 m = four strides at 1.25 m.
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps.length, 4);
  assert.deepEqual(steps.map((s) => s.variant), [0, 1, 0, 1]);
});

test('collectNpcSteps is deterministic for identical inputs and state', () => {
  const make = () => {
    const state = createNpcStepState(['mara', 'oswin']);
    const npcs = [
      { id: 'mara', x: 1, z: 1, walking: true, speed: 1.25 },
      { id: 'oswin', x: 5, z: 5, walking: true, speed: 2.5 }
    ];
    return { state, npcs };
  };
  const a = make();
  const b = make();
  const args = { dt: 1.0, playerPosition: { x: 0, z: 0 }, surfaceAtFn: () => 'plaza' };
  const ra = collectNpcSteps({ ...args, npcs: a.npcs, state: a.state });
  const rb = collectNpcSteps({ ...args, npcs: b.npcs, state: b.state });
  assert.deepEqual(ra, rb);
  assert.deepEqual(a.state, b.state);
});

test('collectNpcSteps never throws on junk input', () => {
  assert.doesNotThrow(() => collectNpcSteps());
  assert.doesNotThrow(() => collectNpcSteps({}));
  assert.doesNotThrow(() => collectNpcSteps({ npcs: null, dt: 0.1, state: null }));
  assert.doesNotThrow(() => collectNpcSteps({ npcs: [null, undefined, 42, 'x'], dt: 0.1, state: {} }));
  assert.doesNotThrow(() => collectNpcSteps({ npcs: [{ id: 'mara' }], dt: 0.1, state: {} }));
});

test('a missing or non-object state is tolerated', () => {
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  assert.deepEqual(collectNpcSteps({ npcs, dt: 1.0, state: null }), []);
  assert.deepEqual(collectNpcSteps({ npcs, dt: 1.0, state: undefined }), []);
  assert.deepEqual(collectNpcSteps({ npcs, dt: 1.0, state: 42 }), []);
});

test('an npc entry with corrupt travelled or variant is repaired', () => {
  const state = { mara: { travelled: NaN, variant: 7 } };
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].variant, 0, 'corrupt variant repaired to 0');
  assert.ok(Number.isFinite(state.mara.travelled));
});

// --- Round 160: stride and pace on the emitted event -------------------------
// collectNpcSteps gained three additive fields — stride, strideScale, pace — and
// lost nothing. The existing {id,surface,gainScale,variant,speed,walkSpeed} shape
// is unchanged, so these assert the additions without restating the old contract.
test('an emitted step carries the new stride, strideScale and pace fields', () => {
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  assert.equal(steps.length, 1);
  const s = steps[0];
  for (const field of ['stride', 'strideScale', 'pace']) {
    assert.equal(Number.isFinite(s[field]), true, `${field} must be a finite number`);
  }
  assert.ok(s.strideScale >= 0.9 && s.strideScale <= 1.12, 'strideScale stays in its documented range');
  assert.ok(s.pace > 0, 'pace is a positive ratio');
});

test('a descriptor with no stride reports NPC_STEP_STRIDE raw, not pre-scaled', () => {
  // The sound layer runs stepVariety on the reported length itself, so this field
  // must be the gait length the villager actually takes. Handing it a length that
  // already contains strideScale would count the stride ratio twice downstream.
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state });
  const s = steps[0];
  assert.equal(s.stride, NPC_STEP_STRIDE, 'stride must be the raw gait length');
  // ...while strideScale is still reported separately for callers that want it.
  assert.ok(Math.abs(s.stride - NPC_STEP_STRIDE * s.strideScale) > 1e-6,
    `once the pace differs from 1, strideScale must not be folded into stride: ${s.stride} vs ${NPC_STEP_STRIDE * s.strideScale}`);
});

test('a longer npc stride is reported raw and lowers the pace at the same speed', () => {
  const make = (stride) => {
    const state = createNpcStepState(['mara']);
    const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25, stride }];
    return collectNpcSteps({ npcs, dt: 1.0, state })[0];
  };
  const short = make(1.0);
  const long = make(1.6);
  assert.equal(short.stride, 1.0, 'the descriptor stride is reported unchanged');
  assert.equal(long.stride, 1.6, 'the descriptor stride is reported unchanged');
  assert.ok(long.pace < short.pace, `longer stride lowers pace: ${long.pace} < ${short.pace}`);
});

test('the pre-round-160 fields are byte-for-byte unchanged by the additions', () => {
  // This is the shape the world layer and the API hook already read; round 160
  // must be purely additive. A mara at 1.25 m/s for 2.5 m emits two steps.
  const state = createNpcStepState(['mara']);
  const npcs = [{ id: 'mara', x: 3, z: 4, walking: true, speed: 2.5, walkSpeed: 1.4 }];
  const steps = collectNpcSteps({ npcs, dt: 1.0, state, playerPosition: { x: 0, z: 0 }, surfaceAtFn: () => 'lane' });
  assert.equal(steps.length, 2);
  const expectedGain = npcStepGainScale(5);
  for (const s of steps) {
    assert.equal(s.id, 'mara');
    assert.equal(s.surface, 'lane');
    assert.equal(s.gainScale, expectedGain);
    assert.equal(s.speed, 2.5);
    assert.equal(s.walkSpeed, 1.4);
  }
  assert.deepEqual(steps.map((s) => s.variant), [0, 1], 'variant still alternates per step');
  assert.deepEqual(state.mara, { travelled: 0, variant: 0 }, 'state shape is unchanged');
});

test('a junk npc stride falls back to the default rather than poisoning the event', () => {
  for (const junk of [NaN, 'x', -1, 0]) {
    const state = createNpcStepState(['mara']);
    const npcs = [{ id: 'mara', x: 0, z: 0, walking: true, speed: 1.25, stride: junk }];
    const steps = collectNpcSteps({ npcs, dt: 1.0, state });
    assert.equal(steps.length, 1, `stride ${String(junk)} must still emit`);
    const s = steps[0];
    assert.equal(s.stride, NPC_STEP_STRIDE, `stride ${String(junk)} should fall back to NPC_STEP_STRIDE`);
  }
});