// Runtime session (SKv40 sections 10-12): revisions, gesture tokens, verified saves, tab
// ownership through Web Locks, PIN gates, Save Code import and Seed Codes.
import { applyAction } from '../core/engine.js';
import { newState, hex32 } from '../core/state.js';
import { encodeSave, decodeSave } from '../save/savecode.js';
import { decodeSeed, seedCodeForLot } from '../save/seedcode.js';
import { createPinSecurity, checkPin, isPinShape } from '../save/pin.js';
import { validateState } from '../save/validate.js';
import { readSecurityPolicy, writeSecurityPolicy, sameSecurity, POLICY_ERROR } from '../save/security-policy.js';
import {
  writeCurrent, reconcileWrite, writeSession, inspectProfile, recoverFrom, createProfile, listProfiles, registerProfile, slotKey, readSlotAt,
} from '../save/storage.js';

export const MESSAGES = {
  notSaving: "Progress isn't being saved in this browser. You can keep playing and export a backup.",
  originalPin: 'Enter the PIN recorded in this backup.',
  backupPrivacy: 'Backups are not encrypted. Anyone with a backup file or Save Code can read or edit it and remove its PIN prompt. Keep backups private.',
  forgotPin: 'The usual game controls need the recorded PIN. You can start a new profile if you forget it. A PIN is only a casual lock: it does not protect exported files from someone who can read or edit them.',
  readOnly: 'This profile is open in another tab. This tab is read-only.',
  saveFailed: "Your latest progress couldn't be saved here. It's safe in this tab for now. Export a backup to keep it.",
  blocked: 'Saving has stopped to protect your progress. Export a backup to keep it.',
  wrongPin: "That PIN doesn't match.",
};

const MAX = Number.MAX_SAFE_INTEGER;
const bump = n => { if (n >= MAX) throw new Error('runtime counter overflow'); return n + 1; };

export class GameSession {
  constructor({ storage = null, locks = null, channels = null, now = () => Date.now(), randomBytes, cryptoImpl, setTimer, clearTimer, debounceMs = 800, reloadGraceMs = 3000 } = {}) {
    Object.assign(this, { storage, locks, channels, now, randomBytes, cryptoImpl, debounceMs, reloadGraceMs });
    this.setTimer = setTimer || ((f, ms) => setTimeout(f, ms));
    this.clearTimer = clearTimer || (t => clearTimeout(t));
    this.mode = 'none';           // none | persistent | readonly | unsaved
    this.profileId = null;
    this.state = null;
    this.stateRevision = 0;       // successful RAM replacements
    this.activation = 0;          // profile activation / import / reset
    this.viewGeneration = 0;      // UI replacement
    this.localRevision = null;    // destination's verified durable revision
    this.dirty = false;
    this.writeStatus = 'idle';    // idle | failed | uncertain | blocked
    this.pending = null;
    this.lastAck = null;
    this.locked = false;          // PIN gate
    this.notice = null;
    this._lock = null;
    this._channel = null;
    this._timer = null;
    this._usedNonces = new Set();
    this._listeners = new Set();
    this._authorityEpoch = 0;
    this._policyText = null;
    this.securityBlocked = false;
  }

  onChange(f) { this._listeners.add(f); return () => this._listeners.delete(f); }
  _emit(kind) { for (const f of this._listeners) f(kind, this); }

  // ------------------------------------------------------------ capabilities

  storageWorks(probe = null) {
    if (!this.storage) return false;
    try {
      const k = 'seedkeepers:probe';
      this.storage.setItem(k, '1');
      const ok = this.storage.getItem(k) === '1';
      this.storage.removeItem(k);
      return ok;
    } catch (error) {
      if (probe && error?.name === 'QuotaExceededError') probe.full = true;
      return false;
    }
  }
  canPersist() { return !!this.locks && this.storageWorks(); }

  // Exclusive lock per profile. With waitMs, waits that long for another tab to release it.
  async _acquire(id, waitMs = 0) {
    if (!this.locks) return null;
    return new Promise(resolve => {
      let settled = false, held = null, timer = null;
      const finish = v => { if (settled) return false; settled = true; if (timer) this.clearTimer(timer); resolve(v); return true; };
      // When the wait runs out, withdraw the queued request, so it can't sit ahead of a later one from this tab.
      const abort = waitMs && typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (waitMs) timer = this.setTimer(() => { if (finish(null) && abort) abort.abort(); }, waitMs);
      const opts = { mode: 'exclusive', ifAvailable: !waitMs };
      if (abort) opts.signal = abort.signal;
      const p = this.locks.request(`seedkeepers:${id}`, opts, lock => {
        if (!lock) { finish(null); return undefined; }
        return new Promise(release => {
          held = { release, idName: id };
          if (!finish(held)) release(); // timed out meanwhile: give it straight back
        });
      });
      const ended = () => { finish(null); if (held && this._lock === held) this._onLockLost(); };
      Promise.resolve(p).then(ended, ended);
    });
  }

  _onLockLost() {
    if (!this._lock) return;
    this._lock = null;
    if (this.mode === 'persistent') { this.mode = 'readonly'; this.notice = this.dirty ? MESSAGES.saveFailed : MESSAGES.readOnly; this._emit('authority'); }
  }

  _releaseLock() {
    const l = this._lock;
    this._lock = null;
    if (l) l.release();
    if (this._channel) { this._channel.close(); this._channel = null; }
  }

  // ------------------------------------------------------------ activation

  _activate(state, { mode, profileId, localRevision }) {
    const [rev, act, view] = [bump(this.stateRevision), bump(this.activation), bump(this.viewGeneration)];
    this.state = state;
    this.stateRevision = rev;
    this.activation = act;
    this.viewGeneration = view;
    this.mode = mode;
    this.profileId = profileId;
    this.localRevision = localRevision;
    this.dirty = false;
    this.writeStatus = 'idle';
    this.pending = null;
    this.locked = state.security.kind === 'pin';
    this.securityBlocked = false;
    this._policyText = profileId ? readSecurityPolicy(this.storage, profileId).text : null;
    this._usedNonces.clear();
    this.openingWarning = null;
    this.rotationWarning = null;
    this.notice = mode === 'unsaved' ? MESSAGES.notSaving : mode === 'readonly' ? MESSAGES.readOnly : null;
    this._emit('activated');
  }

  _canSwitch() {
    if (this.writeStatus === 'uncertain') this.reconcile();
    if (this.writeStatus === 'uncertain') return { ok: false, error: 'A save is still being checked. Try again in a moment.' };
    return { ok: true };
  }

  // The newest progress may exist only in this tab, because saving it failed. Never let go of it here.
  _keepWork() {
    if (!this.state) return { ok: true };
    if (this.mode === 'persistent') this.flush();
    if (this.dirty) return { ok: false, code: 'unsaved-work', error: MESSAGES.saveFailed, canExport: true };
    return { ok: true };
  }

  _context() {
    return { profileId: this.profileId, activation: this.activation, viewGeneration: this.viewGeneration,
      stateRevision: this.stateRevision, mode: this.mode, locked: this.locked,
      security: this.state?.security, lock: this._lock, epoch: this._authorityEpoch };
  }
  _contextFresh(c) {
    const now = this._context();
    return Object.keys(c).every(k => c[k] === now[k]);
  }
  _staleAuthority() { return { ok: false, code: 'stale', error: 'This profile changed while the request was pending. Try again.' }; }

  list() { return this.storage ? listProfiles(this.storage) : { indexStatus: 'unavailable', profiles: [] }; }

  // Cheap durable policy check at every sensitive entry, also used on visibility,
  // storage and channel events. No event delivery is required for export safety.
  refreshSecurity({ notify = true } = {}) {
    if (!this.state || !this.profileId) return true;
    const p = readSecurityPolicy(this.storage, this.profileId);
    if (p.status !== 'ok') {
      const changed = !this.securityBlocked;
      this.securityBlocked = true; this.locked = true; this.notice = POLICY_ERROR;
      if (changed) { this._authorityEpoch = bump(this._authorityEpoch); if (notify) this._emit('authority'); }
      return false;
    }
    if (this.securityBlocked || p.text !== this._policyText || !sameSecurity(p.security, this.state.security)) {
      const policyChanged = p.text !== this._policyText || !sameSecurity(p.security, this.state.security);
      this.state = { ...this.state, security: p.security };
      this._policyText = p.text;
      if (policyChanged) { this.activation = bump(this.activation); this.stateRevision = bump(this.stateRevision); }
      this._authorityEpoch = bump(this._authorityEpoch);
      this._usedNonces.clear();
      this.locked = p.security.kind === 'pin';
      this.securityBlocked = false;
      if (this.notice === POLICY_ERROR) this.notice = this.mode === 'readonly' ? MESSAGES.readOnly : null;
      if (notify) this._emit('authority');
    }
    return !this.securityBlocked;
  }

  async openProfile(id) {
    const can = this._canSwitch();
    if (!can.ok) return can;
    this._authorityEpoch = bump(this._authorityEpoch);
    if (this.dirty || this.profileId !== id) { const kept = this._keepWork(); if (!kept.ok) return kept; }
    const info = inspectProfile(this.storage, id);
    if (info.current.status === 'unavailable') return { ok: false, code: 'unavailable', error: 'Storage is not available.' };
    if (info.current.status === 'unknown') return { ok: false, code: 'unknown-format', error: 'A newer version of Seedkeepers saved this profile. It was left untouched.' };
    if (info.current.status !== 'ok') {
      const p = readSecurityPolicy(this.storage, id);
      if (p.status !== 'ok') return { ok: false, error: POLICY_ERROR };
      return { ok: false, code: 'needs-recovery', error: "This profile's latest save can't be read.", options: info.options, status: info.current.status, protected: p.security.kind === 'pin' };
    }
    let lock = this._lock && this._lock.idName === id ? this._lock : null;
    if (!lock && this.locks) {
      const probe = {};
      if (!this.storageWorks(probe)) {
        // Existing progress is readable even when a one-character write fails.
        if (probe.full) return this._adopt(id, null, info, true);
        return { ok: false, error: MESSAGES.notSaving };
      }
      const context = this._context();
      lock = await this._acquire(id);
      // A reloaded page, or a tab closed just before, can keep the lock for over a second
      // (measured about 1.3 s in Chromium on Windows). Wait briefly before opening read-only.
      if (!lock && this.reloadGraceMs && this._contextFresh(context)) lock = await this._acquire(id, this.reloadGraceMs);
      if (!this._contextFresh(context)) { if (lock) lock.release(); return this._staleAuthority(); }
    }
    return this._adopt(id, lock, info);
  }

  _adopt(id, lock, info, unsaved = false) {
    try {
      return this._openVerified(id, lock, info, unsaved);
    } finally {
      if (lock && this._lock !== lock) lock.release();
    }
  }

  _openVerified(id, lock, info, unsaved = false) {
    // re-read after acquiring authority, in case another tab saved meanwhile
    const fresh = lock ? inspectProfile(this.storage, id).current : info.current;
    if (fresh.status !== 'ok') {
      if (fresh.status === 'unavailable') return { ok: false, code: 'unavailable', error: 'Storage is not available.' };
      if (fresh.status === 'unknown') return { ok: false, code: 'unknown-format', error: 'A newer version of Seedkeepers saved this profile. It was left untouched.' };
      return { ok: false, code: 'needs-recovery', error: "This profile's latest save can't be read.", options: info?.options };
    }
    const mode = lock ? 'persistent' : this.locks && !unsaved ? 'readonly' : 'unsaved';
    let policy = readSecurityPolicy(this.storage, id);
    // Upgrade only a readable pre-policy current save under its exclusive lock.
    // A marked save or recovery path must never infer policy from old progress.
    if (policy.status === 'missing' && !fresh.slot.policyRequired && lock) {
      const p = writeSecurityPolicy(this.storage, id, fresh.state.security, { initialize: true });
      if (p.ok) policy = p;
    }
    if (policy.status !== 'ok') return { ok: false, error: POLICY_ERROR };
    const opening = mode === 'persistent' ? writeSession(this.storage, id, fresh.text) : null;
    if (this._lock !== lock) this._releaseLock();
    this._lock = lock;
    this._activate({ ...fresh.state, security: policy.security }, { mode, profileId: id, localRevision: fresh.slot.localRevision });
    if (opening && !opening.ok) this.notice = this.openingWarning = opening.error;
    this._listenTabs(id);
    if (lock && !fresh.slot.policyRequired) { this.dirty = true; this.flush(); }
    return { ok: true, mode, needsPin: this.locked };
  }

  async recover(id, source, pin) {
    const can = this._canSwitch();
    if (!can.ok) return can;
    if (!this.canPersist()) return { ok: false, error: MESSAGES.notSaving };
    this._authorityEpoch = bump(this._authorityEpoch);
    const kept = this._keepWork();
    if (!kept.ok) return kept;
    const context = this._context();
    const lock = this._lock?.idName === id ? this._lock : await this._acquire(id);
    const release = () => { if (lock && lock !== this._lock) lock.release(); };
    if (!this._contextFresh(context)) { release(); return this._staleAuthority(); }
    if (!lock) return { ok: false, error: MESSAGES.readOnly };
    const policy = readSecurityPolicy(this.storage, id);
    if (policy.status !== 'ok') { release(); return { ok: false, error: POLICY_ERROR }; }
    if (policy.security.kind === 'pin') {
      let matches = false;
      try { matches = await checkPin(policy.security, pin, this.cryptoImpl); }
      catch (e) { release(); return { ok: false, error: e.message }; }
      if (!this._contextFresh(context) || readSecurityPolicy(this.storage, id).text !== policy.text) { release(); return this._staleAuthority(); }
      if (!matches) { release(); return { ok: false, error: MESSAGES.wrongPin }; }
    }
    const r = recoverFrom(this.storage, id, source, { now: this.now(), authorizedPolicy: policy.text });
    if (r.status !== 'verified') { release(); return { ok: false, error: r.error || 'Recovery did not finish.' }; }
    return this._adopt(id, lock);
  }

  async _withIndex(fn) {
    if (!this.locks) return { ok: false, error: MESSAGES.notSaving };
    return this.locks.request('seedkeepers:profiles', { mode: 'exclusive' }, async () => {
      const result = fn();
      // Other renderers may still see their cached localStorage at lock handoff.
      // Keep the queue closed for a propagation window, not a durability guarantee.
      if (typeof window !== 'undefined') await new Promise(done => setTimeout(done, 30));
      return result;
    });
  }

  registerFound(id) { return this._withIndex(() => registerProfile(this.storage, id)); }

  async newProfile({ labelPreset = 1, iconPreset = 1 } = {}) {
    const can = this._canSwitch();
    if (!can.ok) return can;
    const state = newState({ randomBytes: this.randomBytes });
    state.profile.labelPreset = labelPreset;
    state.profile.iconPreset = iconPreset;
    return this._createFrom(state);
  }

  async _createFrom(state, requireSave = false) {
    this._authorityEpoch = bump(this._authorityEpoch);
    const kept = this._keepWork();
    if (!kept.ok) return kept;
    if (!this.canPersist()) {
      if (requireSave) return { ok: false, code: 'no-authority', error: MESSAGES.notSaving };
      this._releaseLock();
      this._activate(state, { mode: 'unsaved', profileId: null, localRevision: null });
      return { ok: true, mode: 'unsaved', notice: MESSAGES.notSaving };
    }
    const id = hex32(this.randomBytes);
    const context = this._context();
    const lock = await this._acquire(id);
    if (!this._contextFresh(context)) { if (lock) lock.release(); return this._staleAuthority(); }
    if (!lock) return { ok: false, error: 'Could not reserve the new profile.' };
    try {
      return await this._withIndex(() => {
        if (!this._contextFresh(context)) return this._staleAuthority();
        const r = createProfile(this.storage, state, { id, now: this.now() });
        if (r.status !== 'verified') return { ok: false, code: r.status, error: r.error, id: r.id };
        return this._openVerified(id, lock);
      });
    } finally {
      if (this._lock !== lock) lock.release();
    }
  }

  // ------------------------------------------------------------ PIN gate

  async unlock(pin) {
    if (!this.refreshSecurity()) return { ok: false, error: POLICY_ERROR };
    if (!this.locked) return { ok: true };
    const context = this._context();
    try {
      const matches = await checkPin(context.security, pin, this.cryptoImpl);
      this.refreshSecurity();
      if (!this._contextFresh(context)) return this._staleAuthority();
      if (!matches) return { ok: false, error: MESSAGES.wrongPin };
    } catch (e) { return { ok: false, error: e.message }; }
    this.locked = false;
    this._emit('unlocked');
    return { ok: true };
  }

  // ------------------------------------------------------------ gestures

  gesture() {
    this.refreshSecurity();
    return {
      nonce: hex32(this.randomBytes), profileId: this.profileId, activation: this.activation,
      viewGeneration: this.viewGeneration, expectedRevision: this.stateRevision,
    };
  }

  _checkToken(t) {
    if (!this.refreshSecurity()) return POLICY_ERROR;
    if (this.pending?.importState) {
      this.reconcile();
      return this.pending?.importState ? 'A save is still being checked. Try again in a moment.' : 'That action is out of date.';
    }
    if (!this.state) return 'No game is open.';
    if (this.locked) return 'Enter the PIN first.';
    if (this.mode === 'readonly') return MESSAGES.readOnly;
    if (!t || t.profileId !== this.profileId || t.activation !== this.activation || t.viewGeneration !== this.viewGeneration
      || t.expectedRevision !== this.stateRevision || this._usedNonces.has(t.nonce)) return 'That action is out of date.';
    return null;
  }

  dispatch(token, action) {
    const stale = this._checkToken(token);
    if (stale) return { ok: false, code: 'stale', error: stale };
    if (this.stateRevision >= MAX) return { ok: false, code: 'overflow', error: 'A counter would overflow; nothing was changed.' };
    // A refused action changes nothing, so its token stays usable (e.g. a dialog retry).
    // Success advances the revision, which retires every older token.
    const r = applyAction(this.state, action);
    if (!r.ok) return r;
    this._usedNonces.add(token.nonce);
    this._replace(r.state);
    return r;
  }

  _replace(state) {
    const next = bump(this.stateRevision);
    this.state = state;
    this.stateRevision = next;
    this._usedNonces.clear();
    this.dirty = true;
    this._scheduleSave();
    this._emit('state');
  }

  newView() { this.viewGeneration = bump(this.viewGeneration); return this.viewGeneration; }

  // ------------------------------------------------------------ saving

  _scheduleSave() {
    if (this.mode !== 'persistent') return;
    if (this._timer) this.clearTimer(this._timer);
    this._timer = this.setTimer(() => { this._timer = null; this.save(); }, this.debounceMs);
  }

  flush() {
    if (this._timer) { this.clearTimer(this._timer); this._timer = null; }
    return this.save();
  }

  save() {
    if (this.mode !== 'persistent' || !this._lock) return { status: 'not-saving' };
    if (this.writeStatus === 'uncertain') { this.reconcile(); if (this.writeStatus === 'uncertain') return { status: 'uncertain' }; }
    if (!this.refreshSecurity()) return { status: 'blocked', error: POLICY_ERROR };
    if (this.writeStatus === 'blocked') return { status: 'blocked' };
    if (!this.dirty) return { status: 'clean' };
    const snapshot = { state: this.state, stateRevision: this.stateRevision, activation: this.activation, profileId: this.profileId };
    const res = writeCurrent(this.storage, snapshot.profileId, snapshot.state, { now: this.now(), expectedLocalRevision: this.localRevision });
    this.applyWriteResult(snapshot, res);
    return res;
  }

  _copyStatus({ rotated, rotateError }) {
    if (rotated) this.rotationWarning = null;
    if (rotateError) this.rotationWarning = rotateError;
    if (this.mode === 'persistent') this.notice = this.rotationWarning || this.openingWarning || null;
  }

  _finishReplacement(state, result) {
    // Replacing this game does not replace its opening snapshot.
    const { openingWarning, rotationWarning, profileId } = this;
    this._activate(state, { mode: this._lock ? 'persistent' : 'readonly', profileId, localRevision: result.localRevision });
    this.openingWarning = openingWarning;
    this.rotationWarning = rotationWarning;
    this._copyStatus(result);
    this.locked = false;
  }

  // Applies a write outcome; callbacks from older activations or profiles are ignored.
  applyWriteResult(snapshot, res) {
    if (snapshot.activation !== this.activation || snapshot.profileId !== this.profileId) return false;
    if (res.status === 'verified') {
      this.localRevision = res.localRevision;
      this.lastAck = { profileId: snapshot.profileId, activation: snapshot.activation, stateRevision: snapshot.stateRevision, localRevision: res.localRevision, digest: res.digest };
      if (snapshot.stateRevision === this.stateRevision) this.dirty = false;
      this.writeStatus = 'idle';
      this.pending = null;
      this._copyStatus(res);
    } else if (res.status === 'uncertain') {
      this.writeStatus = 'uncertain';
      this.pending = { ...res, snapshot };
      this.notice = MESSAGES.saveFailed;
    } else if (res.status === 'failed' || res.status === 'invalid') {
      this.writeStatus = 'failed';
      this.notice = MESSAGES.saveFailed;
    } else if (res.status === 'conflict' || res.status === 'blocked') {
      this.writeStatus = 'blocked';
      this.notice = MESSAGES.blocked;
    }
    this._emit('save');
    return true;
  }

  reconcile() {
    if (this.writeStatus !== 'uncertain' || !this.pending) return { status: 'none' };
    const { snapshot, rotated, rotateError } = this.pending;
    const r = reconcileWrite(this.storage, snapshot.profileId, this.pending);
    const importState = this.pending.importState;
    if (r.status === 'verified' && importState && snapshot.activation === this.activation) {
      // the import did land: RAM must match what storage now holds
      this._finishReplacement(importState, { ...r, rotated, rotateError });
      this._emit('restored');
      return r;
    }
    if (r.status === 'verified') { this.writeStatus = 'idle'; this.applyWriteResult(snapshot, { ...r, rotated, rotateError }); }
    else if (r.status === 'pending') return r;
    else if (r.status === 'not-written') {
      this.writeStatus = 'idle';
      this.pending = null;
      if (importState) this._copyStatus({ rotated, rotateError });
    }
    else { this.writeStatus = 'blocked'; this.pending = null; this.notice = MESSAGES.blocked; }
    this._emit('save');
    return r;
  }

  pageHide() { return this.flush(); }

  // ------------------------------------------------------------ tabs

  _listenTabs(id) {
    if (!this.channels) return;
    if (this._channel) this._channel.close();
    const ch = this.channels(`seedkeepers:${id}:tabs`);
    this._channel = ch;
    ch.onmessage = ev => {
      const m = ev.data || {};
      if (m.type === 'security-changed' && this.profileId === id) { this.refreshSecurity(); return; }
      if (m.type !== 'takeover-request' || this.mode !== 'persistent' || this.profileId !== id) return;
      const r = this.flush();
      const clean = !this.dirty && (this.writeStatus === 'idle') && (r.status === 'verified' || r.status === 'clean');
      if (!clean) { ch.postMessage({ type: 'takeover-refused', nonce: m.nonce }); return; }
      this.mode = 'readonly';
      this.notice = MESSAGES.readOnly;
      const l = this._lock;
      this._lock = null;
      ch.postMessage({ type: 'takeover-released', nonce: m.nonce });
      if (l) l.release();
      this._emit('authority');
    };
  }

  // Secondary tab: ask the owner to save and release, then acquire and reload from storage.
  async requestTakeover({ timeoutMs = 3000 } = {}) {
    if (this.dirty) return { ok: false, error: MESSAGES.saveFailed, canExport: true };
    if (this.mode !== 'readonly' || !this.profileId) return { ok: false, error: 'This tab is not waiting for control.' };
    this._authorityEpoch = bump(this._authorityEpoch);
    const context = this._context();
    const id = this.profileId;
    if (this.channels) {
      const ch = this.channels(`seedkeepers:${id}:tabs`);
      const nonce = hex32(this.randomBytes);
      const answer = await new Promise(resolve => {
        const t = this.setTimer(() => resolve('timeout'), timeoutMs);
        ch.onmessage = ev => {
          const m = ev.data || {};
          if (m.nonce !== nonce) return;
          this.clearTimer(t);
          resolve(m.type === 'takeover-released' ? 'released' : 'refused');
        };
        ch.postMessage({ type: 'takeover-request', nonce });
      });
      ch.close();
      if (!this._contextFresh(context)) return this._staleAuthority();
      if (answer === 'refused') return { ok: false, error: "The other tab couldn't save, so it kept control." };
    }
    const lock = await this._acquire(id, timeoutMs);
    if (!this._contextFresh(context) || this._lock) { if (lock) lock.release(); return this._staleAuthority(); }
    if (!lock) return { ok: false, error: 'The other tab still has this profile open.' };
    return this._adopt(id, lock);
  }

  // ------------------------------------------------------------ PIN changes

  _commitSecurity(security) {
    if (this.profileId) {
      if (this.mode !== 'persistent' || !this._lock || this.writeStatus === 'uncertain' || this.writeStatus === 'blocked') return { ok: false, error: 'This tab cannot save PIN settings right now.' };
      const p = writeSecurityPolicy(this.storage, this.profileId, security);
      if (!p.ok) { this.refreshSecurity(); this._channel?.postMessage({ type: 'security-changed' }); return { ok: false, error: p.error }; }
      this._policyText = p.text;
    }
    this._replace({ ...structuredClone(this.state), security });
    this.flush();
    this._channel?.postMessage({ type: 'security-changed' });
    return { ok: true };
  }

  async setPin(token, pin, currentPin) {
    const stale = this._checkToken(token);
    if (stale) return { ok: false, code: 'stale', error: stale };
    if (!isPinShape(pin)) return { ok: false, error: 'A PIN is exactly four digits.' };
    let security;
    try {
      if (this.state.security.kind === 'pin' && !(await checkPin(this.state.security, currentPin, this.cryptoImpl))) return { ok: false, error: MESSAGES.wrongPin };
      security = await createPinSecurity(pin, this.cryptoImpl);
    } catch (e) { return { ok: false, error: e.message }; }
    const again = this._checkToken(token);
    if (again) return { ok: false, code: 'stale', error: again };
    this._usedNonces.add(token.nonce);
    return this._commitSecurity(security);
  }

  async removePin(token, currentPin) {
    const stale = this._checkToken(token);
    if (stale) return { ok: false, code: 'stale', error: stale };
    if (this.state.security.kind !== 'pin') return { ok: false, error: 'There is no PIN to remove.' };
    try {
      if (!(await checkPin(this.state.security, currentPin, this.cryptoImpl))) return { ok: false, error: MESSAGES.wrongPin };
    } catch (e) { return { ok: false, error: e.message }; }
    const again = this._checkToken(token);
    if (again) return { ok: false, code: 'stale', error: again };
    this._usedNonces.add(token.nonce);
    return this._commitSecurity({ kind: 'none' });
  }

  // ------------------------------------------------------------ codes

  exportSaveCode() {
    if (!this.refreshSecurity()) return { ok: false, error: POLICY_ERROR };
    if (!this.state || this.locked) return { ok: false, error: 'Enter the PIN first.' };
    if (this.pending?.importState) {
      this.reconcile();
      if (this.pending?.importState) return { ok: false, error: 'A save is still being checked. Try again in a moment.' };
    }
    if (this.mode === 'readonly' && this.profileId && !this.dirty) {
      const current = readSlotAt(this.storage, this.profileId, 'current');
      if (current.status !== 'ok' || current.slot.localRevision < this.localRevision) return { ok: false, error: MESSAGES.readOnly };
      if (!this.refreshSecurity() || this.locked) return { ok: false, error: 'Enter the PIN first.' };
      return { ok: true, code: encodeSave({ ...current.state, security: this.state.security }) };
    }
    return { ok: true, code: encodeSave(this.state) };
  }

  exportSeedCode(batchId, look, ordinal) {
    if (!this.refreshSecurity()) return { ok: false, error: POLICY_ERROR };
    if (!this.state || this.locked) return { ok: false, error: 'Enter the PIN first.' };
    try { return { ok: true, code: seedCodeForLot(this.state, batchId, look, ordinal) }; } catch (e) { return { ok: false, error: e.message }; }
  }

  importSeedCode(token, code) {
    const r = decodeSeed(code);
    if (!r.ok) return r;
    return this.dispatch(token, { type: 'acceptGift', crop: r.seed.crop, pair: r.seed.pair });
  }

  // ------------------------------------------------------------ Save Code import

  // Step 1: parse and validate the whole candidate in isolation.
  prepareImport(code) {
    const r = decodeSave(code);
    if (!r.ok) return r;
    return { ok: true, candidate: { state: r.state, digest: r.digest, protected: r.state.security.kind === 'pin', unlocked: r.state.security.kind !== 'pin' } };
  }

  // Step 2: honor the PIN prompt in an unchanged backup. SKSAVE1 is editable,
  // unauthenticated plaintext; this is convenience, not portable authorization.
  async unlockCandidate(candidate, pin) {
    if (!candidate.protected) return { ok: true };
    try {
      if (!(await checkPin(candidate.state.security, pin, this.cryptoImpl))) return { ok: false, error: MESSAGES.originalPin };
    } catch (e) { return { ok: false, error: e.message }; }
    candidate.unlocked = true;
    return { ok: true };
  }

  // Step 3: preview only after the source is unlocked.
  preview(candidate) {
    if (!candidate.unlocked) return { ok: false, error: MESSAGES.originalPin };
    const s = candidate.state;
    return {
      ok: true,
      summary: {
        morning: s.morning, harvests: [...s.harvests], unlocked: [...s.unlocked],
        requestsDone: s.requests.filter(r => r.status === 'complete').length,
        libraryPages: s.library.filter(Boolean).length, plants: s.plots.filter(Boolean).length, lots: s.lots.length,
        protected: candidate.protected,
      },
    };
  }

  confirmToken(candidate, target) {
    return {
      target, digest: candidate.digest, profileId: this.profileId, activation: this.activation,
      viewGeneration: this.viewGeneration, stateRevision: this.stateRevision, localRevision: this.localRevision,
    };
  }

  _confirmFresh(c, candidate) {
    return c.digest === candidate.digest && c.profileId === this.profileId && c.activation === this.activation
      && c.viewGeneration === this.viewGeneration && c.stateRevision === this.stateRevision && c.localRevision === this.localRevision;
  }

  // Steps 4-6: current-PIN gate for a protected target, revalidation, atomic commit.
  async commitImport(confirm, candidate, { currentPin } = {}) {
    if (this.pending?.importState) return { ok: false, error: 'A save is still being checked. Try again in a moment.' };
    if (!this.refreshSecurity()) return { ok: false, error: POLICY_ERROR };
    if (!candidate.unlocked) return { ok: false, error: MESSAGES.originalPin };
    if (confirm.target === 'current') {
      if (!this.state || this.locked) return { ok: false, error: 'Open and unlock the profile first.' };
      if (this.state.security.kind === 'pin') {
        try {
          if (!(await checkPin(this.state.security, currentPin, this.cryptoImpl))) return { ok: false, error: 'Enter this profile\'s current PIN to replace it.' };
        } catch (e) { return { ok: false, error: e.message }; }
      }
      this.refreshSecurity();
      if (!this._confirmFresh(confirm, candidate)) return { ok: false, code: 'stale', error: 'Something changed since you chose this backup. Nothing was imported.' };
      if (this.mode !== 'persistent' || !this._lock || this.writeStatus !== 'idle') {
        return { ok: false, code: 'no-authority', error: 'This tab cannot save right now, so nothing was imported. You can play the backup separately without saving.', canPlayUnsaved: true };
      }
      const imported = { ...structuredClone(candidate.state), security: structuredClone(this.state.security) };
      try { validateState(imported); } catch (e) { return { ok: false, error: e.message }; }
      const res = writeCurrent(this.storage, this.profileId, imported, { now: this.now(), expectedLocalRevision: this.localRevision });
      if (res.status !== 'verified') {
        if (res.status === 'uncertain') {
          this.writeStatus = 'uncertain';
          this.pending = { ...res, importState: imported, snapshot: { state: imported, stateRevision: -1, activation: this.activation, profileId: this.profileId } };
          this.notice = 'A save is still being checked. Try again in a moment.';
          this._emit('save');
        }
        return { ok: false, code: res.status, error: res.error || MESSAGES.saveFailed, canPlayUnsaved: true };
      }
      this._finishReplacement(imported, res);
      return { ok: true, target: 'current' };
    }
    if (confirm.target === 'new') {
      if (!this._confirmFresh(confirm, candidate)) return { ok: false, code: 'stale', error: 'Something changed since you chose this backup. Nothing was imported.' };
      const r = await this._createFrom(structuredClone(candidate.state), true);
      if (r.ok) this.locked = false; // the original PIN was just entered
      return r.ok ? { ok: true, target: 'new', mode: r.mode } : { ...r, canPlayUnsaved: true };
    }
    return { ok: false, error: 'Choose where to import.' };
  }

  // Explicit choice: play an unlocked candidate separately, without saving.
  // `discard` is the player's own word that newer progress, which could not be saved, may go.
  playUnsaved(candidate, { discard = false } = {}) {
    if (!candidate.unlocked) return { ok: false, error: MESSAGES.originalPin };
    const can = this._canSwitch();
    if (!can.ok) return can;
    const kept = this._keepWork();
    if (!kept.ok && !discard) return kept;
    this._releaseLock();
    this._activate(structuredClone(candidate.state), { mode: 'unsaved', profileId: null, localRevision: null });
    this.locked = false;
    return { ok: true, mode: 'unsaved', notice: MESSAGES.notSaving };
  }

  close() { this._authorityEpoch = bump(this._authorityEpoch); this.flush(); this._releaseLock(); }

  // Leave the current profile (e.g. to switch). Refused while a save outcome is unknown.
  deactivate({ discard = false } = {}) {
    const can = this._canSwitch();
    if (!can.ok) return can;
    const kept = this._keepWork();
    if (!kept.ok && !discard) return kept;
    this._releaseLock();
    this.activation = bump(this.activation);
    this.viewGeneration = bump(this.viewGeneration);
    this.state = null;
    this.profileId = null;
    this.mode = 'none';
    this.localRevision = null;
    this.dirty = false;
    this.locked = false;
    this.notice = null;
    this._usedNonces.clear();
    this._emit('deactivated');
    return { ok: true };
  }
}

export { slotKey };
