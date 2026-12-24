# Seedkeepers (unreleased test candidate)

An offline plant-genetics garden game: corn, beans and squash, built to the SKv40 specification.

## Status

- **Phase 1 (done):** the simulation core in `site/js/core/`, with automated tests in `tests/`.
- **Phase 2 (done):** save format, Save Codes, Seed Codes, PIN, profiles, recovery and tab locking (`site/js/save/`, `site/js/runtime/`).
- **Phase 3 (done):** the playable interface, original art, synthesized audio, accessibility, backups and restore, offline caching, deferred updates and packaging (`site/index.html`, `site/js/ui/`, `site/sw.js`).

- **v0.1.1:** redrawn art, a dark theme, a Help page, a next-step card, one-tap corn self-pollination, shelf sorting and paging, a crash safety net, and fuzz, monkey and contrast tests. Rules and save format are unchanged.
- **v0.1.2:** story scenes with Doña Lupe and Ellie at key moments (replayable from the Library), six expressions per character, an illustrated seed-library scene that changes with progress, and a story-card fact check (`docs/STORY-RESEARCH.md`). Rules and save format are unchanged.
- **v0.1.3:** character hints on the garden page, request quotes, seed icons, harvest close-ups, Library diagrams, story-card illustrations, and a sunrise on Next morning.
- **v0.1.4:** spec correction. The indeterminate bean is no longer drawn or described as climbing (see DECISIONS item 53). Replaces v0.1.3.
- **v0.1.5:** story-card wording revised after an independent Perplexity fact check (see `docs/STORY-RESEARCH.md`). Cards remain drafts that need review.
- **v0.1.6:** the learning loop. The guide names both parents, asks for a prediction (never required) and explains each guided result; every later corn harvest lists the new seeds with one next idea; a Next experiment card walks through Ellie's bet. Also a phone tab bar, garden-first layout and reveal wording fixes. Merges `feature/first-cross-clarity` and adapts one change from `claude/seedkeepers-corn-next-step`. Rules and save format are unchanged.
- **v0.1.7 (in progress on branch `claude/seedkeepers-v0.1.7`):** living art (soft light; plants sway, characters blink and breathe, clouds drift; all off under reduced motion), seedlings redrawn, Punnett boxes show looks, family tree as cards, watering drops, confetti for finished requests, press feedback, calmer notices, and focus kept in the plot panel. Rules and save format are unchanged.
- **v0.1.8 (in progress on branch `claude/seedkeepers-v0.1.8`):** illustrated step-by-step crossing guides on the Help page; a shorter seed shelf on phones (rarer actions behind More, star favorite); an even phone toolbar; bean and squash harvests draw their seeds; the squash harvest picture matches the mother. Rules and save format are unchanged.
- **v0.1.9 (in progress on branch `claude/seedkeepers-v0.1.9`):** a fix for reloading opening the game read-only on Windows; a title scene with Doña Lupe and Ellie; a welcome-back notice; a reveal when beans and squash first show their own trait; an "open question" hint from Ellie; honest wording for bean and squash predictions; Library progress counts; request answers say how many more clean offspring would make strong evidence; plot tiles name traits in words, harvesting is the main button when plants are ripe, and clearer cross and Library hints. After all five requests, an optional "Try another question" card lets the player test any trait question with the usual tools and compare results; sharing a backup falls back to download or copy. Rules and save format are unchanged.

- **v0.1.10 (in progress on branch `claude/seedkeepers-dec5`):** a test that acts on every next-step hint across full playthroughs; a fix for the hint that pointed at a harvest a full shelf would refuse; `CLAUDE.md`, `AGENTS.md` and `GPT-CLAUDE-LOG.md` for the shared Claude and GPT workflow. Rules and save format are unchanged.
- **v0.1.11 (in progress on branch `claude/seedkeepers-beta-dec8`):** a garden edition for public beta testing (`npm run build:garden`), with no characters, scenes or story cards and a neutral "Garden notes" voice; clearer squash shade wording after a science check; no zoom on phone text fields; garden edition tests. Rules and save format are unchanged.
- **v0.1.13 (branch `claude/20261224-seedkeepers-one-version`):** one version again: v0.1.12, the older-save tests, and the PC line's clearer hints, full-shelf choice and Try another question.
- **v0.1.12 (in progress on branch `claude/seedkeepers-dec10`):** Settings asks the browser to keep saved games, on the player's press, and says what it answered; an accessibility and touch-size sweep of every page in both editions; backups written by v0.1.0 kept as test fixtures that must keep restoring. Rules and save format are unchanged.

See `OPENING.md` to run it, and `docs/TEST-REPORT.md` for what has and hasn't been tested.

## Layout

- `site/js/core/rng.js`: xorshift32-v1 and unbiased bounded draws.
- `site/js/core/model.js`: constants, inheritance, odds, knowledge and strong-evidence math.
- `site/js/core/state.js`: new-game state, following the SKv40 save field set.
- `site/js/core/engine.js`: every action, morning resolution, pollination, harvest, knowledge, requests, Library, tutorial and history retention.
- `tests/`: Node built-in test runner. `helpers.js` includes an invariant checker.
- `site/js/save/`: SHA-256, canonical JSON, schema and packing, validation, Save Codes, Seed Codes, PIN and local storage.
- `site/js/runtime/session.js`: revisions, gesture tokens, verified saves, Web Locks, takeover, PIN gates and import flow.
- `site/js/ui/`: interface (app shell, views, text, art, audio, DOM helpers).
- `scripts/`: `build.mjs` regenerates `site/sw.js` from `sw-template.js`; `--icons` re-renders the PNG icons.
- `tests/browser/`: real-browser checks (Chromium through Playwright): `npm run test:browser`.
- `docs/DECISIONS.md`: choices made where the spec left room.

## Running the tests

Requires Node 18 or newer. No dependencies.

```
npm test
```
