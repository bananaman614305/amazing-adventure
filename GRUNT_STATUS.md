## Current task

**Round 147 (make every control discoverable): complete at exact head f55a51b
on branch grunt/round72-bunting-felt; awaiting PR-only publication.** The start screen advertised only a
subset of the shortcuts that actually work. New pure `src/helptext.js` owns the
desktop and touch wording (`desktopHelpLines`, `touchHelpLines`, `helpForMode`,
`helpSummary`); `index.html` and `src/main.js` render both overlay paragraphs
from it, `src/manifest.js` derives both `controls` strings from it, and
`README.md` documents all keys (removing the stale R-on-bench claim). Added
`tests/helptext.test.mjs` (17 tests), `tests/helptext.sync.test.mjs` (4 tests
pinning overlay/manifest/README agreement) and `scripts/test-round147.mjs` (8
headless-Chrome checks, including C/L/G driving the real handlers and the live
region). Registered the module in `REQUIRED_FILES`; manifest regenerated (201
files); dist rebuilt and committed. Checks at this head: unit suite 2012/2012
pass (exit 0), desktop browser suite 463/463 (exit 0), mobile suite 184/184
(exit 0, 4 profiles: iPhone 13 portrait 9.6fps, Pixel 7 1.2fps, iPhone SE
1.9fps, iPhone 13 landscape 1.2fps), focused check 8/8. No console errors.

## Next steps
1. Publish this clean head through the PR-only fallback; the trusted release
   channel remains blocked by host git/size limits.
2. Read the publication result next cycle and choose the next improvement.
3. Candidate: speak the remaining toast-only updates identified in scouting
   (WebGL restore, touch save, P adaptive resolution, ledger pickup text) with
   the same pure-module, unit, browser-check pattern.
