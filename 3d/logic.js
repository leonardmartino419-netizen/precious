'use strict';

// ---------------------------------------------------------------------------
// Drift GP 3D — DOM-free game logic (track, car physics, autopilot).
// Classic script: exposes window.DriftLogic in the browser and module.exports
// in Node so the headless tests can require it. Keep in sync with the 2D
// version's logic in ../game.js — handling and lap rules are identical.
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

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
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

    const u0 = this.forwardSpeed();
    const speedFactor = clamp(Math.abs(u0) / 70, 0, 1) *
      (1 - 0.35 * clamp(Math.abs(u0) / MAX_SPEED, 0, 1));
    const yaw = input.steer * YAW_RATE * speedFactor *
      (input.handbrake ? 1.4 : 1) * (u0 < -1 ? -1 : 1);
    this.angle += yaw * dt;
    this.steerVisual = lerp(this.steerVisual, input.steer, 1 - Math.exp(-10 * dt));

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
      this.nextCheckpoint = 1;
    }
    this.lastS = this.s;
  }

  progress() {
    return this.lap * this.track.length + this.s;
  }
}

// ------------------------------ autopilot ----------------------------------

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

const DriftLogic = {
  Track, Car, autopilot, angleDiff, clamp, lerp, formatTime,
  CONTROL_POINTS, TOTAL_LAPS, CHECKPOINTS, MAX_SPEED, ROAD_WIDTH, WORLD,
  CAR_MIN_DIST,
};

if (typeof module !== 'undefined' && module.exports) module.exports = DriftLogic;
if (typeof window !== 'undefined') window.DriftLogic = DriftLogic;
