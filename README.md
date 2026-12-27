# Drift GP

A top-down arcade racing game that runs entirely in the browser. Plain HTML/CSS/JS
with a canvas 2D renderer — no dependencies, no build step, no network required.

## Play

Open `index.html` in any modern browser (double-click works, `file://` is fine).

- **WASD / Arrow keys** — accelerate, brake/reverse, steer
- **Space** — handbrake (kick the rear out for drifts)
- **R** — respawn on the track
- **P / Esc** — pause
- **M** — mute audio
- **Enter** — restart after finishing

Race 2 AI opponents over 3 laps. Checkpoints must be passed in order, so cutting
the course or reversing over the start line will not count a lap. Grass slows you
down; the red/white curbs mark the road edges.

## Tech notes

- Car physics: speed-sensitive yaw, quadratic + linear drag, lateral grip model
  with a handbrake drift mode, and reduced grip/deceleration on grass.
- Track: closed Catmull-Rom spline through hand-placed control points, prerendered
  once to an offscreen canvas (asphalt, curbs, checkered start line).
- Lap validation: 8 checkpoints plus start-line crossing direction detection.
- Audio: WebAudio engine note (pitch follows speed) and filtered-noise tire skid,
  both synthesized — no audio assets.
- Skid marks accumulate on a persistent offscreen canvas.

## Tests

The track, physics, autopilot and lap logic are DOM-free and covered by a headless
simulation test:

```sh
node tests/logic.test.js
```

It verifies track geometry, drives a full 3-lap race with the autopilot, checks
speed/offroad/lap-time sanity, and confirms that reversing over the start line
awards no lap.

A second suite stubs the DOM/canvas and drives real animation frames through the
full `Game` class (countdown, driving, pause, respawn, mute, HUD):

```sh
node tests/smoke.test.js
```

## 3D version

A Three.js-powered 3D racer lives in [`3d/`](3d/): chase camera, 3D car models
with steering/spinning wheels and body roll, red/white curbs, trees, and
instanced skid marks — with identical handling and lap rules. Open
`3d/index.html` in a WebGL-capable browser. Three.js r152 is vendored in
`3d/vendor/`, so it also works offline.

The 3D logic is DOM-free like the 2D version and has its own test suites:

```sh
node 3d/tests/logic.test.js
node 3d/tests/smoke.test.js

## Church website

The International Spiritual Healing Church website and admin CMS live in [`church/`](church/). See [the church deployment guide](church/README.md) for cPanel setup and role permissions. The game above is unchanged.
```
