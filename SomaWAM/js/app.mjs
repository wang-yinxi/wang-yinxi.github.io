// Main interactive controller for the SomaWAM project page.
import {
  HERO_REEL, REAL_TASKS, GENERALIZATION_CASES, SIM_TASKS, PRED_CASES,
  SIMPLE_TABLE, ABLATION_GROUPS, REAL_ABLATIONS,
  BODY_STAGE_STEPS, BODY_STAGE_END, ARCH_STAGE_STEPS, ARCH_STAGE_END,
  OVERVIEW_CHAPTERS,
} from './data.mjs';
import { mountSparkles } from './sparkles.mjs';
import { KP_COLORS, heatCss } from './stage/core.mjs';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let stageCodeData = null;
let simClipsMeta = null;
const stages = new Map();
window.__stages = stages;

function announce(msg) {
  const el = $('#page-status');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => el.classList.remove('visible'), 3200);
}

// ------------------------------------------------------------------ Shared Relation Code HTML renderer
// Strictly follows _next semantics: highlight ONLY lines where next differs from current.
const LOW_PARTS = ['pelvis', 'l_knee', 'r_knee', 'l_foot', 'r_foot'];
const UP_PARTS = ['torso', 'head', 'l_shoulder', 'r_shoulder', 'l_elbow', 'r_elbow', 'l_hand', 'r_hand'];

function renderStageCodeCard(stageObj) {
  if (!stageObj) return '';
  const lines = [];
  lines.push(`<div class="code-line"><span class="code-kw">def</span>&nbsp;<span>lower_body():</span></div>`);
  lines.push(`<div class="code-line ind"><span>posture =</span> <span class="tok tok-cur">${stageObj.posture}</span></div>`);
  if (stageObj.next_posture && stageObj.next_posture !== stageObj.posture) {
    lines.push(`<div class="code-line ind is-next-diff"><span>next_posture =</span> <span class="tok tok-next">${stageObj.next_posture}</span></div>`);
  }
  const addPart = p => {
    const [a, b, c, d] = stageObj.parts[p] || ['none', 'none', 'none', 'none'];
    if (a !== 'none') {
      lines.push(`<div class="code-line ind"><span>${p} = touch(</span><span class="tok tok-cur">${a}</span><span>,</span> <span class="tok tok-cur">${b}</span><span>)</span></div>`);
    }
    if (c !== a || d !== b) {
      lines.push(`<div class="code-line ind is-next-diff"><span>${p}_next = touch(</span><span class="tok tok-next">${c}</span><span>,</span> <span class="tok tok-next">${d}</span><span>)</span></div>`);
    }
  };
  LOW_PARTS.forEach(addPart);
  lines.push(`<div class="code-line" style="margin-top:4px"><span class="code-kw">def</span>&nbsp;<span>upper_body():</span></div>`);
  UP_PARTS.forEach(addPart);
  const sceneSpans = (stageObj.scene || []).map(trip =>
    trip.filter(Boolean).map(w => `<span class="tok tok-scene">${w}</span>`).join(' ')
  ).join('<span>;</span> ');
  lines.push(`<div class="code-line" style="margin-top:4px"><span class="code-kw">scene:</span> ${sceneSpans}</div>`);
  return lines.join('');
}

function renderCarryCodeCard(val, nx) {
  const eq = (a, b) => (Array.isArray(a) ? a[0] === b[0] && a[1] === b[1] : a === b);
  const slot = (txt, isNext) => `<span class="tok ${isNext ? 'tok-next' : 'tok-cur'}">${txt}</span>`;
  const pairLine = (name, cur, nxt) => {
    const diff = !eq(cur, nxt);
    return `<div class="code-line ind ${diff ? 'is-next-diff' : ''}"><span>${name} = touch(</span>${slot(cur[0], false)}<span>,</span> ${slot(cur[1], false)}<span>)</span> <span class="code-dim">→</span> <span>touch(</span>${slot(nxt[0], true)}<span>,</span> ${slot(nxt[1], true)}<span>)</span></div>`;
  };
  const postDiff = val.posture !== nx.posture;
  const sceneHtml = val.scene.filter(Boolean).map(w => `<span class="tok tok-scene">${w}</span>`).join(' ');
  return [
    `<div class="code-line"><span class="code-kw">def</span>&nbsp;<span>lower_body():</span></div>`,
    `<div class="code-line ind ${postDiff ? 'is-next-diff' : ''}"><span>posture =</span> ${slot(val.posture, false)} <span class="code-dim">→</span> ${slot(nx.posture, true)}</div>`,
    pairLine('r_knee', val.r_knee, nx.r_knee),
    pairLine('l_foot', val.l_foot, nx.l_foot),
    pairLine('r_foot', val.r_foot, nx.r_foot),
    `<div class="code-line" style="margin-top:4px"><span class="code-kw">def</span>&nbsp;<span>upper_body():</span></div>`,
    pairLine('l_hand', val.l_hand, nx.l_hand),
    pairLine('r_hand', val.r_hand, nx.r_hand),
    `<div class="code-line ind code-dim">pelvis, l_knee, torso, head, shoulders, elbows = touch(none, none)</div>`,
    `<div class="code-line" style="margin-top:4px"><span class="code-kw">scene:</span> ${sceneHtml}</div>`,
  ].join('');
}

// ------------------------------------------------------------------ 2D Skeletal Map SVG renderer
function drawSkeletalSVG(svgEl, pts, bones, load, colorize) {
  if (!svgEl || !pts) return;
  const parts = [];
  bones.forEach(([u, v], b) => {
    const col = colorize > 0.05 ? heatCss(load[b]) : '#8e949b';
    parts.push(`<line x1="${pts[u][0].toFixed(3)}" y1="${pts[u][1].toFixed(3)}" x2="${pts[v][0].toFixed(3)}" y2="${pts[v][1].toFixed(3)}" stroke="${col}" stroke-width="0.018" stroke-linecap="round"/>`);
  });
  pts.forEach((p, i) => {
    parts.push(`<circle cx="${p[0].toFixed(3)}" cy="${p[1].toFixed(3)}" r="0.015" fill="${KP_COLORS[i]}"/>`);
  });
  svgEl.innerHTML = parts.join('');
}

// ------------------------------------------------------------------ Hero Showcase (6-task live reel + teaser + overview)
function setupHeroShowcase() {
  const strip = $('#hero-reel-strip');
  if (strip) {
    strip.innerHTML = HERO_REEL.map(item => `
      <button type="button" class="reel-tile" data-jump-task="${item.key}" aria-label="Jump to ${item.name} real-world demonstrations">
        <span class="reel-badge">Autonomous · ${item.speed}×</span>
        <video muted loop playsinline autoplay preload="metadata" poster="${item.poster}" data-speed="${item.speed}">
          <source src="${item.src}" type="video/mp4">
        </video>
        <div class="reel-info">
          <strong>${item.name}</strong>
          <span>${item.score} progress</span>
        </div>
      </button>
    `).join('');

    $$('video', strip).forEach(v => {
      const sp = Number(v.dataset.speed) || 2;
      v.addEventListener('loadedmetadata', () => { v.playbackRate = sp; });
      v.playbackRate = sp;
      if (!reducedMotion.matches) v.play().catch(() => {});
    });

    strip.addEventListener('click', e => {
      const btn = e.target.closest('[data-jump-task]');
      if (!btn) return;
      selectRealTask(btn.dataset.jumpTask);
      $('#real-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // Segmented tabs between Live Reel / Paper Teaser / Full Video
  const tabs = $$('[data-teaser-tab]');
  const panels = $$('[data-teaser-panel]');
  tabs.forEach(tab => tab.addEventListener('click', () => {
    const id = tab.dataset.teaserTab;
    tabs.forEach(t => t.setAttribute('aria-selected', t === tab));
    panels.forEach(p => { p.hidden = p.dataset.teaserPanel !== id; });
    if (id !== 'overview') $('#teaser-overview-video')?.pause();
  }));
}

// ------------------------------------------------------------------ 3D Stages UI + Mounting
function setupStageUI(section, steps, duration) {
  const el = $(`[data-stage="${section}"]`);
  const caption = $('.stage-caption', el);
  const chapters = $('.timeline-chapters', el);
  const fill = $('.timeline-fill', el);
  const toggle = $('[data-action="toggle"]', el);
  const ui = { el, caption, fill, toggle, buttons: [] };

  steps.forEach(step => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.left = `${(step.t / duration) * 100}%`;
    btn.setAttribute('aria-label', `Jump to ${step.label}`);
    btn.innerHTML = `<span>${step.label}</span>`;
    btn.addEventListener('click', () => {
      const sc = stages.get(section)?.scene;
      if (!sc) return;
      sc.seek(step.t + 0.02);
      sc.play();
      setStagePaused(ui, false);
    });
    chapters.append(btn);
    ui.buttons.push(btn);
  });

  ui.setStep = (idx, step) => {
    $('.step-index', caption).textContent = String(idx + 1).padStart(2, '0');
    $('.step-label', caption).textContent = step.label;
    $('.step-text', caption).textContent = step.text;
    ui.buttons.forEach((b, i) => {
      b.classList.toggle('is-done', i < idx);
      b.classList.toggle('is-current', i === idx);
    });
  };

  ui.setProgress = p => {
    fill.style.transform = `scaleX(${Math.max(0, Math.min(1, p))})`;
    if (p >= 0.999 && !toggle.classList.contains('is-paused')) setStagePaused(ui, true);
  };

  toggle.addEventListener('click', () => {
    const sc = stages.get(section)?.scene;
    if (!sc) return;
    const paused = toggle.classList.contains('is-paused');
    if (paused) {
      if (sc.time >= duration - 0.05) sc.replay();
      else sc.play();
      setStagePaused(ui, false);
    } else {
      sc.pause();
      setStagePaused(ui, true);
    }
  });

  $('[data-action="replay"]', el).addEventListener('click', () => {
    const sc = stages.get(section)?.scene;
    if (!sc) return;
    sc.replay();
    setStagePaused(ui, false);
  });

  return ui;
}

function setStagePaused(ui, paused) {
  ui.toggle.classList.toggle('is-paused', paused);
  ui.toggle.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
}

async function mountStage(section) {
  const rec = stages.get(section);
  if (!rec || rec.mounting) return;
  rec.mounting = true;
  const host = $('.stage-host', rec.ui.el);
  try {
    if (section === 'body') {
      const { BodyStage } = await import('./stage/body-stage.mjs');
      const egoSvg = $('#sync-ego-svg');
      const backSvg = $('#sync-back-svg');
      const codeEl = $('#sync-carry-code');
      const frameSlider = $('#body-frame-slider');
      const timeChip = $('#body-time-chip');
      const frameLbl = $('#body-frame-label');

      const scene = new BodyStage(host, {
        onStep: (i, st) => rec.ui.setStep(i, st),
        onProgress: p => rec.ui.setProgress(p),
        onDataFrame: (frameIdx, data, timeline, colorize) => {
          drawSkeletalSVG(egoSvg, data.ego2d[frameIdx], data.bones, data.frames[frameIdx].load, colorize);
          drawSkeletalSVG(backSvg, data.back2d[frameIdx], data.bones, data.frames[frameIdx].load, colorize);
          if (codeEl) codeEl.innerHTML = renderCarryCodeCard(timeline.vals[frameIdx], timeline.next[frameIdx]);
          if (frameSlider) frameSlider.value = String(frameIdx);
          const sec = (frameIdx / (data.fps || 25)).toFixed(1);
          if (timeChip) timeChip.textContent = `Frame ${frameIdx} · t = ${sec} s · ${timeline.vals[frameIdx].posture}`;
          if (frameLbl) frameLbl.textContent = `${sec} s`;
        },
      });
      rec.scene = scene;
      await scene.ready;

      // Wire layer toggles
      $$('[data-layer]', rec.ui.el).forEach(btn => btn.addEventListener('click', () => {
        const next = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(next));
        scene.setLayer(btn.dataset.layer, next);
      }));

      // Wire explorer scrubber & moment presets
      frameSlider?.addEventListener('input', e => {
        scene.setDataFrame(Number(e.target.value));
        setStagePaused(rec.ui, true);
        $$('.moment-btn').forEach(b => b.classList.remove('active'));
      });
      $$('.moment-btn').forEach(btn => btn.addEventListener('click', () => {
        $$('.moment-btn').forEach(b => b.classList.toggle('active', b === btn));
        scene.setDataFrame(Number(btn.dataset.frame));
        setStagePaused(rec.ui, true);
      }));
    } else {
      const { ArchStage } = await import('./stage/arch-stage.mjs');
      const scene = new ArchStage(host, {
        onStep: (i, st) => rec.ui.setStep(i, st),
        onProgress: p => rec.ui.setProgress(p),
      });
      rec.scene = scene;
      await scene.ready;
    }

    if (reducedMotion.matches) {
      rec.scene.pause();
      setStagePaused(rec.ui, true);
    }
    const freeze = new URLSearchParams(location.search).get('freeze');
    const hold = freeze?.split(',').map(p => p.split(':')).find(([n]) => n === section);
    if (hold) {
      rec.scene.pause();
      rec.scene.seek(Number(hold[1]) || 0);
      setStagePaused(rec.ui, true);
    }
  } catch (err) {
    console.error(`3D stage (${section}) unavailable:`, err);
    const fb = $('.stage-fallback', rec.ui.el);
    if (fb) fb.hidden = false;
  }
}

function setup3DStages() {
  stages.set('body', { ui: setupStageUI('body', BODY_STAGE_STEPS, BODY_STAGE_END) });
  stages.set('arch', { ui: setupStageUI('arch', ARCH_STAGE_STEPS, ARCH_STAGE_END) });
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      mountStage(e.target.dataset.stage);
      io.unobserve(e.target);
    }
  }, { rootMargin: '450px 0px' });
  for (const rec of stages.values()) io.observe(rec.ui.el);
}

// ------------------------------------------------------------------ Checkpoint Prediction Explorer (Chapter 02)
function setupPredictionExplorer() {
  const tabsWrap = $('#pred-task-tabs');
  const slider = $('#pred-step-slider');
  const stepLbl = $('#pred-step-label');
  const playBtn = $('#pred-play-btn');
  if (!tabsWrap || !slider) return;

  let curCase = PRED_CASES[0];
  let step = 8;
  let timer = 0;

  tabsWrap.innerHTML = PRED_CASES.map((c, i) =>
    `<button type="button" data-pred-case="${c.id}" class="${i === 0 ? 'active' : ''}">${c.name}</button>`
  ).join('');

  function render() {
    const s2 = String(step).padStart(2, '0');
    const base = `assets/pred/${curCase.id}`;
    $('#pred-img-rgb-gt').src = `${base}/gt_rgb_${s2}.jpg`;
    $('#pred-img-rgb-pr').src = `${base}/pred_rgb_${s2}.jpg`;
    $('#pred-img-ego-gt').src = `${base}/gt_ego_${s2}.jpg`;
    $('#pred-img-ego-pr').src = `${base}/pred_ego_${s2}.jpg`;
    $('#pred-img-back-gt').src = `${base}/gt_back_${s2}.jpg`;
    $('#pred-img-back-pr').src = `${base}/pred_back_${s2}.jpg`;
    $('#pred-case-title').textContent = `${curCase.name} — ${curCase.subtitle}`;
    const dtMs = Math.round(((step + 1) / 16) * 320);
    stepLbl.textContent = `t + ${step + 1} (${dtMs} ms)`;
    $('#pred-time-chip').textContent = `Step ${step + 1} / 16 · +${dtMs} ms`;
    $('#pm-ego').textContent = curCase.metrics.egoPck;
    $('#pm-back').textContent = curCase.metrics.backPck;
    $('#pm-slot').textContent = curCase.metrics.slotAcc;
    $('#pm-f1').textContent = curCase.metrics.contactF1;
  }

  tabsWrap.addEventListener('click', e => {
    const btn = e.target.closest('[data-pred-case]');
    if (!btn) return;
    curCase = PRED_CASES.find(c => c.id === btn.dataset.predCase) || PRED_CASES[0];
    $$('button', tabsWrap).forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  slider.addEventListener('input', e => {
    stopPlay();
    step = Number(e.target.value);
    render();
  });

  function stopPlay() {
    clearInterval(timer);
    timer = 0;
    playBtn.textContent = '▶ Play rollout';
  }

  playBtn.addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    playBtn.textContent = 'Ⅱ Pause';
    timer = setInterval(() => {
      step = (step + 1) % 16;
      slider.value = String(step);
      render();
    }, 240);
  });

  slider.value = String(step);
  render();
}

// ------------------------------------------------------------------ Chapter 03 · Real-World Task Theater + Full Gallery
let activeTaskKey = REAL_TASKS[0].key;
let activeExtraMode = 'dual'; // 'dual' or single extra view id ('v3' / 'ego')

function selectRealTask(taskKey) {
  const task = REAL_TASKS.find(t => t.key === taskKey) || REAL_TASKS[0];
  activeTaskKey = task.key;
  activeExtraMode = 'dual';

  // Update task selector pills
  $$('.task-pill').forEach(p => p.setAttribute('aria-selected', String(p.dataset.task === task.key)));

  const idx = REAL_TASKS.indexOf(task);
  $('#theater-idx').textContent = `Task ${idx + 1} / ${REAL_TASKS.length}`;
  $('#theater-title').textContent = task.name;
  $('#theater-quote').textContent = task.instruction;
  $('#theater-skills').innerHTML = task.skills.map(s => `<span>${s}</span>`).join('');

  // Render view switchers (Dual views + any extra camera views like Carry Box View 3 & Head Ego)
  const extraBar = $('#theater-extra-views');
  const extras = task.views.slice(2);
  let btns = `<button type="button" data-view-mode="dual" class="active">Dual Views (1 + 2)</button>`;
  extras.forEach(v => {
    btns += `<button type="button" data-view-mode="${v.id}">${v.label}</button>`;
  });
  extraBar.innerHTML = btns;

  // Render subtasks
  const subList = $('#theater-subtasks');
  subList.innerHTML = task.subs.map((s, i) => `
    <button type="button" class="sub-btn ${i === 0 ? 'is-active' : ''}" data-sub-idx="${i}">
      <b>${(i + 1) * 20}%</b>${s}
    </button>
  `).join('');

  // Render per-task score comparison mini bars
  const methods = [
    { name: 'SomaWAM', v: task.scores.ours, ours: true },
    { name: 'GR00T N1.7', v: task.scores.groot },
    { name: 'Fast-WAM', v: task.scores.fastwam },
    { name: 'π₀.₅', v: task.scores.pi05 },
    { name: 'Ψ₀', v: task.scores.psi0 },
  ].sort((a, b) => b.v - a.v);
  $('#theater-mini-bars').innerHTML = methods.map(m => `
    <div class="mini-bar-row ${m.ours ? 'is-ours' : ''}">
      <span>${m.name}</span>
      <div class="mini-bar-track"><div class="mini-bar-fill" style="width:${m.v}%"></div></div>
      <span>${m.v.toFixed(1)}%</span>
    </div>
  `).join('');

  // Render initial stage 0 relation code
  updateTheaterStage(task, 0);
  renderTheaterVideos(task);
}

function updateTheaterStage(task, stageIdx) {
  const btns = $$('.sub-btn', $('#theater-subtasks'));
  btns.forEach((b, i) => {
    b.classList.toggle('is-done', i < stageIdx);
    b.classList.toggle('is-active', i === stageIdx);
  });
  $('#theater-stage-badge').textContent = `Stage ${stageIdx + 1} / 5 · ${(stageIdx + 1) * 20}%`;
  const codeBox = $('#theater-code-body');
  if (stageCodeData && stageCodeData[task.key]) {
    codeBox.innerHTML = renderStageCodeCard(stageCodeData[task.key][stageIdx]);
  }
}

function renderTheaterVideos(task) {
  const wrap = $('#theater-dual');
  const speedSel = $('#theater-speed');
  const speed = Number(speedSel.value) || task.views[0].defaultSpeed || 2;
  const viewsToShow = activeExtraMode === 'dual'
    ? task.views.slice(0, 2)
    : [task.views.find(v => v.id === activeExtraMode) || task.views[0]];

  wrap.innerHTML = viewsToShow.map((v, i) => `
    <div class="theater-view-card ${v.landscape ? 'is-landscape' : ''}">
      <div class="vid-overlay-top">
        <span class="vid-badge-view">${v.label}</span>
        <span class="vid-badge-auto">Autonomous · <span class="spd-lbl">${speed}×</span></span>
      </div>
      <video controls playsinline muted loop preload="metadata" poster="${v.poster}" data-theater-vid="${i}">
        <source src="${v.src}" type="video/mp4">
      </video>
    </div>
  `).join('');

  const vids = $$('video', wrap);
  vids.forEach(v => {
    v.addEventListener('loadedmetadata', () => { v.playbackRate = speed; });
    v.playbackRate = speed;
  });

  // Sync View 1 timeupdate to subtasks & live relation code
  const primary = vids[0];
  if (primary) {
    let lastStage = 0;
    primary.addEventListener('timeupdate', () => {
      const ct = primary.currentTime;
      const k = Math.min(4, task.ticks.filter(t => t < ct).length);
      if (k !== lastStage) {
        lastStage = k;
        updateTheaterStage(task, k);
      }
    });
  }
}

function setupRealWorldSection() {
  // Task selector pills
  const sel = $('#task-selector');
  sel.innerHTML = REAL_TASKS.map((t, i) => `
    <button type="button" class="task-pill" data-task="${t.key}" aria-selected="${i === 0}">
      <span>${t.name}</span>
      <span class="pill-score">${t.scores.ours.toFixed(1)}%</span>
    </button>
  `).join('');

  sel.addEventListener('click', e => {
    const btn = e.target.closest('.task-pill');
    if (btn) selectRealTask(btn.dataset.task);
  });

  $('#theater-extra-views').addEventListener('click', e => {
    const btn = e.target.closest('[data-view-mode]');
    if (!btn) return;
    activeExtraMode = btn.dataset.viewMode;
    $$('#theater-extra-views button').forEach(b => b.classList.toggle('active', b === btn));
    const task = REAL_TASKS.find(t => t.key === activeTaskKey);
    if (task) renderTheaterVideos(task);
  });

  $('#theater-subtasks').addEventListener('click', e => {
    const btn = e.target.closest('[data-sub-idx]');
    if (!btn) return;
    const k = Number(btn.dataset.subIdx);
    const task = REAL_TASKS.find(t => t.key === activeTaskKey);
    if (!task) return;
    updateTheaterStage(task, k);
    const v0 = $('[data-theater-vid="0"]');
    if (v0) {
      const targetT = k === 0 ? 0.5 : Math.max(0, task.ticks[k - 1] + 0.2);
      v0.currentTime = targetT;
      v0.play().catch(() => {});
    }
  });

  $('#theater-sync-play').addEventListener('click', () => {
    const vids = $$('#theater-dual video');
    const anyPaused = vids.some(v => v.paused);
    vids.forEach(v => { if (anyPaused) v.play().catch(() => {}); else v.pause(); });
    $('#theater-sync-play').textContent = anyPaused ? 'Ⅱ Pause views' : '▶ Play views together';
  });

  $('#theater-speed').addEventListener('change', e => {
    const sp = Number(e.target.value);
    $$('#theater-dual video').forEach(v => { v.playbackRate = sp; });
    $$('#theater-dual .spd-lbl').forEach(el => { el.textContent = `${sp}×`; });
  });

  // Build Complete Real-World Rollout Gallery (all 17 vetted clips)
  const galleryItems = [];
  for (const t of REAL_TASKS) {
    const cat = ['carry_box', 'throw_trash', 'tidy_clothes', 'cabinet_to_table'].includes(t.key) ? 'loco' : 'manip';
    t.views.forEach(v => {
      galleryItems.push({
        cat,
        tag: t.name,
        title: `${t.name} · ${v.label}`,
        desc: t.shortDesc,
        src: v.src,
        poster: v.poster,
        speed: v.defaultSpeed || 2,
        landscape: !!v.landscape,
        isGen: false,
      });
    });
  }
  GENERALIZATION_CASES.forEach(g => {
    galleryItems.push({
      cat: 'gen',
      tag: `Gen · ${g.tag}`,
      title: g.title,
      desc: g.desc,
      src: g.src,
      poster: g.poster,
      speed: g.defaultSpeed,
      landscape: false,
      isGen: true,
    });
  });

  const grid = $('#real-gallery-grid');
  grid.innerHTML = galleryItems.map((item, idx) => `
    <article class="video-card" data-cat="${item.cat}">
      <div class="video-media ${item.landscape ? 'is-43' : ''}">
        <div class="vid-overlay-top">
          <span class="vid-badge-auto">Autonomous</span>
        </div>
        <video controls playsinline muted loop preload="none" poster="${item.poster}" data-lazy-video data-default-speed="${item.speed}">
          <source data-src="${item.src}" type="video/mp4">
        </video>
      </div>
      <div class="video-meta">
        <div class="video-meta-top">
          <span class="video-tag ${item.isGen ? 'is-gen' : ''}">${item.tag}</span>
          <label class="speed-control">Speed
            <select aria-label="Playback speed for ${item.title}" data-card-speed>
              <option value="1" ${item.speed === 1 ? 'selected' : ''}>1×</option>
              <option value="2" ${item.speed === 2 ? 'selected' : ''}>2×</option>
              <option value="3" ${item.speed === 3 ? 'selected' : ''}>3×</option>
              <option value="4" ${item.speed === 4 ? 'selected' : ''}>4×</option>
            </select>
          </label>
        </div>
        <h4>${item.title}</h4>
        <p>${item.desc}</p>
      </div>
    </article>
  `).join('');

  // Gallery filter buttons
  $('#gallery-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    const f = btn.dataset.filter;
    $$('#gallery-filters button').forEach(b => b.classList.toggle('active', b === btn));
    $$('.video-card', grid).forEach(card => {
      const show = f === 'all' || card.dataset.cat === f;
      card.hidden = !show;
      if (!show) $('video', card)?.pause();
    });
  });

  // Generalization Dedicated Cards
  const genGrid = $('#gen-grid');
  genGrid.innerHTML = GENERALIZATION_CASES.map(g => `
    <article class="gen-card">
      <div class="video-media">
        <div class="vid-overlay-top">
          <span class="vid-badge-view">${g.tag}</span>
          <span class="vid-badge-auto">Zero-Shot · ${g.defaultSpeed}×</span>
        </div>
        <video controls playsinline muted loop preload="none" poster="${g.poster}" data-lazy-video data-default-speed="${g.defaultSpeed}">
          <source data-src="${g.src}" type="video/mp4">
        </video>
      </div>
      <div class="gen-body">
        <div class="video-meta-top">
          <span class="video-tag is-gen">${g.tag}</span>
          <label class="speed-control">Speed
            <select aria-label="Playback speed for ${g.title}" data-card-speed>
              <option value="1">1×</option>
              <option value="2" selected>2×</option>
              <option value="4">4×</option>
            </select>
          </label>
        </div>
        <h4>${g.title}</h4>
        <p style="font-size:14px;color:var(--ink-2);line-height:1.55">${g.desc}</p>
        <div class="gen-score-strip">
          <div>
            <strong>${g.scores.ours.toFixed(1)}%</strong>
            <span style="display:block;font-size:11.5px;color:var(--muted)">SomaWAM progress</span>
          </div>
          <div style="text-align:right">
            <span style="display:block;font-weight:700;color:var(--navy-ink)">+${(g.scores.ours - g.bestBase.score).toFixed(1)} pp</span>
            <span style="font-size:12px">vs. ${g.bestBase.name} (${g.bestBase.score.toFixed(1)}%)</span>
          </div>
        </div>
      </div>
    </article>
  `).join('');

  selectRealTask(REAL_TASKS[0].key);
}

// ------------------------------------------------------------------ Chapter 04 · SIMPLE Benchmark 6-task PiP Grid
function setupSimGrid() {
  const grid = $('#sim-grid');
  if (!grid) return;
  grid.innerHTML = SIM_TASKS.map(t => `
    <article class="sim-card" data-sim-key="${t.key}">
      <div class="sim-media">
        <span class="sim-lvl-badge" data-sim-lvl>L0</span>
        <span class="sim-score-badge">${t.avg.toFixed(1)}%</span>
        <video class="sim-tp" muted loop playsinline controls preload="none" poster="${t.tpPoster}" data-lazy-video>
          <source data-src="${t.tp}" type="video/mp4">
        </video>
        <div class="sim-pip">
          <span>Head RGB</span>
          <video class="sim-head" muted loop playsinline preload="none" data-lazy-video>
            <source data-src="${t.head}" type="video/mp4">
          </video>
        </div>
      </div>
      <div class="sim-body">
        <div class="sim-body-top">
          <h4>${t.name}</h4>
          <span class="sim-l012">L0/L1/L2: ${t.scores}</span>
        </div>
        <p>${t.desc}</p>
      </div>
    </article>
  `).join('');

  // Sync each card's Head PiP video + L0/L1/L2 badge to the third-person video
  $$('.sim-card', grid).forEach(card => {
    const key = card.dataset.simKey;
    const tp = $('.sim-tp', card);
    const hd = $('.sim-head', card);
    const badge = $('[data-sim-lvl]', card);

    tp.addEventListener('play', () => { hd.currentTime = tp.currentTime; hd.play().catch(() => {}); });
    tp.addEventListener('pause', () => hd.pause());
    tp.addEventListener('seeked', () => { hd.currentTime = tp.currentTime; });
    tp.addEventListener('timeupdate', () => {
      if (Math.abs(hd.currentTime - tp.currentTime) > 0.22) hd.currentTime = tp.currentTime;
      const meta = simClipsMeta?.[key];
      if (!meta || !badge) return;
      const t = tp.currentTime;
      let lvl = meta.levels[0];
      for (let i = 0; i < meta.levels.length; i++) {
        if (t >= meta.bounds[i] / (meta.speed || 1) - 0.05) lvl = meta.levels[i];
      }
      badge.textContent = lvl;
    });
  });

  // Auto-play visible SIM cards softly when scrolled into view
  if (!reducedMotion.matches) {
    const simIo = new IntersectionObserver(entries => {
      entries.forEach(e => {
        const tp = $('.sim-tp', e.target);
        if (!tp) return;
        if (e.isIntersecting) tp.play().catch(() => {});
        else tp.pause();
      });
    }, { threshold: 0.25 });
    $$('.sim-card', grid).forEach(c => simIo.observe(c));
  }
}

// ------------------------------------------------------------------ Chapter 05 · Quantitative Results & Ablations
function setupResultsSection() {
  // 1. SIMPLE Bar chart + Table 1
  const simpleSorted = [...SIMPLE_TABLE].sort((a, b) => b.overall - a.overall);
  $('#simple-bars').innerHTML = simpleSorted.map(r => `
    <div class="cbar-row ${r.ours ? 'is-ours' : r.group === 'Code as policies' ? 'is-cap' : ''}">
      <span class="cbar-label">${r.method}</span>
      <div class="cbar-track"><div class="cbar-fill" style="width:${r.overall}%"></div></div>
      <span class="cbar-val">${r.overall.toFixed(1)}%</span>
    </div>
  `).join('');

  let lastGroup = '';
  const t1Rows = [];
  for (const r of SIMPLE_TABLE) {
    if (r.group !== lastGroup && !r.ours) {
      lastGroup = r.group;
      t1Rows.push(`<tr class="group-row"><td colspan="8">${r.group}</td></tr>`);
    }
    t1Rows.push(`
      <tr class="${r.ours ? 'ours-row' : ''}">
        <td>${r.method}</td>
        <td>${r.xmove}</td><td>${r.bend}</td><td>${r.hand}</td>
        <td>${r.mobile}</td><td>${r.grasp}</td><td>${r.xmb}</td>
        <td>${r.overall.toFixed(1)} ± ${r.std.toFixed(1)}</td>
      </tr>
    `);
  }
  $('#table-simple-body').innerHTML = t1Rows.join('');

  // 2. Real-World & Generalization Bars + Table 2
  const realAvg = [
    { name: 'SomaWAM (ours)', v: 76.3, g: 77.1, ours: true },
    { name: 'Fast-WAM', v: 55.0, g: 56.7 },
    { name: 'GR00T N1.7', v: 53.5, g: 46.9 },
    { name: 'π₀.₅', v: 53.3, g: 39.6 },
    { name: 'Ψ₀', v: 44.0, g: 45.1 },
  ];
  $('#real-summary-bars').innerHTML = realAvg.map(m => `
    <div class="cbar-row ${m.ours ? 'is-ours' : ''}">
      <span class="cbar-label">${m.name}</span>
      <div class="cbar-track"><div class="cbar-fill" style="width:${m.v}%"></div></div>
      <span class="cbar-val">${m.v.toFixed(1)}%</span>
    </div>
  `).join('');

  const t2In = REAL_TASKS.map(t => `
    <tr>
      <td>${t.name}</td>
      <td>${t.scores.fastwam.toFixed(1)}</td>
      <td>${t.scores.pi05.toFixed(1)}</td>
      <td>${t.scores.groot.toFixed(1)}</td>
      <td>${t.scores.psi0.toFixed(1)}</td>
      <td style="font-weight:800;color:var(--purp)">${t.scores.ours.toFixed(1)}</td>
    </tr>
  `).join('');
  const t2Gen = GENERALIZATION_CASES.map(g => `
    <tr>
      <td>${g.tag}</td>
      <td>${g.scores.fastwam.toFixed(1)}</td>
      <td>${g.scores.pi05.toFixed(1)}</td>
      <td>${g.scores.groot.toFixed(1)}</td>
      <td>${g.scores.psi0.toFixed(1)}</td>
      <td style="font-weight:800;color:var(--grn)">${g.scores.ours.toFixed(1)}</td>
    </tr>
  `).join('');
  $('#table-real-body').innerHTML = `
    <tr class="group-row"><td colspan="6">In-distribution (6 household tasks, 3 runs × 20 trials)</td></tr>
    ${t2In}
    <tr class="ours-row"><td>Average ± std</td><td>55.0 ± 3.4</td><td>53.3 ± 1.7</td><td>53.5 ± 2.6</td><td>44.0 ± 2.7</td><td>76.3 ± 2.9</td></tr>
    <tr class="group-row"><td colspan="6">Zero-shot generalization on Carry Box</td></tr>
    ${t2Gen}
    <tr class="ours-row"><td>Average ± std</td><td>56.7 ± 2.0</td><td>39.6 ± 2.4</td><td>46.9 ± 2.2</td><td>45.1 ± 3.4</td><td>77.1 ± 1.8</td></tr>
  `;

  // 3. Ablations Table 3 + Real Carry Box Ablations
  $('#ablation-tables-wrap').innerHTML = ABLATION_GROUPS.map(grp => `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <h4 style="font:700 16px var(--sans);color:var(--navy-ink)">${grp.title}</h4>
        <span style="font-size:13px;color:var(--muted)">${grp.note}</span>
      </div>
      <div class="table-scroll">
        <table class="paper-table">
          <thead><tr><th>Variant</th><th>L0</th><th>L1</th><th>L2</th><th>Overall</th><th>Δ (pp)</th></tr></thead>
          <tbody>
            ${grp.rows.map(r => `
              <tr class="${r.ours ? 'ours-row' : ''}">
                <td class="${r.indent ? 'indent' : ''}">${r.label}</td>
                <td>${r.l0.toFixed(1)}</td><td>${r.l1.toFixed(1)}</td><td>${r.l2.toFixed(1)}</td>
                <td>${r.overall.toFixed(1)}</td>
                <td class="${r.delta < 0 ? 'delta-neg' : ''}">${r.delta === 0 ? '—' : r.delta.toFixed(1)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `).join('');

  $('#real-ablation-bars').innerHTML = REAL_ABLATIONS.map(r => `
    <div class="mini-bar-row ${r.ours ? 'is-ours' : ''}" style="grid-template-columns:138px 1fr 94px;font-size:13.5px">
      <span>${r.label}</span>
      <div class="mini-bar-track" style="height:12px"><div class="mini-bar-fill" style="width:${r.score}%"></div></div>
      <span style="font-family:var(--mono)">${r.score.toFixed(1)} ± ${r.std.toFixed(1)}</span>
    </div>
  `).join('');

  // Results tab switching
  const rTabs = $$('[data-res-tab]');
  const rPanels = $$('[data-res-panel]');
  rTabs.forEach(tab => tab.addEventListener('click', () => {
    const id = tab.dataset.resTab;
    rTabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    rPanels.forEach(p => { p.hidden = p.dataset.resPanel !== id; });
  }));
}

// ------------------------------------------------------------------ Supplementary Overview Cinema
function setupOverviewCinema() {
  const wrap = $('#overview-chapters');
  const vid = $('#full-overview-video');
  if (!wrap || !vid) return;
  wrap.innerHTML = OVERVIEW_CHAPTERS.map(c =>
    `<button type="button" data-seek="${c.t}">${c.label}</button>`
  ).join('');
  wrap.addEventListener('click', e => {
    const btn = e.target.closest('[data-seek]');
    if (!btn) return;
    vid.currentTime = Number(btn.dataset.seek);
    vid.play().catch(() => {});
  });
}

// ------------------------------------------------------------------ Lazy video loader + speed selectors + single active playback
function setupLazyVideos() {
  const load = v => {
    const src = $('source', v);
    if (src?.dataset.src) {
      src.src = src.dataset.src;
      delete src.dataset.src;
      v.load();
    }
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { load(e.target); io.unobserve(e.target); }
    });
  }, { rootMargin: '360px' });

  $$('[data-lazy-video]').forEach(v => {
    io.observe(v);
    const defSp = Number(v.dataset.defaultSpeed);
    if (defSp) {
      v.addEventListener('loadedmetadata', () => { v.playbackRate = defSp; });
    }
  });

  document.addEventListener('change', e => {
    const sel = e.target.closest('[data-card-speed]');
    if (!sel) return;
    const card = sel.closest('.video-card, .gen-card');
    const vid = $('video', card);
    if (vid) vid.playbackRate = Number(sel.value);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) $$('video').forEach(v => { if (!v.closest('#hero-reel-strip')) v.pause(); });
  });
}

// ------------------------------------------------------------------ Topbar, Reveal, Lightbox, BibTeX
function setupChrome() {
  const bar = $('[data-topbar]');
  const arch = $('#architecture');
  const navLinks = $$('.topbar nav a');

  const onScroll = () => {
    bar.classList.toggle('is-scrolled', scrollY > 10);
    if (arch) {
      const r = arch.getBoundingClientRect();
      bar.classList.toggle('is-dark', r.top < 64 && r.bottom > 64);
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const targets = navLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const spy = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === `#${e.target.id}`));
    });
  }, { rootMargin: '-40% 0px -52% 0px' });
  targets.forEach(t => spy.observe(t));

  if (!reducedMotion.matches) {
    const items = $$('.teaser, .abstract, .overview-cards .idea, .pipeline-figure, .section-head, .theater, .gen-card, .sim-card, .results-shell, .cinema-card, .citation-box');
    const rev = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); rev.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach(el => { el.classList.add('reveal'); rev.observe(el); });
  }

  // Expandable figure lightbox
  const dialog = $('#figure-dialog');
  $$('[data-figure]').forEach(btn => btn.addEventListener('click', () => {
    $('#expanded-figure').src = btn.dataset.figure;
    $('#expanded-figure').alt = $('img', btn)?.alt || '';
    $('#figure-caption').textContent = btn.dataset.caption || '';
    $('#figure-original').href = btn.dataset.figure;
    dialog.showModal();
    document.body.classList.add('dialog-open');
  }));
  $('#close-figure').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => document.body.classList.remove('dialog-open'));

  // Copy BibTeX
  $('#copy-citation')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#citation-text').textContent);
      $('#copy-citation').textContent = 'Copied ✓';
      announce('BibTeX citation copied to clipboard.');
      setTimeout(() => { $('#copy-citation').textContent = 'Copy citation'; }, 2400);
    } catch {
      announce('Select and press Ctrl+C / ⌘C to copy.');
    }
  });
}

// ------------------------------------------------------------------ Boot
async function boot() {
  setupHeroShowcase();
  setupChrome();
  mountSparkles($('#architecture .sparkle-canvas'), $('#arch-title'));
  setupPredictionExplorer();
  setupResultsSection();
  setupOverviewCinema();
  setup3DStages();

  try {
    const [sc, sm] = await Promise.all([
      fetch('assets/data/stagecode.json').then(r => r.json()),
      fetch('assets/data/simclips.json').then(r => r.json()),
    ]);
    stageCodeData = sc;
    simClipsMeta = sm;
  } catch (err) {
    console.warn('Metadata load warning:', err);
  }

  setupRealWorldSection();
  setupSimGrid();
  setupLazyVideos();
}

boot();
