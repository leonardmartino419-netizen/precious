'use strict';

// ---------------------------------------------------------------------------
// Drift GP — top-down arcade racer. Plain canvas 2D, no dependencies.
// The Track, Car and autopilot logic are DOM-free so they can be unit-tested
// in Node (see tests/logic.test.js).
// ---------------------------------------------------------------------------

const WORLD = { w: 2400, h: 1800 };
const ROAD_WIDTH = 150;
const TOTAL_LAPS = 3;
const CHECKPOINTS = 8;
const MAX_SPEED = 430;
const MAX_REVERSE = 130;
const ENGINE = 400;
const BRAKE_FORCE = 520;
const DRAG_QUAD = 0.0004;
const DRAG_LINEAR = 0.12;
const YAW_RATE = 3.0;
const OFFROAD_DECEL = 260;
const CAR_MIN_DIST = 34;

const CONTROL_POINTS = [
  { x: 400, y: 900 },
  { x: 500, y: 500 },
  { x: 800, y: 350 },
  { x: 1150, y: 400 },
  { x: 1400, y: 650 },
  { x: 1700, y: 600 },
  { x: 1950, y: 800 },
  { x: 1900, y: 1150 },
  { x: 1600, y: 1350 },
  { x: 1250, y: 1250 },
  { x: 1000, y: 1450 },
  { x: 650, y: 1400 },
  { x: 400, y: 1200 },
];

// ------------------------------ helpers ------------------------------------

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

// ------------------------------ track --------------------------------------

class Track {
  constructor(controlPoints, samplesPerSegment = 40) {
    this.points = [];
    const n = controlPoints.length;
    for (let i = 0; i < n; i++) {
      const p0 = controlPoints[(i - 1 + n) % n];
      const p1 = controlPoints[i];
      const p2 = controlPoints[(i + 1) % n];
      const p3 = controlPoints[(i + 2) % n];
      for (let j = 0; j < samplesPerSegment; j++) {
        this.points.push(catmullRom(p0, p1, p2, p3, j / samplesPerSegment));
      }
    }
    const m = this.points.length;
    this.tangents = [];
    this.normals = [];
    this.s = new Array(m);
    let acc = 0;
    for (let i = 0; i < m; i++) {
      const prev = this.points[(i - 1 + m) % m];
      const next = this.points[(i + 1) % m];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      this.tangents.push({ x: tx / len, y: ty / len });
      this.normals.push({ x: -ty / len, y: tx / len });
      if (i > 0) {
        acc += Math.hypot(this.points[i].x - this.points[i - 1].x, this.points[i].y - this.points[i - 1].y);
      }
      this.s[i] = acc;
    }
    this.length = acc + Math.hypot(this.points[0].x - this.points[m - 1].x, this.points[0].y - this.points[m - 1].y);
  }

  nearest(x, y, hint = null) {
    const m = this.points.length;
    let bestI = 0;
    let bestD = Infinity;
    if (hint === null) {
      for (let i = 0; i < m; i++) {
        const d = (this.points[i].x - x) ** 2 + (this.points[i].y - y) ** 2;
        if (d < bestD) { bestD = d; bestI = i; }
      }
    } else {
      for (let k = -30; k <= 30; k++) {
        const i = (hint + k + m) % m;
        const d = (this.points[i].x - x) ** 2 + (this.points[i].y - y) ** 2;
        if (d < bestD) { bestD = d; bestI = i; }
      }
    }
    const p = this.points[bestI];
    const t = this.tangents[bestI];
    const along = (x - p.x) * t.x + (y - p.y) * t.y;
    let s = this.s[bestI] + along;
    s = ((s % this.length) + this.length) % this.length;
    return { index: bestI, dist: Math.sqrt(bestD), s, tangent: t, normal: this.normals[bestI] };
  }

  pointAtDistance(d) {
    const L = this.length;
    d = ((d % L) + L) % L;
    const s = this.s;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (s[mid] <= d) lo = mid; else hi = mid - 1;
    }
    const i = lo;
    const j = (i + 1) % s.length;
    const segLen = (j === 0 ? L : s[j]) - s[i];
    const t = segLen > 0 ? clamp((d - s[i]) / segLen, 0, 1) : 0;
    const a = this.points[i];
    const b = this.points[j];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      tangent: this.tangents[i],
      normal: this.normals[i],
      index: i,
    };
  }
}

// ------------------------------ car ----------------------------------------

class Car {
  constructor(track, opts) {
    this.track = track;
    this.color = opts.color;
    this.isPlayer = !!opts.isPlayer;
    this.name = opts.name || 'car';
    const pose = track.pointAtDistance(opts.grid.s);
    this.x = pose.x + pose.normal.x * opts.grid.offset;
    this.y = pose.y + pose.normal.y * opts.grid.offset;
    this.angle = Math.atan2(pose.tangent.y, pose.tangent.x);
    this.vx = 0;
    this.vy = 0;
    this.steerVisual = 0;
    this.lateral = 0;
    const info = track.nearest(this.x, this.y, null);
    this.hint = info.index;
    this.s = info.s;
    this.lastS = info.s;
    this.offroad = false;
    this.lap = 0;
    this.nextCheckpoint = 1;
    this.lapTimes = [];
    this.bestLap = null;
    this.lapStart = 0;
    this.lapEvent = false;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  respawn() {
    const pose = this.track.pointAtDistance(this.s);
    this.x = pose.x;
    this.y = pose.y;
    this.angle = Math.atan2(pose.tangent.y, pose.tangent.x);
    this.vx = 0;
    this.vy = 0;
  }

  update(dt, input, raceTime) {
    this.lapEvent = false;
    const info = this.track.nearest(this.x, this.y, this.hint);
    this.hint = info.index;
    this.s = info.s;
    this.offroad = info.dist > ROAD_WIDTH / 2 - 6;
    if (info.dist > 400) this.respawn();

    // Yaw: speed-sensitive steering, extra rotation with the handbrake.
    const u0 = this.forwardSpeed();
    const speedFactor = clamp(Math.abs(u0) / 70, 0, 1) *
      (1 - 0.35 * clamp(Math.abs(u0) / MAX_SPEED, 0, 1));
    const yaw = input.steer * YAW_RATE * speedFactor *
      (input.handbrake ? 1.4 : 1) * (u0 < -1 ? -1 : 1);
    this.angle += yaw * dt;
    this.steerVisual = lerp(this.steerVisual, input.steer, 1 - Math.exp(-10 * dt));

    // Decompose velocity in the new car frame.
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    let u = this.vx * cos + this.vy * sin;
    let v = -this.vx * sin + this.vy * cos;

    if (input.throttle > 0) {
      u += input.throttle * ENGINE * (1 - clamp(u / MAX_SPEED, 0, 1)) * dt;
    }
    if (input.brake > 0) {
      if (u > 5) u -= input.brake * BRAKE_FORCE * dt;
      else u -= input.brake * ENGINE * 0.6 * dt;
      u = Math.max(u, -MAX_REVERSE);
    }
    u -= (DRAG_QUAD * u * Math.abs(u) + DRAG_LINEAR * u) * dt;
    if (input.handbrake) {
      u -= Math.sign(u) * Math.min(Math.abs(u), 90 * dt);
    }
    if (this.offroad) {
      u -= Math.sign(u) * Math.min(Math.abs(u), OFFROAD_DECEL * dt);
    }

    const grip = this.offroad ? 4 : (input.handbrake ? 1.8 : 9);
    v *= Math.exp(-grip * dt);
    this.lateral = v;

    this.vx = cos * u - sin * v;
    this.vy = sin * u + cos * v;
    this.x = clamp(this.x + this.vx * dt, 30, WORLD.w - 30);
    this.y = clamp(this.y + this.vy * dt, 30, WORLD.h - 30);

    this.updateProgress(raceTime);
  }

  updateProgress(raceTime) {
    const L = this.track.length;
    const sector = Math.min(CHECKPOINTS - 1, Math.floor(this.s / L * CHECKPOINTS));
    if (sector === this.nextCheckpoint) this.nextCheckpoint++;

    if (this.lastS > L * 0.75 && this.s < L * 0.25) {
      // Forward crossing of the start/finish line.
      if (this.nextCheckpoint > CHECKPOINTS - 1) {
        this.lap++;
        const lapTime = raceTime - this.lapStart;
        this.lapTimes.push(lapTime);
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
        this.lapStart = raceTime;
        this.lapEvent = true;
      }
      this.nextCheckpoint = 1;
    } else if (this.lastS < L * 0.25 && this.s > L * 0.75) {
      // Backwards over the line: lap validity reset, no lap awarded.
      this.nextCheckpoint = 1;
    }
    this.lastS = this.s;
  }

  progress() {
    return this.lap * this.track.length + this.s;
  }
}

// ------------------------------ autopilot ----------------------------------
// Used by the AI opponents, and by the headless test to drive the player car.

function autopilot(car, skill = 1) {
  const track = car.track;
  const speed = car.speed;
  const lookahead = 70 + speed * 0.35;
  const pose = track.pointAtDistance(car.s + lookahead);
  let tx = pose.x;
  let ty = pose.y;
  if (car.offroad) {
    const p = track.points[car.hint];
    tx = p.x;
    ty = p.y;
  }
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(desired, car.angle);
  const steer = clamp(diff * 2.2, -1, 1);

  const m = track.points.length;
  const t1 = track.tangents[car.hint];
  const t2 = track.tangents[(car.hint + 30) % m];
  const curve = Math.abs(angleDiff(Math.atan2(t2.y, t2.x), Math.atan2(t1.y, t1.x)));

  let targetSpeed = MAX_SPEED * clamp(1 - curve * 1.6, 0.32, 1) * skill;
  if (car.offroad) targetSpeed = Math.min(targetSpeed, 110);

  const u = car.forwardSpeed();
  return {
    throttle: u < targetSpeed ? 1 : 0,
    brake: u > targetSpeed + 35 ? 1 : 0,
    steer,
    handbrake: curve > 0.55 && u > targetSpeed * 0.85 && !car.offroad,
  };
}

// ------------------------------ rendering ----------------------------------

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  roundedRect(ctx, -20, -8, 44, 22, 6);
  ctx.fill();

  ctx.fillStyle = '#151515';
  for (const side of [-1, 1]) {
    roundedRect(ctx, -18, side * 11 - 2.5, 9, 5, 2);
    ctx.fill();
    ctx.save();
    ctx.translate(13, side * 11);
    ctx.rotate(car.steerVisual * 0.45);
    roundedRect(ctx, -4.5, -2.5, 9, 5, 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = car.color;
  roundedRect(ctx, -22, -11, 44, 22, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#262b33';
  roundedRect(ctx, -8, -8, 18, 16, 4);
  ctx.fill();

  ctx.fillStyle = '#bfe3ff';
  roundedRect(ctx, 6, -7, 5, 14, 2);
  ctx.fill();
  roundedRect(ctx, -12, -7, 4, 14, 2);
  ctx.fill();

  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(19, -8, 3, 4);
  ctx.fillRect(19, 4, 3, 4);
  ctx.fillStyle = '#ff5252';
  ctx.fillRect(-22, -8, 3, 4);
  ctx.fillRect(-22, 4, 3, 4);

  ctx.restore();
}

function prerenderTrack(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.w;
  canvas.height = WORLD.h;
  const g = canvas.getContext('2d');

  g.fillStyle = '#3a6b35';
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 4000; i++) {
    const shade = Math.random();
    g.fillStyle = shade > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    g.fillRect(Math.random() * WORLD.w, Math.random() * WORLD.h, 4, 4);
  }

  const m = track.points.length;
  const half = ROAD_WIDTH / 2;
  const edge = (i, side, extra = 0) => ({
    x: track.points[i].x + track.normals[i].x * side * (half + extra),
    y: track.points[i].y + track.normals[i].y * side * (half + extra),
  });

  // Asphalt.
  g.beginPath();
  for (let i = 0; i < m; i++) {
    const p = edge(i, 1);
    if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
  }
  for (let i = m - 1; i >= 0; i--) {
    const p = edge(i, -1);
    g.lineTo(p.x, p.y);
  }
  g.closePath();
  g.fillStyle = '#41434a';
  g.fill();

  // Red/white curbs on both edges.
  const step = 4;
  for (let i = 0; i < m; i += step) {
    const j = (i + step) % m;
    const color = Math.floor(i / step) % 2 === 0 ? '#d32f2f' : '#f5f5f5';
    g.fillStyle = color;
    for (const side of [1, -1]) {
      const a = edge(i, side);
      const b = edge(j, side);
      const c = edge(j, side, 14);
      const d = edge(i, side, 14);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.lineTo(c.x, c.y);
      g.lineTo(d.x, d.y);
      g.closePath();
      g.fill();
    }
  }

  // Checkered start/finish line at s = 0.
  const p0 = track.points[0];
  const t0 = track.tangents[0];
  const n0 = track.normals[0];
  const cols = 10;
  const sqW = ROAD_WIDTH / cols;
  const sqH = 12;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#181818';
      g.beginPath();
      const corner = (along, across) => ({
        x: p0.x + t0.x * along + n0.x * across,
        y: p0.y + t0.y * along + n0.y * across,
      });
      const along0 = -sqH + r * sqH;
      const along1 = along0 + sqH;
      const across0 = -half + c * sqW;
      const across1 = across0 + sqW;
      const q1 = corner(along0, across0);
      const q2 = corner(along1, across0);
      const q3 = corner(along1, across1);
      const q4 = corner(along0, across1);
      g.moveTo(q1.x, q1.y);
      g.lineTo(q2.x, q2.y);
      g.lineTo(q3.x, q3.y);
      g.lineTo(q4.x, q4.y);
      g.closePath();
      g.fill();
    }
  }

  return canvas;
}

// ------------------------------ audio --------------------------------------

class EngineAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    this.osc = this.ctx.createOscillator();
    this.osc.type = 'sawtooth';
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 800;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.osc.connect(this.filter);
    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.osc.start();

    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = this.ctx.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;
    this.noiseFilter = this.ctx.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.frequency.value = 2000;
    this.noiseFilter.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.noise.connect(this.noiseFilter);
    this.noiseFilter.connect(this.skidGain);
    this.skidGain.connect(this.master);
    this.noise.start();
  }

  update(speedRatio, throttle, drifting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 45 + speedRatio * 170 + throttle * 15;
    this.osc.frequency.setTargetAtTime(f, t, 0.05);
    this.filter.frequency.setTargetAtTime(500 + speedRatio * 1800, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.035, t, 0.08);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
  }
}

// ------------------------------ game ---------------------------------------

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = new Track(CONTROL_POINTS);
    this.trackCanvas = prerenderTrack(this.track);
    this.skidCanvas = document.createElement('canvas');
    this.skidCanvas.width = WORLD.w;
    this.skidCanvas.height = WORLD.h;
    this.skidCtx = this.skidCanvas.getContext('2d');
    this.audio = new EngineAudio();
    this.keys = {};
    this.paused = false;
    this.cam = { x: WORLD.w / 2, y: WORLD.h / 2 };
    this.messageText = '';
    this.messageTimer = 0;
    this.dom = {
      lap: document.getElementById('hud-lap'),
      pos: document.getElementById('hud-pos'),
      time: document.getElementById('hud-time'),
      best: document.getElementById('hud-best'),
      speed: document.getElementById('hud-speed-value'),
      message: document.getElementById('message'),
      results: document.getElementById('results'),
    };
    this.bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.reset();
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      this.audio.ensure();
      this.keys[e.key.toLowerCase()] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) {
        e.preventDefault();
      }
      const k = e.key.toLowerCase();
      if (k === 'm') this.audio.toggleMute();
      if (k === 'p' || k === 'escape') this.paused = !this.paused;
      if (k === 'r' && this.state === 'racing' && !this.paused) this.player.respawn();
      if (k === 'enter' && this.state === 'finished') this.reset();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  reset() {
    this.cars = [
      new Car(this.track, { color: '#ff5252', isPlayer: true, name: 'You', grid: { s: 50, offset: 0 } }),
      new Car(this.track, { color: '#42a5f5', name: 'Blue', grid: { s: 110, offset: -28 } }),
      new Car(this.track, { color: '#ffd54a', name: 'Yellow', grid: { s: 110, offset: 28 } }),
    ];
    this.player = this.cars[0];
    this.raceTime = 0;
    this.state = 'countdown';
    this.countdownT = 3;
    this.paused = false;
    this.skidCtx.clearRect(0, 0, WORLD.w, WORLD.h);
    this.dom.results.classList.add('hidden');
    const pose = this.track.pointAtDistance(this.player.s);
    this.cam = { x: this.player.x, y: this.player.y };
  }

  setMessage(text, duration = 1) {
    this.messageText = text;
    this.messageTimer = duration;
  }

  playerInput() {
    const k = this.keys;
    const left = k['a'] || k['arrowleft'];
    const right = k['d'] || k['arrowright'];
    const up = k['w'] || k['arrowup'];
    const down = k['s'] || k['arrowdown'];
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      handbrake: !!k[' '],
    };
  }

  update(dt) {
    if (this.paused) return;
    if (this.messageTimer > 0) this.messageTimer -= dt;

    if (this.state === 'countdown') {
      this.countdownT -= dt;
      if (this.countdownT > 0) {
        this.setMessage(String(Math.ceil(this.countdownT)), 0.3);
      } else {
        this.state = 'racing';
        this.setMessage('GO!', 0.8);
      }
      return;
    }
    if (this.state === 'finished') return;

    this.raceTime += dt;
    const inputs = [this.playerInput(), autopilot(this.cars[1], 0.96), autopilot(this.cars[2], 0.92)];
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].update(dt, inputs[i], this.raceTime);
    }

    // Car-to-car collisions: positional separation.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.001 && dist < CAR_MIN_DIST) {
          const push = (CAR_MIN_DIST - dist) / 2;
          a.x -= (dx / dist) * push;
          a.y -= (dy / dist) * push;
          b.x += (dx / dist) * push;
          b.y += (dy / dist) * push;
        }
      }
    }

    for (const car of this.cars) this.drawSkids(car, inputs[this.cars.indexOf(car)]);

    if (this.player.lapEvent) {
      if (this.player.lap >= TOTAL_LAPS) {
        this.state = 'finished';
        this.showResults();
      } else if (this.player.lap === TOTAL_LAPS - 1) {
        this.setMessage('FINAL LAP!', 1.5);
      } else {
        this.setMessage(`LAP ${this.player.lap + 1}/${TOTAL_LAPS}`, 1.2);
      }
    }

    const p = this.player;
    this.audio.update(clamp(p.speed / MAX_SPEED, 0, 1), inputs[0].throttle,
      Math.abs(p.lateral) > 35 && p.speed > 50);
  }

  drawSkids(car, input) {
    const drifting = (input.handbrake && car.speed > 80) ||
      (Math.abs(car.lateral) > 35 && car.speed > 50);
    if (!drifting) return;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    this.skidCtx.fillStyle = 'rgba(25, 25, 28, 0.30)';
    for (const side of [-1, 1]) {
      const lx = -14;
      const ly = side * 9;
      const x = car.x + cos * lx - sin * ly;
      const y = car.y + sin * lx + cos * ly;
      this.skidCtx.beginPath();
      this.skidCtx.arc(x, y, 4.5, 0, Math.PI * 2);
      this.skidCtx.fill();
    }
  }

  showResults() {
    const ranked = [...this.cars].sort((a, b) => b.progress() - a.progress());
    const position = ranked.indexOf(this.player) + 1;
    const best = this.player.bestLap !== null ? formatTime(this.player.bestLap) : '--';
    this.dom.results.innerHTML =
      `<h2>Race finished — P${position}</h2>` +
      `Total time: ${formatTime(this.raceTime)}<br>` +
      `Best lap: ${best}<br>` +
      `Press Enter to race again`;
    this.dom.results.classList.remove('hidden');
  }

  updateHud() {
    const p = this.player;
    const ranked = [...this.cars].sort((a, b) => b.progress() - a.progress());
    const position = ranked.indexOf(p) + 1;
    const lapDisplay = Math.min(p.lap + 1, TOTAL_LAPS);
    this.dom.lap.textContent = `${lapDisplay}/${TOTAL_LAPS}`;
    this.dom.pos.textContent = `${position}/${this.cars.length}`;
    const lapTime = this.state === 'countdown' ? 0 : this.raceTime - p.lapStart;
    this.dom.time.textContent = formatTime(lapTime);
    this.dom.best.textContent = p.bestLap !== null ? formatTime(p.bestLap) : '--:--.--';
    this.dom.speed.textContent = String(Math.round(p.speed * 0.6));
    const message = this.paused ? 'Paused' : (this.messageTimer > 0 ? this.messageText : '');
    this.dom.message.textContent = message;
  }

  render(dt) {
    const ctx = this.ctx;
    const p = this.player;
    const targetX = p.x + p.vx * 0.3;
    const targetY = p.y + p.vy * 0.3;
    const t = 1 - Math.exp(-5 * dt);
    this.cam.x = lerp(this.cam.x, targetX, t);
    this.cam.y = lerp(this.cam.y, targetY, t);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.translate(this.canvas.width / 2 - this.cam.x, this.canvas.height / 2 - this.cam.y);
    ctx.drawImage(this.trackCanvas, 0, 0);
    ctx.drawImage(this.skidCanvas, 0, 0);
    for (const car of this.cars) drawCar(ctx, car);
  }

  frame(now) {
    const dt = Math.min((now - this.lastNow) / 1000 || 0.016, 0.05);
    this.lastNow = now;
    this.update(dt);
    this.render(dt);
    this.updateHud();
    requestAnimationFrame((n) => this.frame(n));
  }

  start() {
    this.lastNow = performance.now();
    requestAnimationFrame((n) => this.frame(n));
  }
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function init() {
  const canvas = document.getElementById('game');
  const game = new Game(canvas);
  game.start();
}

if (typeof window !== 'undefined') {
  window.addEventListener('load', init);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Track, Car, autopilot, angleDiff, clamp, formatTime,
    CONTROL_POINTS, TOTAL_LAPS, CHECKPOINTS, MAX_SPEED, ROAD_WIDTH, WORLD,
  };
}
