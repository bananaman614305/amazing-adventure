// NPC footsteps: distance attenuation for villagers heard by the player.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSoundscape,
  npcStepGainScale,
  NPC_STEP_FULL_GAIN_DISTANCE,
  NPC_STEP_MAX_HEAR_DISTANCE
} from '../src/audio.js';

test('NPC step constants are finite and sensible', () => {
  assert.ok(Number.isFinite(NPC_STEP_FULL_GAIN_DISTANCE));
  assert.ok(Number.isFinite(NPC_STEP_MAX_HEAR_DISTANCE));
  assert.ok(NPC_STEP_FULL_GAIN_DISTANCE > 0);
  assert.ok(NPC_STEP_MAX_HEAR_DISTANCE > 0);
  assert.ok(NPC_STEP_FULL_GAIN_DISTANCE < NPC_STEP_MAX_HEAR_DISTANCE);
});

test('npcStepGainScale returns full gain at zero and full distance', () => {
  assert.equal(npcStepGainScale(0), 1);
  assert.equal(npcStepGainScale(NPC_STEP_FULL_GAIN_DISTANCE), 1);
});

test('npcStepGainScale is silent at and beyond max distance', () => {
  assert.equal(npcStepGainScale(NPC_STEP_MAX_HEAR_DISTANCE), 0);
  assert.equal(npcStepGainScale(NPC_STEP_MAX_HEAR_DISTANCE + 5), 0);
  assert.equal(npcStepGainScale(100), 0);
});

test('npcStepGainScale midpoint is half', () => {
  const mid = (NPC_STEP_FULL_GAIN_DISTANCE + NPC_STEP_MAX_HEAR_DISTANCE) / 2;
  assert.equal(npcStepGainScale(mid), 0.5);
});

test('npcStepGainScale treats bad distances as on top of the listener', () => {
  assert.equal(npcStepGainScale(-1), 1);
  assert.equal(npcStepGainScale(-Infinity), 1);
  assert.equal(npcStepGainScale(NaN), 1);
  assert.equal(npcStepGainScale(Infinity), 1);
  assert.equal(npcStepGainScale('abc'), 1);
});

test('npcStepGainScale is monotonically non-increasing', () => {
  let prev = 2;
  for (let d = 0; d <= 14; d += 0.5) {
    const v = npcStepGainScale(d);
    assert.ok(v <= prev + 1e-12, `not monotonic at ${d}: ${v} > ${prev}`);
    prev = v;
  }
});

test('npcStepGainScale linear falloff between full and max', () => {
  // spot check 7.0 with defaults: 2 + (12-2)*0.5 = 7 => 0.5
  assert.ok(Math.abs(npcStepGainScale(7) - 0.5) < 1e-9);
  assert.ok(npcStepGainScale(4) > npcStepGainScale(8));
});

// --- mock context -----------------------------------------------------------
function recordingContext() {
  const made = { oscillators: [], gains: [], filters: [], ramps: [], bufferSources: [] };
  class Fake {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = { name: 'dest' }; this.sampleRate = 44100; }
    createGain() {
      const node = {
        gain: {
          value: 1,
          setValueAtTime(v, t) { made.ramps.push(['set', v, t]); },
          linearRampToValueAtTime(v, t) { made.ramps.push(['linear', v, t]); },
          exponentialRampToValueAtTime(v, t) { made.ramps.push(['exp', v, t]); },
          cancelScheduledValues(t) { made.ramps.push(['cancel', t]); },
          setTargetAtTime(v, t) { made.ramps.push(['target', v, t]); }
        },
        connect(target) { node.connectedTo = target; }
      };
      made.gains.push(node);
      return node;
    }
    createOscillator() {
      const node = {
        type: '', frequency: { value: 0, setTargetAtTime() {} },
        detune: { value: 0, setTargetAtTime() {} },
        connect(t) { node.connectedTo = t; },
        start(t) { node.startedAt = t; }, stop(t) { node.stoppedAt = t; }
      };
      made.oscillators.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect(t) { node.connectedTo = t; } };
      made.filters.push(node);
      return node;
    }
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate,
        getChannelData() { return data; } };
    }
    createBufferSource() {
      const node = {
        buffer: null, loop: false, stopped: false,
        connect(t) { node.connectedTo = t; },
        start() { node.startedAt = 0; },
        stop() { node.stopped = true; }
      };
      made.bufferSources.push(node);
      return node;
    }
    resume() {}
  }
  return { Fake, made };
}

function stepGainRamp(made, rampsBefore) {
  const newRamps = made.ramps.slice(rampsBefore);
  const linears = newRamps.filter((r) => r[0] === 'linear');
  if (linears.length === 0) return null;
  // the footstep's gain ramp is the linear ramp to gainValue
  return linears[linears.length - 1][1];
}

test('step returns false and no gain with gainScale 0', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const rampsBefore = made.ramps.length;
  const gainsBefore = made.gains.length;
  const ret = sound.step({ speed: 4, walkSpeed: 4, gainScale: 0 });
  assert.equal(ret, false);
  assert.equal(made.gains.length, gainsBefore, 'no gain node created');
  assert.equal(made.ramps.length, rampsBefore, 'no ramps added');
});

test('gainScale 0.5 produces lower gain than gainScale 1', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();

  const rampsBefore1 = made.ramps.length;
  assert.equal(sound.step({ speed: 4, walkSpeed: 4, gainScale: 1 }), true);
  const g1 = stepGainRamp(made, rampsBefore1);

  const rampsBefore2 = made.ramps.length;
  assert.equal(sound.step({ speed: 4, walkSpeed: 4, gainScale: 0.5 }), true);
  const g05 = stepGainRamp(made, rampsBefore2);

  assert.ok(g1 > 0);
  assert.ok(g05 > 0);
  assert.ok(g05 < g1, `0.5 scale (${g05}) must be lower than 1 (${g1})`);
});

test('gainScale > 1 is clamped to 1', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();

  const r1 = made.ramps.length;
  sound.step({ speed: 4, walkSpeed: 4, gainScale: 1 });
  const g1 = stepGainRamp(made, r1);

  const r2 = made.ramps.length;
  sound.step({ speed: 4, walkSpeed: 4, gainScale: 2 });
  const g2 = stepGainRamp(made, r2);

  assert.equal(g1, g2);
});

test('gainScale NaN falls back to 1', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();

  const r1 = made.ramps.length;
  sound.step({ speed: 4, walkSpeed: 4, gainScale: 1 });
  const g1 = stepGainRamp(made, r1);

  const r2 = made.ramps.length;
  sound.step({ speed: 4, walkSpeed: 4, gainScale: NaN });
  const gNaN = stepGainRamp(made, r2);

  assert.equal(g1, gNaN);
});

test('default gainScale behaves as before', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();

  const r1 = made.ramps.length;
  sound.step({ speed: 4, walkSpeed: 4 });
  const gDefault = stepGainRamp(made, r1);

  const r2 = made.ramps.length;
  sound.step({ speed: 4, walkSpeed: 4, gainScale: 1 });
  const gOne = stepGainRamp(made, r2);

  assert.equal(gDefault, gOne);
});

test('negative gainScale clamps to 0 (silent)', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const ret = sound.step({ speed: 4, walkSpeed: 4, gainScale: -0.5 });
  assert.equal(ret, false);
});