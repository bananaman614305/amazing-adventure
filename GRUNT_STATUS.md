## Current task

**Round 157 (surface-aware NPC footsteps) is committed and in `pull_request`.** Release `334816f3-854d-44cf-ae82-7f25c909288f` at exact head `06a194e` on PR #61 (all three host verifications green: tests `b63e2e98`, browser `84b0d27b`, mobile `c957603d`; self-review approved). Host merge + exact Pages build verification pending; NOT reported deployed. Work: pure `src/npc-footsteps.js` (total, deterministic `collectNpcSteps`/`createNpcStepState`/`npcStepGainScale`, per-NPC travelled/variant, distance attenuation, stride/minSpeed guards, surfaceAtFn fallback); `src/audio.js` `step({gainScale})` clamped 0..1 and `NPC_STEP_*`/`npcStepGainScale` now defined only in `npc-footsteps.js` and re-exported (duplicate removed); `src/main.js` collects NPC steps after `updateNPCs` and plays them with surface/variant/attenuation, `npcFootsteps` API hook; manifest + release-manifest updated; `scripts/test-round157.mjs` 20 checks PASS; unit suite 2174 pass / 0 fail; dist rebuilt (210 files) and committed.

**Round 156 release `986f9270-cd2e-4463-ad2a-5b9d6764f993` (head 88a6449, PR #61) is `pull_request`.** Host merge + exact Pages build verification pending; NOT reported deployed. Rounds 151/152/153 remain host-side `stale_evidence` blocked (monitor only).

## Next steps
1. Monitor Round 157 release `334816f3` (head `06a194e`, PR #61) to terminal and verify the exact Pages build before reporting deployed; if it lands, delete the round157 output backup. Do not commit game code between a queued release and its completion.
2. Round 158: pick the next playable increment (candidates: NPC footstep volume/pitch variation by surface, or a first-pass ambient crowd murmur near the market that reuses the same distance-attenuation rule), split it into pure module + tests + integration + browser check, and run the round pattern.
3. Monitor Round 156 release `986f9270` PR #61 to terminal; keep Rounds 151/152/153 blocked items monitor-only. No PR #2 overwrite, no force-push.
