// SomaWAM Interactive Controller — Video-First Real-World Theater + Unified 3D G1 X-Ray Console + Method & Benchmarks.
import {
  HERO_REEL, REAL_TASKS, GENERALIZATION_CASES, SIM_TASKS, PRED_CASES,
  SIMPLE_TABLE, ABLATION_GROUPS, REAL_ABLATIONS, OVERVIEW_CHAPTERS,
} from './data.mjs';
import { KP_COLORS, heatCss } from './stage/core.mjs';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let stageCodeData = null;
let simClipsMeta = null;
let xrayConsole = null;
window.__xray = () => xrayConsole;

function announce(msg) {
  const el = $('#page-status');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(announce.timer);
  announce.timer = setTimeout(() => el.classList.remove('visible'), 3000);
}

// ------------------------------------------------------------------ Relation Code HTML Renderers
// Adheres strictly to _next semantics: highlight ONLY lines where next differs from current.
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
  lines.push(`<div class="code-line" style="margin-top:3px"><span class="code-kw">def</span>&nbsp;<span>upper_body():</span></div>`);
  UP_PARTS.forEach(addPart);
  const sceneSpans = (stageObj.scene || []).map(trip =>
    trip.filter(Boolean).map(w => `<span class="tok tok-scene">${w}</span>`).join(' ')
  ).join('<span>;</span> ');
  lines.push(`<div class="code-line" style="margin-top:3px"><span class="code-kw">scene:</span> ${sceneSpans}</div>`);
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
    `<div class="code-line" style="margin-top:3px"><span class="code-kw">def</span>&nbsp;<span>upper_body():</span></div>`,
    pairLine('l_hand', val.l_hand, nx.l_hand),
    pairLine('r_hand', val.r_hand, nx.r_hand),
    `<div class="code-line" style="margin-top:3px"><span class="code-kw">scene:</span> ${sceneHtml}</div>`,
  ].join('');
}

function drawSkeletalSVG(svgEl, pts, bones, load, showTorque) {
  if (!svgEl || !pts) return;
  const out = [];
  bones.forEach(([u, v], b) => {
    const col = showTorque ? heatCss(load[b]) : '#94a3b8';
    out.push(`<line x1="${pts[u][0].toFixed(3)}" y1="${pts[u][1].toFixed(3)}" x2="${pts[v][0].toFixed(3)}" y2="${pts[v][1].toFixed(3)}" stroke="${col}" stroke-width="0.019" stroke-linecap="round"/>`);
  });
  pts.forEach((p, i) => {
    out.push(`<circle cx="${p[0].toFixed(3)}" cy="${p[1].toFixed(3)}" r="0.016" fill="${KP_COLORS[i]}"/>`);
  });
  svgEl.innerHTML = out.join('');
}

// ------------------------------------------------------------------ On-Demand Video Hydration Helpers
// Keeps initial load & scroll at 0 video bytes until the user explicitly presses Play.
let activeGalleryVideo = null;

function hydrateVideo(v) {
  if (!v) return;
  const s = $('source', v);
  if (s?.dataset.src) {
    s.src = s.dataset.src;
    delete s.dataset.src;
    v.preload = 'auto';
    v.load();
  }
}

function mountCardVideo(mediaBox, { src, poster, speed, landscape, exclusive = true }) {
  if (!mediaBox || $('video', mediaBox)) return $('video', mediaBox);
  if (exclusive && activeGalleryVideo && !activeGalleryVideo.paused) {
    activeGalleryVideo.pause();
  }
  const posterImg = $('.vid-facade-poster', mediaBox);
  const overlayBtn = $('.vid-play-overlay', mediaBox);
  posterImg?.remove();
  overlayBtn?.remove();

  const v = document.createElement('video');
  v.controls = true;
  v.playsInline = true;
  v.muted = true;
  v.loop = true;
  v.preload = 'auto';
  v.poster = poster;
  if (landscape) v.style.objectFit = 'contain';
  const s = document.createElement('source');
  s.src = src;
  s.type = 'video/mp4';
  v.append(s);
  mediaBox.append(v);

  const card = mediaBox.closest('.video-card, .gen-card');
  const sel = card ? $('[data-card-speed]', card) : null;
  const rate = Number(sel?.value) || speed || 2;
  v.addEventListener('loadedmetadata', () => { v.playbackRate = rate; });
  v.playbackRate = rate;
  v.play().catch(() => {});
  if (exclusive) activeGalleryVideo = v;
  return v;
}

// ------------------------------------------------------------------ Hero Video Centerpiece
function setupHeroStage() {
  // Overview video chapters right under the player + zero-byte click-to-play cover
  const chapWrap = $('#overview-chapters');
  const ovVid = $('#hero-overview-video');
  const ovCover = $('#overview-play-cover');

  const startOverview = (seekSec = null) => {
    if (!ovVid) return;
    const needsLoad = !!$('source[data-src]', ovVid);
    hydrateVideo(ovVid);
    ovCover?.setAttribute('hidden', '');
    if (seekSec !== null) {
      if (needsLoad || ovVid.readyState < 1) {
        ovVid.addEventListener('loadedmetadata', () => {
          ovVid.currentTime = seekSec;
          ovVid.play().catch(() => {});
        }, { once: true });
      } else {
        ovVid.currentTime = seekSec;
        ovVid.play().catch(() => {});
      }
    } else {
      ovVid.play().catch(() => {});
    }
  };

  ovCover?.addEventListener('click', () => startOverview(null));
  ovVid?.addEventListener('play', () => ovCover?.setAttribute('hidden', ''));

  if (chapWrap && ovVid) {
    chapWrap.innerHTML = OVERVIEW_CHAPTERS.map(c =>
      `<button type="button" data-seek="${c.t}">${c.label}</button>`
    ).join('');
    chapWrap.addEventListener('click', e => {
      const btn = e.target.closest('[data-seek]');
      if (!btn) return;
      startOverview(Number(btn.dataset.seek));
    });
  }

  // 6-Task live autonomous reel
  const strip = $('#hero-reel-strip');
  if (strip) {
    strip.innerHTML = HERO_REEL.map(item => `
      <button type="button" class="reel-tile" data-jump-task="${item.key}" aria-label="Jump to ${item.name} real-world demonstrations">
        <span class="reel-badge">Autonomous · ${item.speed}×</span>
        <video muted loop playsinline preload="none" poster="${item.poster}" data-reel-speed="${item.speed}">
          <source data-src="${item.src}" type="video/mp4">
        </video>
        <div class="reel-info">
          <strong>${item.name}</strong>
          <span>${item.score} progress</span>
        </div>
      </button>
    `).join('');

    strip.addEventListener('click', e => {
      const btn = e.target.closest('[data-jump-task]');
      if (!btn) return;
      selectRealTask(btn.dataset.jumpTask);
      $('#real-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // Mode switcher (Overview Video [default] / 6-Task Live Strip / Paper Teaser)
  const tabs = $$('[data-hero-tab]');
  const panels = $$('[data-hero-panel]');
  tabs.forEach(tab => tab.addEventListener('click', () => {
    const id = tab.dataset.heroTab;
    tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    panels.forEach(p => { p.hidden = p.dataset.heroPanel !== id; });
    if (id !== 'overview') ovVid?.pause();
    if (id === 'reel') {
      $$('#hero-reel-strip video').forEach(v => {
        hydrateVideo(v);
        v.playbackRate = Number(v.dataset.reelSpeed) || 2;
        if (!reducedMotion.matches) v.play().catch(() => {});
      });
    } else {
      $$('#hero-reel-strip video').forEach(v => v.pause());
    }
  }));
}

// ------------------------------------------------------------------ 01 · Real-World Task Theater + Generalization + Library
let activeTaskKey = REAL_TASKS[0].key;
let activeExtraMode = 'dual';

function selectRealTask(taskKey) {
  const task = REAL_TASKS.find(t => t.key === taskKey) || REAL_TASKS[0];
  activeTaskKey = task.key;
  activeExtraMode = 'dual';

  $$('.task-thumb-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.task === task.key)));

  const idx = REAL_TASKS.indexOf(task);
  $('#theater-idx').textContent = `Task ${idx + 1} / ${REAL_TASKS.length}`;
  $('#theater-title').textContent = task.name;
  $('#theater-quote').textContent = task.instruction;
  $('#theater-skills').innerHTML = task.skills.map(s => `<span>${s}</span>`).join('');

  const extraBar = $('#theater-extra-views');
  let btns = `<button type="button" data-view-mode="dual" class="active">Dual Views (1 + 2)</button>`;
  task.views.slice(2).forEach(v => {
    btns += `<button type="button" data-view-mode="${v.id}">${v.label}</button>`;
  });
  extraBar.innerHTML = btns;

  $('#theater-subtasks').innerHTML = task.subs.map((s, i) => `
    <button type="button" class="sub-btn ${i === 0 ? 'is-active' : ''}" data-sub-idx="${i}">
      <b>${(i + 1) * 20}%</b>${s}
    </button>
  `).join('');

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

  updateTheaterStage(task, 0);
  renderTheaterVideos(task);
}

function updateTheaterStage(task, stageIdx) {
  $$('.sub-btn', $('#theater-subtasks')).forEach((b, i) => {
    b.classList.toggle('is-done', i < stageIdx);
    b.classList.toggle('is-active', i === stageIdx);
  });
  $('#theater-stage-badge').textContent = `Stage ${stageIdx + 1} / 5 · ${(stageIdx + 1) * 20}%`;
  const box = $('#theater-code-body');
  if (stageCodeData?.[task.key]) {
    box.innerHTML = renderStageCodeCard(stageCodeData[task.key][stageIdx]);
  }
}

function activateTheaterView(cardEl, task, seekSec = null) {
  if (!cardEl) return null;
  let v = $('video', cardEl);
  const speed = Number($('#theater-speed').value) || 2;
  if (!v) {
    const src = cardEl.dataset.src;
    const poster = cardEl.dataset.poster;
    const isPrimary = cardEl.dataset.idx === '0';
    $('.vid-facade-poster', cardEl)?.remove();
    $('.vid-play-overlay', cardEl)?.remove();

    v = document.createElement('video');
    v.controls = true;
    v.playsInline = true;
    v.muted = true;
    v.loop = true;
    v.preload = 'auto';
    v.poster = poster;
    v.dataset.theaterVid = cardEl.dataset.idx;
    const s = document.createElement('source');
    s.src = src;
    s.type = 'video/mp4';
    v.append(s);
    cardEl.append(v);

    v.addEventListener('loadedmetadata', () => { v.playbackRate = speed; });
    v.playbackRate = speed;

    if (isPrimary) {
      let lastStage = 0;
      v.addEventListener('timeupdate', () => {
        const k = Math.min(4, task.ticks.filter(t => t < v.currentTime).length);
        if (k !== lastStage) { lastStage = k; updateTheaterStage(task, k); }
      });
    }
  }
  if (seekSec !== null) {
    if (v.readyState < 1) {
      v.addEventListener('loadedmetadata', () => {
        v.currentTime = seekSec;
        v.playbackRate = speed;
        v.play().catch(() => {});
      }, { once: true });
    } else {
      v.currentTime = seekSec;
      v.playbackRate = speed;
      v.play().catch(() => {});
    }
  } else {
    v.playbackRate = speed;
    v.play().catch(() => {});
  }
  return v;
}

function renderTheaterVideos(task) {
  const wrap = $('#theater-dual');
  const speed = Number($('#theater-speed').value) || 2;
  const viewsToShow = activeExtraMode === 'dual'
    ? task.views.slice(0, 2)
    : [task.views.find(v => v.id === activeExtraMode) || task.views[0]];

  // Tear down previous videos cleanly so switching tasks never stalls bandwidth
  $$('video', wrap).forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); });
  $('#theater-sync-play').textContent = '▶ Play views together';

  wrap.innerHTML = viewsToShow.map((v, i) => `
    <div class="theater-view-card ${v.landscape ? 'is-landscape' : ''}" data-idx="${i}" data-src="${v.src}" data-poster="${v.poster}">
      <div class="vid-overlay-top">
        <span class="vid-badge-view">${v.label}</span>
        <span class="vid-badge-auto">Autonomous · <span class="spd-lbl">${speed}×</span></span>
      </div>
      <img class="vid-facade-poster" src="${v.poster}" alt="${task.name} — ${v.label}" loading="eager">
      <button type="button" class="vid-play-overlay" data-play-theater aria-label="Play ${task.name} ${v.label}">
        <span class="play-ring"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
      </button>
    </div>
  `).join('');

  $$('[data-play-theater]', wrap).forEach(btn => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.theater-view-card');
      activateTheaterView(card, task, null);
      $('#theater-sync-play').textContent = 'Ⅱ Pause views';
    });
  });
}

function setupRealWorldSection() {
  // Visual thumbnail task strip
  const strip = $('#task-strip');
  strip.innerHTML = REAL_TASKS.map((t, i) => `
    <button type="button" class="task-thumb-btn" data-task="${t.key}" aria-selected="${i === 0}">
      <img src="${t.views[0].poster}" alt="${t.name} preview" loading="lazy">
      <div class="task-thumb-meta">
        <strong>${t.name}</strong>
        <span>${t.scores.ours.toFixed(1)}%</span>
      </div>
    </button>
  `).join('');

  strip.addEventListener('click', e => {
    const btn = e.target.closest('.task-thumb-btn');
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
    const seekSec = k === 0 ? 0.5 : Math.max(0, task.ticks[k - 1] + 0.2);
    const card0 = $('#theater-dual .theater-view-card[data-idx="0"]');
    if (card0) {
      activateTheaterView(card0, task, seekSec);
      $('#theater-sync-play').textContent = 'Ⅱ Pause views';
    }
  });

  $('#theater-sync-play').addEventListener('click', () => {
    const task = REAL_TASKS.find(t => t.key === activeTaskKey);
    const cards = $$('#theater-dual .theater-view-card');
    const existing = $$('#theater-dual video');
    const allPlaying = existing.length === cards.length && existing.every(v => !v.paused);
    if (allPlaying) {
      existing.forEach(v => v.pause());
      $('#theater-sync-play').textContent = '▶ Play views together';
    } else {
      cards.forEach(c => activateTheaterView(c, task, null));
      $('#theater-sync-play').textContent = 'Ⅱ Pause views';
    }
  });

  $('#theater-speed').addEventListener('change', e => {
    const sp = Number(e.target.value);
    $$('#theater-dual video').forEach(v => { v.playbackRate = sp; });
    $$('#theater-dual .spd-lbl').forEach(el => { el.textContent = `${sp}×`; });
  });

  // Zero-Shot Generalization Cards (click-to-play poster facade — 0 video bytes until clicked)
  $('#gen-grid').innerHTML = GENERALIZATION_CASES.map(g => `
    <article class="gen-card">
      <div class="video-media" data-facade-src="${g.src}" data-facade-poster="${g.poster}" data-facade-speed="${g.defaultSpeed}">
        <div class="vid-overlay-top">
          <span class="vid-badge-view">${g.tag}</span>
          <span class="vid-badge-auto">Zero-Shot · ${g.defaultSpeed}×</span>
        </div>
        <img class="vid-facade-poster" src="${g.poster}" alt="${g.title}" loading="lazy">
        <button type="button" class="vid-play-overlay" data-play-facade aria-label="Play ${g.title}">
          <span class="play-ring"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
        </button>
      </div>
      <div class="gen-body">
        <div class="gen-meta-top">
          <span class="tag-pill">${g.tag}</span>
          <label class="speed-light">Speed
            <select aria-label="Playback speed for ${g.title}" data-card-speed>
              <option value="1">1×</option>
              <option value="2" selected>2×</option>
              <option value="4">4×</option>
            </select>
          </label>
        </div>
        <h4 style="font:700 17px var(--sans)">${g.title}</h4>
        <p style="font-size:13.5px;color:var(--ink-2);line-height:1.5">${g.desc}</p>
        <div class="gen-score">
          <div>
            <strong>${g.scores.ours.toFixed(1)}%</strong>
            <span style="display:block;font-size:11px;color:var(--muted)">SomaWAM progress</span>
          </div>
          <div style="text-align:right;font-size:12.5px">
            <b style="display:block;color:var(--ink)">+${(g.scores.ours - g.bestBase.score).toFixed(1)} pp</b>
            <span style="color:var(--muted)">vs. ${g.bestBase.name} (${g.bestBase.score.toFixed(1)}%)</span>
          </div>
        </div>
      </div>
    </article>
  `).join('');

  // Complete 17-clip library wall (click-to-play poster facade — 0 video bytes until clicked)
  const items = [];
  for (const t of REAL_TASKS) {
    const cat = ['carry_box', 'throw_trash', 'tidy_clothes', 'cabinet_to_table'].includes(t.key) ? 'loco' : 'manip';
    t.views.forEach(v => items.push({
      cat, tag: t.name, title: `${t.name} · ${v.label}`,
      src: v.src, poster: v.poster, speed: v.defaultSpeed || 2, landscape: !!v.landscape, isGen: false,
    }));
  }
  GENERALIZATION_CASES.forEach(g => items.push({
    cat: 'gen', tag: `Gen · ${g.tag}`, title: g.title,
    src: g.src, poster: g.poster, speed: g.defaultSpeed, landscape: false, isGen: true,
  }));

  const grid = $('#real-gallery-grid');
  grid.innerHTML = items.map(item => `
    <article class="video-card" data-cat="${item.cat}">
      <div class="video-media ${item.landscape ? 'is-43' : ''}" data-facade-src="${item.src}" data-facade-poster="${item.poster}" data-facade-speed="${item.speed}" data-facade-landscape="${item.landscape ? '1' : '0'}">
        <div class="vid-overlay-top"><span class="vid-badge-auto">Autonomous</span></div>
        <img class="vid-facade-poster" src="${item.poster}" alt="${item.title}" loading="lazy">
        <button type="button" class="vid-play-overlay is-sm" data-play-facade aria-label="Play ${item.title}">
          <span class="play-ring"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
        </button>
      </div>
      <div class="video-meta">
        <div class="gen-meta-top">
          <span class="tag-pill ${item.isGen ? '' : 'is-task'}">${item.tag}</span>
          <label class="speed-light">Speed
            <select aria-label="Playback speed for ${item.title}" data-card-speed>
              <option value="1" ${item.speed === 1 ? 'selected' : ''}>1×</option>
              <option value="2" ${item.speed === 2 ? 'selected' : ''}>2×</option>
              <option value="3" ${item.speed === 3 ? 'selected' : ''}>3×</option>
              <option value="4" ${item.speed === 4 ? 'selected' : ''}>4×</option>
            </select>
          </label>
        </div>
        <h4>${item.title}</h4>
      </div>
    </article>
  `).join('');

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-play-facade]');
    if (!btn) return;
    const box = btn.closest('[data-facade-src]');
    if (!box) return;
    mountCardVideo(box, {
      src: box.dataset.facadeSrc,
      poster: box.dataset.facadePoster,
      speed: Number(box.dataset.facadeSpeed) || 2,
      landscape: box.dataset.facadeLandscape === '1',
      exclusive: true,
    });
  });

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

  selectRealTask(REAL_TASKS[0].key);
}

// ------------------------------------------------------------------ 02 · Unified 3D G1 X-Ray Console
function setupXRayConsole() {
  const host = $('#xray-stage-host');
  if (!host) return;
  let mounted = false;

  const mount = async () => {
    if (mounted) return;
    mounted = true;
    try {
      const { XRayConsole } = await import('./stage/xray-console.mjs');
      const egoSvg = $('#xray-ego-svg');
      const backSvg = $('#xray-back-svg');
      const codeEl = $('#xray-code-body');
      const scrub = $('#xray-scrubber');
      const scrubLbl = $('#xray-scrub-label');
      const playBtn = $('#xray-play-btn');

      const meterIds = [
        ['lArm', 'L Arm'], ['rArm', 'R Arm'], ['torso', 'Torso'], ['lLeg', 'L Leg'], ['rLeg', 'R Leg'],
      ];

      xrayConsole = new XRayConsole(host, {
        onFrame: ({ frameIdx, data, timeline, loads, showTorque }) => {
          drawSkeletalSVG(egoSvg, data.ego2d[frameIdx], data.bones, data.frames[frameIdx].load, showTorque);
          drawSkeletalSVG(backSvg, data.back2d[frameIdx], data.bones, data.frames[frameIdx].load, showTorque);
          if (codeEl) codeEl.innerHTML = renderCarryCodeCard(timeline.vals[frameIdx], timeline.next[frameIdx]);
          if (scrub) scrub.value = String(frameIdx);
          const sec = (frameIdx / (data.fps || 25)).toFixed(1);
          if (scrubLbl) scrubLbl.textContent = `t = ${sec} s · ${timeline.vals[frameIdx].posture}`;

          // Update 5 physical regional torque load gauges
          for (const [key] of meterIds) {
            const v = Math.max(0, Math.min(1, loads[key] || 0));
            const bar = $(`#tm-${key}-bar`);
            const val = $(`#tm-${key}-val`);
            if (bar) {
              bar.style.width = `${Math.round(v * 100)}%`;
              bar.style.backgroundColor = showTorque ? heatCss(v) : '#94a3b8';
            }
            if (val) val.textContent = `${Math.round(v * 35)}%`;
          }
        },
      });
      await xrayConsole.ready;

      // X-Ray continuous hardware <-> skeleton slider
      const xrSlider = $('#xray-slider');
      const xrVal = $('#xray-val-label');
      const updateXrLabel = v => {
        xrVal.textContent = v < 0.15 ? 'Solid G1' : v > 0.85 ? 'Skeleton' : `X-Ray ${Math.round(v * 100)}%`;
      };
      xrSlider?.addEventListener('input', e => {
        const v = Number(e.target.value) / 100;
        updateXrLabel(v);
        xrayConsole.setXRay(v);
      });
      updateXrLabel(0.72);

      // Option toggles (Torque / Virtual Cams / Contacts)
      $$('[data-xray-opt]').forEach(btn => btn.addEventListener('click', () => {
        const next = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(next));
        xrayConsole.setOption(btn.dataset.xrayOpt, next);
      }));

      // Camera preset pills
      $$('[data-cam-preset]').forEach(btn => btn.addEventListener('click', () => {
        $$('[data-cam-preset]').forEach(b => b.classList.toggle('active', b === btn));
        xrayConsole.setCamPreset(btn.dataset.camPreset);
      }));

      // Play / Pause & Scrub & Moment jumps
      const setPlayUI = on => { playBtn.textContent = on ? 'Ⅱ' : '▶'; };
      playBtn?.addEventListener('click', () => {
        if (xrayConsole.playing) { xrayConsole.pause(); setPlayUI(false); }
        else { xrayConsole.play(); setPlayUI(true); }
      });
      scrub?.addEventListener('input', e => {
        xrayConsole.pause();
        setPlayUI(false);
        xrayConsole.setFrame(Number(e.target.value));
        $$('#xray-moments button').forEach(b => b.classList.remove('active'));
      });
      $$('#xray-moments button').forEach(btn => btn.addEventListener('click', () => {
        $$('#xray-moments button').forEach(b => b.classList.toggle('active', b === btn));
        xrayConsole.pause();
        setPlayUI(false);
        xrayConsole.setFrame(Number(btn.dataset.frame));
        if (btn.dataset.cam) {
          $$('[data-cam-preset]').forEach(b => b.classList.toggle('active', b.dataset.camPreset === btn.dataset.cam));
          xrayConsole.setCamPreset(btn.dataset.cam);
        }
      }));

      const freeze = new URLSearchParams(location.search).get('freeze');
      if (freeze || reducedMotion.matches) {
        xrayConsole.pause();
        setPlayUI(false);
        if (freeze) xrayConsole.setFrame(Number(freeze) || 458);
      }
    } catch (err) {
      console.error('3D X-Ray console error:', err);
    }
  };

  new IntersectionObserver(entries => {
    if (entries[0]?.isIntersecting) mount();
  }, { rootMargin: '400px' }).observe(host);
}

// ------------------------------------------------------------------ 03 · Method Tabs + Checkpoint Predictions
function setupMethodSection() {
  const tabs = $$('[data-method-tab]');
  const panels = $$('[data-method-panel]');
  tabs.forEach(tab => tab.addEventListener('click', () => {
    const id = tab.dataset.methodTab;
    tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    panels.forEach(p => { p.hidden = p.dataset.methodPanel !== id; });
  }));

  // Real Checkpoint 16-Step Prediction Scrubber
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

  function renderPred() {
    const s2 = String(step).padStart(2, '0');
    const base = `assets/pred/${curCase.id}`;
    $('#pred-img-rgb-gt').src = `${base}/gt_rgb_${s2}.jpg`;
    $('#pred-img-rgb-pr').src = `${base}/pred_rgb_${s2}.jpg`;
    $('#pred-img-ego-gt').src = `${base}/gt_ego_${s2}.jpg`;
    $('#pred-img-ego-pr').src = `${base}/pred_ego_${s2}.jpg`;
    $('#pred-img-back-gt').src = `${base}/gt_back_${s2}.jpg`;
    $('#pred-img-back-pr').src = `${base}/pred_back_${s2}.jpg`;
    const dtMs = Math.round(((step + 1) / 16) * 320);
    stepLbl.textContent = `t + ${step + 1} (+${dtMs} ms)`;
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
    renderPred();
  });

  const stopPlay = () => { clearInterval(timer); timer = 0; playBtn.textContent = '▶ Play rollout'; };
  slider.addEventListener('input', e => { stopPlay(); step = Number(e.target.value); renderPred(); });
  playBtn.addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    playBtn.textContent = 'Ⅱ Pause';
    timer = setInterval(() => { step = (step + 1) % 16; slider.value = String(step); renderPred(); }, 240);
  });

  slider.value = String(step);
  renderPred();
}

// ------------------------------------------------------------------ 04 · SIMPLE Simulation Grid
function setupSimGrid() {
  const grid = $('#sim-grid');
  if (!grid) return;
  grid.innerHTML = SIM_TASKS.map(t => {
    const headPoster = t.head.replace(/\.mp4$/, '.jpg');
    return `
      <article class="sim-card" data-sim-key="${t.key}">
        <div class="sim-media">
          <span class="sim-lvl-badge" data-sim-lvl>L0</span>
          <span class="sim-score-badge">${t.avg.toFixed(1)}%</span>
          <video class="sim-tp" muted loop playsinline controls preload="none" poster="${t.tpPoster}">
            <source data-src="${t.tp}" type="video/mp4">
          </video>
          <button type="button" class="vid-play-overlay is-sm" data-play-sim aria-label="Play ${t.name} simulation rollout">
            <span class="play-ring"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
          </button>
          <div class="sim-pip">
            <span>Head RGB</span>
            <video class="sim-head" muted loop playsinline preload="none" poster="${headPoster}">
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
    `;
  }).join('');

  const playSimCard = card => {
    const tp = $('.sim-tp', card);
    const hd = $('.sim-head', card);
    const overlay = $('[data-play-sim]', card);
    hydrateVideo(tp);
    hydrateVideo(hd);
    overlay?.setAttribute('hidden', '');
    tp?.play().catch(() => {});
  };

  $$('.sim-card', grid).forEach(card => {
    const key = card.dataset.simKey;
    const tp = $('.sim-tp', card);
    const hd = $('.sim-head', card);
    const badge = $('[data-sim-lvl]', card);
    const overlay = $('[data-play-sim]', card);

    overlay?.addEventListener('click', () => playSimCard(card));
    tp.addEventListener('play', () => {
      hydrateVideo(hd);
      overlay?.setAttribute('hidden', '');
      hd.currentTime = tp.currentTime;
      hd.play().catch(() => {});
    });
    tp.addEventListener('pause', () => hd.pause());
    tp.addEventListener('seeked', () => { hd.currentTime = tp.currentTime; });
    tp.addEventListener('timeupdate', () => {
      if (Math.abs(hd.currentTime - tp.currentTime) > 0.22) hd.currentTime = tp.currentTime;
      const meta = simClipsMeta?.[key];
      if (!meta || !badge) return;
      let lvl = meta.levels[0];
      for (let i = 0; i < meta.levels.length; i++) {
        if (tp.currentTime >= meta.bounds[i] / (meta.speed || 1) - 0.05) lvl = meta.levels[i];
      }
      badge.textContent = lvl;
    });
  });

  const playAllBtn = $('#sim-play-all');
  playAllBtn?.addEventListener('click', () => {
    const cards = $$('.sim-card', grid);
    const allPlaying = cards.every(c => {
      const v = $('.sim-tp', c);
      return v && !v.paused;
    });
    if (allPlaying) {
      cards.forEach(c => $('.sim-tp', c)?.pause());
      playAllBtn.textContent = '▶ Play all 6 rollouts';
    } else {
      cards.forEach(playSimCard);
      playAllBtn.textContent = 'Ⅱ Pause all 6 rollouts';
    }
  });
}

// ------------------------------------------------------------------ 05 · Quantitative Benchmarks & Tables
function setupResultsSection() {
  const simpleSorted = [...SIMPLE_TABLE].sort((a, b) => b.overall - a.overall);
  $('#simple-bars').innerHTML = simpleSorted.map(r => `
    <div class="cbar-row ${r.ours ? 'is-ours' : r.group === 'Code as policies' ? 'is-cap' : ''}">
      <span class="cbar-label">${r.method}</span>
      <div class="cbar-track"><div class="cbar-fill" style="width:${r.overall}%"></div></div>
      <span class="cbar-val">${r.overall.toFixed(1)}%</span>
    </div>
  `).join('');

  let lastG = '';
  const t1 = [];
  for (const r of SIMPLE_TABLE) {
    if (r.group !== lastG && !r.ours) {
      lastG = r.group;
      t1.push(`<tr class="group-row"><td colspan="8">${r.group}</td></tr>`);
    }
    t1.push(`<tr class="${r.ours ? 'ours-row' : ''}"><td>${r.method}</td><td>${r.xmove}</td><td>${r.bend}</td><td>${r.hand}</td><td>${r.mobile}</td><td>${r.grasp}</td><td>${r.xmb}</td><td>${r.overall.toFixed(1)} ± ${r.std.toFixed(1)}</td></tr>`);
  }
  $('#table-simple-body').innerHTML = t1.join('');

  const realAvg = [
    { name: 'SomaWAM (ours)', v: 76.3, ours: true },
    { name: 'Fast-WAM', v: 55.0 },
    { name: 'GR00T N1.7', v: 53.5 },
    { name: 'π₀.₅', v: 53.3 },
    { name: 'Ψ₀', v: 44.0 },
  ];
  $('#real-summary-bars').innerHTML = realAvg.map(m => `
    <div class="cbar-row ${m.ours ? 'is-ours' : ''}">
      <span class="cbar-label">${m.name}</span>
      <div class="cbar-track"><div class="cbar-fill" style="width:${m.v}%"></div></div>
      <span class="cbar-val">${m.v.toFixed(1)}%</span>
    </div>
  `).join('');

  $('#table-real-body').innerHTML = `
    <tr class="group-row"><td colspan="6">In-distribution (6 household tasks, 3 runs × 20 trials)</td></tr>
    ${REAL_TASKS.map(t => `<tr><td>${t.name}</td><td>${t.scores.fastwam.toFixed(1)}</td><td>${t.scores.pi05.toFixed(1)}</td><td>${t.scores.groot.toFixed(1)}</td><td>${t.scores.psi0.toFixed(1)}</td><td style="font-weight:800;color:var(--violet)">${t.scores.ours.toFixed(1)}</td></tr>`).join('')}
    <tr class="ours-row"><td>Average ± std</td><td>55.0 ± 3.4</td><td>53.3 ± 1.7</td><td>53.5 ± 2.6</td><td>44.0 ± 2.7</td><td>76.3 ± 2.9</td></tr>
    <tr class="group-row"><td colspan="6">Zero-shot generalization on Carry Box</td></tr>
    ${GENERALIZATION_CASES.map(g => `<tr><td>${g.tag}</td><td>${g.scores.fastwam.toFixed(1)}</td><td>${g.scores.pi05.toFixed(1)}</td><td>${g.scores.groot.toFixed(1)}</td><td>${g.scores.psi0.toFixed(1)}</td><td style="font-weight:800;color:var(--emerald)">${g.scores.ours.toFixed(1)}</td></tr>`).join('')}
    <tr class="ours-row"><td>Average ± std</td><td>56.7 ± 2.0</td><td>39.6 ± 2.4</td><td>46.9 ± 2.2</td><td>45.1 ± 3.4</td><td>77.1 ± 1.8</td></tr>
  `;

  $('#ablation-tables-wrap').innerHTML = ABLATION_GROUPS.map(grp => `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <h4 style="font:700 15.5px var(--sans);color:var(--ink)">${grp.title}</h4>
        <span style="font-size:12.5px;color:var(--muted)">${grp.note}</span>
      </div>
      <div class="table-scroll">
        <table class="paper-table">
          <thead><tr><th>Variant</th><th>L0</th><th>L1</th><th>L2</th><th>Overall</th><th>Δ (pp)</th></tr></thead>
          <tbody>
            ${grp.rows.map(r => `<tr class="${r.ours ? 'ours-row' : ''}"><td class="${r.indent ? 'indent' : ''}">${r.label}</td><td>${r.l0.toFixed(1)}</td><td>${r.l1.toFixed(1)}</td><td>${r.l2.toFixed(1)}</td><td>${r.overall.toFixed(1)}</td><td class="${r.delta < 0 ? 'delta-neg' : ''}">${r.delta === 0 ? '—' : r.delta.toFixed(1)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `).join('');

  $('#real-ablation-bars').innerHTML = REAL_ABLATIONS.map(r => `
    <div class="mini-bar-row ${r.ours ? 'is-ours' : ''}" style="grid-template-columns:130px 1fr 86px;font-size:13px">
      <span>${r.label}</span>
      <div class="mini-bar-track" style="height:11px"><div class="mini-bar-fill" style="width:${r.score}%"></div></div>
      <span style="font-family:var(--mono)">${r.score.toFixed(1)} ± ${r.std.toFixed(1)}</span>
    </div>
  `).join('');

  const rTabs = $$('[data-res-tab]');
  const rPanels = $$('[data-res-panel]');
  rTabs.forEach(tab => tab.addEventListener('click', () => {
    const id = tab.dataset.resTab;
    rTabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    rPanels.forEach(p => { p.hidden = p.dataset.resPanel !== id; });
  }));
}

// ------------------------------------------------------------------ Card Speed Controls (no eager video preloading)
function setupLazyVideos() {
  document.addEventListener('change', e => {
    const sel = e.target.closest('[data-card-speed]');
    if (!sel) return;
    const card = sel.closest('.video-card, .gen-card');
    const vid = $('video', card);
    if (vid) vid.playbackRate = Number(sel.value);
    const box = $('[data-facade-src]', card);
    if (box) box.dataset.facadeSpeed = sel.value;
  });
}

function setupChrome() {
  const links = $$('.topbar nav a');
  const targets = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  const spy = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === `#${e.target.id}`));
    });
  }, { rootMargin: '-38% 0px -54% 0px' });
  targets.forEach(t => spy.observe(t));

  const dialog = $('#figure-dialog');
  $$('[data-figure]').forEach(btn => btn.addEventListener('click', () => {
    $('#expanded-figure').src = btn.dataset.figure;
    $('#expanded-figure').alt = $('img', btn)?.alt || '';
    $('#figure-caption').textContent = btn.dataset.caption || '';
    $('#figure-original').href = btn.dataset.figure;
    dialog.showModal();
    document.body.classList.add('dialog-open');
  }));
  $('#close-figure')?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog?.addEventListener('close', () => document.body.classList.remove('dialog-open'));

  $('#copy-citation')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#citation-text').textContent);
      $('#copy-citation').textContent = 'Copied ✓';
      announce('BibTeX copied to clipboard.');
      setTimeout(() => { $('#copy-citation').textContent = 'Copy citation'; }, 2200);
    } catch {
      announce('Select and press Ctrl+C / ⌘C to copy.');
    }
  });
}

async function boot() {
  setupHeroStage();
  setupChrome();
  setupXRayConsole();
  setupMethodSection();
  setupResultsSection();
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
