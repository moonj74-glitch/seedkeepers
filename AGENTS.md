# Agents working on Seedkeepers

This repo is shared by two AI sides working for Jason Moon. GitHub is how they see each other's work.

| Side | Where it works | Role |
|---|---|---|
| Claude Code | this repo, branches `claude/seedkeepers-...` | most of the programming, tests, test reports |
| ChatGPT | conversation "Seedkeepers - Work" in the ChatGPT project "Video Games" | planning, review, reconciliation; reports to "123 - Master Games & Software - Rebuild" |

Rules for every agent:

1. `CLAUDE.md` is the source of truth for state, rules and scope. Read it first.
2. Read `GPT-CLAUDE-LOG.md` before you change anything, and add an entry when you finish: what you changed, what's next, and what you need from the other side or from Jason.
3. Don't overwrite or revert work you didn't make. If you disagree with a change, say so in the log.
4. Run `npm test` (and `npm run test:browser` where a browser is available) before you push, and report the real results.
5. No merges into `main`, no publishing, no new external services. Jason decides those.
6. Hold the SKv40 scope and the release holds listed in `CLAUDE.md`.
