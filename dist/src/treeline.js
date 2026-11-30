// The far treeline silhouette behind the town.
//
// The horizon ridge closes the dome at the skyline, but a real view past the
// rooftops needs something closer and softer in the middle distance: a dark
// band of trees on the far side of the fields, so the eye has a second scale to
// read distance against. One unlit mesh of triangles, each tree a single dark
// triangle, is the cheapest way to get that silhouette, and keeping it as a
// silhouette (no foliage detail, no lighting) is what lets it stay one draw call
// on a phone.
//
// Everything decision-shaped is pure here: how many trees, where each one
// stands around the ring, how tall and wide its crown is, the triangles a
// renderer should build from that, and what colour and opacity the band takes
// per phase. `world.js` only turns these numbers into a mesh named
// `sky-treeline`. The trees are placed on a ring just inside the horizon ridge
// so the ridge stays the farthest thing and the treeline reads as the nearer
// edge of the distant fields.
//
// Seeded mulberry32 (copied, not imported, so this module stands alone) drives
// every jitter, so two runs give byte-identical buffers and no Math.random or
// clock read leaks in. Every export is total: junk input is coerced or skipped
// and no call can produce NaN or Infinity.

/** Radius of the ring the trees stand on, in metres. Just inside the horizon
 *  ridge so the ridge remains the farthest silhouette. */
export const TREELINE_RADIUS = 108;

/** How many trees the band carries by default. Enough to read as a continuous
 *  dark edge rather than a row of individuals, few enough that the mesh stays
 *  small. */
export const TREELINE_TREE_COUNT = 48;

/** Height of the tree bases above the world origin. Dropped well below ground
 *  so the trunks never show and only the crowns silhouette against the sky. */
export const TREELINE_BASE_Y = -26;

/** Nominal crown height above the base, and how far a crown may rise or fall
 *  from it. Together they give crowns in [7, 17] m, a gentle skyline rather
 *  than a uniform wall. */
export const TREELINE_CROWN_BASE = 12;
export const TREELINE_CROWN_VARIATION = 5;

/** Half-width of a crown at its base, in metres. Converted to an angular span
 *  per tree so the triangle sits on the ring at the right physical size. */
export const TREELINE_CROWN_HALF_WIDTH = 2.2;

/** Seed for the placement generator. Fixed so the silhouette is identical
 *  every run. */
export const TREELINE_SEED = 0x7a3c1e;

/** Upper clamp on a caller-supplied count, so a junk number cannot ask for an
 *  unbounded array of trees. */
export const TREELINE_MAX_COUNT = 200;

/** A small deterministic PRNG (mulberry32). Copied from the other pure modules
 *  rather than imported, so `treeline.js` stays independent of them. */
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** True when a value is a plain object descriptor (not null, not an array). */
function isDescriptor(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The tree descriptors for the band: an array of `{ angle, height, halfWidth }`.
 *
 * `angle` is radians around the ring, `height` is metres of crown above the
 * base, and `halfWidth` is half the crown's tangential width in metres. Each
 * tree is placed at an evenly spaced angle with a small seeded jitter, so the
 * band reads as organic rather than a picket fence, and the crowns vary in
 * height and width. The result is sorted by angle so the output order is stable
 * regardless of how the jitter lands.
 *
 * A non-finite count yields zero trees; a finite count clamps into
 * [0, TREELINE_MAX_COUNT] and floors. A non-finite seed falls back to
 * TREELINE_SEED. The call never throws and never yields NaN.
 */
export function treelineTrees(count = TREELINE_TREE_COUNT, seed = TREELINE_SEED) {
  const n = finiteNumber(count)
    ? Math.min(TREELINE_MAX_COUNT, Math.max(0, Math.floor(count)))
    : 0;
  const base = finiteNumber(seed) ? seed : TREELINE_SEED;
  const rng = mulberry32(base);

  const minHeight = TREELINE_CROWN_BASE - TREELINE_CROWN_VARIATION;
  const maxHeight = TREELINE_CROWN_BASE + TREELINE_CROWN_VARIATION;

  const trees = [];
  for (let i = 0; i < n; i += 1) {
    // Even spacing first, then a small seeded jitter so the band is organic.
    const jitter = rng() * 0.1 - 0.05;
    const angle = (i / Math.max(1, n)) * Math.PI * 2 + jitter;
    const heightRaw = TREELINE_CROWN_BASE + (rng() * 2 - 1) * TREELINE_CROWN_VARIATION;
    const height = Math.min(maxHeight, Math.max(minHeight, heightRaw));
    const halfWidth = TREELINE_CROWN_HALF_WIDTH * (0.8 + 0.4 * rng());
    trees.push({ angle, height, halfWidth });
  }

  // Stable output order: sort by angle so the renderer and tests see the same
  // sequence regardless of how the jitter lands.
  trees.sort((a, b) => a.angle - b.angle);
  return trees;
}

/**
 * The band as a non-indexed triangle list: one triangle per tree, with vertices
 * `{ x, y, z }`.
 *
 * Each tree's crown is a single triangle: a peak above the base line and two
 * base corners on the ring. The crown's half-width in metres is converted to an
 * angular span (halfWidth / radius) so the triangle keeps its physical size on
 * the ring. The peak sits at `baseY + height`; the bases sit at `baseY`.
 *
 * Invalid radius falls back to TREELINE_RADIUS (including zero, which cannot
 * divide), invalid baseY falls back to TREELINE_BASE_Y, and invalid trees are
 * skipped rather than throwing. Returns an empty array for no trees.
 */
export function treelineVertices(trees, radius = TREELINE_RADIUS, baseY = TREELINE_BASE_Y) {
  const safeRadius = (finiteNumber(radius) && radius > 0) ? radius : TREELINE_RADIUS;
  const safeBaseY = finiteNumber(baseY) ? baseY : TREELINE_BASE_Y;

  if (!Array.isArray(trees)) return [];

  const out = [];
  for (let i = 0; i < trees.length; i += 1) {
    const t = trees[i];
    if (!isDescriptor(t)) continue;
    const angle = t.angle;
    const height = t.height;
    const halfWidth = t.halfWidth;
    if (!finiteNumber(angle) || !finiteNumber(height) || !finiteNumber(halfWidth)) continue;

    const delta = halfWidth / safeRadius;
    const leftAngle = angle - delta;
    const rightAngle = angle + delta;

    const leftBase = {
      x: safeRadius * Math.cos(leftAngle),
      y: safeBaseY,
      z: safeRadius * Math.sin(leftAngle)
    };
    const peak = {
      x: safeRadius * Math.cos(angle),
      y: safeBaseY + height,
      z: safeRadius * Math.sin(angle)
    };
    const rightBase = {
      x: safeRadius * Math.cos(rightAngle),
      y: safeBaseY,
      z: safeRadius * Math.sin(rightAngle)
    };

    out.push(leftBase, peak, rightBase);
  }
  return out;
}

/**
 * The same band as one flat Float32Array of x, y, z triples, ready to hand
 * straight to a Three.js BufferAttribute. Length is trees * 3 vertices * 3
 * components (or 0 for no trees).
 */
export function treelineArray(count = TREELINE_TREE_COUNT, seed = TREELINE_SEED,
  radius = TREELINE_RADIUS, baseY = TREELINE_BASE_Y) {
  const trees = treelineTrees(count, seed);
  const vertices = treelineVertices(trees, radius, baseY);
  const out = new Float32Array(vertices.length * 3);
  for (let i = 0; i < vertices.length; i += 1) {
    const p = vertices[i];
    out[i * 3] = p.x;
    out[i * 3 + 1] = p.y;
    out[i * 3 + 2] = p.z;
  }
  return out;
}

/** Per-phase tint for the band, as a hex number. Dark green-grey by day,
 *  darker and cooler at dusk and night. Unknown phases fall back to day. */
export const TREELINE_TINTS = Object.freeze({
  day: 0x3a4a3a,
  dusk: 0x2a2a3a,
  night: 0x0a1018
});

export function treelineTint(phaseId) {
  const v = TREELINE_TINTS[phaseId];
  return typeof v === 'number' ? v : TREELINE_TINTS.day;
}

/** Per-phase opacity. Slightly more opaque at dusk, lighter at night so the
 *  dark band does not cut a hard edge against the stars. Unknown phases
 *  fall back to the day value. */
export const TREELINE_OPACITY = Object.freeze({
  day: 0.85,
  dusk: 0.9,
  night: 0.7
});

export function treelineOpacity(phaseId) {
  const v = TREELINE_OPACITY[phaseId];
  return typeof v === 'number' ? v : TREELINE_OPACITY.day;
}

/** Whether the band draws at this quality tier. It is a single cheap mesh, so
 *  it stays on in both tiers. */
export function treelineEnabled(tier) {
  return true;
}