// Sound: no audio files exist, everything is synthesised, so the properties that
// matter are the maths and the safety rules -- that it is quiet enough not to
// startle, that it can always be turned off, and that it never breaks the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  noteFrequency, pentatonicNote, PENTATONIC, PHASE_TONES, phaseTone, CUES,
  envelope, cueDuration, clampGain, cueGain, ambienceGain, readPreference,
  writePreference, createSoundscape, createStepClock, FOOTSTEP,
  footstepGain, STEP_MIN_SPEED, laneBedGain, LANE_BED_GAIN, LANE_BED_CUTOFF,
  AUDIO_KEY, MAX_CUE_GAIN, MAX_AMBIENCE_GAIN,
  FOOTSTEP_SURFACES, footstepSurface, laneBedGainAt, MURMUR_OCCLUDED_GAIN,
  RAIN_BED_MAX_GAIN, DRIP
} from '../src/audio.js';
import { RAIN_BED_COVERED_FACTOR } from '../src/rainbed.js';
import { crowdMurmurGain } from '../src/crowd-murmur.js';
import { LANE } from '../src/areas.js';

test('note frequencies match equal temperament', () => {
  assert.equal(Math.round(noteFrequency(69)), 440, 'A4 is 440 Hz');
  assert.equal(Math.round(noteFrequency(81)), 880, 'an octave up doubles');
  assert.equal(Math.round(noteFrequency(57)), 220, 'an octave down halves');
});

test('the pentatonic helper walks whole degrees and octaves', () => {
  for (let d = 0; d < 15; d += 1) {
    const note = pentatonicNote(60, d);
    // Every returned note must belong to the pentatonic scale, modulo 12.
    const pc = ((note - 60) % 12 + 12) % 12;
    assert.ok(PENTATONIC.includes(pc), `degree ${d} gave pitch class ${pc}`);
  }
  assert.equal(pentatonicNote(60, 5), 72, 'the sixth degree is an octave up');
  // Negative degrees must stay musical rather than producing nonsense.
  assert.equal(Number.isFinite(pentatonicNote(60, -3)), true);
});

test('the drone is quiet in every phase', () => {
  for (const [phase, tone] of Object.entries(PHASE_TONES)) {
    assert.ok(tone.gain > 0, `${phase} must be audible`);
    assert.ok(tone.gain <= MAX_AMBIENCE_GAIN, `${phase} must never be loud`);
  }
});

test('an unknown phase falls back to day rather than undefined', () => {
  assert.deepEqual(phaseTone('nonsense'), PHASE_TONES.day);
  assert.deepEqual(phaseTone(undefined), PHASE_TONES.day);
});

test('every cue is quiet and short enough not to startle', () => {
  for (const [name, cue] of Object.entries(CUES)) {
    assert.ok(cue.length > 0, `${name} needs a length`);
    assert.ok(cue.length <= 1, `${name} must be brief`);
    assert.ok(cue.partials.length > 0, `${name} needs partials`);
    assert.ok(cueGain(cue) <= MAX_CUE_GAIN, `${name} must be within the gain ceiling`);
  }
});

test('cue durations include the envelope, so nothing is cut off', () => {
  const env = envelope(0.1);
  const total = cueDuration(CUES.talk);
  assert.ok(total > CUES.talk.length, 'the envelope adds time on top of the hold');
  assert.ok(total > env.attack + env.hold, 'attack and hold are accounted for');
});

test('gains are clamped and never negative or NaN', () => {
  assert.equal(clampGain(99), MAX_CUE_GAIN);
  assert.equal(clampGain(-5), 0);
  assert.equal(clampGain(NaN), 0);
  // Non-finite values are treated as silence, not as maximum volume: a broken
  // gain must never be able to make the game loud.
  assert.equal(clampGain(Infinity), 0);
  assert.equal(clampGain(-Infinity), 0);
  assert.equal(clampGain('0.05'), 0.05, 'numeric strings are accepted');
  assert.equal(cueGain(null), 0);
  assert.equal(cueGain({}), 0);
});

test('ambience is silent when muted and scaled by volume', () => {
  assert.equal(ambienceGain('dusk', true), 0, 'muted is truly silent');
  assert.ok(ambienceGain('dusk', false) > 0);
  assert.equal(ambienceGain('dusk', false, 0), 0, 'zero volume is silent');
  assert.ok(ambienceGain('dusk', false, 0.5) < ambienceGain('dusk', false, 1));
  assert.ok(ambienceGain('dusk', false, 99) <= MAX_AMBIENCE_GAIN);
});

test('sound defaults on, because a silent adventure game is the odd case', () => {
  assert.deepEqual(readPreference(() => null), { enabled: true, volume: 0.7 });
});

test('the saved preference is honoured, and a broken reader is survivable', () => {
  assert.equal(readPreference(() => 'off').enabled, false);
  assert.equal(readPreference(() => 'on').enabled, true);
  // Private mode and broken storage throw: that must not break the game.
  assert.equal(readPreference(() => { throw new Error('blocked'); }).enabled, true);
  assert.equal(readPreference(undefined).enabled, true);
});

test('writing the preference reports failure instead of throwing', () => {
  const store = new Map();
  assert.equal(writePreference((k, v) => store.set(k, v), false), true);
  assert.equal(store.get(AUDIO_KEY), 'off');
  assert.equal(writePreference(() => { throw new Error('quota'); }, true), false);
  assert.equal(writePreference(null, true), false);
});

test('without Web Audio every method is a safe no-op', () => {
  // This is the path taken by an old browser or a locked-down environment, and
  // it must never throw or claim to have started.
  const sound = createSoundscape({ AudioContextClass: null, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.start(), false, 'cannot start without a context');
  assert.equal(sound.started, false);
  assert.equal(sound.play('talk'), false, 'no context, no sound, no crash');
  assert.equal(sound.play('does-not-exist'), false);
  assert.equal(sound.setEnabled(false), false);
  assert.equal(sound.setEnabled(true), true, 'the preference still tracks');
  assert.equal(sound.setVolume(0.5), 0.5);
  sound.setPhase('night');
  assert.equal(sound.phase, 'night', 'phase still tracks for when audio becomes available');
  sound.stop();
});

test('a context that throws on construction is survivable', () => {
  class Broken { constructor() { throw new Error('no audio device'); } }
  const sound = createSoundscape({ AudioContextClass: Broken, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.start(), false);
  assert.equal(sound.play('talk'), false);
});

test('a cue never plays while sound is off', () => {
  // A minimal fake context so the enabled/disabled rule can be checked without
  // any real audio device.
  let started = 0;
  class Fake {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {} }; }
    createOscillator() { return { type: '', frequency: { value: 0, setTargetAtTime() {} }, detune: { value: 0, setTargetAtTime() {} }, connect() {}, start() { started += 1; }, stop() {} }; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    resume() {}
  }
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.start(), true);
  assert.equal(sound.setEnabled(false), false);
  const before = started;
  assert.equal(sound.play('quest'), false, 'muted means no cue');
  assert.equal(started, before, 'and no oscillators were created');
  sound.setEnabled(true);
  assert.equal(sound.play('quest'), true, 'unmuted, the cue plays');
  assert.ok(started > before, 'oscillators were created for it');
});

// --- The soundscape's own contract, checked with a recording fake --------------
// The pure maths above is well covered; these cover the browser-facing object,
// where the doc comments make promises the code has to keep.
function recordingContext() {
  const made = { oscillators: [], gains: [], filters: [], ramps: [], bufferSources: [], panners: [] };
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
    // Web Audio's StereoPannerNode: a plain pan AudioParam in [-1, 1].
    createStereoPanner() {
      const node = { pan: { value: 0 }, connect(t) { node.connectedTo = t; } };
      made.panners.push(node);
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

test('a cue is silent until start() has been called', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.play('quest'), false, 'nothing is running yet');
  assert.equal(made.oscillators.length, 0, 'and no oscillator was created');
  assert.equal(sound.start(), true);
  assert.equal(sound.play('quest'), true, 'after start it plays');
  assert.ok(made.oscillators.length > 0, 'a real oscillator was scheduled');
});

test('stop() really stops: cues cannot play onto a shut-down output', () => {
  // After stop() the context and master still exist, so checking only those let
  // play() keep scheduling notes onto an output the caller believes is closed.
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.play('quest'), true);
  sound.stop();
  assert.equal(sound.started, false);
  const before = made.oscillators.length;
  assert.equal(sound.play('quest'), false, 'a stopped soundscape must not play');
  assert.equal(made.oscillators.length, before, 'and must not create oscillators either');
});

test('playScaled plays a cue at a caller-chosen gain', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.playScaled('quest', 0.05), true);
  assert.ok(made.oscillators.length > 0, 'a real oscillator was scheduled');
});

test('playScaled clamps a loud gain and silences a dead one', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.playScaled('quest', 5), true, 'a huge gain clamps, still plays');
  assert.equal(sound.playScaled('quest', 0), false, 'a zero gain is silence');
  assert.equal(sound.playScaled('quest', -3), false, 'a negative gain is silence');
  assert.equal(sound.playScaled('quest', NaN), false, 'a NaN gain is silence');
});

test('playScaled is total like play: muted, unstarted, missing cue', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.playScaled('quest', 0.05), false, 'unstarted is silent');
  sound.start();
  sound.setEnabled(false);
  assert.equal(sound.playScaled('quest', 0.05), false, 'muted is silent');
  assert.equal(sound.playScaled('does-not-exist', 0.05), false, 'a missing cue is silent');
});

test('the soundscape can be started again after stopping', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.stop();
  assert.equal(sound.start(), true, 'restart is allowed');
  assert.equal(sound.started, true);
  assert.equal(sound.play('quest'), true, 'and it plays again');
});

test('starting twice does not build a second drone', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const afterFirst = made.oscillators.length;
  sound.start();
  assert.equal(made.oscillators.length, afterFirst, 'the second start is a no-op');
});

test('muting silences cues and unmuting restores them', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.setEnabled(false), false);
  assert.equal(sound.play('quest'), false, 'muted means silent');
  assert.equal(sound.setEnabled(true), true);
  assert.equal(sound.play('quest'), true, 'unmuted plays again');
});

test('the saved preference is written when it is toggled, and failures are reported', () => {
  const { Fake } = recordingContext();
  const written = [];
  const sound = createSoundscape({
    AudioContextClass: Fake,
    preference: { enabled: true, volume: 0.7 },
    persist: (key, value) => written.push([key, value])
  });
  sound.start();
  sound.toggle();
  assert.deepEqual(written, [[AUDIO_KEY, 'off']], 'the choice is remembered');
  sound.toggle();
  assert.deepEqual(written[1], [AUDIO_KEY, 'on']);

  // A writer that throws must not take the game down with it.
  const fragile = createSoundscape({
    AudioContextClass: Fake,
    preference: { enabled: true, volume: 0.7 },
    persist: () => { throw new Error('storage disabled'); }
  });
  fragile.start();
  assert.equal(fragile.toggle(), false, 'still toggles despite a broken writer');
});

test('every cue the game asks for actually exists', () => {
  // A typo in a cue name fails silently at runtime, so check the list directly.
  const used = ['choose', 'close', 'pickup', 'quest', 'refuse', 'talk', 'work'];
  for (const name of used) assert.ok(CUES[name], `cue "${name}" is used by the game but not defined`);
});

test('every phase the game can enter has a tone', () => {
  for (const phase of ['day', 'dusk', 'night']) {
    assert.ok(PHASE_TONES[phase], `phase "${phase}" has no tone`);
  }
});

test('changing phase while stopped is remembered for the next start', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.setPhase('night');
  assert.equal(sound.phase, 'night', 'the phase tracks even before audio starts');
  sound.start();
  assert.equal(sound.phase, 'night', 'and start() uses it');
});

test('the drone stays quieter than the cues that sit on top of it', () => {
  // A drone that competes with feedback cues makes the game harder to follow, and
  // the two ceilings are the only thing keeping that balance.
  assert.ok(MAX_AMBIENCE_GAIN < MAX_CUE_GAIN, 'ambience must stay under the cue ceiling');
});


// --- Footstep timing: distance-driven, so pushing into a wall is silent -------
test('a step clock accumulates distance and fires on stride boundaries', () => {
  const clock = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  assert.equal(clock.advance(2, 0.4), 0, '0.8 m is short of a stride');
  assert.equal(clock.travelled, 0.8, 'distance is carried forward');
  assert.equal(clock.advance(2, 0.2), 1, 'the next 0.4 m crosses a stride');
  assert.ok(Math.abs(clock.travelled - 0.2) < 1e-9, 'the remainder is kept');
});

test('a step clock is silent below the minimum speed', () => {
  const clock = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  assert.equal(clock.advance(0.3, 10), 0, 'damping tails make no sound');
  assert.equal(clock.travelled, 0, 'and do not accumulate');
});

test('a step clock ignores non-finite or non-positive deltas', () => {
  const clock = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  assert.equal(clock.advance(2, 0), 0);
  assert.equal(clock.advance(2, -1), 0);
  assert.equal(clock.advance(NaN, 0.5), 0);
  assert.equal(clock.advance(2, Infinity), 0);
});

test('a step clock can fire several steps in one frame after a stall', () => {
  const clock = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  assert.equal(clock.advance(4, 1.0), 4, 'a full second of running at 4 m/s');
});

test('resetting a step clock clears the accumulator', () => {
  const clock = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  clock.advance(2, 0.4);
  clock.reset();
  assert.equal(clock.travelled, 0);
});

test('cadence is distance over stride only: wall-clock time never changes the step count', () => {
  // Two clocks with identical options must agree on identical advance sequences.
  const a = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  const b = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  const seqA = [a.advance(2, 0.4), a.advance(2, 0.2), a.advance(2, 0.5)];
  const seqB = [b.advance(2, 0.4), b.advance(2, 0.2), b.advance(2, 0.5)];
  assert.deepEqual(seqA, seqB, 'identical options and inputs give identical step counts');
  assert.equal(a.travelled, b.travelled, 'remainders match too');

  // The same total distance delivered in one chunk vs many must agree.
  const once = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  const stepsOnce = once.advance(2, 1.0);
  const chunked = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  let stepsChunked = 0;
  for (let i = 0; i < 10; i += 1) stepsChunked += chunked.advance(2, 0.1);
  assert.ok(Math.abs(stepsChunked - stepsOnce) <= 1,
    `chunking must not change the step count (got ${stepsChunked} vs ${stepsOnce})`);
  assert.ok(Math.abs(chunked.travelled - once.travelled) < 1e-9,
    'remainders must agree across chunking');

  // Speed doubles the steps; doubling stride halves them. Exact expectations.
  const fast = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  assert.equal(fast.advance(4, 1.0), 4, 'doubling speed doubles the steps');
  const longStride = createStepClock({ stride: 2.0, minSpeed: 0.5 });
  assert.equal(longStride.advance(4, 1.0), 2, 'doubling stride halves the steps');
  const ref = createStepClock({ stride: 1.0, minSpeed: 0.5 });
  assert.equal(ref.advance(2, 1.0), 2, 'the baseline is 2 steps');
});

test('footstep gain scales with speed but never exceeds the cue ceiling', () => {
  assert.equal(footstepGain(0, 4), 0, 'still means silent');
  assert.equal(footstepGain(4, 0), 0, 'no walk speed means no scale');
  assert.ok(footstepGain(1, 4) > 0);
  assert.ok(footstepGain(4, 4) <= MAX_CUE_GAIN);
  assert.ok(footstepGain(4, 4) > footstepGain(1, 4), 'faster is louder');
  assert.equal(footstepGain(NaN, 4), 0);
  assert.equal(footstepGain(4, Infinity), 0);
});

test('the FOOTSTEP cue is quieter than the interaction cues', () => {
  assert.ok(FOOTSTEP.gain < MAX_CUE_GAIN, 'footsteps must stay under the cue ceiling');
  assert.ok(FOOTSTEP.gain > 0);
  assert.ok(FOOTSTEP.length > 0 && FOOTSTEP.length < 0.2);
});

test('the step method is a safe no-op when sound is off or unstarted', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.step({ speed: 4, walkSpeed: 4 }), false, 'unstarted means no step');
  sound.start();
  sound.setEnabled(false);
  assert.equal(sound.step({ speed: 4, walkSpeed: 4 }), false, 'muted means no step');
  sound.setEnabled(true);
  assert.equal(sound.step({ speed: 4, walkSpeed: 4 }), true, 'unmuted steps play');
});

test('the step method survives a context without createBuffer', () => {
  // An ancient browser or a locked-down environment may not expose createBuffer.
  // Footsteps must then be silent, and nothing else may break.
  class Minimal {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; this.sampleRate = 44100; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {} }; }
    createOscillator() { return { type: '', frequency: { value: 0, setTargetAtTime() {} }, detune: { value: 0, setTargetAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    resume() {}
  }
  const sound = createSoundscape({ AudioContextClass: Minimal, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.step({ speed: 4, walkSpeed: 4 }), false, 'no buffer source, no step, no crash');
  assert.equal(sound.play('talk'), true, 'cues still work');
});


// --- Lane market ambience: a bed that only exists in the lane ----------------
test('the lane bed is silent everywhere except the lane', () => {
  assert.ok(laneBedGain('lane', false) > 0, 'the lane has a bed');
  assert.equal(laneBedGain('plaza', false), 0, 'the plaza does not');
  assert.equal(laneBedGain('outside', false), 0);
  assert.equal(laneBedGain(undefined, false), 0);
  assert.equal(laneBedGain('lane', true), 0, 'muting silences the bed too');
});

test('the lane bed sits under the drone and the cues', () => {
  assert.ok(LANE_BED_GAIN < MAX_AMBIENCE_GAIN, 'the bed is quieter than the drone');
  assert.ok(LANE_BED_GAIN < MAX_CUE_GAIN);
  assert.ok(LANE_BED_CUTOFF > 0 && LANE_BED_CUTOFF < 1000, 'the bed is low and muffled');
});

test('the lane bed scales with volume and cannot exceed the ambience ceiling', () => {
  assert.equal(laneBedGain('lane', false, 0), 0, 'zero volume is silent');
  assert.ok(laneBedGain('lane', false, 0.5) < laneBedGain('lane', false, 1));
  assert.ok(laneBedGain('lane', false, 99) <= MAX_AMBIENCE_GAIN);
  assert.equal(laneBedGain('lane', false, NaN), 0, 'a broken volume is silence');
});

test('setArea tracks the area even before audio starts', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.area, 'plaza', 'the plaza is the default');
  assert.equal(sound.setArea('lane'), 'lane', 'it tracks before start()');
  sound.start();
  assert.equal(sound.area, 'lane', 'start() keeps the area');
  assert.equal(sound.setArea('plaza'), 'plaza');
});

test('setArea survives a soundscape with no context or buffer support', () => {
  const sound = createSoundscape({ AudioContextClass: null, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.setArea('lane'), 'lane', 'still tracks');
  assert.equal(sound.area, 'lane');
});

test('stop() tears down the lane bed as well as the drone', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.setArea('lane');
  sound.start();
  assert.ok(made.bufferSources.length > 0, 'the bed started a looping source');
  sound.stop();
  assert.equal(made.bufferSources[0].stopped, true, 'and stop() stopped it');
  assert.equal(sound.started, false);
});

// --- Surface-aware footsteps: the ground you stand on colours the step ---------
// The ground module is a separate pure module; audio keys only off the surface
// NAME string, so these tests pin the table and the total lookup without ever
// importing anything that does not exist yet.
const SURFACES = ['water', 'lane', 'terrace', 'plaza', 'grass', 'outside'];

test('every ground surface has a finite footstep entry', () => {
  for (const name of SURFACES) {
    const entry = FOOTSTEP_SURFACES[name];
    assert.ok(entry, `surface "${name}" has no footstep entry`);
    assert.ok(Number.isFinite(entry.cutoff) && entry.cutoff > 0, `${name} needs a finite cutoff`);
    assert.ok(Number.isFinite(entry.q) && entry.q > 0, `${name} needs a finite q`);
    assert.ok(Number.isFinite(entry.gain) && entry.gain > 0, `${name} needs a finite gain`);
  }
});

test('a known surface returns its own entry, not the default', () => {
  assert.equal(footstepSurface('lane'), FOOTSTEP_SURFACES.lane);
  assert.notEqual(footstepSurface('lane').cutoff, footstepSurface('plaza').cutoff,
    'wood and stone must not filter identically');
});

test('an unknown surface falls back to the same default as no surface at all', () => {
  const def = footstepSurface();
  assert.equal(def, FOOTSTEP_SURFACES.plaza, 'the default is the plaza stone');
  for (const junk of [undefined, null, 'nope', NaN, 0, {}, []]) {
    let got;
    assert.doesNotThrow(() => { got = footstepSurface(junk); }, `footstepSurface(${String(junk)}) threw`);
    assert.equal(got, def, `footstepSurface(${String(junk)}) should be the default`);
    assert.equal(typeof got.cutoff, 'number');
    assert.equal(typeof got.q, 'number');
    assert.equal(typeof got.gain, 'number');
  }
  assert.equal(footstepSurface('plaza'), def, 'an explicit plaza is the default entry');
});

test('the surface table is frozen and lookup never mutates it', () => {
  assert.ok(Object.isFrozen(FOOTSTEP_SURFACES), 'the table itself must be frozen');
  for (const name of SURFACES) assert.ok(Object.isFrozen(FOOTSTEP_SURFACES[name]), `${name} entry must be frozen`);
  const before = JSON.stringify(FOOTSTEP_SURFACES);
  footstepSurface('lane');
  footstepSurface('junk');
  footstepSurface();
  assert.equal(JSON.stringify(FOOTSTEP_SURFACES), before, 'lookups must not mutate the table');
});

test('surface cutoffs stay in range and a surface-scaled step stays under the ceiling', () => {
  for (const name of SURFACES) {
    const entry = FOOTSTEP_SURFACES[name];
    assert.ok(entry.cutoff >= 300 && entry.cutoff <= 2200, `${name} cutoff is out of the sane range`);
    assert.ok(entry.q >= 0.7 && entry.q <= 1.1, `${name} q is out of the sane range`);
    assert.ok(entry.gain >= 0.8 && entry.gain <= 1.2, `${name} gain multiplier is out of the sane range`);
    const loudest = clampGain(footstepGain(4, 4) * entry.gain, MAX_CUE_GAIN);
    assert.ok(loudest <= MAX_CUE_GAIN, `${name} can exceed the cue ceiling`);
    assert.ok(loudest > 0, `${name} must still be audible`);
  }
  // The literal the task asks for, spelled out for the lane.
  assert.ok(clampGain(footstepGain(4, 4) * footstepSurface('lane').gain, MAX_CUE_GAIN) <= MAX_CUE_GAIN);
});

test('the default surface reproduces the old footstep filter exactly', () => {
  assert.equal(footstepSurface().cutoff, FOOTSTEP.cutoff, 'no surface keeps the old cutoff');
  assert.equal(footstepSurface().q, FOOTSTEP.q, 'no surface keeps the old q');
  assert.equal(footstepSurface().gain, 1, 'no surface keeps the old gain');
});

// --- Round 159: the north wall in the lane-bed path -------------------------
// laneBedGainAt is the position-driven bed level. Round 159 multiplies the
// crowd-murmur distance gain by occlusion.js's wall scalar, so the plaza behind
// the wall is quieter than the gateway or the lane, but never silenced.
test('laneBedGainAt muffles behind the wall, full through the gateway and lane', () => {
  const lane = laneBedGainAt({ x: 10, z: -22 });
  const gateway = laneBedGainAt({ x: 9.5, z: -16 });
  const behindGate = laneBedGainAt({ x: 9.5, z: -10 });
  const behindWall = laneBedGainAt({ x: 0, z: -15.5 });
  // The lane is the loudest spot (distance gain 1), the gateway throat sits just
  // outside the lane so it is slightly under it, and the wall cuts a fixed
  // fraction off whatever the distance rule allows.
  assert.ok(lane > 0, 'the lane must hear the bed');
  assert.ok(Math.abs(lane - LANE_BED_GAIN) < 1e-12, 'in the lane the bed is at its full gain');
  assert.ok(behindGate > 0 && behindGate <= lane + 1e-12);
  assert.ok(behindWall > 0, 'the wall muffles, it does not silence');
  assert.ok(behindWall < gateway, 'behind the wall is quieter than in the gateway');
  assert.ok(behindWall < behindGate, 'behind the wall is quieter than dead behind the gate');
  assert.ok(gateway > 0);
});

test('laneBedGainAt applies MURMUR_OCCLUDED_GAIN to the distance gain behind stone', () => {
  // (2, -10) is behind the west wall segment, well within hearing distance of
  // the lane, so the bed is exactly the distance gain times the occluded fraction.
  const occluded = laneBedGainAt({ x: 2, z: -10 });
  const distanceOnly = laneBedGainAt({ x: 2, z: -10 }, { muted: true });
  assert.equal(distanceOnly, 0, 'muted stays silent');
  assert.ok(occluded > 0 && occluded < LANE_BED_GAIN);
  // The distance rule's own answer at that spot, times the wall's fraction, is
  // what the position-driven bed must return: occlusion is the only difference.
  const distanceGain = crowdMurmurGain(2, -10, { lane: LANE, maxGain: MAX_AMBIENCE_GAIN });
  assert.ok(distanceGain > 0);
  assert.ok(Math.abs(occluded - distanceGain * MURMUR_OCCLUDED_GAIN) < 1e-12,
    `expected ${distanceGain * MURMUR_OCCLUDED_GAIN}, got ${occluded}`);
});

test('laneBedGainAt keeps the area fallback for a missing or broken listener', () => {
  // These callers have no usable position, so the old area rule must still hold:
  // in the lane with sound on the bed plays, elsewhere it is silent.
  assert.equal(laneBedGainAt(null, { area: 'lane' }), LANE_BED_GAIN);
  assert.equal(laneBedGainAt(undefined, { area: 'plaza' }), 0);
  assert.equal(laneBedGainAt({ x: NaN, z: 0 }, { area: 'lane' }), LANE_BED_GAIN);
  assert.equal(laneBedGainAt({ x: 0, z: 'x' }, { area: 'lane' }), LANE_BED_GAIN);
  assert.equal(laneBedGainAt({ x: 10, z: -22 }, { muted: true }), 0);
});

test('laneBedGainAt never exceeds the ambience cap for any listener', () => {
  for (let x = -20; x <= 20; x += 2) {
    for (let z = -28; z <= 18; z += 2) {
      const g = laneBedGainAt({ x, z });
      assert.ok(Number.isFinite(g), `non-finite at ${x},${z}`);
      assert.ok(g >= 0 && g <= MAX_AMBIENCE_GAIN, `out of range at ${x},${z}: ${g}`);
    }
  }
});

// --- Round 160: pace-derived step timbre -------------------------------------
// The step() filter used to alternate by a fixed +/-180 Hz (FOOTSTEP.cutoffJitter)
// and nothing else. Round 160 derives the cut-off from the walker's pace through
// step-variety.js, so a sprint reads brighter than a plod. These tests hold the
// soundscape to that, and pin the debug log the browser check reads.
function lastFilter(made) { return made.filters[made.filters.length - 1]; }

test('a sprint opens the step filter wider than a walk at the same stride', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2, stride: 1.35 }), true, 'the reference walk plays');
  const walkCutoff = lastFilter(made).frequency.value;
  assert.equal(sound.step({ speed: 7.0, walkSpeed: 4.2, stride: 1.35 }), true, 'the sprint plays');
  const sprintCutoff = lastFilter(made).frequency.value;
  assert.notEqual(sprintCutoff, walkCutoff, 'pace must change the filter');
  assert.ok(sprintCutoff > walkCutoff, `a sprint must be brighter: ${sprintCutoff} > ${walkCutoff}`);
});

test('the pace-driven step gain still respects the cue ceiling', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.step({ speed: 7.0, walkSpeed: 4.2, surface: 'lane', gainScale: 1 });
  // The loudest ramp target is the gain peak; it must never pass MAX_CUE_GAIN.
  const peaks = made.ramps.filter(([kind]) => kind === 'linear').map(([, v]) => v);
  assert.ok(peaks.length > 0, 'a step scheduled a gain ramp');
  assert.ok(Math.max(...peaks) <= MAX_CUE_GAIN, `gain ${Math.max(...peaks)} exceeds the ceiling`);
});

test('stepLog records a real step and clearStepLog empties it without resetting the count', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  // A step before start()/while off is a silent no-op: it must not be logged.
  const silent = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(silent.step({ speed: 4.2, walkSpeed: 4.2 }), false);
  assert.deepEqual(silent.stepLog(), { count: 0, entries: [] }, 'no-op steps are never logged');

  assert.deepEqual(sound.stepLog(), { count: 0, entries: [] }, 'nothing logged before stepping');
  assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2, stride: 1.35, variant: 1 }), true);
  const log = sound.stepLog();
  assert.equal(log.count, 1, 'a real step is counted');
  assert.equal(log.entries.length, 1, 'and its entry recorded');
  const entry = log.entries[0];
  assert.equal(entry.pace, 1, 'the reference walk has pace 1');
  assert.equal(entry.variant, 1);
  assert.ok(Math.abs(entry.strideScale - 1.01) < 1e-9);
  assert.ok(Number.isFinite(entry.cutoff) && entry.cutoff > 0);

  sound.clearStepLog();
  assert.deepEqual(sound.stepLog().entries, [], 'clearing empties the visible entries');
  assert.equal(sound.stepLog().count, 1, 'but the count keeps rising');
  assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2 }), true);
  assert.equal(sound.stepLog().count, 2, 'and keeps counting afterwards');
});

test('an overflowing pace is recorded as null and no log field is non-finite', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.step({ speed: 1e308, walkSpeed: 1e-300, surface: 'plaza' }), true);
  const entry = sound.stepLog().entries[0];
  assert.ok(entry, 'the step was logged');
  assert.equal(entry.pace, null, 'an overflowing pace reads as null, not Infinity');
  for (const field of ['at', 'speed', 'walkSpeed', 'stride', 'pace', 'strideScale', 'cutoffScale', 'gainScale', 'cutoff', 'gain']) {
    const value = entry[field];
    assert.ok(value === null || (typeof value === 'number' && Number.isFinite(value)),
      `${field} is null or finite (got ${String(value)})`);
  }
});

test('the loudness ramp is real: slower is quieter, faster is louder, same surface', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.step({ speed: 2, walkSpeed: 4.2, surface: 'lane' });
  sound.step({ speed: 4.2, walkSpeed: 4.2, surface: 'lane' });
  sound.step({ speed: 7, walkSpeed: 4.2, surface: 'lane' });
  const [slow, ref, fast] = sound.stepLog().entries;
  assert.ok(slow.gain < ref.gain, 'a slower walker steps quieter than their reference walk');
  assert.ok(ref.gain < fast.gain, 'a faster walker steps louder than their reference walk');
});

test('a stride argument is accepted and a junk stride changes nothing', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  // A long stride at a fixed speed lowers the pace, so the chosen cutoff differs
  // from the reference walk's — deterministically, twice in a row.
  sound.step({ speed: 4.2, walkSpeed: 4.2, stride: 1.8 });
  const longA = sound.stepLog().entries[0];
  sound.step({ speed: 4.2, walkSpeed: 4.2, stride: 1.8 });
  const longB = sound.stepLog().entries[1];
  assert.deepEqual(longB, longA, 'the same stride gives the same step twice');
  assert.ok(longA.pace < 1, 'a longer stride at the same speed is a lower pace');
  sound.step({ speed: 4.2, walkSpeed: 4.2 });
  const refEntry = sound.stepLog().entries[2];
  assert.ok(longA.cutoff < refEntry.cutoff,
    'the long-stride cutoff is strictly below the reference-stride cutoff on the same surface');

  // A junk stride is "unknown": it must match omitting the argument exactly.
  for (const junk of [NaN, 'x', -1]) {
    const a = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
    const b = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
    a.start(); b.start();
    a.step({ speed: 4.2, walkSpeed: 4.2, stride: junk });
    b.step({ speed: 4.2, walkSpeed: 4.2 });
    assert.deepEqual(a.stepLog().entries[0], b.stepLog().entries[0],
      `stride ${String(junk)} must behave like no stride`);
  }
});


// --- Round 163: stereo placement of steps heard from elsewhere --------------
test('a pan reaches the mixer through a StereoPannerNode and is recorded', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2, pan: -0.9 }), true);
  assert.equal(made.panners.length, 1, 'one panner per scheduled step');
  assert.equal(made.panners[0].pan.value, -0.9, 'the pan is the caller value, negative left');
  const entry = sound.stepLog().entries[0];
  assert.equal(entry.pan, -0.9, 'the log records what was heard');
  assert.equal(entry.panned, true);

  assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2, pan: 0.9 }), true);
  assert.equal(made.panners[1].pan.value, 0.9, 'positive pan is the right side');
});

test('a step pan is clamped to hard left/right and junk centres', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const cases = [
    [5, 1, 'a value past hard right clamps'],
    [-5, -1, 'a value past hard left clamps'],
    [NaN, 0, 'NaN centres rather than muting the node'],
    [Infinity, 0, 'Infinity centres'],
    ['x', 0, 'a string centres'],
    [undefined, 0, 'a missing pan leaves the step centred']
  ];
  for (const [input, expected, why] of cases) {
    const before = made.panners.length;
    assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2, pan: input }), true, why);
    assert.equal(made.panners.length, before + 1);
    const applied = made.panners[made.panners.length - 1].pan.value;
    assert.equal(applied, expected, why);
    assert.equal(sound.stepLog().entries.at(-1).pan, expected, `${why} (log)`);
  }
});

test('a context without a stereo panner still plays the step, centred', () => {
  // Older Safari has no createStereoPanner. A missing spatial cue must cost the
  // caller nothing: the step still schedules, just without the node.
  const { Fake, made } = recordingContext();
  delete Fake.prototype.createStereoPanner;
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const before = made.bufferSources.length;
  assert.equal(sound.step({ speed: 4.2, walkSpeed: 4.2, pan: -0.7 }), true);
  const entry = sound.stepLog().entries[0];
  assert.equal(entry.panned, false, 'no panner existed, and the log says so');
  assert.equal(entry.pan, 0, 'the recorded pan is the centred one that was actually used');
  assert.equal(made.bufferSources.length, before + 1, 'the step itself still played');
});

test('the panner sits between the step gain and the master, not after it', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.step({ speed: 4.2, walkSpeed: 4.2, pan: 0.5 });
  const panner = made.panners[0];
  const master = made.gains[0];
  // The step's own gain node is the last gain pushed during the step; the master
  // was built back in start(). Following one hop from the panner backwards is the
  // only way to identify it without depending on push order for everything else.
  const stepGain = made.gains.find((g) => g.connectedTo === panner);
  assert.ok(stepGain, 'some node feeds the panner');
  assert.equal(panner.connectedTo, master, 'the panner feeds the master');
  assert.notEqual(stepGain, master, 'the master itself must not be panned');
});

test('laneBedGainAt scales by phase', () => {
  const point = { x: 10, z: -22 };
  const day = laneBedGainAt(point, { phase: 'day' });
  const dusk = laneBedGainAt(point, { phase: 'dusk' });
  const night = laneBedGainAt(point, { phase: 'night' });
  assert.ok(Math.abs(day - LANE_BED_GAIN) < 1e-12);
  assert.ok(Math.abs(dusk - 0.021) < 1e-12);
  assert.ok(Math.abs(night - 0.0105) < 1e-12);
  assert.ok(day > dusk && dusk > night);
  assert.equal(laneBedGainAt(point, { muted: true, phase: 'night' }), 0);
  assert.equal(laneBedGainAt(point, { phase: 'bogus' }), day);
  assert.equal(laneBedGainAt(point, { phase: null }), day);
});

test('laneBedGainAt applies phase to the area fallback', () => {
  assert.equal(laneBedGainAt(null, { area: 'lane', phase: 'day' }), LANE_BED_GAIN);
  assert.ok(Math.abs(laneBedGainAt(null, { area: 'lane', phase: 'night' }) - 0.0105) < 1e-12);
  assert.equal(laneBedGainAt(null, { area: 'plaza', phase: 'night' }), 0);
});

test('setPhase changes tracked phase even before start', () => {
  const sound = createSoundscape({ AudioContextClass: null, preference: { enabled: true, volume: 0.7 } });
  sound.setPhase('night');
  assert.equal(sound.phase, 'night');
  sound.setPhase('day');
  assert.equal(sound.phase, 'day');
});

test('setPhase is a no-op when phase is unchanged', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.setListenerPosition(10, -22);
  sound.setArea('lane');
  const before = made.ramps.length;
  sound.setPhase('day'); // same as default
  assert.equal(made.ramps.length, before, 'no bed fade when phase unchanged');
  sound.stop();
});

test('the fountain bed is built alongside the lane bed', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.ok(made.bufferSources.length >= 2, 'lane + fountain sources');
  assert.ok(made.filters.some((f) => f.type === 'bandpass' && f.frequency.value === 900 && f.Q.value === 0.6), 'fountain bandpass filter');
  sound.stop();
});

test('stop() tears down the fountain bed too', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const recorded = made.bufferSources.length;
  assert.ok(recorded >= 2);
  sound.stop();
  assert.equal(made.bufferSources[1].stopped, true, 'fountain source stopped');
  assert.equal(sound.started, false);
});

test('setPhase fades the fountain bed as well as the lane bed', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.setListenerPosition(10, -22);
  sound.setArea('lane');
  const before = made.ramps.length;
  sound.setPhase('night');
  assert.ok(made.ramps.length >= before + 2, 'lane + fountain fades');
  sound.stop();
});

test('cueLog records a real play and clearCueLog empties it without resetting the count', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  // A cue before start()/while off is a silent no-op: it must not be logged.
  const silent = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(silent.play('quest'), false);
  assert.deepEqual(silent.cueLog(), { count: 0, entries: [] }, 'no-op cues are never logged');

  assert.deepEqual(sound.cueLog(), { count: 0, entries: [] }, 'nothing logged before playing');
  assert.equal(sound.play('quest'), true);
  const log = sound.cueLog();
  assert.equal(log.count, 1, 'a real cue is counted');
  assert.equal(log.entries.length, 1, 'and its entry recorded');
  assert.equal(log.entries[0].name, 'quest');

  sound.clearCueLog();
  assert.deepEqual(sound.cueLog().entries, [], 'clearing empties the visible entries');
  assert.equal(sound.cueLog().count, 1, 'but the count keeps rising');
  assert.equal(sound.play('refuse'), true);
  assert.equal(sound.cueLog().count, 2, 'and keeps counting afterwards');
  assert.equal(sound.cueLog().entries[0].name, 'refuse');
});

// --- Round 247: the rain bed rides the weather pulse -----------------------
test('the rain bed is built alongside the lane and fountain beds', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.ok(made.bufferSources.length >= 3, 'lane + fountain + rain sources');
  assert.ok(made.filters.some((f) => f.type === 'bandpass' && f.frequency.value === 1900 && f.Q.value === 0.45), 'rain bandpass filter');
  assert.equal(sound.rainBedGain(), 0, 'at clock 0 the pulse is dry, so the bed asks for silence');
  sound.stop();
});

test('rainBedGain follows the pulse, the volume, the mute and the lane roof', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 1 } });
  // No AudioContext work needed: the read is the pure rule.
  assert.equal(sound.setRain(75), 0.55 * RAIN_BED_MAX_GAIN, 'dusk peak, open plaza, full volume');
  assert.equal(sound.setRain(0), 0, 'a dry moment is silence');
  assert.equal(sound.setRain(15), 0.25 * RAIN_BED_MAX_GAIN, 'day peak is lower than dusk');
  sound.setArea('lane');
  assert.equal(sound.rainBedGain(), 0.25 * RAIN_BED_MAX_GAIN * RAIN_BED_COVERED_FACTOR, 'the lane roof muffles it');
  sound.setArea('plaza');
  sound.setEnabled(false);
  assert.equal(sound.rainBedGain(), 0, 'muted is silence');
  sound.setEnabled(true);
  sound.setVolume(0.5);
  assert.equal(sound.rainBedGain(), 0.125 * RAIN_BED_MAX_GAIN, 'volume scales it');
  sound.stop();
});

test('setRain keeps the last good clock on junk and fades the bed when started', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const gain = sound.setRain(75);
  assert.ok(gain > 0);
  const before = made.ramps.length;
  assert.equal(sound.setRain(NaN), gain, 'a junk second is ignored, not fatal');
  assert.equal(sound.setRain('75'), gain);
  assert.equal(made.ramps.length, before, 'and schedules no fade');
  sound.setRain(0);
  assert.ok(made.ramps.length > before, 'a real step schedules the 0.4 s fade');
  sound.stop();
});

test('stop() tears down the rain bed too and the other beds keep their slots', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const recorded = made.bufferSources.length;
  assert.ok(recorded >= 3);
  sound.stop();
  assert.equal(made.bufferSources[1].stopped, true, 'fountain source stopped');
  assert.equal(made.bufferSources[2].stopped, true, 'rain source stopped');
  assert.equal(sound.started, false);
});

test('Round 248: a wet step is brighter and louder than the dry step on the same surface', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  sound.step({ speed: 4.2, walkSpeed: 4.2, surface: 'plaza', wetness: 0 });
  sound.step({ speed: 4.2, walkSpeed: 4.2, surface: 'plaza', wetness: 1 });
  const [dry, wet] = sound.stepLog().entries;
  assert.equal(dry.wetness, 0);
  assert.equal(wet.wetness, 1);
  assert.ok(wet.cutoff > dry.cutoff, `cutoff ${wet.cutoff} > ${dry.cutoff}`);
  assert.ok(wet.gain > dry.gain, `gain ${wet.gain} > ${dry.gain}`);
  assert.ok(wet.gain <= 0.14 + 1e-12, 'the wet gain stays under the cue ceiling');
});

test('Round 248: setStepWetness drives the default wetness and junk reads as dry', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.setStepWetness(0.8), 0.8);
  sound.step({ speed: 4.2, walkSpeed: 4.2, surface: 'lane' });
  assert.equal(sound.stepLog().entries[0].wetness, 0.8);
  assert.equal(sound.setStepWetness(NaN), 0);
  sound.step({ speed: 4.2, walkSpeed: 4.2, surface: 'lane' });
  assert.equal(sound.stepLog().entries[1].wetness, 0);
  assert.equal(sound.setStepWetness(9), 1, 'clamped');
});

test('Round 253: DRIP is a short high plink within the cue ceiling', () => {
  assert.ok(DRIP.length > 0 && DRIP.length <= 0.2);
  assert.ok(DRIP.attack > 0 && DRIP.release > 0);
  assert.ok(DRIP.minHz > 0 && DRIP.minHz < DRIP.maxHz);
  assert.ok(DRIP.defaultHz >= DRIP.minHz && DRIP.defaultHz <= DRIP.maxHz);
});

test('Round 253: drip() is silent when muted, unstarted or given no gain', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  assert.equal(sound.drip({ gain: 0.05, pan: 0, pitch: 1200 }), false, 'not started yet');
  sound.start();
  const before = made.oscillators.length;
  assert.equal(sound.drip({ gain: 0, pan: 0, pitch: 1200 }), false);
  assert.equal(sound.drip({ gain: -1, pan: 0, pitch: 1200 }), false);
  assert.equal(sound.drip({ gain: NaN, pan: 0, pitch: 1200 }), false);
  assert.equal(sound.drip({ gain: 0.05, pan: 0, pitch: 0 }), false, 'no pitch is silence');
  assert.equal(sound.drip({ gain: 0.05, pan: 0, pitch: NaN }), false);
  assert.equal(sound.drip(), false);
  assert.equal(sound.dripLog().count, 0, 'nothing recorded');
  sound.setEnabled(false);
  assert.equal(sound.drip({ gain: 0.05, pan: 0, pitch: 1200 }), false, 'muted');
  assert.equal(made.oscillators.length, before, 'no oscillators made');
  sound.stop();
});

test('Round 253: drip() schedules a panned sine and records it', () => {
  const { Fake, made } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  const before = made.oscillators.length;
  assert.equal(sound.drip({ gain: 0.05, pan: -0.4, pitch: 1200 }), true);
  const osc = made.oscillators[made.oscillators.length - 1];
  assert.equal(made.oscillators.length, before + 1);
  assert.equal(osc.type, 'sine');
  assert.equal(osc.frequency.value, 1200);
  assert.ok(osc.startedAt !== undefined && osc.stoppedAt > osc.startedAt);
  const panner = made.panners[made.panners.length - 1];
  assert.ok(panner, 'a panner was used');
  assert.equal(panner.pan.value, -0.4);
  const log = sound.dripLog();
  assert.equal(log.count, 1);
  assert.equal(log.entries.length, 1);
  assert.equal(log.entries[0].gain, 0.05);
  assert.equal(log.entries[0].pan, -0.4);
  assert.equal(log.entries[0].pitch, 1200);
  assert.equal(Object.isFrozen(log.entries[0]), true);
  // Gain clamps to the cue ceiling, pitch clamps to the drip range, pan clamps to [-1, 1].
  sound.drip({ gain: 5, pan: 9, pitch: 99999 });
  const hi = sound.dripLog().entries[1];
  assert.equal(hi.gain, MAX_CUE_GAIN);
  assert.equal(hi.pan, 1);
  assert.equal(hi.pitch, DRIP.maxHz);
  sound.drip({ gain: 0.01, pan: NaN, pitch: 1 });
  const lo = sound.dripLog().entries[2];
  assert.equal(lo.pan, 0, 'junk pan is centred');
  assert.equal(lo.pitch, DRIP.minHz);
  // Clearing empties the entries but the count keeps rising.
  sound.clearDripLog();
  assert.deepEqual(sound.dripLog(), { count: 3, entries: [] });
  sound.drip({ gain: 0.02, pan: 0, pitch: 1000 });
  assert.equal(sound.dripLog().count, 4);
  assert.equal(sound.dripLog().entries.length, 1);
  sound.stop();
});

test('Round 253: drip() works without a stereo panner and the log is a bounded ring', () => {
  const { Fake, made } = recordingContext();
  delete Fake.prototype.createStereoPanner;
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 0.7 } });
  sound.start();
  assert.equal(sound.drip({ gain: 0.03, pan: 0.8, pitch: 1000 }), true);
  assert.equal(sound.dripLog().entries[0].pan, 0, 'no panner reads as centred');
  for (let i = 0; i < 50; i += 1) sound.drip({ gain: 0.03, pan: 0, pitch: 1000 });
  const log = sound.dripLog();
  assert.equal(log.count, 51);
  assert.equal(log.entries.length, 32, 'ring cap');
  sound.stop();
});

// Round 263: the rain bed's covered factor follows the listener position: the
// lane's open ends are open sky, so the bed is not muffled there.
test('round 263: the rain bed is muffled only under the canopy', () => {
  const { Fake } = recordingContext();
  const sound = createSoundscape({ AudioContextClass: Fake, preference: { enabled: true, volume: 1 } });
  sound.setRain(75);
  const open = sound.rainBedGain();
  sound.setArea('lane');
  sound.setListenerPosition(10, -21);
  assert.ok(Math.abs(sound.rainBedGain() - open * RAIN_BED_COVERED_FACTOR) < 1e-12, 'under the canopy it is muffled');
  sound.setListenerPosition(10, -17.8);
  assert.ok(Math.abs(sound.rainBedGain() - open) < 1e-12, 'the gate approach hears the open bed');
  sound.setListenerPosition(10, -25);
  assert.ok(Math.abs(sound.rainBedGain() - open) < 1e-12, 'the far dark end hears the open bed');
  sound.stop();
});
