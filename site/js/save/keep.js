// Asking the browser to keep this site's storage (the Storage API's persist()). Without it, a browser
// may clear saved games on its own: when the device runs low on space, or, in Safari, when a site
// opened in a tab goes unused for a while. The browser decides; the game only asks, and only when the
// player presses the button (Firefox shows its own prompt). Nothing here reads or changes a save.
// Each function takes the navigator object so tests can pass a stand-in. Results: 'yes', 'no' or
// 'unsupported'.

export async function storageKept(nav) {
  try {
    if (!nav || !nav.storage || typeof nav.storage.persisted !== 'function') return 'unsupported';
    return (await nav.storage.persisted()) ? 'yes' : 'no';
  } catch { return 'unsupported'; }
}

export async function askToKeep(nav) {
  try {
    if (!nav || !nav.storage || typeof nav.storage.persist !== 'function') return 'unsupported';
    if (typeof nav.storage.persisted === 'function' && await nav.storage.persisted()) return 'yes';
    return (await nav.storage.persist()) ? 'yes' : 'no';
  } catch { return 'no'; }
}

export const KEEP_TEXT = {
  yes: 'This browser has agreed to keep your saved games unless you clear its data yourself. A backup is still the safest copy.',
  no: 'This browser may clear saved games on its own, for example when the device runs low on space or the game goes unused for a few weeks. You can ask it to keep them, and keep a backup either way.',
  unsupported: 'This browser does not say whether it keeps saved games. Keep a backup to be safe.',
  askedNo: 'The browser did not agree this time; it decides for itself. Installing the game or adding it to your Home Screen can help. Keep a backup either way.',
  askedYes: 'Done: this browser will keep your saved games unless you clear its data yourself.',
};
