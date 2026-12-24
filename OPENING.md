# Opening Seedkeepers v0.1.13 (test candidate)

The playable game is the `site/` folder. It is static HTML, CSS and JavaScript with no external dependencies.

## It must be served over http or https

Browsers won't run the game's modules or offline support from a file opened directly (`file://`). Public hosting must enforce the response headers supplied in `site/_headers`. Hosting (Dec 11, 2026): Jason's rule since Dec 8 is never use Netlify; the planned host is GitHub Pages (games-beta repo, https://moonj74-glitch.github.io/games-beta/). GitHub Pages ignores `_headers` and can't send response headers, so before a public test someone must decide how to meet these header requirements there (for example a meta CSP for what it can cover, and accepting or otherwise handling frame-ancestors/X-Frame-Options). That decision is Jason's.

**On your own computer** (Python 3 is already on most Macs and Linux machines):

```
cd site
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://localhost:8000/ in Chrome, Edge or Safari.

**Hosting (formerly written for Netlify, which is no longer used):** publish the *contents* of `site/`. Before sharing a test build, verify the HTML response contains `Content-Security-Policy` with `frame-ancestors 'none'` and `X-Frame-Options: DENY`. Also verify the remaining `_headers` policies. A meta CSP cannot replace these response headers. The game runs at the site root or in a subfolder because every path is relative. Worker control is folder-scoped; saved profiles and cache access share the browser origin. Use a dedicated origin for the game. Offline play needs https (localhost is also allowed).

**iPhone or iPad:** open the hosted https address in Safari, then Share → Add to Home Screen. Play once while online so the game can store its files. Settings will then say "Available offline".

## Garden beta (for public testers)

`npm run build:garden` writes a second copy to `dist/garden-beta/`. It is the same game without Doña Lupe, Ellie, their scenes or the story cards, which still need review. Hints come from "Garden notes" instead. Public testers get it through GitHub Pages (Jason no longer uses Netlify): publish the contents of that folder. GitHub Pages ignores `_headers`, so the security headers listed there are not sent; that is acceptable for a beta with no accounts or server, but it should be fixed before a wider release. Use a different origin from the full edition: both keep saves under the same browser storage names, so two editions on one origin would share profiles. A backup made in one edition restores in the other.

## First run

1. Choose **New profile**, pick a name and icon, then **Start the guide** or **Skip the guide**.
2. Progress saves automatically in this browser only. To keep a copy, use **Settings → Download save backup**. If downloads are unreliable on your device, use **Share backup** or **Copy Save Code** instead.
3. To bring progress back after browser data is cleared, or on another device: on the profiles screen, choose **Restore backup from file** (or **Paste a Save Code**).

## Test-candidate status

- This is not a public release. Story cards are review-required drafts. Ellie's scenes have not had the informed Diné review the specification requires before release.
- A PIN is a casual lock for the usual game controls on a shared device, not encryption or strong security. Backups are editable plaintext: anyone holding a backup file or Save Code can read or edit it and remove its PIN prompt. Keep backups private. Export does not preserve authenticated PIN protection. Importing into an existing profile still requires that destination's own current PIN and retains its independent policy.

## For reviewers

- `npm test`: Node unit and integration tests (Node 18 or newer, no installs).
- `npm run test:browser`: real-browser checks. These need Playwright with Chromium installed.
- `npm run build:garden`: builds the garden beta into `dist/garden-beta/` (`--out` picks another folder).
- `npm run build`: regenerates `site/sw.js` (the offline file list and version hash). Run it after changing any site file.
