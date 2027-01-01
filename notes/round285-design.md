# Round 285 — Cob the Lane Porter gets a modelled rig

Cob has been the one cast member with no GLB since round 206 made the plaza
cast modelled: `upgradeNPCs()` left him on the procedural box fallback, the
cloth/skin/boot/accent dressing passes skipped him, and the lane's porter
looked like a different game from the six people standing beside him. This
round models him in the same Blender script and wires him through the same
`CAST_ASSETS` path, so the whole cast is modelled 7 of 7 and the procedural
fallback is only the load-failure path.

- `art/blender/make_cast.py`: new kind `porter` in `CAST` and
  `build_character()`. Palette mirrored from `NPC_DATA` (coat 0x6B4F2A, skin
  0xC89A6B, hair 0x2A2118, accent 0xF0C46B, `dir: -1`). Geometry: `Torso`
  prism in the brown coat, `ShoulderYoke` accent pad, short-hair head group,
  `arm()`/`leg(mats, side, boot, …)` for both sides, and a carried crate in
  the RIGHT hand's arm-joint space — `PropCrate` (0.3 × 0.3 × 0.28, WoodP)
  centred at z −0.60 so its top meets the palm at z −0.46, plus a proud
  `PropCrateBand` (Accent). No object transforms; all baked into vertices for
  `src/glb.js`, which ignores node transforms. 336 tris (budget < 460). The
  six existing GLBs re-export byte-identical (md5 checked before and after).
- `assets/npc_cob.glb` = byte-identical copy of `art/blender/npc_cob.glb`
  (md5 775301c24969154851a459ddc7adc4c8, 29240 bytes).
- `src/assets.js`: `cob: 'assets/npc_cob.glb'` appended to `CAST_ASSETS`.
- `src/npcs.js`: `PropCrate: 'R'` and `PropCrateBand: 'R'` added to
  `propHand` so the crate swings with the right arm instead of drifting on
  the body root; Cob's NPC_DATA comment now says he is modelled (round 285);
  prose counts that said six rigs now say seven. Dialogue, routine, props in
  `src/dialogue.js`/`src/cobidle.js` are untouched — he is the same porter,
  now with a face and a crate.
- `src/manifest.js` / `release-manifest.json`: `assets/npc_cob.glb` added.
- `CREDITS.md`: cast table row now seven files, round 285 entry (self-made by
  the repository's own Blender script; no outside asset).
- Tests: `tests/cast.test.mjs` (`CAST` list includes `cob`, boot rig loop
  includes `cob`, loaded === total, Cloth 23 → 26; three new tests pin Cob's
  modelled mode, live pivot contract, crate under `LimbArmR` not `LimbArmL`,
  authored brown Cloth tint and tri budget), `tests/boot.test.mjs` (18 → 22),
  `tests/accent.test.mjs` (9 → 11), `tests/paper.test.mjs` (loaded pin only;
  Cob has no Paper mesh), `tests/skin.test.mjs` (Skin 36 → 42, HairC 8 → 9,
  combined 44 → 51, distinct head tints 6 → 7 — Cob's 0xC89A6B is distinct
  from the other six — eye meshes 24 → 28, mouths 6 → 7, albedo map bound
  12 → 14).
- Browser check `scripts/test-round285.mjs`: boots the real game pinned to
  `low` (tier captured before pinning and restored afterwards), asserts 7/7
  modelled rigs via `api.npcs` and `api.castReady`, Cob's mesh names and
  `PropCrate` ancestry under `LimbArmR`, samples his live limb pivot rotations
  across real frames to prove `animateCast()` drives him, opens his real
  dialogue node, takes a choice and checks the reply text, saves a screenshot
  (`output/playwright/round285-cob.png`, byte-size checked only) and checks
  Escape closes the conversation and no page errors occurred.
