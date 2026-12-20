'use strict';

// Headless verification of the DOM-free game logic: track geometry, car
// physics, autopilot drivability, lap/checkpoint counting and race finishing.
// Run with: node tests/logic.test.js

const assert = require('node:assert');
const {
  Track, Car, autopilot,
  CONTROL_POINTS, TOTAL_LAPS, MAX_SPEED,
} = require('../game.js');

const track = new Track(CONTROL_POINTS);

// --- Track geometry ---------------------------------------------------------
assert(track.length > 3000, `track length too short: ${track.length}`);
assert(track.points.length > 100, 'track has too few samples');
for (const p of track.points) {
  assert(Number.isFinite(p.x) && Number.isFinite(p.y), 'track point is not finite');
  assert(p.x > 0 && p.x < 2400 && p.y > 0 && p.y < 1800, `track point outside world: ${p.x},${p.y}`);
}

// pointAtDistance is the inverse of nearest() on the centerline.
for (const d of [0, 100, 1000, track.length / 2, track.length - 1]) {
  const pose = track.pointAtDistance(d);
  const info = track.nearest(pose.x, pose.y, null);
  const err = Math.min(Math.abs(info.s - d), track.length - Math.abs(info.s - d));
  assert(err < 15, `nearest/pointAtDistance mismatch at d=${d}: s=${info.s}`);
}

// Hint-based nearest matches a full search near the racing line.
for (const d of [0, 500, 1500, 2500, 3500]) {
  const pose = track.pointAtDistance(d);
  const full = track.nearest(pose.x + 10, pose.y + 10, null);
  const hinted = track.nearest(pose.x + 10, pose.y + 10, full.index);
  assert.strictEqual(hinted.index, full.index, `hint search mismatch at d=${d}`);
}

// --- Full race simulation ----------------------------------------------------
const cars = [
  new Car(track, { color: '#ff5252', isPlayer: true, name: 'You', grid: { s: 50, offset: 0 } }),
  new Car(track, { color: '#42a5f5', name: 'Blue', grid: { s: 110, offset: -28 } }),
  new Car(track, { color: '#ffd54a', name: 'Yellow', grid: { s: 110, offset: 28 } }),
];

const dt = 1 / 60;
let raceTime = 0;
let maxSpeedSeen = 0;
let offroadFrames = 0;
let totalFrames = 0;
let finishedAt = null;

for (let step = 0; step < 60 * 240; step++) {
  raceTime += dt;
  for (const car of cars) {
    const input = autopilot(car, car.isPlayer ? 1 : 0.94);
    car.update(dt, input, raceTime);
    assert(Number.isFinite(car.x) && Number.isFinite(car.y), `${car.name} position not finite`);
    assert(Number.isFinite(car.angle), `${car.name} angle not finite`);
    maxSpeedSeen = Math.max(maxSpeedSeen, car.speed);
    if (car.offroad) offroadFrames++;
    totalFrames++;
  }
  // Same positional collision resolution as the real game loop.
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist < 34) {
        const push = (34 - dist) / 2;
        a.x -= (dx / dist) * push;
        a.y -= (dy / dist) * push;
        b.x += (dx / dist) * push;
        b.y += (dy / dist) * push;
      }
    }
  }
  if (cars[0].lap >= TOTAL_LAPS) {
    finishedAt = raceTime;
    break;
  }
}

console.log(`Track length: ${track.length.toFixed(0)} units`);
console.log(`Max speed seen: ${maxSpeedSeen.toFixed(0)} u/s (cap ${MAX_SPEED})`);
console.log(`Offroad time: ${(100 * offroadFrames / totalFrames).toFixed(1)}%`);
for (const car of cars) {
  console.log(`${car.name}: laps=${car.lap} lapTimes=[${car.lapTimes.map((t) => t.toFixed(2)).join(', ')}] best=${car.bestLap !== null ? car.bestLap.toFixed(2) : '-'}`);
}

assert(maxSpeedSeen > 200, `cars never got up to speed (max ${maxSpeedSeen.toFixed(0)})`);
assert(maxSpeedSeen <= MAX_SPEED + 1, `speed exceeded cap: ${maxSpeedSeen}`);
assert(offroadFrames / totalFrames < 0.35, 'autopilot spends too much time offroad');
assert(finishedAt !== null, `player did not finish ${TOTAL_LAPS} laps within 240s (lap=${cars[0].lap})`);
assert.strictEqual(cars[0].lapTimes.length, TOTAL_LAPS, 'player lap count mismatch');
for (const car of cars) {
  assert(car.lap >= TOTAL_LAPS - 1, `${car.name} is not competitive (lap=${car.lap})`);
  for (const t of car.lapTimes) {
    assert(t > 5 && t < 120, `${car.name} has implausible lap time ${t}`);
  }
}

// --- Anti-cheat: reversing over the start line must not award a lap ----------
const cheater = new Car(track, { color: '#fff', name: 'Cheater', grid: { s: 50, offset: 0 } });
// Simulate a full valid lap first.
let t = 0;
for (let step = 0; step < 60 * 120 && cheater.lap < 1; step++) {
  t += dt;
  cheater.update(dt, autopilot(cheater, 1), t);
}
assert.strictEqual(cheater.lap, 1, 'cheater could not complete a valid lap');
// Teleport just after the line, then drive backwards across it.
const pose = track.pointAtDistance(30);
cheater.x = pose.x;
cheater.y = pose.y;
cheater.angle = Math.atan2(pose.tangent.y, pose.tangent.x) + Math.PI;
cheater.vx = 0;
cheater.vy = 0;
const info = track.nearest(cheater.x, cheater.y, null);
cheater.hint = info.index;
cheater.s = info.s;
cheater.lastS = info.s;
cheater.nextCheckpoint = 1;
const lapsBefore = cheater.lap;
for (let step = 0; step < 60 * 10; step++) {
  t += dt;
  cheater.update(dt, { throttle: 1, brake: 0, steer: 0, handbrake: false }, t);
}
assert.strictEqual(cheater.lap, lapsBefore, 'reversing over the start line awarded a lap');

console.log('\nAll logic tests passed.');
