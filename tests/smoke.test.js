'use strict';

// Browser-path smoke test: stubs window/document/canvas, loads game.js, and
// drives real animation frames through countdown, racing, pause, respawn and
// mute to catch runtime errors in the Game class and rendering code.
// Run with: node tests/smoke.test.js

const assert = require('node:assert');

function makeCtx() {
  const target = {};
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      return () => {};
    },
    set(t, prop, value) {
      t[prop] = value;
      return true;
    },
  });
}

function makeElement(id) {
  return {
    id,
    width: 0,
    height: 0,
    textContent: '',
    innerHTML: '',
    classList: { add() {}, remove() {} },
    getContext: () => makeCtx(),
  };
}

const elements = {};
const listeners = {};
let rafCallback = null;

global.window = {
  innerWidth: 1280,
  innerHeight: 720,
  addEventListener: (event, cb) => { listeners[event] = cb; },
};
global.document = {
  getElementById: (id) => {
    if (!elements[id]) elements[id] = makeElement(id);
    return elements[id];
  },
  createElement: () => makeElement('canvas'),
};
global.requestAnimationFrame = (cb) => { rafCallback = cb; };

require('../game.js');

assert.strictEqual(typeof listeners.load, 'function', 'load handler not registered');
listeners.load();
assert.strictEqual(typeof rafCallback, 'function', 'game loop not started');

const key = (k, down = true) => {
  listeners[down ? 'keydown' : 'keyup']({ key: k, preventDefault() {} });
};

let maxSpeedShown = 0;
let frames = 0;
const drive = (count) => {
  for (let i = 0; i < count; i++) {
    const cb = rafCallback;
    rafCallback = null;
    assert.strictEqual(typeof cb, 'function', 'game loop stopped scheduling frames');
    cb(1000 + frames * 16.67);
    frames++;
    const shown = parseInt(elements['hud-speed-value'].textContent, 10);
    if (Number.isFinite(shown)) maxSpeedShown = Math.max(maxSpeedShown, shown);
  }
};

// Countdown + accelerate down the straight.
key('w');
drive(60 * 6);
assert(maxSpeedShown > 20, `car never moved (max shown speed ${maxSpeedShown})`);

// Steering, handbrake, respawn, pause, mute, and release keys.
key('d');
key(' ');
drive(60 * 2);
key(' ', false);
key('d', false);
key('r');
drive(60);
key('p');
drive(30);
key('p');
key('m');
key('m');
key('s');
drive(60 * 2);
key('s', false);
key('w', false);
drive(60 * 2);

assert(elements['hud-lap'].textContent.includes('/3'), 'lap HUD not updated');
assert(elements['hud-pos'].textContent.includes('/3'), 'position HUD not updated');
assert(elements['hud-time'].textContent.includes(':'), 'time HUD not updated');

console.log(`Frames driven: ${frames}, max shown speed: ${maxSpeedShown} km/h`);
console.log('Smoke test passed.');
