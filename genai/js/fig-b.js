/* Figures 4–7 and 15: the swap experiment, the truncation horizon, finite differences vs the trajectory derivative,
   the prefill source, and the ladder of error measures. Numbers come from window.D (js/data.js) unless noted. */
(function () {
  const V = window.V, D = window.D;
  if (!V || !D) return;

  /* scoped styles */
  const css = `
  #fig-swap .note, #fig-horizon .note, #fig-diff .note, #fig-prefill .note { font: 12.5px/1.6 var(--font-sans); color: var(--fg3); margin: 8px 0 0; }
  #fig-swap .readout, #fig-horizon .readout, #fig-diff .readout { margin: 2px 0 10px; }
  #fig-diff .controls.below { margin: 12px 0 0; }
  #fig-diff { clear: right; }
  #fig-ladder .ladder-wrap { display: grid; grid-template-columns: 290px 1fr; gap: 24px; align-items: start; }
  #fig-ladder .ladder-wrap.compact { grid-template-columns: 1fr; gap: 10px; }
  #fig-ladder .rung { cursor: pointer; }
  #fig-ladder .rung:focus { outline: none; }
  #fig-ladder .rung:focus-visible .rung-hit { stroke: var(--c-ours); stroke-width: 2; }
  #fig-ladder .panel { font: 13.5px/1.65 var(--font-sans); color: var(--fg1); background: var(--bg2); border-radius: 10px; padding: 14px 16px 12px; min-height: 230px; }
  #fig-ladder .panel .lv { font: 12px var(--font-mono); letter-spacing: .1em; color: var(--fg3); text-transform: uppercase; }
  #fig-ladder .panel h4 { font: 600 16px/1.45 var(--font-sans); color: var(--fg); margin: 4px 0 10px; }
  #fig-ladder .panel dl { margin: 0; display: grid; grid-template-columns: 4.6em 1fr; gap: 4px 10px; }
  #fig-ladder .panel dt { color: var(--fg3); }
  #fig-ladder .panel dd { margin: 0; }
  #fig-ladder .panel .verdict { display: inline-block; margin-top: 10px; font-size: 12.5px; }
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const widthOf = (body, max) => Math.max(300, Math.min(body.clientWidth || max, max));
  const tickFmt = (x) => (x === 0 ? "0" : x.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""));
  const pill = (ok, yes = "pass", no = "fail") => `<span class="pill ${ok ? "pass" : "fail"}">${ok ? yes : no}</span>`;

  /* entrance animation, once on first view: marks tagged data-enter grow (x / y), draw on, or fade in, staggered by data-i */
  const EASE = "cubic-bezier(.22,.8,.26,1)";
  const tag = (kind, i) => ({ "data-enter": kind, "data-i": i });
  function enter(root) {
    root.querySelectorAll("[data-enter]").forEach((el) => {
      el.style.opacity = "";
      if (!el.animate) return;
      const kind = el.getAttribute("data-enter"), delay = 60 + (+el.getAttribute("data-i") || 0) * 75;
      if (kind === "x" || kind === "y") {
        el.style.transformBox = "fill-box"; el.style.transformOrigin = kind === "x" ? "left center" : "center bottom";
        el.animate([{ transform: kind === "x" ? "scaleX(0)" : "scaleY(0)" }, { transform: "none" }], { duration: 780, delay, easing: EASE, fill: "backwards" });
      } else if (kind === "draw" && el.getTotalLength && !el.getAttribute("stroke-dasharray")) {
        const L = el.getTotalLength();
        el.style.strokeDasharray = `${L}`;
        const a = el.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 900, delay, easing: EASE, fill: "backwards" });
        a.onfinish = () => { el.style.strokeDasharray = ""; };
      } else {
        const op = +(el.getAttribute("opacity") || 1);
        el.animate([{ opacity: 0 }, { opacity: op }], { duration: 650, delay, easing: EASE, fill: "backwards" });
      }
    });
  }
  function entrance(body, s) {
    if (s.entered || V.reduced()) return;
    body.querySelectorAll("[data-enter]").forEach((el) => { el.style.opacity = "0"; });
    V.onVisible(body, () => { s.entered = true; if (body.isConnected) enter(body); });
  }

  /* ------------------------------------------------------------------ Figure 4: the swap experiment */
  V.register("fig-swap", (body, s) => {
    s.mem = s.mem || "orig"; s.kv = s.kv || "comp";
    const W = widthOf(body, 660), compact = W < 600;
    const cells = D.swap.cells, gate = D.shortLong.longGate;
    const name = { orig: "original", comp: "compressed" };

    const ctr = V.controls(body);
    const lab1 = V.el("span", {}, ctr); V.el("span", { class: "muted", style: "margin-right:8px;color:var(--fg3)" }, lab1, "Inherited memory");
    V.segmented(lab1, [["orig", "Original"], ["comp", "Compressed"]], s.mem, (k) => { s.mem = k; draw(); }, "Inherited memory");
    const lab2 = V.el("span", {}, ctr); V.el("span", { style: "margin-right:8px;color:var(--fg3)" }, lab2, "Inherited KV");
    V.segmented(lab2, [["orig", "Original"], ["comp", "Compressed"]], s.kv, (k) => { s.kv = k; draw(); }, "Inherited KV");

    const out = V.el("div", { class: "readout" }, body);
    const holder = V.el("div", {}, body);
    V.el("p", { class: "note" }, body, "In all four cases the same 15.9 GB compressed model reads these states; only the source of the inherited memory and KV changes. Four real robot histories of 200k–225k tokens.");

    function draw() {
      const cur = cells[`${s.mem},${s.kv}`];
      out.innerHTML = `Memory ${name[s.mem]} · KV ${name[s.kv]} &nbsp;→&nbsp; <span class="big">${cur.toFixed(4)}</span> &nbsp;<span style="color:var(--fg3)">long-history gate ${gate}</span> ${pill(cur <= gate)}`;
      holder.innerHTML = "";
      const C = V.color;
      const rows = [["orig", "orig"], ["orig", "comp"], ["comp", "orig"], ["comp", "comp"]];
      const labW = compact ? 0 : 246, padR = compact ? 52 : 58, rowH = compact ? 44 : 30, top = compact ? 44 : 40;
      const barOff = compact ? 18 : 5;          // compact: the row label sits on its own line above the bar
      const chartH = top + rows.length * rowH + 30;
      const decH = 108;
      const H = chartH + decH;
      const svg = V.canvas(holder, W, H, "Swap experiment: KL of the four combinations and where the extra error comes from");
      const x = V.scale(0, 0.016, labW, W - padR);
      const yEnd = top + rows.length * rowH;
      [0, 0.004, 0.008, 0.012, 0.016].forEach((t) => {
        V.svg("line", { x1: x(t), x2: x(t), y1: top - 6, y2: yEnd, class: "grid", "stroke-width": 1 }, svg);
        V.text(svg, x(t), yEnd + 16, tickFmt(t), { class: "muted", "font-size": 11, "text-anchor": t === 0 && compact ? "start" : "middle" });
      });
      V.text(svg, labW, 12, "KL to the original model (nats per token)", { class: "muted", "font-size": 11.5 });
      const gx = x(gate);
      V.svg("line", { x1: gx, x2: gx, y1: top - 4, y2: yEnd, stroke: C.fg3, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
      V.text(svg, gx + 4, 30, "gate 0.0085", { class: "muted", "font-size": 11 });
      rows.forEach(([m, k], i) => {
        const y = top + i * rowH + barOff, v = cells[`${m},${k}`];
        const sel = m === s.mem && k === s.kv;
        const lab = `Memory ${name[m]} · KV ${name[k]}`;
        if (compact) V.text(svg, 0, y - 5, lab, { "font-size": 11.5, class: sel ? "" : "muted", "font-weight": sel ? 600 : 400 });
        else V.text(svg, labW - 10, y + 13, lab, { "font-size": 12.5, "text-anchor": "end", class: sel ? "" : "muted", "font-weight": sel ? 600 : 400 });
        V.hbar(svg, labW, y, x(v) - labW, 18, sel ? C.fg1 : C.base, 4, { opacity: sel ? 1 : 0.55, ...tag("x", i) });
        V.text(svg, x(v) + 6, y + 13, v.toFixed(4), { class: "mono" + (sel ? "" : " muted"), "font-size": 12 });
        const hit = V.svg("rect", { x: 0, y: y - barOff - 4, width: W, height: rowH, fill: "transparent" }, svg);
        V.hover(hit, `<b>${lab}</b><br>KL <span class="mono">${v.toFixed(6)}</span><br><span class="k">Long-history gate ${gate}: </span>${v <= gate ? "pass" : "fail"}`);
        hit.addEventListener("click", () => { s.mem = m; s.kv = k; V.remount("fig-swap"); });
      });

      // decomposition of the increase
      const y0 = chartH + 14;
      const inc = cells["comp,comp"] - cells["orig,orig"];
      V.text(svg, labW, y0, `Extra error ${inc.toFixed(4)} (0.0145 − 0.0064), split by source,`, { class: "muted", "font-size": 11.5 });
      V.text(svg, labW, y0 + 16, "averaged over both swap orders:", { class: "muted", "font-size": 11.5 });
      const bx = labW, bw = W - padR - labW, by = y0 + 28, bh = 22;
      const memW = bw * D.swap.memoryShare;
      V.svg("rect", { x: bx, y: by, width: memW - 1, height: bh, fill: C.gdn, rx: 3, ...tag("x", 5) }, svg);
      V.svg("rect", { x: bx + memW + 1, y: by, width: bw - memW - 1, height: bh, fill: C.kv, rx: 3, ...tag("fade", 8) }, svg);
      V.text(svg, bx + 8, by + 15.5, "memory 93%", { "font-size": 12.5, "font-weight": 600, style: "fill:#282828", ...tag("fade", 7) });
      V.text(svg, bx + bw + 6, by + 15.5, "KV 7%", { "font-size": 12.5 });
      if (!compact) V.text(svg, labW - 10, by + 15.5, "Source", { "font-size": 12.5, "text-anchor": "end", class: "muted" });
      V.text(svg, bx, by + bh + 18, `Memory share across the four histories: ${V.pct(D.swap.ci[0], 1)}–${V.pct(D.swap.ci[1], 1)}`, { class: "muted", "font-size": 11 });
      const h1 = V.svg("rect", { x: bx, y: by - 2, width: memW, height: bh + 4, fill: "transparent" }, svg);
      V.hover(h1, `<b>Carried in by the memory</b><br><span class="mono">93%</span> of the extra error<br><span class="k">Across histories: </span>${V.pct(D.swap.ci[0], 1)}–${V.pct(D.swap.ci[1], 1)}`);
      const h2 = V.svg("rect", { x: bx + memW, y: by - 2, width: bw - memW + 40, height: bh + 4, fill: "transparent" }, svg);
      V.hover(h2, `<b>Carried in by the KV</b><br><span class="mono">7%</span> of the extra error`);
    }
    draw();
    entrance(body, s);
  });

  /* ------------------------------------------------------------------ Figure 5: the truncation horizon */
  V.register("fig-horizon", (body, s) => {
    const Hs = [1, 64, 128, 256];
    if (s.hi === undefined) s.hi = 0;
    s.layer = s.layer || "fp32";
    const W = widthOf(body, 660), compact = W < 600;

    const ctr = V.controls(body);
    V.slider(ctr, { label: "First H steps only", min: 0, max: 3, step: 1, value: s.hi, format: (i) => `H = ${Hs[i]}`, onInput: (i) => { s.hi = i; draw(); } });
    V.segmented(ctr, [["fp32", "FP32 measured"], ["both", "Add BF16 rounding floor"]], s.layer, (k) => { s.layer = k; draw(); }, "Series");
    const out = V.el("div", { class: "readout" }, body);
    const holder = V.el("div", {}, body);

    function draw() {
      const C = V.color, H = Hs[s.hi];
      const pt = D.horizon.w6.find((p) => p[0] === H);
      out.innerHTML = `Ranking layers on the first <span class="mono">${H}</span> ${H === 1 ? "step" : "steps"} only: correlation with the 256-step ranking ρ = <span class="big">${pt[1].toFixed(3)}</span>`;
      holder.innerHTML = "";
      const leftW = compact ? W : Math.round(W * 0.62), rightW = compact ? W : W - leftW - 28;
      const chartH = 250, ampH = compact ? 190 : chartH;
      const svgH = compact ? chartH + ampH + 20 : chartH;
      const svg = V.canvas(holder, W, svgH, "Ranking agreement versus truncation horizon; error amplification");
      // left chart
      const pl = 44, pr = 22, pt0 = 22, pb = 40;
      const lx = V.scale(0, 8, pl, leftW - pr);          // log2 H
      const ly = V.scale(-0.1, 1.0, chartH - pb, pt0);
      [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
        V.svg("line", { x1: pl, x2: leftW - pr, y1: ly(t), y2: ly(t), class: "grid", "stroke-width": 1 }, svg);
        V.text(svg, pl - 8, ly(t) + 4, t.toFixed(2), { class: "muted", "font-size": 11, "text-anchor": "end" });
      });
      V.svg("line", { x1: pl, x2: leftW - pr, y1: ly(0), y2: ly(0), class: "axis", "stroke-width": 1 }, svg);
      [1, 4, 16, 64, 256].forEach((h) => V.text(svg, lx(Math.log2(h)), chartH - pb + 18, String(h), { class: "muted", "font-size": 11, "text-anchor": "middle" }));
      V.text(svg, (pl + leftW - pr) / 2, chartH - 6, "First H steps only (log scale)", { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
      V.text(svg, pl, 12, "Rank correlation with the 256-step ranking, ρ (6-bit)", { class: "muted", "font-size": 11.5 });
      // guide at selected H
      const gx = lx(Math.log2(H));
      V.svg("line", { x1: gx, x2: gx, y1: pt0, y2: chartH - pb, stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
      const series = [];
      if (s.layer === "both") series.push({ pts: D.horizon.w6Native, color: C.base, dash: "5 4", label: "With BF16 rounding floor", key: "native" });
      series.push({ pts: D.horizon.w6, color: C.ours, dash: null, label: "FP32 measured", key: "fp32" });
      series.forEach((ser) => {
        const d = ser.pts.map((p, i) => `${i ? "L" : "M"}${lx(Math.log2(p[0]))},${ly(p[1])}`).join(" ");
        V.svg("path", { d, fill: "none", stroke: ser.color, "stroke-width": 2, "stroke-dasharray": ser.dash || undefined, ...tag("draw", 0) }, svg);
        ser.pts.forEach((p) => {
          const cx = lx(Math.log2(p[0])), cy = ly(p[1]);
          const on = p[0] === H && ser.key === "fp32";
          V.svg("circle", { cx, cy, r: on ? 6 : 4.5, fill: ser.key === "fp32" ? C.ours : C.bg, stroke: on ? C.bg : ser.color, "stroke-width": on ? 2 : 1.5, ...tag("fade", 4 + ser.pts.indexOf(p) * 2) }, svg);
          const hit = V.svg("circle", { cx, cy, r: 13, fill: "transparent" }, svg);
          V.hover(hit, `<b>${ser.label}</b><br>First <span class="mono">${p[0]}</span> ${p[0] === 1 ? "step" : "steps"}: ρ = <span class="mono">${p[1].toFixed(3)}</span>`);
        });
      });
      // direct labels
      const p0 = D.horizon.w6[0], p1 = D.horizon.w6[1];
      const midR = p0[1] + (p1[1] - p0[1]) * 0.5;
      V.text(svg, lx(Math.log2(p1[0]) / 2), ly(midR) - 12, "FP32 measured", { "font-size": 12, "text-anchor": "middle" });
      if (s.layer === "both") {
        const n0 = D.horizon.w6Native[0];
        V.text(svg, lx(0) + 12, ly(-0.07), "With BF16 rounding floor (step 1: ρ = " + n0[1].toFixed(3) + ")", { "font-size": 11.5, class: "muted" });
      }
      // right: amplification bars
      const ox = compact ? 0 : leftW + 28, oy = compact ? chartH + 20 : 0;
      const g = V.svg("g", { transform: `translate(${ox},${oy})` }, svg);
      V.text(g, 0, 12, "Error amplification after", { class: "muted", "font-size": 11.5 });
      V.text(g, 0, 27, "256 rolled steps (1× = none)", { class: "muted", "font-size": 11.5 });
      const amps = [["4-bit", D.amplification.w4], ["6-bit", D.amplification.w6], ["8-bit", D.amplification.w8]];
      const ab = 40, at = 44, aw = rightW;
      const ay = V.scale(0, 8, ampH - ab, at);
      [0, 2, 4, 6, 8].forEach((t) => {
        V.svg("line", { x1: 26, x2: aw, y1: ay(t), y2: ay(t), class: "grid", "stroke-width": 1 }, g);
        V.text(g, 20, ay(t) + 4, `${t}×`, { class: "muted", "font-size": 11, "text-anchor": "end" });
      });
      V.svg("line", { x1: 26, x2: aw, y1: ay(1), y2: ay(1), stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "3 3" }, g);
      const slot = (aw - 34) / 3, bwid = Math.min(40, slot * 0.55);
      amps.forEach(([lab, v], i) => {
        const cx = 34 + slot * (i + 0.5);
        V.bar(g, cx - bwid / 2, ay(v), bwid, ay(0) - ay(v), C.gdn, 4, tag("y", 2 + i * 1.5));
        V.text(g, cx, ay(v) - 6, `${v.toFixed(2)}×`, { class: "mono", "font-size": 12, "text-anchor": "middle" });
        V.text(g, cx, ampH - ab + 16, lab, { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
        const hit = V.svg("rect", { x: cx - slot / 2, y: at, width: slot, height: ampH - ab - at, fill: "transparent" }, g);
        V.hover(hit, `<b>${lab}</b><br>After 256 rolled steps the error is <span class="mono">${v.toFixed(2)}×</span> the clean-predecessor error<br><span class="k">(FP32 activations, rounding floor removed)</span>`);
      });
    }
    draw();
    entrance(body, s);
  });

  /* ------------------------------------------------------------------ Figure 6: finite differences vs the derivative */
  V.register("fig-diff", (body, s) => {
    const c = D.derivative.cost;
    const perSeq = c.tasaSeqTotal / c.tasaArms;                    // 1.244 GPU-min per candidate (native roll-outs)
    const perPar = (c.parallelTotal96 - c.loadMin) / c.tasaArms;    // per candidate after the parallel teacher-forced pass
    const seq = (n) => perSeq * n, par = (n) => c.loadMin + perPar * n, der = () => c.derivFlat;
    const cross = (c.derivFlat - c.loadMin) / perPar;               // where the parallel per-candidate line meets the flat derivative
    const NMIN = 32, NMAX = 1500;
    s.logn = s.logn ?? Math.log(384);
    s.trunc = s.trunc || "full";
    const W = widthOf(body, 960), compact = W < 600;

    const ctr = V.controls(body);
    V.slider(ctr, { label: "Candidates n", min: Math.log(NMIN), max: Math.log(NMAX), step: 0.01, value: s.logn,
      format: (v) => `n = ${V.int(Math.exp(v))}`, onInput: (v) => { s.logn = v; draw(); } });
    const out = V.el("div", { class: "readout" }, body);
    const holder = V.el("div", {}, body);
    const ctr2 = V.el("div", { class: "controls below" }, body);
    V.el("span", { style: "color:var(--fg3)" }, ctr2, "Truncation");
    const tOut = V.el("span", { class: "readout" }, null);
    V.segmented(ctr2, [["one", "Truncate to 1 step"], ["full", "Full 256 steps"]], s.trunc, (k) => { s.trunc = k; drawTrunc(); }, "Truncation");
    ctr2.appendChild(tOut);
    function drawTrunc() {
      tOut.innerHTML = s.trunc === "one"
        ? `→ the layout is identical to the <b>single-step error rule</b>’s (<span class="mono">${D.derivative.truncSameMaps}</span> budgets)`
        : `→ the layout is identical to the <b>roll-outs</b>’ (<span class="mono">${D.derivative.sameMaps}</span> budgets)`;
    }
    drawTrunc();
    V.el("p", { class: "note" }, body, "Filled dots are measured; dashed lines are extrapolated linearly from the per-candidate cost (estimates by proportion: sequential roll-outs beyond n = 96, the parallel version at any n ≠ 96). The derivative's cost does not depend on the partition: one pass covers every layer and every precision.");

    function draw() {
      const C = V.color, n = Math.exp(s.logn);
      out.innerHTML = `n = <span class="mono">${V.int(n)}</span>: sequential roll-outs ≈ <span class="mono">${V.int(seq(n))}</span> · parallelized ≈ <span class="mono">${V.int(par(n))}</span> · derivative <span class="big">${c.derivFlat}</span> GPU-minutes`;
      holder.innerHTML = "";
      const leftW = compact ? W : Math.round(W * 0.56), gapX = 40, rightW = compact ? W : W - leftW - gapX;
      const chartH = 300;
      const svg = V.canvas(holder, W, compact ? chartH * 2 + 30 : chartH, "Cost comparison and the error of per-layer allocation");
      // ---- left: cost vs n (log-log)
      const pl = 48, pr = compact ? 70 : 96, pt = 36, pb = 42;
      const lx = V.scale(Math.log(NMIN), Math.log(NMAX), pl, leftW - pr);
      const ly = V.scale(Math.log(5), Math.log(2500), chartH - pb, pt);
      const X = (v) => lx(Math.log(v)), Y = (v) => ly(Math.log(v));
      [10, 30, 100, 300, 1000].forEach((t) => {
        V.svg("line", { x1: pl, x2: leftW - pr, y1: Y(t), y2: Y(t), class: "grid", "stroke-width": 1 }, svg);
        V.text(svg, pl - 8, Y(t) + 4, String(t), { class: "muted", "font-size": 11, "text-anchor": "end" });
      });
      [32, 100, 300, 1000].forEach((t) => V.text(svg, X(t), chartH - pb + 17, V.int(t), { class: "muted", "font-size": 11, "text-anchor": "middle" }));
      V.text(svg, pl, 13, "GPU-minutes to obtain one layout (log scale)", { class: "muted", "font-size": 11.5 });
      V.text(svg, (pl + leftW - pr) / 2, chartH - 6, "Candidates n (layer groups × precisions, log scale)", { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
      // markers
      [[96, "4-layer groups"], [384, "per layer"], [1200, "per projection"]].forEach(([m, lab]) => {
        V.svg("line", { x1: X(m), x2: X(m), y1: pt, y2: chartH - pb, stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
        V.text(svg, X(m) + 4, pt - 6, lab, { class: "muted", "font-size": 11 });
      });
      // lines
      const path = (f) => { const pts = []; for (let i = 0; i <= 60; i++) { const v = Math.exp(Math.log(NMIN) + (Math.log(NMAX) - Math.log(NMIN)) * i / 60); pts.push(`${i ? "L" : "M"}${X(v)},${Y(f(v))}`); } return pts.join(" "); };
      V.svg("path", { d: path(seq), fill: "none", stroke: C.fg3, "stroke-width": 2, "stroke-dasharray": "6 4", ...tag("fade", 1) }, svg);
      V.svg("path", { d: path(par), fill: "none", stroke: C.base, "stroke-width": 2, "stroke-dasharray": "2 3", ...tag("fade", 2) }, svg);
      V.svg("path", { d: path(der), fill: "none", stroke: C.ours, "stroke-width": 2, ...tag("draw", 0) }, svg);
      // measured dots
      const dots = [
        [96, seq(96), C.fg3, `<b>Finite differences · sequential roll-outs (as run)</b><br>96 candidates: <span class="mono">${c.tasaSeqTotal}</span> GPU-minutes (measured)`],
        [96, c.parallelTotal96, C.base, `<b>Finite differences · parallelized</b><br>96 candidates: <span class="mono">${c.parallelTotal96}</span> GPU-minutes (measured)`],
        [96, c.derivFlat, C.ours, `<b>Derivative (backpropagation)</b><br><span class="mono">${c.derivFlat}</span> GPU-minutes (measured); any partition in one pass`]
      ];
      dots.forEach(([nx, v, col, tip]) => {
        V.svg("circle", { cx: X(nx), cy: Y(v), r: 5, fill: col, stroke: C.bg, "stroke-width": 2, ...tag("fade", 6) }, svg);
        V.hover(V.svg("circle", { cx: X(nx), cy: Y(v), r: 13, fill: "transparent" }, svg), tip);
      });
      // crossover of the parallel line and the derivative
      V.svg("circle", { cx: X(cross), cy: Y(c.derivFlat), r: 3.5, fill: C.bg, stroke: C.fg3, "stroke-width": 1.5 }, svg);
      V.hover(V.svg("circle", { cx: X(cross), cy: Y(c.derivFlat), r: 11, fill: "transparent" }, svg),
        `<b>Crossover (extrapolated)</b><br>Beyond n ≈ <span class="mono">${V.int(cross)}</span> candidates the derivative is cheaper than parallelized per-candidate perturbation`);
      // current n
      const cx = X(n);
      V.svg("line", { x1: cx, x2: cx, y1: pt, y2: chartH - pb, stroke: C.fg1, "stroke-width": 1 }, svg);
      [[seq(n), C.fg3], [par(n), C.base], [der(n), C.ours]].forEach(([v, col]) => {
        if (v < 5 || v > 2500) return;
        V.svg("circle", { cx, cy: Y(v), r: 3.5, fill: col }, svg);
      });
      // direct labels at the right end
      const ex = leftW - pr + 6;
      const labs = [[seq(NMAX), "sequential"], [par(NMAX), "parallelized"], [der(NMAX), "derivative"]];
      const lyv = labs.map(([v]) => Math.min(Math.max(Y(Math.min(v, 2500)), pt + 10), chartH - pb));
      if (Math.abs(lyv[1] - lyv[2]) < 14) lyv[1] = lyv[2] - 14;
      labs.forEach(([, lab], i) => V.text(svg, ex, lyv[i] + 4, lab, { "font-size": 12, class: i === 2 ? "" : "muted", "font-weight": i === 2 ? 600 : 400 }));
      if (seq(NMAX) > 2500) V.text(svg, ex, pt + 20, "(≈ " + V.int(seq(NMAX)) + ")", { class: "muted", "font-size": 10.5 });

      // ---- right: per-layer vs grouped KL
      const ox = compact ? 0 : leftW + gapX, oy = compact ? chartH + 30 : 0;
      const g = V.svg("g", { transform: `translate(${ox},${oy})` }, svg);
      const rl = 46, rr = 8, rt = 46, rb = 42;
      V.text(g, 0, 13, "Error at equal bytes (KL, eight real long histories)", { class: "muted", "font-size": 11.5 });
      // legend
      const lgY = 30;
      V.svg("rect", { x: 0, y: lgY - 9, width: 10, height: 10, rx: 2, fill: C.base }, g); V.text(g, 15, lgY, "4-layer groups (roll-outs)", { "font-size": 11.5 });
      V.svg("rect", { x: 162, y: lgY - 9, width: 10, height: 10, rx: 2, fill: C.ours }, g); V.text(g, 177, lgY, "TASA, per layer", { "font-size": 11.5 });
      const gy = V.scale(0, 0.012, chartH - rb, rt);
      [0, 0.004, 0.008, 0.012].forEach((t) => {
        V.svg("line", { x1: rl, x2: rightW - rr, y1: gy(t), y2: gy(t), class: "grid", "stroke-width": 1 }, g);
        V.text(g, rl - 8, gy(t) + 4, tickFmt(t), { class: "muted", "font-size": 11, "text-anchor": "end" });
      });
      const gateY = gy(D.shortLong.longGate);
      V.svg("line", { x1: rl, x2: rightW - rr, y1: gateY, y2: gateY, stroke: C.fg3, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, g);
      V.text(g, rightW - rr, gateY - 5, "long-history gate 0.0085", { class: "muted", "font-size": 10.5, "text-anchor": "end" });
      const rows = D.derivative.perLayer;
      const slot = (rightW - rr - rl) / rows.length, bw = Math.min(34, slot * 0.3);
      rows.forEach((r, i) => {
        const cx0 = rl + slot * (i + 0.5);
        const red = 1 - r.layer / r.grouped;
        const redTag = red > 0.02 ? `−${Math.round(red * 100)}%` : "tie";
        const bars = [[r.grouped, C.base, "4-layer groups (roll-outs)", r.prospGrouped], [r.layer, C.ours, "TASA, per layer", r.prospLayer]];
        bars.forEach(([v, col, lab, pv], j) => {
          const x0 = cx0 - bw - 1 + j * (bw + 2);
          V.bar(g, x0, gy(v), bw, gy(0) - gy(v), col, 4, tag("y", 2 + i * 2 + j));
          const hit = V.svg("rect", { x: x0 - 2, y: rt, width: bw + 4, height: gy(0) - rt, fill: "transparent" }, g);
          V.hover(hit, `<b>${r.budget} · ${lab}</b><br>KL over 8 histories <span class="mono">${v.toFixed(6)}</span><br><span class="k">4 unseen tasks: </span><span class="mono">${pv.toFixed(6)}</span><br><span class="k">Ratio (4-layer ÷ per-layer), 95% CI: </span><span class="mono">${r.ci[0].toFixed(3)}–${r.ci[1].toFixed(3)}</span>`);
        });
        V.text(g, cx0, gy(Math.max(r.grouped, r.layer)) - 8, redTag, { class: "mono", "font-size": 12, "text-anchor": "middle", "font-weight": 600, ...tag("fade", 9 + i) });
        V.text(g, cx0, chartH - rb + 17, r.budget, { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
      });
      V.text(g, (rl + rightW - rr) / 2, chartH - 6, "Budget (deployed: 18.76 GB)", { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
    }
    draw();
    entrance(body, s);
  });

  /* ------------------------------------------------------------------ Figure 7: the source of the prefill weights */
  V.register("fig-prefill", (body, s) => {
    const P = D.prefill, C = V.color;
    const W = widthOf(body, 660), compact = W < 600;
    const rows = [
      ["From the original weights", P.original, C.ours],
      ["From the compressed weights", P.recompressed, C.base]
    ];
    // columns: label | KL bar | top-1 on a 95–98% scale | gate verdict | compute time
    const col = compact
      ? { lab: 0, kl0: 0, kl1: W * 0.40, t0: W * 0.54, t1: W - 8, pill: 0, time: 62 }
      : { lab: 188, kl0: 200, kl1: 318, t0: 382, t1: 494, pill: 512, time: 576 };
    const rowH = compact ? 104 : 64, top = 34;
    const H = top + rows.length * rowH + (compact ? 0 : 14);
    const svg = V.canvas(body, W, H, "Two sources of the FP8 prefill weights: error, agreement and compute time");
    const kx = V.scale(0, 0.02, col.kl0, col.kl1);
    const tx = V.scale(95, 98, col.t0, col.t1);
    V.text(svg, col.kl0, 14, "KL to the original", { class: "muted", "font-size": 11.5 });
    V.text(svg, col.t0, 14, compact ? "Top-1 agreement (gate 97%)" : "Top-1 agreement", { class: "muted", "font-size": 11.5 });
    if (!compact) {
      V.text(svg, col.pill, 14, "Gate 97%", { class: "muted", "font-size": 11.5 });
      V.text(svg, col.time, 14, "Compute", { class: "muted", "font-size": 11.5 });
    }
    rows.forEach(([lab, r, color], i) => {
      const y = top + i * rowH + (compact ? 22 : 6);
      if (compact) V.text(svg, 0, y - 10, lab, { "font-size": 12.5, "font-weight": 600 });
      else V.text(svg, col.lab, y + 14, lab, { "font-size": 12.5, "text-anchor": "end", "font-weight": i === 0 ? 600 : 400 });
      V.hbar(svg, col.kl0, y, kx(r.kl) - col.kl0, 20, color, 4, tag("x", i * 2));
      V.text(svg, kx(r.kl) + 6, y + 14, r.kl.toFixed(4), { class: "mono", "font-size": 12 });
      // top-1 on its scale, with the 97% gate
      V.svg("line", { x1: tx(95), x2: tx(98), y1: y + 10, y2: y + 10, class: "grid", "stroke-width": 1 }, svg);
      V.svg("line", { x1: tx(P.gate), x2: tx(P.gate), y1: y + 1, y2: y + 19, stroke: C.fg3, "stroke-width": 1.2, "stroke-dasharray": "3 2" }, svg);
      V.svg("circle", { cx: tx(r.top1), cy: y + 10, r: 6, fill: color, stroke: C.bg, "stroke-width": 2, ...tag("fade", 3 + i * 2) }, svg);
      V.text(svg, tx(r.top1), y + 34, `${r.top1.toFixed(2)}%`, { class: "mono", "font-size": 12, "text-anchor": "middle" });
      const ok = r.top1 >= P.gate;
      const vy = compact ? y + 50 : y - 1;
      const fo = V.svg("foreignObject", { x: col.pill, y: vy, width: compact ? W : 150, height: 24 }, svg);
      const div = document.createElement("div");
      div.style.cssText = "font:12px var(--font-sans);color:var(--fg1);white-space:nowrap;display:flex;gap:" + (compact ? "10px" : "18px") + ";align-items:center";
      div.innerHTML = `${pill(ok)}<span style="font-family:var(--font-mono)">${r.ms.toFixed(2)} ms</span>${compact ? '<span style="color:var(--fg3)">compute time</span>' : ""}`;
      fo.appendChild(div);
      const hit = V.svg("rect", { x: 0, y: y - (compact ? 22 : 8), width: W, height: rowH - 6, fill: "transparent" }, svg);
      V.hover(hit, `<b>${lab}</b><br>KL <span class="mono">${r.kl}</span><br>Top-1 agreement <span class="mono">${r.top1}%</span> (gate 97%: ${ok ? "pass" : "fail"})<br>Compute time for 8,192 rows <span class="mono">${r.ms} ms</span>`);
    });
    if (!compact) [95, 96, 97, 98].forEach((t) => V.text(svg, tx(t), H - 2, `${t}%`, { class: "muted", "font-size": 10.5, "text-anchor": "middle" }));
    V.el("p", { class: "note" }, body, `Both sources cost almost the same compute (${P.original.ms} vs ${P.recompressed.ms} ms), yet the error differs twofold. The prefill weights made from the original model also bring a ${P.speedup}× speedup on their own.`);
    entrance(body, s);
  });

  /* ------------------------------------------------------------------ Figure 15: the ladder of rulers */
  V.register("fig-ladder", (body, s) => {
    if (s.rung === undefined) s.rung = 0;
    const W = widthOf(body, 660), compact = W < 600;
    const rungs = [
      { lv: "Rung 1", short: "Weight error", name: "Weight error (a statistical proxy)",
        sees: "How much each layer's weights change when quantized, e.g. activation-weighted diagonal Hessian sensitivity.",
        misses: "How the error rolls once it is written into the memory.",
        data: "Its rank correlation with the true accumulated error is only −0.07; at the same 18.76 GB, allocating by it leaves 1.65× the error of allocating by the trajectory.",
        verdict: ["fail", "fails"] },
      { lv: "Rung 2", short: "Single-step output error", name: "Single-step output error (≈ teacher forcing)",
        sees: "How far the next-token distribution moves after compression, with a clean predecessor at every step.",
        misses: "The amplification as the memory carries the error forward.",
        data: "Ties the trajectory score at the deployed 18.76 GB budget (0.97–1.004×); at the tighter 16.5 GB, the trajectory score is about 10% better.",
        verdict: ["mid", "partly enough"] },
      { lv: "Rung 3", short: "Trajectory-accumulated error", name: "Trajectory-accumulated output error (TASA)",
        sees: "The 6–7× amplification through the memory; 82% of the error arrives via the memory.",
        misses: "The tokens are fixed during evaluation, so it cannot see one word changing the whole line of reasoning that follows.",
        data: "1.65× lower error than weight statistics at equal bytes; one derivative along the trajectory computes it, and truncating that to one step falls back to rung 2.",
        verdict: ["pass", "catches the memory"] },
      { lv: "Rung 4", short: "Robot task success", name: "Robot task success (the real target)",
        sees: "Whether the model's behavior actually changed.",
        misses: "It is the most expensive: the robot has to actually run 200 tasks.",
        data: "Ours 143 / 200, production 145 / 200 (p = 0.86); deployments with nearly the same KL differ by up to 15 tasks.",
        verdict: ["pass", "the real target"] }
    ];
    const wrap = V.el("div", { class: "ladder-wrap" + (compact ? " compact" : "") }, body);
    const svgHost = V.el("div", {}, wrap);
    const panel = V.el("div", { class: "panel", "aria-live": "polite" }, wrap);
    const LW = compact ? W : 290, LH = compact ? 250 : 300;
    const svg = V.canvas(svgHost, LW, LH, "Four rulers for whether the model changed");
    const C = V.color;
    const railL = compact ? 40 : 22, railR = compact ? LW - 44 : 236, top = 20, bot = LH - 24;
    V.svg("line", { x1: railL, x2: railL, y1: bot + 6, y2: top - 6, stroke: C.fg5, "stroke-width": 2, ...tag("draw", 0) }, svg);
    V.svg("line", { x1: railR, x2: railR, y1: bot + 6, y2: top - 6, stroke: C.fg5, "stroke-width": 2, ...tag("draw", 0) }, svg);
    // arrow
    const ax = railR + 18;
    V.svg("defs", {}, svg).innerHTML = `<marker id="lad-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.fg3}"/></marker>`;
    V.svg("line", { x1: ax, x2: ax, y1: bot, y2: top + 4, stroke: C.fg3, "stroke-width": 1.2, "marker-end": "url(#lad-arrow)" }, svg);
    const at = V.text(svg, ax + 12, (top + bot) / 2, "Closer to the real target", { class: "muted", "font-size": 11.5, "text-anchor": "middle", transform: `rotate(-90 ${ax + 12} ${(top + bot) / 2})` });
    at.setAttribute("dominant-baseline", "middle");
    const step = (bot - top) / (rungs.length - 1);
    function show() {
      const r = rungs[s.rung];
      const vcls = r.verdict[0] === "fail" ? "fail" : r.verdict[0] === "pass" ? "pass" : "";
      panel.innerHTML = `<div class="lv">${r.lv}</div><h4>${r.name}</h4>
        <dl><dt>Sees</dt><dd>${r.sees}</dd><dt>Misses</dt><dd>${r.misses}</dd><dt>Data</dt><dd>${r.data}</dd></dl>
        <span class="verdict"><span class="pill ${vcls}" ${vcls ? "" : 'style="background:var(--hl);color:var(--fg1)"'}>${r.verdict[1]}</span></span>`;
      rungs.forEach((_, i) => {
        const gEl = svg.querySelector(`[data-rung="${i}"]`);
        if (!gEl) return;
        const on = i === s.rung;
        gEl.querySelector(".rung-bar").setAttribute("stroke", on ? C.fg : C.fg5);
        gEl.querySelector(".rung-bar").setAttribute("stroke-width", on ? 4 : 2.5);
        gEl.querySelector(".rung-lab").setAttribute("class", "rung-lab" + (on ? "" : " muted"));
        gEl.querySelector(".rung-lab").setAttribute("font-weight", on ? 600 : 400);
      });
    }
    rungs.forEach((r, i) => {
      const y = bot - i * step;
      const gEl = V.svg("g", { class: "rung", "data-rung": i, tabindex: 0, role: "button", "aria-label": `${r.lv}: ${r.name}`, ...tag("fade", 3 + i * 2) }, svg);
      V.svg("rect", { class: "rung-hit", x: railL - 10, y: y - 22, width: railR - railL + 20, height: 40, fill: "transparent", rx: 6 }, gEl);
      V.svg("line", { class: "rung-bar", x1: railL, x2: railR, y1: y, y2: y, "stroke-linecap": "round" }, gEl);
      const short = r.short;
      V.text(gEl, (railL + railR) / 2, y - 8, short, { class: "rung-lab", "font-size": 12.5, "text-anchor": "middle" });
      const pick = () => { s.rung = i; show(); };
      gEl.addEventListener("click", pick);
      gEl.addEventListener("focus", pick);
      gEl.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    show();
    entrance(body, s);
  });
})();
