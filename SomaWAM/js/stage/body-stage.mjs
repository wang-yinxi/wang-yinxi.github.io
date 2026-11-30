// Chapter 01 · Interactive 3D Skeletal Maps & Relation Code Stage (Real Unitree G1 Carry Box Replay).
import {
  THREE, C, KP_COLORS, heatRGB, clamp, lerp, seg, smooth, lerpKeys,
  toThree, loadCarryData, loadRobotMeshes, frameAt, WebStage,
} from './core.mjs';
import { BODY_STAGE_STEPS, BODY_STAGE_END } from '../data.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const HORIZON = 25; // 1.0 s anticipation horizon at 25 fps

// Compute per-frame relation code values & anticipated _next values from physical contacts.
// Rule: next = current unless a transition occurs within HORIZON; feet stay support -> support.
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

function makeFrustumMesh(color, scale = 0.22) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), mat);
  grp.add(sphere);
  const edges = [];
  for (let i = 0; i < 8; i++) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 6), mat);
    grp.add(cyl);
    edges.push(cyl);
  }
  const rayGeo = new THREE.BufferGeometry();
  const rayPos = new Float32Array(21 * 2 * 3);
  rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPos, 3));
  const rayMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false });
  const rays = new THREE.LineSegments(rayGeo, rayMat);
  return { grp, sphere, edges, mat, rays, rayPos, rayGeo, rayMat, scale };
}

function updateFrustum(f, cam, kp, op, rayOp) {
  f.grp.visible = op > 0.01;
  f.rays.visible = rayOp > 0.01;
  f.mat.opacity = op;
  f.rayMat.opacity = rayOp;
  if (op <= 0.01 && rayOp <= 0.01) return;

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
  for (let i = 0; i < 4; i++) {
    pairs.push([Cc, corners[i]], [corners[i], corners[(i + 1) % 4]]);
  }
  const tmp = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const q = new THREE.Quaternion();
  pairs.forEach(([p, r], k) => {
    tmp.subVectors(r, p);
    const L = tmp.length();
    mid.addVectors(p, r).multiplyScalar(0.5);
    q.setFromUnitVectors(UP, tmp.normalize());
    const cyl = f.edges[k];
    cyl.position.copy(mid);
    cyl.quaternion.copy(q);
    cyl.scale.set(1, L, 1);
  });

  if (rayOp > 0.01) {
    for (let i = 0; i < 21; i++) {
      const o = i * 6;
      f.rayPos[o] = kp[i][0]; f.rayPos[o + 1] = kp[i][1]; f.rayPos[o + 2] = kp[i][2];
      f.rayPos[o + 3] = Cc.x; f.rayPos[o + 4] = Cc.y; f.rayPos[o + 5] = Cc.z;
    }
    f.rayGeo.attributes.position.needsUpdate = true;
  }
}

export class BodyStage {
  constructor(host, { onStep, onProgress, onDataFrame } = {}) {
    this.onStep = onStep;
    this.onProgress = onProgress;
    this.onDataFrame = onDataFrame;
    this.playing = true;
    this.manualFrame = null;
    this.time = 0;
    this.stepIdx = -1;
    this.layers = { robot: true, skeleton: true, torque: true, cameras: true, contacts: true };

    this.stage = new WebStage(host, { dark: false, shadows: true, fov: 30 });
    this._setupLights();
    this.ready = this._build();
  }

  _setupLights() {
    const s = this.stage.scene;
    s.add(new THREE.HemisphereLight('#ffffff', '#cfd8e6', 0.95));
    s.add(new THREE.AmbientLight('#ffffff', 0.25));
    const fill = new THREE.DirectionalLight('#dce9ff', 0.6);
    fill.position.set(-4, 3.2, 4.5);
    s.add(fill);
    const key = new THREE.DirectionalLight('#ffffff', 1.35);
    key.position.set(3.2, 7.0, 4.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3.5; key.shadow.camera.right = 3.5;
    key.shadow.camera.top = 3.5; key.shadow.camera.bottom = -3.5;
    key.shadow.bias = -0.0005;
    s.add(key);

    // Subtle floor shadow receiver + studio grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.ShadowMaterial({ opacity: 0.14 })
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

    // Z-up root group matching carry.json coordinates
    this.root = new THREE.Group();
    this.root.rotation.x = -Math.PI / 2;
    this.stage.scene.add(this.root);

    // Tables
    const woodMat = new THREE.MeshStandardMaterial({ color: '#dec39a', roughness: 0.72, metalness: 0.02, transparent: true, opacity: 0.72 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#454a54', roughness: 0.6, transparent: true, opacity: 0.75 });
    for (const tb of this.data.tables) {
      const g = new THREE.Group();
      g.position.set(tb.center[0], tb.center[1], tb.center[2]);
      g.rotation.z = tb.yaw;
      const top = new THREE.Mesh(new THREE.BoxGeometry(tb.size[0], tb.size[1], tb.size[2]), woodMat);
      top.castShadow = true; top.receiveShadow = true;
      g.add(top);
      for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, tb.center[2]), legMat);
        leg.position.set(sx * (tb.size[0] / 2 - 0.04), sy * (tb.size[1] / 2 - 0.04), -tb.center[2] / 2);
        leg.castShadow = true;
        g.add(leg);
      }
      this.root.add(g);
    }

    // Carry Box (black foam box + yellow tape band)
    const bs = this.data.box_size;
    this.boxGrp = new THREE.Group();
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(bs[0], bs[1], bs[2]),
      new THREE.MeshStandardMaterial({ color: '#22262c', roughness: 0.58 })
    );
    boxBody.castShadow = true; boxBody.receiveShadow = true;
    const boxBand = new THREE.Mesh(
      new THREE.BoxGeometry(bs[0] * 0.22, bs[1] + 0.003, bs[2] + 0.003),
      new THREE.MeshStandardMaterial({ color: '#e6c229', roughness: 0.45 })
    );
    this.boxGrp.add(boxBody, boxBand);
    this.root.add(this.boxGrp);

    // 48-link Unitree G1 meshes
    this.silverMat = new THREE.MeshStandardMaterial({ color: '#c8cdd6', metalness: 0.24, roughness: 0.36, transparent: true, opacity: 1 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: '#393e46', metalness: 0.18, roughness: 0.48, transparent: true, opacity: 1 });
    this.robotMeshes = meshDefs.map(m => {
      const mesh = new THREE.Mesh(m.geom, m.dark ? this.darkMat : this.silverMat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.root.add(mesh);
      return mesh;
    });

    // 3D 21-keypoint torque skeleton (pooled meshes, updated every frame)
    this.skelGrp = new THREE.Group();
    this.root.add(this.skelGrp);
    const cylGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 10);
    const sphGeo = new THREE.SphereGeometry(0.024, 14, 10);
    this.boneMeshes = this.data.bones.map(() => {
      const mat = new THREE.MeshBasicMaterial({ color: '#9aa0a8', transparent: true, opacity: 0.95, depthTest: false });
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

    // Virtual cameras (Ego & Back)
    this.egoCam = makeFrustumMesh(C.blue, 0.22);
    this.backCam = makeFrustumMesh(C.purp, 0.30);
    this.root.add(this.egoCam.grp, this.egoCam.rays, this.backCam.grp, this.backCam.rays);

    // Contact spheres (hands, right knee, feet support rings)
    this.contactGrp = new THREE.Group();
    this.root.add(this.contactGrp);
    const cGeo = new THREE.SphereGeometry(0.048, 20, 14);
    const ringGeo = new THREE.RingGeometry(0.055, 0.095, 28);
    this.handL = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: C.purp, transparent: true, opacity: 0, depthTest: false }));
    this.handR = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: C.purp, transparent: true, opacity: 0, depthTest: false }));
    this.kneeR = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: C.orng, transparent: true, opacity: 0, depthTest: false }));
    this.footL = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: C.grn, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false }));
    this.footR = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: C.grn, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false }));
    this.contactGrp.add(this.handL, this.handR, this.kneeR, this.footL, this.footR);

    this._lastEmitIdx = -1;
    this.stage.callbacks.add((dt, wall) => this._update(dt, wall));
    this._applyAt(0, 0);
    this.stage.renderOnce();
  }

  play() { this.playing = true; this.manualFrame = null; }
  pause() { this.playing = false; }
  replay() { this.time = 0; this.manualFrame = null; this.playing = true; }
  seek(sec) { this.time = clamp(sec, 0, BODY_STAGE_END); this.manualFrame = null; this._applyAt(this.time, performance.now() * 0.001); }
  setDataFrame(frameIdx) {
    this.manualFrame = clamp(frameIdx, 0, this.data ? this.data.n - 1 : 582);
    this.playing = false;
    this._applyAt(this.time, performance.now() * 0.001);
  }
  setLayer(name, on) {
    this.layers[name] = on;
    this._applyAt(this.time, performance.now() * 0.001);
  }

  _update(dt, wall) {
    if (this.playing) {
      this.time += dt;
      if (this.time >= BODY_STAGE_END) {
        this.time = BODY_STAGE_END;
        this.playing = false;
      }
    }
    this._applyAt(this.time, wall);
    this.onProgress?.(this.time / BODY_STAGE_END);
  }

  _applyAt(sec, wall) {
    if (!this.data) return;

    // Determine active chapter step
    let idx = 0;
    for (let i = BODY_STAGE_STEPS.length - 1; i >= 0; i--) {
      if (sec >= BODY_STAGE_STEPS[i].t) { idx = i; break; }
    }
    if (idx !== this.stepIdx) {
      this.stepIdx = idx;
      this.onStep?.(idx, BODY_STAGE_STEPS[idx]);
    }

    // Map choreography time (0..19 s) to physical replay frames (190..565 covers lift -> walk -> kneel -> place!)
    const dataT = this.manualFrame !== null
      ? this.manualFrame
      : lerp(195, 560, sec / BODY_STAGE_END);

    const { f0, f1, i0, a } = frameAt(this.data, dataT);

    // Choreography layer curves (overridable when user scrubs manually or toggles layers)
    const manual = this.manualFrame !== null;
    const ghostAlpha = manual
      ? (this.layers.skeleton ? 0.24 : 1.0)
      : lerp(1.0, 0.22, smooth(seg(sec, 2.6, 4.0))) + lerp(0, 0.56, smooth(seg(sec, 13.0, 14.5)));
    const skelReveal = manual ? 1.0 : smooth(seg(sec, 3.0, 5.4));
    const camAlpha = manual ? 0.72 : (smooth(seg(sec, 6.2, 7.2)) * (1 - 0.65 * smooth(seg(sec, 11.2, 12.6))));
    const rayAlpha = manual ? 0.35 : (0.52 * smooth(seg(sec, 6.6, 7.6)) * (1 - smooth(seg(sec, 9.6, 10.8))));
    const colorize = manual ? 1.0 : smooth(seg(sec, 9.6, 11.0));
    const contactAlpha = manual ? 1.0 : smooth(seg(sec, 13.2, 14.2));

    // Update Unitree G1 body meshes
    const showRobot = this.layers.robot;
    const op = showRobot ? clamp(ghostAlpha, 0.18, 1.0) : 0;
    this.silverMat.opacity = op;
    this.darkMat.opacity = op;
    this.silverMat.depthWrite = op > 0.9;
    this.darkMat.depthWrite = op > 0.9;

    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    for (let i = 0; i < this.robotMeshes.length; i++) {
      const m = this.robotMeshes[i];
      m.visible = showRobot;
      if (!showRobot) continue;
      const p0 = f0.b[i], p1 = f1.b[i];
      m.position.set(lerp(p0[0], p1[0], a), lerp(p0[1], p1[1], a), lerp(p0[2], p1[2], a));
      qa.set(p0[4], p0[5], p0[6], p0[3]);
      qb.set(p1[4], p1[5], p1[6], p1[3]);
      m.quaternion.copy(qa.slerp(qb, a));
    }

    // Update Box
    const b0 = f0.box, b1 = f1.box;
    this.boxGrp.position.set(lerp(b0[0], b1[0], a), lerp(b0[1], b1[1], a), lerp(b0[2], b1[2], a));
    qa.set(b0[4], b0[5], b0[6], b0[3]);
    qb.set(b1[4], b1[5], b1[6], b1[3]);
    this.boxGrp.quaternion.copy(qa.slerp(qb, a));

    // Interpolate 21 keypoints & 20 bone torque loads
    const kp = f0.kp.map((p, i) => [lerp(p[0], f1.kp[i][0], a), lerp(p[1], f1.kp[i][1], a), lerp(p[2], f1.kp[i][2], a)]);
    const load = f0.load.map((v, i) => lerp(v, f1.load[i], a));

    // Update 3D skeleton
    const showSkel = this.layers.skeleton && skelReveal > 0.01;
    this.skelGrp.visible = showSkel;
    if (showSkel) {
      const pa = new THREE.Vector3(), pb = new THREE.Vector3(), dir = new THREE.Vector3(), mid = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const grayCol = new THREE.Color('#9aa0a8');
      const tmpCol = new THREE.Color();
      const useTorque = this.layers.torque ? colorize : 0;

      this.data.bones.forEach(([u, v], b) => {
        const bm = this.boneMeshes[b];
        const r = clamp(skelReveal * this.data.bones.length - b);
        bm.visible = r > 0.01;
        if (!bm.visible) return;
        pa.set(kp[u][0], kp[u][1], kp[u][2]);
        pb.set(kp[v][0], kp[v][1], kp[v][2]).lerp(pa, 1 - r);
        dir.subVectors(pb, pa);
        const L = dir.length();
        if (L < 1e-5) { bm.visible = false; return; }
        mid.addVectors(pa, pb).multiplyScalar(0.5);
        q.setFromUnitVectors(UP, dir.normalize());
        bm.position.copy(mid);
        bm.quaternion.copy(q);
        bm.scale.set(1, L, 1);
        const [rr, gg, bb] = heatRGB(load[b]);
        tmpCol.setRGB(rr / 255, gg / 255, bb / 255);
        bm.material.color.copy(grayCol).lerp(tmpCol, useTorque);
      });

      for (let i = 0; i < 21; i++) {
        const km = this.kpMeshes[i];
        const r = clamp(skelReveal * 21 - i);
        km.visible = r > 0.01;
        if (!km.visible) continue;
        km.position.set(kp[i][0], kp[i][1], kp[i][2]);
        km.scale.setScalar(r);
      }
    }

    // Update virtual camera frustums
    const cams = this.data.cams[i0];
    const showCam = this.layers.cameras;
    updateFrustum(this.egoCam, cams[0], kp, showCam ? camAlpha : 0, showCam ? rayAlpha : 0);
    updateFrustum(this.backCam, cams[1], kp, showCam ? camAlpha : 0, showCam ? rayAlpha : 0);

    // Update 3D contact indicators
    const showC = this.layers.contacts && contactAlpha > 0.01;
    this.contactGrp.visible = showC;
    if (showC) {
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
        this.handL.material.opacity = 0.58 * contactAlpha;
        this.handR.material.opacity = 0.58 * contactAlpha;
      }

      this.kneeR.visible = kneeNow || kneeSoon;
      if (this.kneeR.visible) {
        this.kneeR.position.set(...kp[18]);
        this.kneeR.scale.setScalar(kneeSoon ? pulse * 1.25 : pulse);
        this.kneeR.material.color.set(kneeSoon ? C.orng : C.purp);
        this.kneeR.material.opacity = (kneeSoon ? 0.78 : 0.62) * contactAlpha;
      }

      this.footL.position.set(kp[16][0], kp[16][1], 0.012);
      this.footR.position.set(kp[20][0], kp[20][1], 0.012);
      this.footL.material.opacity = 0.65 * contactAlpha;
      this.footR.material.opacity = 0.65 * contactAlpha;
    }

    // Orbit camera around robot pelvis (slightly lower target lifts robot feet clear of bottom bar)
    const pel0 = f0.b[this.data.pelvis_idx], pel1 = f1.b[this.data.pelvis_idx];
    const target = toThree([lerp(pel0[0], pel1[0], a), lerp(pel0[1], pel1[1], a), 0.58]);
    const az = manual ? 2.15 : lerpKeys(sec, [[0, 1.25], [6.4, 1.55], [12.5, 2.25], [19.0, 3.05]]);
    const el = manual ? 0.26 : lerpKeys(sec, [[0, 0.25], [9.8, 0.28], [19.0, 0.22]]);
    const dist = manual ? 3.35 : lerpKeys(sec, [[0, 3.25], [6.4, 3.65], [13.5, 3.30], [19.0, 3.10]]);
    this.stage.setOrbitCamera(target, az, el, dist);

    // Notify synchronized Explorer panels when integer replay frame changes
    if (i0 !== this._lastEmitIdx) {
      this._lastEmitIdx = i0;
      this.onDataFrame?.(i0, this.data, this.timeline, useTorqueValue(manual, this.layers.torque, colorize));
    }
  }
}

function useTorqueValue(manual, layerOn, colorize) {
  if (!layerOn) return 0;
  return manual ? 1 : colorize;
}
