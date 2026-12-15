// Inter-Sector Way Tower Travel controller and 3D data-stream FX.
// Restricts travel strictly to Surface Sector Way Towers (towerType === "WAY_TOWER",
// teal #00D4B4 smoke) across Forest (0), Desert (1), Ice (2), and Mountain (3).

const WT_TRIP = Object.freeze({ select: 10, confirm: 11, cancel: 12 });
const WT_SURFACE_SECTORS = Object.freeze([0, 1, 2, 3]);
const WT_READY_SEC = 3.0;
const WT_DROP_SEC = 1.5;
const WT_STREAM_SEC = 2.5;
const WT_ARRIVE_SEC = 1.8;
const WT_SECTOR_META = Object.freeze([
  { id: 0, key: "FOREST", tag: "Woodland", accent: "#39d98a" },
  { id: 1, key: "DESERT", tag: "Dunes", accent: "#f2b84b" },
  { id: 2, key: "ICE", tag: "Glacier", accent: "#62e8ff" },
  { id: 3, key: "MOUNTAIN", tag: "Peaks", accent: "#a88bff" },
]);
const WT_FORMATION = Object.freeze([
  [0, 0.35],
  [-1.25, -0.75],
  [1.25, -0.75],
  [-1.65, 0.85],
  [1.65, 0.85],
]);

function wtApertureOpen(state, age) {
  return (state === "WAY_TOWER_DROP" && age >= WT_DROP_SEC * 0.30) ||
    (state === "WAY_TOWER_ARRIVE" && age < WT_ARRIVE_SEC * 0.59);
}

function wtEase(x) {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
}

function wtResolveSector(input) {
  if (typeof input === "number" && Number.isInteger(input)) {
    return WT_SURFACE_SECTORS.includes(input) ? input : -1;
  }
  if (typeof input === "string") {
    const clean = input.trim().toUpperCase().replace(/\s+SECTOR$/, "");
    const hit = WT_SECTOR_META.find((m) => m.key === clean);
    if (hit) return hit.id;
    const byName = LY_SECTORS.findIndex((s, i) => i < 4 && s.name.toUpperCase().replace(/\s+SECTOR$/, "") === clean);
    return byName >= 0 ? byName : -1;
  }
  return -1;
}

class WayTowerTravelFX {
  constructor(seq) {
    this.seq = seq;
    this.st = seq.st;
    const T = THREE;

    // 1. Stage 1 / 3 Data Shaft Vortex (lives on st.scene around origin at LY_INTERIOR_Y)
    this.shaftRoot = new T.Group();
    this.shaftRoot.visible = false;
    this.shaftRoot.position.set(0, LY_INTERIOR_Y, 0);
    this.st.scene.add(this.shaftRoot);

    this.shaftMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: 3.4 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uSpeed;
        uniform float uIntensity;
        varying vec2 vUv;
        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }
        float digitMask(vec2 gv, float isOne) {
          vec2 c = gv - 0.5;
          float bar = step(abs(c.x), 0.10) * step(abs(c.y), 0.34);
          float serif = step(abs(c.x + 0.08), 0.12) * step(abs(c.y - 0.27), 0.06);
          float boxO = max(abs(c.x) / 0.24, abs(c.y) / 0.34);
          float ring = step(0.54, boxO) * step(boxO, 1.0);
          return mix(ring, max(bar, serif), isOne);
        }
        void main() {
          float col = vUv.x * 36.0;
          float row = vUv.y * 28.0 - uTime * uSpeed;
          vec2 cid = vec2(floor(col), floor(row));
          vec2 gv = fract(vec2(col, row));
          float bit = step(0.5, hash21(cid + floor(uTime * 3.0) * 0.17));
          float keep = step(0.32, hash21(vec2(cid.x, floor(cid.y * 0.33))));
          float glyph = digitMask(gv, bit) * keep;
          float colBeam = 0.45 + 0.55 * cos(col * 6.28318);
          float pulse = pow(0.5 + 0.5 * sin(vUv.y * 24.0 - uTime * 9.0 + cid.x), 4.0);
          float ringBand = 1.0 - smoothstep(0.02, 0.09, abs(fract(vUv.y * 12.0 - uTime * 1.4) - 0.5));
          float fade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
          vec3 teal = vec3(0.0, 0.831, 0.706);
          vec3 cyan = vec3(0.45, 0.99, 1.0);
          vec3 rgb = mix(teal, cyan, clamp(pulse * 0.6 + ringBand * 0.7, 0.0, 1.0));
          float alpha = clamp((glyph * (0.55 + 0.45 * colBeam) * (0.65 + 0.5 * pulse) + ringBand * 0.45) * fade * uIntensity, 0.0, 0.95);
          gl_FragColor = vec4(rgb, alpha);
          #include <colorspace_fragment>
        }
      `,
    });
    const shaftWall = new T.Mesh(new T.CylinderGeometry(7.8, 5.6, 52, 40, 1, true), this.shaftMat);
    shaftWall.position.y = -25.4;
    this.shaftRoot.add(shaftWall);

    this.coreMat = new T.MeshBasicMaterial({
      color: 0x62faff,
      transparent: true,
      opacity: 0.24,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const core = new T.Mesh(new T.CylinderGeometry(1.5, 0.85, 52, 24, 1, true), this.coreMat);
    core.position.y = -25.4;
    this.shaftRoot.add(core);

    this.ringMat = new T.MeshBasicMaterial({
      color: 0x00d4b4,
      transparent: true,
      opacity: 0.72,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    this.shaftRings = [];
    const ringGeo = new T.TorusGeometry(6.4, 0.085, 8, 48);
    ringGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new T.Mesh(ringGeo, this.ringMat);
      m.position.y = -2.2 - i * 4.4;
      m.scale.setScalar(1 - i * 0.035);
      this.shaftRoot.add(m);
      this.shaftRings.push(m);
    }

    // 2. Stage 2 Curved Glowing Data-Stream Tunnel (persists across async replaceWorld)
    this.streamRoot = new T.Group();
    this.streamRoot.visible = false;
    this.st.scene.add(this.streamRoot);

    this.curve = new T.CatmullRomCurve3([
      new T.Vector3(0, 1.5, 22),
      new T.Vector3(10.5, -3.2, -24),
      new T.Vector3(-12.5, 4.2, -76),
      new T.Vector3(5.5, -2.4, -126),
      new T.Vector3(0, 0.5, -172),
    ]);
    this.frames = this.curve.computeFrenetFrames(120, false);

    this.tunnelMat = new T.ShaderMaterial({
      side: T.BackSide,
      transparent: false,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: 9.5 },
        uBoost: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uSpeed;
        uniform float uBoost;
        varying vec2 vUv;
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float digitMask(vec2 gv, float isOne) {
          vec2 c = gv - 0.5;
          float bar = step(abs(c.x), 0.09) * step(abs(c.y), 0.34);
          float serif = step(abs(c.x + 0.08), 0.12) * step(abs(c.y - 0.27), 0.06);
          float boxO = max(abs(c.x) / 0.24, abs(c.y) / 0.34);
          float ring = step(0.55, boxO) * step(boxO, 1.0);
          return mix(ring, max(bar, serif), isOne);
        }
        void main() {
          float along = vUv.x * 46.0 - uTime * uSpeed;
          float around = vUv.y * 28.0;
          float laneWave = sin(vUv.y * 62.8318 + vUv.x * 18.0 - uTime * 3.2);
          float colMask = smoothstep(0.15, 0.85, 0.5 + 0.5 * cos(around * 6.28318));
          vec2 cellId = vec2(floor(along), floor(around));
          vec2 gv = fract(vec2(along, around));
          float bit = step(0.5, hash21(cellId + floor(uTime * 3.0) * 0.13));
          float keep = step(0.28, hash21(vec2(cellId.y, floor(cellId.x * 0.25))));
          float glyph = digitMask(gv, bit) * keep;
          float pulse = pow(0.5 + 0.5 * sin(vUv.x * 38.0 - uTime * (uSpeed * 1.45) + cellId.y * 1.7), 6.0);
          float v1 = abs(fract(vUv.y * 6.0 + 0.25 * sin(vUv.x * 24.0 - uTime * 2.4)) - 0.5);
          float vein1 = 1.0 - smoothstep(0.012, 0.058, v1);
          float v2 = abs(fract(vUv.y * 12.0 - 0.18 * cos(vUv.x * 36.0 + uTime * 1.9)) - 0.5);
          float vein2 = 1.0 - smoothstep(0.008, 0.036, v2);
          float veinPulse = pow(0.5 + 0.5 * sin(vUv.x * 52.0 - uTime * 16.0 + vUv.y * 12.566), 10.0);
          float grid = (1.0 - smoothstep(0.02, 0.08, abs(fract(vUv.x * 32.0 - uTime * 1.5) - 0.5))) * 0.28;

          vec3 baseCol = vec3(0.008, 0.055, 0.082);
          vec3 teal = vec3(0.0, 0.831, 0.706);
          vec3 cyan = vec3(0.384, 0.980, 1.0);
          vec3 whiteCyan = vec3(0.86, 1.0, 1.0);

          float depthFade = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
          vec3 col = baseCol;
          col += teal * glyph * colMask * (0.65 + 0.95 * pulse) * (1.0 + 0.45 * uBoost);
          col += cyan * (vein1 * (0.95 + 0.95 * veinPulse) + vein2 * 0.48 + grid);
          col += whiteCyan * (vein1 * veinPulse * 0.65 + pow(glyph * pulse, 2.0) * 0.4);
          col *= (0.45 + 0.55 * depthFade);
          col += teal * 0.06 * (0.5 + 0.5 * laneWave);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const tubeGeo = new T.TubeGeometry(this.curve, 108, 6.2, 24, false);
    this.tunnelMesh = new T.Mesh(tubeGeo, this.tunnelMat);
    this.streamRoot.add(this.tunnelMesh);

    // High-speed cyan/white energy streaks rushing along curve tangents
    const streakGeo = new T.BoxGeometry(0.045, 0.045, 2.6);
    this.streakMat = new T.MeshBasicMaterial({
      color: 0x9ffff8,
      transparent: true,
      opacity: 0.92,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    this.streaks = new T.InstancedMesh(streakGeo, this.streakMat, 64);
    this.streaks.frustumCulled = false;
    this.streamRoot.add(this.streaks);

    this.streamLight = new T.PointLight(0x52fff1, 2.6, 28, 1.4);
    this.streamRoot.add(this.streamLight);

    this._geos = [shaftWall.geometry, core.geometry, ringGeo, tubeGeo, streakGeo];
    this._mats = [this.shaftMat, this.coreMat, this.ringMat, this.tunnelMat, this.streakMat];
    this._dummy = new T.Object3D();
    this._p = new T.Vector3();
    this._t = new T.Vector3();
    this._n = new T.Vector3();
    this._b = new T.Vector3();
    this._up = new T.Vector3();
  }

  sampleCurve(u) {
    const s = clamp(u, 0, 1);
    this.curve.getPointAt(s, this._p);
    this.curve.getTangentAt(s, this._t).normalize();
    const idx = clamp(Math.round(s * (this.frames.normals.length - 1)), 0, this.frames.normals.length - 1);
    this._n.copy(this.frames.normals[idx]);
    this._b.copy(this.frames.binormals[idx]);
    return { pos: this._p, tan: this._t, norm: this._n, binorm: this._b };
  }

  update() {
    const s = this.seq, t = s.age, state = s.state;
    const drop = state === "WAY_TOWER_DROP";
    const arrive = state === "WAY_TOWER_ARRIVE";
    const stream = state === "WAY_TOWER_STREAM";

    const aperture = wtApertureOpen(state, t);
    if (this.st.lowerDisk) this.st.lowerDisk.visible = !aperture;
    if (this.st.lowerTravelDisk) this.st.lowerTravelDisk.visible = aperture;
    this.shaftRoot.visible = drop || arrive;
    if (this.shaftRoot.visible) {
      this.shaftMat.uniforms.uTime.value = this.st.elapsed;
      this.shaftMat.uniforms.uSpeed.value = drop ? 4.4 : -3.8;
      this.shaftMat.uniforms.uIntensity.value = drop ? 0.45 + 0.55 * wtEase(t / 0.55) : 1.0 - wtEase((t - 1.1) / 0.7);
      this.coreMat.opacity = drop ? 0.16 + 0.24 * wtEase(t / 1.0) : 0.34 * (1 - wtEase(t / 1.4));
      this.ringMat.opacity = drop ? 0.8 : 0.75 * (1 - wtEase(t / 1.5));
      for (let i = 0; i < this.shaftRings.length; i++) {
        const speed = drop ? 16 : -14;
        const yOff = (((i * 4.4 + this.st.elapsed * speed) % 44) + 44) % 44;
        this.shaftRings[i].position.y = -2.0 - yOff;
      }
    }

    this.streamRoot.visible = stream;
    if (stream) {
      this.tunnelMat.uniforms.uTime.value = this.st.elapsed;
      this.tunnelMat.uniforms.uBoost.value = wtEase(t / WT_STREAM_SEC);
      const count = this.streaks.count;
      const d = this._dummy;
      const targetPos = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const u = (((i / count) - (this.st.elapsed * 0.72 + (i % 7) * 0.08)) % 1 + 1) % 1;
        const { pos, tan, norm, binorm } = this.sampleCurve(u);
        const angle = i * 2.39996;
        const rad = 2.6 + (i % 5) * 0.62;
        d.position.copy(pos)
          .addScaledVector(norm, Math.cos(angle) * rad)
          .addScaledVector(binorm, Math.sin(angle) * rad);
        targetPos.copy(d.position).add(tan);
        d.lookAt(targetPos);
        d.scale.set(1, 1, 0.7 + (i % 4) * 0.45);
        d.updateMatrix();
        this.streaks.setMatrixAt(i, d.matrix);
      }
      this.streaks.instanceMatrix.needsUpdate = true;

      const uLead = 0.22 + 0.46 * wtEase(t / WT_STREAM_SEC);
      const { pos } = this.sampleCurve(uLead);
      this.streamLight.position.copy(pos).add(new THREE.Vector3(0, 1.8, 0));
    }
  }

  camera() {
    const s = this.seq, st = this.st, t = s.age, cam = st.cam;
    if (!s.locked || !cam) return false;
    const viewer = cameraWarrior(st) || st.warriors[st.meSeat] || st.warriors[0];
    if (!viewer) return false;

    if (s.state === "WAY_TOWER_DROP") {
      const u = clamp(t / WT_DROP_SEC, 0, 1);
      const easeIn = wtEase(u / 0.28);
      const dive = wtEase((u - 0.22) / 0.78);
      const desired = new THREE.Vector3(
        viewer.x * 0.38,
        viewer.y + lerp(2.6, 7.2, dive),
        lerp(viewer.z + 3.6, viewer.z * 0.45 + 2.4, dive)
      );
      const look = new THREE.Vector3(
        viewer.x * 0.75,
        viewer.y + 1.1 - 3.6 * dive,
        viewer.z - lerp(0.4, 1.25, dive)
      );
      cam.up.set(0, 1, 0);
      cam.position.copy(desired);
      cam.lookAt(look);
      if (easeIn < 1 && s.cameraFrom) {
        cam.position.lerp(s.cameraFrom.position, 1 - easeIn);
        cam.quaternion.slerp(s.cameraFrom.quaternion, 1 - easeIn);
      }
      const startFov = s.cameraFrom?.fov ?? 56;
      cam.fov = lerp(startFov, 74, dive);
      cam.updateProjectionMatrix();
      return true;
    }

    if (s.state === "WAY_TOWER_STREAM") {
      const u = wtEase(clamp(t / WT_STREAM_SEC, 0, 1));
      const uLead = 0.22 + 0.46 * u;
      const uCam = Math.max(0.06, uLead - 0.065);
      const uLook = Math.min(0.96, uLead + 0.14);
      const cAt = this.sampleCurve(uCam);
      const camPos = cAt.pos.clone();
      const camTan = cAt.tan.clone();
      const lAt = this.sampleCurve(uLook);
      const lookPos = lAt.pos.clone();

      // Bank camera gently around forward tangent into each S-curve turn
      const tanNow = camTan.clone();
      const tanAhead = this.curve.getTangentAt(Math.min(0.98, uCam + 0.08)).normalize();
      const turnX = tanAhead.x - tanNow.x;
      const bankAngle = clamp(-turnX * 1.45 + 0.09 * Math.sin(t * 2.2), -0.26, 0.26);
      this._up.set(0, 1, 0).applyAxisAngle(tanNow, bankAngle).normalize();
      this.seq.lastBankUp = this._up.clone();

      cam.up.copy(this._up);
      cam.position.copy(camPos).add(new THREE.Vector3(0, 1.45, 0));
      cam.lookAt(lookPos);
      cam.fov = lerp(60, 85, wtEase(clamp(t / (WT_STREAM_SEC * 0.85), 0, 1)));
      cam.updateProjectionMatrix();
      return true;
    }

    if (s.state === "WAY_TOWER_ARRIVE") {
      const u = clamp(t / WT_ARRIVE_SEC, 0, 1);
      const settleBlend = wtEase((u - 0.56) / 0.44);
      const upBlend = wtEase(u / 0.25);
      if (upBlend < 1 && this.seq.lastBankUp) {
        this._up.copy(this.seq.lastBankUp).lerp(new THREE.Vector3(0, 1, 0), upBlend).normalize();
        cam.up.copy(this._up);
      } else {
        cam.up.set(0, 1, 0);
      }
      const p = new THREE.Vector3(
        lerp(2.4, 0.72 * (st.shoulder || 1), wtEase(u)),
        lerp(LY_INTERIOR_Y - 1.2, LY_INTERIOR_Y + 2.25, wtEase(u / 0.68)),
        lerp(-3.8, -3.55, wtEase(u))
      );
      const look = new THREE.Vector3(0, viewer.y + 1.25, viewer.z + 5.5);
      cam.position.copy(p);
      cam.lookAt(look);
      const q = cam.quaternion.clone();
      let fov = lerp(82, viewer.vehicleT > 0 ? 62 : 56, wtEase((u - 0.35) / 0.65));
      if (settleBlend > 0) {
        updateCamera(st, 0, true);
        cam.position.lerp(p, 1 - settleBlend);
        cam.quaternion.slerp(q, 1 - settleBlend);
        const targetFov = viewer.vehicleT > 0 || (viewer.charId === 3 && viewer.abilityT > 0) ? 62 : 56;
        fov = lerp(fov, targetFov, settleBlend);
      }
      cam.fov = fov;
      cam.updateProjectionMatrix();
      return true;
    }
    return false;
  }

  dispose() {
    this.shaftRoot?.removeFromParent();
    this.streamRoot?.removeFromParent();
    this.streaks?.dispose();
    if (this.st.lowerDisk) this.st.lowerDisk.visible = true;
    if (this.st.lowerTravelDisk) this.st.lowerTravelDisk.visible = false;
    for (const g of this._geos || []) g?.dispose?.();
    for (const m of this._mats || []) m?.dispose?.();
    this._geos = [];
    this._mats = [];
  }
}

class WayTowerTravelSequence {
  constructor(st) {
    this.st = st;
    this.state = "IDLE";
    this.targetSector = null;
    this.originWorld = st.sector;
    this.origin = [0, 0, 0];
    this.serial = 0;
    this.start = st.elapsed || 0;
    this.initiatorSeat = null;
    this.autoPromptArmed = false;
    this.loading = false;
    this.changingWorld = false;
    this.lastBankUp = null;
    this.makeOverlay();
  }

  get age() { return Math.max(0, (this.st.elapsed || 0) - this.start); }
  get active() { return this.state !== "IDLE"; }
  get inStream() { return this.state === "WAY_TOWER_STREAM"; }
  get bypassPlatformFloor() { return this.state === "WAY_TOWER_DROP" || this.state === "WAY_TOWER_ARRIVE"; }
  get locked() {
    return this.loading || this.state === "WAY_TOWER_DROP" || this.state === "WAY_TOWER_STREAM" || this.state === "WAY_TOWER_ARRIVE";
  }
  get ownsClock() { return !this.st.spec && (this.st.isHost || this.st.mode === 0); }

  mount(saved) {
    const st = this.st;
    if (st.webgl && !this.art) this.art = new WayTowerTravelFX(this);
    if (saved && String(saved.state || "").startsWith("WAY_TOWER_")) {
      this.receive(saved, true);
    }
    this.pose();
  }

  connectedHumans() {
    const st = this.st;
    return (st.warriors || []).filter((w) => !w.ai && !w.gone && !["gone", "left"].includes(st.room?.st?.[w.addr]));
  }

  canUseWayTower(w) {
    const st = this.st;
    if (!st || !w || !w.alive || w.gone || w.corrupt || w.ai) return false;
    if (!canTravelBetweenLyokoSectors(st) || !st.worldReady) return false;
    if (st.sector >= 4 || st.carthage) return false;
    if (this.locked || st.travel?.locked) return false;
    if (!w.inTower || !isWayTowerSite(st, w.towerIndex)) return false;
    if (w.y > LY_INTERIOR_Y + 3 || w.liftTo != null) return false;
    return true;
  }

  onEnterWayTower(w) {
    if (!w || w.seat !== this.st.meSeat || this.st.spec) return;
    if (isWayTowerSite(this.st, w.towerIndex)) {
      this.autoPromptArmed = true;
    }
  }

  onExitWayTower(w) {
    if (!w || w.seat !== this.st.meSeat) return;
    this.autoPromptArmed = false;
    this.menu(false);
  }

  openSelector(force = false) {
    const st = this.st;
    const me = st.warriors?.[st.meSeat];
    if (!me || st.spec || (!force && !this.autoPromptArmed)) return false;
    if (!this.canUseWayTower(me) || this.state !== "IDLE") return false;
    this.menu(true);
    return true;
  }

  snapshot() {
    const st = this.st;
    const inStream = this.state === "WAY_TOWER_STREAM";
    const world = inStream && this.originWorld != null ? this.originWorld : st.sector;
    const target = this.state === "WAY_TOWER_ARRIVE" ? st.sector : this.targetSector;
    return {
      state: this.state === "IDLE" ? "SURFACE" : this.state,
      world,
      targetSector: target,
      serial: this.serial,
      age: Math.round(this.age * 1000),
      started: this.state !== "IDLE",
      origin: this.origin.slice(),
    };
  }

  onSurfaceSync(s) {
    if (!s || this.ownsClock) return;
    if (this.state !== "IDLE" && (s.serial ?? 0) >= this.serial && s.world === this.st.sector) {
      if (this.state === "WAY_TOWER_ARRIVE") this.pose(true);
      this.enter("IDLE", null, 0, s.serial);
    }
  }

  onMonSync(ms, restoring = false) {
    const st = this.st;
    const trip = ms?.mission?.travel;
    if (!trip || !String(trip.state || "").startsWith("WAY_TOWER_")) return false;
    if (!canTravelBetweenLyokoSectors(st)) return true;
    // Consume an obsolete travel snapshot before it can select or load a world.
    if (!restoring && (trip.serial ?? 0) < this.serial) return true;
    if (!st.worldReady) {
      if (!st.pendingMonSync || ms.t >= st.pendingMonSync.t) st.pendingMonSync = ms;
      return true;
    }
    this.receive(trip, restoring);
    if (trip.state === "WAY_TOWER_STREAM" && WT_SURFACE_SECTORS.includes(trip.targetSector) && st.sector !== trip.targetSector) {
      if (!this.loading) this.changeWorld(trip.targetSector, ms);
      return true;
    }
    if (trip.state === "WAY_TOWER_STREAM" && trip.world !== st.sector) return true;
    if (trip.state === "WAY_TOWER_ARRIVE" && st.sector !== trip.world) {
      if (!this.loading && trip.serial >= this.serial) this.changeWorld(trip.world, ms);
      return true;
    }
    return false;
  }

  receive(s, force = false) {
    if (!s || !canTravelBetweenLyokoSectors(this.st) || !String(s.state || "").startsWith("WAY_TOWER_")) return;
    const externalSerial = Math.max(s.serial || 0, this.serial);
    if (!force && (this.ownsClock || (s.serial ?? 0) < this.serial)) return;
    const changed = force || s.serial !== this.serial || s.state !== this.state || s.targetSector !== this.targetSector;
    if (s.state === "WAY_TOWER_STREAM" && WT_SURFACE_SECTORS.includes(s.world) && s.world !== s.targetSector) {
      this.originWorld = s.world;
    }
    if (Array.isArray(s.origin) && s.origin.length === 3) this.origin = s.origin.slice();
    if (changed) this.enter(s.state, s.targetSector, (s.age || 0) / 1000, externalSerial);
    else if (Math.abs(this.age - (s.age || 0) / 1000) > 0.14) this.start = (this.st.elapsed || 0) - (s.age || 0) / 1000;
  }

  nextSerial() {
    const s5Serial = this.st.travel?.serial || 0;
    this.serial = Math.max(this.serial, s5Serial) + 1;
    if (this.st.travel) this.st.travel.serial = this.serial;
    return this.serial;
  }

  enter(state, target = null, age = 0, serial = null) {
    const st = this.st;
    const prevState = this.state;
    if (prevState === "WAY_TOWER_ARRIVE" && state === "IDLE") {
      this.pose(true);
    }
    this.state = state;
    this.targetSector = target;
    if (serial != null) {
      this.serial = Math.max(this.serial, serial);
      if (st.travel) st.travel.serial = Math.max(st.travel.serial || 0, this.serial);
    } else {
      this.nextSerial();
    }
    this.start = (st.elapsed || 0) - age;
    this.menu(false);

    if (state === "WAY_TOWER_DROP") {
      this.originWorld = st.sector;
      if (st === LYOKO.state && st.box && typeof LYOKO.clearInputs === "function") LYOKO.clearInputs();
      st.ride = null;
      st.interactionHeld = false;
      st.actionHint = "";
      if (st.isHost && [LY_PHASE.grabbing, LY_PHASE.reaching].includes(st.mission?.phase) && typeof releaseCapture === "function") {
        releaseCapture(st, false);
      }
      const me = st.warriors?.[st.meSeat];
      if (st.cam) this.cameraFrom = st.cam.clone();
      this.origin = me ? [me.x, me.y, me.z] : [0, LY_INTERIOR_Y, 1.8];
      for (const w of missionEntities(st)) {
        const mounted = OWN_VEHICLE[w.charId] != null && w.vehicleT > 0;
        w.wayVehicle = {
          vehicleT: mounted ? 1 : 0,
          vehicleKind: w.vehicleKind ?? OWN_VEHICLE[w.charId],
          vehicleHp: mounted ? (w.vehicleHp > 0 ? w.vehicleHp : VEHICLE_MAX_HP) : 0,
        };
        w.wayFrom = { x: w.x, y: w.y, z: w.z, yaw: w.yaw || 0 };
        Object.assign(w, {
          liftTo: null,
          carthageTrip: null,
          passengerOf: null,
          rideCarrying: null,
          rideFalling: false,
          levitation: null,
          aiFlight: null,
          navRoute: null,
          vx: 0,
          vy: 0,
          vz: 0,
          aiSpeed: 0,
        });
        if (!w.corrupt) {
          w.inTower = true;
          w.towerIndex = 1;
        }
      }
    } else if (state === "WAY_TOWER_STREAM") {
      this.originWorld = this.originWorld != null && this.originWorld !== target ? this.originWorld : st.sector;
      for (const w of missionEntities(st)) {
        if (!w.wayVehicle) {
          const mounted = OWN_VEHICLE[w.charId] != null && w.vehicleT > 0;
          w.wayVehicle = {
            vehicleT: mounted ? 1 : 0,
            vehicleKind: w.vehicleKind ?? OWN_VEHICLE[w.charId],
            vehicleHp: mounted ? (w.vehicleHp > 0 ? w.vehicleHp : VEHICLE_MAX_HP) : 0,
          };
        }
      }
      if (this.ownsClock && st.sector !== target && !this.loading) {
        this.changeWorld(target);
      }
    } else if (state === "WAY_TOWER_ARRIVE") {
      this.originWorld = null;
      this.autoPromptArmed = false;
      const sec = LY_SECTORS[st.sector];
      if (sec && st.scene?.background) st.scene.background.setHex(sec.horizon);
      for (const w of missionEntities(st)) {
        if (w.alive && !w.gone && !w.corrupt) {
          w.inTower = true;
          w.towerIndex = 1;
        }
      }
    } else if (state === "IDLE") {
      this.originWorld = null;
      this.targetSector = null;
      this.initiatorSeat = null;
      this.lastBankUp = null;
      this.autoPromptArmed = false;
      if (st.cam) {
        st.cam.up.set(0, 1, 0);
      }
      if (st.scene) {
        if (st.skyMesh) st.skyMesh.visible = true;
        if (st.forestCanopy) st.forestCanopy.visible = true;
        const sec = LY_SECTORS[st.sector];
        if (sec) st.scene.background.setHex(sec.horizon);
      }
      for (const w of missionEntities(st)) {
        w.wayDivePitch = 0;
        if (w.model?.root) w.model.root.rotation.x = 0;
        if (w.wayVehicle && w.alive && !w.gone && !w.corrupt) {
          if (w.wayVehicle.vehicleT > 0 && OWN_VEHICLE[w.charId] != null) {
            w.vehicleT = 1;
            w.vehicleKind = w.wayVehicle.vehicleKind ?? OWN_VEHICLE[w.charId];
            w.vehicleHp = w.wayVehicle.vehicleHp > 0 ? w.wayVehicle.vehicleHp : VEHICLE_MAX_HP;
            w.flags |= FLAG_VEHICLE;
          }
        }
        w.wayVehicle = null;
        w.wayFrom = null;
      }
    }

    if (st.dom?.touch && typeof LYOKO?.syncTouchOverlay === "function") LYOKO.syncTouchOverlay();
    if (st.isHost && st.mode === 1) st.lastPost = -Infinity;
    this.pose();
  }

  request(kind, target = 0) {
    const st = this.st;
    const w = st.warriors?.[st.meSeat];
    if (st.spec || !w?.alive || this.locked || !canTravelBetweenLyokoSectors(st)) return;
    if (kind === WT_TRIP.select) {
      if (!WT_SURFACE_SECTORS.includes(target) || target === st.sector || !this.canUseWayTower(w)) return;
    }
    this.menu(false);
    if (this.ownsClock) this.accept(w, w, kind, target);
    else queueEv(st, { k: "sector_trip", by: w.seat, tgt: 255, v1: kind, v2: target, a: w.x, b: w.y, c: w.z });
  }

  accept(w, p, kind, target) {
    const st = this.st;
    if (!this.ownsClock || !canTravelBetweenLyokoSectors(st) || st.sector >= 4 || st.carthage) return;
    if (!w?.alive || w.gone || w.corrupt || !p) return;

    if (kind === WT_TRIP.cancel) {
      if (this.state === "WAY_TOWER_SELECT" && (w.seat === 0 || w.seat === this.initiatorSeat)) {
        this.enter("IDLE", null);
      }
      return;
    }

    if (kind === WT_TRIP.confirm) {
      if (this.state === "WAY_TOWER_SELECT" && w.seat === 0 && WT_SURFACE_SECTORS.includes(this.targetSector) && this.targetSector !== st.sector) {
        this.enter("WAY_TOWER_DROP", this.targetSector);
      }
      return;
    }

    if (kind !== WT_TRIP.select || this.state !== "IDLE") return;
    if (!Number.isInteger(target) || !WT_SURFACE_SECTORS.includes(target) || target === st.sector) return;

    // Enforce strict Way Tower eligibility for both local and remote requesters.
    if (!isWayTowerSite(st, 1)) return;
    if (p === w) {
      if (!this.canUseWayTower(w)) return;
    } else {
      const f = p.flags || 0;
      if (!(f & FLAG_ALIVE) || !(f & FLAG_INTERIOR) || !(f & FLAG_CLEAN_TOWER) || (p.y ?? LY_INTERIOR_Y) > LY_INTERIOR_Y + 3) return;
    }

    this.origin = [w.x, w.y, w.z];
    this.initiatorSeat = w.seat;
    if (this.connectedHumans().length > 1) {
      this.enter("WAY_TOWER_SELECT", target);
    } else {
      this.enter("WAY_TOWER_DROP", target);
    }
  }

  startTravel(target, immediate = false) {
    const st = this.st;
    if (!this.ownsClock || !canTravelBetweenLyokoSectors(st) || st.sector >= 4 || st.carthage || !isWayTowerSite(st, 1)) return false;
    if (!Number.isInteger(target) || !WT_SURFACE_SECTORS.includes(target) || target === st.sector) return false;
    const me = st.warriors?.[st.meSeat];
    if (!me?.alive) return false;
    if (!me.inTower || !isWayTowerSite(st, me.towerIndex)) {
      Object.assign(me, {
        inTower: true,
        towerIndex: 1,
        x: 0,
        y: LY_INTERIOR_Y,
        z: 1.8,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.PI,
        pitch: 0,
        liftTo: null,
      });
      resolveActorMotion(st, me, actorPosition(me));
      me.flags = (me.flags & ~(FLAG_INTERIOR | FLAG_CLEAN_TOWER)) | FLAG_INTERIOR | FLAG_CLEAN_TOWER;
    }
    this.origin = [me.x, me.y, me.z];
    this.initiatorSeat = me.seat;
    this.menu(false);
    if (!immediate && this.connectedHumans().length > 1) {
      this.enter("WAY_TOWER_SELECT", target);
    } else {
      this.enter("WAY_TOWER_DROP", target);
    }
    return true;
  }

  tick() {
    const st = this.st;
    const t = this.age;
    const host = this.ownsClock;
    if (st.matchOver) return;
    if (host && this.state === "WAY_TOWER_SELECT" && !canTravelBetweenLyokoSectors(st)) {
      this.enter("IDLE", null);
      return;
    }

    if (this.state === "IDLE") {
      if (!st.spec && st.worldReady && !this.loading) {
        const me = st.warriors?.[st.meSeat];
        if (this.canUseWayTower(me)) {
          if (me.z > 3.4) this.autoPromptArmed = true;
          else if (this.autoPromptArmed && me.z < 2.4 && Math.hypot(me.x, me.z) < 6.2) {
            this.autoPromptArmed = false;
            this.openSelector(true);
          }
        } else if (this.panel && !this.panel.hidden) {
          this.menu(false);
        }
      }
      return;
    }

    if (host && !this.loading) {
      if (this.state === "WAY_TOWER_SELECT" && t >= WT_READY_SEC) {
        this.enter("WAY_TOWER_DROP", this.targetSector);
      } else if (this.state === "WAY_TOWER_DROP" && t >= WT_DROP_SEC) {
        this.enter("WAY_TOWER_STREAM", this.targetSector);
      } else if (this.state === "WAY_TOWER_STREAM" && t >= WT_STREAM_SEC && st.worldReady && st.sector === this.targetSector) {
        this.enter("WAY_TOWER_ARRIVE", this.targetSector);
      } else if (this.state === "WAY_TOWER_ARRIVE" && t >= WT_ARRIVE_SEC) {
        this.enter("IDLE");
      }
    }
    this.pose();
  }

  pose(settle = false) {
    const st = this.st;
    if (this.state === "IDLE" || this.state === "WAY_TOWER_SELECT") return;
    const t = settle ? 10 : this.age;
    const team = missionEntities(st).filter((w) => w.alive && !w.gone && !w.corrupt);

    if (this.state === "WAY_TOWER_DROP") {
      const u = clamp(t / WT_DROP_SEC, 0, 1);
      team.forEach((w, idx) => {
        const [fx, fz] = WT_FORMATION[idx] || [0, 0];
        const from = w.wayFrom || w;
        const veh = w.wayVehicle;
        const mounted = !!(veh?.vehicleT > 0 && OWN_VEHICLE[w.charId] != null);
        w.remote = null;
        w.inTower = true;
        w.towerIndex = 1;
        w.vx = 0;
        w.vz = 0;
        w.vehicleT = mounted ? 1 : 0;
        if (mounted) {
          w.vehicleKind = veh.vehicleKind ?? OWN_VEHICLE[w.charId];
          w.vehicleHp = veh.vehicleHp > 0 ? veh.vehicleHp : VEHICLE_MAX_HP;
        }
        const theta = idx === 0 ? 0 : (idx - 1) * 0.72 - 1.08;
        const rimR = 4.9 + (idx > 0 ? 0.45 : 0);
        const dropR = 6.8;
        const startX = from.x ?? fx;
        const startZ = from.z ?? 1.8 + fz;
        const edgeX = Math.sin(theta) * rimR;
        const edgeZ = -Math.cos(theta) * rimR;
        const shaftX = Math.sin(theta) * lerp(dropR, 1.35 + fx * 0.4, wtEase((u - 0.34) / 0.66));
        const shaftZ = -Math.cos(theta) * lerp(dropR, 1.35 + fz * 0.4, wtEase((u - 0.34) / 0.66));
        if (u < 0.34) {
          const hop = u / 0.34;
          const k = wtEase(hop);
          w.x = lerp(startX, edgeX, k);
          w.z = lerp(startZ, edgeZ, k);
          w.y = LY_INTERIOR_Y + Math.sin(hop * Math.PI) * 1.15;
          w.wayDivePitch = lerp(0, 0.35, k);
        } else {
          const fall = clamp((u - 0.34) / 0.66, 0, 1);
          const f2 = fall * fall;
          w.x = lerp(edgeX, shaftX, wtEase(fall));
          w.z = lerp(edgeZ, shaftZ, wtEase(fall));
          w.y = LY_INTERIOR_Y - 28.0 * f2;
          w.vy = -42 * fall;
          w.wayDivePitch = lerp(0.35, 0.78, wtEase(fall));
        }
        w.yaw = 0;
        w.facing = Math.PI;
        w.pitch = -0.75 * u;
        w.grounded = false;
        w.flags = FLAG_ALIVE | FLAG_INTERIOR | FLAG_CLEAN_TOWER | (mounted ? FLAG_VEHICLE : 0);
      });
      return;
    }

    if (this.state === "WAY_TOWER_STREAM") {
      const u = wtEase(clamp(t / WT_STREAM_SEC, 0, 1));
      const sLead = 0.22 + 0.46 * u;
      let basePos, baseTan, baseRight;
      if (this.art) {
        const s = this.art.sampleCurve(sLead);
        basePos = s.pos.clone();
        baseTan = s.tan.clone();
        baseRight = new THREE.Vector3().crossVectors(baseTan, new THREE.Vector3(0, 1, 0)).normalize();
      } else {
        basePos = { x: 0, y: 0, z: -40 - u * 80 };
        baseTan = { x: 0, y: 0, z: -1 };
        baseRight = { x: 1, y: 0, z: 0 };
      }
      const streamYaw = Math.atan2(-baseTan.x, -baseTan.z);
      team.forEach((w, idx) => {
        const [fx, fz] = WT_FORMATION[idx] || [0, 0];
        const veh = w.wayVehicle;
        const mounted = !!(veh?.vehicleT > 0 && OWN_VEHICLE[w.charId] != null);
        const bob = Math.sin(t * 4.5 + idx * 1.1) * 0.16;
        w.remote = null;
        w.x = basePos.x + baseRight.x * fx * 1.4 - baseTan.x * fz * 1.9;
        w.y = basePos.y - 0.55 + bob + (idx > 2 ? 0.5 : 0);
        w.z = basePos.z + baseRight.z * fx * 1.4 - baseTan.z * fz * 1.9;
        w.vx = baseTan.x * 28;
        w.vy = baseTan.y * 28;
        w.vz = baseTan.z * 28;
        w.yaw = streamYaw;
        w.facing = streamYaw + Math.PI;
        w.pitch = 0;
        w.wayDivePitch = mounted ? 0.14 : 0.48;
        w.grounded = false;
        w.vehicleT = mounted ? 1 : 0;
        if (mounted) {
          w.vehicleKind = veh.vehicleKind ?? OWN_VEHICLE[w.charId];
          w.vehicleHp = veh.vehicleHp > 0 ? veh.vehicleHp : VEHICLE_MAX_HP;
        }
        w.flags = FLAG_ALIVE | (mounted ? FLAG_VEHICLE : 0);
      });
      return;
    }

    if (this.state === "WAY_TOWER_ARRIVE") {
      const u = settle ? 1 : clamp(t / WT_ARRIVE_SEC, 0, 1);
      team.forEach((w, idx) => {
        const [fx, fz] = WT_FORMATION[idx] || [0, 0];
        const veh = w.wayVehicle;
        const mounted = !!(veh?.vehicleT > 0 && OWN_VEHICLE[w.charId] != null);
        const landX = fx * 0.85;
        const landZ = 1.8 + fz * 0.75;
        w.remote = null;
        w.inTower = true;
        w.towerIndex = 1;
        w.vx = 0;
        w.vy = 0;
        w.vz = 0;
        w.vehicleT = mounted ? 1 : 0;
        if (mounted) {
          w.vehicleKind = veh.vehicleKind ?? OWN_VEHICLE[w.charId];
          w.vehicleHp = veh.vehicleHp > 0 ? veh.vehicleHp : VEHICLE_MAX_HP;
        }
        if (u < 0.62) {
          const launch = clamp(u / 0.62, 0, 1);
          const k = wtEase(launch);
          w.x = lerp(landX * 0.45, landX, k);
          w.z = lerp(-0.6, landZ, k);
          w.y = LY_INTERIOR_Y - 15.0 * (1 - k) + Math.sin(launch * Math.PI) * 1.15;
          w.wayDivePitch = lerp(-0.22, 0.08, k);
          w.grounded = false;
        } else {
          const touch = clamp((u - 0.62) / 0.38, 0, 1);
          w.x = landX;
          w.z = landZ;
          w.y = LY_INTERIOR_Y + Math.sin((1 - touch) * Math.PI * 0.5) * 0.48 * (1 - touch);
          if (touch >= 0.8) w.y = LY_INTERIOR_Y;
          w.wayDivePitch = lerp(0.08, 0, wtEase(touch));
          w.grounded = touch >= 0.65;
        }
        w.yaw = Math.PI;
        w.facing = 0;
        w.pitch = 0;
        w.flags = FLAG_ALIVE | FLAG_INTERIOR | FLAG_CLEAN_TOWER |
          (w.grounded ? FLAG_GROUNDED : 0) | (mounted ? FLAG_VEHICLE : 0);
      });
    }
  }

  capturePersistenceSnapshot() {
    const st = this.st;
    const cloneSeats = (seats) => (seats || []).map((s) => ({ ...s }));
    return {
      freeRoam: !!st.freeRoam,
      deactivated: !!st.deactivated,
      teamScore: st.teamScore || 0,
      wave: st.wave || 1,
      towerPct: st.towerPct ?? 100,
      mission: st.mission ? {
        phase: st.mission.phase,
        encounter: st.mission.encounter,
        unlockAt: st.mission.unlockAt,
        target: st.mission.target,
        divert: !!st.mission.divert,
        converted: (st.mission.converted || []).slice(),
        roster: st.mission.roster ? {
          used: st.mission.roster.used,
          ver: st.mission.roster.ver,
          seats: cloneSeats(st.mission.roster.seats),
        } : null,
      } : null,
      warriors: (st.warriors || []).map((w) => {
        const mounted = (w.wayVehicle?.vehicleT ?? w.vehicleT) > 0 && OWN_VEHICLE[w.charId] != null;
        return {
          seat: w.seat,
          charId: w.charId,
          hp: w.hp,
          alive: !!w.alive,
          respawnT: w.respawnT || 0,
          gone: !!w.gone,
          corrupt: !!w.corrupt,
          score: w.score || 0,
          kills: w.kills || 0,
          deaths: w.deaths || 0,
          cooldown: w.cooldown || 0,
          fireCd: w.fireCd || 0,
          vehicleT: mounted ? 1 : 0,
          vehicleKind: w.wayVehicle?.vehicleKind ?? w.vehicleKind ?? OWN_VEHICLE[w.charId],
          vehicleHp: mounted ? ((w.wayVehicle?.vehicleHp ?? w.vehicleHp) || VEHICLE_MAX_HP) : 0,
        };
      }),
      ally: st.allyAelita ? {
        hp: st.allyAelita.hp,
        alive: !!st.allyAelita.alive,
        corrupt: !!st.allyAelita.corrupt,
        cooldown: st.allyAelita.cooldown || 0,
        fireCd: st.allyAelita.fireCd || 0,
      } : null,
    };
  }

  replaceWorld(sector) {
    const st = this.st;
    if (st.travel) {
      st.travel.replaceWorld(sector);
      st.travel.loading = false;
      st.travel.state = "SURFACE";
      st.travel.targetSector = null;
      st.travel.serial = Math.max(st.travel.serial || 0, this.serial);
    } else {
      st.sector = sector;
    }
    this.art?.update();
  }

  onWorldRebuilt() {
    const st = this.st;
    const saved = this.persisted;
    if (!saved) return;

    st.freeRoam = saved.freeRoam;
    st.deactivated = saved.deactivated;
    st.teamScore = saved.teamScore;
    st.wave = saved.wave;
    st.towerPct = saved.towerPct;

    for (let i = 0; i < (st.warriors || []).length; i++) {
      const w = st.warriors[i];
      const sw = saved.warriors[i];
      if (!w || !sw) continue;
      const charChanged = w.charId !== sw.charId;
      Object.assign(w, {
        charId: sw.charId,
        hp: sw.hp,
        alive: sw.alive,
        respawnT: sw.respawnT,
        gone: sw.gone,
        corrupt: sw.corrupt,
        score: sw.score,
        kills: sw.kills,
        deaths: sw.deaths,
        cooldown: sw.cooldown,
        fireCd: sw.fireCd,
        vehicleT: sw.vehicleT,
        vehicleKind: sw.vehicleKind,
        vehicleHp: sw.vehicleHp,
        wayVehicle: { vehicleT: sw.vehicleT, vehicleKind: sw.vehicleKind, vehicleHp: sw.vehicleHp },
        inTower: !sw.corrupt,
        towerIndex: 1,
        liftTo: null,
        navRoute: null,
      });
      w.flags = (w.alive ? FLAG_ALIVE : 0) |
        (w.inTower ? FLAG_INTERIOR | FLAG_CLEAN_TOWER : 0) |
        (w.vehicleT > 0 ? FLAG_VEHICLE : 0);
      if (charChanged && st.webgl && typeof disposeEntityModel === "function" && typeof loadEntityModel === "function") {
        disposeEntityModel(st, w);
        w.disposed = false;
        loadEntityModel(st, w);
      }
    }

    if (st.allyAelita && saved.ally) {
      Object.assign(st.allyAelita, {
        hp: saved.ally.hp,
        alive: saved.ally.alive,
        corrupt: saved.ally.corrupt,
        cooldown: saved.ally.cooldown, fireCd: saved.ally.fireCd,
        brain: null, aiFlight: null, abilityT: 0,
        inTower: !saved.ally.corrupt,
        towerIndex: 1,
        navRoute: null,
      });
      if (saved.ally.corrupt && st.towers?.[1]) {
        st.allyAelita.inTower = false;
        st.allyAelita.x = st.towers[1].x;
        st.allyAelita.y = st.towers[1].y;
        st.allyAelita.z = st.towers[1].z + 8;
      }
    }

    if (st.mission && saved.mission) {
      if (saved.mission.roster) st.mission.roster = saved.mission.roster;
      st.mission.converted = (saved.mission.converted || []).slice();
      st.mission.divert = saved.mission.divert;
      st.mission.age = 0;
      st.mission.encounter = saved.mission.encounter;
      st.mission.unlockAt = saved.mission.unlockAt;
      if (saved.freeRoam || saved.deactivated) {
        st.deactivated = true;
        st.mission.phase = LY_PHASE.clear;
        st.mission.target = 255;
        if (st.towers?.[0]) st.towers[0].activated = false;
        st.monsters = [];
      } else {
        st.mission.phase = [LY_PHASE.possessed, LY_PHASE.clear].includes(saved.mission.phase) ? saved.mission.phase : LY_PHASE.waiting;
        st.mission.target = saved.mission.phase === LY_PHASE.possessed ? saved.mission.target : 255;
        if (st.isHost && st.mode === 1 && !st.monsters.length && typeof spawnMonstersForWave === "function") {
          spawnMonstersForWave(st, st.wave);
        }
      }
    }
    if (typeof syncTowerSmokeColors === "function") syncTowerSmokeColors(st);
    this.pose();
    this.persisted = null;
  }

  async changeWorld(sector, packet = null) {
    const st = this.st;
    if (this.loading || sector === st.sector || !WT_SURFACE_SECTORS.includes(sector) || !canTravelBetweenLyokoSectors(st)) return;
    this.loading = true;
    this.changingWorld = true;
    this.persisted = this.capturePersistenceSnapshot();
    st.worldReady = false;
    if (packet) st.pendingMonSync = packet;
    this.flash(0.35);
    try {
      await openLyokoWorld(st, {}, sector);
      if (LYOKO.state !== st) return;
      this.loading = false;
      this.changingWorld = false;
      if (st.cam && this.state === "WAY_TOWER_STREAM") {
        // Keep stream tunnel background deep cyber-teal until ARRIVE flash clears.
        st.scene?.background?.setHex(0x011319);
      }
      this.pose();
      st.lastFrame = performance.now();
      st.lastPost = -Infinity;
    } catch (error) {
      if (LYOKO.state !== st) return;
      this.loading = false;
      this.changingWorld = false;
      this.persisted = null;
      console.warn("[Way Tower] Sector load failed", error);
      this.flash(0);
      st.worldReady = true;
      st.pendingMonSync = null;
      this.enter("IDLE", null, 0, this.nextSerial());
      if (st.dom?.banner) {
        st.dom.banner.hidden = false;
        st.dom.banner.textContent = "Way Tower sector transfer failed. Try again.";
      }
    }
  }

  camera() {
    return this.art?.camera() ?? false;
  }

  flash(k) {
    if (this.warp) this.warp.style.opacity = String(clamp(k, 0, 1));
  }

  display() {
    const st = this.st;
    const t = this.age;
    if (this.panel && !this.panel.hidden && !this.canUseWayTower(st.warriors?.[st.meSeat])) {
      this.menu(false);
    }

    // Co-Op Ready Check Banner (WAY_TOWER_SELECT)
    if (this.readyBox) {
      const selecting = this.state === "WAY_TOWER_SELECT";
      this.readyBox.hidden = !selecting;
      if (selecting) {
        const destName = LY_SECTORS[this.targetSector]?.name || "Surface Sector";
        const rem = Math.max(0, WT_READY_SEC - t);
        const humans = this.connectedHumans();
        const readyCount = humans.filter((w) => w.inTower && isWayTowerSite(st, w.towerIndex)).length;
        const pct = Math.round(clamp(1 - rem / WT_READY_SEC, 0, 1) * 100);
        this.readyBox.querySelector(".wt-dest").textContent = `WAY TOWER TRANSIT → ${destName}`;
        this.readyBox.querySelector(".wt-timer").textContent = `Team diving into data shaft in ${rem.toFixed(1)}s… (${readyCount}/${humans.length} gathered)`;
        this.readyBox.querySelector(".wt-fill").style.width = `${pct}%`;
        const btnConfirm = this.readyBox.querySelector("[data-wt-confirm]");
        const btnCancel = this.readyBox.querySelector("[data-wt-cancel]");
        if (btnConfirm) btnConfirm.hidden = !this.ownsClock;
        if (btnCancel) btnCancel.hidden = !this.ownsClock && st.meSeat !== this.initiatorSeat;
      }
    }

    // Flight stage HUD banner & speed vignette during 3-stage animation
    const targetName = LY_SECTORS[this.targetSector]?.name || "";
    const bannerMap = {
      WAY_TOWER_DROP: `WAY TOWER · DATA SHAFT DESCENT → ${targetName}`,
      WAY_TOWER_STREAM: `DATA STREAM TRANSIT · ${targetName}`,
      WAY_TOWER_ARRIVE: `WAY TOWER EMERGENCE · ${targetName}`,
    };
    if (this.label) {
      this.label.hidden = !this.locked;
      if (this.locked && bannerMap[this.state] && this.label.textContent !== bannerMap[this.state]) {
        this.label.textContent = bannerMap[this.state];
      }
      st.dom?.roomEl?.classList.toggle("is-way-travelling", !!this.locked);
    }

    if (this.vignette) {
      let vig = 0;
      if (this.state === "WAY_TOWER_DROP") vig = 0.25 + 0.65 * wtEase(t / WT_DROP_SEC);
      else if (this.state === "WAY_TOWER_STREAM") vig = 0.72 + 0.2 * Math.sin(t * 9);
      else if (this.state === "WAY_TOWER_ARRIVE") vig = 0.55 * (1 - wtEase(t / 0.85));
      this.vignette.style.opacity = String(clamp(vig, 0, 1));
    }

    let flash = 0;
    if (this.state === "WAY_TOWER_DROP") {
      flash = 0.65 * wtEase((t - (WT_DROP_SEC - 0.28)) / 0.28);
    } else if (this.state === "WAY_TOWER_STREAM") {
      flash = 0.55 * (1 - wtEase(t / 0.26));
      if (this.loading && t >= WT_STREAM_SEC) flash = Math.max(flash, 0.35);
    } else if (this.state === "WAY_TOWER_ARRIVE") {
      flash = 1.0 - wtEase(t / 0.52);
    }
    this.flash(flash);

    if (st.dom?.touch && this.wasLocked !== this.locked && typeof LYOKO?.syncTouchOverlay === "function") {
      LYOKO.syncTouchOverlay();
    }
    this.wasLocked = this.locked;
    this.art?.update();
  }

  makeOverlay() {
    const st = this.st;
    if (!st.dom?.roomEl) return;
    const el = document.createElement("div");
    el.className = "ly-way-transit";
    el.innerHTML =
      '<div class="ly-way-flash"></div>' +
      '<div class="ly-way-vignette"></div>' +
      '<div class="ly-way-pill" hidden aria-live="polite"></div>' +
      '<div class="ly-way-panel" hidden role="dialog" aria-label="Way Tower Surface Sector selector"></div>' +
      '<div class="ly-way-ready" hidden role="status" aria-live="polite">' +
      '  <div class="wt-dest">WAY TOWER TRANSIT</div>' +
      '  <div class="wt-timer">Preparing dive…</div>' +
      '  <div class="wt-bar"><i class="wt-fill"></i></div>' +
      '  <div class="wt-acts">' +
      '    <button type="button" data-wt-confirm>Dive Now</button>' +
      '    <button type="button" data-wt-cancel>Cancel</button>' +
      '  </div>' +
      '</div>';
    st.dom.roomEl.append(el);
    this.rootEl = el;
    this.warp = el.children[0];
    this.vignette = el.children[1];
    this.label = el.children[2];
    this.panel = el.children[3];
    this.readyBox = el.children[4];

    this.panel.onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-wt-sector")) this.request(WT_TRIP.select, +btn.dataset.wtSector);
      else this.menu(false);
    };
    this.readyBox.onclick = (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-wt-confirm")) this.request(WT_TRIP.confirm, 0);
      else if (btn.hasAttribute("data-wt-cancel")) this.request(WT_TRIP.cancel, 0);
    };
  }

  renderMenuButtons() {
    if (!this.panel) return;
    const st = this.st;
    const cur = LY_SECTORS[st.sector]?.name || "Surface";
    const others = WT_SURFACE_SECTORS.filter((id) => id !== st.sector);
    const note = this.connectedHumans().length > 1
      ? `Current: ${esc(cur)} · Squad ready check (3s) brings everyone together.`
      : `Current: ${esc(cur)} · Way Towers connect Surface Sectors (vehicles & HP preserved).`;
    const btns = others.map((id, idx) => {
      const sec = LY_SECTORS[id];
      const meta = WT_SECTOR_META[id];
      return `<button type="button" data-wt-sector="${id}" style="--wt-accent:${meta.accent}">` +
        `<b>${idx + 1}</b><span>${esc(sec.name)}</span><small>${esc(meta.tag)}</small></button>`;
    }).join("");
    this.panel.innerHTML =
      `<h3>Way Tower · Sector Selection</h3>` +
      `<p>${note}</p>` +
      `<div class="wt-grid">${btns}</div>` +
      `<button type="button" class="wt-close" data-wt-close>Cancel (Esc)</button>`;
  }

  menu(show) {
    if (!this.panel) return;
    const st = this.st;
    show = show && canTravelBetweenLyokoSectors(st);
    if (show) {
      if (st.sector >= 4 || st.carthage) return;
      this.renderMenuButtons();
      if (typeof document !== "undefined" && document.pointerLockElement === st.cv) {
        document.exitPointerLock?.();
      }
      if (typeof LYOKO !== "undefined" && typeof LYOKO.clearInputs === "function") LYOKO.clearInputs();
    }
    this.panel.hidden = !show;
  }

  key(k) {
    if (this.panel && !this.panel.hidden) {
      if (/^[1-3]$/.test(k)) {
        const others = WT_SURFACE_SECTORS.filter((id) => id !== this.st.sector);
        const target = others[Number(k) - 1];
        if (target != null) this.request(WT_TRIP.select, target);
        return true;
      }
      if (k === "escape" || k === "f") {
        this.menu(false);
        return true;
      }
      return true;
    }
    if (this.state === "WAY_TOWER_SELECT" && k === "escape") {
      this.request(WT_TRIP.cancel, 0);
      return true;
    }
    return this.locked && k !== "escape";
  }

  dispose() {
    this.art?.dispose();
    this.art = null;
    this.rootEl?.remove?.();
    this.rootEl = null;
    if (this.st.cam) this.st.cam.up.set(0, 1, 0);
  }
}

window.playWayTowerTravel = function (dest) {
  const st = typeof LYOKO !== "undefined" ? LYOKO.state : null;
  if (!st || !st.wayTravel) {
    console.warn("[Way Tower] Surface sector session with WayTowerTravelSequence is not active.");
    return false;
  }
  const target = dest === undefined ? (st.sector + 1) % 4 : wtResolveSector(dest);
  if (target < 0 || target === st.sector) {
    console.warn("[Way Tower] Target must be a different Surface Sector ('FOREST' | 'DESERT' | 'ICE' | 'MOUNTAIN'):", dest);
    return false;
  }
  return st.wayTravel.startTravel(target, true);
};
