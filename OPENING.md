# Opening Seedkeepers v0.1.0 (test candidate)

The playable game is the `site/` folder. It is static HTML, CSS and JavaScript with no external dependencies.

## It must be served over http or https

Browsers won't run the game's modules or offline support from a file opened directly (`file://`). Any static host works.

**On your own computer** (Python 3 is already on most Macs and Linux machines):

```
cd site
python3 -m http.server 8000
```

Then open http://localhost:8000/ in Chrome, Edge or Safari.

**On a web host:** upload the *contents* of `site/` to any folder. The game runs at the site root or in a subfolder such as `games/seedkeepers/`, because every path is relative. Offline storage is scoped to that folder only. Offline play and the service worker need https (localhost is also allowed).

**iPhone or iPad:** open the hosted https address in Safari, then Share → Add to Home Screen. Play once while online so the game can store its files. Settings will then say "Available offline".

## First run

1. Choose **New profile**, pick a name and icon, then **Start the guide** or **Skip the guide**.
2. Progress saves automatically in this browser only. To keep a copy, use **Settings → Download save backup**. If downloads are unreliable on your device, use **Share backup** or **Copy Save Code** instead.
3. To bring progress back after browser data is cleared, or on another device: on the profiles screen, choose **Restore backup from file** (or **Paste a Save Code**).

## Test-candidate status

- This is not a public release. Story cards are review-required drafts. Ellie's scenes have not had the informed Diné review the specification requires before release.
- A PIN is a casual lock for shared devices, not encryption.

## For reviewers

- `npm test`: Node unit and integration tests (Node 18 or newer, no installs).
- `npm run test:browser`: real-browser checks. These need Playwright with Chromium installed.
- `npm run build`: regenerates `site/sw.js` (the offline file list and version hash). Run it after changing any site file.
