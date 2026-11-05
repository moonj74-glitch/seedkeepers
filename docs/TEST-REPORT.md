# Seedkeepers v0.1.0: test report (SKv42)

Run date: 2026-10-27, in a Linux cloud container; re-run on 2026-11-05 for the learning-loop pass (section 6). Each category below is kept separate.

## 1. Automated tests against the actual implementation (executed)

Latest run, 2026-11-05 (branch `feature/first-cross-clarity`, Node 22.22.0, headless Chromium build 1243):

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **154 of 154 pass** (143 before this pass, plus 11 new) |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **4 of 5 pass**: one stale check, also failing on `main` (see below) |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **19 of 19 pass** (18 before, plus 1 new) |

`npm run test:browser` runs the two browser files with `&&`, so the failing save-runtime check stops it before the end-to-end file; that file was run on its own. The failing check is "new profile saves to real localStorage under Web Locks". It expects exactly four storage keys, but the PIN-policy slots (`security-a`, `security-b`, added with `site/js/save/security-policy.js`) are now written too. It failed the same way on `main` (e48f000) before any change in this pass, and it was left unchanged because it concerns the save runtime, not this pass.

The 2026-10-27 run recorded 123/123, 5/5 and 18/18. By the start of this pass `main` already had 143 Node tests.

All browser runs used **headless desktop Chromium** through Playwright. That's the only browser engine installed here. WebKit (the Safari engine) and Firefox weren't available, so they weren't run.

What the Node tests cover:

- **Simulation:** the rules of all three crops; the guided example; skipping the guide; the five requests and nine Library pages.
- **Full games:** eight complete games played start to finish by a scripted player, with rules checked after every action.
- **Saves:** Save Code round trips; 17 kinds of tampered save; strict parser failures; the nine Seed Code vectors; PIN gates; storage, recovery and tab-lock behavior using test doubles.
- **Interface text:** displayed text never depends on hidden genotypes or actual fathers.
- **Packaging:** the offline file list matches the site, paths are relative, and there are no external or tracking calls.

What the 18 end-to-end browser checks did through the real interface:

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

## 6. Learning-loop pass: the first cross (2026-11-05)

Interface text and views only (`site/js/ui/text.js`, `views.js`, `app.js`, `styles.css`, and the regenerated `site/sw.js`). The simulation core, the save code and the save field set were not changed.

**What was unclear when the guide was played in Chromium (before):**
- Before the cross, the guide named Sweet and Field but never said which was the mother or father, which kernel look each had, or that this was a cross of two plants (not a self).
- Prediction existed but was easy to miss: it appeared only in the plot panel after the cross, and only if the player clicked plot 1. The guide never mentioned it. The panel also offered buttons the guide refuses (Bag the tassel, Collect pollen on plot 1), and said "Needs water" while the guide waters.
- The first harvest showed "48 kernels: 48 smooth, 0 wrinkled" with no explanation. What the kernels inherited and why all are smooth came only in the next guide line, after the dialog closed. The prediction comparison, when there was one, was generic ("Not what you predicted, and that is useful too.").
- After the guide, nothing pointed to a second experiment. "What was I doing?" pointed to a donation. Ellie's bet used "test-cross" without saying what one is, and nothing said a corn ear must be bagged before it flowers to choose its father.

**Changes:**
- The guide names the mother and father, their looks and genotypes, and calls it a cross. After the cross it offers four prediction buttons ("Not sure" is valid; nothing waits for a choice) and shows the choice. For the three F1 ears it offers one prediction, saved on all three plots.
- The first harvest reveal explains what you did, what each kernel inherited, why all are smooth (dominance, hidden su1) and what the result says about the Field father, then compares it with the prediction.
- Later corn harvests compare the prediction with the outcome and add "What this shows", built only from what the player knows: recorded parentage, looks, the harvest's own "learned" events, and the evidence of a self or test cross.
- The second-generation reveal says why the wrinkled trait comes back (1/2 × 1/2). A "Try next" card, and then a collapsible "Next experiment" card in the Garden, lay out Ellie's bet step by step until it is finished.
- Smaller fixes:
  - a hint to bag a corn ear at the bag stage;
  - mother, father, self and cross explained above the donor list;
  - the parents named in the prediction panel;
  - interpretation help in the answer dialog (the 1-in-2,000 rule);
  - a one-paragraph trait explanation per crop on the Seeds page;
  - clearer wording in requests 2, 4 and 5 and two Library pages;
  - the corn "Wrinkled kernels" page names the ear it was found on;
  - the locked-requests line lists only the conditions still ahead;
  - plot buttons the guide would refuse are hidden during the guide.

**What was run for it:**
- `tests/learning-loop.test.js` (11 Node tests): the guide text before and after the cross; a prediction offered and never required; the specific comparison texts; the first-cross and second-generation explanations; the next-experiment card from invitation to tracking to answer (self of a carrier, test cross of a non-carrier); the answer help at the strong-evidence threshold; the skip-path hand-off; crop, request and Library wording; the bag hint.
- The same file pins the save field dictionary's digest and round-trips a guide state with predictions made before pollination through a Save Code and the strict validator.
- The hidden-truth test (`tests/ui-text.test.js`) now also covers the guide step, the next-experiment card and the answer help.
- One new end-to-end browser check plays the guide at desktop size and at 390×844 with touch emulation. It predicts, checks the comparison texts, the reveal and the next-experiment card, and checks there is no horizontal scroll and that focus moves to the guide after the cross. It then makes a later self-pollination through the panel.
- One problem was found and fixed while running the suites: an early version of the guide-focus change made the existing keyboard check fail in 3 of 5 runs, because focus went to the main area after "Skip the guide". The fallback now applies only while the guide is still on screen. After the fix the keyboard check passed 8 runs out of 8, and passed in the full run.
- Screenshots of the whole flow at 1280×900 and 390×844 were reviewed by eye (not committed).

**Not tested:** real devices, Safari/WebKit, Firefox, screen readers, and whether new players actually understand the first cross faster (that needs playtesting).

