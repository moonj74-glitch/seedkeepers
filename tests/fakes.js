// In-memory stand-ins for localStorage, Web Locks and BroadcastChannel, with failure injection.
import { randomBytes as nodeRandom } from 'node:crypto';

export class FakeStorage {
  constructor() {
    this.map = new Map();
    this.failSet = null;     // (key, value) => true to throw (e.g. quota)
    this.garbleSet = null;   // (key, value) => replacement string stored instead
    this.broken = false;     // every access throws
    this.failGet = false;    // reads throw (e.g. a read-back that cannot complete)
  }
  get length() { if (this.broken) throw new Error('blocked'); return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { if (this.broken || this.failGet) throw new Error('blocked'); return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    if (this.broken) throw new Error('blocked');
    if (this.failSet && this.failSet(k, v)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
    this.map.set(k, this.garbleSet ? this.garbleSet(k, v) ?? v : v);
  }
  removeItem(k) { if (this.broken) throw new Error('blocked'); this.map.delete(k); }
}

export class FakeLocks {
  constructor() { this.held = new Map(); this.waiting = new Map(); }
  request(name, opts, cb) {
    if (this.held.has(name)) {
      if (opts.ifAvailable) return Promise.resolve(cb(null));
      return new Promise(res => {
        const q = this.waiting.get(name) || [];
        q.push(() => res(this._grant(name, cb)));
        this.waiting.set(name, q);
      });
    }
    return this._grant(name, cb);
  }
  _grant(name, cb) {
    const token = { name };
    this.held.set(name, token);
    return Promise.resolve(cb(token)).finally(() => {
      this.held.delete(name);
      const q = this.waiting.get(name);
      if (q && q.length) q.shift()();
    });
  }
}

export function fakeChannels() {
  const bus = new Map();
  return name => {
    const ch = {
      onmessage: null,
      postMessage(data) {
        for (const other of bus.get(name) || []) if (other !== ch) queueMicrotask(() => other.onmessage && other.onmessage({ data }));
      },
      close() { bus.set(name, (bus.get(name) || []).filter(x => x !== ch)); },
    };
    bus.set(name, [...(bus.get(name) || []), ch]);
    return ch;
  };
}

let counter = 1;
export function seededBytes(seed = 1) {
  let x = seed >>> 0 || 1;
  return n => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; out[i] = x & 255; }
    return out;
  };
}

export function manualTimers() {
  const timers = new Map();
  return {
    setTimer: (f, ms) => { const id = counter++; timers.set(id, { f, ms }); return id; },
    clearTimer: id => timers.delete(id),
    runAll: () => { const all = [...timers.values()]; timers.clear(); for (const t of all) t.f(); },
    count: () => timers.size,
  };
}

export const realRandom = n => new Uint8Array(nodeRandom(n));
