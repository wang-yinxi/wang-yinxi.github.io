/* Figures 9, 11, 13 and 15: teacher forcing vs free running, roll-outs one candidate at a time, one backward sweep that
   scores every candidate, and the layouts side by side. Numbers come from window.D; anything drawn for intuition only
   is labeled schematic. */
(function () {
  const V = window.V, D = window.D;
  if (!V || !D) return;

  const css = `
  #fig-tf .fe-note, #fig-tasa .fe-note, #fig-bptt .fe-note, #fig-maps .fe-note { font: 12.5px/1.6 var(--font-sans); color: var(--fg3); }
  #fig-tf, #fig-tasa, #fig-bptt, #fig-maps { clear: right; }
  .fe-replay { border: 1px solid var(--rule); background: transparent; color: var(--fg1); border-radius: 999px;
    font: 12.5px var(--font-sans); padding: 4px 12px; cursor: pointer; }
  .fe-replay:hover { border-color: var(--fg3); }
  .fe-replay:focus-visible { outline: 2px solid var(--c-ours); outline-offset: 2px; }
  #fig-tasa .fe-count, #fig-bptt .fe-count { font-family: var(--font-mono); font-size: 22px; color: var(--fg); letter-spacing: -.02em; }
  #fig-tasa .readout, #fig-bptt .readout { margin: 0 0 8px; min-height: 30px; }
  #fig-bptt .fe-match { font: 600 13px var(--font-sans); }
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const widthOf = (body, max) => Math.max(300, Math.min(body.clientWidth || max, max));
  const EASE = "cubic-bezier(.22,.8,.26,1)";
  const OP = { 4: 0.13, 6: 0.42, 8: 0.82 };       // ink intensity by bit width
  const OPB = { 4: 0.18, 6: 0.5, 8: 0.92 };       // the ours-blue family (TASA, per layer)
  const bitsFill = (bits, blue) => (blue ? { fill: V.color.ours, op: OPB[bits] } : { fill: V.color.fg, op: OP[bits] });
  const anim = (el, frames, opts) => (el && el.animate && !V.reduced() ? el.animate(frames, { easing: EASE, fill: "backwards", ...opts }) : null);
  const cancel = (el) => { if (el && el.getAnimations) el.getAnimations().forEach((a) => a.cancel()); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, V.reduced() ? 0 : ms));
  const replayBtn = (parent, onClick) => {
    const b = V.el("button", { type: "button", class: "fe-replay", "aria-label": "Replay the animation" }, parent, "↻ Replay");
    b.addEventListener("click", onClick); return b;
  };
  const marker = (svg, id, color) => {
    let defs = svg.querySelector("defs"); if (!defs) defs = V.svg("defs", {}, svg);
    const m = V.svg("marker", { id, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, defs);
    V.svg("path", { d: "M0,0 L10,5 L0,10 z", fill: color }, m);
    return `url(#${id})`;
  };
  const groupBits = (map, g, band) => map[g * 4][band];

  /* ================================================================ Figure 9: teacher forcing vs free running */
  V.register("fig-tf", (body, s) => {
    const W = widthOf(body, 960), compact = W < 600;
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color;
    const ctr = V.controls(body);
    replayBtn(ctr, () => play());
    V.el("span", { class: "fe-note" }, ctr, "Error bars are schematic; the amplification on the right is measured.");

    const N = compact ? 9 : 12;
    const leftW = compact ? W : W - 270;
    const gutter = compact ? 0 : 92;
    const x0 = gutter + 16, x1 = leftW - 18;
    const X = (i) => x0 + (x1 - x0) * i / (N - 1);
    const laneH = compact ? 186 : 170;
    const yA = 18, yB = yA + laneH + (compact ? 6 : 18);
    const sumY = compact ? yB + laneH + 8 : 0;
    const H = compact ? sumY + 150 : yB + 156;
    const svg = V.canvas(body, W, H, "Teacher forcing versus free running: error per step");
    const arrA = marker(svg, "tf-arr-a", C.fg3), arrB = marker(svg, "tf-arr-b", C.gdn);
    const unit = compact ? 7.5 : 8.4;                       // schematic bar height for one teacher-forced error
    const amp = (t) => 1 + 5.6 * (1 - Math.exp(-t / 3.1)); // schematic growth, saturating near the measured 6–7×
    const jit = (i) => 1 + 0.12 * Math.sin(i * 2.3 + 1.1);
    const steps = [];

    function lane(y, kind) {
      const tf = kind === "tf";
      V.text(svg, 0, y + 12, tf ? "Teacher forcing" : "Free running", { "font-size": 13.5, "font-weight": 600 });
      V.text(svg, compact ? 0 : 122, compact ? y + 29 : y + 12,
        tf ? "the clean predecessor is restored before every step" : "the layer writes its own memory and carries its errors",
        { class: "muted", "font-size": 12 });
      const top = compact ? y + 18 : y;
      const origY = top + 40, memY = top + (tf ? 78 : 64), base = top + (tf ? 156 : 146);
      if (!compact) {
        if (tf) V.text(svg, gutter, origY + 4, "original", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
        V.text(svg, gutter, memY + 4, "memory", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
        V.text(svg, gutter, base - 14, "error", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
        V.text(svg, gutter, base, "schematic", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
      }
      V.svg("line", { x1: x0 - 10, x2: x1 + 10, y1: base, y2: base, class: "axis", "stroke-width": 1 }, svg);
      for (let i = 0; i < N; i++) {
        const x = X(i), st = steps[i] || (steps[i] = []);
        if (tf) {
          const o = V.svg("circle", { cx: x, cy: origY, r: 4, fill: C.bg, stroke: C.fg5, "stroke-width": 1.2 }, svg);
          const a = V.svg("line", { x1: x, x2: x, y1: origY + 6, y2: memY - 10, stroke: C.fg3, "stroke-width": 1.1, "stroke-dasharray": "3 3", "marker-end": arrA }, svg);
          st.push({ el: o, kind: "pop" }, { el: a, kind: "fade" });
          if (i > 0) st.push({ el: V.svg("line", { x1: X(i - 1) + 8, x2: x - 8, y1: memY, y2: memY, stroke: C.fg5, "stroke-width": 1, opacity: 0.35 }, svg), kind: "fade" });
        } else if (i > 0) {
          st.push({ el: V.svg("line", { x1: X(i - 1) + 8, x2: x - 10, y1: memY, y2: memY, stroke: C.gdn, "stroke-width": 1.6, "marker-end": arrB }, svg), kind: "fade" });
        }
        const heat = tf ? 0 : Math.min(0.92, 0.16 + 0.78 * (1 - Math.exp(-i / 3.1)));
        const node = V.svg("circle", { cx: x, cy: memY, r: 7, fill: tf ? C.bg : C.gdn, "fill-opacity": tf ? 1 : heat, stroke: tf ? C.fg3 : C.gdn, "stroke-width": 1.4 }, svg);
        st.push({ el: node, kind: "pop" });
        const h = unit * (tf ? jit(i) : amp(i) * jit(i) / jit(0));
        const bw = compact ? 10 : 14;
        const bar = V.svg("rect", { x: x - bw / 2, y: base - h, width: bw, height: h, rx: 2, fill: tf ? C.base : C.gdn }, svg);
        st.push({ el: bar, kind: "bar", h, base });
        const hit = V.svg("rect", { x: x - 18, y: memY - 14, width: 36, height: base - memY + 16, fill: "transparent" }, svg);
        V.hover(hit, `<b>${tf ? "Teacher forcing" : "Free running"}</b> · step ${i + 1}<br>${tf ? "memory reset to the original; error measured in isolation" : "memory carries every earlier error; the error keeps growing"}<br><span class="k">(schematic)</span>`);
      }
      const last = X(N - 1);
      const endLab = V.text(svg, compact ? x1 : last - 12, (tf ? base - unit * 1.6 : base - unit * amp(N - 1) - 8),
        tf ? "stays small" : "compounds", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
      (steps[N - 1]).push({ el: endLab, kind: "fade" });
    }
    lane(yA, "tf");
    lane(yB, "fr");

    // measured summary
    const sx = compact ? 0 : leftW + 34, sw = compact ? W : W - sx;
    const g = V.svg("g", { transform: `translate(${sx},${sumY + (compact ? 0 : 40)})` }, svg);
    V.text(g, 0, 14, "Measured after 256 steps", { "font-size": 13, "font-weight": 600 });
    V.text(g, 0, 32, "free-running ÷ teacher-forced error", { class: "muted", "font-size": 11.5 });
    const rows = [["4-bit", D.amplification.w4], ["6-bit", D.amplification.w6], ["8-bit", D.amplification.w8]];
    const bx0 = 44, bx1 = sw - 52, sx8 = V.scale(0, 8, bx0, bx1);
    const sumEls = [];
    rows.forEach(([lab, v], i) => {
      const y = 52 + i * 30;
      V.text(g, 0, y + 11, lab, { class: "muted", "font-size": 12 });
      const r = V.hbar(g, bx0, y, sx8(v) - bx0, 14, C.gdn, 3);
      const t = V.text(g, sx8(v) + 6, y + 11.5, `${v.toFixed(2)}×`, { class: "mono", "font-size": 12 });
      sumEls.push(r, t);
      V.hover(V.svg("rect", { x: 0, y: y - 6, width: sw, height: 26, fill: "transparent" }, g),
        `<b>${lab}</b><br>after 256 rolled steps the error is <span class="mono">${v.toFixed(2)}×</span> the teacher-forced error<br><span class="k">measured, FP32 activations</span>`);
    });
    const one = sx8(1);
    V.svg("line", { x1: one, x2: one, y1: 44, y2: 52 + 3 * 30 - 6, stroke: C.fg3, "stroke-width": 1, "stroke-dasharray": "3 3" }, g);
    V.text(g, one + 4, 52 + 3 * 30 + 8, "1× = teacher forcing", { class: "muted", "font-size": 11 });

    function show(stepIdx, instant) {
      for (const it of steps[stepIdx]) {
        if (it.kind === "bar") {
          if (instant) { it.el.setAttribute("y", it.base - it.h); it.el.setAttribute("height", it.h); continue; }
          V.tween(0, it.h, 520, (v) => { if (!live()) return; v = Math.max(0, v); it.el.setAttribute("y", it.base - v); it.el.setAttribute("height", v); });
        } else {
          it.el.style.opacity = "";
          if (!instant) anim(it.el, it.kind === "pop"
            ? [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "none" }]
            : [{ opacity: 0 }, { opacity: +(it.el.getAttribute("opacity") || 1) }], { duration: 420 });
        }
      }
    }
    function hideAll() {
      steps.forEach((st) => st.forEach((it) => {
        if (it.kind === "bar") { it.el.setAttribute("height", 0); it.el.setAttribute("y", it.base); }
        else { it.el.style.opacity = "0"; it.el.style.transformBox = "fill-box"; it.el.style.transformOrigin = "center"; }
      }));
      sumEls.forEach((e) => { e.style.opacity = "0"; });
    }
    async function play() {
      const my = (s.run = (s.run || 0) + 1);
      hideAll();
      for (let i = 0; i < N; i++) {
        if (!live() || my !== s.run) return;
        show(i, false);
        await sleep(190);
      }
      await sleep(250);
      if (!live() || my !== s.run) return;
      sumEls.forEach((e, i) => { e.style.opacity = ""; anim(e, [{ opacity: 0, transform: "translateX(-6px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: i * 70 }); });
      s.played = true;
    }
    if (s.played || V.reduced()) { steps.forEach((_, i) => show(i, true)); }
    else { hideAll(); V.onVisible(body, () => { if (live()) play(); }); }
  });

  /* ================================================================ Figure 11: roll-outs, one candidate at a time */
  V.register("fig-tasa", (body, s) => {
    const W = widthOf(body, 960), compact = W < 600;
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color, map = D.maps16.tasa_16_5;
    const total = D.derivative.cost.tasaSeqTotal;
    const ctr = V.controls(body);
    replayBtn(ctr, () => play());
    const out = V.el("div", { class: "readout" }, body);
    const setOut = (k, mins, phase) => {
      out.innerHTML = phase === "done"
        ? `<span class="fe-count">96 / 96</span> roll-outs · <span class="fe-count">${total.toFixed(1)}</span> GPU-minutes (measured total) · knapsack at 16.5 GB → the roll-out layout`
        : `Roll-out <span class="fe-count">${String(k).padStart(2, " ")} / 96</span> &nbsp;·&nbsp; <span class="fe-count">${mins.toFixed(1)}</span> GPU-minutes`;
    };
    const gut = compact ? 44 : 112, gx0 = gut, gw = W - gut - (compact ? 4 : 10);
    const pitch = gw / 16, cw = pitch - (compact ? 3 : 5), ch = compact ? 15 : 20, rp = ch + 4, bandGap = 10;
    const gy0 = 30;
    const rowY = (band, p) => gy0 + band * (3 * rp + bandGap) + p * rp;
    const gridBottom = rowY(1, 2) + ch;
    const budY = gridBottom + 34, stripY = budY + 52, sb = compact ? 10 : 13;
    const H = stripY + 2 * sb + 2 + 34;
    const svg = V.canvas(body, W, H, "Roll-outs score 96 candidates one at a time, then a knapsack chooses the layout");
    // column header
    V.text(svg, gx0, 16, "layers 0–3", { class: "muted", "font-size": 11 });
    V.text(svg, gx0 + gw, 16, "layers 60–63", { class: "muted", "font-size": 11, "text-anchor": "end" });
    V.text(svg, gx0 + gw / 2, 16, "16 groups of four layers →", { class: "muted", "font-size": 11, "text-anchor": "middle" });
    const bits = [4, 6, 8], bands = ["mixer", "MLP"];
    const cells = [];   // in roll-out order
    for (let g = 0; g < 16; g++) for (let b = 0; b < 2; b++) for (let p = 0; p < 3; p++) {
      const x = gx0 + g * pitch, y = rowY(b, p);
      const bg = V.svg("rect", { x, y, width: cw, height: ch, rx: 3, fill: "transparent", stroke: C.rule, "stroke-width": 1 }, svg);
      const ampl = (bits[p] === 4 ? 0.9 : bits[p] === 6 ? 0.58 : 0.36) * (0.72 + 0.28 * g / 15);
      const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(`${x + 3 + (cw - 6) * t},${y + ch - 3 - (ch - 6) * ampl * (1 - Math.exp(-t * 2.6)) / (1 - Math.exp(-2.6))}`); }
      const spark = V.svg("polyline", { points: pts.join(" "), fill: "none", stroke: C.fg3, "stroke-width": 1.1, opacity: 0 }, svg);
      const chosen = groupBits(map, g, b) === bits[p];
      cells.push({ g, b, p, bg, spark, chosen });
      V.hover(V.svg("rect", { x, y, width: cw, height: ch, fill: "transparent" }, svg),
        `<b>Group ${g + 1}</b> (layers ${g * 4}–${g * 4 + 3}) · ${bands[b]} · ${bits[p]}-bit<br>one roll-out: compress this unit, roll 256 steps, record the error${chosen ? "<br><b>chosen by the knapsack</b>" : ""}<br><span class="k">sparkline schematic</span>`);
    }
    bands.forEach((bn, b) => bits.forEach((bt, p) => V.text(svg, gx0 - 8, rowY(b, p) + ch * 0.72, compact ? `${bn === "mixer" ? "mix" : "MLP"} ${bt}` : `${bn} ${bt}-bit`, { class: "muted", "font-size": compact ? 10.5 : 11.5, "text-anchor": "end" })));
    // budget bar
    V.text(svg, gx0 - 8, budY + 10, compact ? "budget" : "byte budget", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
    V.svg("rect", { x: gx0, y: budY, width: gw, height: 12, rx: 6, fill: C.bg2 }, svg);
    const budFill = V.svg("rect", { x: gx0, y: budY, width: 0, height: 12, rx: 6, fill: C.fg1, opacity: 0.75 }, svg);
    const budLab = V.text(svg, gx0 + gw, budY - 6, "knapsack: least total error that fits 16.5 GB", { class: "muted", "font-size": 11.5, "text-anchor": "end", opacity: 0 });
    // the resulting 64-layer strip
    V.text(svg, gx0 - 8, stripY + sb * 0.8, compact ? "layout" : "roll-out layout", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
    const sp = gw / 64, strip = [];
    for (let L = 0; L < 64; L++) for (let b = 0; b < 2; b++) {
      const bt = map[L][b], f = bitsFill(bt, false);
      const r = V.svg("rect", { x: gx0 + L * sp + 0.5, y: stripY + b * (sb + 2), width: sp - 1, height: sb, rx: 1.5, fill: f.fill, "fill-opacity": f.op }, svg);
      strip.push({ L, r });
      V.hover(r, `<b>Layer ${L}</b> · ${bands[b]} · ${bt}-bit<br><span class="k">from group ${Math.floor(L / 4) + 1}</span>`);
    }
    [0, 16, 32, 48, 63].forEach((L) => V.text(svg, gx0 + (L + 0.5) * sp, stripY + 2 * sb + 18, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 11, "text-anchor": "middle" }));
    V.text(svg, gx0 + gw, stripY - 7, "light 4 · mid 6 · dark 8 bits", { class: "muted", "font-size": 11, "text-anchor": "end" });

    function finalState() {
      cells.forEach((c) => {
        c.spark.setAttribute("opacity", c.chosen ? 0.9 : 0.35);
        const f = bitsFill(bits[c.p], false);
        c.bg.setAttribute("fill", c.chosen ? f.fill : C.bg2);
        c.bg.setAttribute("fill-opacity", c.chosen ? Math.max(0.22, f.op) : 1);
        c.bg.setAttribute("stroke", c.chosen ? C.fg1 : C.rule);
        c.bg.style.opacity = c.chosen ? "" : "0.55";
      });
      budFill.setAttribute("width", gw); budLab.setAttribute("opacity", 1);
      strip.forEach((x) => { x.r.style.opacity = ""; });
      setOut(96, total, "done");
    }
    function reset() {
      cells.forEach((c) => { cancel(c.bg); cancel(c.spark); });
      strip.forEach((x) => cancel(x.r)); cancel(budLab);
      cells.forEach((c) => { c.spark.setAttribute("opacity", 0); c.bg.setAttribute("fill", "transparent"); c.bg.setAttribute("stroke", C.rule); c.bg.style.opacity = ""; });
      budFill.setAttribute("width", 0); budLab.setAttribute("opacity", 0);
      strip.forEach((x) => { x.r.style.opacity = "0"; });
      setOut(0, 0, "run");
    }
    async function play() {
      const my = (s.run = (s.run || 0) + 1), ok = () => live() && my === s.run;
      reset();
      for (let k = 0; k < cells.length; k++) {
        if (!ok()) return;
        const c = cells[k];
        c.bg.setAttribute("fill", C.bg2);
        c.spark.setAttribute("opacity", 0.9);
        anim(c.spark, [{ opacity: 0 }, { opacity: 0.9 }], { duration: 260 });
        anim(c.bg, [{ stroke: C.fg1 }, { stroke: C.rule }], { duration: 420, fill: "none" });
        setOut(k + 1, total * (k + 1) / cells.length, "run");
        await sleep(52);
      }
      await sleep(350); if (!ok()) return;
      budLab.setAttribute("opacity", 1); anim(budLab, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
      await new Promise((r) => V.tween(0, gw, 800, (v) => { if (ok()) budFill.setAttribute("width", Math.max(0, v)); }, r));
      if (!ok()) return;
      cells.forEach((c, i) => {
        const f = bitsFill(bits[c.p], false);
        if (c.chosen) {
          c.bg.setAttribute("fill", f.fill); c.bg.setAttribute("fill-opacity", Math.max(0.22, f.op)); c.bg.setAttribute("stroke", C.fg1);
          anim(c.bg, [{ opacity: 0.2 }, { opacity: 1 }], { duration: 500, delay: (i % 6) * 20 });
        } else {
          c.spark.setAttribute("opacity", 0.35);
          anim(c.bg, [{ opacity: 1 }, { opacity: 0.55 }], { duration: 500 });
          c.bg.style.opacity = "0.55";
        }
      });
      await sleep(450); if (!ok()) return;
      strip.forEach((x) => {
        x.r.style.opacity = "";
        anim(x.r, [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: x.L * 11 });
      });
      setOut(96, total, "done");
      s.played = true;
    }
    if (s.played || V.reduced()) finalState();
    else { reset(); V.onVisible(body, () => { if (live()) play(); }); }
  });

  /* ================================================================ Figure 14: one backward sweep scores everything */
  /* The unrolled model (tokens × layer groups) drawn as faint weight digits on an SVG, gradient particles and glows on a
     canvas laid exactly over it, 96 accumulators counting up to the real sensitivities (D.bpttScores, in 1e-6 nats per
     position) and, at the bottom, a hero-style digit field that settles into the chosen bits per layer. */
  V.register("fig-bptt", (body, s) => {
    const W = widthOf(body, 960), compact = W < 600;
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color, B = D.bpttScores;
    s.mode = s.mode || "full";
    const target = () => (s.mode === "full" ? D.maps16.tasa_16_5 : D.maps16.single_16_5);
    const scores = () => (s.mode === "full" ? B.full : B.oneStep);
    const rnd = () => String(Math.floor(Math.random() * 10));

    const ctr = V.controls(body);
    V.el("span", { style: "color:var(--fg3)" }, ctr, "Truncation");
    V.segmented(ctr, [["one", "1 step"], ["full", "256 steps (full)"]], s.mode, (k) => { if (k !== s.mode) { s.mode = k; rerun(); } }, "Truncation");
    replayBtn(ctr, () => play(true));
    // on phones the phase line gets its own fixed-height row so the figure doesn't jump as it changes
    const phase = V.el("span", { class: "fe-note", style: compact ? "flex-basis:100%;min-height:3.2em" : "margin-left:auto" }, ctr, "");

    /* ---------------- geometry */
    const NC = compact ? 9 : 16, NG = 16;
    const gx0 = compact ? 40 : 62, gRight = compact ? W - 50 : Math.round(W * 0.54);
    const dx = (gRight - gx0) / (NC - 1 + 1.6);
    const cx = (j) => gx0 + j * dx;
    const lossY = 30, top = 64, pitch = compact ? 15 : 24;
    const ry = (g) => top + (NG - 1 - g) * pitch;
    const graphBottom = ry(0);
    const pickW = 30;
    const ax0 = compact ? 40 : gRight + 96, ax1 = (compact ? W - 4 : W - 6) - pickW;
    const acw = (ax1 - ax0 - 8) / 3;
    const accTop = compact ? graphBottom + 92 : top;
    const accPitch = compact ? 24 : pitch;
    const ay = (g) => (compact ? accTop + (NG - 1 - g) * accPitch + 11 : ry(g));
    const rowH = compact ? 10.5 : 11;
    const unitY = (g, band) => ay(g) + (band === 0 ? -rowH - 0.5 : 0.5);
    const accBottom = ay(0) + rowH + 4;
    // digit field
    const fieldLabY = (compact ? accBottom : graphBottom) + 50;
    const fx0 = compact ? 44 : 96, fx1 = compact ? W - 4 : W - 6;
    const blocks = compact ? 2 : 1, colsPer = 64 / blocks, fcw = (fx1 - fx0) / colsPer;
    const rowsPerBand = compact ? 1 : 3, frh = compact ? 14 : 13, bandGap = compact ? 3 : 7;
    const blockH = 2 * rowsPerBand * frh + bandGap, blockGap = compact ? 26 : 0;
    const fieldTop = fieldLabY + (compact ? 30 : 16);
    const blockTop = (b) => fieldTop + b * (blockH + blockGap);
    const H = blockTop(blocks - 1) + blockH + 26;

    const wrap = V.el("div", { style: `position:relative;width:${W}px;max-width:100%` }, body);
    const svg = V.canvas(wrap, W, H, "The unrolled model as numbers: a forward pass, a backward sweep, the sensitivities it accumulates and the bits each layer lands on");
    const cv = V.el("canvas", { style: `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none` }, wrap);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ro = V.el("div", { class: "controls", style: "margin-top:6px;gap:8px 28px" }, body);
    const roItems = [
      ["ρ ≥ 0.98", "ranking vs individually rolled runs"],
      [`${Math.round(D.derivative.memoryTerm * 100)}%`, "of the error travels through the memory"],
      [`${Math.round(D.derivative.cost.derivFlat)} vs ${Math.round(D.derivative.cost.tasaSeqTotal)}`, "GPU-minutes, derivative vs roll-outs"]
    ].map(([big, small]) => V.el("span", { style: "display:inline-flex;align-items:baseline;gap:8px;opacity:0" }, ro,
      `<span class="fe-count" style="font-size:19px">${big}</span><span class="fe-note">${small}</span>`));

    /* ---------------- the unrolled graph, nodes as digits */
    V.text(svg, gx0 - 8, 12, "error at each token", { class: "muted", "font-size": 11.5 });
    V.text(svg, gx0, graphBottom + 24, compact ? "tokens →" : "tokens of one real trajectory →", { class: "muted", "font-size": 11.5 });
    const memLinks = [];
    for (let g = 0; g < NG; g++) {
      memLinks.push(V.svg("line", { x1: cx(0), x2: cx(NC - 1) + dx * 0.9, y1: ry(g), y2: ry(g), stroke: C.gdn, "stroke-width": 1, opacity: 0.3 }, svg));
      V.text(svg, gx0 - 14, ry(g) + 3.5, B.units[g * 2].slice(0, 3), { class: "faint", "font-size": compact ? 10 : 10.5, "text-anchor": "end" });
    }
    for (let j = 0; j < NC; j++) V.svg("line", { x1: cx(j), x2: cx(j), y1: ry(NG - 1) - 10, y2: ry(0) + 6, stroke: C.fg5, "stroke-width": 1, opacity: 0.3 }, svg);
    V.text(svg, cx(NC - 1) + dx * 1.05, ry(8) + 4, "… 256", { class: "muted", "font-size": 12 });
    const nfs = compact ? 10 : 10.5;
    const nodes = [];
    for (let j = 0; j < NC; j++) for (let g = 0; g < NG; g++) {
      // a small background chip keeps the digit legible over the links
      V.svg("rect", { x: cx(j) - 4.5, y: ry(g) - 6.5, width: 9, height: 12, rx: 2, fill: C.bg }, svg);
      const el = V.text(svg, cx(j), ry(g) + nfs * 0.36, rnd(), { class: "mono", "font-size": nfs, "text-anchor": "middle", style: `fill:${C.fg5}` });
      nodes.push({ j, g, el, lit: false, heat: 0 });
    }
    const nodeAt = (j, g) => nodes[j * NG + g];
    const losses = [];
    for (let j = 0; j < NC; j++) {
      const x = cx(j);
      const tri = V.svg("path", { d: `M ${x - 4} ${lossY - 3} L ${x + 4} ${lossY - 3} L ${x} ${lossY + 4} Z`, fill: C.gdn, opacity: 0.35, style: "transform-box:fill-box;transform-origin:center" }, svg);
      losses.push(tri);
      V.hover(V.svg("rect", { x: x - 8, y: lossY - 10, width: 16, height: 18, fill: "transparent" }, svg), `<b>Error at token ${j + 1}</b><br>KL to the original model at this position; its gradient starts here`);
    }
    V.hover(V.svg("rect", { x: gx0 - 10, y: ry(NG - 1) - 10, width: gRight - gx0 + 20, height: graphBottom - ry(NG - 1) + 20, fill: "transparent" }, svg),
      "<b>The unrolled model</b><br>each digit stands for a layer group's weights at one token<br><span class=\"k\">amber links: the memory carried from token to token</span>");
    const setLinkMode = () => memLinks.forEach((l) => l.setAttribute("opacity", s.mode === "full" ? 0.3 : 0.1));
    setLinkMode();
    const nodeColor = (n) => (n.heat > 0.22 ? C.gdn : n.lit ? C.ours : C.fg5);
    const paintNode = (n) => { n.el.style.fill = nodeColor(n); };

    /* ---------------- accumulators with numbers */
    V.text(svg, ax0, compact ? accTop - 40 : 12, "sensitivity per unit and precision", { "font-size": 12, "font-weight": 600 });
    V.text(svg, compact ? ax0 : ax1 + pickW, compact ? accTop - 26 : 28, "×10⁻⁶ nats per position · log-scaled fill", { class: "faint", "font-size": 10.5, "text-anchor": compact ? "start" : "end" });
    [4, 6, 8].forEach((b, k) => V.text(svg, ax0 + k * (acw + 4) + acw / 2, compact ? accTop - 8 : top - 20, `${b}-bit`, { class: "muted", "font-size": 11, "text-anchor": "middle" }));
    V.text(svg, ax1 + pickW / 2 + 4, compact ? accTop - 8 : top - 20, "pick", { class: "muted", "font-size": 11, "text-anchor": "middle" });
    const LMIN = Math.log10(5e-9), LMAX = Math.log10(2e-3);
    const fracOf = (v) => V.clamp((Math.log10(v) - LMIN) / (LMAX - LMIN), 0, 1);
    const fmtU = (v) => { const u = v * 1e6; return u >= 100 ? String(Math.round(u)) : u >= 1 ? u.toFixed(1) : u.toFixed(2); };
    const afs = compact ? 10 : 10;
    const acc = [], picks = [];
    B.units.forEach((name, u) => {
      const g = Math.floor(u / 2), band = u % 2, y = unitY(g, band);
      if (compact && band === 0) V.text(svg, ax0 - 8, ay(g) + 3.5, name.slice(0, 3), { class: "muted", "font-size": 10, "text-anchor": "end" });
      acc[u] = [0, 1, 2].map((k) => {
        const x = ax0 + k * (acw + 4);
        const bg = V.svg("rect", { x, y, width: acw, height: rowH, rx: 2, fill: C.bg2 }, svg);
        const fill = V.svg("rect", { x, y, width: 0, height: rowH, rx: 2, fill: C.gdn, opacity: 0.6 }, svg);
        const num = V.text(svg, x + acw - 4, y + rowH - 2, "", { class: "mono", "font-size": afs, "text-anchor": "end", style: `fill:${C.fg1}` });
        const ol = V.svg("rect", { x: x - 0.75, y: y - 0.75, width: acw + 1.5, height: rowH + 1.5, rx: 2.5, fill: "none", stroke: "none" }, svg);
        V.hover(V.svg("rect", { x, y: y - 0.5, width: acw, height: rowH + 1, fill: "transparent" }, svg), () => {
          const v = scores()[u][k];
          return `<b>${name}</b> · ${[4, 6, 8][k]}-bit<br>sensitivity <span class="mono">${v.toExponential(2)}</span> (${fmtU(v)} ×10⁻⁶)<br><span class="k">mean Gauss–Newton KL per position, 4 histories · ${s.mode === "full" ? "full sweep" : "one-step sweep"}</span>`;
        });
        return { bg, fill, num, ol };
      });
      picks[u] = V.text(svg, ax1 + 10, y + rowH - 2, "", { class: "mono", "font-size": afs, "font-weight": 600 });
    });

    /* ---------------- hero-style digit field */
    V.text(svg, compact ? fx0 - 40 : 6, fieldLabY, "bits per layer at 16.5 GB", { class: "muted", "font-size": 11.5 });
    const matchLab = compact ? V.text(svg, fx0 - 40, fieldLabY + 17, "", { class: "fe-match" }) : V.text(svg, fx1, fieldLabY, "", { class: "fe-match", "text-anchor": "end" });
    const ffs = compact ? 10 : 11;
    const field = [];   // one entry per digit
    const colHl = [];
    for (let L = 0; L < 64; L++) {
      const b = Math.floor(L / colsPer), c = L % colsPer, x = fx0 + c * fcw, y0 = blockTop(b);
      const attn = L % 4 === 3;
      V.svg("rect", { x: x + 0.5, y: y0 - 2, width: fcw - 1, height: blockH + 4, fill: attn ? C.kv : C.gdn, opacity: attn ? 0.1 : 0.05 }, svg);
      colHl.push(V.svg("rect", { x: x + 0.5, y: y0 - 2, width: fcw - 1, height: blockH + 4, fill: C.hl, opacity: 0 }, svg));
      for (let band = 0; band < 2; band++) for (let r = 0; r < rowsPerBand; r++) {
        const y = y0 + band * (rowsPerBand * frh + bandGap) + r * frh + frh * 0.72;
        const el = V.text(svg, x + fcw / 2, y, rnd(), { class: "mono", "font-size": ffs, "text-anchor": "middle", style: `fill:${C.fg5};opacity:0.55` });
        field.push({ L, band, el, settled: null, due: 0 });
      }
      V.hover(V.svg("rect", { x, y: y0 - 2, width: fcw, height: blockH + 4, fill: "transparent" }, svg), () => {
        const m = s.cur;
        return `<b>Layer ${L}</b> · ${attn ? "full attention" : "linear attention (GDN)"}${m ? `<br><span class="k">mixer</span> <span class="mono">${m[L][0]}</span>-bit · <span class="k">MLP</span> <span class="mono">${m[L][1]}</span>-bit` : "<br><span class=\"k\">not settled yet</span>"}`;
      });
    }
    for (let b = 0; b < blocks; b++) {
      const y0 = blockTop(b);
      if (!compact || b === 0) {
        V.text(svg, fx0 - 8, y0 + rowsPerBand * frh * 0.6, "mixer", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        V.text(svg, fx0 - 8, y0 + rowsPerBand * frh + bandGap + rowsPerBand * frh * 0.6, "MLP", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
      }
      const ticks = compact ? [b * 32, b * 32 + 16, b * 32 + 31] : [0, 16, 32, 48, 63];
      ticks.forEach((L) => {
        const c = L % colsPer;
        V.text(svg, fx0 + (c + 0.5) * fcw, y0 + blockH + 15, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 11, "text-anchor": c === 0 ? "start" : "middle" });
      });
    }
    const inkFor = (bits) => (bits === 8 ? C.fg : bits === 6 ? C.fg3 : C.fg5);
    const setDigit = (d, bits) => { d.el.textContent = String(bits); d.el.style.fill = inkFor(bits); d.el.style.opacity = "1"; d.settled = bits; };
    const unsettle = (d) => { d.settled = null; d.el.style.fill = C.fg5; d.el.style.opacity = "0.55"; };
    let fieldRaf = 0, lastFlick = 0;
    function fieldLoop(now) {
      if (!live()) return;
      let pending = false;
      const flick = now - lastFlick > 85;
      if (flick) lastFlick = now;
      for (const d of field) {
        if (d.settled !== null) continue;
        pending = true;
        if (d.due && now >= d.due) {
          setDigit(d, d.goal);
          if (d.hl) { const h = colHl[d.L]; h.setAttribute("opacity", 0.9); anim(h, [{ opacity: 0.9 }, { opacity: 0 }], { duration: 900, fill: "none" }); setTimeout(() => h.setAttribute("opacity", 0), V.reduced() ? 0 : 900); }
        } else if (flick) d.el.textContent = rnd();
      }
      fieldRaf = pending ? requestAnimationFrame(fieldLoop) : 0;
    }
    const kickField = () => { if (!fieldRaf && !V.reduced()) fieldRaf = requestAnimationFrame(fieldLoop); };
    function flickerAll() { field.forEach((d) => { unsettle(d); d.due = 0; }); kickField(); }
    function settleField(map, onlyChanged) {     // left to right, like the hero
      const now = performance.now();
      field.forEach((d, i) => {
        const goal = map[d.L][d.band];
        if (onlyChanged && d.settled === goal) return;
        const changed = onlyChanged || (d.settled !== null && d.settled !== goal);
        if (d.settled !== null) unsettle(d);
        d.goal = goal; d.hl = changed;
        d.due = now + (onlyChanged ? 380 + (d.L % colsPer) * 9 : 120 + d.L * 13 + ((i * 37) % 7) * 18);
      });
      s.cur = map;
      if (V.reduced()) field.forEach((d) => setDigit(d, map[d.L][d.band])); else kickField();
    }

    /* ---------------- state setters */
    const matchText = () => (s.mode === "full" ? "= roll-out layout (exact match, 4/5 budgets)" : "= single-step rule (exact match, 4/4 budgets)");
    const chosenK = (u) => [4, 6, 8].indexOf(target()[Math.floor(u / 2) * 4][u % 2]);
    function setAcc(p) {
      acc.forEach((row, u) => {
        const q = p(Math.floor(u / 2));
        row.forEach((c, k) => {
          const v = scores()[u][k];
          c.fill.setAttribute("width", Math.max(0, acw * fracOf(v) * q));
          c.num.textContent = q > 0.002 ? fmtU(v * q) : "";
        });
      });
    }
    function setChoice(on) {
      acc.forEach((row, u) => {
        const ck = chosenK(u);
        row.forEach((c, k) => {
          const ch = on && k === ck;
          c.ol.setAttribute("stroke", ch ? C.fg : "none"); c.ol.setAttribute("stroke-width", ch ? 1.4 : 0);
          c.fill.setAttribute("opacity", on && !ch ? 0.28 : 0.6);
          c.num.style.opacity = on && !ch ? "0.55" : "1";
        });
        picks[u].textContent = on ? `→ ${[4, 6, 8][ck]}` : "";
        picks[u].style.fill = on ? inkFor([4, 6, 8][ck]) === C.fg5 ? C.fg3 : inkFor([4, 6, 8][ck]) : "";
      });
    }
    const showRo = (animate) => roItems.forEach((el, i) => {
      if (el.style.opacity === "1") return;
      el.style.opacity = "1";
      if (animate) anim(el, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: i * 120 });
    });
    function finalState() {
      nodes.forEach((n) => { n.lit = true; n.heat = 0; paintNode(n); });
      losses.forEach((t) => t.setAttribute("opacity", 0.9));
      setLinkMode();
      setAcc(() => 1); setChoice(true);
      field.forEach((d) => setDigit(d, target()[d.L][d.band])); s.cur = target();
      matchLab.textContent = matchText(); showRo(false);
      phase.textContent = s.mode === "full" ? "gradients flowed back through the memory" : "gradients stayed within one step";
    }

    /* ---------------- canvas particles */
    let raf = 0;
    const clear = () => ctx.clearRect(0, 0, W, H);
    function glow(x, y, r, color, a) {
      ctx.globalAlpha = a; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    function fade(k) {
      ctx.save(); ctx.globalCompositeOperation = "destination-out"; ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(0,0,0,${k})`; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    const hot = new Set();
    function bump(n) {        // a gradient passes this weight: it ticks to a new value and glows
      n.el.textContent = rnd(); n.heat = 1; paintNode(n); hot.add(n);
    }
    function coolStep() {
      for (const n of hot) { n.heat *= 0.93; if (n.heat < 0.22) { n.heat = 0; paintNode(n); hot.delete(n); } }
    }
    function forward(ok) {
      phase.textContent = "forward pass";
      const dur = 1500, colStep = dur * 0.62 / NC, rowStep = (dur * 0.38) / NG;
      return new Promise((res) => {
        const t0 = performance.now();
        const tick = (now) => {
          if (!ok()) { clear(); return res(); }
          const t = now - t0;
          fade(0.16);
          ctx.save();
          nodes.forEach((n) => {
            const tn = n.j * colStep + n.g * rowStep;
            if (t >= tn) {
              if (!n.lit) { n.lit = true; paintNode(n); }
              const age = t - tn;
              if (age < 380) glow(cx(n.j), ry(n.g), 3.2, C.ours, 0.55 * (1 - age / 380));
            }
          });
          ctx.restore();
          if (t < dur + 400) raf = requestAnimationFrame(tick); else { clear(); res(); }
        };
        raf = requestAnimationFrame(tick);
      });
    }
    function backward(ok) {
      const full = s.mode === "full";
      phase.textContent = full ? "backward: every error flows down and back through the memory" : "backward, truncated: each error stays within its own step";
      setLinkMode();
      const dur = 2900, emitUntil = 1900, wave = 150;
      const vSpeed = compact ? 150 : 230, hSpeed = compact ? 95 : 130;
      const parts = [], pipes = [];
      const flow = new Array(NG).fill(0);
      let lastWave = -wave;
      const delayG = (g) => (NG - 1 - g) / (NG - 1) * 0.35 * dur;
      return new Promise((res) => {
        const t0 = performance.now(); let prev = t0;
        losses.forEach((tri) => { tri.setAttribute("opacity", 0.9); anim(tri, [{ transform: "scale(1.8)", opacity: 0.4 }, { transform: "none", opacity: 0.9 }], { duration: 600, fill: "none" }); });
        const tick = (now) => {
          if (!ok()) { clear(); return res(); }
          const t = now - t0, dt = Math.min(0.05, (now - prev) / 1000); prev = now;
          if (t < emitUntil && t - lastWave >= wave) {
            lastWave = t;
            for (let j = 0; j < NC; j++) parts.push({ k: "down", j, x: cx(j), y: lossY + 4, nextG: NG - 1 });
          }
          fade(full ? 0.2 : 0.26);
          ctx.save();
          for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            if (p.k === "down") {
              p.y += vSpeed * dt;
              while (p.nextG >= 0 && p.y >= ry(p.nextG)) {
                const g = p.nextG;
                flow[g] += 1; bump(nodeAt(p.j, g));
                if (p.j > 0) {
                  if (full && Math.random() < 0.42) {
                    const hops = 1 + Math.floor(Math.random() * Math.min(p.j, 9));
                    parts.push({ k: "back", g, x: cx(p.j), y: ry(g), col: p.j - 1, stopCol: p.j - hops, a: 0.95, d0: cx(p.j) });
                  } else if (!full && Math.random() < 0.3) {
                    parts.push({ k: "back", g, x: cx(p.j), y: ry(g), col: p.j - 1, stopCol: p.j - 1, a: 0.85, d0: cx(p.j), short: true });
                  }
                }
                if (!compact && Math.random() < 0.16) pipes.push({ g, x: gRight + 6, y: ry(g) });
                p.nextG -= 1;
              }
              if (p.nextG < 0 && p.y > ry(0) + 4) { parts.splice(i, 1); continue; }
              glow(p.x, p.y, 1.8, C.gdn, 0.9);
            } else {
              p.x -= hSpeed * dt * (p.short ? 0.7 : 1);
              const dist = p.d0 - p.x;
              p.a = (p.short ? 0.85 : 0.95) * Math.exp(-dist / (p.short ? dx * 0.9 : dx * 4.2));
              while (p.col >= p.stopCol && p.x <= cx(p.col)) { if (p.a > 0.12) bump(nodeAt(p.col, p.g)); p.col -= 1; }
              if (p.col < p.stopCol || p.a < 0.06) { parts.splice(i, 1); continue; }
              glow(p.x, p.y + (p.short ? Math.sin(Math.PI * dist / dx) * 5 : 0), 1.7, C.gdn, p.a);
            }
          }
          if (!compact) {
            for (let i = pipes.length - 1; i >= 0; i--) {
              const q = pipes[i];
              q.x += 260 * dt;
              const split = q.x > ax0 - 26;
              const yy = split ? q.y + (q.x - (ax0 - 26)) / 26 * (i % 2 ? -5.5 : 5.5) : q.y;
              if (q.x >= ax0 - 2) { pipes.splice(i, 1); continue; }
              glow(q.x, yy, 1.4, C.gdn, 0.75);
            }
            ctx.shadowBlur = 0;
            for (let g = 0; g < NG; g++) {
              flow[g] *= 0.94;
              const a = Math.min(0.35, flow[g] * 0.05);
              if (a > 0.01) { ctx.globalAlpha = a; ctx.strokeStyle = C.gdn; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gRight + 6, ry(g)); ctx.lineTo(ax0 - 26, ry(g)); ctx.stroke(); }
            }
          }
          ctx.restore();
          coolStep();
          setAcc((g) => { const q = V.clamp((t - delayG(g)) / (dur - 500 - delayG(g)), 0, 1); return 1 - Math.pow(1 - q, 2.2); });
          if (t < dur + 300 || parts.length) raf = requestAnimationFrame(tick);
          else { setAcc(() => 1); clear(); hot.forEach((n) => { n.heat = 0; paintNode(n); }); hot.clear(); res(); }
        };
        raf = requestAnimationFrame(tick);
      });
    }
    async function knapsackAndLayout(ok, onlyChanged) {
      phase.textContent = "knapsack at 16.5 GB";
      acc.forEach((row, u) => {
        const ck = chosenK(u);
        row.forEach((c, k) => {
          const ch = k === ck;
          c.ol.setAttribute("stroke", ch ? C.fg : "none"); c.ol.setAttribute("stroke-width", ch ? 1.4 : 0);
          if (ch) anim(c.ol, [{ strokeOpacity: 0 }, { strokeOpacity: 1 }], { duration: 420, delay: u * 14 });
          else { c.fill.setAttribute("opacity", 0.28); c.num.style.opacity = "0.55"; }
        });
        const b = [4, 6, 8][ck];
        picks[u].textContent = `→ ${b}`;
        picks[u].style.fill = b === 4 ? C.fg3 : inkFor(b);
        anim(picks[u], [{ opacity: 0, transform: "translateX(-4px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: u * 14 });
      });
      await sleep(600); if (!ok()) return;
      phase.textContent = "bits settle into the layers";
      settleField(target(), onlyChanged);
      await sleep(onlyChanged ? 1200 : 64 * 13 + 520); if (!ok()) return;
      matchLab.textContent = matchText(); anim(matchLab, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
      showRo(true);
      phase.textContent = s.mode === "full" ? "gradients flowed back through the memory" : "gradients stayed within one step";
    }
    async function play(fromStart) {
      const my = (s.run = (s.run || 0) + 1), ok = () => live() && my === s.run;
      cancelAnimationFrame(raf); clear();
      [...losses, matchLab, ...picks, ...acc.flat().map((c) => c.ol)].forEach(cancel);
      setChoice(false); setAcc(() => 0); matchLab.textContent = "";
      if (fromStart) {
        nodes.forEach((n) => { n.lit = false; n.heat = 0; n.el.textContent = rnd(); paintNode(n); });
        losses.forEach((t) => t.setAttribute("opacity", 0.35));
        roItems.forEach((el) => { el.style.opacity = "0"; });
        flickerAll();
        await forward(ok); if (!ok()) return;
      }
      await backward(ok); if (!ok()) return;
      await knapsackAndLayout(ok, !fromStart && s.cur !== null && s.cur !== undefined);
      s.played = true;
    }
    function rerun() { if (V.reduced()) { finalState(); return; } play(false); }
    s.cur = null;
    if (s.played || V.reduced()) finalState();
    else { flickerAll(); V.onVisible(body, () => { if (live()) play(true); }); }
  });

  /* ================================================================ Figure 15: the layouts side by side */
  V.register("fig-maps", (body, s) => {
    const W = widthOf(body, 960), compact = W < 600;
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color;
    const rows = [
      { key: "diag_16_5", name: "Weight statistics", sub: "diagonal sensitivity" },
      { key: "single_16_5", name: "Single-step rule", sub: "clean predecessor, one step" },
      { key: "tasa_16_5", name: "Roll-outs", sub: "four-layer groups, one at a time" },
      { key: "layer_16_5", name: "TASA", sub: "per layer, backprop through time", blue: true }
    ];
    const lgW = compact ? 0 : 200, klW = compact ? 0 : 150;
    const mx0 = lgW, mw = W - lgW - klW - (compact ? 0 : 18);
    const sp = mw / 64, bh = compact ? 9 : 12;
    const rowH = compact ? 62 : 54, top = compact ? 36 : 40;
    const blockY = (r) => top + r * rowH + (compact ? 20 : 0);
    const H = top + rows.length * rowH + (compact ? 30 : 26);
    // legend (HTML)
    const lg = V.el("div", { class: "controls", style: "gap:10px 18px" }, body);
    const sw = (op, fill, lab) => V.el("span", { style: "display:inline-flex;align-items:center;gap:6px;font:12.5px var(--font-sans);color:var(--fg1)" }, lg,
      `<span style="display:inline-block;width:14px;height:10px;border-radius:2px;background:${fill};opacity:${op}"></span>${lab}`);
    sw(OP[4], "var(--fg)", "4-bit"); sw(OP[6], "var(--fg)", "6-bit"); sw(OP[8], "var(--fg)", "8-bit");
    V.el("span", { style: "font:12.5px var(--font-sans);color:var(--fg3)" }, lg, "TASA row in blue · outlined: differs from the row above");
    const svg = V.canvas(body, W, H, "Four 16.5 GB layouts, layer by layer, with their KL");
    if (!compact) {
      V.text(svg, W - klW + 4, top - 14, "KL (8 histories) · lower is better", { class: "muted", "font-size": 11 });
    } else {
      V.text(svg, W, 14, "KL (8 histories) · lower is better", { class: "muted", "font-size": 11, "text-anchor": "end" });
    }
    const klMax = 0.015, klx = V.scale(0, klMax, 0, compact ? 0 : klW - 64);
    const revealCells = [], revealKl = [];
    rows.forEach((row, ri) => {
      const map = D.maps16[row.key], prev = ri ? D.maps16[rows[ri - 1].key] : null;
      const y = blockY(ri);
      if (compact) {
        V.text(svg, 0, y - 6, row.name, { "font-size": 12.5, "font-weight": 600 });
        V.text(svg, W, y - 6, D.maps16kl[row.key].toFixed(4), { class: "mono", "font-size": 12, "text-anchor": "end" });
      } else {
        V.text(svg, 0, y + 11, row.name, { "font-size": 13, "font-weight": 600 });
        V.text(svg, 0, y + 27, row.sub, { class: "muted", "font-size": 11.5 });
      }
      for (let L = 0; L < 64; L++) for (let b = 0; b < 2; b++) {
        const v = map[L][b], f = bitsFill(v, row.blue);
        const diff = prev && prev[L][b] !== v;
        const r = V.svg("rect", { x: mx0 + L * sp + 0.5, y: y + b * (bh + 2), width: sp - 1, height: bh, rx: 1.5, fill: f.fill, "fill-opacity": f.op,
          stroke: diff ? C.fg1 : "none", "stroke-width": diff ? 0.9 : 0, "stroke-opacity": 0.75 }, svg);
        revealCells.push({ el: r, ri, L });
        V.hover(r, `<b>${row.name}</b><br>Layer ${L} · ${b ? "MLP" : "mixer"} · <span class="mono">${v}</span>-bit${diff ? `<br><span class="k">differs from ${rows[ri - 1].name} (${prev[L][b]}-bit)</span>` : ""}`);
      }
      if (!compact) {
        const kl = D.maps16kl[row.key], bx = W - klW + 4;
        const bar = V.hbar(svg, bx, y + 5, klx(kl), 12, row.blue ? C.ours : C.base, 3);
        const t = V.text(svg, bx + klx(kl) + 6, y + 15.5, kl.toFixed(4), { class: "mono", "font-size": 12 });
        revealKl.push(bar, t);
        V.hover(V.svg("rect", { x: bx - 4, y, width: klW, height: 26, fill: "transparent" }, svg),
          `<b>${row.name}</b><br>KL over 8 long histories <span class="mono">${kl.toFixed(6)}</span><br><span class="k">16.5 GB budget, lower is better</span>`);
      }
    });
    const axY = blockY(rows.length - 1) + 2 * bh + 20;
    [0, 16, 32, 48, 63].forEach((L) => V.text(svg, L === 0 ? mx0 : mx0 + (L + 0.5) * sp, axY, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 11, "text-anchor": L === 0 ? "start" : "middle" }));

    function reveal() {
      revealCells.forEach((c) => anim(c.el, [{ opacity: 0, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: c.ri * 160 + c.L * 9 }));
      revealKl.forEach((e, i) => {
        e.style.transformBox = "fill-box"; e.style.transformOrigin = "left center";
        anim(e, i % 2 === 0 ? [{ transform: "scaleX(0)" }, { transform: "none" }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 500 + Math.floor(i / 2) * 160 });
      });
      s.played = true;
    }
    if (!s.played && !V.reduced()) {
      revealCells.forEach((c) => { c.el.style.opacity = "0"; });
      revealKl.forEach((e) => { e.style.opacity = "0"; });
      V.onVisible(body, () => {
        if (!live()) return;
        revealCells.forEach((c) => { c.el.style.opacity = ""; });
        revealKl.forEach((e) => { e.style.opacity = ""; });
        reveal();
      });
    }
  });
})();
