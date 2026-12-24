// Ötüken - what a browser of 2016 (Chrome 49 on Windows XP) lacks of the things the game uses. Only in the old bundle (tools/build-eski.mjs).
(function (W, D) {
  function def(o, n, f) { if (o && !(n in o)) Object.defineProperty(o, n, { value: f, writable: true, configurable: true }); }
  if (!W.globalThis) W.globalThis = W;
  def(Object, 'entries', function (o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }); });
  def(Object, 'values', function (o) { return Object.keys(o).map(function (k) { return o[k]; }); });
  def(Object, 'fromEntries', function (l) { var o = {}; Array.from(l).forEach(function (e) { o[e[0]] = e[1]; }); return o; });
  def(Object, 'getOwnPropertyDescriptors', function (o) { var r = {}; Reflect.ownKeys(o).forEach(function (k) { r[k] = Object.getOwnPropertyDescriptor(o, k); }); return r; });
  function at(i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; }
  def(Array.prototype, 'at', at); def(String.prototype, 'at', at);
  [Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array].forEach(function (T) { def(T.prototype, 'at', at); });
  def(Array.prototype, 'includes', function (v) { return this.indexOf(v) >= 0 || (v !== v && this.some(function (x) { return x !== x; })); });
  def(Array.prototype, 'flat', function (n) { n = n === undefined ? 1 : n; return this.reduce(function (o, x) { if (Array.isArray(x) && n > 0) o.push.apply(o, x.flat(n - 1)); else o.push(x); return o; }, []); });
  def(Array.prototype, 'flatMap', function (f, t) { return this.map(f, t).flat(); });
  function pad(s, n, c, end) { s = String(s); c = c === undefined ? ' ' : String(c); if (s.length >= n || !c) return s; var p = c.repeat(Math.ceil((n - s.length) / c.length)).slice(0, n - s.length); return end ? s + p : p + s; }
  def(String.prototype, 'padStart', function (n, c) { return pad(this, n, c); }); def(String.prototype, 'padEnd', function (n, c) { return pad(this, n, c, 1); });
  def(String.prototype, 'trimStart', function () { return this.replace(/^\s+/, ''); }); def(String.prototype, 'trimEnd', function () { return this.replace(/\s+$/, ''); });
  def(Promise.prototype, 'finally', function (f) { return this.then(function (v) { return Promise.resolve(f()).then(function () { return v; }); }, function (e) { return Promise.resolve(f()).then(function () { throw e; }); }); });
  def(Promise, 'allSettled', function (l) { return Promise.all(Array.from(l).map(function (p) { return Promise.resolve(p).then(function (v) { return { status: 'fulfilled', value: v }; }, function (e) { return { status: 'rejected', reason: e }; }); })); });
  def(W, 'queueMicrotask', function (f) { Promise.resolve().then(f); });
  def(W, 'requestIdleCallback', function (f) { return setTimeout(function () { f({ didTimeout: false, timeRemaining: function () { return 8; } }); }, 30); }); def(W, 'cancelIdleCallback', function (i) { clearTimeout(i); });
  def(W, 'structuredClone', function (v) {
    var seen = new Map(); return (function c(x) {
      if (!x || typeof x !== 'object') return x; if (seen.has(x)) return seen.get(x); var o;
      if (ArrayBuffer.isView(x)) o = x.slice ? x.slice() : new x.constructor(x); else if (x instanceof ArrayBuffer) o = x.slice(0); else if (x instanceof Date) o = new Date(+x);
      else if (x instanceof Map) { o = new Map(); seen.set(x, o); x.forEach(function (b, a) { o.set(c(a), c(b)); }); } else if (x instanceof Set) { o = new Set(); seen.set(x, o); x.forEach(function (a) { o.add(c(a)); }); }
      else { o = Array.isArray(x) ? new Array(x.length) : {}; seen.set(x, o); Object.keys(x).forEach(function (k) { o[k] = c(x[k]); }); } seen.set(x, o); return o;
    })(v);
  });
  // ---- the page
  function frag(a) { var f = D.createDocumentFragment(); Array.prototype.forEach.call(a, function (x) { f.appendChild(x instanceof Node ? x : D.createTextNode(String(x))); }); return f; }
  [Element, Document, DocumentFragment].forEach(function (T) { var P = T.prototype;
    def(P, 'append', function () { this.appendChild(frag(arguments)); }); def(P, 'prepend', function () { this.insertBefore(frag(arguments), this.firstChild); });
    def(P, 'replaceChildren', function () { var f = frag(arguments); while (this.firstChild) this.removeChild(this.firstChild); this.appendChild(f); }); });
  [Element, CharacterData].forEach(function (T) { var P = T.prototype;
    def(P, 'before', function () { if (this.parentNode) this.parentNode.insertBefore(frag(arguments), this); }); def(P, 'after', function () { if (this.parentNode) this.parentNode.insertBefore(frag(arguments), this.nextSibling); });
    def(P, 'replaceWith', function () { var p = this.parentNode, n = this.nextSibling; if (!p) return; var f = frag(arguments); if (this.parentNode === p) p.removeChild(this); p.insertBefore(f, n && n.parentNode === p ? n : null); }); });
  if (!('isConnected' in Node.prototype)) Object.defineProperty(Node.prototype, 'isConnected', { configurable: true, get: function () { return D.contains(this); } });
  def(NodeList.prototype, 'forEach', Array.prototype.forEach); def(Element.prototype, 'toggleAttribute', function (n, f) { var h = this.hasAttribute(n); if (f === undefined) f = !h; if (f) this.setAttribute(n, ''); else this.removeAttribute(n); return f; });
  if (W.DOMTokenList) def(DOMTokenList.prototype, 'replace', function (a, b) { if (!this.contains(a)) return false; this.remove(a); this.add(b); return true; });
  // listeners with options ({ once, passive }): an old browser takes the object for "capture"
  var opt = false; try { W.addEventListener('t', null, Object.defineProperty({}, 'once', { get: function () { opt = true; } })); } catch (e) { /* none */ }
  if (!opt) {
    var A = EventTarget.prototype.addEventListener, R = EventTarget.prototype.removeEventListener, wraps = new WeakMap();
    EventTarget.prototype.addEventListener = function (t, f, o) { var cap = !!(o && typeof o === 'object' ? o.capture : o); if (f && o && o.once) { var self = this, g = function (e) { R.call(self, t, g, cap); return typeof f === 'function' ? f.call(this, e) : f.handleEvent(e); }; wraps.set(f, g); return A.call(this, t, g, cap); } return A.call(this, t, f, cap); };
    EventTarget.prototype.removeEventListener = function (t, f, o) { var cap = !!(o && typeof o === 'object' ? o.capture : o); if (f && wraps.has(f)) R.call(this, t, wraps.get(f), cap); return R.call(this, t, f, cap); };
  }
  // the mouse as a pointer
  if (!W.PointerEvent) {
    W.PointerEvent = W.MouseEvent; var M = { mousedown: 'pointerdown', mousemove: 'pointermove', mouseup: 'pointerup', mouseover: 'pointerover', mouseout: 'pointerout' };
    Object.keys(M).forEach(function (k) { D.addEventListener(k, function (e) {
      var n = new MouseEvent(M[k], { bubbles: true, cancelable: true, view: W, detail: e.detail, screenX: e.screenX, screenY: e.screenY, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey, button: e.button, buttons: e.buttons, relatedTarget: e.relatedTarget });
      Object.defineProperty(n, 'pointerType', { value: 'mouse' }); Object.defineProperty(n, 'pointerId', { value: 1 }); Object.defineProperty(n, 'isPrimary', { value: true }); if (e.target && !e.target.dispatchEvent(n)) e.preventDefault();
    }, true); });
    def(Element.prototype, 'setPointerCapture', function () {}); def(Element.prototype, 'releasePointerCapture', function () {}); def(Element.prototype, 'hasPointerCapture', function () { return false; });
  }
  if (W.KeyboardEvent && !('key' in KeyboardEvent.prototype)) {
    var K = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'Shift', 17: 'Control', 18: 'Alt', 19: 'Pause', 20: 'CapsLock', 27: 'Escape', 32: ' ', 33: 'PageUp', 34: 'PageDown', 35: 'End', 36: 'Home', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 45: 'Insert', 46: 'Delete', 188: ',', 190: '.', 187: '=', 189: '-', 107: '+', 109: '-' };
    Object.defineProperty(KeyboardEvent.prototype, 'key', { configurable: true, get: function () { var c = this.keyCode; if (this.type === 'keypress') return String.fromCharCode(this.charCode); if (K[c]) return K[c]; if (c > 111 && c < 124) return 'F' + (c - 111); if (c > 95 && c < 106) return String(c - 96); if ((c > 47 && c < 58) || (c > 64 && c < 91)) { var s = String.fromCharCode(c); return this.shiftKey ? s : s.toLowerCase(); } return 'Unidentified'; } });
  }
  // sound and film: play() gives no promise
  ['HTMLMediaElement'].forEach(function (n) { var P = W[n] && W[n].prototype, p = P && P.play; if (p) P.play = function () { var r = p.apply(this, arguments); return r && r.then ? r : Promise.resolve(); }; });
  if (W.HTMLImageElement) def(HTMLImageElement.prototype, 'decode', function () { var i = this; return new Promise(function (a, b) { if (i.complete) return i.naturalWidth ? a() : b(new Error('image')); i.addEventListener('load', function () { a(); }); i.addEventListener('error', function () { b(new Error('image')); }); }); });
  if (W.Blob) { var rd = function (b, how) { return new Promise(function (a, x) { var r = new FileReader(); r.onload = function () { a(r.result); }; r.onerror = function () { x(r.error); }; r[how](b); }); }; def(Blob.prototype, 'arrayBuffer', function () { return rd(this, 'readAsArrayBuffer'); }); def(Blob.prototype, 'text', function () { return rd(this, 'readAsText'); }); }
  if (W.HTMLCanvasElement) def(HTMLCanvasElement.prototype, 'toBlob', function (f, t, q) { var u = this.toDataURL(t, q), b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); f(new Blob([a], { type: /:(.*?);/.exec(u)[1] })); });
  if (!W.AbortController) {
    W.AbortController = function () { var L = [], s = this.signal = { aborted: false, reason: undefined, onabort: null, addEventListener: function (t, f) { L.push(f); }, removeEventListener: function (t, f) { L = L.filter(function (x) { return x !== f; }); }, throwIfAborted: function () { if (s.aborted) throw s.reason; } }; this.abort = function (r) { if (s.aborted) return; s.aborted = true; s.reason = r || new Error('AbortError'); s.reason.name = 'AbortError'; if (s.onabort) s.onabort(); L.slice().forEach(function (f) { f({ type: 'abort' }); }); }; };
    var F = W.fetch; if (F) W.fetch = function (u, o) { var s = o && o.signal; if (!s) return F.call(W, u, o); o = Object.assign({}, o); delete o.signal; return new Promise(function (a, b) { if (s.aborted) return b(s.reason); s.addEventListener('abort', function () { b(s.reason); }); F.call(W, u, o).then(a, b); }); };
  }
  if (W.AudioContext) ['decodeAudioData'].forEach(function (n) { var P = (W.BaseAudioContext || W.AudioContext).prototype, p = P[n]; if (p) P[n] = function (b, ok, no) { var c = this; return new Promise(function (x, y) { var r = p.call(c, b, function (v) { if (ok) ok(v); x(v); }, function (e) { if (no) no(e); y(e || new Error('audio')); }); if (r && r.catch) r.catch(function () {}); }); }; });
})(window, document);
