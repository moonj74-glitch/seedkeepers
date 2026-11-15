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

## v0.1.1: polish and robustness (no change to rules or save format)

36. **Scope held.** SKv40 excludes new crops, traits, characters and decorations, and the game has no levels. This round improves art, interface, help and robustness only. The simulation rules and the save format are unchanged, so v0.1.0 backups restore in v0.1.1.
37. **Art.** Shared gradients live once in a hidden SVG. Stalks use solid colors, because SVG gradients can't paint a perfectly straight line. Kernels differ in shape as well as shade. The reveal animation lasts under one second and is off under reduced motion.
38. **Next-step card** after the guide, built from the stored goal. It has shortcuts to Requests, Library, Seeds and Help.
39. **Self-pollinate this ear** does the two existing actions (collect own pollen, then apply it) in one tap. Each step is still checked by the engine.
40. **Help page**: how mornings work, crossing each crop, reading results, a plain-language glossary, backups and controls.
41. **Seed shelf** sorting, "mark as seen", and 40 lots per page, because a full shelf rendered slowly.
42. **Dark theme** follows the device setting. The plant art keeps its daylight sky. Contrast is checked automatically against WCAG AA in both themes.
43. **Crash safety net.** If display code ever throws, a plain notice offers Download backup and Reload. Saved progress is untouched.

## v0.1.2: story, characters and scenes (no change to rules or save format)

44. **Story scenes.** Short conversations between Doña Lupe and Ellie play at real moments: a welcome, the guide's end (or skip), beans and squash unlocking, each request finishing, Library discoveries, and a finale. They're picked only from engine events and saved progress, so no new save fields were needed. Each is skippable.
45. **Scene order.** Discoveries come first, then the guide's wrap-up, then any story card, then unlock scenes, then request scenes, with the finale last. A dialog queue keeps them from overlapping.
46. **Replay.** The Library lists every conversation already reached, worked out from saved progress, so any of them can be replayed.
47. **Character limits.** No new characters. Lines stay on seeds, genetics, bets, labels and the garden. A test rejects cultural, ceremonial or stereotyped terms. Ellie's wants (plant genetics, bets, her notebook) and Lupe's (honest labels, the food bank, sharing seed) come only from what the spec and requests already establish. All dialogue is marked as test-candidate copy that needs review.
48. **Art.** Portraits have six expressions (smile, laugh, excited, thinking, surprised, skeptical) chosen per line. The garden page shows one illustrated seed-library scene that changes as requests finish, with a text caption describing it.

## v0.1.3: characters in play, and illustrations (no change to rules or save format)

49. **Character hints.** The next-step card shows the single most useful nudge right now, in Lupe's or Ellie's voice, built only from what the player can see. Priority: ripe plants, then crosses that must happen today, then today's protection steps, then water, then a nearly full shelf, then empty plots. The hidden-truth leak test now covers hint text.
50. **Request quotes.** Each open request shows a line from the person asking. The text is test-candidate copy that needs review.
51. **Illustrations.** Seed icons show only what's visible: kernel type for corn, a plain seed for beans and squash, a jar or gift mark. There are harvest close-ups, and each Library page has a diagram (two recessive copies; a dominant-looking parent with one recessive child; eleven offspring with none recessive). Story cards show places and objects only (teosinte beside corn, spotted kernels, a wagon classroom), never likenesses of real people.
52. **Sunrise.** Next morning shows a brief sunrise wash, under one second. It never blocks input and is skipped under reduced motion.

## v0.1.4: spec correction

53. **Bean habit is not climbing.** SKv40 says not to call the bean types runner or climber, or tie climbing to Fin. Since v0.1.0 the art drew the indeterminate (Fin) bean twining up a pole, and v0.1.2 added the line "Some keep climbing all season". Both were deviations. The indeterminate bean is now an upright stem that keeps extending, with side flowers and a growing tip, and no pole. The line now reads "Some keep growing all season". A test now rejects climbing, runner, pole-bean and twining language anywhere in the interface code. v0.1.4 replaces v0.1.3.

## v0.1.6: learning-loop pass (first cross; no change to rules or save format)

54. **When the guide asks for a prediction.** The guide asks after the cross, while the ear ripens, so the player has chosen both parents before predicting. Predicting is never required, and "Not sure" is a full answer. For the three F1 ears the guide asks once and saves the same choice on all three plots, before they are pollinated. This uses the existing `prediction` field, which the save format already allows on any planted plot.
55. **Explanations come only from what the player knows.** The guided first cross has its own fixed explanation, because its parents are labelled starters. Every other corn harvest explains itself from the outcome, the recorded parents and their looks, the knowledge the harvest just changed, and, for a self or test cross, how unlikely the result would be for a carrier. "Strong evidence, not proof" appears only where the game's own 1-in-2,000 rule is met.
56. **The second experiment is suggested, not imposed.** The "Next experiment" card is worked out from the game state each time: the guide is finished or skipped, and Ellie's bet is still open. No save field was added. Whether the card is open or closed is remembered only until the page reloads.
57. **During the guide, the plot panel shows only what the guide allows.** The guide card holds the prediction buttons, so the panel does not repeat them. When a guide button disappears, keyboard focus moves to the next guide step.
58. **Later corn harvests explain what you now have.** After any corn harvest except the guided one, each ear lists its new seed lots with the same knowledge text as the Seeds page. One "Next idea" follows for the whole reveal, not one per ear. It suggests a self-pollination test while any smooth lot might be Su/su, and otherwise suggests planting or a new cross. It reads only each lot's look and its own knowledge, never hidden genotypes or actual fathers, and the hidden-truth swap test covers it. This idea comes from the unmerged branch `claude/seedkeepers-corn-next-step` (commit ea43a8a), adapted to the merged code.
59. **Phone layout.** On screens up to 640px wide, with text below 150%, the six sections move to a bottom tab bar with line icons and short labels, clear of the iPhone home indicator. Each button is at least 52px tall. At 150% text and above, the sections go back to wrapped buttons at the top, so 200% text still fits without horizontal scrolling. The open-request count shows as a badge, and the button's accessible name reads "Requests (n)".
60. **Garden order.** The plots and the plot panel now come before the Next experiment card and the scene banner, so on a phone the garden is on the first screen. The character's next-step hint stays at the top. Tapping a plot on a narrow screen scrolls the panel's top into view, clear of the tab bar.
61. **Reveal wording.** Event lines in a reveal or notice are shown once each, and a line already said in the reveal above (such as "Strong evidence, not proof.") isn't repeated. Library page titles that end in a question mark no longer get an extra period.
62. **No repeated request text.** While the Next experiment card is showing Ellie's bet step by step, the top card gives a one-line pointer to it, not the same paragraph again. "What was I doing?" still gives the full goal.

## v0.1.7: living art (no change to rules or save format)

63. **Visual direction.** The approved shared direction (smooth, rounded, softly lit, welcoming, with characters that have personality) is applied in Seedkeepers' own 2D style. The game isn't converted to 3D: its design is a garden board, panels and conversations, and 3D wouldn't make the genetics clearer. The scene gets a glowing sun, two drifting clouds, shaded hills, soft shadows under the shed and shelf, a shaded roof and wall, and a window glint. Portraits get a soft background light, shaded skin and a light fold in the clothing. Plots get a sun glow and a light rim on the soil, and their sky and soil now run edge to edge on wide cards instead of leaving empty bands.
64. **Gentle motion.** Plants sway slightly, staggered by plot. Every portrait blinks. In conversations the speaker breathes, and gives a small hop as each line starts. Clouds drift and the festival bunting flutters. Everything is CSS transforms, so nothing changes layout. All of it stops under the device's reduced-motion setting or the game's own Reduced motion setting, and a browser check confirms that no animation runs in either case. At six times slower CPU in Chromium, the idle garden used 0.8% of the main thread with motion, against 0.3% without. That's emulation, not a phone measurement.
65. **Focus after a plot action.** Many plot-panel buttons disappear once used (for example "Plant one here"). Focus used to fall back to the page body, so keyboard and screen-reader players lost their place after almost every action. It now moves to the plot panel, without scrolling.
66. **Punnett boxes show looks.** Each box shows the genotype and, under it, the look it gives (symbol and word, with a light tint by look, so color never carries the meaning alone). When every offspring is the same, the sentence names the look too ("Every offspring will be Su/su: smooth kernel."). It still appears only when both parents are Known.
67. **Notices step aside.** A new notice retires older plain ones after about 1.5 seconds, and at most two show at once, so a run of Next morning taps doesn't cover the garden on a phone. Error notices keep their full 6 seconds. Tapping a notice dismisses it. Each notice is still announced through the live region and read aloud when that's on.
68. **Press feedback.** Buttons and plots dip slightly while pressed, with a soft green tap highlight on touch screens. Buttons already used `touch-action: manipulation`, which stops double-tap zoom on quick repeated taps but keeps pinch zoom.
69. **Celebrations.** The conversations for finished requests (and the finale) open with a short burst of confetti inside the scene picture: about 2 seconds, played once. Ordinary conversations have none. It's hidden under either reduced-motion setting, and a browser check confirms both cases.
70. **Seedlings.** Redrawn as a short curved stem with two plump seed leaves angled up, with a soft highlight and ground shadow, in place of the thin sprout. All three crops share it, as before: a seedling shows no trait.
71. **Watering feedback.** Each plot that was just watered (by Water or Water all) shows a few drops falling once, in under a second. It is decorative and hidden under reduced motion; the soil already darkens and the plot says it was watered.
72. **Family tree as cards.** Each relative is a small card with a round badge showing the trait symbol ("?" until seen, or the number of possible fathers), joined by elbow lines. The text is the same as before, except that the look now starts with a capital ("Corn 1 × Corn 2. Smooth kernel."). The badges are hidden from screen readers, because the text already says the same thing.

## v0.1.8 (no change to rules or save format)

73. **Illustrated Help steps.** "Crossing corn" (4 steps), "Crossing beans" (2) and "Crossing squash" (3) open with a numbered strip of small drawings. Each step is written out in full, and the drawings are hidden from screen readers. The bean drawings show habit by an upright growing tip versus a flower cluster, with no pole or twining (SKv40).
74. **A shorter seed shelf on phones.** Share Seed Code, Family tree and Compost now sit behind a "More" button on each lot. The one that is open stays open across re-renders, so focus returns to the button that was used, and Compost is no longer one stray tap away. Favorite is a star toggle beside the lot name, with a steady name ("Favorite: …") and a pressed state, so the plot picker, Plant and More fit on one line. When every plot is full, the picker says "Plots full". On a 390px-wide screen in Chromium, a finished-game shelf of 28 lots went from an average lot card height of 286px to 199px, and the page from 10,230px to 7,797px tall.
75. **Phone garden toolbar.** On screens up to 480px wide, with text below 150%, Next morning, Water all, Harvest all ready and the view switch form an even two-by-two grid, with the water count on its own line below. Before, they wrapped unevenly over three rows. Larger text keeps the wrapped layout.
76. **Bean and squash harvests show their seeds.** The reveal draws every seed from the harvest (12 bean seeds, or 24 squash seeds), all identical, under the existing sentence that their coats look alike. It is labelled for screen readers as, for example, "12 bean seeds, all alike". The drawing is the same for every harvest, so it reveals nothing hidden.
77. **Squash harvest picture matches the mother.** The squash in the harvest picture is drawn in the mother plant's observed fruit shade (light or dark). It used to be always dark. The fruit is the mother's and her shade is already visible in the garden, so this shows nothing hidden. If her shade is unknown, the picture stays dark as before.
