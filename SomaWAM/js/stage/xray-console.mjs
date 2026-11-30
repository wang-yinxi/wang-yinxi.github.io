// Unified 3D Unitree G1 X-Ray & Embodied Telemetry Console (SomaWAM).
// Drives the real 48-link Unitree G1 Carry Box physical replay with continuous Hardware <-> Torque-Skeleton X-Ray,
// Ego/Back virtual camera frustums, 3D contact indicators, and real-time regional joint-torque metrics.
import {
  THREE, C, KP_COLORS, heatRGB, clamp, lerp, toThree,
  loadCarryData, loadRobotMeshes, frameAt, WebStage,
} from './core.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const HORIZON = 25; // 1.0 s anticipation horizon at 25 fps
export const REPLAY_MIN = 195;
export const REPLAY_MAX = 565;

// Camera presets around robot pelvis
const CAM_PRESETS = {
  orbit: { az: 2.15, el: 0.27, dist: 3.15 },
  side:  { az: 1.52, el: 0.16, dist: 3.35 },
  kneel: { az: 2.68, el: 0.34, dist: 2.35 },
  top:   { az: 2.05, el: 1.12, dist: 3.55 },
};

// Build frame-by-frame relation code timeline adhering to _next semantics:
// next = current unless a transition happens within 1.0 s; feet stay floor support -> floor support.
export function buildCarryCodeTimeline(data) {
  const n = data.n;
  const vals = Array.from({ length: n }, (_, i) => {
    const c = data.frames[i].c;
    const hand = c[0] ? ['box', 'grasp'] : ['none', 'none'];
    return {
      posture: data.posture[i],
      l_hand: hand,
      r_hand: hand,
      r_knee: c[1] ? ['floor', 'support'] : ['none', 'none'],
      l_foot: ['floor', 'support'],
      r_foot: ['floor', 'support'],
      scene: c[2] ? ['box', 'on', 'high_table'] : c[3] ? ['box', 'on', 'low_table'] : ['box', 'held', ''],
    };
  });
  const names = ['posture', 'l_hand', 'r_hand', 'r_knee', 'l_foot', 'r_foot'];
  const eq = (a, b) => (Array.isArray(a) ? a[0] === b[0] && a[1] === b[1] : a === b);
  const next = vals.map((v, i) => {
    const nx = {};
    for (const k of names) {
      nx[k] = v[k];
      const lim = Math.min(n - 1, i + HORIZON);
      for (let j = i + 1; j <= lim; j++) {
        if (!eq(vals[j][k], v[k])) { nx[k] = vals[j][k]; break; }
      }
    }
    return nx;
  });
  return { vals, next };
}

function regionalLoads(load) {
  const maxOf = ids => Math.max(...ids.map(k => load[k] || 0));
  return {
    lArm: maxOf([2, 3, 4]),
    rArm: maxOf([7, 8, 9]),
    torso: load[0] || 0,
    lLeg: maxOf([12, 13, 14]),
    rLeg: maxOf([16, 17, 18]),
  };
}

function makeFrustum(color, scale = 0.22) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.030, 16, 12), mat);
  grp.add(sphere);
  const edges = Array.from({ length: 8 }, () => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 6), mat);
    grp.add(cyl);
    return cyl;
  });
  const rayGeo = new THREE.BufferGeometry();
  const rayPos = new Float32Array(21 * 2 * 3);
  rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPos, 3));
  const rayMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22, depthTest: false });
  const rays = new THREE.LineSegments(rayGeo, rayMat);
  return { grp, sphere, edges, mat, rays, rayPos, rayGeo, rayMat, scale };
}

function updateFrustum(f, cam, kp, show) {
  f.grp.visible = show;
  f.rays.visible = show;
  if (!show) return;
  const Cc = new THREE.Vector3(cam[0], cam[1], cam[2]);
  const fw = new THREE.Vector3(cam[3], cam[4], cam[5]);
  const rt = new THREE.Vector3(cam[6], cam[7], cam[8]);
  const dn = fw.clone().cross(rt);
  const w = 0.7 * f.scale, h = 0.45 * f.scale, d = f.scale;
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sy]) =>
    Cc.clone().addScaledVector(fw, d).addScaledVector(rt, sx * w).addScaledVector(dn, sy * h)
  );
  f.sphere.position.copy(Cc);
  const pairs = [];
  for (let i = 0; i < 4; i++) pairs.push([Cc, corners[i]], [corners[i], corners[(i + 1) % 4]]);
  const tmp = new THREE.Vector3(), mid = new THREE.Vector3(), q = new THREE.Quaternion();
  pairs.forEach(([p, r], k) => {
    tmp.subVectors(r, p);
    const L = tmp.length();
    mid.addVectors(p, r).multiplyScalar(0.5);
    q.setFromUnitVectors(UP, tmp.normalize());
    f.edges[k].position.copy(mid);
    f.edges[k].quaternion.copy(q);
    f.edges[k].scale.set(1, L, 1);
  });
  for (let i = 0; i < 21; i++) {
    const o = i * 6;
    f.rayPos[o] = kp[i][0]; f.rayPos[o + 1] = kp[i][1]; f.rayPos[o + 2] = kp[i][2];
    f.rayPos[o + 3] = Cc.x; f.rayPos[o + 4] = Cc.y; f.rayPos[o + 5] = Cc.z;
  }
  f.rayGeo.attributes.position.needsUpdate = true;
}

export class XRayConsole {
  constructor(host, { onFrame } = {}) {
    this.onFrame = onFrame;
    this.playing = true;
    this.frame = 245; // Start at box lift where torque & skeleton shine immediately
    this.xray = 0.72; // 0 = solid hardware, 1 = pure torque skeleton
    this.showTorque = true;
    this.showCameras = true;
    this.showContacts = true;
    this.camPreset = 'orbit';
    this.camState = { ...CAM_PRESETS.orbit };

    this.stage = new WebStage(host, { dark: true, shadows: true, fov: 30 });
    this._setupLights();
    this.ready = this._build();
  }

  _setupLights() {
    const s = this.stage.scene;
    s.add(new THREE.HemisphereLight('#dce8ff', '#1a2030', 1.1));
    s.add(new THREE.AmbientLight('#ffffff', 0.24));

    const key = new THREE.DirectionalLight('#ffffff', 1.55);
    key.position.set(3.4, 6.8, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3.5; key.shadow.camera.right = 3.5;
    key.shadow.camera.top = 3.5; key.shadow.camera.bottom = -3.5;
    key.shadow.bias = -0.0005;
    s.add(key);

    const rim = new THREE.DirectionalLight('#7cc4ff', 0.85);
    rim.position.set(-4.2, 3.0, -3.5);
    s.add(rim);

    // Subtle dark-studio engineering floor grid
    const grid = new THREE.GridHelper(16, 32, '#2d374b', '#1e2534');
    grid.position.y = 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.65;
    s.add(grid);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.001;
    floor.receiveShadow = true;
    s.add(floor);
  }

  async _build() {
    this.data = await loadCarryData();
    this.timeline = buildCarryCodeTimeline(this.data);
    const meshDefs = await loadRobotMeshes(this.data);

    this.root = new THREE.Group();
    this.root.rotation.x = -Math.PI / 2;
    this.stage.scene.add(this.root);

    // Tables (warm muted oak against dark studio)
    const woodMat = new THREE.MeshStandardMaterial({ color: '#c4a67d', roughness: 0.68, metalness: 0.05, transparent: true, opacity: 0.55 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#394150', roughness: 0.55, transparent: true, opacity: 0.62 });
    for (const tb of this.data.tables) {
      const g = new THREE.Group();
      g.position.set(tb.center[0], tb.center[1], tb.center[2]);
      g.rotation.z = tb.yaw;
      const top = new THREE.Mesh(new THREE.BoxGeometry(tb.size[0], tb.size[1], tb.size[2]), woodMat);
      top.receiveShadow = true;
      g.add(top);
      for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, tb.center[2]), legMat);
        leg.position.set(sx * (tb.size[0] / 2 - 0.04), sy * (tb.size[1] / 2 - 0.04), -tb.center[2] / 2);
        g.add(leg);
      }
      this.root.add(g);
    }

    // Carry Box
    const bs = this.data.box_size;
    this.boxGrp = new THREE.Group();
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(bs[0], bs[1], bs[2]),
      new THREE.MeshStandardMaterial({ color: '#272c35', roughness: 0.52, metalness: 0.08 })
    );
    boxBody.castShadow = true;
    const boxBand = new THREE.Mesh(
      new THREE.BoxGeometry(bs[0] * 0.22, bs[1] + 0.003, bs[2] + 0.003),
      new THREE.MeshStandardMaterial({ color: '#f0c832', roughness: 0.4 })
    );
    this.boxGrp.add(boxBody, boxBand);
    this.root.add(this.boxGrp);

    // 48-link Unitree G1 meshes
    this.silverMat = new THREE.MeshStandardMaterial({ color: '#cfd6e0', metalness: 0.34, roughness: 0.32, transparent: true, opacity: 1 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: '#3b4250', metalness: 0.24, roughness: 0.45, transparent: true, opacity: 1 });
    this.robotMeshes = meshDefs.map(m => {
      const mesh = new THREE.Mesh(m.geom, m.dark ? this.darkMat : this.silverMat);
      mesh.castShadow = true;
      this.root.add(mesh);
      return mesh;
    });

    // 21-keypoint torque skeleton
    this.skelGrp = new THREE.Group();
    this.root.add(this.skelGrp);
    const cylGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 10);
    const sphGeo = new THREE.SphereGeometry(0.025, 14, 10);
    this.boneMeshes = this.data.bones.map(() => {
      const mat = new THREE.MeshBasicMaterial({ color: '#9aa0a8', transparent: true, opacity: 0.96, depthTest: false });
      const m = new THREE.Mesh(cylGeo, mat);
      m.renderOrder = 2;
      this.skelGrp.add(m);
      return m;
    });
    this.kpMeshes = Array.from({ length: 21 }, (_, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: KP_COLORS[i], transparent: true, opacity: 0.98, depthTest: false });
      const m = new THREE.Mesh(sphGeo, mat);
      m.renderOrder = 3;
      this.skelGrp.add(m);
      return m;
    });

    // Ego & Back virtual cameras
    this.egoCam = makeFrustum('#38bdf8', 0.22);
    this.backCam = makeFrustum('#c084fc', 0.30);
    this.root.add(this.egoCam.grp, this.egoCam.rays, this.backCam.grp, this.backCam.rays);

    // 3D Contact spheres & support rings
    this.contactGrp = new THREE.Group();
    this.root.add(this.contactGrp);
    const cGeo = new THREE.SphereGeometry(0.048, 20, 14);
    const ringGeo = new THREE.RingGeometry(0.055, 0.095, 28);
    this.handL = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.65, depthTest: false }));
    this.handR = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.65, depthTest: false }));
    this.kneeR = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.8, depthTest: false }));
    this.footL = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthTest: false }));
    this.footR = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthTest: false }));
    this.contactGrp.add(this.handL, this.handR, this.kneeR, this.footL, this.footR);

    this._lastEmit = -1;
    this.stage.callbacks.add((dt, wall) => this._tick(dt, wall));
    this._renderFrame(this.frame, 0, true);
    this.stage.renderOnce();
  }

  play() { this.playing = true; }
  pause() { this.playing = false; }
  setFrame(f) {
    this.frame = clamp(f, REPLAY_MIN, REPLAY_MAX);
    this._renderFrame(this.frame, performance.now() * 0.001, true);
  }
  setXRay(v) {
    this.xray = clamp(v, 0, 1);
    this._renderFrame(this.frame, performance.now() * 0.001, true);
  }
  setCamPreset(name) {
    if (!CAM_PRESETS[name]) return;
    this.camPreset = name;
    this.stage.orbit.tAz = 0;
    this.stage.orbit.tEl = 0;
    this.stage.orbit.tDist = 0;
  }
  setOption(key, val) {
    if (key === 'torque') this.showTorque = val;
    if (key === 'cameras') this.showCameras = val;
    if (key === 'contacts') this.showContacts = val;
    this._renderFrame(this.frame, performance.now() * 0.001, true);
  }

  _tick(dt, wall) {
    if (this.playing) {
      this.frame += dt * 18.0; // smooth 0.72x real-time analytical speed
      if (this.frame > REPLAY_MAX) this.frame = REPLAY_MIN;
    }
    const targetCam = CAM_PRESETS[this.camPreset] || CAM_PRESETS.orbit;
    const k = 1 - Math.exp(-6 * dt);
    this.camState.az = lerp(this.camState.az, targetCam.az, k);
    this.camState.el = lerp(this.camState.el, targetCam.el, k);
    this.camState.dist = lerp(this.camState.dist, targetCam.dist, k);
    this._renderFrame(this.frame, wall, false);
  }

  _renderFrame(frameVal, wall, forceEmit) {
    if (!this.data) return;
    const { f0, f1, i0, a } = frameAt(this.data, frameVal);

    // X-Ray blend: xray=0 -> solid G1 (op=1, skel=0); xray=0.7 -> translucent G1 (op=0.22, skel=1); xray=1 -> pure skeleton (op=0.06)
    const shellOp = clamp(1 - this.xray * 0.94, 0.06, 1.0);
    const skelOp = clamp(this.xray * 1.65, 0, 1);

    this.silverMat.opacity = shellOp;
    this.darkMat.opacity = shellOp;
    this.silverMat.depthWrite = shellOp > 0.85;
    this.darkMat.depthWrite = shellOp > 0.85;

    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    for (let i = 0; i < this.robotMeshes.length; i++) {
      const m = this.robotMeshes[i];
      const p0 = f0.b[i], p1 = f1.b[i];
      m.position.set(lerp(p0[0], p1[0], a), lerp(p0[1], p1[1], a), lerp(p0[2], p1[2], a));
      qa.set(p0[4], p0[5], p0[6], p0[3]);
      qb.set(p1[4], p1[5], p1[6], p1[3]);
      m.quaternion.copy(qa.slerp(qb, a));
    }

    const b0 = f0.box, b1 = f1.box;
    this.boxGrp.position.set(lerp(b0[0], b1[0], a), lerp(b0[1], b1[1], a), lerp(b0[2], b1[2], a));
    qa.set(b0[4], b0[5], b0[6], b0[3]);
    qb.set(b1[4], b1[5], b1[6], b1[3]);
    this.boxGrp.quaternion.copy(qa.slerp(qb, a));

    const kp = f0.kp.map((p, i) => [lerp(p[0], f1.kp[i][0], a), lerp(p[1], f1.kp[i][1], a), lerp(p[2], f1.kp[i][2], a)]);
    const load = f0.load.map((v, i) => lerp(v, f1.load[i], a));

    this.skelGrp.visible = skelOp > 0.02;
    if (this.skelGrp.visible) {
      const pa = new THREE.Vector3(), pb = new THREE.Vector3(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
      const q = new THREE.Quaternion();
      this.data.bones.forEach(([u, v], b) => {
        const bm = this.boneMeshes[b];
        pa.set(...kp[u]); pb.set(...kp[v]);
        dir.subVectors(pb, pa);
        const L = dir.length();
        if (L < 1e-5) { bm.visible = false; return; }
        bm.visible = true;
        mid.addVectors(pa, pb).multiplyScalar(0.5);
        q.setFromUnitVectors(UP, dir.normalize());
        bm.position.copy(mid);
        bm.quaternion.copy(q);
        bm.scale.set(1, L, 1);
        if (this.showTorque) {
          const [rr, gg, bb] = heatRGB(load[b]);
          bm.material.color.setRGB(rr / 255, gg / 255, bb / 255);
        } else {
          bm.material.color.set('#94a3b8');
        }
        bm.material.opacity = skelOp;
      });
      for (let i = 0; i < 21; i++) {
        this.kpMeshes[i].position.set(...kp[i]);
        this.kpMeshes[i].material.opacity = skelOp;
      }
    }

    const cams = this.data.cams[i0];
    updateFrustum(this.egoCam, cams[0], kp, this.showCameras);
    updateFrustum(this.backCam, cams[1], kp, this.showCameras);

    this.contactGrp.visible = this.showContacts;
    if (this.showContacts) {
      const pulse = 1 + 0.22 * Math.sin(wall * 5.2);
      const val = this.timeline.vals[i0];
      const nx = this.timeline.next[i0];
      const graspOn = val.l_hand[0] !== 'none';
      const kneeNow = val.r_knee[0] !== 'none';
      const kneeSoon = !kneeNow && nx.r_knee[0] !== 'none';

      this.handL.visible = graspOn; this.handR.visible = graspOn;
      if (graspOn) {
        this.handL.position.set(...kp[6]); this.handR.position.set(...kp[11]);
        this.handL.scale.setScalar(pulse); this.handR.scale.setScalar(pulse);
      }
      this.kneeR.visible = kneeNow || kneeSoon;
      if (this.kneeR.visible) {
        this.kneeR.position.set(...kp[18]);
        this.kneeR.scale.setScalar(kneeSoon ? pulse * 1.28 : pulse);
        this.kneeR.material.color.set(kneeSoon ? '#fb923c' : '#c084fc');
      }
      this.footL.position.set(kp[16][0], kp[16][1], 0.014);
      this.footR.position.set(kp[20][0], kp[20][1], 0.014);
    }

    const pel0 = f0.b[this.data.pelvis_idx], pel1 = f1.b[this.data.pelvis_idx];
    const target = toThree([lerp(pel0[0], pel1[0], a), lerp(pel0[1], pel1[1], a), 0.60]);
    this.stage.setOrbitCamera(target, this.camState.az, this.camState.el, this.camState.dist);

    if (forceEmit || i0 !== this._lastEmit) {
      this._lastEmit = i0;
      this.onFrame?.({
        frameIdx: i0,
        data: this.data,
        timeline: this.timeline,
        loads: regionalLoads(this.data.frames[i0].load),
        showTorque: this.showTorque,
      });
    }
  }
}
