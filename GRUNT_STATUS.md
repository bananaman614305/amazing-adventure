## Current task

**Round 208 done; waiting on PR #83 merge and Pages
deployment.** All round-208 work is committed at
`19f804c` (HEAD on `grunt/round205`). The release
`fa3d386e-61a5-4c4a-a373-f668a5587202` (head
`81a4248cd4e17c5c7571531116976594808a63ea`) passed all three
trusted verifications (tests 453a6e26, browser
3efa25f0, mobile 23b68ce3: exit 0, unchanged:true) and was
approved; it sits at phase `pull_request`, waiting for the host
to merge PR #83 (PR #83 is open on GitHub: state open,
merged false). The two earlier PR #83 releases
(7ba48b3b, 4cb3a8a2) are also at `pull_request`.
Pages still serves the stale 91d566c4 build
(check-pages matches:false, remote 91d566c4 vs local
83e5d96e).

## Next steps

1. Poll the release phases (7ba48b3b, 4cb3a8a2,
   fa3d386e) until merge/deploy; then run
   `node scripts/check-pages.mjs` — report deployed only on
   matches:true for the exact served build.
2. Close out the blocked round-205 release
   `0435c38f-51dd-4fac-b75e-514c098871ba` (phase
   verification_required); do not re-advance the moot records.
3. Rewrite GRUNT_STATUS.md with the final current task and
   next steps (deployment evidence included).
