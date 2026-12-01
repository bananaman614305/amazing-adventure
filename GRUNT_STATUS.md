## Current task

Round 162 (rateScale contract codified; dead STEP_RATE removed) is implemented, reviewed, green and released as `fdd3e12f-79a5-47ef-b70b-9fc7ef2c984e`, now in phase `pull_request` (PR #63) at head `3286bb8`. Verifications all completed exit 0 at that head: `0974af52` (tests), `d012e234` (browser), `20f31da8` (mobile). Round 161 release `45e4fbac` is also in PR #63. Round 160 release `e5c4cf05` remains host-`blocked stale_evidence` (merge `c353663a`, Pages commit `f994984b` live) — supervisor-only fix, reported in needs-supervision.json. Tree clean at `3286bb8`.

## Next steps

1. Round 163: footstep lateral pan and distance fade — pure `step-pan` maths module (listener x/z + yaw → StereoPanner value, clamped, total) wired into `sound.step()` and NPC footsteps, unit tests + focused browser check proving a left villager pans left and a right one pans right.
2. Watch releases `fdd3e12f` / `45e4fbac` (advance when the host allows; report deployed only after the exact Pages build is verified) and keep reporting the `e5c4cf05` host gate in needs-supervision.json at head `3286bb8`.
3. After pan: lantern light dapple at night on the lane floor, then keep the lane murmur bed honest at night.
