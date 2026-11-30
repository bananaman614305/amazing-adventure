// Scenery material layers and richness decisions, without a renderer.
//
// The plaza floor has two shipped flagstone generations and the Kaggle job in
// art/kaggle/terrain_variation.py now produces a third: weathered stone with
// moss and wet patches, plus a matching normal and roughness map. That job writes
// its outputs as `terrain_*` files, so the world needs one agreed place that
// says which URLs belong to the new generation and how far they span before a
// texture repeats. Keeping that decision here means the integration in
// world.js cannot disagree with the browser checks about the family it loaded,
// and a missing file cannot turn into a NaN repeat or an undefined URL.
//
// Scenery dressing has a second problem. Grass tufts and canopies are cheap
// individually but add up, and the low quality tier exists precisely to shed
// work that is not needed to read the scene. The budget below makes that an
// explicit decision: a low tier drops the extra dressing and keeps only the
// base map, while full keeps the whole layer. Feature visibility is derived
// from the tier rather than stored on a mesh, so a tier flip can re-derive it.
//
// The per-instance tones exist because a field of identical canopies or tufts
// reads as a stamped pattern. A small seeded table gives each instance a fixed
// tint, warmth and phase offset, drawn from mulberry32 rather than Math.random
// so a saved world and a fresh boot agree. Nothing here imports Three.js, reads
// the DOM, touches the clock or throws on junk: world.js turns these numbers
// into materials and meshes, and the unit tests pin the numbers without a GPU.

/** Fixed seed for the scenery tone table, so boots and saves agree. */
export const SCENERYLAYERS_SEED = 0x5c3e7a19;

/** Number of tone variants in a full-budget table. */
export const SCENERYLAYERS_TONE_VARIANTS = 8;

/**
 * The third-generation plaza/ground maps from terrain_variation.py.
 *
 * A deliberately separate set from the v1/v2 plaza families and the soil and
 * grass families in assets.js: keeping distinct URLs lets a browser check prove
 * which generation actually loaded instead of seeing one silently replace
 * another.
 */
export const SCENERYLAYERS_TERRAIN_V3_FILES = Object.freeze({
  map: 'assets/textures/terrain_v3_albedo.webp',
  normalMap: 'assets/textures/terrain_v3_normal.webp',
  roughnessMap: 'assets/textures/terrain_v3_rough.webp'
});

/** Seeded generator, junk-safe so a bad seed can never poison a table. */
export function mulberry32(seed) {
  let t = (typeof seed === 'number' && Number.isFinite(seed) ? seed : 0) >>> 0;
  return function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function positiveOr(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value : fallback;
}

/**
 * Repeat counts for a rectangular surface, as { repeatX, repeatY }.
 *
 * Both inputs are metres. Non-finite or non-positive input falls back to the
 * plaza split, and the result is clamped so a huge authored span cannot produce
 * a silly repeat that would shimmer at grazing angles.
 */
export function sceneryLayerRepeat(spanMeters = 18, tileMeters = 3) {
  const span = positiveOr(spanMeters, 18);
  const tile = positiveOr(tileMeters, 3);
  // A ceiling of 64 keeps a mistyped span from asking for thousands of tiles,
  // which would alias into noise at grazing angles.
  const count = Math.min(64, Math.max(1, Math.round(span / tile)));
  return Object.freeze({ repeatX: count, repeatY: count });
}

function surface(id, spanMeters, tileMeters) {
  const { repeatX, repeatY } = sceneryLayerRepeat(spanMeters, tileMeters);
  return Object.freeze({
    id,
    map: SCENERYLAYERS_TERRAIN_V3_FILES.map,
    normalMap: SCENERYLAYERS_TERRAIN_V3_FILES.normalMap,
    roughnessMap: SCENERYLAYERS_TERRAIN_V3_FILES.roughnessMap,
    spanMeters,
    tileMeters,
    repeatX,
    repeatY
  });
}

/**
 * Known scenery surfaces. Both use the v3 maps but at different physical scales:
 * the plaza is an 18 m disc laid at 3 m per tile (6x6), while the wider ground
 * ring spans 24 m (8x8). Sharing the maps keeps them the same quarried stone;
 * the different span stops the two surfaces reading as one tiled sheet.
 */
export const SCENERYLAYERS_SURFACES = Object.freeze({
  'plaza-v3': surface('plaza-v3', 18, 3),
  ground: surface('ground', 24, 3)
});

const SURFACE_ALIASES = Object.freeze({
  plaza: 'plaza-v3',
  'plaza-floor': 'plaza-v3',
  'plaza_floor_v3': 'plaza-v3',
  'terrain-v3': 'plaza-v3',
  'ground-v3': 'ground',
  lawn: 'ground'
});

/**
 * The layer descriptor for a surface id, including its repeat counts.
 *
 * Unknown or junk ids fall back to the plaza generation rather than returning
 * undefined URLs: a caller that cannot name a surface still gets a usable,
 * finite descriptor, and the `id` field says which family it actually received.
 */
export function sceneryLayerFor(surfaceId) {
  const key = typeof surfaceId === 'string' ? surfaceId.trim().toLowerCase() : '';
  const id = SURFACE_ALIASES[key] || key;
  return SCENERYLAYERS_SURFACES[id] || SCENERYLAYERS_SURFACES['plaza-v3'];
}

function boundedCount(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(32, Math.max(0, Math.floor(value)));
}

/**
 * A frozen table of per-instance tones: `tint` scales a base colour, `warmth`
 * runs from -1 (cool) to 1 (warm), and `phase` is a 0..2pi offset for sway.
 *
 * Count and seed are guarded: a junk count gives the authored variant total,
 * and a junk seed uses seed 0. Every row stays in range for any input, so a
 * caller can multiply a colour by `tint` without fearing NaN.
 */
export function sceneryLayerTones(count = SCENERYLAYERS_TONE_VARIANTS,
  seed = SCENERYLAYERS_SEED) {
  const next = mulberry32(seed);
  const rows = [];
  for (let i = 0; i < boundedCount(count, SCENERYLAYERS_TONE_VARIANTS); i += 1) {
    rows.push(Object.freeze({
      tint: 0.9 + next() * 0.2,
      warmth: next() * 2 - 1,
      phase: next() * Math.PI * 2
    }));
  }
  return Object.freeze(rows);
}

const BUDGETS = Object.freeze({
  full: Object.freeze({
    tier: 'full',
    dressingVisible: true,
    maxDressingInstances: 180,
    toneVariants: SCENERYLAYERS_TONE_VARIANTS,
    textureLayers: 3
  }),
  low: Object.freeze({
    tier: 'low',
    dressingVisible: false,
    maxDressingInstances: 0,
    toneVariants: 1,
    textureLayers: 1
  })
});

const FEATURES = Object.freeze({
  'terrain-v3': Object.freeze({ full: true, low: true }),
  dressing: Object.freeze({ full: true, low: false }),
  'canopy-tone': Object.freeze({ full: true, low: false }),
  'tuft-dressing': Object.freeze({ full: true, low: false })
});

/** Richness budget for a tier; any unrecognised tier gets the conservative low. */
export function sceneryLayerBudget(tier) {
  return tier === 'full' ? BUDGETS.full : BUDGETS.low;
}

/** Whether one dressing feature should be built at this tier. */
export function sceneryLayerVisible(tier, feature) {
  const key = typeof feature === 'string' ? feature.trim().toLowerCase() : '';
  const row = FEATURES[key];
  if (!row) return false;
  return tier === 'full' ? row.full : row.low;
}
