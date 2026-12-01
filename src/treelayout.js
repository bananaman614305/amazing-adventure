// Where the parts of a richer modelled tree go, decided without a renderer.
//
// A stand-in canopy is one sphere on a tapered cylinder: cheap, but every tree
// in the treeline reads as the same stamped silhouette. The modelled trees need
// several overlapping canopy lobes, a few branches and a trunk that narrows
// towards the crown. Those placements are pure numbers and can be settled here,
// before any mesh exists, so the world only has to turn them into geometry.
//
// The lobes are seeded rather than drawn from Math.random: a saved world and a
// fresh boot must agree on every tree, and a browser check must be able to name
// the same cluster again. They use a golden-angle spiral instead of raw random
// positions so a given count always spreads around the crown instead of
// clumping on one side by chance. Each lobe's radius is reserved from the
// stand-in canopy radius, keeping the horizontal footprint inside the collider
// the player already walks around.
//
// The low tier cannot afford extra draw calls, so the detail budget makes the
// reduction an explicit decision: one lobe, no branches, a shorter trunk and
// fewer canopy rings. An unknown tier gets that conservative budget rather than
// the expensive one. Everything here is total -- no Three.js, no DOM, no clock
// reads, no throws -- and the unit tests pin the bounds and the junk behaviour.

/** Fixed seed for canopy cluster layouts, so every boot places the same tree. */
export const TREE_LAYOUT_SEED = 0x7a3c91d2;

/** Number of canopy lobes in a full-detail tree. */
export const TREE_CANOPY_CLUSTER_COUNT = 7;

/** Number of branches in a full-detail tree. */
export const TREE_BRANCH_COUNT = 4;

/** Number of rings used to make a tapered trunk. */
export const TREE_TRUNK_SEGMENTS = 8;

/** Rings around a full-detail canopy; the low tier gets three. */
export const TREE_CANOPY_RING_COUNT = 6;

/**
 * Radius of the stand-in sphere the modelled canopy replaces. The model's
 * horizontal footprint is kept inside this so the existing collider still
 * matches what the player sees.
 */
export const TREE_LAYOUT_CANOPY_RADIUS = 1.35;

/** Seed for branches, one past the canopy seed so the two streams differ. */
const TREE_BRANCH_SEED = TREE_LAYOUT_SEED + 1;

/** Spiral step for cluster and branch placement, in radians. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Hard ceiling on a requested count, so a typo cannot allocate a huge table. */
const MAX_COUNT = 64;

/** Seeded generator, junk-safe so a bad seed can never poison a layout. */
export function mulberry32(seed) {
  let t = (typeof seed === 'number' && Number.isFinite(seed) ? seed : 0) >>> 0;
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

// A negative, non-finite or non-number count reads as the authored default; an
// explicit zero is honoured so a caller can ask for no dressing at all.
function countOr(value, fallback) {
  if (!finiteNumber(value) || value < 0) return fallback;
  return Math.min(MAX_COUNT, Math.floor(value));
}

// The requested seed is used as given when finite; junk reads as 0, matching
// mulberry32's own fold, so a bad seed still produces a usable layout.
function seedOr(value) {
  return finiteNumber(value) ? value : 0;
}

/**
 * Crown lobes relative to the trunk top at the origin, as a frozen array of
 * frozen `{ x, y, z, radius }` rows. `y` is between 0.3 and 1.1, lobe radius is
 * between 0.45 and 0.85, and each centre is kept at least its own radius inside
 * {@link TREE_LAYOUT_CANOPY_RADIUS} horizontally so the model fits the collider.
 *
 * The golden-angle spiral spreads the centres around the trunk; a small seeded
 * jitter stops adjacent lobes from stacking into a visible ring. A junk count
 * gives {@link TREE_CANOPY_CLUSTER_COUNT}, a junk seed uses 0, and neither
 * throws.
 */
export function treeCanopyClusters(count = TREE_CANOPY_CLUSTER_COUNT,
  seed = TREE_LAYOUT_SEED) {
  const total = countOr(count, TREE_CANOPY_CLUSTER_COUNT);
  const next = mulberry32(seedOr(seed));
  const clusters = [];
  for (let i = 0; i < total; i += 1) {
    const radius = 0.45 + next() * 0.4;
    const angle = (i * GOLDEN_ANGLE + (next() - 0.5) * 0.35) % (Math.PI * 2);
    const reach = Math.sqrt((i + 0.5) / total) * Math.max(0, TREE_LAYOUT_CANOPY_RADIUS - radius);
    clusters.push(Object.freeze({
      x: Math.cos(angle) * reach,
      y: 0.3 + next() * 0.8,
      z: Math.sin(angle) * reach,
      radius
    }));
  }
  return Object.freeze(clusters);
}

/**
 * Branch directions relative to the trunk, as a frozen array of frozen
 * `{ yaw, pitch, length, radius }` rows. `yaw` is in [0, 2pi), `pitch` is the
 * upward angle in [0.15, 0.55] radians, length is in [0.6, 1.1] metres and
 * radius in [0.04, 0.08] metres. Yaw uses the same spiral as the crown so the
 * branches point between lobes rather than all leaning one way.
 *
 * Defaults are four branches and a seed one past {@link TREE_LAYOUT_SEED}; a
 * junk count gives four, a junk seed gives 0, and all results stay finite.
 */
export function treeBranches(count = TREE_BRANCH_COUNT,
  seed = TREE_BRANCH_SEED) {
  const total = countOr(count, TREE_BRANCH_COUNT);
  const next = mulberry32(seedOr(seed));
  const branches = [];
  for (let i = 0; i < total; i += 1) {
    const yaw = (i * GOLDEN_ANGLE + (next() - 0.5) * 0.4 + Math.PI * 2) % (Math.PI * 2);
    branches.push(Object.freeze({
      yaw,
      pitch: 0.15 + next() * 0.4,
      length: 0.6 + next() * 0.5,
      radius: 0.04 + next() * 0.04
    }));
  }
  return Object.freeze(branches);
}

/**
 * Dimensions of the tapered trunk, in metres. Takes no arguments and returns a
 * fresh frozen row each time, so callers can derive ring radii without guarding
 * and cannot edit the shared shape by mutating a returned value.
 */
export function treeTrunkTaper() {
  return Object.freeze({
    bottomRadius: 0.26,
    topRadius: 0.16,
    height: 2.6,
    segments: TREE_TRUNK_SEGMENTS
  });
}

const BUDGETS = Object.freeze({
  full: Object.freeze({
    clusters: TREE_CANOPY_CLUSTER_COUNT,
    branches: TREE_BRANCH_COUNT,
    segments: TREE_TRUNK_SEGMENTS,
    canopyRings: TREE_CANOPY_RING_COUNT
  }),
  low: Object.freeze({ clusters: 1, branches: 0, segments: 4, canopyRings: 3 })
});

/**
 * How much of the tree a quality tier may build. `full` keeps the whole
 * modelled tree; `low` keeps a single lobe and a cheap crown with no branches.
 * Only the exact string `'full'` opts in: any other tier, including junk, gets
 * the low budget so an unknown tier can never surprise the frame budget.
 */
export function treeDetailBudget(tier) {
  return tier === 'full' ? BUDGETS.full : BUDGETS.low;
}

/** Radius of the stand-in canopy sphere, in metres. */
export function treeCanopyRadius() {
  return TREE_LAYOUT_CANOPY_RADIUS;
}
