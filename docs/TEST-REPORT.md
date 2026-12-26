# Seedkeepers v0.1.6: test report

Run date: 2026-11-06, in a Linux cloud container (earlier reports: 2026-10-27, 2026-10-31, 2026-11-01, 2026-11-05). Each category below is kept separate.

v0.1.6 is built on `main` after pull request 5 (v0.1.5), with three additions:

- **The learning-loop pass:** the unmerged branch `feature/first-cross-clarity` (commits dc56a9a and dd43f61).
- **The later corn harvest reveal:** adapted from `claude/seedkeepers-corn-next-step` (ea43a8a).
- **Interface polish (section 7):** the phone tab bar, the garden layout, reveal wording and contrast.

The simulation core, the save code, the save field set and the security code from pull requests 2 to 4 are unchanged.

## 1. Automated tests against the actual implementation (executed)

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **167 of 167 pass** |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **5 of 5 pass** |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **26 of 26 pass** |

The save-runtime check that failed on `main` (it expected the four storage keys from before the PIN-policy slots) passes now, with the fix from `feature/first-cross-clarity` (dd43f61).

All browser runs used **headless desktop Chromium** through Playwright. That's the only browser engine installed here. WebKit (the Safari engine) and Firefox weren't available, so they weren't run.

What the 167 Node tests cover (the 155 from v0.1.5, 11 from the learning-loop pass, and 1 for the later harvest reveal):

- **Simulation:** the rules of all three crops; the guided example; skipping the guide; the five requests and nine Library pages.
- **Full games:** eight complete games played start to finish by a scripted player, with rules checked after every action.
- **Saves:** Save Code round trips; 17 kinds of tampered save; strict parser failures; the nine Seed Code vectors; PIN gates; storage, recovery and tab-lock behavior using test doubles.
- **Interface text:** displayed text never depends on hidden genotypes or actual fathers.
- **Packaging:** the offline file list matches the site, paths are relative, and there are no external or tracking calls.
- **Story (new in v0.1.2):** every line has a valid speaker and drawn expression; there's a content guard against cultural or ceremonial material; scenes play in the right order; request 2 and 4 scenes match the answer given; replay follows saved progress. Hints and request quotes follow the same content rules, and hints are covered by the hidden-truth leak test. A guard rejects describing or labeling bean habit as climbing (SKv40).
- **Fuzzing (new in v0.1.1):** 30 runs of 900 random, often invalid, actions each. Six of the runs start from real late-game states. Every accepted state passed full validation, and every refused action changed nothing. Also 600 randomly corrupted Save Codes and 5,000 random Seed Code strings: none crashed, and none was accepted wrongly.

What the 26 end-to-end browser checks did through the real interface (22 from v0.1.5, 1 from the learning-loop pass, 3 new in v0.1.6):

- **Guide:** played the guide by clicking. The reveal showed 11, 13 and 9 wrinkled kernels (33 of 144, 22.92%), "It was hiding!", and the Teosinte draft card. Requests 1 and 3 were completed by donating.
- **Skip path:** starter packets, planting, Water all, Next morning, Harvest all ready.
- **Backup and restore:** downloaded a backup file, started a fresh browser profile (cleared data), restored from the file, and reloaded. The restored state was identical to the original.
- **Bad imports:** garbage files, tampered files and bad pasted codes were refused, and nothing was created.
- **Later game:** from restored mid-game saves, answered Lupe's request (a wrong answer was refused, then the right one accepted) and completed Squash surprise. A finished save showed all 9 Library pages and the 3 draft story cards.
- **Damaged save:** set aside under `:broken` and recovered from the earlier copy.
- **PIN:** after a reload the PIN gate appeared, a wrong PIN was refused and the right one accepted. An unchanged backup asked for its recorded PIN, and the restored profile kept its casual PIN prompt. This tests the normal interface, not tamper-resistant protection of editable backup files.
- **Failing storage:** with storage refusing writes, progress stayed in memory, the failure notice and backup button appeared, and saving recovered afterwards. With no storage at all, the game ran unsaved and backups still downloaded.
- **Tabs and stale actions:** a second tab was read-only until "Use this tab instead". An action from a dialog that had gone stale was refused, and nothing changed.
- **Keyboard:** arrow keys move between plots; Escape closes a dialog and focus returns to where it was.
- **Accessibility basics:** every button has a name, images are labeled or hidden, inputs are labeled, buttons are at least 44px, and the garden list view works.
- **Phone width:** at 375px wide and 200% text there's no horizontal scrolling. Reduced motion and color patterns toggle. Taps work (with touch emulation).
- **Offline and subfolder:** hosted under `/games/seedkeepers/`, the service worker scope was that folder only, "Available offline" appeared after full caching, and the game reopened offline with progress intact.
- **Updates:** an update waited for the player, installed only after "Update now", and progress saved first.
- **New in v0.1.1:** one-tap corn self-pollination, the Help page, shelf sorting and the next-step card. A monkey test made 400 random clicks across every screen and dialog of a restored mid-game save: no page errors, and the final state was fully valid. Text contrast met WCAG AA on every screen in both light and dark themes.
- **New in v0.1.2:** stepped through the welcome conversation line by line (both speakers, portraits shown) and replayed it from the Library. Scenes appear in order during the guide, the skip path, donations and Squash surprise.
- **First cross (learning-loop pass):** at desktop size and at 390×844 with touch emulation, played the guide with predictions. Checked:
  - the parents are named;
  - the prediction is offered and compared;
  - the first-cross and second-generation explanations;
  - the conversations in order (guide wrap-up, then the Teosinte card);
  - the Next experiment card;
  - a later self-pollination through the panel;
  - no horizontal scrolling.
- **New in v0.1.6:**
  - **Later corn harvests:** from a restored save with several ripe corn ears, Harvest all ready listed each ear's new seeds with what's known about them. It gave one "Next idea" for the whole reveal, with no doubled punctuation and no repeated lines.
  - **Phone tab bar:** at 390×844 with touch emulation, the section bar is fixed to the bottom edge with six buttons, each at least 44px tall, and the Requests button's name includes the open-request count. At 200% text it goes back to wrapped buttons with no horizontal scrolling.
  - **Tab bar contrast:** the tab labels and count badge meet WCAG AA in light and dark themes. This check failed (3.48:1 in dark mode) before the selected-tab color was fixed.

## 2. Emulation only (executed, but not a real-device result)

- Phone-sized viewport with touch emulation in Chromium. This is **not** iPhone Safari, iPad or Android Chrome.

## 3. Reference calculations (spec numbers, not tests of the game)

Earlier, a separate script recomputed the SKv40 reference values (RNG outputs, the guided counts and states, Seed Code vectors, the PIN verifier, size bounds). These are now also asserted inside the real-code tests above. The SKv40 113,975-byte historical save fixture and its two SHA-256 values were **not** reproduced, because the fixture data wasn't supplied. A full 120-lot shelf from real play encoded to a 57,104-character Save Code. That is our own measurement, not the reference fixture.

## 4. Not tested (needs real devices or people)

- iPhone Safari and Home Screen install, iPad, Android Chrome, Windows Chrome/Edge on real hardware, and any WebKit engine.
- VoiceOver, TalkBack and NVDA with a real screen reader. Only the structure and announcements were checked automatically.
- How the read-aloud voice sounds (Web Speech output), audio recovery after phone calls or interruptions, and how the music sounds.
- Sharing a large backup through the iOS share sheet, and how each device handles downloads.
- Real Web Locks behavior across Safari tabs, and real storage-quota exhaustion.
- **Playtesting:** whether a new player makes a cross, understands one result and chooses another experiment within about ten minutes, and whether it is enjoyable.

## 5. Release holds kept in place

- Story cards are marked "Draft story card: review required".
- Ellie's scenes need informed Diné review before public release.
- Nothing has been published, and no external service is used.

## 6. Learning-loop pass: the first cross (from `feature/first-cross-clarity`, 2026-11-05)

Interface text and views only. That branch's own report, in summary:

**What was unclear before:**
- The guide never said which plant was the mother or father.
- The prediction was easy to miss.
- The first harvest showed counts with no explanation.
- Nothing pointed to a second experiment.

**What changed:**
- The guide names both parents and offers a prediction, which is never required.
- Each guided reveal explains what was inherited and why.
- Later corn harvests add "What this shows", built only from what the player knows.
- A Next experiment card walks through Ellie's bet.
- Smaller clarity fixes cover bagging, mother and father, the 1-in-2,000 rule, and the trait explanations on the Seeds page.

**Tests:** `tests/learning-loop.test.js` (11 tests). It also pins the save field dictionary's digest and round-trips guide predictions through a Save Code.

## 7. v0.1.6 interface polish (2026-11-06)

- **Later corn harvests:** each ear lists its new seed lots with what's known about them, and one "Next idea" follows for the whole reveal. The text reads only each lot's look and its own knowledge; the hidden-truth swap test covers it. Adapted from `claude/seedkeepers-corn-next-step` (ea43a8a).
- **Phone tab bar:** at 640px wide or less, with text below 150%, the sections become a bottom tab bar with icons and short labels, clear of the iPhone home indicator. Larger text keeps the wrapped buttons.
- **Garden order:** the plots and plot panel now come before the long Next experiment card, so on a phone the garden is on the first screen. Tapping a plot scrolls the panel's top into view, clear of the tab bar. The top card no longer repeats request 2's full text while the Next experiment card shows it.
- **Reveal wording:** event lines are shown once each, and a line already said in the reveal isn't repeated. "Two dominant copies?." lost its extra period.
- **Merge fixes:** two browser checks needed updating once the branches were combined: the welcome and wrap-up conversations, and the plot label's new bagging hint. They were test interactions, not game faults.
- **Screenshots reviewed by eye** at 390×844 and 1280×900, in light and dark themes (not committed).

## 8. v0.1.7 private test run (SKv44, 2026-11-11)

**Build tested:** commit 5c7c0d667c2d56dc58af6a16519589414450ffd9 on `claude/seedkeepers-v0.1.7`, extracted with `git archive` into a clean scratch folder. **Environment:** Linux cloud container, Node 22.22.0, Playwright with headless desktop Chromium 153.0.8010.12.

| Suite | Command | Result |
|---|---|---|
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **31 of 31 pass** |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **5 of 5 pass** |

No checks were skipped, and no page errors were reported.

**Backup and restore through the interface.** This used a separate script, not part of the suites.

1. A fresh browser profile with empty storage started a new game and played the guided first cross by clicking:
   - the first cross gave 48 smooth kernels;
   - the three F1 ears gave 11, 13 and 9 wrinkled kernels;
   - the guide then completed, Teosinte opened and beans unlocked.
2. The same profile then donated 12 smooth kernels, which finished request 1.
3. Settings → "Download save backup" exported a `SKSAVE1.` file.
4. A second fresh profile, with 0 storage keys, used "Restore backup from file" → "Restore as a new profile", then reloaded.

**Comparison.** All 23 saved-state fields were compared key by key, right after the restore and again after the reload. Both comparisons found **0 differences**. The fields cover:
- the plots;
- the 7 seed lots and their lineage;
- the 5 plants;
- the tutorial state, the goal, the requests (request 1 complete with 12 donated) and the unlocks;
- the Library page and the story card;
- the RNG state, the simulation ID, the next IDs, the morning and harvest counts, and the settings.

The only difference is the browser-storage profile key. "Restore as a new profile" creates a new local profile on purpose. The run was repeated once to record those keys, and it also found 0 differences.

**Not covered:** real iPhone or iPad, Safari or WebKit, Android, screen readers, sound, and playtesting with people.

## 9. v0.1.8 work in progress (2026-11-15)

**Branch:** `claude/seedkeepers-v0.1.8`, started from the SKv44-tested commit 5c7c0d6.

**Changes:**
- illustrated crossing steps on the Help page;
- a shorter seed shelf on phones (rarer actions behind More, and a star toggle for favorites);
- an even 2 x 2 garden toolbar on phones;
- bean and squash harvests that draw their seeds;
- a squash harvest picture that matches the mother's shade.

Rules, save format and security code are unchanged.

**Final run:** game code at commit 40607a6, run in the working checkout. The only other change in the checkout was this documentation. Environment: Linux, Node 22.22.0, headless desktop Chromium 153 through Playwright.

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **167 of 167 pass** |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **5 of 5 pass** |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **34 of 34 pass** |

**New checks (3):**
- **Help page:** the step lists for each crop.
- **Seed shelf on a phone:** More, the star toggle, one action line, and focus coming back after the family tree.
- **Bean harvest reveal:** one drawing per seed.

**Checked by screenshot only:**
- the light-fruited squash harvest picture;
- the phone toolbar layout;
- the Help drawings in light and dark themes.

**Measured in Chromium at 390px wide:** a finished-game shelf of 28 lots went from an average lot card height of 286px to 199px.

This run did not repeat the SKv44 backup-and-restore comparison for v0.1.8. The save code is unchanged, and the save-runtime and end-to-end backup checks pass. As before, nothing was tested on a real iPhone or iPad, in Safari or WebKit, on Android, with a screen reader, or with players.

## 10. v0.1.9 work in progress (2026-11-21, first runs on Windows)

**Branch:** `claude/seedkeepers-v0.1.9`, started from v0.1.8 commit 490c935. **Environment:** Windows 11 PC, Node 26.13.1, Playwright with headless desktop Chromium (playwright build chromium-1255). Other programs were using the CPU at the same time.

**v0.1.8 as received (490c935), on Windows:**
- Node tests: 167 of 167 pass.
- Save runtime: 3 of 5 pass. "Progress survives a page reload" opened read-only, and the PIN check after it failed as a result. This was a real bug (DECISIONS 78), fixed in v0.1.9.
- End to end: 30 of 34 pass on the first run. Three page loads and one phone tap timed out while the CPU was busy, and all four passed on a rerun.

**Changes:** DECISIONS 78 to 83. Rules, save format and security code are unchanged. Moving between the profiles screen, the PIN gate and the game now starts at the top of the page (found when the taller title screen left phones scrolled down).

**Final run on commit f17d0cc:**

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **169 of 169 pass** |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **5 of 5 pass** |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **35 of 35 pass** |

**New or changed checks:**
- Node: a reloaded page waits for the old page's lock, while a tab that stays open keeps it.
- Node: Ellie's open question names only an observed, unresolved, uncrossed plant.
- Browser: a returning player sees the welcome-back notice, and reopening changes nothing.
- Browser: the squash-surprise check now also requires the trait reveal to say "Different from its mother".
- Browser: the first-cross check now waits for the welcome conversation instead of racing it. The conversation took 0.65 to 1.03 s to open, on both v0.1.8 and v0.1.9 code.

**Backup and restore through the interface (SKv44 method).** This used a separate script, not part of the suites.
1. A fresh browser profile with 0 storage keys started a new game and played the guided first cross by clicking, to morning 7, the guide complete, 7 lots and 5 plants.
2. Settings, then "Download save backup", exported the save.
3. A second fresh profile with 0 storage keys used "Restore backup from file", then "Restore as a new profile", then reloaded.

All 23 saved-state fields matched key by key, with **0 differences** right after the restore and **0** after the reload. After the reload, the restored profile was saving normally, not read-only. No page errors occurred.

**Checked by screenshot only:** the title scene at 1280px, and the squash trait reveal at 390px and 1100px.

**Not tested:** real iPhone or iPad, Safari or WebKit, Android, screen readers, sound, and players.

**Run on commit b99421c (2026-11-22/23).** This commit adds DECISIONS 84 to 86. The browser suites ran in the background at night, with no other full suite on the PC; CPU was 54% at the start.

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **170 of 170 pass** (run before the last bot-game assertion was added; `learning-loop.test.js` then passed 12 of 12) |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **5 of 5 pass**, now also checking that no lock request is left pending |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **35 of 35 pass**, first run, no reruns |

**Commits 918c746 and be891c9 (2026-11-24, DECISIONS 87 to 91).** `npm test`: **170 of 170 pass** on be891c9. Browser: the two new or changed checks passed on their own ("later corn harvests…", which now also checks trait words on plots and the harvest-first button, and the new "keyboard only…" playthrough). The full phase2 and e2e suites have **not** been rerun on these commits: three other projects' browser suites were running and CPU was at 91%.

The end-to-end check of Lupe's answer now reads the dialog's help text. Its saved game has a recessive offspring, so the new "N more offspring" sentence is covered by the Node tests, including one played bot game (seed 6, 6 clean test-cross beans, "5 more").

**Commit c3534c7 (2026-12-04, GAME DAY v1, DECISIONS 92 to 95).** The GAME DAY audit built and checked the five requests, the nine Library pages, the three draft story cards and four audit fixes. `npm test`: 171 of 171 pass. The changed browser checks ("full shelf…", "keyboard only…", "squash surprise…" with the notebook page) passed on their own. The full browser suites were not rerun.

**Next local commit (2026-12-04, DECISIONS 96 and 97).** Only focused checks ran, as asked; the full suites were not repeated.
- The Node files `question-board`, `ui-text` (the hidden-information swap now includes the question card), `site`, `learning-loop` and `story` all pass: 33 of 33.
- The new browser check "finished game: Try another question…" passes.
- The Playtest Hub's `verify-share-fallback.cjs` passed 5 of 5 against this site's share fallback.
- Not tested in a browser: the partial-harvest queue fix. It has the same dialog route as the full-shelf check, but no saved game reaches a partial harvest.
## 11. v0.1.10 (2026-12-05, cloud)

**Branch:** `claude/seedkeepers-dec5`, started from v0.1.9 commit 05cab3c. **Environment:** Linux cloud container, Node 22.23.5.

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **172 of 172 pass** |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **not run** |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **not run** |

The browser suites were not run because this environment has no browser and blocks browser downloads. Run them on the PC before relying on this build.

**New checks (3, `tests/hints.test.js`):**
- Every next-step hint in six full playthroughs (seeds 20261025, 1, 2, 3, 11, 12) is acted on against the engine; the suggested action must be accepted. About 4,000 hints were checked: planting, watering, bagging, taping, corn and squash hand-pollination, harvests, the open question and the optional bean cross.
- A goal is always shown outside the guide, and a hint always shows when something is ripe.
- With a full shelf and a ripe plant, the hint asks for composting instead of a harvest the game would refuse, and composting as it says makes room (DECISIONS 98; 86 on the cloud branch).

**Not tested:** anything in a browser, real devices, screen readers, sound and players.

## 12. v0.1.11 (2026-12-08, cloud)

**Branch:** `claude/seedkeepers-beta-dec8`, started from v0.1.10 commit 06c75ac. **Environment:** Linux cloud container, Node 22.

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **178 of 178 pass** |
| Garden edition build | `npm run build:garden` | builds; 32 offline entries |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **not run** |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **not run** |

The browser suites were not run: this environment blocks browser downloads, so Playwright has no Chromium. Run them on the PC, and run them once more with the garden copy served (`dist/garden-beta`), before relying on either build.

**New checks (6):**
- `tests/edition.test.js` (5): the garden copy differs from `site/` only in `js/edition.js` and `sw.js`, and its offline list matches its files; every page rendered in about thirty states across two full playthroughs shows no character name, story heading or story-card subject; the same render in the full edition does show them; the garden text functions give the same hints in a neutral voice, with no scenes, story notices or prediction lines, and the same request targets; every character line in `app.js` is switched off in the garden edition.
- `tests/site.test.js` (1): phone text fields are at least 16px.

**What the page renders prove, and what they don't:** they run the real view code against an in-memory page, so they show which words and pictures each page builds. They don't show layout, tapping, scrolling, focus, service-worker caching or offline play.

**Backup, restore and offline:** covered only by the existing Node tests for Save Codes, storage, sessions and the offline file list, all passing. Because the garden copy's save, runtime and engine files are byte-identical to the full edition's, its backups behave the same. No backup was downloaded or restored in a browser in this run, and no offline reload was tried.

**Not tested:** anything in a browser, real iPhone, iPad or Android, Safari or WebKit, screen readers, sound and players.

## 13. v0.1.12 (2026-12-11, cloud)

**Branch:** `claude/seedkeepers-dec10`, started from v0.1.11 commit da63e7b. **Environment:** Linux cloud container, Node 22.

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **190 of 190 pass** |
| Garden edition build | `npm run build:garden` | builds; 33 offline entries |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **not run** |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **not run** |

The browser suites were not run: this environment has no browser and installs nothing. Run them on the PC before relying on this build.

**New checks (12):**
- `tests/keep.test.js` (3): the storage-keeping wrapper reports the browser's answer, asks only when storage isn't already kept, and handles browsers without the Storage API or that throw; Settings shows the right line for each answer, the ask button only when the browser may clear saves (also in a read-only tab), and nothing before the browser answers or in an unsaved game (DECISIONS 92).
- `tests/a11y.test.js` (6): every page, each plot panel and the shelf with More open, in about 50 states of two playthroughs, in both editions: named buttons and links, labelled fields, unique ids, every drawing labelled or hidden, summaries and links only where styles make them 44px tall; no style rule makes a button, field, summary or link shorter than 44px; every field in `app.js` dialogs labelled and every dialog titled; and a check that the sweep catches each fault it looks for (DECISIONS 93). It found nothing to fix.
- `tests/old-backups.test.js` (4): two backups written by v0.1.0 decode, validate, re-encode identically, restore into a new profile through the import steps and survive a reopen, and play continues; today's rules replay seed 5 to the same two backups (DECISIONS 94).

**Old-version check, how it was made:** the v0.1.0 (a218333), v0.1.5 (5834e4e) and v0.1.9 (f17d0cc) sources were exported from git into a temporary folder and their own bot played seed 5. All three, and today's code, wrote byte-identical Save Codes.

**Not tested:** anything in a browser, including the new Settings line and button; how real browsers answer the storage request (Chrome, Safari and Firefox each decide differently; Firefox shows a prompt); real iPhone, iPad or Android, Safari or WebKit, screen readers, sound and players.

## v0.1.13, one version again (2026-12-24, Claude, claude-opus-5-6)

Linux, Node 22, Chromium; made-up players. `npm test`: 206 of 206. Browser: 5 of 5 and 38 of 38 (35 before, and 3 that came with the PC line). The garden edition's own check found one character name that the PC line had added ("Ellie's notebook"); the garden edition now says "The notebook". Not checked: Windows, Safari, a real phone.

## v0.1.14, repairs from the code check (2026-12-26, Claude, claude-opus-5-6)

Linux, Node 22; made-up gardens. `npm test`: 216 of 216. `tests/code-check.test.js` holds nine new tests; eight fail on v0.1.13, and one checks what must not change. Not checked: Windows, Safari, a real phone, speech by ear.
