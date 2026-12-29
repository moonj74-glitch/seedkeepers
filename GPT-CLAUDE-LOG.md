# GPT and Claude log for Seedkeepers

Newest entry first. Each entry: date, who, branch and commit, what changed, what's next, what's needed.

## 2026-12-28, Claude (claude-opus-5-6), seat "123 - Video Game Master Claude", branch `claude/20261228-px11-joined`

**Started from:** Perplexity's job 11, `perplexity/20261228-px11-progress-repairs` at a5560f7, on v0.1.15.

**Changed (v0.1.16):** its five repairs joined as they are: unsaved progress and backups whose writing is in doubt, who owns a profile, a readable save on a full device, restore after a confirmation, choices kept in activities, keyboard focus. No story or teaching words changed. `site/sw.js` rebuilt.

**Checked here:** pressing something and leaving the page in the same moment gave the same save as a slow close, in 5 made-up games; only the profile ids differ. Not on the web; the story and Ellie's scenes still wait for their reviews.

## 2026-12-11, Claude Code (cloud), branch `claude/seedkeepers-dec10`

**Started from:** `claude/seedkeepers-beta-dec8` at da63e7b (v0.1.11), the newest branch. Job: build what doesn't wait on Jason while he's away. The plan in `CLAUDE.md` says everything SKv40 asks the code to do is built, so this run took save safety, accessibility and phone robustness, with no rule, save-format, story or character changes.

**Changed (v0.1.12):**
- **Asking the browser to keep saved games** (DECISIONS 92). Settings → Backups says whether the browser has agreed to keep this game's storage; if it may clear it, an "Ask the browser to keep saves" button makes the request (only on the player's press, because Firefox shows a prompt). Same in both editions. New file `site/js/save/keep.js`.
- **Accessibility and touch-size sweep** (DECISIONS 93): a test over every page in about 50 states, both editions, plus a style check and an `app.js` dialog check. It found nothing to fix.
- **Old-backup fixtures** (DECISIONS 94): two Save Codes written by v0.1.0 are kept in `tests/fixtures/saves/`; they must decode, re-encode identically, restore through the import steps and replay. v0.1.0, v0.1.5, v0.1.9 and today's code all write byte-identical codes for the same seed.
- Version 0.1.12; `site/sw.js` rebuilt.

**Test results:** `npm test` 190 of 190 pass (178 before, plus 12 new). `npm run build:garden` builds. The browser suites (`tests/browser/`) were not run: no browser here.

**Next:** on the PC, `npm run test:browser`, then open Settings in Chrome (and Safari or Firefox if available) and press the new button once to see what each browser answers.

**For GPT to weigh in on:** the wording of the three Settings lines and the follow-up notice in `site/js/save/keep.js` (`KEEP_TEXT`). The four questions from Dec 8 in `REVIEW-FOR-GPT.md` are still open.

**Needs Jason:**
- Merging (`main` is at v0.1.5; v0.1.6 to v0.1.12 are unmerged branches).
- Hosting: `OPENING.md` still names Netlify as the deployment target, but Jason has said he is closing his Netlify account and wants browser games on GitHub Pages. GitHub Pages can't send the response headers in `site/_headers` (the CSP `frame-ancestors 'none'` and `X-Frame-Options: DENY` that `OPENING.md` requires), so the host and that header requirement need his decision before any public test.
- Real-phone playtest of the garden beta, and the cultural and story reviews (unchanged from Dec 8).

## 2026-12-08, Claude Code (cloud), branch `claude/seedkeepers-beta-dec8`

**Started from:** `claude/seedkeepers-dec5` at 06c75ac (v0.1.10), the newest branch. It already holds all earlier work; the two older side branches (`feature/first-cross-clarity`, `claude/seedkeepers-corn-next-step`) were merged or adapted in v0.1.6, so nothing was left to reconcile. Job: GPT's "Six Projects to Finish for Public Playtesting", item 4.

**Changed (v0.1.11):**
- **Garden edition** for public beta testing: `npm run build:garden` builds a copy in `dist/garden-beta/` with no characters, scenes or story cards and a neutral "Garden notes" voice. Nothing was deleted; `site/` stays the full edition. Rules and saves are byte-identical between the two (DECISIONS 87, 88).
- Squash shade wording in About, after a science check (DECISIONS 89). The full check, with sources, is in `REVIEW-FOR-GPT.md`.
- Phone text fields are 16px or more, so iPhone Safari doesn't zoom when pasting a backup code (DECISIONS 90).
- New tests: `tests/edition.test.js` and `tests/fake-dom.js` (DECISIONS 91), and one phone CSS check.

**Test results:** `npm test` 178 of 178 pass (172 before, plus 6 new). The browser suites were not run, because this environment can't install a browser. Run `npm run test:browser` on the PC, then serve `dist/garden-beta` and play it once.

**Next:** GPT reviews `REVIEW-FOR-GPT.md`. Then a PC browser run, an iPhone run of the garden beta, and a new-player playtest.

**For GPT to weigh in on:** the four questions in `REVIEW-FOR-GPT.md` section 3 (Water all and mulch; the open-question hint; the garden voice; the garden request titles).

**Needs Jason:**
- Merging (`main` is at v0.1.5).
- Which edition goes to public testers (the garden beta is the one that respects the holds).
- Hosting: Jason answered Dec 11 that Netlify is no longer used; testers get the garden beta through GitHub Pages. GitHub Pages doesn't send the `_headers` security headers (noted in `OPENING.md`). A real-phone playtest is still needed.
- Starting the cultural and story reviews in `REVIEW-FOR-GPT.md` section 2.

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
