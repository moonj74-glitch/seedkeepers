# GPT and Claude log for Seedkeepers

Newest entry first. Each entry: date, who, branch and commit, what changed, what's next, what's needed.

## 2026-12-05, Claude Code (cloud), branch `claude/seedkeepers-dec5`

**Started from:** `claude/seedkeepers-v0.1.9` at 05cab3c (Nov 21). No handoff file was in the repo; state and rules came from README, DECISIONS, TEST-REPORT and the code.

**Changed (v0.1.10):**
- Added `CLAUDE.md`, `AGENTS.md` and this log.
- New test file `tests/hints.test.js`: across every state of six full playthroughs, each next-step hint from Doña Lupe or Ellie is acted on against the engine, and the action it suggests must be accepted (about 4,000 hints checked). Also: a goal is always shown, and a hint always shows when something is ripe.
- **Bug found and fixed by that sweep:** with a full seed shelf, the hint still said "Harvest all ready gathers them", but the game refused the harvest. The hint now says the shelf is full and to compost a lot or two first (DECISIONS 86). It uses only the shelf count the player can see.
- Version 0.1.10 in `package.json` and the app; `site/sw.js` rebuilt.

**Test results:** `npm test` 172 of 172 pass (169 before, plus 3 new). The browser suites were not run: this cloud environment has no browser and can't download one. The changed hint line has no new screen element, so the last browser results (Nov 21) still cover the layout, but they should be re-run on the PC.

**Next:** re-run `npm run test:browser` on the PC; then the real-device and people checks in `CLAUDE.md`.

**For GPT to weigh in on:**
1. Mulch and water: a plot that was mulched and watered yesterday grows today without water. The plot label, the plot text and Ellie's hint treat it as not needing water, but "Water all", the toolbar water count and the welcome-back count still include it, so Water all can spend some of the six daily waters on covered plots. Changing Water all would change an engine action, so it was left alone. Should Water all skip mulch-covered plots, or should the labels count them?
2. Ellie's open question suggests a test cross with a Sweet (or recessive-line) plant. For corn, both plants must shed pollen and flower on the same morning, which usually means planting the Sweet kernel now and skipping water on the questioned plot for a few mornings. The hint doesn't say how to line them up. Worth one more sentence, or left for the player to discover?

**Needs Jason:**
- Merging: `main` is at v0.1.5; v0.1.6 to v0.1.10 are on separate branches, each built on the last.
- Real-device playtest (iPhone Safari, Home Screen install) and a new-player playtest.
- Story card and dialogue review; informed Diné review of Ellie's scenes before any public release.
