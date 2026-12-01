// Loading the hand-made assets and the procedural texture families: a modelled
// fountain plus the paving, wall, wood, brick and leaf materials.
//
// Design rules that shaped this file:
//   - The game must never depend on an asset to run. If the fetch fails (offline,
//     a stale cache, a host that 404s a binary), the caller keeps the procedural
//     fountain it already had. Assets are an upgrade, not a dependency.
//   - Loading is asynchronous, so it must not block play. The fountain appears a
//     moment after the world does; nothing else waits on it.
//   - The placement/fallback decisions are pure functions here so they can be
//     unit-tested without a browser or a renderer.

/** Where the fountain sits, and how big the collider around it is. */
export const FOUNTAIN_SPOT = { x: 0, z: 0 };
// The modelled fountain has a 1.95 m radius plinth. The collider is slightly
// larger so the player cannot stand inside the stonework, and square because the
// movement system only knows AABBs. 2.15 keeps the octagonal corners outside.
export const FOUNTAIN_COLLIDER = 2.15;

/** Texture files the stone material needs, relative to the served root. */
export const STONE_TEXTURE_FILES = {
  map: 'assets/textures/stone_albedo.webp',
  normalMap: 'assets/textures/stone_normal.webp',
  roughnessMap: 'assets/textures/stone_rough.webp'
};

export const COBBLE_TEXTURE_FILES = {
  map: 'assets/textures/cobble_albedo.webp',
  normalMap: 'assets/textures/cobble_normal.webp',
  roughnessMap: 'assets/textures/cobble_rough.webp'
};

/**
 * The plaza floor's own paving family.
 *
 * Deliberately separate from COBBLE_TEXTURE_FILES: the market lane is laid with
 * small rounded worn cobbles while the plaza is dressed with large rectangular
 * flagstones. Same shader, different maps, so the two surfaces read as
 * different places underfoot rather than one texture tiled twice.
 */
export const PLAZA_FLOOR_TEXTURE_FILES = {
  map: 'assets/textures/plaza_floor_albedo.webp',
  normalMap: 'assets/textures/plaza_floor_normal.webp',
  roughnessMap: 'assets/textures/plaza_floor_rough.webp'
};

/**
 * The second-generation plaza flagstone family (round 100).
 *
 * This is the same plaza paving read as PLAZA_FLOOR_TEXTURE_FILES, re-authored
 * with staggered joints, a per-stone warm/cool tint and deeper relief so the
 * floor no longer reads as one regular grid underfoot. It is deliberately a
 * separate set of files rather than a replacement: keeping the round-61 maps in
 * place means that first set stays reproducible, and the browser check can tell
 * the two generations apart (and prove the v2 set actually loaded) instead of
 * seeing one silently overwrite the other.
 */
export const PLAZA_FLOOR_V2_TEXTURE_FILES = {
  map: 'assets/textures/plaza_floor_v2_albedo.webp',
  normalMap: 'assets/textures/plaza_floor_v2_normal.webp',
  roughnessMap: 'assets/textures/plaza_floor_v2_rough.webp'
};

/**
 * The third-generation plaza/ground flagstone family (round 129).
 *
 * A separate family from the plaza v1/v2 sets because it comes from a different
 * generator: art/kaggle/terrain_variation.py makes weathered flagstone with moss
 * and wet patches rather than the re-authored regular courses of v2 or the
 * round-61 paving, and its outputs are seam-checked for edge-to-edge tiling.
 * Keeping three distinct URLs matters twice: a browser check can prove which
 * generation actually dressed the floor instead of seeing one silently replace
 * another, and the older sets stay on disk as documented fallbacks when a v3
 * file is missing. The paths mirror SCENERYLAYERS_TERRAIN_V3_FILES in the pure
 * scenerylayers module; this object is the loader's source of truth.
 */
export const TERRAIN_V3_TEXTURE_FILES = {
  map: 'assets/textures/terrain_v3_albedo.webp',
  normalMap: 'assets/textures/terrain_v3_normal.webp',
  roughnessMap: 'assets/textures/terrain_v3_rough.webp'
};

/**
 * The roof shingles' own tile family.
 *
 * The shingles are an InstancedMesh of a 1 x 1 m box, each instance scaled to
 * its plane's width/depth, and the plane's top face carries BoxGeometry's
 * authored 0..1 UVs. So a 1 m tile is one repeat across every instance: no
 * repeat count, no box projection, no per-instance UV work. That makes this
 * family structurally different from the box-projected ones (the plaza,
 * terrace, prop families): applyTextureFamily is called with a 1 x 1 m span and
 * 1 m tile, and the texture's repeat lands at 1:1.
 *
 * A separate set from ROOF_TEXTURE_FILES (the `HouseRoof`/`MarketRoof`/
 * `StallRoof` materials): the timber family reads as timber on the modelled
 * gables, but the flat shingle geometry is its own warm-tan surface, so it gets
 * its own set rather than borrowing planks.
 */
export const ROOF_SHINGLE_TEXTURE_FILES = {
  map: 'assets/textures/roof_shingle_albedo.webp',
  normalMap: 'assets/textures/roof_shingle_normal.webp',
  roughnessMap: 'assets/textures/roof_shingle_rough.webp'
};

export const GRASS_TEXTURE_FILES = {
  map: 'assets/textures/grass_albedo.webp',
  normalMap: 'assets/textures/grass_normal.webp',
  roughnessMap: 'assets/textures/grass_rough.webp'
};

export const HOUSE_ASSET = 'assets/house.glb';

/** Authored size of the house trim model (roof span 8 x 6, chimney to 5.33). */
export const HOUSE_MODEL_SIZE = { width: 8.1, depth: 6.2, height: 5.33 };

export const HOUSE_DETAIL_ASSET = 'assets/house-detail.glb';

/** Authored size of the house detail overlay: shutters, window boxes, front
 *  step, guttering and chimney pot. The overlay sits on the existing house, so
 *  its footprint may not exceed the house's roof span (8 x 6). */
export const HOUSE_DETAIL_MODEL_SIZE = { width: 8.2, depth: 6.2, height: 5.8 };

export const GATE_DOOR_ASSET = 'assets/gate_door.glb';

/** Authored size of the gate door model (matches the procedural box). */
export const GATE_DOOR_MODEL_SIZE = { width: 3.0, height: 2.9, depth: 0.28 };

export const FOUNTAIN_ASSET = 'assets/fountain.glb';
export const BARREL_ASSET = 'assets/barrel.glb';

/** Authored size of the barrel model, so instances can be scaled to fit. */
export const BARREL_MODEL_SIZE = { radius: 0.46, height: 1.30 };

export const STALL_ASSET = 'assets/stall.glb';

/** Authored size of the stall model, so instances can be scaled to fit. */
export const STALL_MODEL_SIZE = { width: 1.2, depth: 3.2, height: 1.35 };

export const LAMP_ASSET = 'assets/lamp.glb';

/** Authored size of the lamp model: the post is 3 m, the lantern overhangs. */
export const LAMP_MODEL_SIZE = { postHeight: 3.0, lanternHeight: 0.55 };

export const MARKET_STALL_ASSET = 'assets/market_stall.glb';

/** Authored size of the market stall model (the larger of the two). */
export const MARKET_STALL_MODEL_SIZE = { width: 4.0, depth: 0.4, height: 1.25 };

export const BENCH_ASSET = 'assets/bench.glb';

/** Authored size of the bench model. */
export const BENCH_MODEL_SIZE = { width: 2.2, depth: 0.7, height: 1.05 };

/**
 * The north terrace's furniture: a timber pergola with top beams and cross
 * slats, plus two stone planters with inset soil tops. The terrace was a bare
 * slab until this asset gave it a silhouette someone built and uses, so the
 * north end reads as a place rather than as ground.
 *
 * Authored around the footprint centre with the ground at y = 0 and the front
 * facing glTF +Z (the plaza), so world.js sets position only, no rotation.
 */
export const TERRACE_DETAIL_ASSET = 'assets/terrace-detail.glb';

/** Authored size of the terrace furniture: the pergola's footprint and height.
 *  The planters sit inside it, so they need no separate extent. */
export const TERRACE_DETAIL_MODEL_SIZE = { width: 3.4, depth: 2.6, height: 2.7 };

export const NOTICE_ASSET = 'assets/notice.glb';

/** Authored size of the notice board model. */
export const NOTICE_MODEL_SIZE = { width: 0.2, depth: 1.4, height: 2.0 };

export const CRATE_ASSET = 'assets/crates.glb';

/** Authored size of one crate model. */
export const CRATE_MODEL_SIZE = { width: 1.2, depth: 1.2, height: 1.2 };

export const TREE_ASSET = 'assets/tree.glb';

/**
 * The terrace banner: a hanging cloth panel on a rod, modelled in Blender
 * (art/blender/make_banner.py). Round 71 replaced the old 2.4 x 1.1 plane
 * (5.28 m2 of flat #2f5d8a) at the terrace lip, which was the largest flat
 * surface left in the plaza. A plane has no thickness, no rod and no cast
 * shadow, so at the terrace lip -- the first thing the player sees cresting the
 * ramp -- it read as a sticker.
 *
 * Authored around the cloth centre with the front facing glTF +Z (the plaza), so
 * world.js sets position only, no rotation.
 */
export const BANNER_ASSET = 'assets/banner.glb';

/** Authored size of the banner model (cloth panel + rod overhang). */
export const BANNER_MODEL_SIZE = { width: 2.4, height: 1.1, rodOverhang: 0.21 };

/** Authored size of the tree model (trunk + canopy). */
export const TREE_MODEL_SIZE = { trunkRadius: 0.22, trunkHeight: 2.6, canopyRadius: 1.35 };

export const BARK_TEXTURE_FILES = {
  map: 'assets/textures/bark_albedo.webp',
  normalMap: 'assets/textures/bark_normal.webp',
  roughnessMap: 'assets/textures/bark_rough.webp'
};

export const WOOD_TEXTURE_FILES = {
  map: 'assets/textures/wood_albedo.webp',
  normalMap: 'assets/textures/wood_normal.webp',
  roughnessMap: 'assets/textures/wood_rough.webp'
};

export const DOORMAT_TEXTURE_FILES = {
  map: 'assets/textures/doormat_albedo.webp',
  normalMap: 'assets/textures/doormat_normal.webp',
  roughnessMap: 'assets/textures/doormat_rough.webp'
};

export const SOIL_TEXTURE_FILES = {
  map: 'assets/textures/soil_albedo.webp',
  normalMap: 'assets/textures/soil_normal.webp',
  roughnessMap: 'assets/textures/soil_rough.webp'
};

export const PLASTER_TEXTURE_FILES = {
  map: 'assets/textures/plaster_albedo.webp',
  normalMap: 'assets/textures/plaster_normal.webp',
  roughnessMap: 'assets/textures/plaster_rough.webp'
};

export const BRICK_TEXTURE_FILES = {
  map: 'assets/textures/brick_albedo.webp',
  normalMap: 'assets/textures/brick_normal.webp',
  roughnessMap: 'assets/textures/brick_rough.webp'
};

export const LAMP_TEXTURE_FILES = {
  map: 'assets/textures/lamp_albedo.webp',
  normalMap: 'assets/textures/lamp_normal.webp',
  roughnessMap: 'assets/textures/lamp_rough.webp'
};

/**
 * Roofing family: overlapping timber shingles for the house, market stalls and
 * lane stalls. These three share `HouseRoof`/`MarketRoof`/`StallRoof` materials
 * and were the single largest remaining flat mass in the plaza (about 190 m2 of
 * untextured triangles), so one warm tan family dresses all of them.
 */
export const ROOF_TEXTURE_FILES = {
  map: 'assets/textures/roof_albedo.webp',
  normalMap: 'assets/textures/roof_normal.webp',
  roughnessMap: 'assets/textures/roof_rough.webp'
};

/**
 * Cloth family: a plain woven textile for the lane sacks (`SackCloth`) and the
 * modelled cast's coats (`Cloth`). The albedo is deliberately **neutral**: it is
 * a mid-grey weave with no hue of its own, because the cast coats multiply it by
 * each NPC's authored coat colour (mara 0x2F5D8A, oswin 0x7A4B2A, ...). A warm
 * tan albedo would drag all six coats toward tan, so the colour comes from the
 * material and only the weave comes from the map.
 */
export const CLOTH_TEXTURE_FILES = {
  map: 'assets/textures/cloth_albedo.webp',
  normalMap: 'assets/textures/cloth_normal.webp',
  roughnessMap: 'assets/textures/cloth_rough.webp'
};

/**
 * Skin family (round 76): the modelled cast's heads, noses, hands and thumbs.
 *
 * A live audit measured 1.31 m2 of flat `Skin` across 36 meshes -- the largest
 * mass left after the coats and props were dressed -- and it is the surface a
 * player looks at most closely, because Talk puts the camera about 2 m from a
 * 0.31 m head. The albedo is NEUTRAL: it carries only crease self-shadowing and
 * a faint pore speckle, so `map x material.colour` keeps every NPC's authored
 * skin tone (0xA87B5A..0xE0B892) instead of washing six faces toward one shade.
 * Generated by art/kaggle/skin_textures.py (512x512, lossless WebP).
 */
export const SKIN_TEXTURE_FILES = {
  map: 'assets/textures/skin_albedo.webp',
  normalMap: 'assets/textures/skin_normal.webp',
  roughnessMap: 'assets/textures/skin_rough.webp'
};

/**
 * Hair family (round 76): the cast's caps, bun and tail (8 meshes, 0.67 m2).
 *
 * Combed strands rather than a woven or matted pattern, generated at a 0.22 m
 * tile so one lock lands at ~9 mm on a 0.35 m head. Neutral albedo for the same
 * reason as skin: hair runs from 0x1F1A16 to 0x8A5A2A across the cast and the
 * material tint has to remain the dye.
 */
export const HAIR_TEXTURE_FILES = {
  map: 'assets/textures/hair_albedo.webp',
  normalMap: 'assets/textures/hair_normal.webp',
  roughnessMap: 'assets/textures/hair_rough.webp'
};

/**
 * Foliage family for the tree canopies (about 271 m2 of flat green geometry).
 * A low-poly canopy has almost no silhouette detail, so the normal map carries
 * the read: dense leaf clusters with a strong vein crease.
 */
export const LEAF_TEXTURE_FILES = {
  map: 'assets/textures/leaf_albedo.webp',
  normalMap: 'assets/textures/leaf_normal.webp',
  roughnessMap: 'assets/textures/leaf_rough.webp'
};

/**
 * The painted-canvas banner design (round 71). Deliberately **non-tiling**: it
 * is a single painted panel -- a blue ground, a gold border band, a shield and
 * star -- and the BannerCanvas mesh carries authored 0..1 UVs covering the design
 * exactly once. Any repeat would cut a seam through the middle of the emblem, so
 * the banner is applied by its own path (see upgradeBanner) rather than through
 * applyTextureFamily, which forces RepeatWrapping.
 *
 * The albedo carries its own paint colour (the materials audit measures it), so
 * the material tint stays white or the paint would be multiplied down twice.
 */
export const BANNER_TEXTURE_FILES = {
  map: 'assets/textures/banner_albedo.webp',
  normalMap: 'assets/textures/banner_normal.webp',
  roughnessMap: 'assets/textures/banner_rough.webp'
};

/**
 * Felt family for the lane bunting pennants (`BuntingRed` / `BuntingGold`).
 *
 * The 28 triangular flags (0.16 x 0.22 m, `ConeGeometry(0.09, 0.22, 3)` in
 * world.js) were deliberately left flat in rounds 67-71: a 1.2 m cloth weave
 * projects to about one fifth of a texel on a surface that small, so the flags
 * would gain a faint smear and lose their dye colour for nothing. Felt -- short
 * matted fibres, no grid -- has the right scale, so this set is generated at
 * flag scale instead (art/kaggle/felt_textures.py, 512 x 512 lossless WebP).
 *
 * The albedo is neutral-white with only the nap shading the valleys, so the
 * family multiplies by each material's authored dye (0xc9553f / 0xe0b552) and
 * the flags stay red and gold rather than turning into one grey colour. The
 * roughness map is almost flat (0.85-0.93): felt is matte, and this is what
 * keeps a flag from catching a sun glint that cloth never would.
 */
export const FELT_TEXTURE_FILES = {
  map: 'assets/textures/felt_albedo.webp',
  normalMap: 'assets/textures/felt_normal.webp',
  roughnessMap: 'assets/textures/felt_rough.webp'
};

/**
 * Leather family for the modelled cast's boots (`Boot`, 18 meshes, 1.49 m2).
 *
 * The boots are small (0.15 x 0.25 x 0.19 m) and authored as flat dark
 * grey-brown (#726c66) with no UVs, so they are box-projected at boot scale
 * rather than sharing a larger family's tile. The albedo is neutral so the
 * authored boot colour survives tinting; the maps supply relief and
 * self-shadowing only.
 */
export const LEATHER_TEXTURE_FILES = {
  map: 'assets/textures/leather_albedo.webp',
  normalMap: 'assets/textures/leather_normal.webp',
  roughnessMap: 'assets/textures/leather_rough.webp'
};

/**
 * Paper family for the job board (Round 83).
 *
 * The plaza work board's face (BoardFace, 1.2 x 0.9 m) and its three pinned
 * slips (BoardPaper) are authored as flat cream (#d8c9a8 / #f2ead6) planes.
 * A fibrous paper/parchment albedo with gentle tooth at a 0.3 m tile reads as
 * pinned paper rather than a flat colour, and the slips share the same map.
 *
 * The albedo is cream with faint fibre variation, so the material tint must
 * stay white or the cream gets multiplied down; the family carries no authored
 * hue of its own.
 */
export const PAPER_TEXTURE_FILES = {
  map: 'assets/textures/paper_albedo.webp',
  normalMap: 'assets/textures/paper_normal.webp',
  roughnessMap: 'assets/textures/paper_rough.webp'
};

/**
 * Rope family for the lane bunting's rope strand (`LaneRope`).
 *
 * The 3 thin boxes (2 cm diameter, 1.92 m2 total) that span the lane were
 * authored as flat brown (#6b5236) with no maps and no UVs. A 2 cm rope should
 * read as laid fibre, so it gets a procedural twisted-fibre map at a 0.08 m
 * tile (see ROPE_TILE_METERS / src/rope.js). The albedo is neutral grey-brown
 * so the authored brown survives tinting (keepTint true).
 */
export const ROPE_TEXTURE_FILES = {
  map: 'assets/textures/rope_albedo.webp',
  normalMap: 'assets/textures/rope_normal.webp',
  roughnessMap: 'assets/textures/rope_rough.webp'
};

/**
 * Metres per felt tile, in UV space.
 *
 * Chosen against the thing that actually has to read as felt: a bunting pennant
 * is a 0.18 m cone. A 0.5 m tile (the size the house/plaster families use) put
 * the *whole flag inside one third of one tile*, so the nap was magnified past
 * the point where mipmapping keeps it -- the A/B proved it, with albedo std
 * raised to 0.115 the on-flag luminance still only moved 1.1/255 and high
 * frequency did not move at all. At 0.18 m the tile is one flag face wide, so
 * the nap is at the scale it was authored for and the fibre survives both the
 * magnification and the trilinear filtering. 4x4 tiles fit in the cone's UV
 * budget, so this is also the smallest tile that stays seam-cheap.
 */
export const BUNTING_TILE_METERS = 0.18;

/**
 * Water family for the modelled fountain's two discs.
 *
 * `FountainWaterLower` (r = 1.40 m) and `FountainWaterUpper` (r = 0.66 m) were
 * authored as flat `MeshStandardMaterial` octagons: #97c8e3, roughness 0.15,
 * metalness 0.1, opaque, no maps and no UVs. In a plaza whose stone, wood, iron,
 * cloth and felt are all mapped, a uniform blue disc is the last obviously
 * plastic surface in the centre of the world.
 *
 * The albedo is a pale blue-green with faint depth variation rather than a
 * saturated blue, so the surface still reads as water under a warm dusk sky as
 * well as at noon. The roughness map is deliberately near-mirror (0.02..0.16):
 * a still fountain reflects the sky and the surrounding stone through
 * `scene.environment`, which is what actually makes it look wet.
 */
export const WATER_TEXTURE_FILES = {
  map: 'assets/textures/water_albedo.webp',
  normalMap: 'assets/textures/water_normal.webp',
  roughnessMap: 'assets/textures/water_rough.webp'
};

/**
 * Metres per water tile.
 *
 * The ripple wavelengths in `art/kaggle/water_textures.py` are authored in
 * metres against a 1.0 m tile: 3 cycles per tile is a 33 cm swell, 21 cycles is
 * a 4.8 cm chop. The lower disc is 2.8 m across, so a 1.0 m tile shows three
 * swells across the basin -- the scale real fountain chop has at that size.
 */
export const WATER_TILE_METERS = 1.0;

/**
 * Which loaded family dresses which authored material, and at what tile size.
 *
 * The prop GLBs are authored untextured and blend-named (`BenchWood`, `Canopy`,
 * `HouseRoof`), so the family is chosen from the material name, not the mesh. One
 * tile size per family is the whole point: box-projected UVs are in metres, so a
 * 0.5 m crate and a 6 m awning read at the same texel density without any
 * per-surface repeat.
 *
 * Order matters. `BarkWood` is renamed by upgradeBark() after it dresses the
 * trunks, and it contains "Wood", so the bark family must be tested before the
 * generic wood one or the last pass wins and overwrites the bark maps with
 * planks.
 */
export const PROP_FAMILIES = [
  {
    id: 'leaf',
    // The canopy is authored as `Canopy` (tree.glb) with no "leaf" in the name.
    test: /canopy|leaf|foliage/i,
    files: LEAF_TEXTURE_FILES,
    tileMeters: 0.9,
    roughness: 0.92
  },
  {
    id: 'roof',
    // Only the three roof materials carry this word: HouseRoof, MarketRoof and
    // StallRoof. Keeping the pattern tight matters -- the shipped GLBs have no
    // cloth awning material, so a broader `/awning|c cloth/` would dress a
    // future cloth material with shingles.
    test: /roof/i,
    files: ROOF_TEXTURE_FILES,
    tileMeters: 1.1,
    roughness: 0.9
  },
  {
    id: 'bark',
    // `BarkWood` is what upgradeBark() renames the trunks to, and `Trunk` is the
    // authored tree.glb name; both are bark, not planks. Tested before `wood`
    // because `BarkWood` contains "Wood" -- otherwise the wood family would win
    // and overwrite the trunk maps with plank grain.
    test: /bark|trunk/i,
    files: BARK_TEXTURE_FILES,
    tileMeters: 1.2,
    roughness: 0.85
  },
  {
    id: 'wood',
    // Round 97: the terrace furniture's timber members
    // (TerraceTimber, TerraceTimberDark) join the plank family. `timber` is added
    // to the pattern rather than a new family, because the pergola reads as the
    // same workshop timber as the crates and benches. Tested after `bark` so a
    // future `BarkTimber` (none exists today) would still win bark; `BarkWood`
    // contains `Wood` but not `Timber`, so the ordering is unchanged in practice.
    test: /wood|timber/i,
    files: WOOD_TEXTURE_FILES,
    tileMeters: 1.5,
    roughness: 0.78
  },
  {
    // The modelled house's brick gables and chimney (round 66). Tight on purpose:
    // the procedural house walls keep their own upgradeWoodBrick() repeat, and
    // no other shipped material carries "Brick".
    id: 'brick',
    test: /brick/i,
    files: BRICK_TEXTURE_FILES,
    tileMeters: 2,
    roughness: 0.9
  },
  {
    // The house trim: window frames, door jambs and the chimney cap. A broad
    // /stone/ would also catch the fountain's Stone and StoneDark, which keep
    // their own tinted pass, so the test stays anchored to the house's material
    // name. The tile matches TERRACE_TEXTURE_TILE_METERS, which is declared
    // further down this file, hence the literal.
    id: 'stone',
    // Round 97: the terrace planters' stone (TerraceStone) joins the house
    // trim family. The pattern stays anchored (`housestone` OR `terracestone`)
    // rather than a broad /stone/, so the fountain's `Stone`/`StoneDark` and any
    // future `Stone*` material keep their own tinted pass -- see the test that
    // pins StoneDark as flat.
    test: /housestone|terracestone/i,
    files: STONE_TEXTURE_FILES,
    tileMeters: 1.6,
    roughness: 0.9
  },
  {
    // Round 111: the house front step's coir mat. Tight on purpose: only the
    // modelled house's `HouseDoormat` mesh carries this material, and a broad
    // /doormat|mat/ would risk swallowing a future `FloorMat` that keeps its own
    // pass. Reuses the bespoke doormat_* bake; the albedo carries the coir
    // colour, so keepTint stays false.
    id: 'doormat',
    test: /^housedoormat$/i,
    files: DOORMAT_TEXTURE_FILES,
    tileMeters: 0.35,
    roughness: 0.92
  },
  {
    // Round 111: the terrace planters' soil tops. Tight on purpose: only the two
    // `TerracePlanter*Soil` meshes carry `TerraceSoil`. Reuses the bespoke
    // soil_* bake (damp earth, clumps + pebbles); keepTint false because the
    // albedo carries the earth colour.
    id: 'soil',
    test: /^terracesoil$/i,
    files: SOIL_TEXTURE_FILES,
    tileMeters: 0.25,
    roughness: 0.78
  },
  {
    // Round 70: painted ironwork. The barrel hoops, crate bands, bench
    // brackets, gate studs/straps, notice-board frame and the plaza lamp posts
    // (~62 m2 of flat grey) all share one painted-metal read. The lamp family
    // is the closest match on disk: the same dark blue-grey chipped paint the
    // lane lantern already uses, so the props and the fixtures finally look
    // like one workshop made them. This reused LAMP_TEXTURE_FILES instead of a
    // new Kaggle job, because a second near-identical iron set would drift.
    //
    // No `keepTint`: the lamp albedo already carries the paint colour (mean
    // ~0.28 dark grey), so the material tint must stay white or the paint gets
    // multiplied down to near-black. The authored #848588 would double-tint.
    //
    // The negative lookahead keeps the lane lamp's already-dressed
    // `LampIronPainted` (upgradeLaneLamp) out of this family even if that group
    // ever reaches the prop registry; `LampGlass` and `Steel` never match.
    id: 'iron',
    test: /iron(?!painted)/i,
    files: LAMP_TEXTURE_FILES,
    tileMeters: 0.6,
    roughness: 0.6,
    // Painted iron still catches the sky. The dressing loop's default is fully
    // dielectric, which would leave these bands looking like matte grey paint;
    // the lane lantern that shares this map set uses 0.55, so a matching-ish
    // 0.45 keeps the props and the fixtures reading as the same metal without
    // making 0.1 m barrel hoops look like chrome.
    metalness: 0.45
  },
  {
    // Round 67: woven cloth. Two very different consumers share one map -- the
    // lane's `SackCloth` sacks (3 meshes, 3.58 m2 measured) and the cast's
    // `Cloth` coats/legs/sleeves (23 meshes, 13.68 m2 measured). The pattern
    // stays tight ("cloth")
    // so it cannot swallow a future `SackTie` (the pinched neck, still flat) or
    // any other material. Last in the list: it must not pre-empt roof/bark/wood.
    id: 'cloth',
    test: /cloth/i,
    files: CLOTH_TEXTURE_FILES,
    // Unlike the plank/brick/stone families, the cloth albedo has no colour of
    // its own -- it is a neutral mid-grey weave (see CLOTH_TEXTURE_FILES). So a
    // family that keeps whatever tint its source material authored gets the
    // right result by multiply: the lane sacks stay burlap brown, the cast
    // coats stay their own palette colours. Without this flag the dressing loop
    // would paint every consumer flat white and the weave would be the only
    // thing left of them.
    keepTint: true,
    tileMeters: 1.2,
    roughness: 0.95
  }
];

/**
 * The bunting felt dressing rule.
 *
 * Kept out of PROP_FAMILIES because that table drives `upgradePropFamilies()`,
 * which assumes metre-space UVs after `projectBoxGeometry()` and a per-registry
 * fallback tile. The bunting flags get their own metre-scale projection in
 * `upgradeBuntingFelt()`, so this object exists to describe the felt pass in one
 * place (the tests and the dressing loop both read it) without pretending the
 * lane flags are a prop registry family.
 *
 * `keepTint` is what preserves the red/gold dyes: the felt albedo carries no
 * hue of its own.
 */
export const FELT_FAMILY = {
  id: 'felt',
  test: /bunting/i,
  files: FELT_TEXTURE_FILES,
  // Flags are 0.16 x 0.22 m; the tile is one flag face wide (see
  // BUNTING_TILE_METERS for why the nap needs that scale to survive).
  tileMeters: BUNTING_TILE_METERS,
  keepTint: true,
  // Felt has no weave grid and no specular sheen to speak of.
  roughness: 0.95
};

/**
 * Picks the dressing family for an authored material name.
 *
 * Pure so the browser pass and the unit tests agree on what gets dressed instead
 * of both re-deriving the regexes. Returns null for glass and every other
 * material that should stay flat -- glass panes and the bulb stay clear so the
 * props still read as mixed materials. The ironwork IS dressed (round 70) from
 * the lamp family; the lane lamp's `LampIronPainted` is excluded so it is not
 * dressed twice. HouseBrick and HouseStone ARE dressed (round 66) from the
 * committed wall maps, while the fountain's two stones keep their own tinted
 * dressing pass.
 *
 * `isLoaded` lets a caller prefer a family whose maps actually arrived. When a
 * material matches several families (a `BarkWood` trunk matches both bark and
 * wood) the first *loaded* one wins, so a failed bark download degrades to wood
 * grain instead of leaving the trunk flat. Without it the first match is used,
 * which keeps the function total and testable on its own.
 */
export function propFamilyFor(materialName, isLoaded = () => true) {
  if (!materialName) return null;
  let fallback = null;
  for (const family of PROP_FAMILIES) {
    if (!family.test.test(materialName)) continue;
    if (fallback === null) fallback = family;
    if (isLoaded(family)) return family;
  }
  return fallback;
}

/**
 * Whether the current context can load local assets at all. `fetch` is absent in
 * some embedded webviews and `file://` pages cannot fetch siblings even when
 * fetch exists, so both are checked before anything is requested.
 */
export function canLoadAssets({ hasFetch, protocol, isSecureContext } = {}) {
  if (!hasFetch) return false;
  // A file:// document has an opaque origin; fetching a sibling may be blocked by
  // the browser and would throw at runtime. Treat it as "assets unavailable" and
  // let the procedural fountain stand.
  if (protocol === 'file:') return false;
  // http:// works locally on loopback; a remote http:// page is not a secure
  // context but plain fetches of same-origin data still work, so this is only
  // recorded, not used to block.
  void isSecureContext;
  return true;
}

/**
 * Picks how big the stone texture should repeat on a given surface, so texel
 * density stays roughly constant rather than stretching on large faces.
 * Returns { repeatX, repeatY } for THREE.Texture.repeat.
 */
export function textureRepeat(widthMeters, heightMeters, tileMeters = 2) {
  const safe = (v) => (Number.isFinite(v) && v > 0 ? v : 1);
  return {
    repeatX: Math.max(1, Math.round(safe(widthMeters) / safe(tileMeters))),
    repeatY: Math.max(1, Math.round(safe(heightMeters) / safe(tileMeters)))
  };
}

/**
 * Box-projects UVs for a flat-shaded model whose GLB carried no TEXCOORD_0.
 *
 * Why this exists: the Blender prop models are authored from untextured box
 * primitives, so Blender writes no UVs for them. A texture can only dress a mesh
 * that has UVs, so the loader generates them here instead of re-authoring every
 * model with a UV unwrap.
 *
 * Box projection puts each triangle in the plane of its dominant normal axis:
 * a face pointing mostly along x gets (z, y) as its UV pair, and so on. That is
 * exactly right for crate/slab geometry (no stretching on the flat faces) and
 * cheap enough to do once at load time.
 *
 * The axis choice has to be made per *triangle*, never per vertex, because one
 * vertex can be shared by triangles that face different ways. A cylinder rim is
 * the textbook case: a rim vertex belongs to one triangle that projects along x
 * and to its neighbour that projects along z, so a per-vertex choice hands one of
 * them a UV from the wrong plane and shears it. The three visible lane sacks
 * shipped exactly that -- 8 shared rim vertices, 6 of 36 triangles sheared, the
 * worst 3.3x off (implied tile 1.02 m next to 2.19 m in one 0.56 m sack).
 *
 * So the projection runs in two steps. `boxProjectMesh` is the pure core: it
 * picks an axis per triangle and, when a corner belongs to triangles that
 * disagree, writes that corner into its own slot and returns an expanded index
 * buffer, so each triangle gets the projection plane it needs. `boxProjectUvs`
 * keeps the original one-pair-per-vertex contract for seam-free geometry and
 * refuses to shear silently: it throws if the mesh needs splitting, which is a
 * programming error at a call site that forgot to use `projectBoxGeometry`.
 */

/** The plane pair a dominant normal axis implies: 0 -> (z, y), 1 -> (x, z), 2 -> (x, y). */
function boxAxis(nx, ny, nz) {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ax >= ay && ax >= az) return 0;
  if (ay >= az) return 1;
  return 2;
}

/**
 * Pure box-projection core: positions (and optional indices) in, per-triangle
 * projected UVs out.
 *
 * Returns `{ uvs, indices, positions, seams }`:
 *   - `seams === 0`: nothing was duplicated. `indices` is the caller's index
 *     buffer (or null for non-indexed input) and `uvs` has one pair per vertex.
 *   - `seams > 0`: `uvs`/`positions` have three entries per triangle and
 *     `indices` is null; the mesh must be rebuilt from those arrays.
 */
export function boxProjectMesh({ positions, indices = null, tileMeters = 1 }) {
  const tile = Number.isFinite(tileMeters) && tileMeters > 0 ? tileMeters : 1;
  const triangleCount = indices ? indices.length / 3 : positions.length / 9;
  const cornerIndex = (t, k) => (indices ? indices[t * 3 + k] : t * 3 + k);

  const uvOf = (i, axis) => {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    if (axis === 0) return [z / tile, y / tile];
    if (axis === 1) return [x / tile, z / tile];
    return [x / tile, y / tile];
  };

  const axes = new Int32Array(triangleCount);
  for (let t = 0; t < triangleCount; t += 1) {
    const a = cornerIndex(t, 0);
    const b = cornerIndex(t, 1);
    const c = cornerIndex(t, 2);
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const e1x = positions[b * 3] - ax, e1y = positions[b * 3 + 1] - ay,
      e1z = positions[b * 3 + 2] - az;
    const e2x = positions[c * 3] - ax, e2y = positions[c * 3 + 1] - ay,
      e2z = positions[c * 3 + 2] - az;
    axes[t] = boxAxis(
      e1y * e2z - e1z * e2y,
      e1z * e2x - e1x * e2z,
      e1x * e2y - e1y * e2x
    );
  }

  // Group the triangles by axis so a vertex only conflicts when triangles that
  // actually disagree touch it. Bit k set in seen[i] means "axis k used i".
  const seen = new Int32Array(positions.length / 3);
  for (let t = 0; t < triangleCount; t += 1) {
    const bit = 1 << axes[t];
    for (let k = 0; k < 3; k += 1) seen[cornerIndex(t, k)] |= bit;
  }
  let seams = 0;
  for (let i = 0; i < seen.length; i += 1) {
    const bits = seen[i];
    if (bits && (bits & (bits - 1)) !== 0) seams += 1; // more than one axis
  }

  if (seams === 0) {
    const uvs = new Float32Array((positions.length / 3) * 2);
    for (let t = 0; t < triangleCount; t += 1) {
      for (let k = 0; k < 3; k += 1) {
        const i = cornerIndex(t, k);
        const [u, v] = uvOf(i, axes[t]);
        uvs[i * 2] = u;
        uvs[i * 2 + 1] = v;
      }
    }
    return { uvs, indices, positions: null, seams: 0 };
  }

  // Seam-carrying mesh: one corner per triangle slot, no index buffer. The
  // duplicate corners keep identical positions, so the silhouette is unchanged;
  // only the UV seam changes.
  const outCount = triangleCount * 3;
  const uvs = new Float32Array(outCount * 2);
  const outPositions = new Float32Array(outCount * 3);
  const remap = new Int32Array(outCount);
  for (let t = 0; t < triangleCount; t += 1) {
    for (let k = 0; k < 3; k += 1) {
      const src = cornerIndex(t, k);
      const dst = t * 3 + k;
      remap[dst] = src;
      outPositions[dst * 3] = positions[src * 3];
      outPositions[dst * 3 + 1] = positions[src * 3 + 1];
      outPositions[dst * 3 + 2] = positions[src * 3 + 2];
      const [u, v] = uvOf(src, axes[t]);
      uvs[dst * 2] = u;
      uvs[dst * 2 + 1] = v;
    }
  }
  return { uvs, indices: null, positions: outPositions, remap, seams };
}

/**
 * Seam-free convenience wrapper: one UV pair per vertex, same order as
 * `positions`. Throws when the mesh has a UV seam, because writing that mesh
 * per vertex would silently shear the triangles on the other side of it.
 * Mesh dressing should call `projectBoxGeometry` instead.
 */
export function boxProjectUvs({ positions, indices = null, tileMeters = 1 }) {
  const result = boxProjectMesh({ positions, indices, tileMeters });
  if (result.seams > 0) {
    throw new Error(`boxProjectUvs: mesh has ${result.seams} seam vertices; use projectBoxGeometry`);
  }
  return result.uvs;
}

/**
 * Dresses one geometry with metre-space box-projected UVs, splitting vertices
 * where triangles need different projection planes.
 *
 * Keeps every other attribute (`normal`, `color`) in step with the duplicated
 * corners, and swaps the index buffer for a sequential one so the caller's
 * geometry stays valid. Returns `{ seams, vertices }` so a harness can report
 * how much the mesh had to be split.
 */
export function projectBoxGeometry({ THREE, geometry, tileMeters = 1 }) {
  const position = geometry.getAttribute('position');
  if (!position) return { seams: 0, vertices: 0 };
  const index = geometry.getIndex();
  const result = boxProjectMesh({
    positions: position.array,
    indices: index ? index.array : null,
    tileMeters
  });

  if (result.seams === 0) {
    geometry.setAttribute('uv', new THREE.BufferAttribute(result.uvs, 2));
    return { seams: 0, vertices: position.count };
  }

  const remap = result.remap;
  geometry.setAttribute('position',
    new THREE.BufferAttribute(result.positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(result.uvs, 2));
  // Every other attribute follows its corner; a mesh whose attributes disagree
  // on count would render with garbage, so pad or trim to the corner count.
  const expand = (attr) => {
    const ArrayType = attr.array.constructor;
    const itemSize = attr.itemSize;
    const out = new ArrayType(remap.length * itemSize);
    for (let i = 0; i < remap.length; i += 1) {
      for (let c = 0; c < itemSize; c += 1) {
        out[i * itemSize + c] = attr.array[remap[i] * itemSize + c];
      }
    }
    return new THREE.BufferAttribute(out, itemSize, attr.normalized);
  };
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    if (name === 'position' || name === 'uv') continue;
    geometry.setAttribute(name, expand(attr));
  }
  // Morph targets are indexed by the same vertex slots, so they must follow the
  // split too. Leaving them at the old count makes the renderer read past the
  // end of the smaller buffer (or blend the wrong target).
  for (const name of Object.keys(geometry.morphAttributes || {})) {
    geometry.morphAttributes[name] = geometry.morphAttributes[name].map(expand);
  }
  // The index buffer is gone, but `groups` stay valid as they are: slot
  // `t * 3 + k` in the split buffer occupies the same position the triangle held
  // in the old index buffer, so a group's `start`/`count` still name the same
  // triangles (counts were already three entries per triangle). This is why the
  // split must keep triangle order, which the loop above does.
  geometry.setIndex(null);
  return { seams: result.seams, vertices: remap.length };
}

/**
 * Chooses the material settings for the border-wall stone given whether textures
 * loaded. With textures: white base colour so the map is not tinted twice, plus
 * normal and roughness maps. Without: the original flat block colour, so the
 * walls still read as stone if the textures are missing.
 *
 * The plaza floor has its own family and fallback colour (see
 * plazaFloorMaterialParams) so the two stone surfaces stay visually distinct.
 */
export function stoneMaterialParams(texturesLoaded) {
  if (texturesLoaded) {
    return {
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      useMaps: true
    };
  }
  return {
    color: 0xb3a892, // the plaza's original colour
    roughness: 0.9,
    metalness: 0,
    useMaps: false
  };
}

/**
 * Material settings for the plaza's flagstone paving.
 *
 * A separate fallback colour from stoneMaterialParams(): the plaza reads as
 * dressed, lighter paving even when the maps are missing, while the border wall
 * keeps stoneMaterialParams()' warmer block colour. Both are only ever the
 * flat-colour fallback; the textured path is white in both cases.
 */
export function plazaFloorMaterialParams(texturesLoaded) {
  if (texturesLoaded) {
    return { color: 0xffffff, roughness: 1, metalness: 0, useMaps: true };
  }
  return {
    color: 0x9a9384, // dressed flagstone, a touch lighter than the wall stone
    roughness: 0.88,
    metalness: 0,
    useMaps: false
  };
}

/**
 * How wide one stone map tile is on the terrace, in metres.
 *
 * The terrace is a built structure, not a wall: its top is a 12 x 3.3 m slab that
 * the player walks across, so the tile has to be small enough that the joints
 * read underfoot as paving courses, and large enough that a single slab does not
 * look like a mosaic of pebbles. 1.6 m gives roughly two joints across the width
 * of the walk and a handful along its length -- closer to cut ashlar than to the
 * plaza's metre-wide flagstones or the lane's 5 cm cobbles. Because the terrace
 * is box-projected at this scale (see upgradeTerrace), the same number also
 * governs the ramp deck and the narrow kerb faces, so every piece of the terrace
 * stonework ends up with one texel density.
 */
export const TERRACE_TEXTURE_TILE_METERS = 1.6;

/**
 * Metres covered by one plaza-floor texture tile.
 *
 * The plaza is a CircleGeometry disc of radius 9 m, so it is 18 m across. A 3 m
 * tile laid over that 18 m span gives 6 repeats in each direction, which is the
 * density the flagstones are authored for: each slab ends up a little under a
 * metre across once the tile's own courses are counted. Kept as a named constant
 * next to TERRACE_TEXTURE_TILE_METERS so the world and the browser check project
 * the plaza at one agreed scale rather than each re-deriving it.
 */
export const PLAZA_TEXTURE_TILE_METERS = 3;

/**
 * Metres of plaza floor the texture family spans, in each direction.
 *
 * This is the disc's full width -- 18 m across, from the 9 m radius -- and it is
 * what plazaFloorRepeat() divides by PLAZA_TEXTURE_TILE_METERS to get the 6x6
 * repeat. Naming the span (rather than passing 18 at the call site) keeps the
 * "18 m disc, 3 m tile, 6 repeats" relationship written down in one place.
 */
export const PLAZA_TEXTURE_SPAN_METERS = 18;

/**
 * The texture repeat the plaza floor uses, as { repeatX, repeatY }.
 *
 * The single source of truth both the world's upgradePlazaFloor() and the browser
 * check read, so the disc is dressed at 6x6 by construction rather than by two
 * hand-written numbers that could drift. Pure and dependency-free: it delegates
 * to textureRepeat(), which guards non-finite input, and the default argument
 * keeps it total when called with no argument.
 */
export function plazaFloorRepeat() {
  return textureRepeat(
    PLAZA_TEXTURE_SPAN_METERS,
    PLAZA_TEXTURE_SPAN_METERS,
    PLAZA_TEXTURE_TILE_METERS
  );
}

/**
 * Material settings for the north terrace's built stone.
 *
 * Two parts share the stone maps but not the fallback colour, because they are
 * genuinely different stonework: `tread` is the walked surface (terrace top and
 * ramp deck) and `parapet` is the upright kerb/parapet wall. Keeping the two flat
 * colours distinct means the step edge still reads as an edge if the maps never
 * load, which is the same rule the plaza floor and border walls follow.
 */
export function terraceMaterialParams(texturesLoaded, part = 'tread') {
  const upright = part === 'parapet';
  if (texturesLoaded) {
    return {
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      useMaps: true
    };
  }
  return {
    color: upright ? 0x7f7567 : 0x9a9184,
    roughness: upright ? 0.85 : 0.9,
    metalness: 0,
    useMaps: false
  };
}

/**
 * The meshes the terrace stone pass dresses, grouped by which material each one
 * uses.
 *
 * Data rather than logic so the unit tests and the browser check agree with the
 * world about what should be dressed instead of re-deriving the list by hand.
 * Two groups, not five, because the terrace is one structure: `tread` is shared
 * by the slab and the ramp deck (both walked stone), and `parapet` by the kerbs
 * and the low wall. They stay separate materials only so their flat fallback
 * colours differ and the step edge still reads as an edge without maps.
 *
 * There is deliberately no per-surface repeat here. All of these are
 * box-projected at TERRACE_TEXTURE_TILE_METERS, which is what keeps the density
 * identical across a 12 m slab, a rotated ramp deck and a 0.2 m kerb face -- one
 * per-material repeat cannot do that, and the ramp's rotated box would shear.
 */
export function terraceStoneParts() {
  return {
    tread: ['terrace-tread', 'terrace-ramp'],
    parapet: ['terrace-kerb', 'terrace-parapet']
  };
}

/**
 * The modelled fountain's stone meshes, split by the GLB material each one uses.
 *
 * The fountain is authored in two stones -- a lighter carved stone for the basin,
 * bowl and column, and a darker one for the base plinth, finial and corner blocks
 * -- so the dressing pass must not flatten them into one material. Listing the
 * meshes here keeps the world and the tests reading the same list instead of
 * re-deriving it from names in two places.
 *
 * The two `Water` meshes are absent on purpose: they are a reflective surface, not
 * stone, and the stone maps would read as a wet flagstone on them.
 */
export function fountainStoneParts() {
  return {
    stone: [
      'FountainPlinthUpper', 'FountainBasin', 'FountainColumn', 'FountainUpperBowl'
    ],
    dark: [
      'FountainPlinthLower', 'FountainFinial',
      'FountainCornerBlock0', 'FountainCornerBlock1', 'FountainCornerBlock2', 'FountainCornerBlock3'
    ]
  };
}

/**
 * The authored base colour of each fountain stone, straight out of the GLB's
 * `pbrMetallicRoughness.baseColorFactor`.
 *
 * A stone map must not be tinted twice, so a dressed material projects white. But
 * `StoneDark` exists to be visibly darker than `Stone`, and throwing that away
 * would turn the plinth, finial and corner blocks into copies of the basin. The
 * dressing pass keeps the map at full strength and only nudges roughness and a
 * light tint, so the courses still read at eye level while the two stones stay
 * distinguishable.
 */
export const FOUNTAIN_STONE_COLORS = {
  Stone: 0x8f8577,
  StoneDark: 0x706a5e
};

/**
 * Material settings for the fountain's dressed stone.
 *
 * `map` means the stone maps loaded, so the base colour is white and the fabric of
 * the texture is left alone; the dark stone is still darkened by lighting and its
 * slightly rougher surface rather than by a tint over the map.
 */
export function fountainStoneMaterialParams(texturesLoaded, stone = 'Stone') {
  const dark = stone === 'StoneDark';
  if (texturesLoaded) {
    return {
      color: fountainStoneTint(stone, true),
      roughness: 1,
      metalness: 0,
      useMaps: true
    };
  }
  return {
    color: dark ? FOUNTAIN_STONE_COLORS.StoneDark : FOUNTAIN_STONE_COLORS.Stone,
    roughness: dark ? 0.9 : 0.85,
    metalness: 0,
    useMaps: false
  };
}

/**
 * The tint a dressed stone material multiplies its map by.
 *
 * Three multiplies `material.color` into the sampled albedo, so white leaves the
 * map untouched. The lighter `Stone` therefore stays white. `StoneDark` cannot:
 * with maps it would render byte-identical to `Stone`, erasing the plinth, finial
 * and corner blocks that give the fountain its base -- a 21% luma difference in
 * the authored colours would be lost. Instead of tinting by the authored colour
 * (which would darken the map twice, since the map is already a mid-grey stone)
 * the dark stone is scaled by the *ratio* between the two authored stones, so the
 * map's own detail survives at its original contrast and only the overall tone
 * shifts. That ratio is near-neutral (it darkens blue the least), which keeps the
 * warm-grey character of both stones.
 */
export function fountainStoneTint(stone, texturesLoaded) {
  if (!texturesLoaded || stone !== 'StoneDark') return 0xffffff;
  const light = FOUNTAIN_STONE_COLORS.Stone;
  const dark = FOUNTAIN_STONE_COLORS.StoneDark;
  const ratio = (shift) => {
    const a = (light >> shift) & 0xff;
    const b = (dark >> shift) & 0xff;
    return Math.max(0, Math.min(255, Math.round((b / a) * 255)));
  };
  return (ratio(16) << 16) | (ratio(8) << 8) | ratio(0);
}

/**
 * Copies a loaded texture family so two surfaces can tile the same maps
 * differently.
 *
 * `applyTextureFamily()` writes `wrapS`/`wrapT`/`repeat`/`anisotropy` onto the
 * texture itself, not onto the material. Two materials sharing one texture object
 * therefore cannot have different sampler settings: the last one applied wins, and
 * the first surface silently renders wrong. The terrace shares the stone maps with
 * the border walls while projecting at a different tile scale, so each consumer
 * gets its own copy.
 *
 * The clone shares the decoded image bitmap, so this costs no extra download or
 * GPU upload of pixel data -- only a separate sampler state.
 *
 * Every texture in a projected family is left at `repeat = 1`: box-projected UVs
 * are already in tile units, so a repeat here would tile the tile.
 */
export function cloneTextureFamily(textures) {
  const out = { anyLoaded: Boolean(textures && textures.anyLoaded) };
  if (!textures) return out;
  for (const key of ['map', 'normalMap', 'roughnessMap']) {
    const texture = textures[key];
    if (!texture) {
      out[key] = null;
      continue;
    }
    const copy = typeof texture.clone === 'function' ? texture.clone() : texture;
    copy.needsUpdate = true;
    out[key] = copy;
  }
  return out;
}

/**
 * Bounds a loaded fountain so the caller can verify it matches the collider.
 * Walks the geometry bounding box the loader already computed, so this needs no
 * renderer and can be checked in a unit test.
 */
export function fountainFootprint(meshes) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  for (const { geometry } of meshes) {
    const box = geometry.boundingBox;
    if (!box) continue;
    minX = Math.min(minX, box.min.x); maxX = Math.max(maxX, box.max.x);
    minY = Math.min(minY, box.min.y); maxY = Math.max(maxY, box.max.y);
    minZ = Math.min(minZ, box.min.z); maxZ = Math.max(maxZ, box.max.z);
  }
  if (!Number.isFinite(minX)) return null;
  return {
    minX, maxX, minY, maxY, minZ, maxZ,
    width: maxX - minX,
    height: maxY - minY,
    depth: maxZ - minZ
  };
}

/**
 * True when the modelled fountain fits inside its collider, so the player can
 * never walk into visible geometry. Checked at load time in the browser and in a
 * unit test against the exported numbers.
 */
export function footprintFitsCollider(footprint, colliderHalfSize = FOUNTAIN_COLLIDER) {
  if (!footprint) return false;
  const reach = Math.max(
    Math.abs(footprint.minX), Math.abs(footprint.maxX),
    Math.abs(footprint.minZ), Math.abs(footprint.maxZ)
  );
  return reach <= colliderHalfSize;
}

/** Fetches the GLB and returns an ArrayBuffer, or null if unavailable. */
export async function fetchFountain(url = FOUNTAIN_ASSET) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.arrayBuffer();
}

/**
 * Best-effort asset load. Never rejects: resolves to a report so the caller can
 * record honestly what actually happened (and tests can assert on it).
 */
export async function loadFountain({ THREE, loadGlb, url = FOUNTAIN_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    if (!footprintFitsCollider(footprint)) {
      return { ok: false, reason: 'model exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    // Offline, blocked, corrupt, or a browser without fetch: all the same to the
    // caller. Report, do not throw -- the procedural fountain is still there.
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the barrel GLB. Same contract as loadFountain: never throws, reports
 * what happened, and refuses a model that does not fit the collider the game
 * already registers for barrels (1.1 x 1.1, so a 0.55 half-extent).
 */
export async function loadBarrel({ THREE, loadGlb, url = BARREL_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    const reach = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX),
                 Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reach > 0.55) {
      return { ok: false, reason: 'barrel exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the stall GLB. Same contract as loadBarrel: never throws, reports what
 * happened, and refuses a model that does not fit the collider the game already
 * registers for stalls (1.2 x 3.2, so a 0.6 wide / 1.6 deep half-extent).
 */
export async function loadStall({ THREE, loadGlb, url = STALL_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachZ = footprint
      ? Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reachX > 0.61 || reachZ > 1.61) {
      return { ok: false, reason: 'stall exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the lantern-post GLB. Same contract as loadStall: never throws, reports
 * what happened, and refuses a model whose *base* does not fit the collider the
 * game already registers for posts (0.4 x 0.4, so a 0.2 half-extent). The arm
 * and lantern are allowed to overhang the collider -- only the post must fit.
 */
export async function loadLamp({ THREE, loadGlb, url = LAMP_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    // The base parts (LampPost, LampBase) must sit inside the collider; the
    // overhanging arm/lantern may not. Reject only on base overflow.
    const baseMeshes = meshes.filter((m) => m.name === 'LampPost' || m.name === 'LampBase');
    const check = baseMeshes.length ? baseMeshes : meshes;
    const footprint = fountainFootprint(check);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachZ = footprint
      ? Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reachX > 0.21 || reachZ > 0.21) {
      return { ok: false, reason: 'lamp base exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the market-stall GLB. Same contract as the others: never throws, and
 * refuses a model whose base exceeds the larger collider (4.0 x 0.4, so a
 * 2.0 wide / 0.2 deep half-extent). The smaller stall is a uniform scale-down.
 */
export async function loadMarketStall({ THREE, loadGlb, url = MARKET_STALL_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    // Only the counter and posts must fit the collider; the awning overhangs.
    const baseMeshes = meshes.filter((m) =>
      m.name === 'MarketCounter' || m.name === 'MarketShelf' ||
      m.name.startsWith('MarketPost'));
    const check = baseMeshes.length ? baseMeshes : meshes;
    const footprint = fountainFootprint(check);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachZ = footprint
      ? Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reachX > 2.05 || reachZ > 0.22) {
      return { ok: false, reason: 'market stall exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the bench GLB. Same contract as the others: never throws, refuses a
 * model whose base exceeds the collider (2.2 x 0.7, so a 1.1 wide / 0.35 deep
 * half-extent). The backrest is allowed to overhang slightly.
 */
export async function loadBench({ THREE, loadGlb, url = BENCH_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachZ = footprint
      ? Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reachX > 1.15 || reachZ > 0.4) {
      return { ok: false, reason: 'bench exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the notice-board GLB. Same contract: never throws, refuses a model
 * whose footprint exceeds the collider (0.6 x 1.8, so a 0.3 wide / 0.9 deep
 * half-extent). The board is authored with its long side along x and rotated
 * 90 deg by the game, so the loader checks the wider extent against depth.
 */
/**
 * Loads the banner GLB. Same contract as the others: never throws, refuses a
 * model whose cloth panel exceeds its authored box (2.4 x 1.1 plus rod overhang).
 * The BannerCanvas mesh carries authored UVs; the rod/finial/strap meshes have
 * none and are box-projected in world.js.
 */
export async function loadBanner({ THREE, loadGlb, url = BANNER_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const canvasMeshes = meshes.filter((m) => m.name === 'BannerCanvas');
    const check = canvasMeshes.length ? canvasMeshes : meshes;
    const footprint = fountainFootprint(check);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachY = footprint
      ? Math.max(Math.abs(footprint.minY), Math.abs(footprint.maxY))
      : Infinity;
    if (reachX > 1.25 || reachY > 0.6) {
      return { ok: false, reason: 'banner exceeds its box', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

export async function loadNotice({ THREE, loadGlb, url = NOTICE_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachZ = footprint
      ? Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reachX > 0.95 || reachZ > 0.35) {
      return { ok: false, reason: 'notice exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the tree GLB. Same contract: never throws, refuses a model whose trunk
 * exceeds the collider (0.5 m half-extent). The canopy is allowed to overhang.
 */
export async function loadTree({ THREE, loadGlb, url = TREE_ASSET, fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const names = new Set(meshes.map((m) => m.name));
    if (!names.has('TreeTrunk')) {
      return { ok: false, reason: 'tree model missing TreeTrunk', url };
    }
    const trunkMeshes = meshes.filter((m) => m.name === 'TreeTrunk');
    const footprint = fountainFootprint(trunkMeshes.length ? trunkMeshes : meshes);
    const reach = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX),
                 Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reach > 0.5) {
      return { ok: false, reason: 'tree trunk exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * The richer modelled tree (round 130).
 *
 * tree.glb is one tapered cylinder under one sphere; every tree in the treeline
 * reads as the same stamp. tree_v2.glb instead splits the crown into seven
 * overlapping lobes hung off four branches, which is exactly the silhouette
 * src/treelayout.js lays out in pure numbers. This loader is the asset half of
 * that contract: it insists the model actually carries those parts, and refuses
 * one that outgrew the colliders the game already registers for trees.
 */
export const TREE_V2_ASSET = 'assets/tree_v2.glb';

/**
 * Authored size of the richer tree, mirroring the pure layout module.
 *
 * `canopyRadius`, `canopyLobes` and `branches` are the same numbers
 * src/treelayout.js exports as TREE_LAYOUT_CANOPY_RADIUS,
 * TREE_CANOPY_CLUSTER_COUNT and TREE_BRANCH_COUNT; the unit tests assert that
 * equality so this loader and the pure module cannot drift apart. The loader
 * reads this object to refuse a model whose crown outgrew the stand-in sphere
 * the player already walks around -- a tree fat enough to poke past it would
 * clip through its own collider. The trunk numbers mirror the taper too: a
 * 0.26 m base radius under a 2.6 m trunk.
 */
export const TREE_V2_MODEL_SIZE = {
  trunkRadius: 0.26,
  trunkHeight: 2.6,
  canopyRadius: 1.35,
  canopyLobes: 7,
  branches: 4
};

/**
 * Loads the richer tree GLB. Same never-throws contract as loadTree, but it
 * checks the model's shape as well as its extent: the crown is only "richer" if
 * the seven lobes and four branches the layout module budgets for are really
 * present. The trunk must fit the 0.5 m collider (as loadTree requires); the
 * canopy may overhang it, but not past TREE_V2_MODEL_SIZE.canopyRadius plus a
 * 0.05 m tolerance. The returned footprint is the trunk's, the part the
 * collider governs, so the world can place the tree exactly as it places the
 * stand-in.
 */
export async function loadTreeV2({ THREE, loadGlb, url = TREE_V2_ASSET, fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);

    const trunkMeshes = meshes.filter((m) => m.name === 'TreeTrunk');
    if (trunkMeshes.length === 0) {
      return { ok: false, reason: 'tree v2 model missing TreeTrunk', url };
    }

    // Count every lobe by prefix rather than checking for the seven exact names:
    // a re-authored model may number or suffix its lobes differently, and the
    // layout contract is about how many there are, not what each is called.
    const canopyMeshes = meshes.filter(
      (m) => typeof m.name === 'string' && m.name.startsWith('TreeCanopy'));
    if (canopyMeshes.length < TREE_V2_MODEL_SIZE.canopyLobes) {
      return {
        ok: false, reason: 'tree v2 model missing canopy lobes', url,
        canopyLobes: canopyMeshes.length
      };
    }

    const branchMeshes = meshes.filter(
      (m) => typeof m.name === 'string' && m.name.startsWith('TreeBranch'));
    if (branchMeshes.length < TREE_V2_MODEL_SIZE.branches) {
      return {
        ok: false, reason: 'tree v2 model missing branches', url,
        branches: branchMeshes.length
      };
    }

    const trunkFootprint = fountainFootprint(trunkMeshes);
    const trunkReach = trunkFootprint
      ? Math.max(Math.abs(trunkFootprint.minX), Math.abs(trunkFootprint.maxX),
                 Math.abs(trunkFootprint.minZ), Math.abs(trunkFootprint.maxZ))
      : Infinity;
    if (trunkReach > 0.5) {
      return { ok: false, reason: 'tree trunk exceeds its collider', footprint: trunkFootprint, url };
    }

    const canopyFootprint = fountainFootprint(canopyMeshes);
    const canopyReach = canopyFootprint
      ? Math.max(Math.abs(canopyFootprint.minX), Math.abs(canopyFootprint.maxX),
                 Math.abs(canopyFootprint.minZ), Math.abs(canopyFootprint.maxZ))
      : Infinity;
    if (canopyReach > TREE_V2_MODEL_SIZE.canopyRadius + 0.05) {
      return { ok: false, reason: 'tree canopy exceeds its collider', footprint: canopyFootprint, url };
    }

    return { ok: true, meshes, footprint: trunkFootprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the crate GLB. Same contract: never throws, refuses a model whose
 * footprint exceeds the collider (1.2 x 1.2, so a 0.6 half-extent).
 */
export async function loadCrate({ THREE, loadGlb, url = CRATE_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachZ = footprint
      ? Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ))
      : Infinity;
    if (reachX > 0.65 || reachZ > 0.65) {
      return { ok: false, reason: 'crate exceeds its collider', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the gate-door GLB. Same contract: never throws, refuses a model whose
 * footprint exceeds the door box (3.0 wide x 2.9 tall; the straps and handle
 * may stand slightly proud in depth).
 */
export async function loadGateDoor({ THREE, loadGlb, url = GATE_DOOR_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    const reachX = footprint
      ? Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX))
      : Infinity;
    const reachY = footprint
      ? Math.max(Math.abs(footprint.minY), Math.abs(footprint.maxY))
      : Infinity;
    if (reachX > GATE_DOOR_MODEL_SIZE.width / 2 + 0.05 ||
        reachY > GATE_DOOR_MODEL_SIZE.height / 2 + 0.05) {
      return { ok: false, reason: 'gate door exceeds its box', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the house-trim GLB. Same contract: never throws. The trim overlays the
 * brick body, so it checks the roof span (8 x 6) plus a small overhang, and
 * that nothing sinks below the ground plane.
 */
export async function loadHouse({ THREE, loadGlb, url = HOUSE_ASSET, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    if (!footprint) {
      return { ok: false, reason: 'no geometry', url };
    }
    const reachX = Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX));
    const reachZ = Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ));
    if (reachX > HOUSE_MODEL_SIZE.width / 2 + 0.05 ||
        reachZ > HOUSE_MODEL_SIZE.depth / 2 + 0.05 ||
        footprint.minY < -0.01) {
      return { ok: false, reason: 'house trim exceeds its span', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the house-detail GLB. Same contract: never throws. The overlay sits on
 * the existing house, so its footprint may not exceed the house's roof span
 * (8 x 6) and nothing may sink below the ground plane.
 */
export async function loadHouseDetail({ THREE, loadGlb, url = HOUSE_DETAIL_ASSET, fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    if (!footprint) {
      return { ok: false, reason: 'no geometry', url };
    }
    const reachX = Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX));
    const reachZ = Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ));
    if (reachX > HOUSE_DETAIL_MODEL_SIZE.width / 2 + 0.05 ||
        reachZ > HOUSE_DETAIL_MODEL_SIZE.depth / 2 + 0.05 ||
        footprint.minY < -0.01 ||
        footprint.maxY > HOUSE_DETAIL_MODEL_SIZE.height + 0.05) {
      return { ok: false, reason: 'house detail exceeds its footprint', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads the terrace-detail GLB. Same contract as the others: never throws,
 * refuses a model whose footprint exceeds the authored box (3.4 x 2.6 x 2.7)
 * or whose geometry sinks below the ground plane. The posts carry colliders at
 * fixed offsets in world.js, so a model that outgrew its box would silently
 * stand outside its own collision boxes -- the footprint check is what keeps
 * the asset honest against the collider.
 */
export async function loadTerraceDetail({ THREE, loadGlb, url = TERRACE_DETAIL_ASSET, fetchImpl = fetch } = {}) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const footprint = fountainFootprint(meshes);
    if (!footprint) {
      return { ok: false, reason: 'no geometry', url };
    }
    const reachX = Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX));
    const reachZ = Math.max(Math.abs(footprint.minZ), Math.abs(footprint.maxZ));
    if (reachX > TERRACE_DETAIL_MODEL_SIZE.width / 2 + 0.05 ||
        reachZ > TERRACE_DETAIL_MODEL_SIZE.depth / 2 + 0.05 ||
        footprint.minY < -0.01 ||
        footprint.maxY > TERRACE_DETAIL_MODEL_SIZE.height + 0.05) {
      return { ok: false, reason: 'terrace detail exceeds its footprint', footprint, url };
    }
    return { ok: true, meshes, footprint, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/** Cast model per NPC id; loaded by loadCast. */
export const CAST_ASSETS = {
  mara: 'assets/npc_mara.glb',
  oswin: 'assets/npc_oswin.glb',
  pip: 'assets/npc_pip.glb',
  halden: 'assets/npc_halden.glb',
  sable: 'assets/npc_sable.glb',
  wren: 'assets/npc_wren.glb'
};

/**
 * Loads one cast model. Same contract as the other model loaders: never throws.
 * There is no collider to respect, so the checks are the honest ones: the file
 * exists, parses, and carries the joint-contract meshes (limbs authored around
 * their joints so the game can animate them).
 */
export async function loadCast({ THREE, loadGlb, url, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(url);
    if (!response.ok) {
      return { ok: false, reason: `status ${response.status}`, url };
    }
    const buffer = await response.arrayBuffer();
    const meshes = loadGlb(buffer, THREE);
    const names = new Set(meshes.map((m) => m.name));
    for (const required of ['Torso', 'Head', 'LimbArmL', 'LimbArmR', 'LimbLegL', 'LimbLegR']) {
      if (!names.has(required)) {
        return { ok: false, reason: `cast model missing ${required}`, url };
      }
    }
    return { ok: true, meshes, url, bytes: buffer.byteLength };
  } catch (error) {
    return { ok: false, reason: String(error && error.message ? error.message : error), url };
  }
}

/**
 * Loads a set of three maps (albedo / normal / roughness) for one material family.
 * Shared by stone, wood and brick; `files` selects which family.
 *
 * Resolves to nulls for any map that fails. `createBitmap` is injectable because
 * the decode step needs a browser API (`createImageBitmap`) that Node does not
 * have. Without a decoder a texture cannot exist, so this returns nulls rather
 * than pretending otherwise -- the material then falls back to its flat colour.
 */
/**
 * Which colour space each map kind must use.
 *
 * Three.js r160 tags a texture as 'srgb' or 'no-color-space' (linear). Getting
 * this wrong is not cosmetic: an albedo map left in linear space is rendered
 * too dark, and a normal/roughness map tagged sRGB is silently mis-decoded and
 * lights the surface wrongly. So the choice is data, not a comment.
 */
export const TEXTURE_COLOR_SPACE = {
  map: 'srgb',
  // Three r160's NoColorSpace is the empty string, NOT the glTF-looking
  // 'no-color-space'. Setting an unknown string makes Three look up a colour
  // space that does not exist and throw on `.primaries`, which killed the
  // render loop -- found the hard way, and the reason this is a named constant
  // with the real value instead of a plausible-looking one.
  normalMap: '',
  roughnessMap: ''
};

export async function loadMaterialTextures({
  THREE, files = STONE_TEXTURE_FILES, fetchImpl = fetch,
  createBitmap = typeof createImageBitmap === 'function' ? createImageBitmap : null
} = {}) {
  const load = async (url, kind) => {
    try {
      if (!createBitmap) return null; // no decoder available in this context
      // A partial family (a family that deliberately omits one map, such as the
      // steel set which has no albedo) leaves that key undefined. Fetching it
      // would request `/undefined` and log a console 404 in the player's browser
      // -- noise, and a request the game never meant to make -- so a missing or
      // non-string url skips that map and the others still load.
      if (typeof url !== 'string' || url.length === 0) return null;
      const response = await fetchImpl(url);
      if (!response.ok) return null;
      const blob = await response.blob();
      const bitmap = await createBitmap(blob);
      const texture = new THREE.Texture(bitmap);
      // Tag the colour space per map kind so colour maps are decoded as sRGB
      // and data maps stay linear.
      const space = TEXTURE_COLOR_SPACE[kind];
      // '' (NoColorSpace) is a real value, so this must test membership, not
      // truthiness -- a falsy check would silently skip the linear maps.
      if (space !== undefined) texture.colorSpace = space;
      texture.needsUpdate = true;
      // The loader never sees `document` (and neither does `createImageBitmap`),
      // so the bitmap the GPU samples has no src string of its own. Tests that
      // want to know WHICH family a material ended up with must read it here
      // rather than off the texture's image -- this is the only place that
      // knows the family a texture came from.
      texture.userData.sourceUrl = url;
      return texture;
    } catch {
      return null;
    }
  };
  const [map, normalMap, roughnessMap] = await Promise.all([
    load(files.map, 'map'),
    load(files.normalMap, 'normalMap'),
    load(files.roughnessMap, 'roughnessMap')
  ]);
  return { map, normalMap, roughnessMap, anyLoaded: Boolean(map || normalMap || roughnessMap) };
}

/**
 * Whether a mesh the world is about to build must own a private copy of a
 * cached model's material.
 *
 * loadLampAsset()/loadXAsset() cache one GLB parse and hand the same material
 * objects to every instance. That is fine until one instance's material is
 * animated per-frame: the lane head's emissiveIntensity is written to 0 on
 * every daylight frame, and the plaza posts hold the same object, so the four
 * plaza lanterns went dark the moment the lane post was modelled. Anything that
 * mutates a material afterwards has to clone it first.
 *
 * Returns true when the caller intends to mutate, so the world can clone rather
 * than share. Kept here as a named rule instead of an inline `material.clone()`
 * so a test can hold it in place.
 */
export function needsOwnMaterial({ mutatesMaterial = false, sharedSource = false } = {}) {
  return Boolean(mutatesMaterial && sharedSource);
}

/** Backwards-compatible alias: the stone family is the original user. */
export const loadStoneTextures = loadMaterialTextures;

/**
 * Channel index the plaza's baked AO map is bound to.
 *
 * `CircleGeometry` carries only `uv`, so the AO map must reuse that channel
 * (channel 0) rather than the default `uv1` the material would otherwise look
 * for. Centralised here so the world and the tests agree.
 */
export const PLAZA_AO_MAP_CHANNEL = 0;

/**
 * AO strength for the plaza floor. The map only multiplies indirect light (see
 * aomap_fragment.glsl.js), so it is a grounding hint for grazing angles rather
 * than a shadow. It is a static 256x256 texture multiply on the same UVs as the
 * flagstone map and costs no per-frame work, so round 105 dropped the tier
 * split: the low tier now keeps the authored 0.85 along with the prop vertex
 * colour contact darkening, which is baked into geometry's `color` attribute.
 * The low tier only drops the sun shadow pass and the per-frame decal fields.
 * `low` is still accepted for backwards compatibility but no longer changes the
 * result, so `plazaAoMapIntensity({ low: true })` returns 0.85 too.
 */
export function plazaAoMapIntensity({ low = false } = {}) {
  return 0.85;
}

/**
 * Builds a cheap baked AO texture for the plaza floor at runtime.
 *
 * The plaza is an open disc, so the main occluders are the central fountain
 * and the surrounding wall ring; props are too sparse to bake individually
 * without a full lightmap pass. A soft radial vignette (darker at the centre
 * fountain footprint and at the wall ring, lighter in between) gives the eye
 * the contact cue it needs at grazing angles without an extra geometry
 * attribute or a second texture fetch beyond this one.
 */
export function createPlazaAoTexture({ THREE, size = 256 } = {}) {
  if (!THREE) return null;
  const canvas = (typeof document !== 'undefined' && document.createElement)
    ? document.createElement('canvas')
    : null;
  if (!canvas) return null;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Base: fully lit (white = no occlusion).
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  // Central fountain footprint.
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.16);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Sky occlusion toward the plaza edge. The border walls stand on the rim, so
  // the paving there sees a much smaller slice of sky than the open middle; that
  // is exactly what an AO map is for. The ramp starts well inside the wall line
  // (~0.5 of the radius is the last walkable metre) so the band is wide enough
  // to read at grazing angles instead of hiding under the wall geometry.
  g = ctx.createRadialGradient(cx, cy, size * 0.20, cx, cy, size * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  g.addColorStop(0.82, 'rgba(0,0,0,0.40)');
  g.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  if (THREE.NoColorSpace !== undefined) texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Per-vertex contact-darkening factor for a mesh whose base sits on the ground.
 *
 * Only vertices below `height` metres are darkened; the darkening ramps from
 * `intensity` at the ground plane to zero at `height`. Upper geometry is left
 * untouched so silhouettes and top faces keep their authored look. Returns a
 * Float32Array of RGB triples (grayscale) suitable for a `color` attribute.
 */
export function contactDarkeningColors(positions, {
  groundY = 0, height = 0.45, intensity = 0.4 } = {}) {
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 0.45;
  const safeIntensity = Number.isFinite(intensity) ? Math.max(0, Math.min(1, intensity)) : 0.4;
  const count = Math.floor((positions?.length || 0) / 3);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const y = positions[i * 3 + 1];
    const t = Math.max(0, Math.min(1, (y - groundY) / safeHeight));
    const shade = 1 - safeIntensity * (1 - t);
    out[i * 3] = shade;
    out[i * 3 + 1] = shade;
    out[i * 3 + 2] = shade;
  }
  return out;
}

/**
 * Attaches a contact-darkening `color` attribute to a geometry. Returns the
 * number of vertices coloured, or 0 when there is no position attribute.
 */
export function applyContactDarkeningGeometry({ THREE, geometry, groundY = 0, height = 0.45, intensity = 0.4 } = {}) {
  if (!THREE || !geometry) return 0;
  const position = typeof geometry.getAttribute === 'function'
    ? geometry.getAttribute('position')
    : geometry.attributes?.position;
  if (!position) return 0;
  const colors = contactDarkeningColors(position.array, { groundY, height, intensity });
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (geometry.attributes.color) geometry.attributes.color.needsUpdate = true;
  return position.count ?? Math.floor(position.array.length / (position.itemSize || 3));
}

/** Convenience alias used by callers that prefer the longer name. */
export const applyContactDarkening = applyContactDarkeningGeometry;

// --- Aliases for the AO / contact-darkening helpers (round 69) ---------------
export const PLAZA_AO_CHANNEL = PLAZA_AO_MAP_CHANNEL;
export const plazaAoMapChannel = () => PLAZA_AO_MAP_CHANNEL;
export const plazaAoIntensity = plazaAoMapIntensity;
export const plazaAoMapIntensityValue = plazaAoMapIntensity;
export function plazaAoMapIntensityForQuality(tier) {
  return plazaAoMapIntensity();
}
export const createPlazaAoMap = createPlazaAoTexture;
export const bakePlazaAoMap = createPlazaAoTexture;
export const generatePlazaAoMap = createPlazaAoTexture;
export const makePlazaAoMap = createPlazaAoTexture;
export const PLAZA_AO_TEXTURE_FILES = PLAZA_FLOOR_TEXTURE_FILES;
export const plazaAoTextureFiles = () => PLAZA_FLOOR_TEXTURE_FILES;

export const contactDarkening = contactDarkeningColors;
export const contactDarkenColors = contactDarkeningColors;
export const computeContactDarkeningColors = contactDarkeningColors;
export const contactDarkeningVertexColors = contactDarkeningColors;
export const contactDarkenGeometry = applyContactDarkeningGeometry;
export const applyContactDarkeningToGeometry = applyContactDarkeningGeometry;
export const applyVertexContactDarkening = applyContactDarkeningGeometry;
export const enableContactDarkening = applyContactDarkeningGeometry;
