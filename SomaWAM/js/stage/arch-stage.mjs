// Chapter 02 · Dark Immersive 3D Unified MoT Architecture Stage (Paper Fig. 2a in 3D).
import {
  THREE, RoundedBoxGeometry, C, FONT, MONO, clamp, lerp, seg, smooth, easeOut, lerpKeys,
  canvasTex, textPlane, loadImageTex, loadCarryData, loadRobotMeshes, frameAt, WebStage,
} from './core.mjs';
import { ARCH_STAGE_STEPS, ARCH_STAGE_END } from '../data.mjs';

const EX = {
  w: { x: -3.25, w: 3.55, color: C.blue, glow: C.blueGlow, title: 'Whole-Body World Expert', sub: 'Wan2.2-TI2V-5B · RGB + Skeletal Maps' },
  c: { x: 0.52, w: 3.15, color: C.purp, glow: C.purpGlow, title: 'Coding Expert', sub: 'Qwen3-VL-4B · 60-Slot Relation Code' },
  a: { x: 4.02, w: 2.85, color: C.orng, glow: C.orngGlow, title: 'Action Expert', sub: '0.58B DiT · 16-Step Flow Matching' },
};
const BY = 0.08, BH = 1.32, BD = 1.55, BAND_Y = BY - 0.42;
const WCOL = [-4.38, -3.25, -2.12]; // ego, back, head RGB

const CODE_LINES = [
  { sp: [{ t: 'def lower_body():' }] },
  { sp: [{ t: 'posture = ' }, { t: 'stand', k: 'slot' }], bar: '#cbd5e1', ind: true },
  { sp: [{ t: 'next_posture = ' }, { t: 'kneel', k: 'next' }], bar: C.orng, ind: true },
  { sp: [{ t: 'l_foot = touch(' }, { t: 'floor', k: 'slot' }, { t: ', ' }, { t: 'support', k: 'slot' }, { t: ')' }], bar: C.purp, ind: true },
  { sp: [{ t: 'r_knee_next = touch(' }, { t: 'floor', k: 'next' }, { t: ', ' }, { t: 'support', k: 'next' }, { t: ')' }], bar: C.orng, ind: true },
  { sp: [{ t: 'def upper_body():' }] },
  { sp: [{ t: 'l_hand = touch(' }, { t: 'box', k: 'slot' }, { t: ', ' }, { t: 'grasp', k: 'slot' }, { t: ')' }], bar: C.purp, ind: true },
  { sp: [{ t: 'r_hand = touch(' }, { t: 'box', k: 'slot' }, { t: ', ' }, { t: 'grasp', k: 'slot' }, { t: ')' }], bar: C.purp, ind: true },
  { sp: [{ t: 'scene: ' }, { t: 'box', k: 'scene' }, { t: ' ' }, { t: 'on', k: 'scene' }, { t: ' ' }, { t: 'table', k: 'scene' }], bar: C.grn },
];
const TOTAL_SLOTS = CODE_LINES.flatMap(l => l.sp).filter(s => s.k).length;

function makeNoiseTex() {
  return canvasTex(16, 16, ctx => {
    let s = 13;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      s = (s * 16807) % 2147483647;
      const v = 135 + (s % 120);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }, true);
}

function makeCrossTex() {
  return canvasTex(128, 128, ctx => {
    ctx.fillStyle = '#192a50';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = C.purpGlow;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(36, 36); ctx.lineTo(92, 92);
    ctx.moveTo(92, 36); ctx.lineTo(36, 92);
    ctx.stroke();
  });
}

function drawCodeCard(ctx, W, H, filled) {
  ctx.clearRect(0, 0, W, H);
  // Dark glass card with purple frame
  ctx.fillStyle = 'rgba(13, 25, 52, 0.94)';
  ctx.strokeStyle = C.purpGlow;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(4, 4, W - 8, H - 8, 26); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(160, 108, 213, 0.24)';
  ctx.beginPath(); ctx.roundRect(7, 7, W - 14, 72, [23, 23, 0, 0]); ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.font = `700 38px ${FONT}`;
  ctx.fillStyle = '#e7d5ff';
  ctx.fillText('Relation Code', 30, 44);
  ctx.font = `500 28px ${MONO}`;
  ctx.fillStyle = '#9bb2d9';
  const badge = '60 SLOTS · PARALLEL';
  ctx.fillText(badge, W - 30 - ctx.measureText(badge).width, 44);

  let slotIdx = 0;
  let y = 114;
  const LH = 54;
  for (const line of CODE_LINES) {
    if (line.bar) {
      ctx.fillStyle = line.bar;
      ctx.beginPath();
      ctx.roundRect(line.ind ? 32 : 18, y - 18, 6, 36, 3);
      ctx.fill();
    }
    let x = line.ind ? 54 : (line.bar ? 34 : 26);
    for (const sp of line.sp) {
      ctx.font = `500 32px ${MONO}`;
      if (!sp.k) {
        ctx.fillStyle = '#dbe6f7';
        ctx.fillText(sp.t, x, y);
        x += ctx.measureText(sp.t).width;
        continue;
      }
      const on = slotIdx < filled;
      slotIdx++;
      const col = sp.k === 'next' ? '#ffbe66' : sp.k === 'scene' ? '#6ee7b7' : '#d8b4fe';
      const bg = sp.k === 'next' ? 'rgba(232,138,23,0.22)' : sp.k === 'scene' ? 'rgba(38,147,107,0.24)' : 'rgba(160,108,213,0.28)';
      if (on) {
        const tw = ctx.measureText(sp.t).width + 16;
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.roundRect(x - 2, y - 21, tw, 42, 8); ctx.fill();
        if (sp.k === 'next') {
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = C.orngGlow;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = col;
        ctx.fillText(sp.t, x + 6, y);
        x += tw + 3;
      } else {
        ctx.strokeStyle = 'rgba(197,155,240,0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(x, y - 17, 36, 34, 6); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 11, y - 7); ctx.lineTo(x + 25, y + 7);
        ctx.moveTo(x + 25, y - 7); ctx.lineTo(x + 11, y + 7);
        ctx.stroke();
        x += 44;
      }
    }
    y += LH;
  }
}

function makeTrapMesh(label, flip = false) {
  const sh = new THREE.Shape();
  sh.moveTo(-0.40, -0.15); sh.lineTo(0.40, -0.15);
  sh.lineTo(0.25, 0.15); sh.lineTo(-0.25, 0.15); sh.closePath();
  const geom = new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  geom.translate(0, 0, -0.12);
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#1b2e59', roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.92 });
  const mesh = new THREE.Mesh(geom, mat);
  if (flip) mesh.rotation.z = Math.PI;
  const edgeMat = new THREE.LineBasicMaterial({ color: '#8ab4f8', transparent: true, opacity: 0.75 });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geom, 30), edgeMat);
  if (flip) edges.rotation.z = Math.PI;
  const lbl = textPlane(label, { color: '#e6f0ff', size: 42, weight: 700, height: 0.18 });
  lbl.position.z = 0.15;
  grp.add(mesh, edges, lbl);
  grp.userData = { mat, edgeMat, lblMat: lbl.userData.mat };
  return grp;
}

function makeTokenCube(kind, color, noiseTex, crossTex) {
  const geo = new THREE.BoxGeometry(0.23, 0.23, 0.23);
  const map = kind === 'noisy' ? noiseTex : kind === 'empty' ? crossTex : null;
  const base = kind === 'text' ? '#8ea2c9' : kind === 'empty' ? '#192a50' : color;
  const mat = new THREE.MeshStandardMaterial({
    color: base,
    map,
    emissive: base,
    emissiveIntensity: kind === 'text' ? 0.15 : 0.38,
    roughness: 0.35,
    transparent: true,
    opacity: 0.95,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const edgeMat = new THREE.LineBasicMaterial({ color: kind === 'text' ? '#cbd5e1' : '#ffffff', transparent: true, opacity: 0.55 });
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
  mesh.userData = { mat, edgeMat };
  return mesh;
}

function makeImgCard(tex, size, borderColor) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  const frameGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(size + 0.03, size + 0.03));
  const frameMat = new THREE.LineBasicMaterial({ color: borderColor, transparent: true, opacity: 0.9 });
  const frame = new THREE.LineSegments(frameGeo, frameMat);
  frame.position.z = 0.005;
  grp.add(plane, frame);
  grp.userData = { mat, frameMat, plane };
  return grp;
}

export class ArchStage {
  constructor(host, { onStep, onProgress } = {}) {
    this.onStep = onStep;
    this.onProgress = onProgress;
    this.playing = true;
    this.time = 0;
    this.stepIdx = -1;

    this.stage = new WebStage(host, { dark: true, shadows: false, fov: 30 });
    this._setupLights();
    this.ready = this._build();
  }

  _setupLights() {
    const s = this.stage.scene;
    s.add(new THREE.HemisphereLight('#b5d0ff', '#0b1630', 0.95));
    const p1 = new THREE.PointLight(C.blueGlow, 3.2, 24); p1.position.set(-4, 4, 6); s.add(p1);
    const p2 = new THREE.PointLight(C.purpGlow, 2.8, 24); p2.position.set(1, 5, 5); s.add(p2);
    const p3 = new THREE.PointLight(C.orngGlow, 2.8, 24); p3.position.set(5, 3, 6); s.add(p3);
    const dir = new THREE.DirectionalLight('#ffffff', 1.1); dir.position.set(2, 6, 8); s.add(dir);

    // Subtle glowing floor grid below architecture
    const grid = new THREE.GridHelper(28, 28, '#28457e', '#1a2f5c');
    grid.position.y = -3.3;
    grid.material.transparent = true;
    grid.material.opacity = 0.42;
    s.add(grid);
  }

  async _build() {
    const s = this.stage.scene;
    this.noiseTex = makeNoiseTex();
    this.crossTex = makeCrossTex();

    // Load real prediction frames for World Expert visual streams
    this.curTex = [
      loadImageTex('assets/pred/carry_box/gt_ego_00.jpg'),
      loadImageTex('assets/pred/carry_box/gt_back_00.jpg'),
      loadImageTex('assets/pred/carry_box/obs_rgb.jpg'),
    ];
    this.futEgo = Array.from({ length: 16 }, (_, i) => loadImageTex(`assets/pred/carry_box/pred_ego_${String(i).padStart(2, '0')}.jpg`));
    this.futBack = Array.from({ length: 16 }, (_, i) => loadImageTex(`assets/pred/carry_box/pred_back_${String(i).padStart(2, '0')}.jpg`));
    this.futRgb = Array.from({ length: 16 }, (_, i) => loadImageTex(`assets/pred/carry_box/pred_rgb_${String(i).padStart(2, '0')}.jpg`));

    // 1. Three Expert Blocks
    this.experts = {};
    for (const [id, cfg] of Object.entries(EX)) {
      const grp = new THREE.Group();
      grp.position.set(cfg.x, BY, 0);
      const geom = new RoundedBoxGeometry(cfg.w, BH, BD, 4, 0.14);
      const mat = new THREE.MeshPhysicalMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.22,
        roughness: 0.25,
        metalness: 0.08,
        transmission: 0.15,
        transparent: true,
        opacity: 0.88,
      });
      const box = new THREE.Mesh(geom, mat);
      const edgeMat = new THREE.LineBasicMaterial({ color: cfg.glow, transparent: true, opacity: 0.92 });
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geom, 24), edgeMat);
      const title = textPlane(cfg.title, { color: '#ffffff', size: 46, weight: 800, height: 0.30 });
      title.position.set(0, 0.34, BD / 2 + 0.02);
      const sub = textPlane(cfg.sub, { color: '#d7e6ff', size: 28, weight: 500, height: 0.16 });
      sub.position.set(0, 0.05, BD / 2 + 0.02);
      grp.add(box, edge, title, sub);
      s.add(grp);
      this.experts[id] = { grp, mat, edgeMat };
    }

    // 2. Cross-Expert Attention Band spanning all 3 experts
    const bandGeo = new RoundedBoxGeometry(11.3, 0.36, 1.98, 4, 0.11);
    this.bandMat = new THREE.MeshStandardMaterial({
      color: '#192b52',
      emissive: '#3c94dd',
      emissiveIntensity: 0.16,
      roughness: 0.32,
      transparent: true,
      opacity: 0.94,
    });
    this.bandGrp = new THREE.Group();
    this.bandGrp.position.set(0.32, BAND_Y, 0);
    const bandMesh = new THREE.Mesh(bandGeo, this.bandMat);
    const bandEdge = new THREE.LineSegments(new THREE.EdgesGeometry(bandGeo, 24), new THREE.LineBasicMaterial({ color: '#9cc2ff', transparent: true, opacity: 0.75 }));
    const bandLbl = textPlane('Cross-Expert Attention', { color: '#f0f6ff', size: 44, weight: 700, height: 0.23 });
    bandLbl.position.set(0, 0, 1.01);
    this.bandGrp.add(bandMesh, bandEdge, bandLbl);
    s.add(this.bandGrp);

    // 3. World Expert streams (inputs below, decoders + 3-frame stacks above)
    this.worldGrp = new THREE.Group();
    s.add(this.worldGrp);
    this.trainGrp = new THREE.Group(); // Ego & Back (dimmed in inference chapter!)
    this.rgbGrp = new THREE.Group();
    this.worldGrp.add(this.trainGrp, this.rgbGrp);

    this.wInCards = [];
    this.wOutStacks = [];
    const viewLabels = ['Ego Map', 'Back Map', 'Head RGB'];
    for (let v = 0; v < 3; v++) {
      const parent = v < 2 ? this.trainGrp : this.rgbGrp;
      const x = WCOL[v];
      const inCard = makeImgCard(this.curTex[v], 0.88, C.blueGlow);
      inCard.position.set(x, -2.38, 0);
      const lbl = textPlane(viewLabels[v], { color: v < 2 ? '#9cc2ff' : '#ffffff', size: 34, weight: 600, height: 0.17 });
      lbl.position.set(x, -2.96, 0.02);
      const vae = makeTrapMesh('VAE', false);
      vae.position.set(x, -1.62, 0);
      const tokC = makeTokenCube('clean', C.blue, this.noiseTex, this.crossTex);
      tokC.position.set(x - 0.16, -1.04, 0);
      const tokN = makeTokenCube('noisy', C.blueGlow, this.noiseTex, this.crossTex);
      tokN.position.set(x + 0.16, -1.04, 0);

      const tokOut1 = makeTokenCube('den', C.blueGlow, this.noiseTex, this.crossTex);
      tokOut1.position.set(x - 0.15, 0.96, 0);
      const tokOut2 = makeTokenCube('den', C.blueGlow, this.noiseTex, this.crossTex);
      tokOut2.position.set(x + 0.15, 0.96, 0);
      const dec = makeTrapMesh('Dec', true);
      dec.position.set(x, 1.42, 0);

      // 3-layer stack of predicted frames
      const stack = [];
      for (let k = 2; k >= 0; k--) {
        const texArr = v === 0 ? this.futEgo : v === 1 ? this.futBack : this.futRgb;
        const card = makeImgCard(texArr[0], 0.86, C.blueGlow);
        card.position.set(x + k * 0.08, 2.34 + k * 0.08, -k * 0.16);
        parent.add(card);
        stack.push({ card, k });
      }
      parent.add(inCard, lbl, vae, tokC, tokN, tokOut1, tokOut2, dec);
      this.wInCards.push(inCard);
      this.wOutStacks.push(stack);
    }

    // Dashed blue "training only" cage around Ego & Back streams
    this.trainCage = new THREE.Group();
    const mkDash = (x0, y0, x1, y1, z) => {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y0, z),
        new THREE.Vector3(x1, y1, z), new THREE.Vector3(x0, y1, z), new THREE.Vector3(x0, y0, z),
      ]);
      const m = new THREE.LineDashedMaterial({ color: C.blueGlow, dashSize: 0.14, gapSize: 0.09, transparent: true, opacity: 0 });
      const l = new THREE.Line(g, m);
      l.computeLineDistances();
      return { l, m };
    };
    this.cageTop = mkDash(-4.98, 0.78, -2.68, 3.05, 0.55);
    this.cageBot = mkDash(-4.98, -3.14, -2.68, -0.78, 0.55);
    this.trainBadge = textPlane('training only · dropped at inference', {
      color: '#cfe4ff', size: 30, weight: 700, height: 0.20,
      bg: 'rgba(13,26,56,0.94)', border: C.blueGlow, padX: 18, padY: 9, radius: 13,
    });
    this.trainBadge.position.set(-3.83, 3.04, 0.62);
    this.trainCage.add(this.cageTop.l, this.cageBot.l, this.trainBadge);
    s.add(this.trainCage);

    // 4. Coding Expert tokens & floating high-DPI Relation Code card
    this.codeGrp = new THREE.Group();
    s.add(this.codeGrp);
    const promptPill = textPlane('“Lift box & place on low table”', {
      color: '#dce7fa', size: 30, weight: 600, height: 0.22,
      bg: 'rgba(25,42,80,0.86)', border: '#6b84b4', padX: 18, padY: 10, radius: 14,
    });
    promptPill.position.set(EX.c.x - 0.65, -1.78, 0);
    const tplPill = textPlane('60-Slot Code Template', {
      color: '#ead9ff', size: 30, weight: 700, height: 0.22,
      bg: 'rgba(62,38,98,0.82)', border: C.purpGlow, padX: 18, padY: 10, radius: 14,
    });
    tplPill.position.set(EX.c.x + 0.65, -2.26, 0);
    this.codeGrp.add(promptPill, tplPill);

    for (let i = 0; i < 3; i++) {
      const t = makeTokenCube('text', '#8ea2c9', this.noiseTex, this.crossTex);
      t.position.set(EX.c.x - 1.05 + i * 0.34, -1.04, 0);
      this.codeGrp.add(t);
    }
    for (let i = 0; i < 4; i++) {
      const e = makeTokenCube('empty', C.purp, this.noiseTex, this.crossTex);
      e.position.set(EX.c.x + 0.12 + i * 0.34, -1.04, 0);
      this.codeGrp.add(e);
    }
    this.codeOutToks = Array.from({ length: 5 }, (_, i) => {
      const t = makeTokenCube('clean', C.purpGlow, this.noiseTex, this.crossTex);
      t.position.set(EX.c.x - 0.68 + i * 0.34, 0.96, 0);
      this.codeGrp.add(t);
      return t;
    });

    // Dynamic CanvasTexture for Relation Code Card
    this.codeCanvas = document.createElement('canvas');
    this.codeCanvas.width = 960;
    this.codeCanvas.height = 620;
    this.codeCtx = this.codeCanvas.getContext('2d');
    drawCodeCard(this.codeCtx, 960, 620, 0);
    this.codeTex = new THREE.CanvasTexture(this.codeCanvas);
    this.codeTex.colorSpace = THREE.SRGBColorSpace;
    this.codeTex.anisotropy = 8;
    this.codeCardMat = new THREE.MeshBasicMaterial({ map: this.codeTex, transparent: true, opacity: 0 });
    this.codeCard = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 3.05 * (620 / 960)), this.codeCardMat);
    this.codeCard.position.set(EX.c.x, 2.28, 0.04);
    this.codeGrp.add(this.codeCard);
    this._lastFilled = -1;

    // 5. Action Expert tokens + Curved Bridge Arc + 3D Ghost Unitree G1 output!
    this.actGrp = new THREE.Group();
    s.add(this.actGrp);
    const statePill = textPlane('Robot State sₜ', {
      color: '#ffdfad', size: 30, weight: 700, height: 0.22,
      bg: 'rgba(84,48,14,0.84)', border: C.orngGlow, padX: 16, padY: 10, radius: 14,
    });
    statePill.position.set(EX.a.x - 0.62, -2.26, 0);
    const noisePill = textPlane('Noisy Actions (H=16)', {
      color: '#ffdfad', size: 30, weight: 700, height: 0.22,
      bg: 'rgba(84,48,14,0.84)', border: C.orngGlow, padX: 16, padY: 10, radius: 14,
    });
    noisePill.position.set(EX.a.x + 0.56, -1.78, 0);
    this.actGrp.add(statePill, noisePill);

    const stTok = makeTokenCube('clean', C.orng, this.noiseTex, this.crossTex);
    stTok.position.set(EX.a.x - 0.85, -1.04, 0);
    this.actGrp.add(stTok);
    for (let i = 0; i < 3; i++) {
      const nt = makeTokenCube('noisy', C.orngGlow, this.noiseTex, this.crossTex);
      nt.position.set(EX.a.x - 0.15 + i * 0.36, -1.04, 0);
      this.actGrp.add(nt);
    }
    for (let i = 0; i < 4; i++) {
      const ot = makeTokenCube('clean', C.orngGlow, this.noiseTex, this.crossTex);
      ot.position.set(EX.a.x - 0.54 + i * 0.36, 0.96, 0);
      this.actGrp.add(ot);
    }

    // Glowing curved bridge arc from Relation Code card -> Action Expert
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(EX.c.x + 1.54, 2.25, 0.18),
      new THREE.Vector3(EX.c.x + 2.45, 2.25, 0.65),
      new THREE.Vector3(EX.a.x - 0.65, 0.78, 0.45)
    );
    const bridgeGeo = new THREE.TubeGeometry(curve, 44, 0.036, 10, false);
    this.bridgeMat = new THREE.MeshBasicMaterial({ color: C.purpGlow, transparent: true, opacity: 0 });
    this.bridgeTube = new THREE.Mesh(bridgeGeo, this.bridgeMat);
    const endPt = curve.getPoint(1);
    const endTan = curve.getTangent(1);
    this.bridgeHead = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 16), this.bridgeMat);
    this.bridgeHead.position.copy(endPt);
    this.bridgeHead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endTan);
    s.add(this.bridgeTube, this.bridgeHead);

    // Animated attention pulses traveling inside Cross-Expert Attention band
    const pulseGeo = new THREE.SphereGeometry(0.085, 16, 12);
    this.wcPulses = Array.from({ length: 5 }, () => {
      const m = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: C.blueGlow, transparent: true, opacity: 0 }));
      m.position.set(0, BAND_Y, 0.92);
      s.add(m);
      return m;
    });
    this.xaPulses = Array.from({ length: 6 }, (_, k) => {
      const m = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? C.blueGlow : C.purpGlow, transparent: true, opacity: 0 }));
      m.position.set(0, BAND_Y, 0.94);
      s.add(m);
      return m;
    });

    // Top column headers (kept clear of both top UI bar and Relation Code card / training cage)
    const hdr1 = textPlane('① Body & World', { color: '#7cc4ff', size: 40, weight: 800, height: 0.25 });
    hdr1.position.set(EX.w.x, 3.54, 0);
    const hdr2 = textPlane('② Body in the World', { color: '#d8b4fe', size: 40, weight: 800, height: 0.25 });
    hdr2.position.set(EX.c.x, 3.54, 0);
    const hdr3 = textPlane('③ Whole-Body Action', { color: '#ffbe66', size: 40, weight: 800, height: 0.25 });
    hdr3.position.set(EX.a.x, 3.54, 0);
    s.add(hdr1, hdr2, hdr3);

    // 3D Action Ghost Robot (uses actual Unitree G1 meshes once loaded!)
    this.actionStageGrp = new THREE.Group();
    this.actionStageGrp.position.set(EX.a.x - 0.12, 1.32, 0.15);
    s.add(this.actionStageGrp);
    this.ghostLoaded = false;
    this._loadActionGhosts();

    // Inference latency pill (appears in Chapter 06, clear of bottom UI bar)
    this.infPill = textPlane('RGB-only inference · 113.7 ms (8.8 Hz) on 1× RTX 4090', {
      color: '#ffffff', size: 32, weight: 700, height: 0.24,
      bg: 'rgba(29,122,89,0.92)', border: '#6ee7b7', padX: 22, padY: 11, radius: 16,
    });
    this.infPill.position.set(1.55, -2.95, 0.65);
    this.infPill.userData.mat.opacity = 0;
    s.add(this.infPill);

    this.stage.callbacks.add((dt, wall) => this._update(dt, wall));
    this._applyAt(0, 0);
    this.stage.renderOnce();
  }

  async _loadActionGhosts() {
    try {
      const data = await loadCarryData();
      const meshDefs = await loadRobotMeshes(data);
      const frames = [415, 455, 495]; // standing -> squat -> kneeling with box!
      const opacities = [0.95, 0.48, 0.28];
      const offsets = [-0.52, 0.08, 0.68];
      const colors = ['#d7dde8', '#8ab4f8', '#f5b056'];

      this.ghostRobots = frames.map((fi, idx) => {
        const g = new THREE.Group();
        g.position.set(offsets[idx], 0, -idx * 0.22);
        g.scale.setScalar(1.22);
        const zGrp = new THREE.Group();
        zGrp.rotation.x = -Math.PI / 2;
        zGrp.rotation.z = 0.65;
        g.add(zGrp);

        const { f0 } = frameAt(data, fi);
        const pel = f0.b[data.pelvis_idx];
        const mat = new THREE.MeshStandardMaterial({
          color: colors[idx],
          emissive: idx === 0 ? '#111827' : colors[idx],
          emissiveIntensity: idx === 0 ? 0.05 : 0.28,
          roughness: 0.38,
          metalness: 0.2,
          transparent: true,
          opacity: opacities[idx],
          depthWrite: idx === 0,
        });
        for (let i = 0; i < meshDefs.length; i++) {
          const p = f0.b[i];
          const m = new THREE.Mesh(meshDefs[i].geom, mat);
          m.position.set(p[0] - pel[0], p[1] - pel[1], p[2]);
          m.quaternion.set(p[4], p[5], p[6], p[3]);
          zGrp.add(m);
        }
        // Small box in hands
        const bs = data.box_size;
        const bp = f0.box;
        const bm = new THREE.Mesh(
          new THREE.BoxGeometry(bs[0], bs[1], bs[2]),
          new THREE.MeshStandardMaterial({ color: idx === 0 ? '#e6c229' : C.orngGlow, transparent: true, opacity: opacities[idx] })
        );
        bm.position.set(bp[0] - pel[0], bp[1] - pel[1], bp[2]);
        bm.quaternion.set(bp[4], bp[5], bp[6], bp[3]);
        zGrp.add(bm);

        this.actionStageGrp.add(g);
        return { g, mat, baseOp: opacities[idx] };
      });
      this.ghostLoaded = true;
    } catch (err) {
      console.warn('Action 3D ghosts fallback:', err);
    }
  }

  play() { this.playing = true; }
  pause() { this.playing = false; }
  replay() { this.time = 0; this.playing = true; }
  seek(sec) { this.time = clamp(sec, 0, ARCH_STAGE_END); this._applyAt(this.time, performance.now() * 0.001); }

  _update(dt, wall) {
    if (this.playing) {
      this.time += dt;
      if (this.time >= ARCH_STAGE_END) {
        this.time = ARCH_STAGE_END;
        this.playing = false;
      }
    }
    this._applyAt(this.time, wall);
    this.onProgress?.(this.time / ARCH_STAGE_END);
  }

  _applyAt(sec, wall) {
    let idx = 0;
    for (let i = ARCH_STAGE_STEPS.length - 1; i >= 0; i--) {
      if (sec >= ARCH_STAGE_STEPS[i].t) { idx = i; break; }
    }
    if (idx !== this.stepIdx) {
      this.stepIdx = idx;
      this.onStep?.(idx, ARCH_STAGE_STEPS[idx]);
    }

    // 1. Experts assemble
    const sW = easeOut(seg(sec, 0.1, 1.0));
    const sC = easeOut(seg(sec, 0.45, 1.35));
    const sA = easeOut(seg(sec, 0.8, 1.7));
    this.experts.w.grp.scale.set(1, Math.max(0.01, sW), 1);
    this.experts.c.grp.scale.set(1, Math.max(0.01, sC), 1);
    this.experts.a.grp.scale.set(1, Math.max(0.01, sA), 1);
    this.bandGrp.scale.set(Math.max(0.01, easeOut(seg(sec, 0.9, 1.9))), 1, 1);

    // Glows per phase
    const glowW = smooth(seg(sec, 2.2, 3.2)) * (1 - smooth(seg(sec, 8.8, 10.0)));
    const glowC = smooth(seg(sec, 5.6, 6.6)) * (1 - smooth(seg(sec, 11.5, 12.6)));
    const glowA = smooth(seg(sec, 12.2, 13.2)) * (1 - smooth(seg(sec, 16.5, 17.5)));
    this.experts.w.mat.emissiveIntensity = 0.2 + 0.35 * glowW * (0.7 + 0.3 * Math.sin(wall * 5));
    this.experts.c.mat.emissiveIntensity = 0.2 + 0.35 * glowC * (0.7 + 0.3 * Math.sin(wall * 5 + 1));
    this.experts.a.mat.emissiveIntensity = 0.2 + 0.35 * glowA * (0.7 + 0.3 * Math.sin(wall * 5 + 2));

    // 2. World streams & live frame cycling
    const worldVis = smooth(seg(sec, 2.2, 3.6));
    const infFade = smooth(seg(sec, 16.0, 17.6));
    this.worldGrp.visible = worldVis > 0.01;
    const trainOp = worldVis * (1 - 0.82 * infFade);
    this.trainGrp.traverse(o => {
      if (o.material && 'opacity' in o.material) o.material.opacity = trainOp;
    });
    this.rgbGrp.traverse(o => {
      if (o.material && 'opacity' in o.material) o.material.opacity = worldVis;
    });

    // Cycle predicted frames smoothly across stacks
    const frameStep = Math.floor(wall * 5.5) % 16;
    for (let v = 0; v < 3; v++) {
      const arr = v === 0 ? this.futEgo : v === 1 ? this.futBack : this.futRgb;
      for (const { card, k } of this.wOutStacks[v]) {
        const fi = (frameStep + 16 - k * 3) % 16;
        card.userData.mat.map = arr[fi];
      }
    }

    // Training-only cage fades in during Chapter 06
    this.cageTop.m.opacity = 0.9 * infFade;
    this.cageBot.m.opacity = 0.9 * infFade;
    this.trainBadge.userData.mat.opacity = infFade;
    this.infPill.userData.mat.opacity = infFade;

    // 3. Coding Expert + Parallel Slot Filling
    const codeVis = smooth(seg(sec, 5.4, 6.4));
    this.codeGrp.visible = codeVis > 0.01;
    this.codeCardMat.opacity = codeVis;
    const filled = Math.round(smooth(seg(sec, 6.0, 9.0)) * TOTAL_SLOTS);
    if (filled !== this._lastFilled) {
      this._lastFilled = filled;
      drawCodeCard(this.codeCtx, 960, 620, filled);
      this.codeTex.needsUpdate = true;
    }

    // World -> Coding pulses
    const wcOn = smooth(seg(sec, 5.6, 6.4)) * (1 - smooth(seg(sec, 9.4, 10.4)));
    this.wcPulses.forEach((m, k) => {
      const ph = (wall * 0.75 + k / this.wcPulses.length) % 1;
      m.position.x = lerp(EX.w.x, EX.c.x, ph);
      m.material.opacity = wcOn * Math.sin(ph * Math.PI);
    });

    // 4. Cross-Expert Attention + Bridge Arc -> Action Expert
    const xaOn = smooth(seg(sec, 9.2, 10.2)) * (1 - smooth(seg(sec, 15.6, 16.5)));
    this.bridgeMat.opacity = smooth(seg(sec, 9.4, 10.5)) * (0.75 + 0.25 * Math.sin(wall * 4));
    this.xaPulses.forEach((m, k) => {
      const ph = (wall * 0.65 + k / this.xaPulses.length) % 1;
      const startX = k % 2 === 0 ? EX.w.x : EX.c.x;
      m.position.x = lerp(startX, EX.a.x, ph);
      m.material.opacity = xaOn * Math.sin(ph * Math.PI);
    });

    // 5. Action Expert + 3D Ghost Unitree G1 poses
    const actVis = smooth(seg(sec, 12.2, 13.6));
    this.actGrp.visible = actVis > 0.01;
    if (this.ghostLoaded && this.ghostRobots) {
      this.ghostRobots.forEach(({ g, mat, baseOp }, k) => {
        const pop = easeOut(seg(sec, 12.6 + k * 0.6, 13.6 + k * 0.6));
        g.visible = pop > 0.01;
        g.scale.setScalar(0.6 + 0.62 * pop);
        mat.opacity = baseOp * pop;
      });
    }

    // Gentle cinematic camera sweep across the front of all three experts (-pi/2 faces +Z)
    const az = lerpKeys(sec, [[0, -1.46], [5.8, -1.56], [12.6, -1.66], [20.5, -1.57]]);
    const el = lerpKeys(sec, [[0, 0.14], [10.0, 0.18], [20.5, 0.14]]);
    const dist = lerpKeys(sec, [[0, 17.8], [9.4, 17.0], [16.0, 17.6], [20.5, 18.0]]);
    this.stage.setOrbitCamera([0.3, 0.05, 0], az, el, dist);
  }
}
