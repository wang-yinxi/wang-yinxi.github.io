// Shared Three.js rendering toolkit, color helpers, and Unitree G1 asset cache.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';
import { RoomEnvironment } from '../../vendor/three/RoomEnvironment.js';
import { RoundedBoxGeometry } from '../../vendor/three/RoundedBoxGeometry.js';

export { THREE, RoundedBoxGeometry };

export const C = {
  navy: '#2f5597',
  navyDeep: '#1f3d73',
  navyInk: '#18294a',
  ink: '#24282d',
  gray: '#5b6169',
  light: '#8a9097',
  line: '#d5d9de',
  blue: '#3c94dd',
  blueGlow: '#6bb8ff',
  blueSoft: '#e8f3fd',
  purp: '#a06cd5',
  purpGlow: '#c59bf0',
  purpSoft: '#f2ebfa',
  orng: '#e88a17',
  orngGlow: '#ffb347',
  orngSoft: '#fef5ea',
  grn: '#26936b',
  grnGlow: '#48c796',
  grnSoft: '#eaf6f1',
};

export const FONT = '"Source Sans 3", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

// Exact 21-keypoint training colors (matches paper Fig. 2 and skeletal renderer)
export const KP_COLORS = [
  [255,255,255],[255,255,0],[255,0,255],[255,80,80],[255,160,0],[255,0,0],[180,0,0],
  [255,0,128],[80,80,255],[0,200,255],[0,0,255],[0,0,160],[0,128,200],[0,200,0],
  [0,255,128],[0,128,0],[0,64,64],[200,200,0],[128,255,0],[96,128,0],[64,64,0],
].map(c => `rgb(${c[0]},${c[1]},${c[2]})`);

const HEAT_STOPS = [
  [0.0, [37, 99, 235]],
  [0.35, [34, 211, 238]],
  [0.68, [250, 204, 21]],
  [1.0, [239, 68, 68]],
];

export function heatRGB(v) {
  const x = Math.max(0, Math.min(1, v));
  for (let i = 0; i < HEAT_STOPS.length - 1; i++) {
    const [a, ca] = HEAT_STOPS[i];
    const [b, cb] = HEAT_STOPS[i + 1];
    if (x >= a && x <= b) {
      const t = (x - a) / (b - a);
      return [
        Math.round(ca[0] + t * (cb[0] - ca[0])),
        Math.round(ca[1] + t * (cb[1] - ca[1])),
        Math.round(ca[2] + t * (cb[2] - ca[2])),
      ];
    }
  }
  return [239, 68, 68];
}

export function heatCss(v) {
  const [r, g, b] = heatRGB(v);
  return `rgb(${r},${g},${b})`;
}

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / Math.max(1e-6, b - a));
export const smooth = t => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOut = t => { const x = clamp(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

export function lerpKeys(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [a, va] = keys[i], [b, vb] = keys[i + 1];
    if (t <= b) return lerp(va, vb, easeInOut((t - a) / Math.max(1e-6, b - a)));
  }
  return keys[keys.length - 1][1];
}

// Data world is Z-up (x fwd, y left, z up) -> Three.js Y-up (x, z, -y)
export const toThree = p => [p[0], p[2], -p[1]];

// ---------------------------------------------------------------- shared G1 + carry.json cache
let carryPromise = null;
let meshPromise = null;

export function loadCarryData() {
  if (!carryPromise) {
    carryPromise = fetch('assets/data/carry.json').then(r => {
      if (!r.ok) throw new Error(`carry.json HTTP ${r.status}`);
      return r.json();
    });
  }
  return carryPromise;
}

export function loadRobotMeshes(carryData) {
  if (!meshPromise) {
    const loader = new GLTFLoader();
    meshPromise = Promise.all(
      carryData.bodies.map(b => loader.loadAsync(`assets/meshes/${b.name}.glb`))
    ).then(gltfs => gltfs.map((g, i) => {
      let geom = null;
      g.scene.traverse(o => { if (o.isMesh && !geom) geom = o.geometry; });
      if (geom) geom.computeVertexNormals();
      return { geom, dark: !!carryData.bodies[i].dark, name: carryData.bodies[i].name };
    }));
  }
  return meshPromise;
}

export function frameAt(data, t) {
  const n = data.n;
  const x = clamp(t, 0, n - 1);
  const i0 = Math.floor(x);
  const i1 = Math.min(n - 1, i0 + 1);
  return { f0: data.frames[i0], f1: data.frames[i1], i0, i1, a: x - i0 };
}

// ---------------------------------------------------------------- canvas texture helpers
export function canvasTex(w, h, draw, nearest = false) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (nearest) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
  }
  return tex;
}

export function textPlane(text, {
  color = '#ffffff',
  size = 56,
  weight = 700,
  font = FONT,
  height = 0.34,
  bg = null,
  border = null,
  padX = 22,
  padY = 12,
  radius = 16,
} = {}) {
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `${weight} ${size}px ${font}`;
  const tw = Math.ceil(probe.measureText(text).width);
  const cw = tw + padX * 2;
  const ch = Math.ceil(size * 1.25) + padY * 2;
  const tex = canvasTex(cw, ch, ctx => {
    if (bg || border) {
      ctx.beginPath();
      ctx.roundRect(3, 3, cw - 6, ch - 6, radius);
      if (bg) { ctx.fillStyle = bg; ctx.fill(); }
      if (border) { ctx.strokeStyle = border; ctx.lineWidth = 4; ctx.stroke(); }
    }
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cw / 2, ch / 2 + 1);
  });
  const w = height * (cw / ch);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, height), mat);
  mesh.userData = { w, h: height, mat };
  return mesh;
}

export function loadImageTex(url) {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- WebGL Stage wrapper
export class WebStage {
  constructor(host, { dark = false, shadows = false, fov = 32 } = {}) {
    this.host = host;
    this.dark = dark;
    this.visible = false;
    this.disposed = false;
    this.callbacks = new Set();

    const canvas = document.createElement('canvas');
    canvas.className = 'stage-canvas can-drag';
    host.append(canvas);
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = dark ? 1.12 : 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (shadows) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = dark ? 0.45 : 0.85;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.08, 120);
    this.orbit = { dAz: 0, dEl: 0, dDist: 0, tAz: 0, tEl: 0, tDist: 0 };

    this._setupResize();
    this._setupOrbitDrag();
    this._setupVisibility();
  }

  _setupResize() {
    const update = () => {
      const rect = this.host.getBoundingClientRect();
      const w = Math.max(2, Math.floor(rect.width));
      const h = Math.max(2, Math.floor(rect.height));
      this.width = w;
      this.height = h;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };
    update();
    this._ro = new ResizeObserver(update);
    this._ro.observe(this.host);
  }

  _setupOrbitDrag() {
    let dragging = false, lx = 0, ly = 0;
    const onDown = e => {
      if (e.button !== 0) return;
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
      this.canvas.classList.add('is-dragging');
      this.canvas.setPointerCapture?.(e.pointerId);
    };
    const onMove = e => {
      if (!dragging) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      this.orbit.tAz = clamp(this.orbit.tAz - dx * 0.0065, -2.6, 2.6);
      this.orbit.tEl = clamp(this.orbit.tEl + dy * 0.0045, -0.35, 0.72);
    };
    const onUp = () => {
      dragging = false;
      this.canvas.classList.remove('is-dragging');
    };
    const onDbl = () => {
      this.orbit.tAz = 0;
      this.orbit.tEl = 0;
      this.orbit.tDist = 0;
    };
    this.canvas.addEventListener('pointerdown', onDown);
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    this.canvas.addEventListener('dblclick', onDbl);
  }

  _setupVisibility() {
    let last = performance.now();
    const tick = now => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
      last = now;
      this.orbit.dAz = lerp(this.orbit.dAz, this.orbit.tAz, 1 - Math.exp(-8 * dt));
      this.orbit.dEl = lerp(this.orbit.dEl, this.orbit.tEl, 1 - Math.exp(-8 * dt));
      this.orbit.dDist = lerp(this.orbit.dDist, this.orbit.tDist, 1 - Math.exp(-8 * dt));
      for (const fn of this.callbacks) fn(dt, now * 0.001);
      this.renderer.render(this.scene, this.camera);
      if (this.visible) this._raf = requestAnimationFrame(tick);
    };
    this._io = new IntersectionObserver(entries => {
      this.visible = entries[0]?.isIntersecting ?? false;
      if (this.visible) {
        last = performance.now();
        cancelAnimationFrame(this._raf);
        this._raf = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(this._raf);
      }
    }, { rootMargin: '250px 0px' });
    this._io.observe(this.host);
  }

  setOrbitCamera(target, az, el, dist) {
    const fAz = az + this.orbit.dAz;
    const fEl = clamp(el + this.orbit.dEl, 0.05, 1.35);
    const fDist = Math.max(1.2, dist + this.orbit.dDist);
    this.camera.position.set(
      target[0] + fDist * Math.cos(fEl) * Math.cos(fAz),
      target[1] + fDist * Math.sin(fEl),
      target[2] - fDist * Math.cos(fEl) * Math.sin(fAz),
    );
    this.camera.lookAt(target[0], target[1], target[2]);
  }

  renderOnce() {
    this.renderer.render(this.scene, this.camera);
  }
}
