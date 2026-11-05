# Seedkeepers: implementation decisions

These are the places where SKv40 left room and the code had to choose. Each one is open to review.

1. **Harvest is the reveal.** Corn kernel looks are observed when a dry ear is harvested, and the observation updates knowledge and evidence right then. `Lot.revealed` only tracks whether the player has acknowledged the new lot in the interface.
2. **Guided results and the Library.** Wrinkled kernels from the guided F2 can earn the corn *recessive observation* page, because it is a real observation. They never count toward *carrier* or *strong evidence* pages. Skipping the guide grants no pages.
3. **Donations need harvested kernels.** Requests 1 and 3 accept only corn lots with origin `bred`. Starter packets do not count.
4. **Mystery jars are unlimited** for each unlocked crop. Each jar uses one bounded draw per seed (`draw(3)`: 0 means homozygous dominant, 1 or 2 means carrier) from the ordinary RNG. Corn jars show smooth kernels. Bean and squash jar seeds show nothing.
5. **Hand pollination.** Corn uses collected pollen, which lasts that morning only and can come from bagged or unbagged tassels. Beans and squash take a named donor directly. Bean hand crosses need a different plant, because selfing happens automatically at age 3.
6. **Squash donors.** Any living squash at age 3 or older has open male flowers until it is removed or harvested, the same as corn tassels.
7. **Request attempts (Ellie, Lupe).** The first qualifying self or test cross started while the request is open is recorded. An eligible attempt in progress is never replaced. An ineligible attempt (the parent was already Known) is recorded so the interface can explain why, and the next cross replaces it.
8. **What counts as accurate.** The answer is judged on the attempt's own observations: *carrier* if any recessive offspring appeared; otherwise *strong* if that attempt alone gives a likelihood strictly below 1/2000; otherwise *inconclusive*.
9. **Odds after offspring evidence.** If offspring evidence narrows a plant that already had origin odds to one genotype, those odds become that certainty. Plants without origin odds (starters, jars, gifts) keep none. This was tightened in phase 2, after the validator caught jar plants being given odds. If the narrowed set still has more than one genotype and the old odds no longer fit it, the odds are cleared. No Bayesian update is introduced.
10. **Library snapshots.** For corn, a recessive-observation page records the mother whose ear showed wrinkled kernels. For beans and squash, it records the observed offspring plant.
11. **Removing a plant drops its collected pollen** for that morning.
12. **History retention** keeps: living plants; the parents and possible fathers of living plants, pending pollinations and nonempty lots; and those records' own parents. Pending-pollination donors aren't in SKv40's 14,199 formula, so in theory an extreme state could press against that ceiling. If it ever would, the action is refused ("history-full") and nothing changes. No playthrough has come close: at most 42 records were retained.
13. **Gifts** can be accepted for a locked crop but can't be planted until that crop unlocks.
14. **The guided Sweet and Field plants** get their own seed batches with no shelf lot.
15. **Prediction feedback** is checked at harvest for corn only. Bean and squash predictions are confirmed later, when the offspring grow.

## Phase 2: saves, codes, PIN, profiles

16. **Field dictionary.** `payload.fields` maps every record name, including `Group`, to its ordered field names. The security union is unpacked using the `kind` value in the first slot of its row.
17. **Canonical JSON.** Keys are sorted in UTF-16 code-unit order. Any whitespace makes the data noncanonical, so it is rejected.
18. **Strict import validation.** Besides shapes and ranges, the validator also requires: the goal matches progress; plant history exactly matches the retention policy; request, story, unlock and mulch states match what play could produce; knowledge never contradicts a plant's real genotype. A hand-edited save that breaks any of these is rejected whole. Nothing is repaired or pruned.
19. **Seed Code prefix.** It must be exactly uppercase `SK1-`. The body accepts lowercase, the O/I/L aliases, spaces and hyphens.
20. **Previous copy.** The first previous copy is made on the second save, then replaced at most once per ten active minutes.
21. **Damaged saves.** The `:broken` slot keeps the most recent damaged current copy. A later damaged copy replaces it.
22. **Import into an existing profile** replaces the whole simulation, keeps that profile's own PIN setting, and leaves its session snapshot alone. Its local revision continues from the profile's own counter.
23. **Takeover.** The owner tab saves, verifies and releases. The waiting tab then waits up to 3 seconds for the lock and reloads from storage.
24. **Unsaved mode.** Without Web Locks, or without working localStorage, the game runs unsaved, shows the "not being saved" line, and keeps export available.
25. **Uncertain writes.** If storage can't be read back, the write stays pending and blocks other writes and profile switches. If the stored copy is unreadable when checked, saving stops. Export stays available.
26. **Full Save Codes include a salted PIN verifier for a casual prompt**, not authenticated protection. SKSAVE1 is editable plaintext with a public error-detection checksum. Anyone holding the file can read or edit progress and remove the prompt; the interface warns players to keep backups private. Export does not carry a security boundary. Import into an existing profile separately checks and preserves that destination's current PIN policy.

## Phase 3: the playable interface

27. **Teosinte story card** opens as a dialog when the guided reveal finishes, or right after the guide is skipped.
28. **Tokens and refused actions.** A refused action changes nothing, so its token stays usable. A dialog can then retry with a corrected choice. Any successful action retires every older token, so a stale dialog can never apply.
29. **Active play time** builds up only from player actions, at most one minute per gap. Time while the tab is hidden doesn't count. It drives only the ten-minute backup rotation.
30. **Launch.** When exactly one profile exists, it opens automatically (behind the PIN gate if it has a PIN).
31. **Backup files** are plain `.txt` files containing the Save Code. Restoring always replaces a whole game and never merges two gardens.
32. **Updates** never install on their own. "Update now" is refused while collected pollen is waiting to be used (mid-cross) or while saving isn't confirmed. In unsaved mode, it first offers a backup download.
33. **Assets.** Art is original inline SVG. Sounds are synthesized in the browser, so there are no audio files. Text uses the device's system fonts, so there are no font files.
34. **Characters.** Lupe and Ellie are simple original portraits. Their lines are about seeds, genetics and the requests only. No cultural, ceremonial or biographical details were invented. Community review is still pending.
35. **Hidden truth stays hidden.** Plant art shows a trait only once it is observed. Seed-lot and plot text never reads hidden genotypes or actual fathers, and a test enforces this.

## After the test candidate (2026-11-05, branch `claude/vg-sk-first-cross`)

36. **A guess before each guided harvest.** Before each guided harvest, Doña Lupe asks what the kernels will look like. She asks once for the Sweet × Field ear, and once for the three F1 ears after they are wind-pollinated. Guessing is optional (Next morning still works). The guide reuses the existing `predict` action and plot field, so the save format and validation are unchanged. Her lines use only the public starter labels (Sweet is su1/su1, Field is Su1/Su1).
37. **Explaining the guided results.** The F1 reveal adds "Why are they all smooth?": one Su1 copy makes a smooth kernel, so every F1 kernel carries a hidden su1. The final reveal adds "Your next experiment". It says request 1 can be filled with the new smooth kernels, then describes request 2's self-cross or test cross of one smooth kernel (2 in 3 of them carry su1). A test checks that this route counts for request 2.
38. **Predictions in the crop's words.** Results and plot details say "You predicted: all smooth" instead of "all show the dominant trait".
39. **Next step after the guide.** The garden shows the current goal (the same text as "What was I doing?") with an Open Requests button.
40. **Hold unchanged.** All new teaching lines are Doña Lupe's or plain interface text. Ellie's lines, the "It was hiding!" card and the story cards are word for word as before, and still need the informed Diné review before any release.
41. **Corn harvest reveal: your new seeds and one next idea** (2026-11-05, branch `claude/seedkeepers-corn-next-step`, built on `claude/vg-sk-first-cross`). After a corn harvest that isn't the guided one, the reveal lists the new seed lots with the same knowledge text as the Seeds page, then one next experiment. If any smooth lot might be Su/su, the hint suggests a self-pollination test (bag the ear, collect its own pollen, choose the same plant as the father). Otherwise it suggests planting the kernels, or crossing one and predicting the ear. The text depends only on each lot's look and its own knowledge, never on hidden genotypes or actual fathers (`tests/ui-text.test.js` swaps hidden truth and compares). The guided harvest keeps its scripted reveal, and Ellie's lines are unchanged. The text is new and needs review with the rest of the interface text.
