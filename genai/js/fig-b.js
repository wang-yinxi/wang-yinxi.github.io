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
  #fig-ladder .ladder-wrap { display: grid; grid-template-columns: 250px 1fr; gap: 24px; align-items: start; }
  #fig-ladder .ladder-wrap.compact { grid-template-columns: 1fr; gap: 10px; }
  #fig-ladder .rung { cursor: pointer; }
  #fig-ladder .rung:focus { outline: none; }
  #fig-ladder .rung:focus-visible .rung-hit { stroke: var(--c-ours); stroke-width: 2; }
  #fig-ladder .panel { font: 13.5px/1.65 var(--font-sans); color: var(--fg1); background: var(--bg2); border-radius: 10px; padding: 14px 16px 12px; min-height: 230px; }
  #fig-ladder .panel .lv { font: 12px var(--font-mono); letter-spacing: .1em; color: var(--fg3); text-transform: uppercase; }
  #fig-ladder .panel h4 { font: 600 16px/1.45 var(--font-sans); color: var(--fg); margin: 4px 0 10px; }
  #fig-ladder .panel dl { margin: 0; display: grid; grid-template-columns: 4.2em 1fr; gap: 4px 10px; }
  #fig-ladder .panel dt { color: var(--fg3); }
  #fig-ladder .panel dd { margin: 0; }
  #fig-ladder .panel .verdict { display: inline-block; margin-top: 10px; font-size: 12.5px; }
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const widthOf = (body, max) => Math.max(300, Math.min(body.clientWidth || max, max));
  const tickFmt = (x) => (x === 0 ? "0" : x.toFixed(4).replace(/0+$/, "").replace(/\.$/, ""));
  const pill = (ok, yes = "过", no = "不过") => `<span class="pill ${ok ? "pass" : "fail"}">${ok ? yes : no}</span>`;

  /* ------------------------------------------------------------------ 图 4 交换实验 */
  V.register("fig-swap", (body, s) => {
    s.mem = s.mem || "orig"; s.kv = s.kv || "comp";
    const W = widthOf(body, 660), compact = W < 600;
    const cells = D.swap.cells, gate = D.shortLong.longGate;
    const name = { orig: "原版", comp: "压缩版" };

    const ctr = V.controls(body);
    const lab1 = V.el("span", {}, ctr); V.el("span", { class: "muted", style: "margin-right:8px;color:var(--fg3)" }, lab1, "带进来的记忆");
    V.segmented(lab1, [["orig", "原版"], ["comp", "压缩版"]], s.mem, (k) => { s.mem = k; draw(); }, "带进来的记忆");
    const lab2 = V.el("span", {}, ctr); V.el("span", { style: "margin-right:8px;color:var(--fg3)" }, lab2, "带进来的 KV");
    V.segmented(lab2, [["orig", "原版"], ["comp", "压缩版"]], s.kv, (k) => { s.kv = k; draw(); }, "带进来的 KV");

    const out = V.el("div", { class: "readout" }, body);
    const holder = V.el("div", {}, body);
    V.el("p", { class: "note" }, body, "四种情况里，读这些状态的都是同一个 15.9 GB 的压缩模型；变的只是它从前面带进来的记忆和 KV 由谁算出来。4 段 20 万–22.5 万 token 的真实机器人历史。");

    function draw() {
      const cur = cells[`${s.mem},${s.kv}`];
      out.innerHTML = `记忆 ${name[s.mem]} · KV ${name[s.kv]}　→　<span class="big">${cur.toFixed(4)}</span>　<span style="color:var(--fg3)">长历史门限 ${gate}</span> ${pill(cur <= gate)}`;
      holder.innerHTML = "";
      const C = V.color;
      const rows = [["orig", "orig"], ["orig", "comp"], ["comp", "orig"], ["comp", "comp"]];
      const labW = compact ? 0 : 160, padR = compact ? 52 : 70, rowH = compact ? 44 : 30, top = compact ? 44 : 24;
      const barOff = compact ? 18 : 5;          // compact: the row label sits on its own line above the bar
      const chartH = top + rows.length * rowH + 30;
      const decH = compact ? 108 : 92;
      const H = chartH + decH;
      const svg = V.canvas(holder, W, H, "交换实验：四种组合的 KL 与误差分解");
      const x = V.scale(0, 0.016, labW, W - padR);
      const yEnd = top + rows.length * rowH;
      [0, 0.004, 0.008, 0.012, 0.016].forEach((t) => {
        V.svg("line", { x1: x(t), x2: x(t), y1: top - 6, y2: yEnd, class: "grid", "stroke-width": 1 }, svg);
        V.text(svg, x(t), yEnd + 16, tickFmt(t), { class: "muted", "font-size": 11, "text-anchor": t === 0 && compact ? "start" : "middle" });
      });
      V.text(svg, labW, compact ? 12 : top - 10, "和原模型的差距（KL，nats / 词）", { class: "muted", "font-size": 11.5 });
      const gx = x(gate);
      V.svg("line", { x1: gx, x2: gx, y1: top - 4, y2: yEnd, stroke: C.fg3, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
      V.text(svg, gx + 4, compact ? 30 : top - 10, "门限 0.0085", { class: "muted", "font-size": 11 });
      rows.forEach(([m, k], i) => {
        const y = top + i * rowH + barOff, v = cells[`${m},${k}`];
        const sel = m === s.mem && k === s.kv;
        const lab = `记忆 ${name[m]} · KV ${name[k]}`;
        if (compact) V.text(svg, 0, y - 5, lab, { "font-size": 11.5, class: sel ? "" : "muted", "font-weight": sel ? 600 : 400 });
        else V.text(svg, labW - 10, y + 13, lab, { "font-size": 12.5, "text-anchor": "end", class: sel ? "" : "muted", "font-weight": sel ? 600 : 400 });
        V.hbar(svg, labW, y, x(v) - labW, 18, sel ? C.fg1 : C.base, 4, { opacity: sel ? 1 : 0.55 });
        V.text(svg, x(v) + 6, y + 13, v.toFixed(4), { class: "mono" + (sel ? "" : " muted"), "font-size": 12 });
        const hit = V.svg("rect", { x: 0, y: y - barOff - 4, width: W, height: rowH, fill: "transparent" }, svg);
        V.hover(hit, `<b>${lab}</b><br>KL <span class="mono">${v.toFixed(6)}</span><br><span class="k">长历史门限 ${gate}：</span>${v <= gate ? "过" : "不过"}`);
        hit.addEventListener("click", () => { s.mem = m; s.kv = k; V.remount("fig-swap"); });
      });

      // decomposition of the increase
      const y0 = chartH + 14;
      const inc = cells["comp,comp"] - cells["orig,orig"];
      if (compact) {
        V.text(svg, 0, y0, `多出来的误差 ${inc.toFixed(4)}（0.0145 − 0.0064）`, { class: "muted", "font-size": 11.5 });
        V.text(svg, 0, y0 + 16, "按两种交换顺序平均后的来源：", { class: "muted", "font-size": 11.5 });
      } else {
        V.text(svg, labW, y0, `多出来的误差 ${inc.toFixed(4)}（0.0145 − 0.0064），按两种交换顺序平均后的来源：`, { class: "muted", "font-size": 11.5 });
      }
      const bx = labW, bw = W - padR - labW, by = y0 + (compact ? 28 : 12), bh = 22;
      const memW = bw * D.swap.memoryShare;
      V.svg("rect", { x: bx, y: by, width: memW - 1, height: bh, fill: C.gdn, rx: 3 }, svg);
      V.svg("rect", { x: bx + memW + 1, y: by, width: bw - memW - 1, height: bh, fill: C.kv, rx: 3 }, svg);
      V.text(svg, bx + 8, by + 15.5, "记忆 93%", { "font-size": 12.5, "font-weight": 600, style: "fill:#282828" });
      V.text(svg, bx + bw + 6, by + 15.5, "KV 7%", { "font-size": 12.5 });
      if (!compact) V.text(svg, labW - 10, by + 15.5, "误差来源", { "font-size": 12.5, "text-anchor": "end", class: "muted" });
      V.text(svg, bx, by + bh + 18, `4 段历史上记忆的份额在 ${V.pct(D.swap.ci[0], 1)}–${V.pct(D.swap.ci[1], 1)} 之间`, { class: "muted", "font-size": 11 });
      const h1 = V.svg("rect", { x: bx, y: by - 2, width: memW, height: bh + 4, fill: "transparent" }, svg);
      V.hover(h1, `<b>经由记忆带进来</b><br>占多出来误差的 <span class="mono">93%</span><br><span class="k">各段历史：</span>${V.pct(D.swap.ci[0], 1)}–${V.pct(D.swap.ci[1], 1)}`);
      const h2 = V.svg("rect", { x: bx + memW, y: by - 2, width: bw - memW + 40, height: bh + 4, fill: "transparent" }, svg);
      V.hover(h2, `<b>经由 KV 带进来</b><br>占多出来误差的 <span class="mono">7%</span>`);
    }
    draw();
  });

  /* ------------------------------------------------------------------ 图 5 截断长度 */
  V.register("fig-horizon", (body, s) => {
    const Hs = [1, 64, 128, 256];
    if (s.hi === undefined) s.hi = 0;
    s.layer = s.layer || "fp32";
    const W = widthOf(body, 660), compact = W < 600;

    const ctr = V.controls(body);
    V.slider(ctr, { label: "只看前 H 步", min: 0, max: 3, step: 1, value: s.hi, format: (i) => `H = ${Hs[i]}`, onInput: (i) => { s.hi = i; draw(); } });
    V.segmented(ctr, [["fp32", "FP32 实测"], ["both", "叠加含 BF16 底噪的版本"]], s.layer, (k) => { s.layer = k; draw(); }, "显示序列");
    const out = V.el("div", { class: "readout" }, body);
    const holder = V.el("div", {}, body);

    function draw() {
      const C = V.color, H = Hs[s.hi];
      const pt = D.horizon.w6.find((p) => p[0] === H);
      out.innerHTML = `只看前 <span class="mono">${H}</span> 步给各层排序：和看满 256 步的排序，相关性 ρ = <span class="big">${pt[1].toFixed(3)}</span>`;
      holder.innerHTML = "";
      const leftW = compact ? W : Math.round(W * 0.62), rightW = compact ? W : W - leftW - 28;
      const chartH = 250, ampH = compact ? 190 : chartH;
      const svgH = compact ? chartH + ampH + 20 : chartH;
      const svg = V.canvas(holder, W, svgH, "排序一致性随截断长度变化；误差放大倍数");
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
      V.text(svg, (pl + leftW - pr) / 2, chartH - 6, "只看前 H 步（对数刻度）", { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
      V.text(svg, pl, 12, "与 256 步排序的相关性 ρ（6 比特）", { class: "muted", "font-size": 11.5 });
      // guide at selected H
      const gx = lx(Math.log2(H));
      V.svg("line", { x1: gx, x2: gx, y1: pt0, y2: chartH - pb, stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
      const series = [];
      if (s.layer === "both") series.push({ pts: D.horizon.w6Native, color: C.base, dash: "5 4", label: "含 BF16 舍入底噪", key: "native" });
      series.push({ pts: D.horizon.w6, color: C.ours, dash: null, label: "FP32 实测", key: "fp32" });
      series.forEach((ser) => {
        const d = ser.pts.map((p, i) => `${i ? "L" : "M"}${lx(Math.log2(p[0]))},${ly(p[1])}`).join(" ");
        V.svg("path", { d, fill: "none", stroke: ser.color, "stroke-width": 2, "stroke-dasharray": ser.dash || undefined }, svg);
        ser.pts.forEach((p) => {
          const cx = lx(Math.log2(p[0])), cy = ly(p[1]);
          const on = p[0] === H && ser.key === "fp32";
          V.svg("circle", { cx, cy, r: on ? 6 : 4.5, fill: ser.key === "fp32" ? C.ours : C.bg, stroke: on ? C.bg : ser.color, "stroke-width": on ? 2 : 1.5 }, svg);
          const hit = V.svg("circle", { cx, cy, r: 13, fill: "transparent" }, svg);
          V.hover(hit, `<b>${ser.label}</b><br>只看前 <span class="mono">${p[0]}</span> 步：ρ = <span class="mono">${p[1].toFixed(3)}</span>`);
        });
      });
      // direct labels
      const p0 = D.horizon.w6[0], p1 = D.horizon.w6[1];
      const midR = p0[1] + (p1[1] - p0[1]) * 0.5;
      V.text(svg, lx(Math.log2(p1[0]) / 2), ly(midR) - 12, "FP32 实测", { "font-size": 12, "text-anchor": "middle" });
      if (s.layer === "both") {
        const n0 = D.horizon.w6Native[0];
        V.text(svg, lx(0) + 12, ly(-0.07), "含 BF16 舍入底噪（第 1 步 ρ = " + n0[1].toFixed(3) + "）", { "font-size": 11.5, class: "muted" });
      }
      // right: amplification bars
      const ox = compact ? 0 : leftW + 28, oy = compact ? chartH + 20 : 0;
      const g = V.svg("g", { transform: `translate(${ox},${oy})` }, svg);
      V.text(g, 0, 12, "滚 256 步后误差放大倍数（1× = 不放大）", { class: "muted", "font-size": 11.5 });
      const amps = [["4 比特", D.amplification.w4], ["6 比特", D.amplification.w6], ["8 比特", D.amplification.w8]];
      const ab = 40, at = 30, aw = rightW;
      const ay = V.scale(0, 8, ampH - ab, at);
      [0, 2, 4, 6, 8].forEach((t) => {
        V.svg("line", { x1: 26, x2: aw, y1: ay(t), y2: ay(t), class: "grid", "stroke-width": 1 }, g);
        V.text(g, 20, ay(t) + 4, `${t}×`, { class: "muted", "font-size": 11, "text-anchor": "end" });
      });
      V.svg("line", { x1: 26, x2: aw, y1: ay(1), y2: ay(1), stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "3 3" }, g);
      const slot = (aw - 34) / 3, bwid = Math.min(40, slot * 0.55);
      amps.forEach(([lab, v], i) => {
        const cx = 34 + slot * (i + 0.5);
        V.bar(g, cx - bwid / 2, ay(v), bwid, ay(0) - ay(v), C.gdn);
        V.text(g, cx, ay(v) - 6, `${v.toFixed(2)}×`, { class: "mono", "font-size": 12, "text-anchor": "middle" });
        V.text(g, cx, ampH - ab + 16, lab, { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
        const hit = V.svg("rect", { x: cx - slot / 2, y: at, width: slot, height: ampH - ab - at, fill: "transparent" }, g);
        V.hover(hit, `<b>${lab}</b><br>滚 256 步的误差是只看干净前驱时的 <span class="mono">${v.toFixed(2)}</span> 倍<br><span class="k">（FP32 激活，去掉舍入底噪后）</span>`);
      });
    }
    draw();
  });

  /* ------------------------------------------------------------------ 图 6 有限差分 vs 求导 */
  V.register("fig-diff", (body, s) => {
    const c = D.derivative.cost;
    const perSeq = c.tasaSeqTotal / c.tasaArms;                    // 1.244 GPU-min per candidate (TASA's native rollouts)
    const perPar = (c.parallelTotal96 - c.loadMin) / c.tasaArms;    // per candidate after the parallel teacher-forced pass
    const seq = (n) => perSeq * n, par = (n) => c.loadMin + perPar * n, der = () => c.derivFlat;
    const cross = (c.derivFlat - c.loadMin) / perPar;               // where the parallel per-candidate line meets the flat derivative
    const NMIN = 32, NMAX = 1500;
    s.logn = s.logn ?? Math.log(384);
    s.trunc = s.trunc || "full";
    const W = widthOf(body, 960), compact = W < 600;

    const ctr = V.controls(body);
    V.slider(ctr, { label: "候选数量 n", min: Math.log(NMIN), max: Math.log(NMAX), step: 0.01, value: s.logn,
      format: (v) => `n = ${V.int(Math.exp(v))}`, onInput: (v) => { s.logn = v; draw(); } });
    const out = V.el("div", { class: "readout" }, body);
    const holder = V.el("div", {}, body);
    const ctr2 = V.el("div", { class: "controls below" }, body);
    V.el("span", { style: "color:var(--fg3)" }, ctr2, "截断长度");
    const tOut = V.el("span", { class: "readout" }, null);
    V.segmented(ctr2, [["one", "截断到 1 步"], ["full", "完整 256 步"]], s.trunc, (k) => { s.trunc = k; drawTrunc(); }, "截断长度");
    ctr2.appendChild(tOut);
    function drawTrunc() {
      tOut.innerHTML = s.trunc === "one"
        ? `→ 得到的布局与 <b>单步误差规则</b> 完全相同（<span class="mono">${D.derivative.truncSameMaps}</span> 个预算）`
        : `→ 得到的布局与 <b>TASA</b> 完全相同（<span class="mono">${D.derivative.sameMaps}</span> 个预算）`;
    }
    drawTrunc();
    V.el("p", { class: "note" }, body, "实心点为实测；虚线按每个候选的成本线性外推（顺序滚动在 n > 96 处、并行版本在 n ≠ 96 处均为估算）。求导的成本与切分方式无关，一次算完所有层、所有精度。");

    function draw() {
      const C = V.color, n = Math.exp(s.logn);
      out.innerHTML = `n = <span class="mono">${V.int(n)}</span>：逐个顺序滚动 ≈ <span class="mono">${V.int(seq(n))}</span> · 并行后 ≈ <span class="mono">${V.int(par(n))}</span> · 求导 <span class="big">${c.derivFlat}</span> GPU 分钟`;
      holder.innerHTML = "";
      const leftW = compact ? W : Math.round(W * 0.56), gapX = 40, rightW = compact ? W : W - leftW - gapX;
      const chartH = 300;
      const svg = V.canvas(holder, W, compact ? chartH * 2 + 30 : chartH, "成本对比与逐层分配的误差");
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
      V.text(svg, pl, 13, "拿到一套布局要花的 GPU 分钟（对数刻度）", { class: "muted", "font-size": 11.5 });
      V.text(svg, (pl + leftW - pr) / 2, chartH - 6, "候选数量 n（层组 × 精度，对数刻度）", { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
      // markers
      [[96, "每 4 层一组"], [384, "逐层"], [1200, "逐个投影"]].forEach(([m, lab]) => {
        V.svg("line", { x1: X(m), x2: X(m), y1: pt, y2: chartH - pb, stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
        V.text(svg, X(m) + 4, pt - 6, lab, { class: "muted", "font-size": 11 });
      });
      // lines
      const path = (f) => { const pts = []; for (let i = 0; i <= 60; i++) { const v = Math.exp(Math.log(NMIN) + (Math.log(NMAX) - Math.log(NMIN)) * i / 60); pts.push(`${i ? "L" : "M"}${X(v)},${Y(f(v))}`); } return pts.join(" "); };
      V.svg("path", { d: path(seq), fill: "none", stroke: C.fg3, "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
      V.svg("path", { d: path(par), fill: "none", stroke: C.base, "stroke-width": 2, "stroke-dasharray": "2 3" }, svg);
      V.svg("path", { d: path(der), fill: "none", stroke: C.ours, "stroke-width": 2 }, svg);
      // measured dots
      const dots = [
        [96, seq(96), C.fg3, `<b>有限差分 · 逐个顺序滚动（TASA 原做法）</b><br>96 个候选：<span class="mono">${c.tasaSeqTotal}</span> GPU 分钟（实测）`],
        [96, c.parallelTotal96, C.base, `<b>有限差分 · 并行优化后</b><br>96 个候选：<span class="mono">${c.parallelTotal96}</span> GPU 分钟（实测）`],
        [96, c.derivFlat, C.ours, `<b>求导（反向传播）</b><br><span class="mono">${c.derivFlat}</span> GPU 分钟（实测），任何切分都一次算完`]
      ];
      dots.forEach(([nx, v, col, tip]) => {
        V.svg("circle", { cx: X(nx), cy: Y(v), r: 5, fill: col, stroke: C.bg, "stroke-width": 2 }, svg);
        V.hover(V.svg("circle", { cx: X(nx), cy: Y(v), r: 13, fill: "transparent" }, svg), tip);
      });
      // crossover of the parallel line and the derivative
      V.svg("circle", { cx: X(cross), cy: Y(c.derivFlat), r: 3.5, fill: C.bg, stroke: C.fg3, "stroke-width": 1.5 }, svg);
      V.hover(V.svg("circle", { cx: X(cross), cy: Y(c.derivFlat), r: 11, fill: "transparent" }, svg),
        `<b>交点（按外推）</b><br>n ≈ <span class="mono">${V.int(cross)}</span> 个候选以后，求导比并行优化后的逐个扰动更省`);
      // current n
      const cx = X(n);
      V.svg("line", { x1: cx, x2: cx, y1: pt, y2: chartH - pb, stroke: C.fg1, "stroke-width": 1 }, svg);
      [[seq(n), C.fg3], [par(n), C.base], [der(n), C.ours]].forEach(([v, col]) => {
        if (v < 5 || v > 2500) return;
        V.svg("circle", { cx, cy: Y(v), r: 3.5, fill: col }, svg);
      });
      // direct labels at the right end
      const ex = leftW - pr + 6;
      const labs = [[seq(NMAX), "顺序滚动"], [par(NMAX), "并行后"], [der(NMAX), "求导"]];
      const lyv = labs.map(([v]) => Math.min(Math.max(Y(Math.min(v, 2500)), pt + 10), chartH - pb));
      if (Math.abs(lyv[1] - lyv[2]) < 14) lyv[1] = lyv[2] - 14;
      labs.forEach(([, lab], i) => V.text(svg, ex, lyv[i] + 4, lab, { "font-size": 12, class: i === 2 ? "" : "muted", "font-weight": i === 2 ? 600 : 400 }));
      if (seq(NMAX) > 2500) V.text(svg, ex, pt + 20, "（≈ " + V.int(seq(NMAX)) + "）", { class: "muted", "font-size": 10.5 });

      // ---- right: per-layer vs grouped KL
      const ox = compact ? 0 : leftW + gapX, oy = compact ? chartH + 30 : 0;
      const g = V.svg("g", { transform: `translate(${ox},${oy})` }, svg);
      const rl = 46, rr = 8, rt = 46, rb = 42;
      V.text(g, 0, 13, "同样字节下的误差（KL，8 段真实长历史）", { class: "muted", "font-size": 11.5 });
      // legend
      const lgY = 30;
      V.svg("rect", { x: 0, y: lgY - 9, width: 10, height: 10, rx: 2, fill: C.base }, g); V.text(g, 15, lgY, "每 4 层一组（TASA）", { "font-size": 11.5 });
      V.svg("rect", { x: 132, y: lgY - 9, width: 10, height: 10, rx: 2, fill: C.ours }, g); V.text(g, 147, lgY, "逐层（求导）", { "font-size": 11.5 });
      const gy = V.scale(0, 0.012, chartH - rb, rt);
      [0, 0.004, 0.008, 0.012].forEach((t) => {
        V.svg("line", { x1: rl, x2: rightW - rr, y1: gy(t), y2: gy(t), class: "grid", "stroke-width": 1 }, g);
        V.text(g, rl - 8, gy(t) + 4, tickFmt(t), { class: "muted", "font-size": 11, "text-anchor": "end" });
      });
      const gateY = gy(D.shortLong.longGate);
      V.svg("line", { x1: rl, x2: rightW - rr, y1: gateY, y2: gateY, stroke: C.fg3, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, g);
      V.text(g, rightW - rr, gateY - 5, "长历史门限 0.0085", { class: "muted", "font-size": 10.5, "text-anchor": "end" });
      const rows = D.derivative.perLayer;
      const slot = (rightW - rr - rl) / rows.length, bw = Math.min(34, slot * 0.3);
      rows.forEach((r, i) => {
        const cx0 = rl + slot * (i + 0.5);
        const red = 1 - r.layer / r.grouped;
        const tag = red > 0.02 ? `−${Math.round(red * 100)}%` : "打平";
        const bars = [[r.grouped, C.base, "每 4 层一组（TASA）", r.prospGrouped], [r.layer, C.ours, "逐层（求导）", r.prospLayer]];
        bars.forEach(([v, col, lab, pv], j) => {
          const x0 = cx0 - bw - 1 + j * (bw + 2);
          V.bar(g, x0, gy(v), bw, gy(0) - gy(v), col);
          const hit = V.svg("rect", { x: x0 - 2, y: rt, width: bw + 4, height: gy(0) - rt, fill: "transparent" }, g);
          V.hover(hit, `<b>${r.budget} · ${lab}</b><br>8 段历史 KL <span class="mono">${v.toFixed(6)}</span><br><span class="k">没见过的 4 个任务：</span><span class="mono">${pv.toFixed(6)}</span><br><span class="k">两者之比（4 层一组 ÷ 逐层）95% 区间：</span><span class="mono">${r.ci[0].toFixed(3)}–${r.ci[1].toFixed(3)}</span>`);
        });
        V.text(g, cx0, gy(Math.max(r.grouped, r.layer)) - 8, tag, { class: "mono", "font-size": 12, "text-anchor": "middle", "font-weight": 600 });
        V.text(g, cx0, chartH - rb + 17, r.budget, { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
      });
      V.text(g, (rl + rightW - rr) / 2, chartH - 6, "预算（部署用的是 18.76 GB）", { class: "muted", "font-size": 11.5, "text-anchor": "middle" });
    }
    draw();
  });

  /* ------------------------------------------------------------------ 图 7 预填充权重的来源 */
  V.register("fig-prefill", (body) => {
    const P = D.prefill, C = V.color;
    const W = widthOf(body, 660), compact = W < 600;
    const rows = [
      ["从原始权重直接生成", P.original, C.ours],
      ["从压缩版再转一次", P.recompressed, C.base]
    ];
    // columns: label | KL bar | top-1 on a 95–98% scale | gate verdict | compute time
    const col = compact
      ? { lab: 0, kl0: 0, kl1: W * 0.40, t0: W * 0.54, t1: W - 8, pill: 0, time: 62 }
      : { lab: 150, kl0: 162, kl1: 300, t0: 362, t1: 496, pill: 516, time: 590 };
    const rowH = compact ? 104 : 64, top = 34;
    const H = top + rows.length * rowH + (compact ? 0 : 14);
    const svg = V.canvas(body, W, H, "预填充 FP8 权重的两种来源：误差、一致率与计算耗时");
    const kx = V.scale(0, 0.02, col.kl0, col.kl1);
    const tx = V.scale(95, 98, col.t0, col.t1);
    V.text(svg, col.kl0, 14, "和原模型的差距（KL）", { class: "muted", "font-size": 11.5 });
    V.text(svg, col.t0, 14, compact ? "一致率（门限 97%）" : "下一个词一致率", { class: "muted", "font-size": 11.5 });
    if (!compact) {
      V.text(svg, col.pill, 14, "门限 97%", { class: "muted", "font-size": 11.5 });
      V.text(svg, col.time, 14, "计算耗时", { class: "muted", "font-size": 11.5 });
    }
    rows.forEach(([lab, r, color], i) => {
      const y = top + i * rowH + (compact ? 22 : 6);
      if (compact) V.text(svg, 0, y - 10, lab, { "font-size": 12.5, "font-weight": 600 });
      else V.text(svg, col.lab, y + 14, lab, { "font-size": 12.5, "text-anchor": "end", "font-weight": i === 0 ? 600 : 400 });
      V.hbar(svg, col.kl0, y, kx(r.kl) - col.kl0, 20, color);
      V.text(svg, kx(r.kl) + 6, y + 14, r.kl.toFixed(4), { class: "mono", "font-size": 12 });
      // top-1 on its scale, with the 97% gate
      V.svg("line", { x1: tx(95), x2: tx(98), y1: y + 10, y2: y + 10, class: "grid", "stroke-width": 1 }, svg);
      V.svg("line", { x1: tx(P.gate), x2: tx(P.gate), y1: y + 1, y2: y + 19, stroke: C.fg3, "stroke-width": 1.2, "stroke-dasharray": "3 2" }, svg);
      V.svg("circle", { cx: tx(r.top1), cy: y + 10, r: 6, fill: color, stroke: C.bg, "stroke-width": 2 }, svg);
      V.text(svg, tx(r.top1), y + 34, `${r.top1.toFixed(2)}%`, { class: "mono", "font-size": 12, "text-anchor": "middle" });
      const ok = r.top1 >= P.gate;
      const vy = compact ? y + 50 : y - 1;
      const fo = V.svg("foreignObject", { x: col.pill, y: vy, width: compact ? W : 150, height: 24 }, svg);
      const div = document.createElement("div");
      div.style.cssText = "font:12px var(--font-sans);color:var(--fg1);white-space:nowrap;display:flex;gap:" + (compact ? "10px" : "18px") + ";align-items:center";
      div.innerHTML = `${pill(ok)}<span style="font-family:var(--font-mono)">${r.ms.toFixed(2)} ms</span>${compact ? '<span style="color:var(--fg3)">计算耗时</span>' : ""}`;
      fo.appendChild(div);
      const hit = V.svg("rect", { x: 0, y: y - (compact ? 22 : 8), width: W, height: rowH - 6, fill: "transparent" }, svg);
      V.hover(hit, `<b>${lab}</b><br>KL <span class="mono">${r.kl}</span><br>一致率 <span class="mono">${r.top1}%</span>（门限 97%：${ok ? "过" : "不过"}）<br>8,192 行的计算耗时 <span class="mono">${r.ms} ms</span>`);
    });
    if (!compact) [95, 96, 97, 98].forEach((t) => V.text(svg, tx(t), H - 2, `${t}%`, { class: "muted", "font-size": 10.5, "text-anchor": "middle" }));
    V.el("p", { class: "note" }, body, `两种来源的计算耗时几乎相同（${P.original.ms} 对 ${P.recompressed.ms} ms），误差差了一倍。用原始权重生成的这套预填充权重，本身也带来 ${P.speedup} 倍的提速。`);
  });

  /* ------------------------------------------------------------------ 图 15 尺子的梯子 */
  V.register("fig-ladder", (body, s) => {
    if (s.rung === undefined) s.rung = 0;
    const W = widthOf(body, 660), compact = W < 600;
    const rungs = [
      { lv: "第 1 级", name: "权重误差（统计代理）",
        sees: "每层权重被量化后变了多少，比如基于激活的对角 Hessian 敏感度。",
        misses: "误差写进记忆以后会怎么滚。",
        data: "和真实累积误差的相关性只有 −0.07；同样 18.76 GB 下，按它分配的误差是 TASA 的 1.65 倍。",
        verdict: ["fail", "失灵"] },
      { lv: "第 2 级", name: "单步输出误差（≈ teacher forcing）",
        sees: "压缩后下一个词的分布变了多少，但每一步都用干净的前驱。",
        misses: "记忆把误差一步步带下去的放大。",
        data: "在部署用的 18.76 GB 预算下和 TASA 打平（0.97–1.004 倍）；预算更紧（16.5 GB）时，TASA 好约 10%。",
        verdict: ["mid", "部分够用"] },
      { lv: "第 3 级", name: "沿轨迹累积的输出误差（TASA / 求导）",
        sees: "误差经由记忆被放大 6–7 倍；82% 的误差是经由记忆传过来的。",
        misses: "评估时 token 序列是固定的，看不见“一个词改变后面整条推理”。",
        data: "同样字节下误差比权重统计低 1.65 倍；沿轨迹求一次导就能算出，截断到 1 步就退回第 2 级。",
        verdict: ["pass", "抓住了记忆"] },
      { lv: "第 4 级", name: "机器人任务成功率（真正的目标）",
        sees: "模型的行为到底有没有变。",
        misses: "代价最高：要让机器人真的跑完 200 个任务。",
        data: "我们 143 / 200，生产部署 145 / 200（p = 0.86）；而 KL 差不多的几个部署之间，最多差 15 个任务。",
        verdict: ["pass", "真正的目标"] }
    ];
    const wrap = V.el("div", { class: "ladder-wrap" + (compact ? " compact" : "") }, body);
    const svgHost = V.el("div", {}, wrap);
    const panel = V.el("div", { class: "panel", "aria-live": "polite" }, wrap);
    const LW = compact ? W : 250, LH = compact ? 250 : 300;
    const svg = V.canvas(svgHost, LW, LH, "衡量有没有改变模型的四把尺子");
    const C = V.color;
    const railL = compact ? 54 : 28, railR = compact ? LW - 40 : 200, top = 20, bot = LH - 24;
    V.svg("line", { x1: railL, x2: railL, y1: top - 6, y2: bot + 6, stroke: C.fg5, "stroke-width": 2 }, svg);
    V.svg("line", { x1: railR, x2: railR, y1: top - 6, y2: bot + 6, stroke: C.fg5, "stroke-width": 2 }, svg);
    // arrow
    const ax = railR + 18;
    V.svg("defs", {}, svg).innerHTML = `<marker id="lad-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.fg3}"/></marker>`;
    V.svg("line", { x1: ax, x2: ax, y1: bot, y2: top + 4, stroke: C.fg3, "stroke-width": 1.2, "marker-end": "url(#lad-arrow)" }, svg);
    const at = V.text(svg, ax + 12, (top + bot) / 2, "离真正的目标越来越近", { class: "muted", "font-size": 11.5, "text-anchor": "middle", transform: `rotate(-90 ${ax + 12} ${(top + bot) / 2})` });
    at.setAttribute("dominant-baseline", "middle");
    const step = (bot - top) / (rungs.length - 1);
    function show() {
      const r = rungs[s.rung];
      const vcls = r.verdict[0] === "fail" ? "fail" : r.verdict[0] === "pass" ? "pass" : "";
      panel.innerHTML = `<div class="lv">${r.lv}</div><h4>${r.name}</h4>
        <dl><dt>看得到</dt><dd>${r.sees}</dd><dt>看不到</dt><dd>${r.misses}</dd><dt>数据</dt><dd>${r.data}</dd></dl>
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
      const gEl = V.svg("g", { class: "rung", "data-rung": i, tabindex: 0, role: "button", "aria-label": `${r.lv}：${r.name}` }, svg);
      V.svg("rect", { class: "rung-hit", x: railL - 10, y: y - 22, width: railR - railL + 20, height: 40, fill: "transparent", rx: 6 }, gEl);
      V.svg("line", { class: "rung-bar", x1: railL, x2: railR, y1: y, y2: y, "stroke-linecap": "round" }, gEl);
      const short = r.name.replace(/（.*）/, "");
      V.text(gEl, (railL + railR) / 2, y - 8, short, { class: "rung-lab", "font-size": 12.5, "text-anchor": "middle" });
      const pick = () => { s.rung = i; show(); };
      gEl.addEventListener("click", pick);
      gEl.addEventListener("focus", pick);
      gEl.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    show();
  });
})();
