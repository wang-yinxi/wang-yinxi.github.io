/* Teacher forcing vs free running (fig-tf), roll-outs one candidate at a time (fig-tasa), one backward sweep that scores
   every candidate (fig-bptt), TASA step by step (fig-tasa-steps), the layouts side by side (fig-maps), and TASA on its own
   (fig-tasa-iso). Numbers come from window.D or from source-commented constants; anything drawn for intuition only is
   labeled schematic. */
(function () {
  const V = window.V, D = window.D;
  if (!V || !D) return;

  const css = `
  #fig-tf .fe-note, #fig-tasa .fe-note, #fig-bptt .fe-note, #fig-maps .fe-note, #fig-tasa-iso .fe-note, #fig-tasa-steps .fe-note { font: 12.5px/1.6 var(--font-sans); color: var(--fg3); }
  #fig-tf, #fig-tasa, #fig-bptt, #fig-maps, #fig-tasa-iso, #fig-tasa-steps { clear: right; }
  #fig-tasa-iso .fe-count { font-family: var(--font-mono); font-size: 19px; color: var(--fg); letter-spacing: -.02em; }
  #fig-tasa-iso .fig-body > svg { margin-top: 12px; }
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

  /* ================================================================ fig-tasa-iso: TASA on its own */
  // Sources (SpecPilot harness, rounds/01):
  //  - Top strip: D.progress (first and last step) and D.headline; paper/claims.md, "Flagship vs. BF16 production
  //    (1 session/GPU, 16 held-out requests): 3.2182x [2.8018, 3.6699], 181.65 vs. 51.38 tok/s".
  //  - Left: report.md, section A, "Does the allocation transfer to other tasks at the same byte count?", the 18.764 GB
  //    rows of the table (four motivating = extreme histories, four prospective = unseen, all eight) and the eight-task
  //    ratio intervals in the paragraph under it; gates from "Does future state error tell us where to spend extra
  //    bits?" (KL <= .0085 and >= 1,492 of 1,536 matching top choices, on the four extreme histories).
  //  - Right: tasa-gradient/README.md, section 3 (same maps at 4 of 5 budgets), 4 (per-layer units), 6 (cost).
  const ISO = {
    speed: { prodName: "Production, unquantized", prodSub: "BF16 weights, vLLM + MTP", oursName: "Ours, TASA-quantized", max: 200 },
    gates: { kl: 0.0085, agree: 1492, of: 1536 },
    alloc: [
      { name: "TASA", inline: "= roll-out layout", sub: "backprop through time", kl8: 0.006439, w8: 3003, ratioText: "1.00×", ciText: "reference",
        ext: [0.007241, 1499], pro: [0.005637, 1504], auto: true, note: "at this budget the derivative returns the roll-outs' exact layout" },
      { name: "Single-step rule", sub: "clean predecessor, one step", kl8: 0.006253, w8: 2991, ratioText: "0.97×", ciText: "[0.915, 1.032]",
        ratioTip: "0.971× [0.915, 1.032]", ext: [0.007273, 1489], pro: [0.005234, 1502], auto: true },
      { name: "Weight statistics", sub: "diagonal sensitivity", kl8: 0.010625, w8: 2970, ratioText: "1.65×", ciText: "[1.46, 1.88]",
        ratioTip: "1.650× [1.459, 1.884]", ext: [0.012402, 1479], pro: [0.008848, 1491], auto: true },
      { name: "State readout", sub: "incoming recurrent state", kl8: 0.011419, w8: 2962, ratioText: "1.77×", ciText: "[1.61, 2.00]",
        ratioTip: "1.773× [1.606, 2.001]", ext: [0.013048, 1477], pro: [0.009790, 1485], auto: true },
      { name: "Hand-tuned layout", sub: "deployed · not automatic", kl8: 0.006602, w8: 2993, ratioText: "1.03×", ciText: "",
        ratioTip: "1.025×", ext: [0.007219, 1497], pro: [0.005984, 1496], auto: false, note: "chosen by hand, not produced by an allocator" }
    ],
    cost: { rollouts: 119.43, tasa: 39.9, same: "4 of 5" },
    refine: [   // roll-outs (four-layer groups) vs TASA per layer, at the roll-outs' exact bytes and W6 count
      { gb: "16.5", all: [0.011139, 0.010248], wins: [2964, 2970], ci: [1.020, 1.154], ratio: 1.087, unseen: [0.009776, 0.008527], uR: "1.146 [1.090, 1.187]" },
      { gb: "17.2", all: [0.009321, 0.008425], wins: [2976, 2984], ci: [1.068, 1.155], ratio: 1.106, unseen: [0.008148, 0.007049], uR: "1.156 [1.112, 1.233]" },
      { gb: "18.76", all: [0.006439, 0.006426], wins: [3003, 2996], ci: [0.951, 1.053], ratio: 1.002, unseen: [0.005637, 0.005875], uR: "0.960 [0.885, 1.003]" }
    ]
  };

  V.register("fig-tasa-iso", (body, s) => {
    const W = widthOf(body, 960), narrow = W < 600, stack = W < 940, topNarrow = W < 760;
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color, A = ISO.alloc, G = ISO.gates;
    const prod = D.progress[0], ours = D.progress[D.progress.length - 1], HL = D.headline;
    const seen = (s.seen = s.seen || {});
    const sections = [];
    const ctr = V.controls(body);
    replayBtn(ctr, () => { if (live()) sections.forEach((sec) => sec.run()); });

    function makeSection(keys, h, label) {
      const sec = { keys, svg: V.canvas(body, W, h, label), marks: [], steps: [], token: 0 };
      sec.run = () => {
        const my = ++sec.token, ok = () => live() && my === sec.token;
        sec.marks.forEach((m) => { cancel(m); m.style.opacity = ""; });
        sec.steps.forEach((f) => f(ok));
        keys.forEach((k) => { seen[k] = true; });
      };
      sections.push(sec);
      return sec;
    }
    const mk = (sec, el) => { sec.marks.push(el); return el; };
    const fb = (el, origin) => { el.style.transformBox = "fill-box"; el.style.transformOrigin = origin || "left center"; return el; };
    const fadeIn = (el, delay, duration = 500) => anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration, delay });
    const pop = (el, delay) => anim(fb(el, "center"), [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: 380, delay });
    function count(ok, el, from, to, fmt, ms, delay, linear, onStep) {
      const set = (v, end) => { el.textContent = fmt(v); if (onStep) onStep(v, end); };
      if (V.reduced()) { set(to, true); return; }
      set(from, false);
      const t0 = performance.now() + delay;
      const tick = (now) => {
        if (!ok()) return;
        const t = V.clamp((now - t0) / ms, 0, 1), e = linear ? t : 1 - Math.pow(1 - t, 3);
        set(from + (to - from) * e, t >= 1);
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    // a bar that grows from its left end with its value label riding on the end
    const ride = (bar, label, x0, pxPer, to, gap) => (v, end) => {
      fb(bar).style.transform = end ? "" : `scaleX(${Math.max(0, v / to)})`;
      label.setAttribute("x", x0 + v * pxPer + gap);
    };
    const hit = (g, x, y, w, h, tip) => V.hover(V.svg("rect", { x, y, width: w, height: h, fill: "transparent" }, g), tip);
    const tok = (v) => `${v.toFixed(1)} tok/s`;
    const kl6 = (v) => v.toFixed(6);

    /* ---------------- top strip: end to end */
    {
      const h = topNarrow ? 206 : 132;
      const sec = makeSection(["top"], h, `End-to-end single-stream speed: production ${tok(prod.tok)}, ours ${tok(ours.tok)}; ${HL.gain.toFixed(2)} times faster, 95% interval ${HL.ci[0].toFixed(2)} to ${HL.ci[1].toFixed(2)}`);
      const g = sec.svg;
      V.text(g, 0, 14, "End-to-end single-stream speed", { "font-size": 13.5, "font-weight": 600 });
      V.text(g, 0, 31, topNarrow ? "held-out requests, in pairs, GPUs swapped" : "tokens per second · held-out requests, measured in pairs with GPUs swapped", { class: "muted", "font-size": 11.5 });
      const rows = [
        { name: ISO.speed.prodName, sub: ISO.speed.prodSub, v: prod.tok, fill: C.base },
        { name: ISO.speed.oursName, sub: "", v: ours.tok, fill: C.ours }
      ];
      const bx = topNarrow ? 0 : 206, bigW = topNarrow ? 0 : 272;
      const bw = topNarrow ? W - 84 : W - bx - bigW - 96;
      const els = rows.map((r, i) => {
        const top = topNarrow ? 44 + i * 58 : 46 + i * 40;
        V.text(g, 0, top + 12, r.name, { "font-size": 12.5, "font-weight": 600 });
        if (r.sub) V.text(g, 0, top + 27, r.sub, { class: "muted", "font-size": 11 });
        const by = topNarrow ? top + (r.sub ? 33 : 19) : top + 1, bh = topNarrow ? 12 : 16, w = r.v / ISO.speed.max * bw;
        const bar = mk(sec, V.hbar(g, bx, by, w, bh, r.fill, 3));
        const val = mk(sec, V.text(g, bx + w + 7, by + bh - (topNarrow ? 1.5 : 3.5), tok(r.v), { class: "mono", "font-size": 12 }));
        hit(g, 0, top - 2, bx + w + 80, topNarrow ? (r.sub ? 48 : 34) : 34,
          `<b>${r.name}</b>${r.sub ? ` · ${r.sub}` : ""}<br><span class="mono">${r.v.toFixed(2)}</span> tokens/s, one stream<br><span class="k">held-out requests, measured in pairs with GPUs swapped</span>`);
        return { bar, val, v: r.v, px: bw / ISO.speed.max };
      });
      const bigX = topNarrow ? 0 : W - bigW, bigY = topNarrow ? 190 : 92, fsz = topNarrow ? 34 : 40, lx = bigX + (topNarrow ? 110 : 128);
      const big = mk(sec, V.text(g, bigX, bigY, `${HL.gain.toFixed(2)}×`, { class: "mono", "font-size": fsz, "letter-spacing": "-.02em", style: `fill:${C.ours}` }));
      const bigLab = mk(sec, V.text(g, lx, bigY - (topNarrow ? 16 : 20), "faster end to end", { "font-size": 13.5, "font-weight": 600 }));
      const bigCi = mk(sec, V.text(g, lx, bigY - (topNarrow ? 0 : 3), `95% interval ${HL.ci[0].toFixed(2)}–${HL.ci[1].toFixed(2)}`, { class: "muted", "font-size": 11.5 }));
      hit(g, bigX, bigY - fsz, topNarrow ? W : bigW, fsz + 8,
        `<b>${ours.gain.toFixed(4)}× faster end to end</b><br>95% interval ${HL.ci[0].toFixed(2)}–${HL.ci[1].toFixed(2)}<br><span class="k">paired gain over held-out requests, one stream, against production with GPUs swapped</span>`);
      V.svg("line", { x1: 0, x2: W, y1: h - 1, y2: h - 1, stroke: C.rule, "stroke-width": 1 }, g);
      sec.steps.push((ok) => {
        els.forEach((e, i) => {
          fadeIn(e.val, 120 + i * 140, 300);
          count(ok, e.val, 0, e.v, tok, 1100, 120 + i * 140, false, ride(e.bar, e.val, bx, e.px, e.v, 7));
        });
        fadeIn(big, 1050, 500);
        count(ok, big, 1, HL.gain, (v) => `${v.toFixed(2)}×`, 900, 1050);
        fadeIn(bigLab, 1350); fadeIn(bigCi, 1600);
      });
    }

    /* ---------------- left: same bytes, different allocators */
    const L = narrow
      ? { w: W, head: 84, rowH: 64, sep: 14, nameX: 6, bx0: 6, bmax: W - 76 }
      : { w: 610, head: 94, rowH: 40, sep: 16, nameX: 10, bx0: 188, bmax: 118, ratioX: 368, gA: 488, gB: 570 };
    const rowTop = (i) => L.head + i * L.rowH + (i === 4 ? L.sep : 0);
    const leftBottom = rowTop(4) + L.rowH, leftH = leftBottom + 22;
    const sxL = (v) => v / 0.012 * L.bmax;
    const RX = 646, RH = 292, rw = stack ? Math.min(W, 560) : W - RX;
    const panels = stack ? null : makeSection(["left", "right"], Math.max(leftH, RH) + 6, "Same 18.76 GB, different allocators; and TASA against the roll-outs it replaces");
    const left = panels || makeSection(["left"], leftH, "Same 18.76 GB, different allocators: mean KL over eight long histories and the two long-history gates");
    {
      const sec = left, g = V.svg("g", {}, sec.svg);
      V.text(g, 0, 14, "Same 18.76 GB, different allocators", { "font-size": 13.5, "font-weight": 600 });
      if (narrow) {
        V.text(g, 0, 30, "mean KL over eight real long histories · lower is better", { class: "muted", "font-size": 11 });
        V.text(g, 0, 51, "Gates, on the 4 extreme histories:", { "font-size": 11, "font-weight": 600, style: `fill:${C.fg1}` });
        V.text(g, 0, 66, "A  KL ≤ 0.0085 · B  ≥ 1,492 of 1,536 top tokens match", { class: "muted", "font-size": 10.5 });
      } else {
        V.text(g, 0, 31, "mean full-vocabulary KL over eight real long histories · lower is better", { class: "muted", "font-size": 11.5 });
        V.text(g, (L.gA + L.gB) / 2, 48, "on the 4 extreme histories", { class: "muted", "font-size": 10.5, "text-anchor": "middle" });
        [["Gate A", "KL ≤ 0.0085", L.gA, "<b>Gate A</b><br>KL ≤ 0.0085 on the four extreme long histories (1,536 positions)"],
         ["Gate B", "≥ 1,492 match", L.gB, "<b>Gate B</b><br>at least 1,492 of 1,536 top tokens matching the original model, on the same four histories"]].forEach(([a, b, x, tip]) => {
          V.text(g, x, 65, a, { "font-size": 11, "font-weight": 600, "text-anchor": "middle", style: `fill:${C.fg1}` });
          V.text(g, x, 79, b, { class: "muted", "font-size": 10.5, "text-anchor": "middle" });
          hit(g, x - 36, 54, 72, 30, tip);
        });
        V.text(g, L.bx0, 79, "mean KL", { class: "muted", "font-size": 10.5 });
        V.text(g, L.ratioX, 79, "÷ TASA", { class: "muted", "font-size": 10.5 });
      }
      const sepY = rowTop(4) - L.sep / 2 - 5;
      V.svg("line", { x1: 0, x2: L.w, y1: sepY, y2: sepY, stroke: C.rule, "stroke-dasharray": "3 3" }, g);
      const rowsEls = [];
      A.forEach((a, i) => {
        const t = rowTop(i), tasa = i === 0, hand = !a.auto;
        const passA = a.ext[0] <= G.kl, passB = a.ext[1] >= G.agree;
        const band = tasa ? mk(sec, V.svg("rect", { x: 0, y: t - 6, width: L.w, height: L.rowH - 2, rx: 6, fill: C.ours, "fill-opacity": 0.08 }, g)) : null;
        const nm = V.text(g, L.nameX, t + 12, a.name, { "font-size": 13, "font-weight": 600 });
        if (a.inline) { const ts = V.svg("tspan", { class: "muted", "font-size": 11, "font-weight": 400, dx: 6 }, nm); ts.textContent = a.inline; }
        const by = narrow ? t + 19 : t + 2, bh = narrow ? 11 : 13, w = sxL(a.kl8);
        const bar = mk(sec, V.hbar(g, L.bx0, by, w, bh, tasa ? C.ours : C.base, 3,
          hand ? { "fill-opacity": 0.3, stroke: C.fg3, "stroke-width": 1, "stroke-dasharray": "3 2" } : {}));
        const val = mk(sec, V.text(g, L.bx0 + w + 6, by + bh - 2, kl6(a.kl8), { class: "mono", "font-size": 11.5 }));
        const ratioEls = [];
        if (narrow) {
          V.text(g, L.w - 6, t + 49, a.sub, { class: "muted", "font-size": 11, "text-anchor": "end" });
          const rt = V.text(g, L.w - 6, t + 12, a.ratioText, { class: "mono", "font-size": 11.5, "text-anchor": "end" });
          if (a.ciText) { const ts = V.svg("tspan", { class: tasa ? "muted" : "", "font-size": 10.5, dx: 5, style: `fill:${C.fg3}` }, rt); ts.textContent = a.ciText; }
          ratioEls.push(mk(sec, rt));
        } else {
          V.text(g, L.nameX, t + 27, a.sub, { class: "muted", "font-size": 11 });
          ratioEls.push(mk(sec, V.text(g, L.ratioX, t + 13, a.ratioText, { class: "mono", "font-size": 12.5 })));
          if (a.ciText) ratioEls.push(mk(sec, V.text(g, L.ratioX, t + 27, a.ciText, { class: tasa ? "muted" : "mono", "font-size": 10.5, style: `fill:${C.fg3}` })));
        }
        const rowTip = `<b>${a.name}</b> · ${a.sub}<br>mean KL, 8 long histories <span class="mono">${kl6(a.kl8)}</span> · ${V.int(a.w8)} of 3,072 top tokens match<br>` +
          (tasa ? "the reference for the ratios" : `÷ TASA <span class="mono">${a.ratioTip}</span>${a.ciText ? " (95% interval)" : ""}`) +
          `<br><span class="k">4 extreme histories ${kl6(a.ext[0])} · 4 unseen ${kl6(a.pro[0])}</span>${a.note ? `<br><span class="k">${a.note}</span>` : ""}`;
        hit(g, 0, t - 6, narrow ? L.w : L.gA - 38, L.rowH - 2, rowTip);
        const badge = (x, y, bw, pass, txt, tip) => {
          const b = V.svg("g", {}, g);
          const col = pass ? C.good : C.bad;
          V.svg("rect", { x, y, width: bw, height: 18, rx: 9, fill: col, "fill-opacity": 0.14 }, b);
          V.text(b, x + bw / 2, y + 12.6, txt, { class: "mono", "font-size": 10.5, "text-anchor": "middle", style: `fill:${col}` });
          V.hover(b, tip);
          return mk(sec, b);
        };
        const mark = (p) => (p ? "✓" : "✗");
        const tipA = `<b>Gate A · ${a.name}</b><br>KL on the four extreme long histories <span class="mono">${kl6(a.ext[0])}</span><br>needs ≤ 0.0085 → ${passA ? "passes" : "misses"}`;
        const tipB = `<b>Gate B · ${a.name}</b><br>top tokens matching <span class="mono">${V.int(a.ext[1])}</span> of 1,536<br>needs ≥ 1,492 → ${passB ? "passes" : `misses by ${G.agree - a.ext[1]}`}`;
        const klA = a.ext[0].toFixed(5), nB = V.int(a.ext[1]);
        const bA = narrow ? badge(6, t + 36, 80, passA, `A ${mark(passA)} ${klA}`, tipA) : badge(L.gA - 33, t + 1, 66, passA, `${mark(passA)} ${klA}`, tipA);
        const bB = narrow ? badge(92, t + 36, 80, passB, `B ${mark(passB)} ${nB}`, tipB) : badge(L.gB - 33, t + 1, 66, passB, `${mark(passB)} ${nB}`, tipB);
        const short = !passB && G.agree - a.ext[1] <= 5 && !narrow
          ? mk(sec, V.text(g, L.gB, t + 31, `${G.agree - a.ext[1]} short`, { "font-size": 10.5, "text-anchor": "middle", style: `fill:${C.bad}` })) : null;
        rowsEls.push({ band, bar, val, ratioEls, bA, bB, short, v: a.kl8 });
      });
      let ref = null;
      if (!narrow) {
        const x = L.bx0 + sxL(A[0].kl8);
        ref = mk(sec, V.svg("line", { x1: x, x2: x, y1: L.head - 8, y2: leftBottom - 4, stroke: C.ours, "stroke-width": 1, "stroke-dasharray": "2 3", "stroke-opacity": 0.6 }, g));
        hit(g, x - 3, L.head - 8, 6, leftBottom - L.head + 4, `<b>TASA's mean KL</b> <span class="mono">${kl6(A[0].kl8)}</span><br><span class="k">the dashed line, for comparing the other bars</span>`);
      }
      [0, 0.004, 0.008, 0.012].forEach((v) => V.text(g, L.bx0 + sxL(v), leftBottom + 10, v === 0 ? "0" : v.toFixed(3), { class: "faint", "font-size": 10.5, "text-anchor": v === 0 ? "start" : "middle" }));
      sec.steps.push((ok) => {
        rowsEls.forEach((e, i) => {
          const d = 100 + i * 110;
          fadeIn(e.val, d, 300); count(ok, e.val, 0, e.v, kl6, 650, d, false, ride(e.bar, e.val, L.bx0, L.bmax / 0.012, e.v, 6));
          e.ratioEls.forEach((r) => fadeIn(r, 600 + i * 110, 450));
          pop(e.bA, 1100 + i * 90);
          pop(e.bB, 1550 + i * 90);
          if (e.short) fadeIn(e.short, 2050, 400);
          if (e.band) fadeIn(e.band, 2150, 700);
        });
        if (ref) fadeIn(ref, 800, 500);
      });
    }
    /* readouts under the left panel */
    const ro = V.el("div", { class: "controls", style: "margin-top:4px;gap:6px 28px" }, body);
    const roEls = [
      [`<span class="fe-count" style="color:var(--c-ours)">TASA</span>`, "is the only automatic allocator that clears both gates; the hand-tuned layout clears them too, but was chosen by hand"],
      [`<span class="fe-count">0.97×</span>`, "the single-step rule's mean error relative to TASA's (interval 0.915–1.032): about the same, but 3 matching tokens short of gate B"]
    ].map(([big, small]) => mk(left, V.el("span", { style: "display:inline-flex;align-items:baseline;gap:9px;max-width:100%" }, ro, `${big}<span class="fe-note">${small}</span>`)));
    left.steps.push(() => { roEls.forEach((el, i) => fadeIn(el, 2300 + i * 150, 600)); });

    /* ---------------- right: TASA vs roll-outs */
    const right = panels || makeSection(["right"], RH, "TASA against the roll-outs: GPU-minutes to obtain a layout, and the error once allocation is refined to single layers");
    {
      const sec = right, g = V.svg("g", { transform: `translate(${stack ? 0 : RX},0)` }, sec.svg);
      const base = stack ? 0 : 500;
      V.text(g, 0, 14, "TASA vs roll-outs", { "font-size": 13.5, "font-weight": 600 });
      V.text(g, 0, 36, "GPU-minutes to obtain a layout", { "font-size": 12, "font-weight": 600, style: `fill:${C.fg1}` });
      const cx0 = 72, cw = rw - cx0 - 46, csx = (v) => v / 120 * cw;
      const race = [
        { name: "Roll-outs", v: ISO.cost.rollouts, fill: C.base,
          tip: `<b>Roll-outs</b><br><span class="mono">${ISO.cost.rollouts.toFixed(2)}</span> GPU-minutes to obtain a layout<br><span class="k">96 candidates (32 four-layer units × 3 precisions), each rolled out on its own over four calibration histories</span>` },
        { name: "TASA", v: ISO.cost.tasa, fill: C.ours,
          tip: `<b>TASA</b><br><span class="mono">${ISO.cost.tasa.toFixed(1)}</span> GPU-minutes to obtain a layout<br><span class="k">a forward pass and random-probe backward sweeps on the same four histories score every layer at every precision; same layout as the roll-outs at ${ISO.cost.same} budgets</span>` }
      ].map((r, i) => {
        const y = 46 + i * 22;
        V.text(g, 0, y + 10.5, r.name, { "font-size": 12 });
        const bar = mk(sec, V.hbar(g, cx0, y, csx(r.v), 13, r.fill, 3));
        const val = mk(sec, V.text(g, cx0 + csx(r.v) + 6, y + 11, r.v.toFixed(1), { class: "mono", "font-size": 11.5 }));
        hit(g, 0, y - 4, rw, 21, r.tip);
        return { bar, val, v: r.v };
      });
      const ratio = ISO.cost.rollouts / ISO.cost.tasa;
      const ch = mk(sec, V.text(g, 0, 112, ""));
      const t1 = V.svg("tspan", { class: "mono", "font-size": 20, style: `fill:${C.ours}` }, ch); t1.textContent = `${ratio.toFixed(1)}×`;
      const t2 = V.svg("tspan", { "font-size": 13, "font-weight": 600, dx: 7 }, ch); t2.textContent = "cheaper";
      const t3 = V.svg("tspan", { class: "muted", "font-size": 11.5, dx: 8 }, ch); t3.textContent = `· same layout at ${ISO.cost.same} budgets`;
      hit(g, 0, 92, rw, 26, `<b>${ISO.cost.rollouts.toFixed(2)} ÷ ${ISO.cost.tasa.toFixed(1)} = ${ratio.toFixed(2)}×</b><br><span class="k">GPU-minutes on the same four calibration histories</span>`);

      V.text(g, 0, 150, "Error once refined to single layers", { "font-size": 12, "font-weight": 600, style: `fill:${C.fg1}` });
      V.svg("circle", { cx: 4, cy: 164, r: 4, fill: C.base }, g);
      V.text(g, 13, 168, "roll-outs, four-layer groups", { class: "muted", "font-size": 11 });
      V.svg("circle", { cx: 184, cy: 164, r: 4, fill: C.ours }, g);
      V.text(g, 193, 168, "TASA, per layer", { class: "muted", "font-size": 11 });
      const dx0 = 66, dx1 = rw - 50, dsx = V.scale(0.0058, 0.0116, dx0, dx1);
      [0.006, 0.008, 0.010].forEach((v) => {
        V.svg("line", { x1: dsx(v), x2: dsx(v), y1: 180, y2: 256, stroke: C.rule, "stroke-width": 1 }, g);
        V.text(g, dsx(v), 270, v.toFixed(3), { class: "faint", "font-size": 10.5, "text-anchor": "middle" });
      });
      V.text(g, 0, 288, "mean KL, eight long histories · lower is better", { class: "muted", "font-size": 10.5 });
      const pctTxt = (a, b) => { const p = Math.round((b / a - 1) * 100); return `${p < 0 ? "−" : "+"}${Math.abs(p)}%`; };
      const dumb = ISO.refine.map((r, i) => {
        const y = 192 + i * 26, xa = dsx(r.all[0]), xb = dsx(r.all[1]), tie = r.ci[0] <= 1;
        V.text(g, 0, y + 4, `${r.gb} GB`, { "font-size": 12 });
        const line = Math.abs(xa - xb) > 3 ? mk(sec, V.svg("path", { d: `M ${xa} ${y} H ${xb}`, stroke: C.ours, "stroke-width": 2, "stroke-opacity": 0.45, fill: "none", pathLength: 1, "stroke-dasharray": 1 }, g)) : null;
        const near = Math.abs(xa - xb) < 7;   // a tie: draw the roll-outs dot as a ring around TASA's
        const ga = mk(sec, V.svg("circle", near ? { cx: xa, cy: y, r: 7, fill: "none", stroke: C.base, "stroke-width": 1.6 } : { cx: xa, cy: y, r: 4.5, fill: C.base }, g));
        const gb = mk(sec, V.svg("circle", { cx: xb, cy: y, r: 4.5, fill: C.ours, stroke: C.bg, "stroke-width": 1 }, g));
        const lab = mk(sec, V.text(g, rw, y + 4, tie ? "tie" : pctTxt(r.all[0], r.all[1]), { "font-size": 12.5, "font-weight": tie ? 400 : 600, "text-anchor": "end", style: `fill:${tie ? C.fg3 : C.ours}` }));
        hit(g, 0, y - 12, rw, 24,
          `<b>${r.gb} GB${r.gb === "18.76" ? " (the deployed budget)" : ""}</b><br>8 histories: roll-outs <span class="mono">${kl6(r.all[0])}</span> → TASA per layer <span class="mono">${kl6(r.all[1])}</span> (${tie ? "tie" : pctTxt(r.all[0], r.all[1])})` +
          `<br>roll-outs ÷ TASA <span class="mono">${r.ratio.toFixed(3)}</span> [${r.ci[0].toFixed(3)}, ${r.ci[1].toFixed(3)}]<br>top tokens matching ${V.int(r.wins[0])} → ${V.int(r.wins[1])} of 3,072` +
          `<br><span class="k">4 unseen tasks: ${kl6(r.unseen[0])} → ${kl6(r.unseen[1])} (${pctTxt(r.unseen[0], r.unseen[1])}), ratio ${r.uR}</span>`);
        return { line, ga, gb, lab, shift: xa - xb };
      });
      sec.steps.push((ok) => {
        const msPer = 2200 / ISO.cost.rollouts;
        race.forEach((e) => {
          fadeIn(e.val, base, 200);
          count(ok, e.val, 0, e.v, (v) => v.toFixed(1), e.v * msPer, base, true, ride(e.bar, e.val, cx0, cw / 120, e.v, 6));
        });
        fadeIn(ch, base + 2300, 600);
        dumb.forEach((e, i) => {
          const d = base + 2500 + i * 200;
          fadeIn(e.ga, d, 300);
          if (e.line) anim(e.line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 650, delay: d + 250 });
          anim(e.gb, [{ opacity: 0, transform: `translateX(${e.shift}px)` }, { opacity: 1, transform: "none" }], { duration: 650, delay: d + 250 });
          fadeIn(e.lab, d + 900, 400);
        });
      });
    }

    sections.forEach((sec) => {
      if (V.reduced() || sec.keys.every((k) => seen[k])) return;   // already seen: draw the final state
      sec.marks.forEach((m) => { m.style.opacity = "0"; });
      V.onVisible(sec.svg, () => { if (live()) sec.run(); });
    });
  });

  /* ================================================================ fig-tasa-steps: TASA, step by step */
  // Sources (SpecPilot harness, rounds/01):
  //  - price: bytes of one unit at 4 / 6 / 8 bits, body_cost.py PRICES (evidence/m01-trajectory-accumulated-sensitivity/
  //    allocator), i.e. the native packed fields of the unit's two weight matrices; the shapes are those in
  //    evidence/depth-asymmetric-body-timing-and-boundary/B3-live-tensors.json.gz. fixed: bytes not allocated (output head
  //    754,657,280 + GDN scalars 47,185,920), body_cost.py FIXED.
  //  - prompts: prompt tokens of the four calibration histories (tasa-gradient/README.md section 1; run1/sketch/fit-*.json).
  //  - S: per-layer sensitivities, 128 units x [4, 6, 8] bits, four-history mean Gauss-Newton KL in nats per position, order
  //    L00.mixer, L00.mlp, L01.mixer, ... Computed on CPU with tg/analyze.py sketch_scores(partition="layer") from the saved
  //    reverse-mode sketches (run1/sketch/fit-*.npz). The score file this produces has the sha256 recorded in
  //    maps/TG-sketch-layer-*.json (f6b0081c...), and the study's matched knapsack on it returns those maps exactly.
  //    Rounded here to four significant digits.
  //  - maps / packed: tasa-gradient/maps/TG-sketch-layer-{16.5,17.2,18.764-B2}.json, bits per unit in the order above and
  //    packed_narrow_bytes (the knapsack was matched to the roll-out layout's exact bytes and number of 6-bit units).
  const TS = {
    price: { gdn: [66772992, 97320960, 122552320], attention: [60710912, 88473600, 111411200], mlp: [154763264, 225607680, 284098560] },
    shapes: { gdn: "in_proj_qkvz 16,384 × 5,120 + out_proj 5,120 × 6,144", attention: "qkv_proj 14,336 × 5,120 + o_proj 5,120 × 6,144",
      mlp: "gate_up_proj 34,816 × 5,120 + down_proj 5,120 × 17,408" },
    fixed: 801843200,
    prompts: [81017, 98313, 84518, 79549],
    S: "1.193e-05,7.001e-06,1.665e-06,2.513e-06,1.07e-07,7.607e-09,3.948e-06,8.018e-07,5.965e-08,2.899e-06,1.75e-07,1.528e-08,7.902e-06,2.286e-06,2.554e-07,2.588e-06,3.09e-07,2.289e-08,3.998e-06,3.462e-06,4.602e-07,4.158e-06,2.453e-07,1.612e-08,3.868e-06,4.57e-07,4.712e-08,3.11e-06,2.354e-07,1.736e-08,4.895e-06,1.409e-06,6.516e-08,6.985e-06,5.887e-07,2.174e-08,1.476e-05,2.284e-06,1.533e-07,8.781e-06,6.371e-07,6.588e-08,6.13e-06,3.699e-06,2.093e-06,9.098e-06,3.555e-07,2.534e-08,6.954e-06,1.364e-06,8.845e-08,6.153e-06,4.022e-07,2.959e-08,1.798e-05,2.571e-06,9.963e-08,1.374e-05,4.74e-07,2.468e-08,1.064e-05,1.46e-06,1.652e-07,8.119e-06,4.788e-07,3.927e-08,2.188e-05,1.694e-05,1.143e-06,9.145e-06,4.854e-07,8.115e-08,1.271e-05,2.248e-06,1.998e-07,1.124e-05,5.442e-07,8.298e-08,1.103e-05,4.437e-06,1.899e-07,1.07e-05,6.766e-07,6.207e-08,1.138e-05,6.6e-06,2.509e-07,1.878e-05,1.758e-06,4.044e-08,1.775e-05,1.033e-05,1.26e-06,1.398e-05,3.559e-06,2.654e-07,1.556e-05,8.417e-06,4.657e-07,2.238e-05,1.412e-06,7.437e-08,1.927e-05,2.905e-06,2.871e-07,2.974e-05,1.577e-06,2.562e-07,4.021e-05,2.797e-06,2.549e-07,3.075e-05,4.103e-06,1.841e-07,4.419e-05,1.221e-05,1.039e-06,3.972e-05,1.681e-06,6.539e-07,3.257e-05,4.855e-06,2.594e-07,5.662e-05,2.929e-06,1.437e-07,5.512e-05,2.351e-06,2.134e-07,2.729e-05,2.53e-06,1.909e-07,3.062e-05,2.314e-06,1.957e-07,4.812e-05,3.357e-06,1.799e-07,0.0001718,1.04e-05,1.227e-06,3.907e-05,5.58e-06,4.04e-07,3.46e-05,7.974e-06,2.881e-07,7.064e-05,3.651e-06,5.607e-07,5.587e-05,1.125e-05,6.586e-07,4.385e-05,3.914e-06,3.342e-07,7.32e-05,9.849e-06,7.194e-07,0.000105,5.826e-06,4.267e-07,0.0003825,6.533e-05,2.52e-06,0.0001572,7.665e-06,9.684e-07,7.115e-05,1.236e-05,1.755e-06,0.000123,1.539e-05,9.676e-07,0.0003017,2.506e-05,1.306e-06,0.0001089,8.729e-06,1.148e-06,0.0001251,2.095e-05,1.314e-06,0.000141,9.565e-06,7.583e-07,0.0004931,5.429e-05,4.838e-06,0.0001362,1.29e-05,1.051e-06,0.0001357,2.482e-05,1.977e-06,0.0001537,1.307e-05,9.25e-07,0.0001182,1.69e-05,1.369e-06,0.0001297,1.448e-05,1.111e-06,0.0001456,2.551e-05,2.229e-06,0.0001282,1.694e-05,1.388e-06,0.0004658,5.682e-05,4.145e-06,0.0001696,1.35e-05,1.002e-06,7.299e-05,9.965e-06,7.413e-07,0.0001257,1.115e-05,8.811e-07,4.64e-05,7.511e-06,4.67e-07,0.0001138,9.351e-06,7.125e-07,3.584e-05,5.87e-06,3.645e-07,0.0001246,1.308e-05,8.579e-07,0.0003173,4.126e-05,2.922e-06,0.0001189,1.265e-05,7.966e-07,8.022e-05,9.025e-06,6.638e-07,0.0001464,1.33e-05,1.002e-06,8.334e-05,1.049e-05,9.214e-07,0.0001571,1.543e-05,1.063e-06,0.0001187,1.556e-05,1.172e-06,0.0001763,1.694e-05,1.409e-06,0.0006586,9.952e-05,6.387e-06,0.0001869,2.033e-05,1.44e-06,0.000147,2.238e-05,1.516e-06,0.0002217,1.907e-05,1.489e-06,0.0001277,2.248e-05,1.165e-06,0.000208,2.222e-05,1.464e-06,0.0001744,3.111e-05,2.63e-06,0.0002246,2.24e-05,1.831e-06,0.0005614,8.577e-05,5.182e-06,0.0002558,2.209e-05,1.526e-06,0.0001732,2.17e-05,1.434e-06,0.0002474,1.958e-05,1.501e-06,0.0001779,1.75e-05,1.355e-06,0.0002801,2.091e-05,1.758e-06,0.0001864,1.935e-05,1.424e-06,0.0002964,2.106e-05,2.088e-06,0.0005438,2.505e-05,1.953e-06,0.0002536,1.73e-05,1.297e-06,7.395e-05,6.517e-06,4.519e-07,0.0002047,1.797e-05,9.771e-07,6.772e-05,4.289e-06,3.54e-07,0.000164,1.493e-05,7.951e-07,4.703e-05,3.286e-06,2.155e-07,0.00015,1.181e-05,8.74e-07,0.0001294,7.144e-06,5.145e-07,0.0001535,1.005e-05,8.835e-07,4.598e-05,2.65e-06,1.687e-07,0.0001066,5.801e-06,4.709e-07,2.56e-05,1.921e-06,1.473e-07,0.0001035,4.873e-06,3.622e-07,2.757e-05,1.394e-06,1.588e-07,0.0001066,6.282e-06,4.546e-07,0.0001096,5.801e-06,4.612e-07,0.0001145,5.59e-06,6.234e-07,4.016e-05,3.328e-06,2.678e-07,9.915e-05,4.682e-06,3.755e-07,2.254e-05,1.863e-06,1.504e-07,8.642e-05,5.786e-06,3.507e-07,7.825e-05,5.549e-06,4.594e-07,0.0001474,8.814e-06,7.563e-07,0.0001236,7.435e-06,6.377e-07,0.0006157,5.795e-05,3.581e-06",
    maps: {
      "16.5": "44444444444444444444444444444464444444644444446444444484446464846464648444444484646464846464648866686866444444644444446444446468",
      "17.2": "44444444444444444444444444444464446464646464646464646484648464646464646464646464646464846666868666666666666464646464646464646468",
      "18.76": "44444444444444444444444444444444444484448484448484848486848486868686848684848484868686868686868686868686868686868444444484448686"
    },
    packed: { "16.5": 16498960384, "17.2": 17199474688, "18.76": 18763819008 },
    budget: { "16.5": 16.5e9, "17.2": 17.2e9, "18.76": 18763819008 }
  };

  V.register("fig-tasa-steps", (body, s) => {
    const W = widthOf(body, 960), compact = W < 600, narrowG = W < 860;   // narrowG: the graph stacks under the prompt
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color, BITS = [4, 6, 8];
    s.step = s.step || 1; s.budget = s.budget || "16.5";
    const Sv = TS.S.split(",").map(Number);
    const S = (L, band, k) => Sv[(L * 2 + band) * 3 + k];             // band 0 mixer, 1 MLP; k 0/1/2 = 4/6/8 bits
    const fam = (L, band) => (band === 1 ? "mlp" : L % 4 === 3 ? "attention" : "gdn");
    const famName = { gdn: "linear attention (GDN)", attention: "full attention", mlp: "MLP" };
    const price = (L, band, bits) => TS.price[fam(L, band)][BITS.indexOf(bits)];
    const bitsAt = (key, L, band) => Number(TS.maps[key][L * 2 + band]);
    const total = (fn) => { let n = TS.fixed; for (let L = 0; L < 64; L++) for (let b = 0; b < 2; b++) n += price(L, b, fn(L, b)); return n; };
    const all4 = total(() => 4), all8 = total(() => 8);
    const fmtMB = (n) => `${(n / 1e6).toFixed(1)} MB`;
    const fmtU = (v) => { const u = v * 1e6; return u >= 100 ? V.int(u) : u >= 1 ? u.toFixed(1) : u.toFixed(2); };
    const inkFor = (bits) => (bits === 8 ? C.fg : bits === 6 ? C.fg3 : C.fg5);
    const sRow = (L, band) => BITS.map((b, k) => `${fmtU(S(L, band, k))}`).join(" / ");
    const fb = (el) => { el.style.transformBox = "fill-box"; el.style.transformOrigin = "left center"; return el; };

    /* ---------------- controls, stage, description */
    const ctr = V.controls(body);
    const stepSeg = V.segmented(ctr, [["1", "1 Units"], ["2", "2 Forward"], ["3", "3 Backward"], ["4", "4 Knapsack"]], String(s.step),
      (k) => { stopAuto(); go(Number(k), true); }, "Step");
    replayBtn(ctr, () => { if (live()) autoplay(); });
    const budWrap = V.el("span", { style: `display:inline-flex;align-items:center;gap:10px;${compact ? "" : "margin-left:auto"}` }, ctr);
    V.el("span", { style: "color:var(--fg3)" }, budWrap, "Budget");
    const budSeg = V.segmented(budWrap, [["16.5", "16.5 GB"], ["17.2", "17.2 GB"], ["18.76", "18.76 GB"]], s.budget,
      (k) => { stopAuto(); setBudget(k); }, "Byte budget");
    const syncSeg = (seg, key, keys) => [...seg.querySelectorAll("button")].forEach((b, i) => b.setAttribute("aria-pressed", String(keys[i] === key)));

    const H = compact ? 590 : narrowG ? 490 : 420;
    const wrap = V.el("div", { style: `position:relative;width:${W}px;max-width:100%` }, body);
    const svg = V.canvas(wrap, W, H, "TASA in four steps: units and their bytes, a forward pass along a real trajectory, an untruncated backward sweep, and a knapsack that sets the bits");
    const cv = V.el("canvas", { style: `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none` }, wrap);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const clear = () => ctx.clearRect(0, 0, W, H);
    const glow = (x, y, r, color, a) => { ctx.globalAlpha = a; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    const fade = (k) => { ctx.save(); ctx.globalCompositeOperation = "destination-out"; ctx.shadowBlur = 0; ctx.fillStyle = `rgba(0,0,0,${k})`; ctx.fillRect(0, 0, W, H); ctx.restore(); };

    const TEXT = [
      "<b>1 · Units and candidates.</b> Every layer's mixer and its MLP are separate units: 64 layers × 2 = 128 units, holding 256 weight matrices. Each unit can be stored at 4, 6 or 8 bits, and each choice has an exact byte cost. Nothing is grouped in fours.",
      "<b>2 · Forward along a real trajectory.</b> For each of four real robot histories, the long prompt is read once in BF16 to build the 48 linear-attention memories and 16 KV caches; that part is not differentiated. Then the original model runs over the 256 fixed tokens that followed, keeping every dependency: up through the layers, and forward in time through the memory.",
      "<b>3 · Backward, untruncated.</b> A random probe of the output at every token is swept back down through the layers and back through the memory across all 256 steps. Wherever the gradient reaches a unit, it meets that unit's quantization error ΔW = Q<sub>b</sub>(W) − W at each precision. Averaged over random probes, this gives S(u, b), the expected KL to the original model per position (Gauss–Newton, nats), for all 128 units at all three precisions at once; its cost does not depend on how many candidates there are.",
      "<b>4 · Knapsack.</b> With every unit's sensitivity and bytes, choose one precision per unit so that the total sensitivity is smallest within the byte budget. Out comes a bit width for every layer's mixer and MLP. Pick a budget above."
    ];
    const desc = V.el("div", { style: "display:grid;margin-top:8px" }, body);
    const descs = TEXT.map((t) => V.el("p", { class: "fe-note", style: "grid-area:1/1;margin:0;visibility:hidden;font-size:13px;color:var(--fg1)" }, desc, t));

    const groups = [0, 1, 2, 3].map(() => V.svg("g", { style: "display:none" }, svg));
    let runTok = 0;

    /* ================= step 1: units and candidates */
    const st1 = (() => {
      const g = groups[0], marks = [];
      const cnt = V.text(g, 0, 24, "128", { class: "mono", "font-size": 22 });
      V.text(g, 48, 22, compact ? "units · 64 layers × 2 · 256 matrices" : "units = 64 layers × {mixer, MLP}, holding 256 weight matrices", { class: "muted", "font-size": 12 });
      const blocks = compact ? 2 : 1, per = 64 / blocks;
      const gx0 = compact ? 40 : 64, cw = (W - gx0) / per, rh = compact ? 15 : 22, bh = 2 * rh + 3;
      const by = (b) => (compact ? 38 + b * (bh + 26) : 40);
      const cells = [];
      for (let L = 0; L < 64; L++) {
        const b = Math.floor(L / per), c = L % per, x = gx0 + c * cw;
        for (let band = 0; band < 2; band++) {
          const f = fam(L, band), y = by(b) + band * (rh + 3);
          const r = V.svg("rect", { x: x + 0.5, y, width: cw - 1, height: rh, rx: 2, fill: f === "mlp" ? C.base : f === "attention" ? C.kv : C.gdn, "fill-opacity": f === "mlp" ? 0.4 : 0.45 }, g);
          V.hover(r, () => `<b>Layer ${L} · ${band ? "MLP" : "mixer"}</b> · ${famName[f]}<br><span class="k">${TS.shapes[f]}</span><br>4-bit <span class="mono">${fmtMB(price(L, band, 4))}</span> · 6-bit <span class="mono">${fmtMB(price(L, band, 6))}</span> · 8-bit <span class="mono">${fmtMB(price(L, band, 8))}</span>`);
          cells.push({ el: r, L });
        }
      }
      for (let b = 0; b < blocks; b++) {
        V.text(g, gx0 - 6, by(b) + rh * 0.68, "mixer", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        V.text(g, gx0 - 6, by(b) + rh + 3 + rh * 0.68, "MLP", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        (compact ? [b * 32, b * 32 + 16, b * 32 + 31] : [0, 16, 32, 48, 63]).forEach((L) => {
          const c = L % per;
          V.text(g, c === per - 1 ? gx0 + per * cw : gx0 + (c + 0.5) * cw, by(b) + bh + 14, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 10.5, "text-anchor": c === 0 ? "start" : c === per - 1 ? "end" : "middle" });
        });
      }
      // legend
      const lgY = compact ? by(1) + bh + 34 : 22;
      let lx = compact ? 0 : W;
      const items = [[C.gdn, 0.45, "linear-attention mixer"], [C.kv, 0.45, "full-attention mixer"], [C.base, 0.4, "MLP"]];
      (compact ? items : items.slice().reverse()).forEach(([col, op, lab]) => {
        const w = lab.length * 5.8 + 20;
        const x = compact ? lx : lx - w;
        V.svg("rect", { x, y: lgY - 9, width: 10, height: 10, rx: 2, fill: col, "fill-opacity": op }, g);
        V.text(g, x + 14, lgY, lab, { class: "muted", "font-size": 10.5 });
        lx = compact ? lx + w + 8 : x - 12;
      });
      // candidate precisions and their bytes
      const p0 = compact ? lgY + 30 : 140;
      V.text(g, 0, p0, "Candidates: 4, 6 or 8 bits, each with its exact bytes", { "font-size": 12, "font-weight": 600, style: `fill:${C.fg1}` });
      const fams = [["gdn", "Linear-attention mixer", 48], ["attention", "Full-attention mixer", 16], ["mlp", "MLP", 64]];
      const bx = compact ? 36 : 380, bw = compact ? W - 100 : W - 450, pxPer = bw / 300e6;
      const rowH = compact ? 88 : 62, rows = [];
      fams.forEach(([f, name, n], r) => {
        const y = p0 + 14 + r * rowH;
        const col = f === "mlp" ? C.base : f === "attention" ? C.kv : C.gdn;
        const head = [V.text(g, 0, y + 12, `${name} × ${n}`, { "font-size": 12.5, "font-weight": 600 }),
          V.text(g, 0, y + 27, TS.shapes[f], { class: "muted", "font-size": compact ? 10.5 : 11 })];
        const bars = BITS.map((bits, k) => {
          const yy = compact ? y + 36 + k * 15 : y + 2 + k * 15, v = TS.price[f][k];
          V.text(g, bx - 6, yy + 9.5, `${bits}-bit`, { class: "muted", "font-size": 10.5, "text-anchor": "end" });
          const bar = V.hbar(g, bx, yy, v * pxPer, 11, col, 2, { "fill-opacity": [0.35, 0.62, 0.9][k] });
          const val = V.text(g, bx + v * pxPer + 6, yy + 9.5, fmtMB(v), { class: "mono", "font-size": 10.5 });
          V.hover(V.svg("rect", { x: bx, y: yy - 2, width: bw, height: 15, fill: "transparent" }, g),
            `<b>${name}, ${bits}-bit</b><br><span class="mono">${V.int(v)}</span> bytes per unit<br><span class="k">${TS.shapes[f]}, packed with scales</span>`);
          return { bar, val };
        });
        rows.push({ head, bars });
      });
      // the whole model at one precision, and where the budgets sit
      const r0 = p0 + 14 + 3 * rowH + (compact ? 10 : 14);
      const ax0 = compact ? 0 : bx, ax1 = W - (compact ? 6 : 70), axX = V.scale(0, 28e9, ax0, ax1);
      const rangeEls = [];
      if (!compact) {
        rangeEls.push(V.text(g, 0, r0 + 16, "Whole model at one precision", { "font-size": 12.5, "font-weight": 600 }));
        rangeEls.push(V.text(g, 0, r0 + 31, "with 0.80 GB that is not allocated", { class: "muted", "font-size": 11 }));
      } else rangeEls.push(V.text(g, 0, r0, "Whole model, every unit at one precision", { "font-size": 12, "font-weight": 600 }));
      const ay = compact ? r0 + 30 : r0 + 18;
      rangeEls.push(V.svg("line", { x1: ax0, x2: ax1, y1: ay, y2: ay, stroke: C.rule }, g));
      const span = V.svg("rect", { x: axX(all4), y: ay - 5, width: axX(all8) - axX(all4), height: 10, rx: 3, fill: C.fg5, "fill-opacity": 0.3 }, g);
      rangeEls.push(span);
      V.hover(span, `<b>Whole model</b><br>all 4-bit <span class="mono">${(all4 / 1e9).toFixed(2)}</span> GB · all 8-bit <span class="mono">${(all8 / 1e9).toFixed(2)}</span> GB<br><span class="k">includes 0.80 GB that is not allocated: the output head and the GDN scalars</span>`);
      rangeEls.push(V.text(g, axX(all4) - 4, ay + 17, `all 4-bit ${(all4 / 1e9).toFixed(2)} GB`, { class: "muted", "font-size": 10.5, "text-anchor": "end" }));
      rangeEls.push(V.text(g, axX(all8), ay + 17, `all 8-bit ${(all8 / 1e9).toFixed(2)} GB`, { class: "muted", "font-size": 10.5, "text-anchor": "end" }));
      ["16.5", "17.2", "18.76"].forEach((k) => rangeEls.push(V.svg("line", { x1: axX(TS.budget[k]), x2: axX(TS.budget[k]), y1: ay - 9, y2: ay + 9, stroke: C.ours, "stroke-width": 1.5 }, g)));
      rangeEls.push(V.text(g, axX(17.6e9), ay - 13, "budgets 16.5 · 17.2 · 18.76 GB", { "font-size": 10.5, "text-anchor": "middle", style: `fill:${C.ours}` }));
      rangeEls.push(V.text(g, ax0, ay + 17, "0 GB", { class: "faint", "font-size": 10.5 }));

      const final = () => { cnt.textContent = "128"; };
      async function play(ok) {
        cells.forEach((c) => anim(c.el, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 360, delay: c.L * 13 }));
        const t0 = performance.now();
        const tick = (now) => { if (!ok()) return; const k = V.clamp((now - t0) / (64 * 13 + 300), 0, 1); cnt.textContent = String(Math.round(128 * k)); if (k < 1) requestAnimationFrame(tick); };
        if (!V.reduced()) requestAnimationFrame(tick);
        rows.forEach((r, i) => {
          r.head.forEach((h) => anim(h, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 950 + i * 170 }));
          r.bars.forEach((b, k) => {
            fb(b.bar); anim(b.bar, [{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 520, delay: 1050 + i * 170 + k * 70 });
            anim(b.val, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 1350 + i * 170 + k * 70 });
          });
        });
        rangeEls.forEach((e, i) => anim(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 1750 + Math.min(i, 6) * 60 }));
        await sleep(2500);
      }
      return { final, play };
    })();

    /* ================= steps 2 and 3: the unrolled graph */
    const GG = narrowG
      ? { gx0: 64, gRight: W - 48, NC: W < 450 ? 7 : 10, top: 172, pitch: 19, outY: 152, linkX0: 4, labX: 30 }
      : { gx0: 258, gRight: W - 236, NC: 12, top: 70, pitch: 22, outY: 44, linkX0: 178, labX: 238 };
    const SLOTS = [63, 62, 61, 60, null, 3, 2, 1, 0];
    const gdx = (GG.gRight - GG.gx0) / (GG.NC - 1 + 1.3);
    const gcx = (j) => GG.gx0 + j * gdx, gry = (i) => GG.top + i * GG.pitch;
    const gBottom = gry(SLOTS.length - 1), tokY = gBottom + 22;
    const pseudo = (j, k) => 0.25 + 0.75 * Math.abs(Math.sin(j * 12.9898 + k * 78.233) * 43758.5453 % 1);

    function drawGraph(g) {
      const el = { nodes: [], links: [], outs: [], toks: [] };
      SLOTS.forEach((L, i) => {
        const y = gry(i);
        if (L === null) { V.text(g, GG.labX, y + 4, "⋮", { class: "faint", "font-size": 12, "text-anchor": "end" }); return; }
        const attn = L % 4 === 3;
        const ln = V.svg("line", { x1: GG.linkX0, x2: gcx(GG.NC - 1) + gdx * 0.7, y1: y, y2: y, stroke: attn ? C.kv : C.gdn, "stroke-width": 1.2, "stroke-opacity": 0.5, pathLength: 1 }, g);
        el.links.push(ln);
        const lab = `L${L}`;
        V.svg("rect", { x: GG.labX - lab.length * 6.2 - 3, y: y - 7, width: lab.length * 6.2 + 6, height: 13, rx: 3, fill: C.bg }, g);
        V.text(g, GG.labX, y + 3.8, lab, { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        V.hover(V.svg("rect", { x: GG.labX - 30, y: y - 8, width: 34, height: 16, fill: "transparent" }, g),
          `<b>Layer ${L}</b> · ${attn ? "full attention" : "linear attention (GDN)"}<br><span class="k">${attn ? "violet: its KV cache grows token by token" : "amber: its fixed-size memory is carried from token to token"}</span>`);
      });
      for (let j = 0; j < GG.NC; j++) {
        V.svg("line", { x1: gcx(j), x2: gcx(j), y1: gry(0) - 8, y2: gBottom + 8, stroke: C.fg5, "stroke-opacity": 0.35 }, g);
        SLOTS.forEach((L, i) => {
          if (L === null) return;
          const n = V.svg("circle", { cx: gcx(j), cy: gry(i), r: compact ? 3.2 : 3.8, fill: C.bg, stroke: C.fg5, "stroke-width": 1.2 }, g);
          el.nodes.push({ el: n, j, i, L, lit: false, heat: 0 });
        });
        const og = V.svg("g", {}, g);
        for (let k = 0; k < 4; k++) {
          const h = 3 + 8 * pseudo(j, k);
          V.svg("rect", { x: gcx(j) - 6 + k * 3.2, y: GG.outY - h, width: 2.4, height: h, fill: C.ours }, og);
        }
        el.outs.push(og);
        const tk = V.svg("g", {}, g);
        V.svg("rect", { x: gcx(j) - 8, y: tokY - 10, width: 16, height: 14, rx: 3, fill: C.bg2, stroke: C.rule }, tk);
        V.text(tk, gcx(j), tokY + 0.5, String(j + 1), { class: "mono", "font-size": 9.5 + (compact ? 0.5 : 1), "text-anchor": "middle" });
        el.toks.push(tk);
      }
      V.text(g, gcx(GG.NC - 1) + gdx * 0.82, gry(4) + 4, "… 256", { class: "muted", "font-size": 11.5 });
      V.text(g, GG.gx0 - 8, tokY + 20, compact ? "256 fixed tokens →" : "the 256 fixed tokens that followed the prompt →", { class: "muted", "font-size": 11 });
      return el;
    }
    function drawPrefix(g, dim) {
      const out = [];
      if (!narrowG) {
        out.push(V.svg("rect", { x: 0, y: GG.top - 18, width: 170, height: gBottom - GG.top + 36, rx: 8, fill: C.bg2, stroke: C.rule }, g));
        out.push(V.text(g, 12, GG.top + 2, "Prompt, read once", { "font-size": 12.5, "font-weight": 600 }));
        out.push(V.text(g, 12, GG.top + 18, "BF16 · not differentiated", { class: "muted", "font-size": 11 }));
      } else {
        out.push(V.text(g, 0, 40, "Prompt, read once in BF16 · not differentiated", { "font-size": 12, "font-weight": 600 }));
      }
      const max = Math.max(...TS.prompts), bars = [];
      TS.prompts.forEach((n, h) => {
        const y = narrowG ? 50 + h * 13 : GG.top + 32 + h * 24, x0 = narrowG ? 0 : 12, w = (narrowG ? Math.min(W - 120, 420) : 146) * n / max;
        const bar = V.svg("rect", { x: x0, y, width: w, height: narrowG ? 8 : 7, rx: 2, fill: C.fg5, "fill-opacity": 0.55 }, g);
        const lab = V.text(g, narrowG ? x0 + w + 6 : x0, narrowG ? y + 8 : y + 19, `${V.int(n)} tokens`, { class: "mono", "font-size": 10.5 });
        V.hover(V.svg("rect", { x: x0, y: y - 3, width: narrowG ? Math.min(W, 520) : 150, height: narrowG ? 13 : 24, fill: "transparent" }, g),
          `<b>Calibration history ${h + 1}</b><br>prompt <span class="mono">${V.int(n)}</span> tokens, read once in BF16<br><span class="k">builds the memories and caches the 256 positions start from; not differentiated</span>`);
        bars.push({ bar, lab, n });
      });
      const sy = narrowG ? 112 : GG.top + 138;
      const s1 = V.text(g, narrowG ? 0 : 12, sy, "→ 48 GDN memories", { "font-size": 11, style: `fill:${C.gdn}` });
      const s2 = V.text(g, narrowG ? 128 : 12, narrowG ? sy : sy + 16, "→ 16 KV caches", { "font-size": 11, style: `fill:${C.kv}` });
      const s3 = narrowG ? null : V.text(g, 12, sy + 38, "4 histories, 256 positions each", { class: "muted", "font-size": 10.5 });
      if (dim) out.forEach((e) => e.setAttribute("opacity", 0.75));
      return { out, bars, states: [s1, s2, s3].filter(Boolean) };
    }

    const st2 = (() => {
      const g = groups[1];
      const pre = drawPrefix(g, false), gr = drawGraph(g);
      const note = [];
      if (!narrowG) {
        const nx = gcx(GG.NC - 1) + gdx * 0.82 + 52;
        note.push(V.text(g, nx, GG.top + 40, "Kept for step 3:", { "font-size": 11.5, "font-weight": 600, style: `fill:${C.fg1}` }));
        note.push(V.text(g, nx, GG.top + 58, "↑ every layer's input", { class: "muted", "font-size": 11 }));
        note.push(V.text(g, nx, GG.top + 74, "→ the memory from token", { class: "muted", "font-size": 11 }));
        note.push(V.text(g, nx, GG.top + 88, "   to token", { class: "muted", "font-size": 11 }));
      }
      {
        const ly = tokY + (narrowG ? 48 : 52);
        const items = [["line", C.gdn, "linear-attention memory (48 layers)"], ["line", C.kv, "full-attention KV cache (16 layers)"], ["dot", C.ours, "computed forward"]];
        let lx = narrowG ? 0 : GG.gx0 - 8, row = 0;
        items.forEach(([kind, col, lab]) => {
          const w = lab.length * 5.7 + 26;
          if (lx + w > W) { lx = narrowG ? 0 : GG.gx0 - 8; row += 1; }
          const y = ly + row * 17;
          if (kind === "line") V.svg("line", { x1: lx, x2: lx + 14, y1: y - 4, y2: y - 4, stroke: col, "stroke-width": 1.6 }, g);
          else V.svg("circle", { cx: lx + 7, cy: y - 4, r: 3.6, fill: col }, g);
          note.push(V.text(g, lx + 19, y, lab, { class: "muted", "font-size": 10.5 }));
          lx += w;
        });
      }
      const paint = (n) => { n.el.setAttribute("fill", n.lit ? C.ours : C.bg); n.el.setAttribute("stroke", n.lit ? C.ours : C.fg5); };
      const final = () => { gr.nodes.forEach((n) => { n.lit = true; paint(n); }); clear(); };
      async function play(ok) {
        gr.nodes.forEach((n) => { n.lit = false; paint(n); });
        pre.bars.forEach((b, h) => {
          fb(b.bar); anim(b.bar, [{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 520, delay: h * 170 });
          anim(b.lab, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: h * 170 + 250 });
        });
        pre.states.forEach((e, i) => anim(e, [{ opacity: 0, transform: "translateX(-6px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: 850 + i * 120 }));
        gr.links.forEach((l) => anim(l, [{ strokeDasharray: "0 1" }, { strokeDasharray: "1 0" }], { duration: 1500, delay: 1100, easing: "linear" }));
        gr.outs.forEach((o, j) => anim(o, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 1100 + (j + 0.9) * (1500 / GG.NC) }));
        note.forEach((e, i) => anim(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 2700 + i * 80 }));
        await sleep(1100); if (!ok()) return;
        if (V.reduced()) { final(); return; }
        const dur = 1500, colStep = dur * 0.8 / GG.NC, rowStep = dur * 0.2 / SLOTS.length;
        await new Promise((res) => {
          const t0 = performance.now();
          const tick = (now) => {
            if (!ok()) { clear(); return res(); }
            const t = now - t0;
            fade(0.18); ctx.save();
            gr.nodes.forEach((n) => {
              const tn = n.j * colStep + (SLOTS.length - 1 - n.i) * rowStep;
              if (t >= tn) {
                if (!n.lit) { n.lit = true; paint(n); }
                if (t - tn < 360) glow(gcx(n.j), gry(n.i), 3.4, C.ours, 0.55 * (1 - (t - tn) / 360));
              }
            });
            ctx.restore();
            if (t < dur + 400) requestAnimationFrame(tick); else { clear(); res(); }
          };
          requestAnimationFrame(tick);
        });
        await sleep(700);
      }
      return { final, play };
    })();

    /* ================= step 3: backward, untruncated */
    const st3 = (() => {
      const g = groups[2];
      const pre = drawPrefix(g, true), gr = drawGraph(g);
      // the boundary: gradients stop where the prompt ends
      const bx = gcx(0) - gdx * 0.5;
      V.svg("line", { x1: bx, x2: bx, y1: gry(0) - 12, y2: gBottom + 10, stroke: C.fg3, "stroke-dasharray": "3 3" }, g);
      if (!narrowG) V.text(g, bx - 4, gry(0) - 16, "prompt ends", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
      // the probe replaces the outputs
      gr.outs.forEach((o, j) => [...o.children].forEach((r, k) => { const h = 3 + 8 * pseudo(j + 31, k + 7); r.setAttribute("y", GG.outY - h); r.setAttribute("height", h); r.setAttribute("fill", C.gdn); }));
      const probeLab = V.text(g, GG.gx0 - 10, GG.outY - (compact ? 16 : 16), "random probe of the output", { "font-size": 11, style: `fill:${C.gdn}` });
      const callout = [];
      if (!narrowG) {
        const nx = gcx(GG.NC - 1) + gdx * 0.82 + 52;
        const lines = [[[["At every unit u:"]], 600, C.fg1], [[["gradient · ΔW"], ["b", 1]], 400, C.fg], [[["ΔW"], ["b", 1], [" = Q"], ["b", 1], ["(W) − W"]], 400, C.fg3],
          [[["for b = 4, 6, 8 at once"]], 400, C.fg3]];
        lines.forEach(([segs, w, col], i) => {
          const t = V.text(g, nx, GG.top + 40 + i * 18, "", { "font-size": 11.5, "font-weight": w, style: `fill:${col}` });
          segs.forEach(([str, sub]) => { const ts = V.svg("tspan", sub ? { "baseline-shift": "sub", "font-size": 10.5 } : {}, t); ts.textContent = str; });
          callout.push(t);
        });
      }
      // the sensitivity table S(u, b): 128 units x 3 precisions
      const mBlocks = compact ? 2 : 1, mPer = 64 / mBlocks;
      const mx0 = compact ? 40 : 96, mcw = (W - mx0) / mPer, mrh = compact ? 7 : narrowG ? 10 : 11, mgap = 4;
      const mTop = narrowG ? tokY + 52 : tokY + 46;
      const mBandH = 3 * mrh, mBlockH = 2 * mBandH + mgap;
      const mBlockY = (b) => mTop + b * (mBlockH + 26);
      V.text(g, 0, mTop - 10, W < 720 ? "S(u, b) for all 128 units × 3 precisions" : "S(u, b): every unit at every precision, expected KL per position (log color; hover for values ×10⁻⁶ nats)", { "font-size": 11.5, "font-weight": 600, style: `fill:${C.fg1}` });
      const LMIN = Math.log10(5e-9), LMAX = Math.log10(1e-3);
      const op = (v) => 0.06 + 0.94 * V.clamp((Math.log10(v) - LMIN) / (LMAX - LMIN), 0, 1);
      const mcells = [];
      for (let L = 0; L < 64; L++) {
        const b = Math.floor(L / mPer), c = L % mPer, x = mx0 + c * mcw, y0 = mBlockY(b);
        for (let band = 0; band < 2; band++) for (let k = 0; k < 3; k++) {
          const y = y0 + band * (mBandH + mgap) + k * mrh;
          const r = V.svg("rect", { x: x + 0.4, y: y + 0.4, width: mcw - 0.8, height: mrh - 0.8, fill: C.gdn, "fill-opacity": op(S(L, band, k)) }, g);
          mcells.push({ el: r, L });
        }
        V.hover(V.svg("rect", { x, y: y0, width: mcw, height: mBlockH, fill: "transparent" }, g),
          `<b>Layer ${L}</b> · ${L % 4 === 3 ? "full attention" : "linear attention (GDN)"}<br>S, ×10⁻⁶ nats per position, at 4 / 6 / 8 bits<br><span class="k">mixer</span> <span class="mono">${sRow(L, 0)}</span><br><span class="k">MLP</span> <span class="mono">${sRow(L, 1)}</span><br><span class="k">four-history mean</span>`);
      }
      for (let b = 0; b < mBlocks; b++) {
        const y0 = mBlockY(b);
        if (!compact) {
          V.text(g, mx0 - 30, y0 + mBandH * 0.62, "mixer", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
          V.text(g, mx0 - 30, y0 + mBandH + mgap + mBandH * 0.62, "MLP", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
          [0, 1].forEach((band) => BITS.forEach((bits, k) => V.text(g, mx0 - 6, y0 + band * (mBandH + mgap) + k * mrh + mrh * 0.85, String(bits), { class: "faint", "font-size": 10.5, "text-anchor": "end" })));
        } else {
          V.text(g, mx0 - 5, y0 + mBandH * 0.75, "mixer", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
          V.text(g, mx0 - 5, y0 + mBandH + mgap + mBandH * 0.75, "MLP", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        }
        (compact ? [b * 32, b * 32 + 16, b * 32 + 31] : [0, 16, 32, 48, 63]).forEach((L) => {
          const c = L % mPer;
          V.text(g, c === mPer - 1 ? mx0 + mPer * mcw : mx0 + (c + 0.5) * mcw, y0 + mBlockH + 13, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 10.5, "text-anchor": c === 0 ? "start" : c === mPer - 1 ? "end" : "middle" });
        });
      }
      const paint = (n) => { const hot = n.heat > 0.2; n.el.setAttribute("fill", hot ? C.gdn : C.ours); n.el.setAttribute("stroke", hot ? C.gdn : C.ours); };
      const hot = new Set();
      const final = () => { gr.nodes.forEach((n) => { n.heat = 0; paint(n); }); clear(); };
      final();
      async function play(ok) {
        final();
        gr.outs.forEach((o, j) => anim(o, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: j * 25 }));
        anim(probeLab, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
        callout.forEach((e, i) => anim(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1400 + i * 140 }));
        const dur = 2600, vT = 1100;   // the gradient reaches L0 after about vT ms
        mcells.forEach((c) => anim(c.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 500 + (63 - c.L) / 63 * vT + 300 }));
        await sleep(450); if (!ok()) return;
        if (V.reduced()) return;
        const parts = []; const yStep = (gBottom - GG.outY) / vT * 1000;
        const bump = (n) => { n.heat = 1; paint(n); hot.add(n); };
        await new Promise((res) => {
          const t0 = performance.now(); let prev = t0, lastWave = -999;
          const tick = (now) => {
            if (!ok()) { clear(); return res(); }
            const t = now - t0, dt = Math.min(0.05, (now - prev) / 1000); prev = now;
            if (t < 900 && t - lastWave > 300) { lastWave = t; for (let j = 0; j < GG.NC; j++) parts.push({ k: "down", j, x: gcx(j), y: GG.outY + 2, next: 0 }); }
            fade(0.2); ctx.save();
            for (let i = parts.length - 1; i >= 0; i--) {
              const p = parts[i];
              if (p.k === "down") {
                p.y += yStep * dt;
                while (p.next < SLOTS.length && p.y >= gry(p.next)) {
                  if (SLOTS[p.next] !== null) {
                    bump(gr.nodes.find((n) => n.j === p.j && n.i === p.next));
                    if (p.j > 0 && Math.random() < 0.55) parts.push({ k: "back", i: p.next, x: gcx(p.j), y: gry(p.next), col: p.j - 1, a: 0.95 });
                  }
                  p.next += 1;
                }
                if (p.next >= SLOTS.length && p.y > gBottom + 4) { parts.splice(i, 1); continue; }
                glow(p.x, p.y, 1.8, C.gdn, 0.9);
              } else {
                p.x -= (narrowG ? 150 : 260) * dt;
                while (p.col >= 0 && p.x <= gcx(p.col)) { bump(gr.nodes.find((n) => n.j === p.col && n.i === p.i)); p.col -= 1; }
                if (p.x <= bx) { parts.splice(i, 1); continue; }
                glow(p.x, p.y, 1.6, C.gdn, p.a);
              }
            }
            ctx.restore();
            for (const n of hot) { n.heat *= 0.93; if (n.heat < 0.2) { n.heat = 0; paint(n); hot.delete(n); } }
            if (t < dur || parts.length) requestAnimationFrame(tick); else { clear(); hot.forEach((n) => { n.heat = 0; paint(n); }); hot.clear(); res(); }
          };
          requestAnimationFrame(tick);
        });
        await sleep(600);
      }
      return { final, play };
    })();

    /* ================= step 4: knapsack */
    const st4 = (() => {
      const g = groups[3];
      // bytes bar
      const d0 = 14.4e9, d1 = 19.2e9, x0 = compact ? 0 : 96, x1 = W - 8, bxs = V.scale(d0, d1, x0, x1);
      const barY = compact ? 46 : 46;
      V.text(g, 0, compact ? 16 : 20, "Bytes", { "font-size": 12, "font-weight": 600, style: `fill:${C.fg1}` });
      const used = V.text(g, W, compact ? 16 : 20, "", { class: "mono", "font-size": 12, "text-anchor": "end" });
      V.svg("rect", { x: x0, y: barY, width: x1 - x0, height: 14, rx: 3, fill: C.bg2 }, g);
      V.svg("rect", { x: x0, y: barY, width: bxs(all4) - x0, height: 14, rx: 3, fill: C.fg5, "fill-opacity": 0.45 }, g);
      V.svg("path", { d: `M ${x0 + 6} ${barY - 2} l 4 9 l -4 9`, stroke: C.bg, "stroke-width": 2.5, fill: "none" }, g);
      if (!compact) V.text(g, x0 - 6, barY + 11, "all 4-bit", { class: "muted", "font-size": 10.5, "text-anchor": "end" });
      const up = V.svg("rect", { x: bxs(all4), y: barY, width: 0, height: 14, fill: C.ours }, g);
      V.hover(V.svg("rect", { x: x0, y: barY - 4, width: x1 - x0, height: 22, fill: "transparent" }, g), () =>
        `<b>Packed bytes at ${s.budget} GB</b><br>every unit at 4 bits <span class="mono">${V.int(all4)}</span><br>after the knapsack <span class="mono">${V.int(TS.packed[s.budget])}</span><br><span class="k">as in the study, matched to the roll-out layout's exact bytes and number of 6-bit units</span>`);
      const budMarks = {};
      ["16.5", "17.2", "18.76"].forEach((k) => {
        const x = bxs(TS.budget[k]);
        budMarks[k] = { line: V.svg("line", { x1: x, x2: x, y1: barY - 6, y2: barY + 20, stroke: C.fg3, "stroke-width": 1 }, g),
          lab: V.text(g, x, barY - 9, `${k} GB`, { "font-size": 10.5, "text-anchor": "middle", style: `fill:${C.fg3}` }) };
      });
      [15, 16, 17, 18, 19].forEach((v) => V.text(g, bxs(v * 1e9), barY + 30, compact && v % 2 === 0 ? "" : `${v}${v === 19 ? " GB" : ""}`, { class: "faint", "font-size": 10.5, "text-anchor": v === 19 ? "end" : "middle" }));
      // inputs: S table with the chosen precision outlined (desktop)
      const sel = [];
      let fTop;
      if (!compact) {
        const mTop = 112, mrh = 6, mcw = (W - 96) / 64;
        V.text(g, 0, mTop - 8, "S(u, b) from step 3; outlined: the chosen precision", { "font-size": 11.5, "font-weight": 600, style: `fill:${C.fg1}` });
        V.text(g, 90, mTop + 3 * mrh * 0.7, "mixer", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        V.text(g, 90, mTop + 3 * mrh + 4 + 3 * mrh * 0.7, "MLP", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        const LMIN = Math.log10(5e-9), LMAX = Math.log10(1e-3);
        const op = (v) => 0.06 + 0.94 * V.clamp((Math.log10(v) - LMIN) / (LMAX - LMIN), 0, 1);
        for (let L = 0; L < 64; L++) for (let band = 0; band < 2; band++) {
          const x = 96 + L * mcw, yb = mTop + band * (3 * mrh + 4);
          for (let k = 0; k < 3; k++) V.svg("rect", { x: x + 0.4, y: yb + k * mrh + 0.3, width: mcw - 0.8, height: mrh - 0.6, fill: C.gdn, "fill-opacity": op(S(L, band, k)) }, g);
          sel[L * 2 + band] = { el: V.svg("rect", { x: x + 0.2, y: yb, width: mcw - 0.4, height: mrh, fill: "none", stroke: C.fg, "stroke-width": 1 }, g), yb, mrh };
        }
        fTop = mTop + 6 * mrh + 4 + 46;
      } else fTop = barY + 70;
      // output: bits per layer, as digits
      const blocks = compact ? 2 : 1, per = 64 / blocks, fx0 = compact ? 40 : 96, fcw = (W - fx0) / per;
      const rowsPer = compact ? 1 : 3, frh = compact ? 14 : 13, bandGap = compact ? 3 : 7, blockH = 2 * rowsPer * frh + bandGap, blockGap = compact ? 28 : 0;
      const blockTop = (b) => fTop + b * (blockH + blockGap);
      V.text(g, 0, fTop - 12, "Bits per layer", { "font-size": 12, "font-weight": 600, style: `fill:${C.fg1}` });
      const field = [], colHl = [];
      for (let L = 0; L < 64; L++) {
        const b = Math.floor(L / per), c = L % per, x = fx0 + c * fcw, y0 = blockTop(b), attn = L % 4 === 3;
        V.svg("rect", { x: x + 0.5, y: y0 - 2, width: fcw - 1, height: blockH + 4, fill: attn ? C.kv : C.gdn, "fill-opacity": attn ? 0.1 : 0.05 }, g);
        colHl[L] = V.svg("rect", { x: x + 0.5, y: y0 - 2, width: fcw - 1, height: blockH + 4, fill: C.hl, opacity: 0 }, g);
        for (let band = 0; band < 2; band++) for (let r = 0; r < rowsPer; r++) {
          const y = y0 + band * (rowsPer * frh + bandGap) + r * frh + frh * 0.72;
          field.push({ L, band, el: V.text(g, x + fcw / 2, y, "4", { class: "mono", "font-size": compact ? 10 : 11, "text-anchor": "middle", style: `fill:${C.fg5}` }) });
        }
        V.hover(V.svg("rect", { x, y: y0 - 2, width: fcw, height: blockH + 4, fill: "transparent" }, g), () => {
          const m = cur, mb = m[L * 2], lb = m[L * 2 + 1];
          return `<b>Layer ${L}</b> · ${attn ? "full attention" : "linear attention (GDN)"}<br><span class="k">mixer</span> <span class="mono">${mb}</span>-bit (${fmtMB(price(L, 0, mb))}) · <span class="k">MLP</span> <span class="mono">${lb}</span>-bit (${fmtMB(price(L, 1, lb))})<br><span class="k">S ×10⁻⁶ at 4 / 6 / 8 bits: mixer ${sRow(L, 0)} · MLP ${sRow(L, 1)}</span>`;
        });
      }
      for (let b = 0; b < blocks; b++) {
        const y0 = blockTop(b);
        if (!compact || b === 0) {
          V.text(g, fx0 - 8, y0 + rowsPer * frh * 0.62, "mixer", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
          V.text(g, fx0 - 8, y0 + rowsPer * frh + bandGap + rowsPer * frh * 0.62, "MLP", { class: "faint", "font-size": 10.5, "text-anchor": "end" });
        }
        (compact ? [b * 32, b * 32 + 16, b * 32 + 31] : [0, 16, 32, 48, 63]).forEach((L) => {
          const c = L % per;
          V.text(g, c === per - 1 ? fx0 + per * fcw : fx0 + (c + 0.5) * fcw, y0 + blockH + 15, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 10.5, "text-anchor": c === 0 ? "start" : c === per - 1 ? "end" : "middle" });
        });
      }
      const roY = blockTop(blocks - 1) + blockH + (compact ? 44 : 46);
      const ro1 = V.text(g, 0, roY, "", { "font-size": compact ? 11.5 : 12.5 });
      const ro2 = V.text(g, 0, roY + (compact ? 18 : 20), "", { class: "muted", "font-size": compact ? 11 : 12 });
      const ro3 = compact ? V.text(g, 0, roY + 36, "", { class: "muted", "font-size": 11 }) : null;

      let cur = new Array(128).fill(4);
      const setUnit = (u, bits, hl) => {
        cur[u] = bits;
        const L = u >> 1, band = u & 1;
        field.forEach((d) => { if (d.L === L && d.band === band) { d.el.textContent = String(bits); d.el.style.fill = inkFor(bits); } });
        if (sel[u]) sel[u].el.setAttribute("y", sel[u].yb + BITS.indexOf(bits) * sel[u].mrh);
        if (hl && !V.reduced()) anim(colHl[L], [{ opacity: 0.9 }, { opacity: 0 }], { duration: 800, fill: "none" });
      };
      const setBar = (n) => { up.setAttribute("width", Math.max(0, bxs(n) - bxs(all4))); used.textContent = `${(n / 1e9).toFixed(3)} / ${(TS.budget[s.budget] / 1e9).toFixed(3)} GB`; };
      const markBudget = () => Object.entries(budMarks).forEach(([k, m]) => {
        const on = k === s.budget;
        m.line.setAttribute("stroke", on ? C.ours : C.fg5); m.line.setAttribute("stroke-width", on ? 2 : 1);
        m.lab.style.fill = on ? C.ours : C.fg3; m.lab.setAttribute("font-weight", on ? 600 : 400);
      });
      const summary = () => {
        const n6 = cur.filter((b) => b === 6).length, n8 = cur.filter((b) => b === 8).length;
        let obj = 0; cur.forEach((b, u) => { obj += S(u >> 1, u & 1, BITS.indexOf(b)); });
        ro1.textContent = `Total sensitivity Σ S = ${V.int(obj * 1e6)} ×10⁻⁶ nats per position, minimized by the knapsack`;
        const tail = `${128 - n6 - n8} units at 4 bits, ${n6} at 6, ${n8} at 8`;
        if (compact) { ro1.textContent = `Σ S = ${V.int(obj * 1e6)} ×10⁻⁶ nats per position (minimized)`; ro2.textContent = tail; ro3.textContent = `${(TS.packed[s.budget] / 1e9).toFixed(3)} GB packed, budget ${s.budget} GB`; }
        else ro2.textContent = `${tail} · ${(TS.packed[s.budget] / 1e9).toFixed(3)} GB packed`;
      };
      const target = () => Array.from({ length: 128 }, (_, u) => bitsAt(s.budget, u >> 1, u & 1));
      const final = () => { target().forEach((b, u) => setUnit(u, b, false)); setBar(TS.packed[s.budget]); markBudget(); summary(); };
      const describe = (u, from, to) => {
        const L = u >> 1, band = u & 1;
        return `Layer ${L} ${band ? "MLP" : "mixer"}: ${from} → ${to} bits, +${fmtMB(price(L, band, to) - price(L, band, from))}, S ${fmtU(S(L, band, BITS.indexOf(from)))} → ${fmtU(S(L, band, BITS.indexOf(to)))} ×10⁻⁶`;
      };
      async function play(ok, fromCurrent) {
        markBudget();
        const goal = target();
        let start = fromCurrent ? cur.slice() : new Array(128).fill(4);
        if (!fromCurrent) { start.forEach((b, u) => setUnit(u, b, false)); setBar(all4); }
        const changes = goal.map((b, u) => ({ u, from: start[u], to: b })).filter((c) => c.from !== c.to);
        if (!fromCurrent) {   // show the upgrades in order of sensitivity saved per byte spent
          const eff = (c) => (S(c.u >> 1, c.u & 1, 0) - S(c.u >> 1, c.u & 1, BITS.indexOf(c.to))) / (price(c.u >> 1, c.u & 1, c.to) - price(c.u >> 1, c.u & 1, 4));
          changes.sort((a, b) => eff(b) - eff(a));
        } else changes.sort((a, b) => a.u - b.u);
        ro1.textContent = fromCurrent ? `Re-solving at ${s.budget} GB` : "Every unit starts at 4 bits; the knapsack spends the rest of the budget";
        ro2.textContent = ""; if (ro3) ro3.textContent = "";
        if (V.reduced()) { final(); return; }
        await sleep(fromCurrent ? 150 : 700); if (!ok()) return;
        const step = Math.max(18, Math.min(60, (fromCurrent ? 1200 : 2200) / Math.max(1, changes.length)));
        let n = total((L, band) => cur[L * 2 + band]);
        for (const c of changes) {
          if (!ok()) return;
          setUnit(c.u, c.to, true);
          n = total((L, band) => cur[L * 2 + band]); setBar(n);
          ro2.textContent = describe(c.u, c.from, c.to);
          await sleep(step);
        }
        if (!ok()) return;
        setBar(TS.packed[s.budget]); summary();
        anim(ro1, [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
        await sleep(400);
      }
      return { final, play };
    })();

    const steps = [st1, st2, st3, st4];
    function show(k) {
      groups.forEach((g, i) => { g.style.display = i === k - 1 ? "" : "none"; });
      descs.forEach((d, i) => { d.style.visibility = i === k - 1 ? "visible" : "hidden"; });
      syncSeg(stepSeg, String(k), ["1", "2", "3", "4"]);
      clear();
    }
    function go(k, animate) {
      s.step = k; show(k);
      const my = ++runTok, ok = () => live() && my === runTok;
      groups.forEach((g) => g.querySelectorAll("*").forEach((e) => { if (e.getAnimations) e.getAnimations().forEach((a) => a.cancel()); }));
      if (!animate || V.reduced()) { steps[k - 1].final(); return Promise.resolve(); }
      return steps[k - 1].play(ok).then(() => { if (ok()) steps[k - 1].final(); });
    }
    function setBudget(k) {
      s.budget = k; syncSeg(budSeg, k, ["16.5", "17.2", "18.76"]);
      if (s.step !== 4) { go(4, true); return; }
      const my = ++runTok, ok = () => live() && my === runTok;
      st4.play(ok, true).then(() => { if (ok()) st4.final(); });
    }
    function stopAuto() { s.auto = (s.auto || 0) + 1; }
    async function autoplay() {
      stopAuto(); const my = s.auto;
      s.seen = true;
      for (let k = 1; k <= 4; k++) {
        if (!live() || my !== s.auto) return;
        await go(k, true);
        if (!live() || my !== s.auto) return;
        if (k < 4) await sleep(900);
      }
    }
    if (s.seen || V.reduced()) go(s.step, false);
    else {
      show(1); st1.final();
      groups[0].querySelectorAll("rect, text, path").forEach((e) => { e.style.opacity = "0"; });
      V.onVisible(body, () => {
        if (!live()) return;
        groups[0].querySelectorAll("rect, text, path").forEach((e) => { e.style.opacity = ""; });
        autoplay();
      });
    }
  });
})();
