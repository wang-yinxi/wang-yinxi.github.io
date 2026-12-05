/* Figures D: fig-bytes (Figure 3), fig-quantize (Figure 5), fig-roll (Figure 6). Animated; every number comes from
   window.D. fig-roll is a schematic and says so. */
(function () {
  const V = window.V, D = window.D;

  if (!document.getElementById("fig-d-style")) {
    const st = document.createElement("style");
    st.id = "fig-d-style";
    st.textContent = `
#fig-bytes .fd-read, #fig-quantize .fd-read, #fig-roll .fd-read { font-family: var(--font-sans); font-size: 14px; color: var(--fg1); line-height: 1.6; margin: 0 0 8px; min-height: 1.6em; }
#fig-bytes .fd-read .mono, #fig-quantize .fd-read .mono { font-family: var(--font-mono); font-size: 13.5px; color: var(--fg); }
#fig-bytes .fd-btn, #fig-roll .fd-btn { border: 1px solid var(--rule); background: transparent; color: var(--fg1); font: 13px var(--font-sans);
  padding: 4px 12px; border-radius: 999px; cursor: pointer; }
#fig-bytes .fd-btn:hover, #fig-roll .fd-btn:hover { color: var(--fg); border-color: var(--fg3); }
#fig-bytes .fd-btn:focus-visible, #fig-roll .fd-btn:focus-visible { outline: 2px solid var(--c-ours); outline-offset: 2px; }
#fig-quantize .fd-grid { display: grid; gap: 28px; align-items: start; }
#fig-quantize .fd-step { font-family: var(--font-sans); font-size: 15px; font-weight: 600; color: var(--fg); margin: 2px 0 2px; }
#fig-quantize .fd-note { font-family: var(--font-sans); font-size: 12.5px; color: var(--fg3); line-height: 1.55; min-height: 1.6em; }
#fig-quantize .fd-long { transition: opacity .5s ease-out, transform .5s ease-out; }
#fig-quantize .fd-long.off { opacity: 0; transform: translateY(6px); }
`;
    document.head.appendChild(st);
  }

  /* helpers */
  function T(p, x, y, s, o = {}) {
    const a = { "font-size": o.size || 12, "text-anchor": o.anchor || "start" };
    if (o.cls) a.class = o.cls;
    if (o.weight) a["font-weight"] = o.weight;
    return V.text(p, x, y, s, a);
  }
  function L(p, x1, y1, x2, y2, stroke, w = 1, dash, extra = {}) {
    return V.svg("line", { x1, y1, x2, y2, stroke, "stroke-width": w, "stroke-dasharray": dash, ...extra }, p);
  }
  const widthOf = (body) => Math.max(300, Math.round(body.clientWidth || 660));
  function hex2rgb(h) {
    h = h.trim();
    if (h.startsWith("rgb")) { const m = h.match(/[\d.]+/g).map(Number); return m.slice(0, 3); }
    if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  function mix(a, b, t) {
    const A = hex2rgb(a), B = hex2rgb(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`;
  }
  /* run a frame loop only while the element is on screen; returns a controller */
  function loopWhileVisible(el, frame) {
    let raf = 0, visible = false, running = false, last = 0;
    const tick = (now) => {
      if (!running) return;
      const dt = Math.min(64, now - (last || now)); last = now;
      if (frame(dt) === false) { running = false; return; }
      raf = requestAnimationFrame(tick);
    };
    const ctl = {
      wanted: true,
      start() { if (running || !visible || !ctl.wanted || V.reduced()) return; running = true; last = 0; raf = requestAnimationFrame(tick); },
      stop() { running = false; cancelAnimationFrame(raf); },
      kill() { ctl.wanted = false; ctl.stop(); io.disconnect(); }
    };
    const io = new IntersectionObserver((en) => { visible = en.some((e) => e.isIntersecting); visible ? ctl.start() : ctl.stop(); }, { threshold: 0.15 });
    io.observe(el);
    return ctl;
  }

  /* ================= Figure 3: fig-bytes ================= */
  V.register("fig-bytes", (body, st) => {
    const C = V.color, W = widthOf(body), narrow = W < 600;
    if (st.loop) st.loop.kill();
    if (!st.mode) st.mode = "prod";
    if (st.paused === undefined) st.paused = false;
    const P = D.latency.production, S = D.steps, bwTB = D.latency.bandwidthTBs;
    const M = {
      prod: { gb: S.production.gb, ms: S.production.ms, read: P.weightMs, tokens: S.production.tokens, chip: C.base },
      ours: { gb: S.ours.gb, ms: S.ours.ms, read: S.ours.gb / bwTB, tokens: S.ours.tokens, chip: C.ours }
    };
    const SCALE = 52; // animation ms per real ms: one production step ~2.4 s on screen

    const ctr = V.controls(body);
    V.segmented(ctr, narrow ? [["prod", `Production · ${M.prod.gb} GB`], ["ours", `Ours · ${M.ours.gb} GB`]]
      : [["prod", `Production (${M.prod.gb} GB per step)`], ["ours", `Ours (${M.ours.gb} GB per step)`]], st.mode,
      (k) => { st.mode = k; reset(); }, "System");
    const btn = V.el("button", { type: "button", class: "fd-btn" }, ctr, st.paused ? "Play" : "Pause");
    btn.addEventListener("click", () => {
      st.paused = !st.paused; btn.textContent = st.paused ? "Play" : "Pause";
      if (st.paused) { st.loop.wanted = false; st.loop.stop(); } else { st.loop.wanted = true; st.loop.start(); }
    });
    const read = V.el("div", { class: "fd-read", "aria-live": "polite" }, body);

    const H = narrow ? 430 : 296;
    const svg = V.canvas(body, W, H, "Single-stream decoding: each step streams the model's weights from memory to compute");
    // geometry
    const memX0 = 0, memX1 = narrow ? W * 0.36 : W * 0.26;
    const cpX0 = narrow ? W * 0.66 : W * 0.6, cpX1 = narrow ? W - 2 : W * 0.78;
    const tkX0 = narrow ? 0 : W * 0.82, tkX1 = W;
    const top = 44, slabsH = narrow ? 186 : 186, nL = D.arch.layers;
    const pitch = slabsH / (nL + 4);
    const headY = top + nL * pitch + pitch;
    const cpY0 = top + 30, cpY1 = top + slabsH - 30, cpYc = (cpY0 + cpY1) / 2;

    T(svg, memX0, 15, "GPU memory", { size: 13, weight: 600 });
    T(svg, memX0, 31, narrow ? "layer by layer" : "the model, layer by layer", { size: 11.5, cls: "muted" });
    T(svg, cpX0, 15, "Compute", { size: 13, weight: 600 });
    T(svg, cpX0, 31, "mostly waiting", { size: 11.5, cls: "muted" });
    const busLabelX = (memX1 + cpX0) / 2;
    if (!narrow) T(svg, busLabelX, 31, `memory bus ≈ ${bwTB} TB/s`, { size: 11.5, anchor: "middle", cls: "muted" });

    const slabG = V.svg("g", {}, svg), pktG = V.svg("g", {}, svg);
    const slabs = [];
    const fullW = memX1 - memX0 - 8;
    function drawSlabs() {
      while (slabG.firstChild) slabG.removeChild(slabG.firstChild);
      slabs.length = 0;
      const m = M[st.mode], wr = m.gb / M.prod.gb;
      for (let i = 0; i < nL; i++) {
        const isAttn = i % D.arch.fullEvery === D.arch.fullEvery - 1;
        const y = top + i * pitch;
        const r = V.svg("rect", { x: memX0, y, width: fullW * wr, height: Math.max(1.2, pitch * 0.62), rx: 1, fill: isAttn ? C.kv : C.gdn, opacity: 0.55 }, slabG);
        slabs.push({ r, y: y + pitch * 0.31, color: isAttn ? C.kv : C.gdn, base: 0.55 });
      }
      const hr = V.svg("rect", { x: memX0, y: headY, width: fullW * wr, height: pitch * 2.2, rx: 2, fill: C.fg3, opacity: 0.55 }, slabG);
      slabs.push({ r: hr, y: headY + pitch * 1.1, color: C.fg3, base: 0.55 });
      T(slabG, memX0 + fullW * wr + 6, headY + pitch * 1.9, "output head", { size: 11, cls: "muted" });
      const hit = V.svg("rect", { x: memX0, y: top - 4, width: fullW + 4, height: headY - top + pitch * 3 + 6, fill: "transparent" }, slabG);
      V.hover(hit, `<b>The model in GPU memory</b><br>64 layers (amber: linear attention, violet: full attention) and the output head<br>${st.mode === "prod" ? "Production reads" : "Ours reads"} <span class="mono">${m.gb} GB</span> of weights per step`);
    }
    // compute box
    const cpBox = V.svg("rect", { x: cpX0, y: cpY0, width: cpX1 - cpX0, height: cpY1 - cpY0, rx: 10, fill: C.bg2, stroke: C.rule, "stroke-width": 1 }, svg);
    const cpFill = V.svg("rect", { x: cpX0, y: cpY0, width: cpX1 - cpX0, height: cpY1 - cpY0, rx: 10, fill: C.ours, opacity: 0 }, svg);
    const cpLab = T(svg, (cpX0 + cpX1) / 2, cpYc + 4, "idle", { size: 12, anchor: "middle", cls: "muted" });
    V.hover(cpBox, "<b>Compute units</b><br>While the weights stream in, the arithmetic units mostly wait; the math itself takes a small part of the step");

    // tokens area
    const tkTop = narrow ? H - 104 : top;
    T(svg, tkX0, narrow ? tkTop - 8 : 15, "Tokens out", { size: 13, weight: 600 });
    if (!narrow) T(svg, tkX0, 31, "per step", { size: 11.5, cls: "muted" });
    const tkG = V.svg("g", {}, svg);
    const tkCount = T(svg, tkX0, narrow ? tkTop + 88 : top + slabsH - 16, "", { size: 11.5, cls: "muted" });
    const tkAvg = T(svg, tkX0, narrow ? tkTop + 103 : top + slabsH - 1, "", { size: 11.5, cls: "muted" });

    // timer bar
    const tY = narrow ? H - 170 : H - 40, tX0 = 0, tX1 = W - 4;
    const tx = V.scale(0, 50, tX0, tX1);
    const tReadBar = V.svg("path", { d: "", fill: C.fg1 }, svg);
    const tRestBar = V.svg("rect", { x: tx(0), y: tY, width: 0, height: 12, rx: 3, fill: C.base }, svg);
    const playhead = L(svg, tx(0), tY - 6, tx(0), tY + 18, C.ours, 2);
    const tLab1 = T(svg, tx(0), tY - 9, "", { size: 11.5 });
    const tLab2 = T(svg, tx(0), tY - 9, "", { size: 11.5, cls: "muted" });
    [0, 10, 20, 30, 40, 50].forEach((v) => {
      if (narrow && (v === 10 || v === 30)) return;
      T(svg, tx(v), tY + 30, v === 0 ? "0" : `${v} ms`, { size: 10.5, anchor: v === 0 ? "start" : v === 50 ? "end" : "middle", cls: "muted mono" });
    });
    const tHit = V.svg("rect", { x: 0, y: tY - 22, width: W, height: 56, fill: "transparent" }, svg);
    V.hover(tHit, () => {
      const m = M[st.mode];
      return `<b>One decoding step: ${m.ms} ms</b><br><span class="k">reading weights</span> <span class="mono">${m.read.toFixed(1)} ms</span> (${m.gb} GB ÷ ${bwTB} TB/s)<br><span class="k">everything else</span> <span class="mono">${(m.ms - m.read).toFixed(1)} ms</span>`;
    });

    function drawTimer() {
      const m = M[st.mode];
      tReadBar.setAttribute("d", (() => { const tmp = V.hbar(svg, tx(0), tY, tx(m.read) - tx(0), 12, C.fg1, 3); const d = tmp.getAttribute("d"); tmp.remove(); return d; })());
      tRestBar.setAttribute("x", tx(m.read) + 2); tRestBar.setAttribute("width", Math.max(0, tx(m.ms) - tx(m.read) - 2));
      tLab1.textContent = `reading weights ${m.read.toFixed(1)} ms`;
      const restTxt = `rest ${(m.ms - m.read).toFixed(1)} ms`;
      tLab2.textContent = restTxt;
      tLab2.setAttribute("x", Math.min(tx(m.read) + 6, tX1 - 70));
      if (tx(m.read) + 6 + 70 > tX1 - 4 || (narrow && st.mode === "prod")) { tLab2.setAttribute("text-anchor", "end"); tLab2.setAttribute("x", tx(m.ms)); tLab2.setAttribute("y", tY + 30 + 14); }
      else { tLab2.setAttribute("text-anchor", "start"); tLab2.setAttribute("y", tY - 9); }
      const perSec = m.tokens / m.ms * 1000;
      read.innerHTML = `<span class="mono">${m.ms} ms</span> per step · <span class="mono">${m.tokens.toFixed(2)}</span> tokens per step on average · ≈ <span class="mono">${Math.round(perSec)}</span> tokens/s while decoding`;
    }

    // simulation state
    let t = 0, stepIdx = 0, totalTok = 0, rows = [];
    const packets = [];
    function tokensForStep(k) { const a = M[st.mode].tokens; return Math.floor((k + 1) * a + 1e-9) - Math.floor(k * a + 1e-9); }
    function reset() {
      t = 0; stepIdx = 0; totalTok = 0; rows = [];
      while (tkG.firstChild) tkG.removeChild(tkG.firstChild);
      packets.forEach((p) => p.el.remove()); packets.length = 0;
      drawSlabs(); drawPipe(); drawTimer(); tkCount.textContent = ""; tkAvg.textContent = "";
      cpFill.setAttribute("opacity", 0); cpLab.textContent = "idle";
      if (V.reduced()) staticFrame();
    }
    function emitTokens() {
      const n = tokensForStep(stepIdx), m = M[st.mode];
      totalTok += n;
      const chipW = narrow ? 14 : 13, chipH = 10, gap = 3;
      const maxRows = narrow ? 5 : 10;
      const row = V.svg("g", {}, tkG);
      for (let i = 0; i < n; i++) {
        const c = V.svg("rect", { x: tkX0 + i * (chipW + gap), y: 0, width: chipW, height: chipH, rx: 3, fill: m.chip, opacity: 0 }, row);
        V.tween(0, 1, 260 + i * 60, (v) => c.setAttribute("opacity", v));
      }
      rows.unshift(row);
      if (rows.length > maxRows) { rows.pop().remove(); }
      const rowGap = narrow ? 15 : 16;
      rows.forEach((r, i) => r.setAttribute("transform", narrow ? `translate(${i * 0},${tkTop + i * rowGap})` : `translate(0,${top + 4 + i * rowGap})`));
      if (narrow) rows.forEach((r, i) => r.setAttribute("opacity", 1 - i * 0.15));
      else rows.forEach((r, i) => r.setAttribute("opacity", 1 - i * 0.07));
      const ns = stepIdx + 1;
      tkCount.textContent = `${ns} ${ns === 1 ? "step" : "steps"}, ${totalTok} tokens`;
      tkAvg.textContent = `${(totalTok / ns).toFixed(2)} per step so far`;
      stepIdx++;
    }
    function bez(p0, p1, p2, p3, u) {
      const a = 1 - u; return a * a * a * p0 + 3 * a * a * u * p1 + 3 * a * u * u * p2 + u * u * u * p3;
    }
    // the pipe between memory and compute: its thickness is the bytes moved per step
    const pipeG = V.svg("g", {}, svg);
    pktG.parentNode.appendChild(pktG);
    let pipe = null, feeder = null;
    function drawPipe() {
      while (pipeG.firstChild) pipeG.removeChild(pipeG.firstChild);
      const m = M[st.mode], hp = Math.max(8, 70 * m.gb / M.prod.gb);
      pipe = { x0: memX1 + 6, x1: cpX0 - 2, y0: cpYc - hp / 2, h: hp };
      V.svg("rect", { x: pipe.x0, y: pipe.y0, width: pipe.x1 - pipe.x0, height: hp, rx: Math.min(8, hp / 2), fill: C.bg2 }, pipeG);
      feeder = L(pipeG, memX0 + fullW * m.gb / M.prod.gb + 2, top, pipe.x0, pipe.y0 + hp / 2, C.fg5, 1, null, { opacity: 0 });
      const ph = V.svg("rect", { x: pipe.x0, y: pipe.y0 - 6, width: pipe.x1 - pipe.x0, height: hp + 12, fill: "transparent" }, pipeG);
      V.hover(ph, () => `<b>Weights in flight</b><br>the band's thickness is the bytes moved per step: <span class="mono">${M[st.mode].gb} GB</span>`);
    }
    function frame(dt) {
      const m = M[st.mode];
      const stepDur = m.ms * SCALE, readDur = m.read * SCALE;
      const tPrev = t; t += dt;
      const travel = 620;
      // the layer being read now (scans top to bottom over the read phase)
      if (t < readDur) {
        const n = slabs.length, iNow = Math.min(n - 1, Math.floor(t / readDur * n)), iPrev = Math.min(n - 1, Math.floor(tPrev / readDur * n));
        if (iNow !== iPrev || tPrev === 0) {
          slabs.forEach((sl, j) => sl.r.setAttribute("opacity", j === iNow ? 1 : sl.base));
          feeder.setAttribute("y1", slabs[iNow].y); feeder.setAttribute("opacity", 0.8);
        }
        // spawn particles across the band, density proportional to its thickness
        const rate = pipe.h / 330; // particles per ms
        let k = rate * dt + (st.carry || 0);
        const color = slabs[iNow].color;
        while (k >= 1) {
          k -= 1;
          const yy = pipe.y0 + 2 + Math.random() * (pipe.h - 4);
          const el = V.svg("rect", { x: pipe.x0, y: yy - 0.8, width: 9, height: 1.6, rx: 0.8, fill: color, opacity: 0.8 }, pktG);
          packets.push({ el, t0: t - Math.random() * dt, yy });
        }
        st.carry = k;
      } else if (tPrev < readDur) {
        slabs.forEach((sl) => sl.r.setAttribute("opacity", sl.base));
        feeder.setAttribute("opacity", 0);
      }
      // move particles
      for (let k = packets.length - 1; k >= 0; k--) {
        const p = packets[k], u = (t - p.t0) / travel;
        if (u >= 1 || u < 0) { p.el.remove(); packets.splice(k, 1); continue; }
        p.el.setAttribute("x", pipe.x0 + (pipe.x1 - pipe.x0 - 9) * u);
        p.el.setAttribute("opacity", u > 0.85 ? (1 - u) / 0.15 * 0.8 : 0.8);
      }
      // compute box: waiting while the weights stream in, busy after
      if (t < readDur) { cpFill.setAttribute("opacity", 0.08); cpLab.textContent = "waiting for weights"; }
      else { cpFill.setAttribute("opacity", 0.32); cpLab.textContent = "computing"; }
      // playhead
      const xr = tx(Math.min(m.ms, t / SCALE));
      playhead.setAttribute("x1", xr); playhead.setAttribute("x2", xr);
      if (t >= stepDur) { emitTokens(); t = 0; packets.forEach((p) => { p.t0 -= stepDur; }); }
    }
    function staticFrame() {
      // reduced motion: one frozen step with a few packets in flight and the tokens of one step
      const m = M[st.mode];
      for (let j = 0; j < Math.round(pipe.h * 0.8); j++) {
        const x = V.lerp(pipe.x0, pipe.x1 - 10, Math.random()), yy = pipe.y0 + 2 + Math.random() * (pipe.h - 4);
        V.svg("rect", { x, y: yy - 1, width: 9, height: 2, rx: 1, fill: j % 4 === 3 ? C.kv : C.gdn, opacity: 0.85 }, pktG);
      }
      emitTokens();
      playhead.setAttribute("x1", tx(m.read)); playhead.setAttribute("x2", tx(m.read));
    }

    reset();
    st.loop = loopWhileVisible(body, (dt) => { frame(dt); });
    st.loop.wanted = !st.paused;
    if (!st.paused) st.loop.start();
  });

  /* ================= Figure 5: fig-quantize ================= */
  V.register("fig-quantize", (body, st) => {
    const C = V.color, W = widthOf(body), narrow = W < 640;
    const steps = D.quantSteps;
    if (st.i === undefined) st.i = 0;
    const ctr = V.controls(body);
    const keys = steps.map((s) => [s.bits, s.bits === "16" ? "BF16" : s.bits === "<3" ? "<3 bits" : `${s.bits} bits`]);
    const seg = V.segmented(ctr, keys, steps[st.i].bits, (k) => { st.user = true; go(steps.findIndex((s) => s.bits === k)); }, "Precision");

    const grid = V.el("div", { class: "fd-grid" }, body);
    const colA = narrow ? W : Math.round(W * 0.46), colB = narrow ? W : W - colA - 28;
    grid.style.gridTemplateColumns = narrow ? "1fr" : `${colA}px ${colB}px`;

    /* the weight tile */
    const R = 16, Cc = 28;
    const cell = Math.floor((colA - 2) / Cc), tileW = cell * Cc, tileH = cell * R;
    const svgA = V.canvas(grid, colA, tileH + 64, "A patch of weights colored by value, posterizing as precision drops");
    T(svgA, 0, 14, `A ${R} × ${Cc} patch of weights, colored by value`, { size: 12, cls: "muted" });
    const field = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < Cc; c++) {
      let v = 0.5 + 0.3 * Math.sin(r * 0.19 + c * 0.085 + 0.4) + 0.16 * Math.cos(c * 0.15 - r * 0.12) + 0.05 * Math.sin((r + c) * 0.07 + 1.3);
      field.push(Math.max(0, Math.min(1, v)));
    }
    const lo = C.bg2, hi = C.ours;
    const cells = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < Cc; c++) {
      const rect = V.svg("rect", { x: c * cell, y: 22 + r * cell, width: cell - 1, height: cell - 1, rx: 1.5 }, svgA);
      rect.style.transition = `fill 420ms ease-out ${c * 14 + r * 4}ms`;
      cells.push(rect);
    }
    const stripY = 22 + tileH + 10, stripG = V.svg("g", {}, svgA);
    const levelsLab = T(svgA, 0, stripY + 30, "", { size: 11.5, cls: "muted" });
    const tileHit = V.svg("rect", { x: 0, y: 22, width: tileW, height: tileH, fill: "transparent" }, svgA);
    V.hover(tileHit, () => `<b>${steps[st.i].label}</b><br>${levelsText(steps[st.i].bits)}<br><span class="k">An illustration of rounding; the values are synthetic</span>`);
    function levels(bits) { return bits === "16" ? 4096 : bits === "8" ? 256 : bits === "6" ? 64 : bits === "4" ? 16 : 5; }
    function levelsText(bits) {
      return bits === "16" ? "65,536 possible values per weight" : bits === "<3" ? "4 to 8 possible values per weight" : `${Math.pow(2, +bits)} possible values per weight`;
    }
    function paintTile(bits) {
      const n = levels(bits);
      cells.forEach((rect, k) => {
        const q = Math.round(field[k] * (n - 1)) / (n - 1);
        rect.style.fill = mix(lo, hi, 0.12 + 0.88 * q);
      });
      levelsLab.textContent = levelsText(bits);
      // the values a weight can take, as ticks on a line (a continuous ramp when there are too many to draw)
      while (stripG.firstChild) stripG.removeChild(stripG.firstChild);
      if (n >= 128) {
        const gid = "fq-ramp";
        const defs = V.svg("defs", {}, stripG);
        const lg = V.svg("linearGradient", { id: gid, x1: 0, x2: 1, y1: 0, y2: 0 }, defs);
        V.svg("stop", { offset: 0, "stop-color": mix(lo, hi, 0.12) }, lg); V.svg("stop", { offset: 1, "stop-color": hi }, lg);
        V.svg("rect", { x: 0, y: stripY, width: tileW, height: 10, rx: 2, fill: `url(#${gid})` }, stripG);
      } else {
        const wv = tileW / n;
        for (let k = 0; k < n; k++) {
          const r = V.svg("rect", { x: k * wv, y: stripY, width: Math.max(1, wv - 2), height: 10, rx: 2, fill: mix(lo, hi, 0.12 + 0.88 * k / (n - 1)), opacity: 0 }, stripG);
          V.tween(0, 1, 300 + k * 18, (v) => r.setAttribute("opacity", v));
        }
      }
    }

    /* the meters */
    const right = V.el("div", {}, grid);
    const stepLab = V.el("div", { class: "fd-step" }, right);
    const note = V.el("div", { class: "fd-note" }, right);
    const mw = colB;
    const svgB = V.canvas(right, mw, 250, "Bytes per sweep and the error gates");
    const lx = 0;
    // bytes per sweep
    T(svgB, lx, 18, "Bytes read per sweep of the weights", { size: 12, weight: 600 });
    const bx = V.scale(0, 55, lx, mw - 70);
    const ghost = V.hbar(svgB, bx(0), 28, bx(steps[0].gb) - bx(0), 14, C.base, 4, { opacity: 0.35 });
    let bytesBar = V.hbar(svgB, bx(0), 28, bx(steps[0].gb) - bx(0), 14, C.ours, 4);
    const bytesLab = T(svgB, bx(steps[0].gb) + 6, 39, "", { size: 12, cls: "mono" });
    V.hover(ghost, `<b>BF16 original</b><br><span class="mono">${steps[0].gb.toFixed(1)} GB</span> per sweep`);
    // meter helper
    function meter(y, title, gate, max) {
      const g = V.svg("g", {}, svgB);
      T(g, lx, y, title, { size: 12, weight: 600 });
      const mx = V.scale(0, max, lx, mw - 12);
      V.svg("rect", { x: mx(0), y: y + 12, width: mx(max) - mx(0), height: 8, rx: 4, fill: C.bg2 }, g);
      V.svg("rect", { x: mx(0), y: y + 12, width: mx(gate) - mx(0), height: 8, rx: 4, fill: C.good, opacity: 0.16 }, g);
      L(g, mx(gate), y + 6, mx(gate), y + 26, C.fg3, 1.2, "3 2");
      T(g, mx(gate), y + 40, `gate ${gate}`, { size: 11, anchor: "middle", cls: "muted mono" });
      T(g, mx(0), y + 40, "0", { size: 11, cls: "muted mono" });
      T(g, mx(max), y + 40, `${max}`, { size: 11, anchor: "end", cls: "muted mono" });
      const dot = V.svg("circle", { cx: mx(0), cy: y + 16, r: 6, fill: C.fg, stroke: C.bg, "stroke-width": 2 }, g);
      const tw = g.firstChild.getComputedTextLength ? g.firstChild.getComputedTextLength() : 120;
      const val = T(g, lx + tw + 8, y, "", { size: 12, cls: "mono" });
      const pill = T(g, mw - 12, y, "", { size: 12, anchor: "end", weight: 600 });
      return { g, mx, dot, val, pill, y, cur: 0 };
    }
    const mS = meter(74, "Short tests: KL", 0.01, 0.02);
    const mLg = meter(150, "Long robot histories: KL", 0.0085, 0.02);
    mLg.g.classList.add("fd-long");
    const plainNote = T(svgB, lx, 226, "", { size: 11.5, cls: "muted" });
    const plainNote2 = T(svgB, lx, 241, "", { size: 11.5, cls: "muted" });

    function setMeter(m, kl, gate, show) {
      if (!show) return;
      const max = 0.02;
      let target, valTxt, pass;
      if (Array.isArray(kl)) { target = max; valTxt = `${kl[0]}–${kl[1]} →`; pass = false; }
      else { target = Math.min(kl, max); valTxt = kl === 0 ? "0 (reference)" : kl.toFixed(4); pass = kl <= gate; }
      const from = m.cur;
      V.tween(from, target, 700, (v) => { m.dot.setAttribute("cx", m.mx(v)); });
      m.cur = target;
      m.val.textContent = valTxt;
      m.dot.setAttribute("fill", kl === 0 ? C.fg3 : pass ? C.good : C.bad);
      m.pill.textContent = kl === 0 ? "" : pass ? "passes" : "fails";
      m.pill.setAttribute("class", "");
      m.pill.style.fill = kl === 0 ? "" : pass ? C.good : C.bad;
    }
    function go(i) {
      st.i = i;
      const s = steps[i];
      [...seg.querySelectorAll("button")].forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
      paintTile(s.bits);
      stepLab.textContent = s.label;
      note.textContent = s.bits === "16" ? "The original weights, 16 bits each." : s.bits === "4" ? "Short tests pass. Long histories fail." : s.note.charAt(0).toUpperCase() + s.note.slice(1) + ".";
      // bytes
      if (s.gb) {
        const prevW = +bytesBar.dataset.w || bx(steps[0].gb) - bx(0);
        const nextW = bx(s.gb) - bx(0);
        V.tween(prevW, nextW, 700, (v) => {
          const tmp = V.hbar(svgB, bx(0), 28, v, 14, C.ours, 4); bytesBar.setAttribute("d", tmp.getAttribute("d")); tmp.remove();
          bytesLab.setAttribute("x", bx(0) + v + 6);
        });
        bytesBar.dataset.w = nextW; bytesBar.setAttribute("opacity", 1);
        bytesLab.textContent = `${s.gb.toFixed(1)} GB`;
      } else {
        bytesBar.setAttribute("opacity", 0.15); bytesLab.textContent = "size not reported"; bytesLab.setAttribute("x", bx(0) + 8);
      }
      setMeter(mS, s.shortKL, 0.01, true);
      const showLong = s.longKL !== null && s.longKL !== undefined;
      mLg.g.classList.toggle("off", !showLong);
      if (showLong) setMeter(mLg, s.longKL, D.shortLong.longGate, true);
      const pn = `Plain 4-bit everywhere also misses top-1 agreement: ${D.plainW4Top1.toFixed(2)}% < 97%`;
      if (mw < 470) { plainNote.textContent = s.bits === "4" ? "Plain 4-bit everywhere also misses top-1" : ""; plainNote2.textContent = s.bits === "4" ? `agreement: ${D.plainW4Top1.toFixed(2)}% < 97%` : ""; }
      else { plainNote.textContent = s.bits === "4" ? pn : ""; plainNote2.textContent = ""; }
    }
    // hover on meters
    const sh = V.svg("rect", { x: 0, y: 60, width: mw, height: 70, fill: "transparent" }, svgB);
    V.hover(sh, () => {
      const s = steps[st.i];
      const kl = Array.isArray(s.shortKL) ? `${s.shortKL[0]}–${s.shortKL[1]}` : s.shortKL;
      return `<b>Short tests</b> (${s.label})<br><span class="k">KL</span> <span class="mono">${kl}</span> · gate <span class="mono">0.01</span>`;
    });
    const lh = V.svg("rect", { x: 0, y: 136, width: mw, height: 70, fill: "transparent" }, svgB);
    V.hover(lh, () => {
      const s = steps[st.i];
      return s.longKL ? `<b>Long robot histories</b> (over 200,000 tokens)<br><span class="k">KL</span> <span class="mono">${s.longKL}</span> · gate <span class="mono">${D.shortLong.longGate}</span> → fails` : "<b>Long robot histories</b><br>not measured at this step";
    });

    mLg.g.classList.add("off");
    go(st.i);
    // first view: step through BF16 → 8 → 6 → 4 once, unless the reader takes over
    if (!st.autoplayed) {
      V.onVisible(body, () => {
        st.autoplayed = true;
        if (V.reduced()) { go(3); return; }
        [1, 2, 3].forEach((i, j) => setTimeout(() => { if (!st.user && document.body.contains(body)) go(i); }, 900 + j * 1500));
      }, 0.35);
    }
  });

  /* ================= Figure 6: fig-roll ================= */
  V.register("fig-roll", (body, st) => {
    const C = V.color, W = widthOf(body), narrow = W < 600;
    if (st.on === undefined) st.on = true;
    if (st.anim) st.anim.cancelled = true;
    const ctr = V.controls(body);
    V.segmented(ctr, [["on", "Compressed writer"], ["off", "Original writer"]], st.on ? "on" : "off", (k) => { st.on = k === "on"; play(); }, "Writer");
    const rbtn = V.el("button", { type: "button", class: "fd-btn" }, ctr, "Replay");
    rbtn.addEventListener("click", () => play());

    const N = narrow ? 9 : 15;
    const H = narrow ? 330 : 318;
    const svg = V.canvas(body, W, H, "Schematic: an error written into the recurrent memory compounds; an error in a KV cell stays put");
    const labW = narrow ? 0 : 150;
    const x0 = labW + 14, x1 = W - 16, pitch = (x1 - x0) / N;
    const xi = (i) => x0 + pitch * (i + 0.5);
    const yTok = narrow ? 62 : 44, yMem = narrow ? 112 : 98, yKV = narrow ? 180 : 162, yTr0 = narrow ? 300 : 290, yTr1 = narrow ? 228 : 212;
    const bw = Math.min(30, pitch * 0.62), bh = 24;

    T(svg, W - 2, 14, "schematic", { size: 11.5, anchor: "end", cls: "muted" });
    if (narrow) {
      T(svg, 0, yMem - bh / 2 - 8, "Linear-attention memory: rewritten every token", { size: 12 });
      T(svg, 0, yKV - bh / 2 - 8, "Attention KV: written once, kept", { size: 12 });
    } else {
      T(svg, 0, yMem - 2, "Linear-attention", { size: 12, weight: 600 });
      T(svg, 0, yMem + 13, "memory", { size: 12, weight: 600 });
      T(svg, 0, yMem + 28, "rewritten every token", { size: 11, cls: "muted" });
      T(svg, 0, yKV - 2, "Attention KV", { size: 12, weight: 600 });
      T(svg, 0, yKV + 13, "written once, kept", { size: 11, cls: "muted" });
    }
    // token axis
    L(svg, x0, yTok, x1, yTok, C.rule, 1);
    T(svg, narrow ? 0 : x0 - 14, yTok + 4, narrow ? "" : "tokens", { size: 11, anchor: "end", cls: "muted" });
    if (narrow) T(svg, 0, yTok - 12, "tokens →", { size: 11, cls: "muted" });
    const tokDots = [];
    for (let i = 0; i < N; i++) tokDots.push(V.svg("circle", { cx: xi(i), cy: yTok, r: 3.5, fill: C.fg5, opacity: 0.35 }, svg));
    // writer marker
    const writer = V.svg("g", { opacity: 0 }, svg);
    V.svg("path", { d: "M-6,-9 L6,-9 L0,0 Z", fill: C.fg }, writer);
    const wLab = T(writer, 0, -14, "", { size: 11, anchor: "middle" });

    // lanes
    const laneG = V.svg("g", {}, svg);
    // error trace chart
    const trX0 = x0, trX1 = x1;
    L(svg, trX0, yTr0, trX1, yTr0, C.rule, 1);
    T(svg, narrow ? 0 : x0 - 14, narrow ? yTr1 - 12 : yTr1 + 4, narrow ? "error carried at each token" : "error", { size: 11, anchor: narrow ? "start" : "end", cls: "muted" });
    if (!narrow) T(svg, x0 - 14, yTr1 + 18, "carried", { size: 11, anchor: "end", cls: "muted" });
    const trG = V.svg("g", {}, svg);

    const g = 1.24, eps = 0.05;
    const memErr = [], kvErr = [];
    let e = 0;
    for (let i = 0; i < N; i++) { e = g * e + eps; memErr.push(e); kvErr.push(eps); }
    const eMax = memErr[N - 1];
    const ty = V.scale(0, eMax, yTr0, yTr1);
    const tint = (err) => Math.min(0.78, 0.07 + 0.71 * err / eMax);

    function play() {
      if (st.anim) st.anim.cancelled = true;
      const anim = { cancelled: false }; st.anim = anim;
      while (laneG.firstChild) laneG.removeChild(laneG.firstChild);
      while (trG.firstChild) trG.removeChild(trG.firstChild);
      tokDots.forEach((d) => d.setAttribute("opacity", 0.35));
      wLab.textContent = st.on ? "compressed writer" : "original writer";
      const on = st.on;
      const memLine = V.svg("polyline", { points: "", fill: "none", stroke: C.gdn, "stroke-width": 2 }, trG);
      const kvLine = V.svg("polyline", { points: "", fill: "none", stroke: C.kv, "stroke-width": 2 }, trG);
      const memPts = [], kvPts = [];
      const stepMs = V.reduced() ? 0 : narrow ? 420 : 360;
      function stepAt(i) {
        if (anim.cancelled) return;
        if (i >= N) {
          writer.setAttribute("opacity", 0);
          if (on) {
            T(trG, trX1, ty(memErr[N - 1]) - 8, narrow ? "memory: compounds" : "memory: carried and compounded", { size: 12, anchor: "end" });
            T(trG, trX1, ty(kvErr[N - 1]) - 8, narrow ? "KV: stays small" : "KV: each cell keeps only its own small error", { size: 12, anchor: "end" });
          } else T(trG, trX1, yTr0 - 8, "no error to carry", { size: 12, anchor: "end", cls: "muted" });
          return;
        }
        const x = xi(i);
        tokDots[i].setAttribute("opacity", 1);
        writer.setAttribute("opacity", 1);
        writer.setAttribute("transform", `translate(${x},${yTok - 7})`);
        const anc = x < 70 ? "start" : x > W - 70 ? "end" : "middle";
        wLab.setAttribute("text-anchor", anc); wLab.setAttribute("x", anc === "start" ? -8 : anc === "end" ? 8 : 0);
        // memory state i, rewritten from i-1
        if (i > 0) {
          const a = V.svg("path", { d: `M${xi(i - 1) + bw / 2 + 1},${yMem} L${x - bw / 2 - 3},${yMem}`, stroke: C.gdn, "stroke-width": 1.4, fill: "none" }, laneG);
          V.svg("path", { d: `M${x - bw / 2 - 7},${yMem - 3.5} L${x - bw / 2 - 2},${yMem} L${x - bw / 2 - 7},${yMem + 3.5}`, stroke: C.gdn, "stroke-width": 1.4, fill: "none" }, laneG);
          a.setAttribute("opacity", 0.8);
        }
        const mBox = V.svg("rect", { x: x - bw / 2, y: yMem - bh / 2, width: bw, height: bh, rx: 4, fill: C.bg, stroke: C.gdn, "stroke-width": 1.6 }, laneG);
        const mTint = V.svg("rect", { x: x - bw / 2 + 1, y: yMem - bh / 2 + 1, width: bw - 2, height: bh - 2, rx: 3, fill: C.bad, opacity: 0 }, laneG);
        // KV cell i, written once
        const kBox = V.svg("rect", { x: x - bw / 2, y: yKV - bh / 2, width: bw, height: bh, rx: 4, fill: C.bg, stroke: C.kv, "stroke-width": 1.6 }, laneG);
        const kTint = V.svg("rect", { x: x - bw / 2 + 1, y: yKV - bh / 2 + 1, width: bw - 2, height: bh - 2, rx: 3, fill: C.bad, opacity: 0 }, laneG);
        // write strokes from the token to both lanes
        L(laneG, x, yTok + 4, x, yMem - bh / 2 - 2, C.fg3, 1, "2 2", { opacity: 0.7 });
        [mBox, kBox].forEach((b) => { b.setAttribute("opacity", 0); V.tween(0, 1, Math.max(1, stepMs * 0.6), (v) => b.setAttribute("opacity", v)); });
        if (on) {
          V.tween(0, tint(memErr[i]), Math.max(1, stepMs * 0.8), (v) => mTint.setAttribute("opacity", v));
          V.tween(0, tint(kvErr[i]), Math.max(1, stepMs * 0.8), (v) => kTint.setAttribute("opacity", v));
        }
        V.hover(mBox, `<b>Memory after token ${i + 1}</b><br>rewritten from the previous memory` + (on ? `<br><span class="k">error carried (schematic)</span> <span class="mono">${(memErr[i] / eps).toFixed(1)}×</span> one write's error` : ""));
        V.hover(kBox, `<b>KV of token ${i + 1}</b><br>written once and kept` + (on ? `<br><span class="k">error (schematic)</span> <span class="mono">1.0×</span> one write's error, not carried forward` : ""));
        // error traces
        memPts.push(`${x},${ty(on ? memErr[i] : 0)}`); kvPts.push(`${x},${ty(on ? kvErr[i] : 0)}`);
        memLine.setAttribute("points", memPts.join(" ")); kvLine.setAttribute("points", kvPts.join(" "));
        V.svg("circle", { cx: x, cy: ty(on ? memErr[i] : 0), r: 2.6, fill: C.gdn }, trG);
        V.svg("circle", { cx: x, cy: ty(on ? kvErr[i] : 0), r: 2.6, fill: C.kv }, trG);
        if (stepMs) setTimeout(() => stepAt(i + 1), stepMs); else stepAt(i + 1);
      }
      stepAt(0);
    }
    if (st.played) play();
    else V.onVisible(body, () => { st.played = true; play(); }, 0.35);
  });
})();
