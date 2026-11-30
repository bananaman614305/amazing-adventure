// The soft, ragged rim of a rainwater puddle, decided without a GPU.
//
// Round 124 made the puddles respond to wetness, but their outline is still a
// hard circle: a PlaneGeometry quad clipped to a disc reads as a painted
// sticker on the stone rather than as a film of water that has found its own
// edge. Real water on rough paving does not stop in a perfect circle; surface
// tension and the grain of the stone pull the rim into a soft, slightly
// irregular fringe, and the very edge is a thin band where the film thins to
// nothing. This module owns that profile as a pure 2D alpha function, so
// `world.js` can bake it once into a CanvasTexture alphaMap for the shared
// puddle material -- one texture, one draw call unchanged, and the rim stops
// reading as a stencil.
//
// Everything here is seeded (mulberry32, copied rather than imported so the
// module stands alone) and pure: no Three.js, no DOM, no clock, no Math.random.
// Two identical calls produce bit-identical fields, and every export is total.

/** Seed for the ragged rim. Fixed so every run wets the same stones. */
export const PUDDLE_EDGE_SEED = 0x3c9e1f;

/** Square texture resolution the world bakes the profile onto. */
export const PUDDLE_EDGE_SIZE = 64;

/** Normalised radius inside which the film is fully opaque water. */
export const PUDDLE_EDGE_CORE = 0.62;

/** Width of the feather band outside the core, in normalised radius units. */
export const PUDDLE_EDGE_FEATHER = 0.22;

/** Amplitude of the rim's ragged displacement, in normalised radius units. */
export const PUDDLE_EDGE_RAGGED = 0.12;

/** How many lobes the ragged rim carries. */
export const PUDDLE_EDGE_LOBES = 9;

const PUDDLE_EDGE_PHASE = (() => {
  let t = PUDDLE_EDGE_SEED >>> 0;
  function rng() {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }
  return rng() * Math.PI * 2;
})();

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function clampNumber(value, lo, hi, fallback = lo) {
  if (!finiteNumber(value)) return fallback;
  return Math.min(hi, Math.max(lo, value));
}

export function puddleEdgeRimRadius(theta) {
  const t = finiteNumber(theta) ? theta : 0;
  const rim = PUDDLE_EDGE_CORE + PUDDLE_EDGE_FEATHER
    + PUDDLE_EDGE_RAGGED * Math.sin(PUDDLE_EDGE_LOBES * t + PUDDLE_EDGE_PHASE);
  if (!Number.isFinite(rim)) return PUDDLE_EDGE_CORE + PUDDLE_EDGE_FEATHER;
  return Math.min(1, Math.max(PUDDLE_EDGE_CORE, rim));
}

export function puddleEdgeAlpha(x, y) {
  const xx = finiteNumber(x) ? x : 0;
  const yy = finiteNumber(y) ? y : 0;
  const r = Math.hypot(xx, yy);
  // A hypot overflow means the sample is far outside the disc, not inside it.
  if (!Number.isFinite(r)) return 0;
  if (r <= PUDDLE_EDGE_CORE) return 1;
  const theta = Math.atan2(yy, xx);
  const rim = puddleEdgeRimRadius(theta);
  if (r >= rim) return 0;
  const span = rim - PUDDLE_EDGE_CORE;
  if (!(span > 0)) return 0;
  const u = (r - PUDDLE_EDGE_CORE) / span;
  const smooth = u * u * (3 - 2 * u);
  const alpha = 1 - smooth;
  if (!Number.isFinite(alpha)) return 0;
  return Math.min(1, Math.max(0, alpha));
}

export function puddleEdgeTexture(size) {
  const n = clampNumber(size, 1, 256, PUDDLE_EDGE_SIZE);
  const nn = Math.floor(n);
  const out = new Array(nn * nn);
  let i = 0;
  for (let yi = 0; yi < nn; yi += 1) {
    for (let xi = 0; xi < nn; xi += 1) {
      const x = (xi + 0.5) / nn * 2 - 1;
      const y = (yi + 0.5) / nn * 2 - 1;
      out[i] = puddleEdgeAlpha(x, y);
      i += 1;
    }
  }
  return out;
}

export function puddleEdgeEnabled(tier) {
  return tier !== 'off';
}

export function puddleEdgeCoreRadius() {
  return PUDDLE_EDGE_CORE;
}
