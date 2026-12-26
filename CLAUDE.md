# Seedkeepers: notes for Claude Code (source of truth for this repo)

Seedkeepers is an offline plant-genetics garden game (corn, beans, squash) for the browser, built to the SKv40 specification. Static HTML, CSS and JavaScript in `site/`; no dependencies. Owner: Jason Moon. Repo: moonj74-glitch/seedkeepers (private).

## Current state (2026-12-11)

- **Newest work: branch `claude/20261226-seedkeepers-facts` (v0.1.15, Dec 26; Claude, Opus 5.6): two wordings from the fact check (DECISIONS 99), on v0.1.14.**
- **Before it: branch `claude/20261226-seedkeepers-code-check` (v0.1.14, Dec 26; Claude, Opus 5.6): repairs from the code check (DECISIONS 96 to 98), on v0.1.13. Not merged, not published.**
- Before it: branch `claude/20261224-seedkeepers-one-version` (v0.1.13, Dec 24; Claude, Opus 5.6), one version again (DECISIONS 95). It holds everything below plus the PC line `claude/seedkeepers-dec5-pc` (PC 86 to PC 97) and the older-save tests and PIN rollback (`claude-duet/20261223-seed-old-saves`). Build on it, not on the older lines. Not merged, not published.
- Before it: branch `claude/seedkeepers-dec10` (v0.1.12, Dec 11), built on `claude/seedkeepers-beta-dec8` (v0.1.11), built on `claude/seedkeepers-dec5` (v0.1.10).
- v0.1.12 added: asking the browser to keep saved games (Settings, Backups; DECISIONS 92), an accessibility and touch-size sweep test (93), and v0.1.0 backup fixtures that must keep restoring and replaying (94). If `tests/old-backups.test.js` fails, a rule or the save layout changed, which needs Jason's decision.
- Two editions from one source: `site/` is the full test candidate; `npm run build:garden` makes the garden beta in `dist/garden-beta/` (no characters, scenes or story cards; see DECISIONS 87). Keep both working: any new player-facing text that names a character needs a garden version, and `tests/edition.test.js` will fail if one leaks.
- `main` is still at v0.1.5 (pull request 5). The branches v0.1.6 to v0.1.12 each build on the one before and are unmerged. Merging is Jason's call.
- Phases 1 to 3 of SKv40 are done: simulation core, saves and codes, the full playable interface. See `README.md` for what each version added and `docs/DECISIONS.md` (items 1 to 94) for every choice where the spec left room.
- Tests: `npm test` (Node, 190 tests). Browser suites: `npm run test:browser` (needs Playwright with Chromium; last full run 35/35 and 5/5 on Windows, 2026-11-21).

## Rules found in this repo (keep them)

1. **Scope is held by SKv40.** No new crops, traits, characters, decorations or levels. Improvements are art, interface, help, robustness and tests. See DECISIONS 36.
2. **Rules and save format don't change** without an explicit decision from Jason. Old backups must still restore.
3. **Hidden truth stays hidden.** Interface text and art may read only what the player can see (looks, knowledge, attempts, Library pages), never hidden genotypes or actual fathers. A test enforces this.
4. **Bean habit is never called climbing, running, pole or twining** (SKv40, DECISIONS 53). A test enforces this.
5. **Characters stay on seeds, genetics and the garden.** No cultural, ceremonial or biographical material for Doña Lupe or Ellie. A test enforces this.
6. **Release holds:** story cards and scene dialogue are drafts marked "review required"; Ellie's scenes need informed Diné review before any public release; nothing is published and no external service is used.
7. After changing any file in `site/`, run `npm run build` so `site/sw.js` gets the new file list and version hash.
8. Record each choice in `docs/DECISIONS.md` and each test run in `docs/TEST-REPORT.md`. Keep test categories honest: say what ran where, and what wasn't tested.
9. Don't merge into `main`, don't publish, don't deploy. Push work branches named `claude/seedkeepers-...`.

## Working with GPT

The paired ChatGPT conversation is "Seedkeepers - Work" in Jason's ChatGPT project "Video Games", overseen by "123 - Master Games & Software - Rebuild". See `AGENTS.md`. Both sides record changes in `GPT-CLAUDE-LOG.md`. Before editing, pull and read the log; don't overwrite work you didn't make.

## Plan (what's left)

Everything SKv40 asks the code to do is built. What remains needs people or real devices:
- real iPhone/iPad Safari and Home Screen install, Android, Windows hardware, WebKit and Firefox engines;
- screen readers (VoiceOver, TalkBack, NVDA), sound and read-aloud voice;
- playtesting with a new player (a cross, one result understood, a second experiment chosen, in about ten minutes);
- review of story cards and dialogue, and informed Diné review of Ellie's scenes;
- Jason's decisions in `GPT-CLAUDE-LOG.md` under "Needs Jason".
