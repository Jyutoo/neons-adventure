'use strict';
/**
 * Boots the production browser scripts in Node with a minimal DOM shim, so
 * tests can call the real entry points instead of re-implementing them.
 *
 * Files are loaded unmodified from src/js. Anything a test needs must already
 * be exported by the production debug handle (window.__nailong and friends).
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

function createNode() {
  const classes = new Set();
  const listeners = new Map();
  const attributes = new Map();
  const styleProps = {};
  const self = {
    style: {
      _props: styleProps,
      setProperty(name, value) { styleProps[name] = String(value); },
      getPropertyValue(name) { return styleProps[name] || ''; }
    },
    dataset: {},
    children: [],
    innerHTML: '',
    textContent: '',
    classList: {
      add(...names) { names.forEach(name => classes.add(name)); },
      remove(...names) { names.forEach(name => classes.delete(name)); },
      toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    parentNode: null,
    appendChild(child) { self.children.push(child); child.parentNode = self; return child; },
    append(...children) { children.forEach(child => { self.children.push(child); child.parentNode = self; }); },
    play() { return Promise.resolve(); },
    pause() {},
    getContext() {
      return {
        clearRect() {}, drawImage() {}, putImageData() {},
        getImageData(x, y, width, height) {
          return { data: new Uint8ClampedArray(Math.max(0, width * height * 4)) };
        }
      };
    },
    remove() {
      const parent = self.parentNode;
      if (!parent || !Array.isArray(parent.children)) return;
      const index = parent.children.indexOf(self);
      if (index >= 0) parent.children.splice(index, 1);
      self.parentNode = null;
    },
    dispatch(type, event = {}) {
      const list = [...(listeners.get(type) || [])];
      const payload = { target: self, preventDefault() {}, stopPropagation() {}, ...event };
      list.forEach(listener => listener(payload));
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener(type, listener) {
      const list = listeners.get(type) || [];
      const index = list.indexOf(listener);
      if (index >= 0) list.splice(index, 1);
    },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
    hasAttribute(name) { return attributes.has(name); },
    removeAttribute(name) { attributes.delete(name); },
    querySelector() { return createNode(); },
    querySelectorAll() { return []; },
    scrollIntoView() {},
    focus() {},
    click() {
      if (!self.disabled) {
        for (const listener of listeners.get('click') || []) listener({ target: self });
      }
    },
    get childElementCount() { return self.children.length; },
    get firstElementChild() { return self.children[0] || null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 550 }; }
  };
  return self;
}

function createStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
    removeItem(key) { delete data[key]; }
  };
}

function readFile(name) {
  return fs.readFileSync(path.join(ROOT, 'src', 'js', name), 'utf8');
}

// Loads production files, in order, into one shared browser-like global.
function boot({ files = [], search = '', save = createStorage(), globals = {} } = {}) {
  const nodes = new Map();
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, createNode());
      return nodes.get(id);
    },
    querySelector() { return createNode(); },
    querySelectorAll() { return []; },
    createElement() { return createNode(); },
    addEventListener() {},
    removeEventListener() {},
    body: createNode(),
    documentElement: createNode()
  };
  const context = {
    console,
    URLSearchParams,
    performance: { now: () => 0 },
    location: { search, href: 'index.html', assign(value) { this.href = value; } },
    localStorage: save,
    sessionStorage: createStorage(),
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    document,
    navigator: { userAgent: 'node' },
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    AudioContext: class { constructor() { this.state = 'running'; } },
    webkitAudioContext: undefined,
    ...globals
  };
  const global = vm.createContext(context);
  vm.runInContext('globalThis.window = globalThis;', global);
  // Shared dependencies appear before the page controllers, as in the HTML.
  const scripts = files.flatMap(file => {
    const deps = file === 'upgrade.js'
      ? ['tower-logic.js', 'action-data.js', 'action-logic.js', 'music.js']
      : file === 'game.js' ? ['tower-data.js', 'baby-video.js', 'music.js', 'audio.js']
      : file === 'action.js' ? ['action-touch.js', 'action-boss.js', 'music.js', 'audio.js'] : [];
    return [...deps.filter(dep => !files.includes(dep)), file];
  });
  for (const file of scripts) {
    vm.runInContext(readFile(file), global, { filename: file });
  }
  return { global, context, nodes, save, document };
}

module.exports = { boot, createStorage, createNode, readFile, ROOT };
