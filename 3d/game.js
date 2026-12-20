'use strict';

// ---------------------------------------------------------------------------
// Drift GP 3D — Three.js renderer. Game logic lives in logic.js
// (window.DriftLogic); this file handles the scene, car models, chase camera,
// input, audio and HUD. Plane coordinates (x, y) map to world (x, z); a car
// heading angle `a` maps to mesh.rotation.y = -a for models built facing +x.
// ---------------------------------------------------------------------------

(function () {
  const {
    Track, Car, autopilot, clamp, formatTime,
    CONTROL_POINTS, TOTAL_LAPS, MAX_SPEED, ROAD_WIDTH, WORLD, CAR_MIN_DIST,
  } = window.DriftLogic;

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

  // ------------------------------ models -------------------------------------

  function makeShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  function buildCarMesh(car, shadowTexture, wheelGeo) {
    const group = new THREE.Group();
    const tilt = new THREE.Group();
    group.add(tilt);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(44, 10, 22),
      new THREE.MeshStandardMaterial({ color: car.color, roughness: 0.35, metalness: 0.25 })
    );
    body.position.y = 9;
    tilt.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(18, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.6 })
    );
    cabin.position.set(-2, 18, 0);
    tilt.add(cabin);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(2, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xbfe3ff, roughness: 0.2 })
    );
    glass.position.set(8, 18, 0);
    tilt.add(glass);

    const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xfff3b0, emissiveIntensity: 0.6 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff5252, emissive: 0xff5252, emissiveIntensity: 0.5 });
    for (const side of [-1, 1]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), headMat);
      head.position.set(22, 9, side * 6);
      tilt.add(head);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), tailMat);
      tail.position.set(-22, 9, side * 6);
      tilt.add(tail);
    }

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
    const wheels = [];
    const frontPivots = [];
    for (const side of [-1, 1]) {
      const rear = new THREE.Mesh(wheelGeo, wheelMat);
      rear.position.set(-14, 5, side * 11);
      tilt.add(rear);
      wheels.push(rear);
      const pivot = new THREE.Group();
      pivot.position.set(14, 5, side * 11);
      const front = new THREE.Mesh(wheelGeo, wheelMat);
      pivot.add(front);
      tilt.add(pivot);
      wheels.push(front);
      frontPivots.push(pivot);
    }

    const shadowGeo = new THREE.PlaneGeometry(54, 30);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
    );
    shadow.position.y = 0.06;
    group.add(shadow);

    group.userData = { wheels, frontPivots, tilt, spin: 0 };
    return group;
  }

  // ------------------------------ track meshes -------------------------------

  function buildRoad(track) {
    const m = track.points.length;
    const half = ROAD_WIDTH / 2;
    const positions = [];
    const indices = [];
    for (let i = 0; i < m; i++) {
      const p = track.points[i];
      const n = track.normals[i];
      positions.push(p.x + n.x * half, 0.02, p.y + n.y * half);
      positions.push(p.x - n.x * half, 0.02, p.y - n.y * half);
    }
    for (let i = 0; i < m; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = ((i + 1) % m) * 2;
      const d = ((i + 1) % m) * 2 + 1;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x41434a, roughness: 0.95, side: THREE.DoubleSide });
    return new THREE.Mesh(geo, mat);
  }

  function buildCurbs(track) {
    const m = track.points.length;
    const half = ROAD_WIDTH / 2;
    const step = 4;
    const positions = [];
    const colors = [];
    const red = new THREE.Color(0xd32f2f);
    const white = new THREE.Color(0xf5f5f5);
    const edge = (i, side, extra) => {
      const p = track.points[i];
      const n = track.normals[i];
      return { x: p.x + n.x * side * (half + extra), z: p.y + n.y * side * (half + extra) };
    };
    const pushQuad = (a, b, c, d, color) => {
      for (const v of [a, b, c, a, c, d]) {
        positions.push(v.x, 0.03, v.z);
        colors.push(color.r, color.g, color.b);
      }
    };
    for (let i = 0; i < m; i += step) {
      const j = (i + step) % m;
      const color = Math.floor(i / step) % 2 === 0 ? red : white;
      for (const side of [1, -1]) {
        pushQuad(edge(i, side, 0), edge(j, side, 0), edge(j, side, 14), edge(i, side, 14), color);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
    return new THREE.Mesh(geo, mat);
  }

  function buildStartLine(track) {
    const c = document.createElement('canvas');
    c.width = 100;
    c.height = 20;
    const g = c.getContext('2d');
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 10; col++) {
        g.fillStyle = (r + col) % 2 === 0 ? '#f5f5f5' : '#181818';
        g.fillRect(col * 10, r * 10, 10, 10);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(ROAD_WIDTH, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 });
    const mesh = new THREE.Mesh(geo, mat);
    const p0 = track.points[0];
    const t0 = track.tangents[0];
    const a = Math.atan2(t0.y, t0.x);
    mesh.position.set(p0.x, 0.04, p0.y);
    mesh.rotation.y = -(a + Math.PI / 2);
    return mesh;
  }

  function buildTrees(track) {
    const count = 160;
    const trunkGeo = new THREE.CylinderGeometry(4, 5, 20, 6);
    trunkGeo.translate(0, 10, 0);
    const foliageGeo = new THREE.ConeGeometry(14, 36, 8);
    foliageGeo.translate(0, 38, 0);
    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 1 }),
      count
    );
    const foliage = new THREE.InstancedMesh(
      foliageGeo,
      new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 }),
      count
    );
    const half = ROAD_WIDTH / 2;
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < count * 20) {
      attempts++;
      const x = 60 + Math.random() * (WORLD.w - 120);
      const z = 60 + Math.random() * (WORLD.h - 120);
      if (track.nearest(x, z, null).dist < half + 35) continue;
      const s = 0.7 + Math.random() * 0.9;
      matrix.compose(new THREE.Vector3(x, 0, z), quat, new THREE.Vector3(s, s, s));
      trunks.setMatrixAt(placed, matrix);
      foliage.setMatrixAt(placed, matrix);
      placed++;
    }
    trunks.count = placed;
    foliage.count = placed;
    const group = new THREE.Group();
    group.add(trunks);
    group.add(foliage);
    return group;
  }

  function buildSkids(scene) {
    const geo = new THREE.PlaneGeometry(7, 7);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1c, transparent: true, opacity: 0.45, depthWrite: false });
    const mesh = new THREE.InstancedMesh(geo, mat, 800);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 800; i++) mesh.setMatrixAt(i, zero);
    scene.add(mesh);
    let index = 0;
    const m = new THREE.Matrix4();
    return {
      add(x, z) {
        m.makeTranslation(x, 0.035, z);
        mesh.setMatrixAt(index, m);
        index = (index + 1) % 800;
        mesh.instanceMatrix.needsUpdate = true;
      },
      reset() {
        for (let i = 0; i < 800; i++) mesh.setMatrixAt(i, zero);
        index = 0;
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ------------------------------ game ---------------------------------------

  class Game3D {
    constructor() {
      this.renderer = new THREE.WebGLRenderer({ antialias: true });
      this.renderer.setPixelRatio(window.devicePixelRatio || 1);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      document.body.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x87ceeb);
      this.scene.fog = new THREE.Fog(0x87ceeb, 500, 1500);
      this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 3000);

      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x446633, 0.9));
      const sun = new THREE.DirectionalLight(0xffffff, 1.4);
      sun.position.set(600, 900, 400);
      this.scene.add(sun);

      this.track = new Track(CONTROL_POINTS);

      const groundGeo = new THREE.PlaneGeometry(WORLD.w * 2, WORLD.h * 2);
      groundGeo.rotateX(-Math.PI / 2);
      const ground = new THREE.Mesh(
        groundGeo,
        new THREE.MeshStandardMaterial({ color: 0x3a6b35, roughness: 1 })
      );
      ground.position.set(WORLD.w / 2, -0.05, WORLD.h / 2);
      this.scene.add(ground);

      this.scene.add(buildRoad(this.track));
      this.scene.add(buildCurbs(this.track));
      this.scene.add(buildStartLine(this.track));
      this.scene.add(buildTrees(this.track));

      this.shadowTexture = makeShadowTexture();
      const wheelGeo = new THREE.CylinderGeometry(5, 5, 4, 16);
      wheelGeo.rotateX(Math.PI / 2);
      this.wheelGeo = wheelGeo;
      this.skids = buildSkids(this.scene);

      this.dom = {
        lap: document.getElementById('hud-lap'),
        pos: document.getElementById('hud-pos'),
        time: document.getElementById('hud-time'),
        best: document.getElementById('hud-best'),
        speed: document.getElementById('hud-speed-value'),
        message: document.getElementById('message'),
        results: document.getElementById('results'),
      };
      this.keys = {};
      this.paused = false;
      this.audio = new EngineAudio();
      this.carMeshes = new Map();
      this.camTarget = new THREE.Vector3();
      this.camLook = new THREE.Vector3();
      this.messageText = '';
      this.messageTimer = 0;

      this.bindInput();
      window.addEventListener('resize', () => this.onResize());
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

    onResize() {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    reset() {
      for (const mesh of this.carMeshes.values()) this.scene.remove(mesh);
      this.carMeshes.clear();
      this.cars = [
        new Car(this.track, { color: '#ff5252', isPlayer: true, name: 'You', grid: { s: 50, offset: 0 } }),
        new Car(this.track, { color: '#42a5f5', name: 'Blue', grid: { s: 110, offset: -28 } }),
        new Car(this.track, { color: '#ffd54a', name: 'Yellow', grid: { s: 110, offset: 28 } }),
      ];
      for (const car of this.cars) {
        const mesh = buildCarMesh(car, this.shadowTexture, this.wheelGeo);
        this.carMeshes.set(car, mesh);
        this.scene.add(mesh);
      }
      this.player = this.cars[0];
      this.raceTime = 0;
      this.state = 'countdown';
      this.countdownT = 3;
      this.paused = false;
      this.skids.reset();
      this.dom.results.classList.add('hidden');
      const a = this.player.angle;
      this.camera.position.set(this.player.x - Math.cos(a) * 95, 48, this.player.y - Math.sin(a) * 95);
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

      for (let i = 0; i < this.cars.length; i++) {
        const car = this.cars[i];
        const input = inputs[i];
        const drifting = (input.handbrake && car.speed > 80) ||
          (Math.abs(car.lateral) > 35 && car.speed > 50);
        if (drifting) {
          const cos = Math.cos(car.angle);
          const sin = Math.sin(car.angle);
          for (const side of [-1, 1]) {
            const lx = -14;
            const ly = side * 9;
            this.skids.add(car.x + cos * lx - sin * ly, car.y + sin * lx + cos * ly);
          }
        }
      }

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

    updateVisuals(dt) {
      for (const car of this.cars) {
        const mesh = this.carMeshes.get(car);
        mesh.position.set(car.x, 0, car.y);
        mesh.rotation.y = -car.angle;
        const data = mesh.userData;
        data.spin += car.forwardSpeed() * dt / 5;
        for (const w of data.wheels) w.rotation.z = data.spin;
        for (const pivot of data.frontPivots) pivot.rotation.y = -car.steerVisual * 0.45;
        data.tilt.rotation.x = clamp(car.lateral * 0.0025, -0.12, 0.12);
      }
      const p = this.player;
      const fx = Math.cos(p.angle);
      const fz = Math.sin(p.angle);
      this.camTarget.set(p.x - fx * 95, 48, p.y - fz * 95);
      this.camera.position.lerp(this.camTarget, 1 - Math.exp(-4 * dt));
      this.camLook.set(p.x + fx * 45, 6, p.y + fz * 45);
      this.camera.lookAt(this.camLook);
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

    frame(now) {
      const dt = Math.min((now - this.lastNow) / 1000 || 0.016, 0.05);
      this.lastNow = now;
      this.update(dt);
      this.updateVisuals(dt);
      this.renderer.render(this.scene, this.camera);
      this.updateHud();
      requestAnimationFrame((n) => this.frame(n));
    }

    start() {
      this.lastNow = performance.now();
      requestAnimationFrame((n) => this.frame(n));
    }
  }

  function init() {
    const game = new Game3D();
    game.start();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('load', init);
  }
})();
