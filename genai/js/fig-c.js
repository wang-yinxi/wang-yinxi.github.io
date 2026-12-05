/* Figures C: fig-memory (图 9), fig-kvpage (图 10), fig-capacity (图 11), fig-fork (图 13), fig-walls (图 14).
   All numbers come from window.D; the few that are not in D are constants below with their sources. */
(function () {
  const V = window.V, D = window.D;

  /* --- constants not in D (sources in comments) --- */
  // Narrow-body size sweep (extreme RGB KL) and one-session request speed relative to the 18.76 GB body.
  // Source: the round-01 narrow-body size sweep (allocator measurements and request pricing) and the
  // 28-layer early-W4 boundary measurement (18.26 GB, .008068).
  const SIZE_SWEEP = [
    { gb: 15.48, kl: 0.016313, speed: 1.0463 },
    { gb: 16.50, kl: 0.012503, speed: 1.0269 },
    { gb: 17.20, kl: 0.010495, speed: 0.9941 },
    { gb: 17.50, kl: 0.012806, speed: 1.0241 },
    { gb: 18.26, kl: 0.008068, speed: null, note: "B3：第 0–27 层 4 比特" },
    { gb: 18.76, kl: 0.007241, speed: 1.0, note: "部署用的大小" }
  ];
  // Fork position inside the turn's output (round-01 single-word fork measurement, LIBERO-10 turn).
  const FORK_POS = 813;

  /* --- scoped styles --- */
  if (!document.getElementById("fig-c-style")) {
    const st = document.createElement("style");
    st.id = "fig-c-style";
    st.textContent = `
#fig-memory .fc-read, #fig-fork .fc-read { font-family: var(--font-sans); font-size: 14px; color: var(--fg1); line-height: 1.6; margin: 2px 0 8px; min-height: 2.2em; }
#fig-memory .fc-read .big, #fig-fork .fc-read .big { font-family: var(--font-mono); font-size: 22px; color: var(--fg); letter-spacing: -.02em; margin: 0 .2em; }
#fig-memory .fc-read .pill { vertical-align: 3px; margin-left: .4em; }
#fig-kvpage .fc-grid, #fig-fork .fc-grid, #fig-walls .fc-grid { display: grid; gap: 24px; align-items: start; }
#fig-fork .fc-eff { font-family: var(--font-sans); font-size: 13px; color: var(--fg3); line-height: 1.7; margin-top: 8px; }
#fig-fork .fc-eff div.on { color: var(--fg); }
#fig-fork .fc-eff .mono { font-family: var(--font-mono); font-size: 12.5px; }
#fig-walls .fc-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 18px; }
#fig-walls .fc-tile { background: var(--bg2); border-radius: 10px; padding: 12px 14px 11px; font-family: var(--font-sans); }
#fig-walls .fc-tile .k { font-size: 12.5px; color: var(--fg3); line-height: 1.45; }
#fig-walls .fc-tile .v { font-family: var(--font-mono); font-size: 24px; color: var(--fg); letter-spacing: -.02em; margin-top: 4px; }
#fig-walls .fc-tile .t { font-size: 11.5px; color: var(--fg3); margin-left: .35em; letter-spacing: 0; font-family: var(--font-sans); }
@media (max-width: 600px) { #fig-walls .fc-tiles { grid-template-columns: 1fr; } }
`;
    document.head.appendChild(st);
  }

  /* --- small helpers --- */
  function T(p, x, y, s, o = {}) {
    const a = { "font-size": o.size || 12, "text-anchor": o.anchor || "start" };
    if (o.cls) a.class = o.cls;
    if (o.weight) a["font-weight"] = o.weight;
    if (o.base) a["dominant-baseline"] = o.base;
    return V.text(p, x, y, s, a);
  }
  function L(p, x1, y1, x2, y2, stroke, w = 1, dash, extra = {}) {
    return V.svg("line", { x1, y1, x2, y2, stroke, "stroke-width": w, "stroke-dasharray": dash, ...extra }, p);
  }
  const widthOf = (body) => Math.max(300, Math.round(body.clientWidth || 660));
  function grid(body, cols) {
    const g = V.el("div", { class: "fc-grid" }, body);
    g.style.gridTemplateColumns = cols.map((c) => `${c}px`).join(" ");
    return g;
  }
  /* split a width into columns with 24px gaps by fractions, or one column when narrow */
  function cols(W, fracs, minW) {
    if (W < minW) return [W];
    const avail = W - 24 * (fracs.length - 1);
    const s = fracs.reduce((a, b) => a + b, 0);
    return fracs.map((f) => Math.floor(avail * f / s));
  }

  /* ================= 图 9: fig-memory ================= */
  V.register("fig-memory", (body, st) => {
    const C = V.color, W = widthOf(body);
    if (st.k === undefined) st.k = 0;
    const pts = D.memory.keepOld; // [[100, kl], [30, kl], [20, kl]]
    const gate = D.shortLong.longGate;
    const restored = D.memory.restoredStateDropOld;

    const ctr = V.controls(body);
    const read = V.el("div", { class: "fc-read", "aria-live": "polite" }, body);

    /* top: KL by how much old reasoning KV is kept */
    const H1 = 236, ml = W < 480 ? 40 : 48, mr = 14, mt = 22, mb = 52;
    const svg = V.canvas(body, W, H1, "保留多少旧推理 KV 与误差");
    const yMax = 0.09;
    const y = V.scale(0, yMax, H1 - mb, mt);
    [0, 0.02, 0.04, 0.06, 0.08].forEach((v) => {
      L(svg, ml, y(v), W - mr, y(v), C.rule, 1, null, { class: "grid", opacity: v === 0 ? 1 : 0.6 });
      T(svg, ml - 6, y(v) + 4, v === 0 ? "0" : v.toFixed(2), { size: 11, anchor: "end", cls: "muted mono" });
    });
    T(svg, ml, 12, "KL（越低越好）", { size: 11.5, cls: "muted" });
    const items = [
      ...pts.map(([p, kl], i) => ({ label: `保留 ${p}%`, sub: i === 0 ? "（全部保留）" : "", kl, kind: "keep", i })),
      { label: "恢复记忆快照", sub: "但丢掉旧 KV", kl: restored, kind: "restored" }
    ];
    const n = items.length, slot = (W - ml - mr) / n, bw = Math.min(64, slot * 0.46);
    const bars = [], vals = [];
    items.forEach((it, j) => {
      const cx = ml + slot * (j + 0.5), x = cx - bw / 2;
      const fill = it.kind === "keep" ? C.kv : C.base;
      const b = V.bar(svg, x, y(it.kl), bw, y(0) - y(it.kl), fill);
      bars.push(b);
      const vy = it.kl < gate * 1.5 ? y(gate) - 8 : y(it.kl) - 7;
      const v = T(svg, cx, vy, V.fmt(it.kl, 4), { size: 12, anchor: "middle", cls: "mono" });
      vals.push(v);
      T(svg, cx, H1 - mb + 19, it.label, { size: 12, anchor: "middle" });
      if (it.sub) T(svg, cx, H1 - mb + 35, it.sub, { size: 11.5, anchor: "middle", cls: "muted" });
      const hit = V.svg("rect", { x: cx - slot / 2 + 2, y: mt, width: slot - 4, height: H1 - mb - mt, fill: "transparent" }, svg);
      const pass = it.kl <= gate;
      V.hover(hit, () => `<b>${it.label}${it.sub ? " " + it.sub : ""}</b><br><span class="k">KL</span> <span class="mono">${V.fmt(it.kl, 6)}</span> · ${pass ? "过" : "不过"}长历史门限 0.0085` +
        (it.kind === "restored" ? `<br><span class="k">记忆快照与原版逐字节一致，只把更早的推理 KV 丢掉</span>` : ""));
      if (it.kind === "keep") hit.addEventListener("click", () => { st.k = it.i; slider.value = it.i; slider.dispatchEvent(new Event("input")); });
    });
    // gate line
    L(svg, ml, y(gate), W - mr, y(gate), C.fg3, 1, "4 3");
    if (W < 480) T(svg, ml - 6, y(gate) - 3, "门限", { size: 10.5, anchor: "end", cls: "muted" });
    else T(svg, ml + slot, y(gate) - 6, "门限 0.0085", { size: 11.5, anchor: "middle", cls: "muted" });

    function update() {
      const k = st.k;
      bars.forEach((b, j) => {
        const it = items[j];
        b.setAttribute("opacity", it.kind === "keep" ? (j === k ? 1 : 0.32) : 0.85);
        vals[j].setAttribute("font-weight", j === k ? 600 : 400);
      });
      const [p, kl] = pts[k];
      const pass = kl <= gate;
      const times = kl / pts[0][1];
      read.innerHTML = `保留 ${p}% 的旧推理 KV：KL <span class="big">${V.fmt(kl, 4)}</span>` +
        `<span class="pill ${pass ? "pass" : "fail"}">${pass ? "过门限" : "不过门限"}</span>` +
        (k > 0 ? `<br><span style="color:var(--fg3);font-size:13px">是全部保留时的 ${times.toFixed(1)} 倍</span>` : `<br><span style="color:var(--fg3);font-size:13px">拖动滑块，少保留一些旧 KV</span>`);
    }
    const slider = V.slider(ctr, {
      label: "保留的旧推理 KV", min: 0, max: 2, step: 1, value: st.k,
      format: (i) => `${pts[i][0]}%`, onInput: (i) => { st.k = i; update(); }
    });
    update();

    /* bottom: how long each memory remembers (schematic) */
    const narrow = W < 480;
    const H2 = narrow ? 250 : 236, ml2 = narrow ? 40 : 48, mt2 = narrow ? 62 : 40, mb2 = 40;
    const svg2 = V.canvas(body, W, H2, "两种记忆能记多久（示意）");
    svg2.style.marginTop = "18px";
    T(svg2, 0, 15, "能记多久（示意）", { size: 13, weight: 600 });
    if (narrow) {
      T(svg2, 0, 31, "横轴：往回数多少个 token", { size: 11.5, cls: "muted" });
      T(svg2, 0, 46, "纵轴：那么远的内容还留下多少", { size: 11.5, cls: "muted" });
    } else T(svg2, 0, 31, "横轴：往回数多少个 token；纵轴：那么远的内容还留下多少", { size: 11.5, cls: "muted" });
    const dMax = 4096;
    const x2 = V.scale(0, dMax, ml2, W - 16), y2 = V.scale(0, 1, H2 - mb2, mt2 + 6);
    [0, 0.5, 1].forEach((v) => {
      L(svg2, ml2, y2(v), W - 16, y2(v), C.rule, 1, null, { class: "grid", opacity: v === 0 ? 1 : 0.6 });
      T(svg2, ml2 - 6, y2(v) + 4, v === 0 ? "0" : v === 1 ? "全部" : "一半", { size: 11, anchor: "end", cls: "muted" });
    });
    [0, 1024, 2048, 3072, 4096].forEach((d) => {
      if (W < 480 && (d === 1024 || d === 3072)) return;
      T(svg2, x2(d), H2 - mb2 + 17, V.int(d), { size: 11, anchor: d === dMax ? "end" : d === 0 ? "start" : "middle", cls: "muted mono" });
    });
    // 2,048 marker
    L(svg2, x2(2048), mt2 + 2, x2(2048), H2 - mb2, C.fg3, 1, "3 3");
    const fast = (d) => Math.exp(-d / 250);         // schematic: most GDN heads
    const slow = (d) => 0.62 * Math.exp(-d / 3200); // schematic: a few slow heads
    function path(fn) {
      let d = "";
      for (let i = 0; i <= 120; i++) { const t = dMax * i / 120; d += `${i ? "L" : "M"}${x2(t).toFixed(1)},${y2(fn(t)).toFixed(1)}`; }
      return d;
    }
    const kvLine = V.svg("path", { d: `M${x2(0)},${y2(1)} L${x2(dMax)},${y2(1)}`, stroke: C.kv, "stroke-width": 2, fill: "none" }, svg2);
    const fastP = V.svg("path", { d: path(fast), stroke: C.gdn, "stroke-width": 2, fill: "none" }, svg2);
    const slowP = V.svg("path", { d: path(slow), stroke: C.gdn, "stroke-width": 2, fill: "none", "stroke-dasharray": "6 4" }, svg2);
    // direct labels
    T(svg2, W - 16, y2(1) - 7, "注意力 KV：原样保留", { size: 12, anchor: "end" });
    const lx = x2(narrow ? 700 : 760), ly = y2(narrow ? 0.14 : 0.2);
    L(svg2, x2(330), y2(fast(330)), lx - 4, ly - 4, C.fg5, 1);
    T(svg2, lx, ly, narrow ? "多数头很快忘掉" : "大多数线性注意力头：很快忘掉", { size: 12 });
    T(svg2, W - 16, y2(slow(2500)) - 12, narrow ? "少数慢头" : "少数慢头（每层 9–19 个 > 0.1）", { size: 11.5, anchor: "end" });
    if (!narrow) {
      T(svg2, x2(2048) + 6, H2 - mb2 - 26, "2,048 个 token 之后：", { size: 11.5, cls: "muted" });
      T(svg2, x2(2048) + 6, H2 - mb2 - 11, "大多数头保留 ≤ 0.00017（实测）", { size: 11.5, cls: "muted" });
    }
    const markHit = V.svg("rect", { x: x2(2048) - 7, y: mt2, width: 14, height: H2 - mb2 - mt2, fill: "transparent" }, svg2);
    V.hover(markHit, "<b>2,048 个 token</b><br>实测：在保留最久的几层里，大多数头的保留中位 ≤ 0.00017");
    // swatches on the line starts
    // hover targets (wider than the marks)
    [[kvLine, "<b>注意力 KV</b><br>每个 token 的 KV 原样存到任务结束，远处的内容随时能找回"],
     [fastP, "<b>大多数线性注意力头</b>（示意）<br>实测：保留最久的几层里，2,048 个 token 之后大多数头的保留中位 ≤ 0.00017"],
     [slowP, "<b>少数慢头</b>（示意）<br>实测：每层有 9–19 个头在 2,048 个 token 后保留仍 > 0.1"]
    ].forEach(([pth, html]) => {
      const hit = V.svg("path", { d: pth.getAttribute("d"), stroke: "transparent", "stroke-width": 14, fill: "none" }, svg2);
      V.hover(hit, html);
    });
  });

  /* ================= 图 10: fig-kvpage ================= */
  V.register("fig-kvpage", (body, st) => {
    const C = V.color, W = widthOf(body);
    const cw = cols(W, [1.25, 1, 0.85], 760);
    const g = grid(body, cw);
    const K = D.kvpage;

    /* left: 16 candidates x 6 query heads -> one page */
    {
      const w = cw[0], h = 300;
      const svg = V.canvas(g, w, h, "96 个查询共享一个 KV 页");
      T(svg, 0, 15, "树里的 16 个候选 × 6 个查询头", { size: 13, weight: 600 });
      const pageW = Math.min(64, w * 0.18), pageH = 96;
      const px = w - pageW - 4, py = 132 - pageH / 2;
      const gx0 = 26, gx1 = Math.min(px - 70, w * 0.56), gy0 = 54, gy1 = 210;
      const nodes = [];
      const lineG = V.svg("g", {}, svg), dotG = V.svg("g", {}, svg), nodeG = V.svg("g", {}, svg);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const nx = V.lerp(gx0, gx1, c / 3), ny = V.lerp(gy0, gy1, r / 3);
        const dots = [], lines = [];
        for (let q = 0; q < K.qPerKv; q++) {
          const a = -Math.PI / 2 + q * (2 * Math.PI / K.qPerKv);
          const dx = nx + 13 * Math.cos(a), dy = ny + 13 * Math.sin(a);
          lines.push(L(lineG, dx, dy, px, py + 8 + (r * 4 + c) * ((pageH - 16) / 15), C.kv, 0.7, null, { opacity: 0.16 }));
          dots.push(V.svg("circle", { cx: dx, cy: dy, r: 2.2, fill: C.ours, opacity: 0.55 }, dotG));
        }
        const node = V.svg("circle", { cx: nx, cy: ny, r: 6.5, fill: C.bg, stroke: C.fg3, "stroke-width": 1.3 }, nodeG);
        nodes.push({ node, dots, lines });
        const hit = V.svg("circle", { cx: nx, cy: ny, r: 20, fill: "transparent" }, nodeG);
        const idx = r * 4 + c + 1;
        V.hover(hit, `<b>候选 #${idx}</b><br>它的 6 个查询头都要读这一页；<br>另外 15 个候选的 90 个查询也一样`,
          () => {
            nodes.forEach((nd, j) => {
              const on = nd === nodes[idx - 1];
              nd.dots.forEach((d) => { d.setAttribute("opacity", on ? 1 : 0.2); d.setAttribute("r", on ? 3 : 2.2); });
              nd.lines.forEach((l) => { l.setAttribute("opacity", on ? 0.95 : 0.06); l.setAttribute("stroke-width", on ? 1.3 : 0.7); });
              nd.node.setAttribute("stroke", on ? C.fg : C.fg3);
            });
          },
          () => {
            nodes.forEach((nd) => {
              nd.dots.forEach((d) => { d.setAttribute("opacity", 0.55); d.setAttribute("r", 2.2); });
              nd.lines.forEach((l) => { l.setAttribute("opacity", 0.16); l.setAttribute("stroke-width", 0.7); });
              nd.node.setAttribute("stroke", C.fg3);
            });
          });
      }
      const page = V.svg("rect", { x: px, y: py, width: pageW, height: pageH, rx: 5, fill: C.kv }, svg);
      V.hover(page, `<b>1 个 KV 页</b>（16 个 token 的 K 和 V）<br>${K.treeRows} 个候选 × ${K.qPerKv} 个查询头 = ${K.queries} 个查询都要读它`);
      T(svg, px + pageW / 2, py + pageH + 17, "1 个 KV 页", { size: 12, anchor: "middle" });
      T(svg, px + pageW / 2, py + pageH + 32, "（16 个 token）", { size: 11, anchor: "middle", cls: "muted" });
      T(svg, 0, h - 34, `${K.treeRows} × ${K.qPerKv} = ${K.queries} 个查询 → 1 个 KV 页`, { size: 13, weight: 600 });
      T(svg, 0, h - 15, "一页只要有一个查询需要，就跳不过去", { size: 12, cls: "muted" });
    }

    /* middle: FP8 KV indexed to BF16 */
    {
      const w = cw[1] || cw[0], h = 300;
      const svg = V.canvas(g, w, h, "FP8 KV 相对 BF16");
      T(svg, 0, 15, "FP8 KV 相对 BF16", { size: 13, weight: 600 });
      // legend
      V.bar(svg, 0, 28, 10, 10, C.base, 2); T(svg, 15, 37, "BF16", { size: 11.5, cls: "muted" });
      V.bar(svg, 58, 28, 10, 10, C.kv, 2); T(svg, 73, 37, "FP8", { size: 11.5, cls: "muted" });
      const f = K.fp8;
      const rows = [
        { k: "读的字节", u: "MB", a: f.bytes[0], b: f.bytes[1], tag: "−27%" },
        { k: "执行的指令", u: "M", a: f.instr[0], b: f.instr[1], tag: "+63%" },
        { k: "16 层耗时", u: "ms", a: f.ms16[0], b: f.ms16[1], tag: "+11%，更慢" }
      ];
      const x0 = 0, x1 = w - 8, xMax = 1.8;
      const x = V.scale(0, xMax, x0, x1);
      const top = 62, rowH = 66;
      rows.forEach((r, i) => {
        const y0 = top + i * rowH;
        T(svg, 0, y0, r.k, { size: 12 });
        T(svg, w - 8, y0, `${r.a} → ${r.b} ${r.u}`, { size: 11.5, anchor: "end", cls: "muted mono" });
        const ratio = r.b / r.a;
        V.hbar(svg, x0, y0 + 8, x(1) - x0, 11, C.base, 3);
        V.hbar(svg, x0, y0 + 21, x(ratio) - x0, 11, C.kv, 3);
        T(svg, x(ratio) + 6, y0 + 30, r.tag, { size: 11.5, cls: "mono" });
        const hit = V.svg("rect", { x: 0, y: y0 - 12, width: w, height: rowH - 8, fill: "transparent" }, svg);
        V.hover(hit, `<b>${r.k}</b><br><span class="k">BF16</span> <span class="mono">${r.a} ${r.u}</span> · <span class="k">FP8</span> <span class="mono">${r.b} ${r.u}</span><br>FP8 / BF16 = <span class="mono">${ratio.toFixed(2)}</span>`);
      });
      const yb = top + rows.length * rowH - 18;
      L(svg, x(1), top - 4, x(1), yb, C.fg3, 1, "3 3");
      T(svg, x(1), yb + 14, "BF16 = 1", { size: 11, anchor: "middle", cls: "muted" });
      T(svg, 0, h - 15, "字节少了，执行的指令却多了", { size: 12, cls: "muted" });
    }

    /* right: oracle page skipping */
    {
      const w = cw[2] || cw[0], h = 300;
      const svg = V.canvas(g, w, h, "理想 oracle 能跳过多少 KV 页");
      T(svg, 0, 15, "理想 oracle 能跳过多少页", { size: 13, weight: 600 });
      T(svg, 0, 32, "每个查询最多允许丢 0.005 的概率", { size: 11.5, cls: "muted" });
      const o = K.oracle;
      const x = V.scale(0, 100, 4, w - 8);
      const ya = 190;
      // needed band
      V.svg("rect", { x: x(o.need[0]), y: 84, width: x(o.need[1]) - x(o.need[0]), height: ya - 84, fill: C.hl }, svg);
      T(svg, x((o.need[0] + o.need[1]) / 2), 78, `需要 ${o.need[0]}–${o.need[1]}%`, { size: 12, anchor: "middle" });
      const needHit = V.svg("rect", { x: x(o.need[0]), y: 70, width: x(o.need[1]) - x(o.need[0]), height: ya - 70, fill: "transparent" }, svg);
      V.hover(needHit, `<b>要有意义的加速需要</b><br>中等上下文 ≥ 55%，超长上下文 ≥ 75%`);
      // average range
      V.svg("rect", { x: x(o.avg[0]), y: 132, width: x(o.avg[1]) - x(o.avg[0]), height: 16, rx: 4, fill: C.kv }, svg);
      T(svg, x(o.avg[0]), 124, `平均 ${Math.round(o.avg[0])}–${Math.round(o.avg[1])}%`, { size: 12 });
      const avgHit = V.svg("rect", { x: x(o.avg[0]) - 6, y: 116, width: x(o.avg[1]) - x(o.avg[0]) + 12, height: 36, fill: "transparent" }, svg);
      V.hover(avgHit, `<b>理想 oracle，各段历史平均</b><br>最多能安全跳过 <span class="mono">${o.avg[0]}–${o.avg[1]}%</span> 的 16-token 页`);
      // best single pass
      L(svg, x(o.best), 150, x(o.best), 176, C.kv, 2);
      T(svg, x(o.best) - 5, 172, `单次最好 ${o.best}%`, { size: 11.5, anchor: "end", cls: "muted" });
      const bestHit = V.svg("rect", { x: x(o.best) - 6, y: 150, width: 12, height: 28, fill: "transparent" }, svg);
      V.hover(bestHit, `<b>单次最好</b><br>所有统计的验证步里，跳得最多的一次也只有 <span class="mono">${o.best}%</span>`);
      // axis
      L(svg, x(0), ya, x(100), ya, C.rule, 1);
      [0, 25, 50, 75, 100].forEach((v) => {
        L(svg, x(v), ya, x(v), ya + 4, C.rule, 1);
        T(svg, x(v), ya + 17, `${v}%`, { size: 11, anchor: v === 0 ? "start" : v === 100 ? "end" : "middle", cls: "muted mono" });
      });
      T(svg, 0, ya + 36, "能安全跳过的 KV 页比例", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 34, "就算知道真实答案，", { size: 12, cls: "muted" });
      T(svg, 0, h - 15, "也只能跳过三成左右", { size: 12, cls: "muted" });
    }
  });

  /* ================= 图 11: fig-capacity ================= */
  V.register("fig-capacity", (body, st) => {
    const C = V.color, W = widthOf(body);
    const steps = D.capacity.steps, full = D.capacity.fullContext;
    const narrow = W < 520;
    const labW = narrow ? 0 : 150, valW = narrow ? 0 : 96;
    const rowH = narrow ? 50 : 36, top = 34, bottom = 30;
    const h = top + steps.length * rowH + bottom;
    const svg = V.canvas(body, W, h, "显存里能装下的 KV 位置数");
    const xMax = 420000;
    const x = V.scale(0, xMax, labW, W - valW - 6);
    // full-context line
    L(svg, x(full), top - 10, x(full), top + steps.length * rowH, C.fg3, 1, "4 3");
    T(svg, x(full) + 5, top - 14, `一个满上下文 ${V.int(full)}`, { size: 11.5, cls: "muted" });
    steps.forEach(([name, v], i) => {
      const yy = top + i * rowH + (narrow ? 20 : 6);
      const bh = narrow ? 14 : 18;
      if (narrow) T(svg, 0, yy - 6, name, { size: 12 });
      else T(svg, labW - 10, yy + bh / 2 + 4, name, { size: 12, anchor: "end" });
      const fill = i === 0 ? C.base : C.kv;
      V.hbar(svg, x(0), yy, x(v) - x(0), bh, fill, 4);
      const last = i === steps.length - 1;
      const label = `${V.int(v)}${last ? `  · ${(v / full).toFixed(2)} 个满上下文` : ""}`;
      if (narrow) T(svg, W, yy - 6, last ? `${V.int(v)} · ×${(v / full).toFixed(2)}` : V.int(v), { size: 11.5, anchor: "end", cls: "mono", weight: last ? 600 : 400 });
      else T(svg, x(v) + 6, yy + bh / 2 + 4, label, { size: 12, cls: "mono", weight: last ? 600 : 400 });
      const prev = i ? steps[i - 1][1] : null;
      const hit = V.svg("rect", { x: 0, y: yy - (narrow ? 18 : 6), width: W, height: rowH, fill: "transparent" }, svg);
      V.hover(hit, `<b>${name}</b><br><span class="mono">${V.int(v)}</span> 个 KV 位置` +
        (prev ? `<br><span class="k">比上一步</span> <span class="mono">+${V.int(v - prev)}</span>` : "") +
        `<br><span class="k">相当于</span> <span class="mono">${(v / full).toFixed(2)}</span> 个满上下文`);
    });
    // axis ticks
    const ya = top + steps.length * rowH + 4;
    [0, 100000, 200000, 300000, 400000].forEach((v) => {
      if (narrow && (v === 100000 || v === 300000)) return;
      T(svg, x(v), ya + 14, v === 0 ? "0" : `${v / 10000} 万`, { size: 11, anchor: v === 0 ? "start" : "middle", cls: "muted" });
    });
  });

  /* ================= 图 13: fig-fork ================= */
  V.register("fig-fork", (body, st) => {
    const C = V.color, W = widthOf(body);
    const F = D.fork, CL = D.closedLoop;
    if (st.H === undefined) st.H = F.cut;
    const ctr = V.controls(body);
    const read = V.el("div", { class: "fc-read", "aria-live": "polite" }, body);
    const cw = cols(W, [1.55, 1], 760);
    const g = grid(body, cw);

    /* left: the fork */
    const w = cw[0], h = 250;
    const left = V.el("div", {}, g);
    const svg = V.canvas(left, w, h, "一个词的分叉");
    const maxAfter = F.long - FORK_POS; // 7,379
    const x0 = Math.min(150, w * 0.34), x1 = w - 34;
    const x = V.scale(0, maxAfter, x0, x1);
    const yV = 86, yI = 168, yMid = (yV + yI) / 2, yAxis = 214;
    // prefix
    const boxW = Math.min(70, x0 * 0.45);
    V.svg("rect", { x: 0, y: yMid - 17, width: boxW, height: 34, rx: 6, fill: C.bg2 }, svg);
    T(svg, boxW / 2, yMid + 5, "… re-", { size: 14, anchor: "middle", cls: "mono" });
    T(svg, 0, yMid - 26, "同一段真实历史", { size: 11.5, cls: "muted" });
    const forkX = boxW;
    const mx = (forkX + x0) / 2;
    V.svg("path", { d: `M${forkX},${yMid} C${mx},${yMid} ${mx},${yV} ${x0},${yV}`, stroke: C.ours, "stroke-width": 2.5, fill: "none" }, svg);
    V.svg("path", { d: `M${forkX},${yMid} C${mx},${yMid} ${mx},${yI} ${x0},${yI}`, stroke: C.fg3, "stroke-width": 2.5, fill: "none" }, svg);
    T(svg, x0 - 4, yV - 10, "verify", { size: 13, anchor: "end", cls: "mono" });
    T(svg, x0 - 4, yI + 21, "identify", { size: 13, anchor: "end", cls: "mono" });
    T(svg, 0, yMid + 36, `TV ${F.tv}`, { size: 11, cls: "muted" });
    // axis
    L(svg, x0, yAxis, x1, yAxis, C.rule, 1);
    const tks = w < 520 ? [0, 4000] : [0, 2000, 4000, 6000];
    tks.forEach((v) => { L(svg, x(v), yAxis, x(v), yAxis + 4, C.rule, 1); T(svg, x(v), yAxis + 17, V.int(v), { size: 11, anchor: "middle", cls: "muted mono" }); });
    T(svg, x1, yAxis + 34, "分叉之后的 token 数", { size: 11.5, anchor: "end", cls: "muted" });
    // dynamic layer
    const dyn = V.svg("g", {}, svg);
    function drawFork() {
      while (dyn.firstChild) dyn.removeChild(dyn.firstChild);
      const v = Math.max(0, st.H - FORK_POS);
      const xc = x(Math.min(v, maxAfter));
      // unseen region
      if (xc < x1 - 2) V.svg("rect", { x: xc, y: 40, width: x1 + 30 - xc, height: yAxis - 40, fill: C.bg2, opacity: 0.75 }, dyn);
      if (x1 - xc > 70) T(dyn, (xc + x1 + 30) / 2, yMid + 4, "截断之后：看不到", { size: 11.5, anchor: "middle", cls: "faint" });
      // verify
      const vEnd = Math.min(v, maxAfter);
      L(dyn, x0, yV, x(vEnd), yV, C.ours, 2.5);
      // identify
      const iDone = v >= F.identifyEnds;
      const iEnd = Math.min(v, F.identifyEnds);
      L(dyn, x0, yI, x(iEnd), yI, C.fg3, 2.5);
      if (iDone) {
        V.svg("circle", { cx: x(F.identifyEnds), cy: yI, r: 4.5, fill: C.fg3 }, dyn);
        T(dyn, x(F.identifyEnds) - 8, yI + 22, `结束于 ${V.int(F.identifyEnds)}`, { size: 12, anchor: "end" });
      }
      if (v >= maxAfter) {
        V.svg("path", { d: `M${x(maxAfter) + 2},${yV - 6} L${x(maxAfter) + 10},${yV} L${x(maxAfter) + 2},${yV + 6}`, stroke: C.ours, "stroke-width": 2, fill: "none" }, dyn);
        T(dyn, x(maxAfter) - 8, yV - 13, `过了 ${V.int(F.verifyOpenPast)} 还没停`, { size: 12, anchor: "end" });
      }
      // curtain
      L(dyn, xc, 36, xc, yAxis, C.fg, 1, "4 3");
      T(dyn, Math.min(xc, x1 - 2), 30, `截断：分叉后 ${V.int(v)} 个 token`, { size: 11.5, anchor: xc > w - 150 ? "end" : "middle" });
      // hover targets
      const hv = L(dyn, x0, yV, x(vEnd), yV, "transparent", 14);
      V.hover(hv, `<b>verify 分支</b><br>截到 8,192 时，分叉后 <span class="mono">${V.int(F.verifyOpenPast)}</span> 个 token 仍在推理（还没结束）`);
      const hi = L(dyn, x0, yI, x(iEnd), yI, "transparent", 14);
      V.hover(hi, `<b>identify 分支</b><br>在分叉后 <span class="mono">${V.int(F.identifyEnds)}</span> 个 token 处自然结束`);
      // readout
      let msg;
      if (v >= maxAfter) msg = `截到 <span class="big">${V.int(st.H)}</span>：identify 在 5,829 结束，verify 过了 7,379 还没停，<b>至少差 ${V.int(F.verifyOpenPast - F.identifyEnds)} 个 token</b>。`;
      else if (iDone) msg = `截到 <span class="big">${V.int(st.H)}</span>：identify 已经结束，verify 还在推理，已经差出 ${V.int(v - F.identifyEnds)} 个 token。`;
      else msg = `截到 <span class="big">${V.int(st.H)}</span>：两支都还在推理，看不出任何差别。`;
      read.innerHTML = msg;
      effRows.forEach(([Hval, el]) => el.classList.toggle("on", st.H === Hval));
    }
    V.slider(ctr, {
      label: "本轮输出截断 H", min: F.cut, max: F.long, step: 128, value: st.H,
      format: (v) => V.int(v), onInput: (v) => { st.H = v; drawFork(); }
    });
    // weighted effect + other forks
    const eff = V.el("div", { class: "fc-eff" }, left);
    const e1 = F.effect1024, e2 = F.effect8192;
    const r1 = V.el("div", {}, eff, `按概率加权，截到 1,024：每轮 <span class="mono">+${e1[0]}</span> 词 [<span class="mono">${e1[1]}, +${e1[2]}</span>]，区间跨过 0`);
    const r2 = V.el("div", {}, eff, `按概率加权，放到 8,192：每轮 <span class="mono">+${V.int(e2[0])}</span> 词 [<span class="mono">${V.int(e2[1])}, ${V.int(e2[2])}</span>]`);
    V.el("div", {}, eff, `其他分叉（8,192）：` + F.others.map(([k, v, ge]) => `${k} <span class="mono">${ge ? "≥ " : ""}${v > 0 ? "+" : "−"}${V.int(Math.abs(v))}</span>`).join(" · "));
    const effRows = [[F.cut, r1], [F.long, r2]];
    drawFork();

    /* right: closed-loop successes */
    {
      const w2 = cw[1] || cw[0], h2 = 300;
      const svg2 = V.canvas(g, w2, h2, "200 个配对 LIBERO 任务的成功数");
      T(svg2, 0, 15, "200 个 LIBERO 任务的成功数", { size: 13, weight: 600 });
      const ml = 34, mr = 12, mt = 46, mb = 46;
      const x = V.scale(0.0015, 0.0060, ml, w2 - mr), y = V.scale(125, 150, h2 - mb, mt);
      [125, 130, 135, 140, 145, 150].forEach((v) => {
        L(svg2, ml, y(v), w2 - mr, y(v), C.rule, 1, null, { class: "grid", opacity: 0.6 });
        T(svg2, ml - 6, y(v) + 4, v, { size: 11, anchor: "end", cls: "muted mono" });
      });
      [0.002, 0.004, 0.006].forEach((v) => T(svg2, x(v), h2 - mb + 17, v.toFixed(3), { size: 11, anchor: v === 0.006 ? "end" : "middle", cls: "muted mono" }));
      T(svg2, w2 - mr, h2 - mb + 34, "和原模型的 KL", { size: 11.5, anchor: "end", cls: "muted" });
      // production line
      L(svg2, ml, y(CL.prod), w2 - mr, y(CL.prod), C.fg3, 1, "5 4");
      T(svg2, w2 - mr, y(CL.prod) - 6, `生产部署 ${CL.prod}`, { size: 11.5, anchor: "end", cls: "muted" });
      // bracket for the KL 0.0051 group
      const g51 = CL.variants.filter((v) => v.kl > 0.004);
      const bx = x(0.005056) - 16;
      const yTop = y(Math.max(...g51.map((v) => v.solved))), yBot = y(Math.min(...g51.map((v) => v.solved)));
      V.svg("path", { d: `M${bx + 5},${yTop} H${bx} V${yBot} H${bx + 5}`, stroke: C.fg3, "stroke-width": 1, fill: "none" }, svg2);
      T(svg2, bx - 6, (yTop + yBot) / 2 - 2, "KL 一样", { size: 11.5, anchor: "end" });
      T(svg2, bx - 6, (yTop + yBot) / 2 + 13, "差 15 个", { size: 11.5, anchor: "end" });
      CL.variants.forEach((v) => {
        const c = V.svg("circle", { cx: x(v.kl), cy: y(v.solved), r: 5, fill: C.base, stroke: C.bg, "stroke-width": 2 }, svg2);
        const hit = V.svg("circle", { cx: x(v.kl), cy: y(v.solved), r: 12, fill: "transparent" }, svg2);
        V.hover(hit, `<b>另一个部署</b><br><span class="k">KL</span> <span class="mono">${v.kl.toFixed(4)}</span> · 成功 <span class="mono">${v.solved}/200</span><br><span class="k">这些部署在工具调用格式与上下文处理上也不同，根因没有完全查清</span>`);
        if (v.kl < 0.004) T(svg2, x(v.kl) + 9, y(v.solved) + 4, v.solved, { size: 11, cls: "muted mono" });
      });
      const ox = x(D.headline.kl), oy = y(CL.ours);
      V.svg("circle", { cx: ox, cy: oy, r: 6.5, fill: C.ours, stroke: C.bg, "stroke-width": 2 }, svg2);
      T(svg2, ox + 10, oy + 4, `我们 ${CL.ours}`, { size: 12, weight: 600 });
      const ohit = V.svg("circle", { cx: ox, cy: oy, r: 13, fill: "transparent" }, svg2);
      V.hover(ohit, `<b>我们</b><br>成功 <span class="mono">${CL.ours}/200</span>，生产部署 <span class="mono">${CL.prod}/200</span><br>差 <span class="mono">${CL.diff}</span> 个百分点 [<span class="mono">${CL.ci[0]}, +${CL.ci[1]}</span>]，p = <span class="mono">${CL.p}</span>`);
      // legend
      V.svg("circle", { cx: 5, cy: 31, r: 4.5, fill: C.base }, svg2); T(svg2, 14, 35, "其他部署", { size: 11.5, cls: "muted" });
      V.svg("circle", { cx: 80, cy: 31, r: 4.5, fill: C.ours }, svg2); T(svg2, 89, 35, "我们", { size: 11.5, cls: "muted" });
    }
  });

  /* ================= 图 14: fig-walls ================= */
  V.register("fig-walls", (body, st) => {
    const C = V.color, W = widthOf(body);
    const cw = cols(W, [1, 1, 1], 760);
    const g = grid(body, cw);
    const Wl = D.walls;
    const colW = (i) => cw[i] || cw[0];

    /* 1. fewer bytes */
    {
      const w = colW(0), h = 330;
      const svg = V.canvas(g, w, h, "少读的尽头");
      T(svg, 0, 15, "少读：再压就过门限", { size: 13, weight: 600 });
      const ml = 38, mr = 10, mt = 40, plotB = 168;
      const x = V.scale(15.2, 19.0, ml, w - mr), y = V.scale(0, 0.018, plotB, mt);
      [0, 0.006, 0.012, 0.018].forEach((v) => {
        L(svg, ml, y(v), w - mr, y(v), C.rule, 1, null, { class: "grid", opacity: v === 0 ? 1 : 0.6 });
        T(svg, ml - 5, y(v) + 4, v === 0 ? "0" : v.toFixed(3), { size: 10.5, anchor: "end", cls: "muted mono" });
      });
      [16, 17, 18, 19].forEach((v) => T(svg, x(v), plotB + 15, `${v}`, { size: 10.5, anchor: "middle", cls: "muted mono" }));
      T(svg, w - mr, plotB + 30, "解码权重大小（GB）", { size: 11, anchor: "end", cls: "muted" });
      T(svg, ml, 31, "KL", { size: 11, cls: "muted" });
      const gate = D.shortLong.longGate;
      L(svg, ml, y(gate), w - mr, y(gate), C.fg3, 1, "4 3");
      T(svg, ml + 4, y(gate) + 14, "门限 0.0085", { size: 11, cls: "muted" });
      SIZE_SWEEP.forEach((p) => {
        const pass = p.kl <= gate;
        V.svg("circle", { cx: x(p.gb), cy: y(p.kl), r: 4.5, fill: pass ? C.good : C.bad, stroke: C.bg, "stroke-width": 1.5 }, svg);
        const hit = V.svg("circle", { cx: x(p.gb), cy: y(p.kl), r: 11, fill: "transparent" }, svg);
        V.hover(hit, `<b>${p.gb} GB</b>${p.note ? "（" + p.note + "）" : ""}<br><span class="k">KL</span> <span class="mono">${p.kl.toFixed(4)}</span> · ${pass ? "过门限" : "不过门限"}` +
          (p.speed ? `<br><span class="k">单会话速度（相对 18.76 GB）</span> <span class="mono">${p.speed.toFixed(3)}×</span>` : ""));
      });
      T(svg, x(18.76), y(0.007241) + 18, "部署", { size: 11, anchor: "middle", cls: "muted" });
      // legend
      V.svg("circle", { cx: ml + 4, cy: plotB + 46, r: 4, fill: C.good }, svg); T(svg, ml + 12, plotB + 50, "过门限", { size: 11, cls: "muted" });
      V.svg("circle", { cx: ml + 66, cy: plotB + 46, r: 4, fill: C.bad }, svg); T(svg, ml + 74, plotB + 50, "不过", { size: 11, cls: "muted" });
      T(svg, w - mr, plotB + 50, `更小也只快 ${Wl.weights.speed[0]}–${Wl.weights.speed[1]}×`, { size: 11, anchor: "end", cls: "muted" });
      // kernel bars
      const ky = plotB + 76;
      T(svg, 0, ky, "16 行时一组混合层的耗时（µs）", { size: 11.5, cls: "muted" });
      const ks = [["4 比特", Wl.weights.w4us], ["8 比特", Wl.weights.w8us], ["6 比特", Wl.weights.w6us]];
      const kx = V.scale(0, 420, 46, w - 40);
      ks.forEach(([k, v], i) => {
        const yy = ky + 10 + i * 20;
        T(svg, 0, yy + 10, k, { size: 11.5 });
        V.hbar(svg, kx(0), yy, kx(v) - kx(0), 12, i === 2 ? C.fg3 : C.base, 3);
        T(svg, kx(v) + 5, yy + 10, v, { size: 11, cls: "mono" });
        const hit = V.svg("rect", { x: 0, y: yy - 3, width: w, height: 18, fill: "transparent" }, svg);
        V.hover(hit, `<b>${k}</b> 投影，16 行（一组：3 层线性注意力 + 1 层注意力）<br><span class="mono">${v} µs</span>${i === 2 ? "<br>6 比特反而比 8 比特慢" : ""}`);
      });
      T(svg, 0, h - 6, "6 比特反而比 8 比特还慢", { size: 11.5 });
    }

    /* 2. more tokens per pass */
    {
      const w = colW(1), h = 330;
      const svg = V.canvas(g, w, h, "多确认的尽头");
      T(svg, 0, 15, "多确认：草稿再改也有限", { size: 13, weight: 600 });
      T(svg, 0, 32, "相对当前系统（1.0 = 不变）", { size: 11.5, cls: "muted" });
      const x = V.scale(0.80, 1.10, 6, w - 12);
      const rows = [
        { k: "草稿再细化一遍", s: "整体速度", lo: Wl.draft.twoPass[0], hi: Wl.draft.twoPass[1], lab: `${Wl.draft.twoPass[0]}–${Wl.draft.twoPass[1]}×` },
        { k: "免费给出未来的目标状态", s: "每步确认，16 宽", lo: 1, hi: 1 + Wl.draft.freeFuture[0] / 100, lab: `+${Wl.draft.freeFuture[0]}%` },
        { k: "免费给出未来的目标状态", s: "每步确认，32 宽", lo: 1, hi: 1 + Wl.draft.freeFuture[1] / 100, lab: `+${Wl.draft.freeFuture[1]}%` }
      ];
      const top = 70, rowH = 62;
      rows.forEach((r, i) => {
        const y0 = top + i * rowH;
        T(svg, 0, y0, r.k, { size: 12 });
        T(svg, 0, y0 + 15, r.s, { size: 11, cls: "muted" });
        const xa = x(Math.min(r.lo, r.hi)), xb = x(Math.max(r.lo, r.hi));
        V.svg("rect", { x: xa, y: y0 + 22, width: Math.max(3, xb - xa), height: 12, rx: 3, fill: C.draft }, svg);
        const below = r.hi < 1;
        T(svg, below ? xa - 5 : xb + 5, y0 + 32, r.lab, { size: 11.5, anchor: below ? "end" : "start", cls: "mono" });
        const hit = V.svg("rect", { x: 0, y: y0 - 12, width: w, height: rowH - 8, fill: "transparent" }, svg);
        V.hover(hit, `<b>${r.k}</b>（${r.s}）<br><span class="mono">${r.lab}</span>` + (i === 0 ? "<br>细化后分布变平，树反而变浅" : "<br>即使白送未来的信息，也只多这么一点"));
      });
      const yb = top + rows.length * rowH - 16;
      L(svg, x(1), top - 14, x(1), yb, C.fg3, 1, "3 3");
      [0.8, 0.9, 1.0].forEach((v) => T(svg, x(v), yb + 14, `${v.toFixed(2)}`, { size: 10.5, anchor: "middle", cls: "muted mono" }));
      T(svg, 0, h - 26, "草稿只看得到有限的窗口，", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 6, "猜测树的深度到顶了", { size: 11.5, cls: "muted" });
    }

    /* 3. KV reads */
    {
      const w = colW(2), h = 330;
      const svg = V.canvas(g, w, h, "读 KV 的尽头");
      T(svg, 0, 15, "读 KV：跳不过、压不划算", { size: 13, weight: 600 });
      // 96 dots -> page
      const gx0 = 6, gy0 = 44, step = 9.5;
      for (let i = 0; i < 96; i++) {
        const c = i % 12, r = Math.floor(i / 12);
        V.svg("circle", { cx: gx0 + c * step, cy: gy0 + r * step, r: 2.6, fill: C.ours, opacity: 0.6 }, svg);
      }
      const ax = gx0 + 12 * step + 8, ay = gy0 + 3.5 * step;
      V.svg("path", { d: `M${ax},${ay} H${ax + 26}`, stroke: C.fg3, "stroke-width": 1.2, fill: "none" }, svg);
      V.svg("path", { d: `M${ax + 21},${ay - 4} L${ax + 27},${ay} L${ax + 21},${ay + 4}`, stroke: C.fg3, "stroke-width": 1.2, fill: "none" }, svg);
      V.svg("rect", { x: ax + 32, y: ay - 22, width: 34, height: 44, rx: 4, fill: C.kv }, svg);
      const kvHit = V.svg("rect", { x: 0, y: gy0 - 8, width: ax + 70, height: 8 * step + 10, fill: "transparent" }, svg);
      V.hover(kvHit, `<b>96 个查询共享每一页</b><br>16 个候选 × 6 个查询头；瓶颈在算，不在读（见图 10）`);
      T(svg, 0, gy0 + 8 * step + 14, "96 个查询共享每一页", { size: 12 });
      // oracle mini bar
      const o = D.kvpage.oracle;
      const x = V.scale(0, 100, 4, w - 10), yb = 196;
      V.svg("rect", { x: x(o.need[0]), y: yb - 14, width: x(o.need[1]) - x(o.need[0]), height: 28, fill: C.hl }, svg);
      V.svg("rect", { x: x(o.avg[0]), y: yb - 6, width: x(o.avg[1]) - x(o.avg[0]), height: 12, rx: 3, fill: C.kv }, svg);
      L(svg, x(0), yb + 18, x(100), yb + 18, C.rule, 1);
      [0, 50, 100].forEach((v) => T(svg, x(v), yb + 31, `${v}%`, { size: 10.5, anchor: v === 0 ? "start" : v === 100 ? "end" : "middle", cls: "muted mono" }));
      T(svg, x(o.avg[0]), yb - 12, `能跳 ≤ ${Math.round(o.avg[1])}%`, { size: 11.5 });
      T(svg, x(o.need[1]), yb - 20, `需要 ${o.need[0]}–${o.need[1]}%`, { size: 11.5, anchor: "end" });
      const oh = V.svg("rect", { x: 0, y: yb - 34, width: w, height: 70, fill: "transparent" }, svg);
      V.hover(oh, `<b>理想 oracle</b>：平均最多跳过 <span class="mono">${o.avg[0]}–${o.avg[1]}%</span> 的页，单次最好 <span class="mono">${o.best}%</span><br>要有意义的加速需要 <span class="mono">${o.need[0]}–${o.need[1]}%</span>`);
      T(svg, 0, h - 46, "FP8 KV：字节 −27%，指令 +63%", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 26, "旧 KV 又丢不得（发现 3）", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 6, "（见图 9、图 10）", { size: 11.5, cls: "muted" });
    }

    /* bottom strip: request-level bounds */
    const tiles = V.el("div", { class: "fc-tiles" }, body);
    const A = Wl.amdahl;
    [
      ["首 token 等待清零", `${A.zeroTTFT}×`, "推算", "保持我们的解码速度，把每轮首 token 之前的时间全部清零，相对生产部署也只有 6.85 倍（在开发配对上推算）"],
      ["首 token 之后的解码再快 10 倍", `${A.decode10x}×`, "推算", "保持首 token 之前的时间，把之后的解码再加速 10 倍，相对生产部署也只有 6.92 倍（在开发配对上推算）"],
      ["只读权重、什么都不算", `${Wl.weights.weightsOnly}`, "tok/s 上限", "每步读 20.1 GB 权重 ≈ 13.2 ms，每步确认 4.5 个 token：不算注意力、递归和预填充，上限约 342 tok/s"]
    ].forEach(([k, v, t, tip]) => {
      const el = V.el("div", { class: "fc-tile", tabindex: "0" }, tiles, `<div class="k">${k}</div><div class="v">${v}<span class="t">${t}</span></div>`);
      V.hover(el, tip);
    });
  });
})();
