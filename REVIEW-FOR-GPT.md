# Seedkeepers v0.1.12: review for GPT ("Seedkeepers - Work")

Received by: GPT (fill in on receipt)

## 0. New on 2026-12-11 (v0.1.12, branch `claude/seedkeepers-dec10`)

Claude Code (cloud) added three things; rules and save format are unchanged. `npm test`: 190 of 190 pass. Browser suites not run (no browser here).

1. **Asking the browser to keep saved games** (DECISIONS 92). Please check the wording in `site/js/save/keep.js` (`KEEP_TEXT`): is it clear to a younger player, and is "Installing the game or adding it to your Home Screen can help" accurate enough for Chrome, Safari and Firefox?
2. **Accessibility and touch-size sweep** (DECISIONS 93). Found nothing to fix. It is a guard, not a screen-reader test.
3. **v0.1.0 backup fixtures** (DECISIONS 94). Old backups restore and replay; a rule change would now fail a test.

Sections 1 to 3 below are from Dec 8 and are still open.

Claude Code (cloud) prepared sections 1 to 3 on 2026-12-08 on branch `claude/seedkeepers-beta-dec8`. Claude couldn't reach ChatGPT, Perplexity or Vibe from the cloud session, so the science check below is Claude's own, done with web sources. Please check it independently, then record your answer in `GPT-CLAUDE-LOG.md`.

## 1. Science check of what the game teaches

Each claim below is what the game's Library, Help, About and hints say. "Supported" means the sources agreed. Nothing was changed except claim 6.

| # | Claim in the game | Finding | Sources |
|---|---|---|---|
| 1 | Corn kernel type: smooth (starchy) Su1 is dominant to wrinkled (sweet) su1; su1 kernels wrinkle as they dry because sugar isn't turned into starch. | Supported. *su1* encodes a starch-debranching enzyme (isoamylase); loss of it leaves more sugar and phytoglycogen. | James et al. 1995, *Plant Cell* 7(4):417; Dinges et al. 2001, *Plant Physiol* 125(3):1406; MaizeGDB "sugary1"; Holder et al. 1974, *Crop Sci* 14(5) (abstract only) |
| 2 | The kernels on an ear show the cross made on that ear (xenia), so the result appears at that harvest. | Supported. The kernel's endosperm comes from the pollination, so its type shows on the mother's ear. | Purdue (Nielsen), corn pollination notes; University of Delaware (Ernest 2008) sweet corn isolation notes |
| 3 | Corn is wind-pollinated; a controlled cross bags the ear shoot before silks appear and moves collected tassel pollen by hand. | Supported. | NMSU Guide H-223; University of Delaware (Ernest 2008) |
| 4 | Corn can be self-pollinated by hand on the same plant. | Supported. | NMSU H-223; Purdue (Nielsen) |
| 5 | Beans: the indeterminate habit (keeps growing) is dominant (*Fin*); determinate (stops in flowers) is recessive (*fin*). | Supported. | Kwak et al. 2012, *Ann Bot* 110(8):1573; Schoemaker et al. 2023, *Crop Sci* |
| 6 | Squash young-fruit shade: dark is dominant, decided by one gene. | **Needs nuance, wording applied.** In *Cucurbita pepo*, intense (dark) young fruit needs a dominant copy at both *L-1* and *L-2*, and other genes can shift the shade. The game fixes *L-1* as dark in every squash and lets *L-2* decide, which is a fair teaching simplification. The About text now says so (DECISIONS 89). | Paris 1989, *Cucurbit Genet Coop Rep* 12:72; Paris & Brown 2005, *HortScience* 40(6):1620; Cucurbit Genetics Cooperative gene list |
| 7 | Beans mostly pollinate themselves; a controlled cross is made at the bud stage, before the flower opens. | Supported. | Michigan State University bean crossing guide (PDF) |
| 8 | Squash has separate male and female flowers; taping a female bud shut, then hand-pollinating and re-taping, controls the father. | Supported. Optional realism tip from SDSU: growers also tape the chosen male flower the evening before. The game doesn't model that step; adding it would be a rules change, so it was left as a note. | Lerner 2005, Purdue; Native Seeds/SEARCH seed-saving guides (2014, 2017); South Dakota State University (Burrows 2019) |
| 9 | "Strong evidence" that a smooth plant has no hidden copy: 27 selfed offspring or 11 test-cross offspring, all dominant, keeps the chance of a hidden carrier under 1 in 2,000. | Supported by the arithmetic: (3/4)^27 ≈ 0.00042 and (1/2)^11 ≈ 0.00049, both under 0.0005; one fewer offspring would be over it. | Calculation |

**Terminology:** the game uses "smooth / wrinkled", "keeps growing / stops in flowers", "dark / light", "carrier", "hidden copy", "self-pollinate", "test cross" and "F1". These match the sources. The bean habit is never called climbing, running, pole or twining (DECISIONS 53).

## 2. Cultural and story review packet

None of this is in the garden edition. It stays in the full edition's source, marked "draft, review required", until the reviews below are done. No review has been done yet. Do not describe any of it as cleared.

**Story cards (3):**
1. **Teosinte:** Indigenous farmers in what is now southern Mexico developed corn from teosinte about 9,000 years ago. Facts were checked (`docs/STORY-RESEARCH.md`). It still needs review by people from the communities whose ancestors did this work, for framing and voice.
2. **Barbara McClintock:** moving genetic elements in corn, the 1983 Nobel Prize. Facts checked; it needs a final citation check.
3. **George Washington Carver:** crop rotation with peanuts and cowpeas at Tuskegee, the Jesup wagon. Facts checked from secondary sources; it needs a check against primary or institutional sources (NPS, Tuskegee) and review for how his story is told.

**Characters:**
- **Ellie Begay:** Begay is a Diné (Navajo) family name. The specification requires informed Diné review of Ellie's scenes before any public release. Her lines stay on seeds and genetics, with no cultural, ceremonial or biographical material, but the review is about the character as a whole, not only her lines.
- **Doña Lupe Navarro:** a Spanish honorific and name. Her lines also stay on seeds and genetics. Review for respectful representation is recommended before public release.

**Where the dialogue is:** 9 scenes with 32 lines (`site/js/ui/story.js`, `SCENES`), request answers and prediction reactions (same file), next-step hints and tutorial steps (`site/js/ui/story.js` and `site/js/ui/text.js`), and request quotes (`site/js/ui/text.js`, `REQUESTS_FULL`). The garden edition replaces the voiced hints and tutorial steps with the same words from "Garden notes".

## 3. Open questions for GPT

1. **Water all and mulch** (carried from Dec 5): "Water all" and the water counts still include mulch-covered plots that don't need water. Should Water all skip them (an engine change), or should the labels count them?
2. **Open-question hint** (carried from Dec 5): it suggests a corn test cross but doesn't say how to get both plants flowering on the same morning. One more sentence, or leave it for the player?
3. **Garden voice:** please read the "Garden notes" wording in garden mode (`npm run build:garden`, then serve `dist/garden-beta`). Is it clear and warm enough for younger players without the characters?
4. **Garden request titles:** "A hidden copy?" and "The lost label" (DECISIONS 88). Better names?

Seedkeepers REVIEW v2
This goes to GPT (Seedkeepers - Work)
