"""Model the richer tree v2 and export it as a GLB for Three.js.

Why this asset: the stand-in tree (make_tree.py) is one sphere on a tapered
cylinder, so every tree in the treeline reads as the same stamped silhouette.
This v2 replaces that with the layout that `src/treelayout.js` already decides
in pure numbers -- seven overlapping canopy lobes on a golden-angle spiral, four
branches leaning between the lobes, and a trunk that narrows towards the crown.

The whole point is that the pure module drives the geometry, so the numbers below
are copied verbatim from that module with TREE_LAYOUT_SEED, not re-rolled here:

  treeTrunkTaper()      -> bottomRadius 0.26, topRadius 0.16, height 2.6, 8 segs
  treeBranches()        -> the four {yaw, pitch, length, radius} rows (below)
  treeCanopyClusters()  -> the seven {x, y, z, radius} rows (below)

Regenerate the rows with:
  node -e "import('./src/treelayout.js').then(m=>console.log(m.treeBranches()))"
so if the pure module ever changes, this file is re-synced in the same round and
the model cannot silently drift from the decisions that place it.

Design constraints, chosen to match the game rather than fight it:
  - Footprint kept inside TREE_LAYOUT_CANOPY_RADIUS (1.35 m) horizontally so the
    existing collider still matches what the player sees.
  - Trunk, branches and canopy are separate named meshes so the loader can dress
    the wood in the bark texture family and the canopy in a flat green.
  - Low poly: target well under 1400 triangles, flat-shaded.
  - Y-up export (Blender is Z-up; glTF export handles the rotation).
  - Authored at ground level (y=0), like the other props.

Run: /worker/state/grunt-blender --python art/blender/make_tree_v2.py
Output: art/blender/tree_v2.glb
"""

import math
import os

import bpy
import bmesh

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_PATH = os.path.join(OUT_DIR, "tree_v2.glb")

TRUNK_COLOR = (0.42, 0.28, 0.16)   # warm brown, matches the wood family
CANOPY_COLOR = (0.30, 0.52, 0.22)  # mid green

# --- Numbers copied from src/treelayout.js (TREE_LAYOUT_SEED = 0x7a3c91d2) ---
# treeTrunkTaper()
TRUNK_BOTTOM_R = 0.26
TRUNK_TOP_R = 0.16
TRUNK_HEIGHT = 2.6
TRUNK_SEGMENTS = 8
TRUNK_CENTRE_Y = TRUNK_HEIGHT / 2  # 1.3, so the base sits at y=0

# treeCanopyClusters() with the default count and seed, in order.
CANOPY_CLUSTERS = [
    (0.15810313121654976, 0.7710983600467444, 0.013322185619428299, 0.7563358439132571),
    (-0.30224701587622566, 1.086856064014137, 0.20252623103909673, 0.564043711964041),
    (0.04724916792541281, 0.8733647573739289, -0.3332741753153083, 0.7867490368895234),
    (0.40326623912690834, 0.7416492160409689, 0.483981154881413, 0.4590887609869242),
    (-0.4150790659231332, 0.46303785834461453, -0.07040643477550597, 0.8249108267948031),
    (0.6503547455052135, 0.6721966063603759, -0.367535450312168, 0.5072442157194018),
    (-0.1295939730752122, 0.9938879510387779, 0.596896008043045, 0.716140503808856),
]
CANOPY_U = 8
CANOPY_V = 6

# treeBranches() with the default count and seed (seed = TREE_LAYOUT_SEED + 1).
BRANCHES = [
    (0.10315058445557934, 0.29552009645849464, 1.03640507129021, 0.0407507914211601),
    (2.439679046368017, 0.3517572243697942, 1.0892839199164883, 0.05731596363708377),
    (4.859465801197615, 0.392947715613991, 0.8879725382663309, 0.041729282010346654),
    (0.9429624471853622, 0.5196785377338529, 0.6042545759351924, 0.05951678762212396),
]
BRANCH_BASE_Y = 2.2  # near the trunk top, where branches leave the trunk

# The trunk footprint ceiling the collider was authored against.
CANOPY_FOOTPRINT_LIMIT = 1.35
FOOTPRINT_EPS = 0.02


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, colour, roughness=0.85, metalness=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metalness
    return mat


def new_mesh_object(name, bm, material):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    for poly in obj.data.polygons:
        poly.use_smooth = False
    return obj


def cone(bm, r_bottom, r_top, depth, sides):
    # bmesh cone is centred on the origin along Z; caller translates.
    bmesh.ops.create_cone(
        bm,
        segments=sides,
        radius1=r_bottom,
        radius2=r_top,
        depth=depth,
    )


def translate(bm, dx, dy, dz):
    for v in bm.verts:
        v.co.x += dx
        v.co.y += dy
        v.co.z += dz


def build_trunk(trunk_mat):
    bm = bmesh.new()
    cone(bm, TRUNK_BOTTOM_R, TRUNK_TOP_R, TRUNK_HEIGHT, TRUNK_SEGMENTS)
    translate(bm, 0.0, 0.0, TRUNK_CENTRE_Y)
    new_mesh_object("TreeTrunk", bm, trunk_mat)


def build_branches(trunk_mat):
    # A branch is a tapered cylinder whose local +Z axis is rotated to point up
    # at `pitch` above the horizon and around at `yaw`, then moved to the trunk
    # top. Rotating first and translating after keeps the base at the pivot.
    for i, (yaw, pitch, length, radius) in enumerate(BRANCHES):
        bm = bmesh.new()
        cone(bm, radius, radius * 0.6, length, TRUNK_SEGMENTS)
        # Centre the cone on its own base before aiming it.
        translate(bm, 0.0, 0.0, length / 2)
        # Aim: tilt from +Z toward +X by (pi/2 - pitch) about Y, then yaw about Z.
        tilt = math.pi / 2 - pitch
        for v in bm.verts:
            x, y, z = v.co.x, v.co.y, v.co.z
            # Rotate about Y by tilt.
            rx = x * math.cos(tilt) + z * math.sin(tilt)
            rz = -x * math.sin(tilt) + z * math.cos(tilt)
            ry = y
            # Rotate about Z by yaw.
            ox = rx * math.cos(yaw) - ry * math.sin(yaw)
            oy = rx * math.sin(yaw) + ry * math.cos(yaw)
            v.co.x = ox
            v.co.y = oy
            v.co.z = rz
        translate(bm, 0.0, 0.0, BRANCH_BASE_Y)
        new_mesh_object("TreeBranch%d" % i, bm, trunk_mat)


def build_canopy(canopy_mat):
    for i, (x, y, z, radius) in enumerate(CANOPY_CLUSTERS):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(
            bm, u_segments=CANOPY_U, v_segments=CANOPY_V, radius=radius
        )
        # Cluster offsets are relative to the trunk top (pure y -> Blender Z).
        translate(bm, x, z, TRUNK_HEIGHT + y)
        new_mesh_object("TreeCanopy%d" % i, bm, canopy_mat)


def mesh_stats():
    tris = 0
    min_y = float("inf")
    trunk_reach = 0.0
    canopy_reach = 0.0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        tris += len(obj.data.loop_triangles)
        for v in obj.data.vertices:
            # Authored in mesh-local space already; local Z is up before the
            # glTF exporter converts to Y-up.
            co = v.co
            min_y = min(min_y, co.z)
            reach = math.hypot(co.x, co.y)
            if obj.name == "TreeTrunk":
                trunk_reach = max(trunk_reach, reach)
            if obj.name.startswith("TreeCanopy"):
                canopy_reach = max(canopy_reach, reach)
    return tris, min_y, trunk_reach, canopy_reach


def assert_budget():
    tris, min_y, trunk_reach, canopy_reach = mesh_stats()
    assert tris < 1500, "tree v2 has %d triangles, over the 1500 ceiling" % tris
    assert trunk_reach <= 0.5, "trunk reach %.4f exceeds 0.5" % trunk_reach
    assert canopy_reach <= CANOPY_FOOTPRINT_LIMIT + FOOTPRINT_EPS, (
        "canopy reach %.4f exceeds %.4f"
        % (canopy_reach, CANOPY_FOOTPRINT_LIMIT + FOOTPRINT_EPS)
    )
    assert min_y >= -0.001, "geometry dips to y=%.4f, below ground" % min_y
    return tris, min_y, trunk_reach, canopy_reach


def export_glb():
    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
    )


def main():
    reset_scene()
    trunk_mat = make_material("Trunk", TRUNK_COLOR)
    canopy_mat = make_material("Canopy", CANOPY_COLOR)
    build_trunk(trunk_mat)
    build_branches(trunk_mat)
    build_canopy(canopy_mat)
    tris, min_y, trunk_reach, canopy_reach = assert_budget()
    export_glb()
    print(
        "TREE_V2_OK tris=%d min_y=%.4f trunk_reach=%.4f canopy_reach=%.4f path=%s"
        % (tris, min_y, trunk_reach, canopy_reach, OUT_PATH)
    )


if __name__ == "__main__":
    main()