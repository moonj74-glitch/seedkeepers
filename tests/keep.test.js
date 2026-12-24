// Asking the browser to keep saved games (DECISIONS 92): the Storage API wrapper and the Settings line.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { storageKept, askToKeep, KEEP_TEXT } from '../site/js/save/keep.js';
import { installFakeDom, allWords } from './fake-dom.js';
import { Game } from './helpers.js';

const fakeNav = ({ kept = false, grant = false, throws = false } = {}) => {
  const calls = { persist: 0 };
  return { calls, storage: {
    persisted: async () => { if (throws) throw new Error('no'); return kept; },
    persist: async () => { calls.persist++; if (throws) throw new Error('no'); if (grant) kept = true; return grant; },
  } };
};

test('storageKept reports what the browser says, and never asks for anything', async () => {
  const nav = fakeNav({ kept: true });
  assert.equal(await storageKept(nav), 'yes');
  assert.equal(await storageKept(fakeNav()), 'no');
  assert.equal(nav.calls.persist, 0);
  for (const n of [undefined, null, {}, { storage: {} }]) assert.equal(await storageKept(n), 'unsupported');
  assert.equal(await storageKept(fakeNav({ throws: true })), 'unsupported');
});

test('askToKeep asks only when storage is not already kept, and reports the answer', async () => {
  const already = fakeNav({ kept: true });
  assert.equal(await askToKeep(already), 'yes');
  assert.equal(already.calls.persist, 0, 'no second request once kept');
  const grants = fakeNav({ grant: true });
  assert.equal(await askToKeep(grants), 'yes');
  assert.equal(grants.calls.persist, 1);
  assert.equal(await storageKept(grants), 'yes');
  const refuses = fakeNav();
  assert.equal(await askToKeep(refuses), 'no');
  assert.equal(await askToKeep(fakeNav({ throws: true })), 'no');
  assert.equal(await askToKeep({}), 'unsupported');
});

let views;
before(async () => { installFakeDom(); views = await import('../site/js/ui/views.js'); });

function ctxFor(state, mode, storageKept) {
  const noop = () => null;
  return new Proxy({ session: { mode, state }, ui: { storageKept }, reader: { say: noop } }, { get: (t, k) => (k in t ? t[k] : noop) });
}
function find(node, pred) {
  if (!node.tagName) return null;
  if (pred(node)) return node;
  for (const c of node.childNodes) { const r = find(c, pred); if (r) return r; }
  return null;
}
const keepButton = v => find(v, n => n.tagName === 'BUTTON' && n.getAttribute('data-key') === 'keep-storage');

test('Settings shows the browser\'s answer under Backups, with the ask button only when it may clear saves', () => {
  const s = Game.tutorialDone(5).s;
  for (const mode of ['persistent', 'readonly']) {
    const no = views.settingsView(ctxFor(s, mode, 'no'));
    assert.match(allWords(no), /may clear saved games on its own/);
    const b = keepButton(no);
    assert.ok(b, `ask button in ${mode} mode`);
    assert.equal(b.getAttribute('disabled'), null, 'asking changes no game state, so read-only tabs may ask too');
    assert.equal(b.textContent, 'Ask the browser to keep saves');
    const yes = views.settingsView(ctxFor(s, mode, 'yes'));
    assert.match(allWords(yes), /has agreed to keep your saved games/);
    assert.equal(keepButton(yes), null);
    const un = views.settingsView(ctxFor(s, mode, 'unsupported'));
    assert.match(allWords(un), /does not say whether it keeps/);
    assert.equal(keepButton(un), null);
  }
  // Before the browser answers, and in a game that isn't saving to this browser, nothing is said.
  assert.doesNotMatch(allWords(views.settingsView(ctxFor(s, 'persistent', 'unknown'))), /keep(s)? (your )?saved games/);
  assert.doesNotMatch(allWords(views.settingsView(ctxFor(s, 'unsaved', 'no'))), /may clear saved games/);
  for (const t of Object.values(KEEP_TEXT)) assert.doesNotMatch(t, /Lupe|Ellie/);
});
