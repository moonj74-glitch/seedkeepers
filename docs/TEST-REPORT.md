# Seedkeepers v0.1.5: test report

Run date: 2026-11-05, in a Linux cloud container (earlier reports: 2026-10-27, 2026-10-31, 2026-11-01). Each category below is kept separate.

This run is of v0.1.5 merged onto the repository's `main` branch, which already held the merged security work (pull requests 2 to 4: bounded save input, a separate PIN policy record, backup checks in a cancellable worker, and the editable backup boundary). The v0.1.5 changes are interface, story, art, docs and tests only, so that security code is unchanged here.

## 1. Automated tests against the actual implementation (executed)

| Suite | Command | Result |
|---|---|---|
| Node unit and integration tests | `npm test` | **155 of 155 pass** |
| Browser: save runtime | `node tests/browser/phase2.browser.mjs` | **4 of 5 pass** (see note) |
| Browser: playable game end to end | `node tests/browser/e2e.browser.mjs` | **22 of 22 pass** |

Note on the save-runtime failure: the check "new profile saves to real localStorage under Web Locks" still expects only the four older storage keys. The PIN policy work on `main` added two more (`security-a`, `security-b`), so this check fails on `main` itself, before any v0.1.5 change. It is a stale expectation in the test, not a game fault. A one-line fix exists on the separate, unmerged branch `feature/first-cross-clarity` (commit dd43f61) and is not copied here.

All browser runs used **headless desktop Chromium** through Playwright. That's the only browser engine installed here. WebKit (the Safari engine) and Firefox weren't available, so they weren't run.

What the 155 Node tests cover (the 143 on `main` plus 12 added in v0.1.1 to v0.1.5):

- **Simulation:** the rules of all three crops; the guided example; skipping the guide; the five requests and nine Library pages.
- **Full games:** eight complete games played start to finish by a scripted player, with rules checked after every action.
- **Saves:** Save Code round trips; 17 kinds of tampered save; strict parser failures; the nine Seed Code vectors; PIN gates; storage, recovery and tab-lock behavior using test doubles.
- **Interface text:** displayed text never depends on hidden genotypes or actual fathers.
- **Packaging:** the offline file list matches the site, paths are relative, and there are no external or tracking calls.
- **Story (new in v0.1.2):** every line has a valid speaker and drawn expression; there's a content guard against cultural or ceremonial material; scenes play in the right order; request 2 and 4 scenes match the answer given; replay follows saved progress. Hints and request quotes follow the same content rules, and hints are covered by the hidden-truth leak test. A guard rejects describing or labeling bean habit as climbing (SKv40).
- **Fuzzing (new in v0.1.1):** 30 runs of 900 random, often invalid, actions each. Six of the runs start from real late-game states. Every accepted state passed full validation, and every refused action changed nothing. Also 600 randomly corrupted Save Codes and 5,000 random Seed Code strings: none crashed, and none was accepted wrongly.

What the 22 end-to-end browser checks did through the real interface:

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
