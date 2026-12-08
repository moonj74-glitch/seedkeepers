// A minimal in-memory DOM: enough for the view functions in site/js/ui/views.js to build their trees
// in Node, so tests can read every word and drawing label a screen would show. It does no layout,
// styling or events; real-browser checks stay in tests/browser/.
class FakeNode {
  constructor() { this.childNodes = []; this.parentNode = null; }
  get firstChild() { return this.childNodes[0] || null; }
  get isConnected() { return false; }
  append(...nodes) { for (const n of nodes) this.appendChild(typeof n === 'string' ? new FakeText(n) : n); }
  appendChild(n) { if (n.parentNode) n.remove(); n.parentNode = this; this.childNodes.push(n); return n; }
  prepend(...nodes) { for (const n of nodes.reverse()) { const c = typeof n === 'string' ? new FakeText(n) : n; c.parentNode = this; this.childNodes.unshift(c); } }
  remove() { if (this.parentNode) { const a = this.parentNode.childNodes; a.splice(a.indexOf(this), 1); this.parentNode = null; } }
  get textContent() { return this.childNodes.map(c => c.textContent).join(''); }
  set textContent(t) { this.childNodes = []; if (t !== '') this.appendChild(new FakeText(String(t))); }
}

class FakeText extends FakeNode {
  constructor(t) { super(); this.data = t; }
  get textContent() { return this.data; }
  set textContent(t) { this.data = String(t); }
}

class FakeElement extends FakeNode {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.listeners = {};
    this.rawHTML = '';
    this.value = '';
    this.open = false;
    const cls = new Set();
    this.classList = {
      add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
      toggle: (c, on) => { if (on ?? !cls.has(c)) cls.add(c); else cls.delete(c); }, contains: c => cls.has(c),
    };
    Object.defineProperty(this, 'className', { get: () => [...cls].join(' '), set: v => { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => cls.add(x)); } });
  }
  set innerHTML(v) { this.childNodes = []; this.rawHTML = String(v); }
  get innerHTML() { return this.rawHTML; }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  removeAttribute(k) { this.attributes.delete(k); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus() {}
  get offsetWidth() { return 0; }
}

// Everything a reader or screen reader could meet: text, attributes (aria-label, titles) and SVG markup.
export function allWords(node) {
  if (node instanceof FakeText) return node.data;
  const parts = [];
  for (const [k, v] of node.attributes) parts.push(`${k}=${v}`);
  if (node.rawHTML) parts.push(node.rawHTML);
  for (const c of node.childNodes) parts.push(allWords(c));
  return parts.join('\n');
}

export function installFakeDom() {
  globalThis.Node = FakeNode;
  globalThis.document = {
    createElement: tag => new FakeElement(tag),
    createTextNode: t => new FakeText(String(t)),
    getElementById: () => null,
    activeElement: null,
    addEventListener() {},
    dispatchEvent() {},
  };
}
