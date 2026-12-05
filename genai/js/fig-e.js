/* Figures 9, 11, 13 and 15: teacher forcing vs free running, TASA one candidate at a time, one backward sweep that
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
  const OPB = { 4: 0.18, 6: 0.5, 8: 0.92 };       // the ours-blue family (per-layer derivative)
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

  /* ================================================================ Figure 11: TASA, one candidate at a time */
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
        ? `<span class="fe-count">96 / 96</span> roll-outs · <span class="fe-count">${total.toFixed(1)}</span> GPU-minutes (measured total) · knapsack at 16.5 GB → TASA's layout`
        : `Roll-out <span class="fe-count">${String(k).padStart(2, " ")} / 96</span> &nbsp;·&nbsp; <span class="fe-count">${mins.toFixed(1)}</span> GPU-minutes`;
    };
    const gut = compact ? 44 : 112, gx0 = gut, gw = W - gut - (compact ? 4 : 10);
    const pitch = gw / 16, cw = pitch - (compact ? 3 : 5), ch = compact ? 15 : 20, rp = ch + 4, bandGap = 10;
    const gy0 = 30;
    const rowY = (band, p) => gy0 + band * (3 * rp + bandGap) + p * rp;
    const gridBottom = rowY(1, 2) + ch;
    const budY = gridBottom + 34, stripY = budY + 52, sb = compact ? 10 : 13;
    const H = stripY + 2 * sb + 2 + 34;
    const svg = V.canvas(body, W, H, "TASA scores 96 candidates one at a time, then a knapsack chooses the layout");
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
    V.text(svg, gx0 - 8, stripY + sb * 0.8, compact ? "layout" : "TASA's layout", { class: "muted", "font-size": 11.5, "text-anchor": "end" });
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

  /* ================================================================ Figure 13: one backward sweep scores everything */
  V.register("fig-bptt", (body, s) => {
    const W = widthOf(body, 960), compact = W < 600;
    const gen = (s.gen = (s.gen || 0) + 1);
    const live = () => gen === s.gen;
    const C = V.color;
    s.mode = s.mode || "full";
    const target = () => (s.mode === "full" ? D.maps16.tasa_16_5 : D.maps16.single_16_5);
    const ctr = V.controls(body);
    V.el("span", { style: "color:var(--fg3)" }, ctr, "Truncation");
    V.segmented(ctr, [["one", "1 step"], ["full", "256 steps (full)"]], s.mode, (k) => { if (k !== s.mode) { s.mode = k; rerun(); } }, "Truncation");
    replayBtn(ctr, () => play(true));

    const K = compact ? 12 : 22;
    const pad = compact ? 14 : 36;
    const nx = (i) => pad + (W - 2 * pad) * i / (K - 1);
    const ny = compact ? 76 : 62;
    const gridTop = compact ? 166 : 158;
    const gpitch = compact ? (W - 2 * pad + 4) / 16 : 23, gcw = gpitch - 4, gch = compact ? 9 : 11, grp = gch + 3;
    const gridH = 6 * grp + 6;
    const roY = compact ? gridTop + gridH + 30 : gridTop;               // readouts
    const stripLabY = compact ? roY + 3 * 40 + 14 : gridTop + gridH + 50;
    const stripY = stripLabY + (compact ? 28 : 12), sb = compact ? 11 : 15;
    const H = stripY + 2 * sb + 2 + 28;
    const svg = V.canvas(body, W, H, "One forward pass and one backward sweep along a real trajectory score all 96 candidates");
    const defs = V.svg("defs", {}, svg);
    defs.innerHTML = `<filter id="bptt-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    const arrBack = marker(svg, "bptt-arr", C.gdn);

    V.text(svg, pad, 18, "one real trajectory, generated tokens fixed", { class: "muted", "font-size": 12 });
    V.text(svg, pad - 6, ny - 16, "earlier", { class: "faint", "font-size": 11 });
    V.text(svg, W - pad + 6, ny - 16, "later", { class: "faint", "font-size": 11, "text-anchor": "end" });
    // chain
    for (let i = 1; i < K; i++) V.svg("line", { x1: nx(i - 1) + 7, x2: nx(i) - 7, y1: ny, y2: ny, stroke: C.fg5, "stroke-width": 1.2 }, svg);
    const nodes = [], rings = [];
    for (let i = 0; i < K; i++) {
      rings.push(V.svg("circle", { cx: nx(i), cy: ny, r: 10.5, fill: "none", stroke: C.gdn, "stroke-width": 1.6, opacity: 0, style: "transform-box:fill-box;transform-origin:center" }, svg));
      nodes.push(V.svg("circle", { cx: nx(i), cy: ny, r: 6, fill: C.bg, stroke: C.fg3, "stroke-width": 1.4, style: "transform-box:fill-box;transform-origin:center" }, svg));
    }
    // backward paths: one long sweep (full) or one-hop arcs (truncated)
    const depth = compact ? 52 : 64;
    const sweep = V.svg("path", { d: `M ${nx(K - 1)} ${ny + 10} C ${nx(K - 1) - (W * 0.18)} ${ny + depth}, ${nx(0) + W * 0.18} ${ny + depth}, ${nx(0)} ${ny + 12}`,
      fill: "none", stroke: C.gdn, "stroke-width": 2.4, "stroke-linecap": "round", filter: "url(#bptt-glow)", "marker-end": arrBack, opacity: 0 }, svg);
    const hops = [];
    for (let i = K - 1; i > 0; i--) {
      const a = nx(i), b = nx(i - 1), m = (a + b) / 2;
      hops.push(V.svg("path", { d: `M ${a - 2} ${ny + 9} Q ${m} ${ny + 26} ${b + 4} ${ny + 10}`, fill: "none", stroke: C.gdn, "stroke-width": 1.6, "marker-end": arrBack, opacity: 0 }, svg));
    }
    const fwdDot = V.svg("circle", { cx: nx(0), cy: ny, r: 5, fill: C.ours, filter: "url(#bptt-glow)", opacity: 0 }, svg);
    const backDot = V.svg("circle", { cx: nx(K - 1), cy: ny + 10, r: 5, fill: C.gdn, filter: "url(#bptt-glow)", opacity: 0 }, svg);
    const phaseLab = compact ? V.text(svg, pad, 36, "", { class: "muted", "font-size": 12 }) : V.text(svg, W - pad, 18, "", { class: "muted", "font-size": 12, "text-anchor": "end" });

    // candidate grid: all 96 at once
    const gx0 = pad;
    V.text(svg, gx0, gridTop - 10, "all 96 candidates (16 groups × mixer / MLP × 4 / 6 / 8 bits)", { class: "muted", "font-size": 11.5 });
    const gcells = [];
    for (let b = 0; b < 2; b++) for (let p = 0; p < 3; p++) for (let g = 0; g < 16; g++) {
      const x = gx0 + g * gpitch, y = gridTop + (b * 3 + p) * grp + b * 6;
      gcells.push(V.svg("rect", { x, y, width: gcw, height: gch, rx: 2, fill: C.gdn, "fill-opacity": 0, stroke: C.rule, "stroke-width": 0.8 }, svg));
    }
    const gridCount = V.text(svg, gx0, gridTop + gridH + 16, "", { class: "muted", "font-size": 11.5 });
    V.hover(V.svg("rect", { x: gx0, y: gridTop, width: 16 * gpitch, height: gridH, fill: "transparent" }, svg),
      "<b>All 96 candidates</b><br>scored together by the same backward sweep<br><span class=\"k\">no per-candidate roll-outs</span>");

    // readouts
    const ro = [
      ["ρ ≥ 0.98", "ranking vs individually rolled runs"],
      [`${Math.round(D.derivative.memoryTerm * 100)}%`, "of the error travels through the memory"],
      [`${Math.round(D.derivative.cost.derivFlat)} vs ${Math.round(D.derivative.cost.tasaSeqTotal)}`, "GPU-minutes: derivative vs roll-outs"]
    ];
    const roX = compact ? pad : gx0 + 16 * gpitch + 56;
    const roEls = ro.map(([big, small], i) => {
      const y = roY + (compact ? i * 40 + 18 : i * 34 + 20);
      const g = V.svg("g", { opacity: 0 }, svg);
      V.text(g, roX, y, big, { class: "mono", "font-size": compact ? 18 : 19, "font-weight": 500 });
      V.text(g, roX + (compact ? 112 : 126), y - 1, small, { class: "muted", "font-size": 12 });
      return g;
    });

    // layout strip (2 bands × 64 layers)
    const sp = (W - 2 * pad) / 64;
    V.text(svg, pad, stripLabY, "layout chosen at 16.5 GB", { class: "muted", "font-size": 11.5 });
    const matchLab = compact ? V.text(svg, pad, stripLabY + 17, "", { class: "fe-match" }) : V.text(svg, W - pad, stripLabY, "", { class: "fe-match", "text-anchor": "end" });
    if (!s.cur) s.cur = null;
    const strip = [];
    for (let L = 0; L < 64; L++) for (let b = 0; b < 2; b++) {
      const r = V.svg("rect", { x: pad + L * sp + 0.5, y: stripY + b * (sb + 2), width: sp - 1, height: sb, rx: 1.5, fill: C.fg, "fill-opacity": 0.05 }, svg);
      strip.push({ L, b, r, bits: null });
      V.hover(r, () => {
        const v = s.cur ? s.cur[L][b] : null;
        return `<b>Layer ${L}</b> · ${b ? "MLP" : "mixer"}${v ? ` · ${v}-bit` : ""}<br><span class="k">${s.mode === "full" ? "full sweep = TASA's layout" : "1-step sweep = single-step rule"}</span>`;
      });
    }
    [0, 16, 32, 48, 63].forEach((L) => V.text(svg, L === 0 ? pad : pad + (L + 0.5) * sp, stripY + 2 * sb + 18, L === 0 ? "layer 0" : String(L), { class: "muted", "font-size": 11, "text-anchor": L === 0 ? "start" : "middle" }));

    const matchText = () => (s.mode === "full" ? "= TASA (exact match, 4/5 budgets)" : "= single-step rule (exact match, 4/4 budgets)");
    function setStrip(map, animate) {
      strip.forEach((c, i) => {
        const v = map[c.L][c.b], f = bitsFill(v, false), changed = c.bits !== null && c.bits !== v;
        const apply = () => { c.r.setAttribute("fill", f.fill); c.r.setAttribute("fill-opacity", f.op); };
        if (!animate) { apply(); c.bits = v; return; }
        const delay = c.L * 14;
        setTimeout(() => {
          if (!live()) return;
          apply();
          if (changed) anim(c.r, [{ fill: C.gdn, fillOpacity: 0.95 }, { fill: f.fill, fillOpacity: f.op }], { duration: 900, fill: "none" });
          else if (c.bits === null) anim(c.r, [{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
        }, V.reduced() ? 0 : delay);
        c.bits = v;
      });
      s.cur = map;
    }
    function finalState() {
      nodes.forEach((n) => { n.setAttribute("fill", C.ours); n.setAttribute("fill-opacity", 0.85); n.setAttribute("stroke", C.ours); });
      rings.forEach((r) => r.setAttribute("opacity", s.mode === "full" ? 0.55 : 0.3));
      sweep.setAttribute("opacity", s.mode === "full" ? 1 : 0);
      hops.forEach((h) => h.setAttribute("opacity", s.mode === "full" ? 0 : 0.9));
      gcells.forEach((c) => c.setAttribute("fill-opacity", 0.55));
      gridCount.textContent = "96 / 96 scored by one backward sweep";
      roEls.forEach((g) => g.setAttribute("opacity", 1));
      setStrip(target(), false);
      matchLab.textContent = matchText();
      phaseLab.textContent = s.mode === "full" ? "backward through time: full trajectory" : "backward through time: one step";
    }
    async function forward(ok) {
      phaseLab.textContent = "forward pass";
      fwdDot.setAttribute("opacity", 1);
      await new Promise((r) => V.tween(0, 1, 1150, (t) => {
        if (!ok()) return; t = V.clamp(t, 0, 1);
        const x = nx(0) + (nx(K - 1) - nx(0)) * t;
        fwdDot.setAttribute("cx", x);
        nodes.forEach((n, i) => { if (nx(i) <= x + 1 && n.getAttribute("fill") !== C.ours) { n.setAttribute("fill", C.ours); n.setAttribute("fill-opacity", 0.85); n.setAttribute("stroke", C.ours); anim(n, [{ transform: "scale(1.5)" }, { transform: "none" }], { duration: 380 }); } });
      }, r));
      fwdDot.setAttribute("opacity", 0);
    }
    async function backward(ok) {
      rings.forEach((r) => r.setAttribute("opacity", 0));
      gcells.forEach((c) => c.setAttribute("fill-opacity", 0));
      gridCount.textContent = "";
      if (s.mode === "full") {
        phaseLab.textContent = "backward through time: full trajectory";
        hops.forEach((h) => h.setAttribute("opacity", 0));
        const len = sweep.getTotalLength();
        sweep.setAttribute("opacity", 1);
        sweep.style.strokeDasharray = `${len}`;
        sweep.setAttribute("marker-end", "");
        backDot.setAttribute("opacity", 1);
        await new Promise((r) => V.tween(0, 1, 1500, (t) => {
          if (!ok()) return; t = V.clamp(t, 0, 1);
          sweep.style.strokeDashoffset = `${len * (1 - t)}`;
          const pt = sweep.getPointAtLength(len * t);
          backDot.setAttribute("cx", pt.x); backDot.setAttribute("cy", pt.y);
          rings.forEach((rg, i) => { if (nx(i) >= pt.x - 2 && rg.getAttribute("opacity") === "0") { rg.setAttribute("opacity", 0.55); anim(rg, [{ transform: "scale(.5)", opacity: 0 }, { transform: "none", opacity: 0.55 }], { duration: 420, fill: "none" }); } });
          gcells.forEach((c) => c.setAttribute("fill-opacity", 0.55 * t));
          gridCount.textContent = `${Math.round(96 * t)} / 96 scored, all at once`;
        }, r));
        sweep.style.strokeDasharray = ""; sweep.style.strokeDashoffset = ""; sweep.setAttribute("marker-end", arrBack);
        backDot.setAttribute("opacity", 0);
      } else {
        phaseLab.textContent = "backward through time: one step";
        sweep.setAttribute("opacity", 0);
        hops.forEach((h, i) => { h.setAttribute("opacity", 0.9); anim(h, [{ opacity: 0 }, { opacity: 0.9 }], { duration: 500, delay: i * 18 }); });
        await new Promise((r) => V.tween(0, 1, 700, (t) => {
          if (!ok()) return; t = V.clamp(t, 0, 1);
          gcells.forEach((c) => c.setAttribute("fill-opacity", 0.55 * t));
          rings.forEach((rg) => rg.setAttribute("opacity", 0.3 * t));
        }, r));
      }
      gridCount.textContent = "96 / 96 scored by one backward sweep";
    }
    async function play(fromStart) {
      const my = (s.run = (s.run || 0) + 1), ok = () => live() && my === s.run;
      [...nodes, ...rings, ...hops, ...roEls, matchLab, sweep].forEach(cancel);
      if (fromStart) {
        nodes.forEach((n) => { n.setAttribute("fill", C.bg); n.setAttribute("fill-opacity", 1); n.setAttribute("stroke", C.fg3); });
        roEls.forEach((g) => g.setAttribute("opacity", 0));
        sweep.setAttribute("opacity", 0); hops.forEach((h) => h.setAttribute("opacity", 0));
        rings.forEach((r) => r.setAttribute("opacity", 0));
        gcells.forEach((c) => c.setAttribute("fill-opacity", 0));
        gridCount.textContent = "";
        strip.forEach((c) => { c.bits = null; c.r.setAttribute("fill", C.fg); c.r.setAttribute("fill-opacity", 0.05); });
        matchLab.textContent = "";
        await forward(ok); if (!ok()) return;
      }
      await backward(ok); if (!ok()) return;
      setStrip(target(), true);
      setTimeout(() => {
        if (!ok()) return;
        matchLab.textContent = matchText(); anim(matchLab, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
        roEls.forEach((g, i) => { if (g.getAttribute("opacity") !== "1") { g.setAttribute("opacity", 1); anim(g, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: i * 120 }); } });
      }, V.reduced() ? 0 : 64 * 14 + 200);
      s.played = true;
    }
    function rerun() { if (V.reduced()) { finalState(); return; } matchLab.textContent = ""; play(false); }
    if (s.played || V.reduced()) finalState();
    else V.onVisible(body, () => { if (live()) play(true); });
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
      { key: "tasa_16_5", name: "TASA", sub: "four-layer groups, rolled" },
      { key: "layer_16_5", name: "Per-layer derivative", sub: "backprop through time", blue: true }
    ];
    const lgW = compact ? 0 : 178, klW = compact ? 0 : 150;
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
    V.el("span", { style: "font:12.5px var(--font-sans);color:var(--fg3)" }, lg, "per-layer row in blue · outlined: differs from the row above");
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
