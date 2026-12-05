/* Figures C: fig-memory (Figure 9), fig-kvpage (Figure 10), fig-capacity (Figure 11), fig-fork (Figure 13),
   fig-walls (Figure 14). All numbers come from window.D; the few that are not in D are constants below with their
   sources. */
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
    { gb: 18.26, kl: 0.008068, speed: null, note: "B3: 4-bit through layer 27" },
    { gb: 18.76, kl: 0.007241, speed: 1.0, note: "the deployed size" }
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
  const muted = (s) => `<br><span style="color:var(--fg3);font-size:13px">${s}</span>`;

  /* entrance animations: each maker sets the start state and returns a function that plays to the end state */
  const EASE = "cubic-bezier(.2,.7,.2,1)";
  function growY(el, delay) {
    el.style.transformBox = "fill-box"; el.style.transformOrigin = "50% 100%"; el.style.transform = "scaleY(0)";
    el.style.transition = `transform 800ms ${EASE} ${delay}ms`;
    return () => { el.style.transform = "scaleY(1)"; };
  }
  function drawOn(el, delay, ms = 900) {
    const len = el.getTotalLength ? el.getTotalLength() : 0;
    if (!len) return () => {};
    el.style.strokeDasharray = `${len}`; el.style.strokeDashoffset = `${len}`;
    el.style.transition = `stroke-dashoffset ${ms}ms ${EASE} ${delay}ms`;
    return () => { el.style.strokeDashoffset = "0"; setTimeout(() => { el.style.strokeDasharray = ""; el.style.strokeDashoffset = ""; }, delay + ms + 60); };
  }
  function fadeIn(el, delay, ms = 600) {
    el.style.opacity = "0"; el.style.transition = `opacity ${ms}ms ease-out ${delay}ms`;
    return () => { el.style.opacity = ""; };
  }
  /* play the queued makers once, when target scrolls into view; later rebuilds draw the end state directly */
  function entrance(target, st, key, makers) {
    if (st[key] || V.reduced()) return;
    const plays = makers.map((m) => m());
    V.onVisible(target, () => { st[key] = true; requestAnimationFrame(() => requestAnimationFrame(() => plays.forEach((f) => f()))); });
  }

  /* ================= Figure 9: fig-memory ================= */
  V.register("fig-memory", (body, st) => {
    const C = V.color, W = widthOf(body);
    const narrow = W < 480;
    if (st.k === undefined) st.k = 0;
    const pts = D.memory.keepOld; // [[100, kl], [30, kl], [20, kl]]
    const gate = D.shortLong.longGate;
    const restored = D.memory.restoredStateDropOld;

    const ctr = V.controls(body);
    const read = V.el("div", { class: "fc-read", "aria-live": "polite" }, body);

    /* top: KL by how much old-reasoning KV is kept */
    const H1 = 236, ml = narrow ? 40 : 48, mr = 14, mt = 22, mb = 52;
    const svg = V.canvas(body, W, H1, "Error versus how much old-reasoning KV is kept");
    const yMax = 0.09;
    const y = V.scale(0, yMax, H1 - mb, mt);
    [0, 0.02, 0.04, 0.06, 0.08].forEach((v) => {
      L(svg, ml, y(v), W - mr, y(v), C.rule, 1, null, { class: "grid", opacity: v === 0 ? 1 : 0.6 });
      T(svg, ml - 6, y(v) + 4, v === 0 ? "0" : v.toFixed(2), { size: 11, anchor: "end", cls: "muted mono" });
    });
    T(svg, ml, 12, "KL (lower is better)", { size: 11.5, cls: "muted" });
    const items = [
      ...pts.map(([p, kl], i) => ({ label: `Keep ${p}%`, sub: i === 0 ? "(all kept)" : "", kl, kind: "keep", i })),
      { label: narrow ? "Snapshot" : "Restored snapshot", sub: narrow ? "no old KV" : "old KV dropped", kl: restored, kind: "restored" }
    ];
    const n = items.length, slot = (W - ml - mr) / n, bw = Math.min(64, slot * 0.46);
    const bars = [], vals = [], intro = [];
    items.forEach((it, j) => {
      const cx = ml + slot * (j + 0.5), x = cx - bw / 2;
      const fill = it.kind === "keep" ? C.kv : C.base;
      const b = V.bar(svg, x, y(it.kl), bw, y(0) - y(it.kl), fill);
      bars.push(b);
      const vy = it.kl < gate * 1.5 ? y(gate) - 8 : y(it.kl) - 7;
      const v = T(svg, cx, vy, V.fmt(it.kl, 4), { size: 12, anchor: "middle", cls: "mono" });
      vals.push(v);
      intro.push(() => growY(b, j * 110), () => fadeIn(v, 520 + j * 110));
      T(svg, cx, H1 - mb + 19, it.label, { size: 12, anchor: "middle" });
      if (it.sub) T(svg, cx, H1 - mb + 35, it.sub, { size: 11.5, anchor: "middle", cls: "muted" });
      const hit = V.svg("rect", { x: cx - slot / 2 + 2, y: mt, width: slot - 4, height: H1 - mb - mt, fill: "transparent" }, svg);
      const pass = it.kl <= gate;
      const title = it.kind === "keep" ? `Keep ${pts[it.i][0]}% of old-reasoning KV` : "Restored memory snapshot, old KV dropped";
      V.hover(hit, () => `<b>${title}</b><br><span class="k">KL</span> <span class="mono">${V.fmt(it.kl, 6)}</span> · ${pass ? "passes" : "fails"} the long-history gate (0.0085)` +
        (it.kind === "restored" ? `<br><span class="k">The memory snapshot matches the original byte for byte; only the earlier reasoning KV is dropped</span>` : ""));
      if (it.kind === "keep") hit.addEventListener("click", () => { st.k = it.i; slider.value = it.i; slider.dispatchEvent(new Event("input")); });
    });
    // gate line
    const gateLine = L(svg, ml, y(gate), W - mr, y(gate), C.fg3, 1, "4 3");
    intro.push(() => fadeIn(gateLine, 200));
    if (narrow) T(svg, ml - 6, y(gate) - 3, "gate", { size: 10.5, anchor: "end", cls: "muted" });
    else T(svg, ml + slot, y(gate) - 6, "gate 0.0085", { size: 11.5, anchor: "middle", cls: "muted" });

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
      read.innerHTML = `Keeping ${p}% of old-reasoning KV: KL <span class="big">${V.fmt(kl, 4)}</span>` +
        `<span class="pill ${pass ? "pass" : "fail"}">${pass ? "passes the gate" : "fails the gate"}</span>` +
        (k > 0 ? muted(`${times.toFixed(1)}× the error of keeping it all`) : muted("Drag the slider to keep less old KV"));
    }
    const slider = V.slider(ctr, {
      label: narrow ? "Old KV kept" : "Old-reasoning KV kept", min: 0, max: 2, step: 1, value: st.k,
      format: (i) => `${pts[i][0]}%`, onInput: (i) => { st.k = i; update(); }
    });
    update();
    entrance(svg, st, "inTop", intro);

    /* bottom: how long each memory remembers (schematic) */
    const H2 = narrow ? 250 : 236, ml2 = narrow ? 40 : 48, mt2 = narrow ? 62 : 40, mb2 = 40;
    const svg2 = V.canvas(body, W, H2, "How long each memory remembers (schematic)");
    svg2.style.marginTop = "18px";
    T(svg2, 0, 15, "How long it remembers (schematic)", { size: 13, weight: 600 });
    if (narrow) {
      T(svg2, 0, 31, "x: how many tokens back", { size: 11.5, cls: "muted" });
      T(svg2, 0, 46, "y: how much of that content remains", { size: 11.5, cls: "muted" });
    } else T(svg2, 0, 31, "x: how many tokens back; y: how much of that content remains", { size: 11.5, cls: "muted" });
    const dMax = 4096;
    const x2 = V.scale(0, dMax, ml2, W - 16), y2 = V.scale(0, 1, H2 - mb2, mt2 + 6);
    [0, 0.5, 1].forEach((v) => {
      L(svg2, ml2, y2(v), W - 16, y2(v), C.rule, 1, null, { class: "grid", opacity: v === 0 ? 1 : 0.6 });
      T(svg2, ml2 - 6, y2(v) + 4, v === 0 ? "0" : v === 1 ? "all" : "half", { size: 11, anchor: "end", cls: "muted" });
    });
    [0, 1024, 2048, 3072, 4096].forEach((d) => {
      if (narrow && (d === 1024 || d === 3072)) return;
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
    T(svg2, W - 16, y2(1) - 7, "Attention KV: kept as is", { size: 12, anchor: "end" });
    const lx = x2(narrow ? 700 : 760), ly = y2(narrow ? 0.14 : 0.2);
    L(svg2, x2(330), y2(fast(330)), lx - 4, ly - 4, C.fg5, 1);
    T(svg2, lx, ly, narrow ? "Most heads forget fast" : "Most heads forget quickly", { size: 12 });
    T(svg2, W - 16, y2(slow(2500)) - 12, narrow ? "A few slow heads" : "A few slow heads (9–19 per layer > 0.1)", { size: 11.5, anchor: "end" });
    if (!narrow) {
      T(svg2, x2(2048) + 6, H2 - mb2 - 26, "After 2,048 tokens:", { size: 11.5, cls: "muted" });
      T(svg2, x2(2048) + 6, H2 - mb2 - 11, "most heads retain ≤ 0.00017 (measured)", { size: 11.5, cls: "muted" });
    }
    const markHit = V.svg("rect", { x: x2(2048) - 7, y: mt2, width: 14, height: H2 - mb2 - mt2, fill: "transparent" }, svg2);
    V.hover(markHit, "<b>2,048 tokens</b><br>Measured: in the longest-retaining layers, the median head retains ≤ 0.00017");
    entrance(svg2, st, "inBottom", [() => drawOn(kvLine, 0, 800), () => drawOn(fastP, 150, 900), () => fadeIn(slowP, 350, 700)]);
    // hover targets (wider than the marks)
    [[kvLine, "<b>Attention KV</b><br>Every token's KV is stored as is until the task ends, so distant content can always be found again"],
     [fastP, "<b>Most linear-attention heads</b> (schematic)<br>Measured: in the longest-retaining layers, the median head retains ≤ 0.00017 after 2,048 tokens"],
     [slowP, "<b>A few slow heads</b> (schematic)<br>Measured: 9–19 heads per layer still retain > 0.1 after 2,048 tokens"]
    ].forEach(([pth, html]) => {
      const hit = V.svg("path", { d: pth.getAttribute("d"), stroke: "transparent", "stroke-width": 14, fill: "none" }, svg2);
      V.hover(hit, html);
    });
  });

  /* ================= Figure 10: fig-kvpage ================= */
  V.register("fig-kvpage", (body, st) => {
    const C = V.color, W = widthOf(body);
    const cw = cols(W, [1.25, 1, 0.85], 760);
    const g = grid(body, cw);
    const K = D.kvpage;

    /* left: 16 candidates x 6 query heads -> one page */
    {
      const w = cw[0], h = 300;
      const svg = V.canvas(g, w, h, "96 queries share one KV page");
      T(svg, 0, 15, "The tree's 16 candidates × 6 query heads", { size: 13, weight: 600 });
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
        V.hover(hit, `<b>Candidate #${idx}</b><br>All 6 of its query heads read this page,<br>and so do the 90 queries of the other 15 candidates`,
          () => {
            nodes.forEach((nd) => {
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
      V.hover(page, `<b>1 KV page</b> (K and V for 16 tokens)<br>${K.treeRows} candidates × ${K.qPerKv} query heads = ${K.queries} queries all read it`);
      T(svg, px + pageW / 2, py + pageH + 17, "1 KV page", { size: 12, anchor: "middle" });
      T(svg, px + pageW / 2, py + pageH + 32, "(16 tokens)", { size: 11, anchor: "middle", cls: "muted" });
      T(svg, 0, h - 34, `${K.treeRows} × ${K.qPerKv} = ${K.queries} queries → 1 KV page`, { size: 13, weight: 600 });
      T(svg, 0, h - 15, "If any one query needs a page, it cannot be skipped", { size: 12, cls: "muted" });
    }

    /* middle: FP8 KV indexed to BF16 */
    {
      const w = cw[1] || cw[0], h = 300;
      const svg = V.canvas(g, w, h, "FP8 KV relative to BF16");
      T(svg, 0, 15, "FP8 KV vs BF16", { size: 13, weight: 600 });
      // legend
      V.bar(svg, 0, 28, 10, 10, C.base, 2); T(svg, 15, 37, "BF16", { size: 11.5, cls: "muted" });
      V.bar(svg, 58, 28, 10, 10, C.kv, 2); T(svg, 73, 37, "FP8", { size: 11.5, cls: "muted" });
      const f = K.fp8;
      const rows = [
        { k: "Bytes read", u: "MB", a: f.bytes[0], b: f.bytes[1], tag: "−27%" },
        { k: "Instructions", u: "M", a: f.instr[0], b: f.instr[1], tag: "+63%" },
        { k: "Time, 16 layers", u: "ms", a: f.ms16[0], b: f.ms16[1], tag: "+11%, slower" }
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
      T(svg, 0, h - 15, "Fewer bytes, yet more instructions", { size: 12, cls: "muted" });
    }

    /* right: oracle page skipping */
    {
      const w = cw[2] || cw[0], h = 300;
      const svg = V.canvas(g, w, h, "How many KV pages an ideal oracle could skip");
      T(svg, 0, 15, "What an oracle can skip", { size: 13, weight: 600 });
      T(svg, 0, 32, "Each query may lose at most", { size: 11.5, cls: "muted" });
      T(svg, 0, 47, "0.005 probability", { size: 11.5, cls: "muted" });
      const o = K.oracle;
      const x = V.scale(0, 100, 4, w - 8);
      const ya = 190;
      // needed band
      V.svg("rect", { x: x(o.need[0]), y: 84, width: x(o.need[1]) - x(o.need[0]), height: ya - 84, fill: C.hl }, svg);
      T(svg, x((o.need[0] + o.need[1]) / 2), 78, `needed ${o.need[0]}–${o.need[1]}%`, { size: 12, anchor: "middle" });
      const needHit = V.svg("rect", { x: x(o.need[0]), y: 70, width: x(o.need[1]) - x(o.need[0]), height: ya - 70, fill: "transparent" }, svg);
      V.hover(needHit, `<b>Needed for a meaningful speedup</b><br>≥ 55% at medium context, ≥ 75% at extreme context`);
      // average range
      V.svg("rect", { x: x(o.avg[0]), y: 132, width: x(o.avg[1]) - x(o.avg[0]), height: 16, rx: 4, fill: C.kv }, svg);
      T(svg, x(o.avg[0]), 124, `average ${Math.round(o.avg[0])}–${Math.round(o.avg[1])}%`, { size: 12 });
      const avgHit = V.svg("rect", { x: x(o.avg[0]) - 6, y: 116, width: x(o.avg[1]) - x(o.avg[0]) + 12, height: 36, fill: "transparent" }, svg);
      V.hover(avgHit, `<b>Ideal oracle, averaged per history</b><br>can safely skip at most <span class="mono">${o.avg[0]}–${o.avg[1]}%</span> of 16-token pages`);
      // best single pass
      L(svg, x(o.best), 150, x(o.best), 176, C.kv, 2);
      T(svg, x(o.best) - 5, 172, `best pass ${o.best}%`, { size: 11.5, anchor: "end", cls: "muted" });
      const bestHit = V.svg("rect", { x: x(o.best) - 6, y: 150, width: 12, height: 28, fill: "transparent" }, svg);
      V.hover(bestHit, `<b>Best single pass</b><br>Across all measured verification passes, the most ever skipped was <span class="mono">${o.best}%</span>`);
      // axis
      L(svg, x(0), ya, x(100), ya, C.rule, 1);
      [0, 25, 50, 75, 100].forEach((v) => {
        L(svg, x(v), ya, x(v), ya + 4, C.rule, 1);
        T(svg, x(v), ya + 17, `${v}%`, { size: 11, anchor: v === 0 ? "start" : v === 100 ? "end" : "middle", cls: "muted mono" });
      });
      T(svg, 0, ya + 36, "Share of KV pages safely skipped", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 34, "Even knowing the true answer,", { size: 12, cls: "muted" });
      T(svg, 0, h - 15, "only about 30% can be skipped", { size: 12, cls: "muted" });
    }
  });

  /* ================= Figure 11: fig-capacity ================= */
  V.register("fig-capacity", (body, st) => {
    const C = V.color, W = widthOf(body);
    const steps = D.capacity.steps, full = D.capacity.fullContext;
    const narrow = W < 560;
    const labW = narrow ? 0 : 232, valW = narrow ? 0 : 112;
    const rowH = narrow ? 50 : 36, top = 34, bottom = 30;
    const h = top + steps.length * rowH + bottom;
    const svg = V.canvas(body, W, h, "KV positions that fit in GPU memory");
    const xMax = 420000;
    const x = V.scale(0, xMax, labW, W - valW - 6);
    // full-context line
    L(svg, x(full), top - 10, x(full), top + steps.length * rowH, C.fg3, 1, "4 3");
    T(svg, x(full) + 5, top - 14, `one full context: ${V.int(full)}`, { size: 11.5, cls: "muted" });
    steps.forEach(([name, v], i) => {
      const yy = top + i * rowH + (narrow ? 20 : 6);
      const bh = narrow ? 14 : 18;
      if (narrow) T(svg, 0, yy - 6, name, { size: 12 });
      else T(svg, labW - 10, yy + bh / 2 + 4, name, { size: 12, anchor: "end" });
      const fill = i === 0 ? C.base : C.kv;
      V.hbar(svg, x(0), yy, x(v) - x(0), bh, fill, 4);
      const last = i === steps.length - 1;
      const ratio = (v / full).toFixed(2);
      if (narrow) T(svg, W, yy - 6, last ? `${V.int(v)} (${ratio}×)` : V.int(v), { size: 11.5, anchor: "end", cls: "mono", weight: last ? 600 : 400 });
      else T(svg, x(v) + 6, yy + bh / 2 + 4, last ? `${V.int(v)} (${ratio}×)` : V.int(v), { size: 12, cls: "mono", weight: last ? 600 : 400 });
      const prev = i ? steps[i - 1][1] : null;
      const hit = V.svg("rect", { x: 0, y: yy - (narrow ? 18 : 6), width: W, height: rowH, fill: "transparent" }, svg);
      V.hover(hit, `<b>${name}</b><br><span class="mono">${V.int(v)}</span> KV positions` +
        (prev ? `<br><span class="k">over the previous step</span> <span class="mono">+${V.int(v - prev)}</span>` : "") +
        `<br><span class="k">equal to</span> <span class="mono">${ratio}</span> full contexts`);
    });
    // axis ticks
    const ya = top + steps.length * rowH + 4;
    [0, 100000, 200000, 300000, 400000].forEach((v) => {
      if (narrow && (v === 100000 || v === 300000)) return;
      T(svg, x(v), ya + 14, v === 0 ? "0" : `${v / 1000}k`, { size: 11, anchor: v === 0 ? "start" : "middle", cls: "muted mono" });
    });
  });

  /* ================= Figure 13: fig-fork ================= */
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
    const svg = V.canvas(left, w, h, "A one-word fork");
    const maxAfter = F.long - FORK_POS; // 7,379
    const x0 = Math.min(150, w * 0.34), x1 = w - 34;
    const x = V.scale(0, maxAfter, x0, x1);
    const yV = 86, yI = 168, yMid = (yV + yI) / 2, yAxis = 214;
    // prefix
    const boxW = Math.min(70, x0 * 0.45);
    V.svg("rect", { x: 0, y: yMid - 17, width: boxW, height: 34, rx: 6, fill: C.bg2 }, svg);
    T(svg, boxW / 2, yMid + 5, "… re-", { size: 14, anchor: "middle", cls: "mono" });
    T(svg, 0, yMid - 26, w < 520 ? "Real history" : "Same real history", { size: 11.5, cls: "muted" });
    const forkX = boxW;
    const mx = (forkX + x0) / 2;
    const curveV = V.svg("path", { d: `M${forkX},${yMid} C${mx},${yMid} ${mx},${yV} ${x0},${yV}`, stroke: C.ours, "stroke-width": 2.5, fill: "none" }, svg);
    const curveI = V.svg("path", { d: `M${forkX},${yMid} C${mx},${yMid} ${mx},${yI} ${x0},${yI}`, stroke: C.fg3, "stroke-width": 2.5, fill: "none" }, svg);
    T(svg, x0 - 4, yV - 10, "verify", { size: 13, anchor: "end", cls: "mono" });
    T(svg, x0 - 4, yI + 21, "identify", { size: 13, anchor: "end", cls: "mono" });
    T(svg, 0, yMid + 36, `TV ${F.tv}`, { size: 11, cls: "muted" });
    // axis
    L(svg, x0, yAxis, x1, yAxis, C.rule, 1);
    const tks = w < 520 ? [0, 4000] : [0, 2000, 4000, 6000];
    tks.forEach((v) => { L(svg, x(v), yAxis, x(v), yAxis + 4, C.rule, 1); T(svg, x(v), yAxis + 17, V.int(v), { size: 11, anchor: "middle", cls: "muted mono" }); });
    T(svg, x1, yAxis + 34, "tokens after the fork", { size: 11.5, anchor: "end", cls: "muted" });
    // dynamic layer
    const dyn = V.svg("g", {}, svg);
    let lineV, lineI;
    function drawFork() {
      while (dyn.firstChild) dyn.removeChild(dyn.firstChild);
      const v = Math.max(0, st.H - FORK_POS);
      const xc = x(Math.min(v, maxAfter));
      // unseen region
      if (xc < x1 - 2) V.svg("rect", { x: xc, y: 40, width: x1 + 30 - xc, height: yAxis - 40, fill: C.bg2, opacity: 0.75 }, dyn);
      if (x1 - xc > 110) T(dyn, (xc + x1 + 30) / 2, yMid + 4, "past the cap: unseen", { size: 11.5, anchor: "middle", cls: "faint" });
      // verify
      const vEnd = Math.min(v, maxAfter);
      lineV = L(dyn, x0, yV, x(vEnd), yV, C.ours, 2.5);
      // identify
      const iDone = v >= F.identifyEnds;
      const iEnd = Math.min(v, F.identifyEnds);
      lineI = L(dyn, x0, yI, x(iEnd), yI, C.fg3, 2.5);
      if (iDone) {
        V.svg("circle", { cx: x(F.identifyEnds), cy: yI, r: 4.5, fill: C.fg3 }, dyn);
        T(dyn, x(F.identifyEnds) - 8, yI + 22, `ends at ${V.int(F.identifyEnds)}`, { size: 12, anchor: "end" });
      }
      if (v >= maxAfter) {
        V.svg("path", { d: `M${x(maxAfter) + 2},${yV - 6} L${x(maxAfter) + 10},${yV} L${x(maxAfter) + 2},${yV + 6}`, stroke: C.ours, "stroke-width": 2, fill: "none" }, dyn);
        T(dyn, x(maxAfter) - 8, yV - 13, `still going past ${V.int(F.verifyOpenPast)}`, { size: 12, anchor: "end" });
      }
      // curtain
      L(dyn, xc, 36, xc, yAxis, C.fg, 1, "4 3");
      const cap = `cap: ${V.int(v)} tokens after the fork`;
      T(dyn, Math.min(xc, x1 - 2), 30, cap, { size: 11.5, anchor: xc > w - 200 ? "end" : "middle" });
      // hover targets
      const hv = L(dyn, x0, yV, x(vEnd), yV, "transparent", 14);
      V.hover(hv, `<b>verify branch</b><br>At a cap of 8,192, still reasoning <span class="mono">${V.int(F.verifyOpenPast)}</span> tokens after the fork (not finished)`);
      const hi = L(dyn, x0, yI, x(iEnd), yI, "transparent", 14);
      V.hover(hi, `<b>identify branch</b><br>Ends naturally <span class="mono">${V.int(F.identifyEnds)}</span> tokens after the fork`);
      // readout
      let msg;
      if (v >= maxAfter) msg = `Cap at <span class="big">${V.int(st.H)}</span>: identify ends at 5,829 while verify is still going past 7,379, <b>at least ${V.int(F.verifyOpenPast - F.identifyEnds)} tokens apart</b>.`;
      else if (iDone) msg = `Cap at <span class="big">${V.int(st.H)}</span>: identify has ended and verify is still reasoning, already ${V.int(v - F.identifyEnds)} tokens apart.`;
      else msg = `Cap at <span class="big">${V.int(st.H)}</span>: both branches are still reasoning; no difference is visible.`;
      read.innerHTML = msg;
      effRows.forEach(([Hval, el]) => el.classList.toggle("on", st.H === Hval));
    }
    V.slider(ctr, {
      label: "Output cap H", min: F.cut, max: F.long, step: 128, value: st.H,
      format: (v) => V.int(v), onInput: (v) => { st.H = v; drawFork(); }
    });
    // weighted effect + other forks
    const eff = V.el("div", { class: "fc-eff" }, left);
    const e1 = F.effect1024, e2 = F.effect8192;
    const r1 = V.el("div", {}, eff, `Probability-weighted, cap 1,024: <span class="mono">+${e1[0]}</span> words per turn [<span class="mono">${e1[1]}, +${e1[2]}</span>], the interval spans 0`);
    const r2 = V.el("div", {}, eff, `Probability-weighted, cap 8,192: <span class="mono">+${V.int(e2[0])}</span> words per turn [<span class="mono">${V.int(e2[1])}, ${V.int(e2[2])}</span>]`);
    V.el("div", {}, eff, `Other forks (cap 8,192): ` + F.others.map(([k, v, ge]) => `${k} <span class="mono">${ge ? "≥ " : ""}${v > 0 ? "+" : "−"}${V.int(Math.abs(v))}</span>`).join(" · "));
    const effRows = [[F.cut, r1], [F.long, r2]];
    drawFork();
    entrance(svg, st, "inFork", [() => drawOn(curveV, 0, 600), () => drawOn(curveI, 120, 600),
      () => drawOn(lineV, 520, 500), () => drawOn(lineI, 620, 500)]);

    /* right: closed-loop successes */
    {
      const w2 = cw[1] || cw[0], h2 = 300;
      const svg2 = V.canvas(g, w2, h2, "LIBERO tasks solved out of 200 paired tasks");
      T(svg2, 0, 15, "LIBERO tasks solved (of 200)", { size: 13, weight: 600 });
      const ml = 34, mr = 12, mt = 46, mb = 46;
      const x = V.scale(0.0015, 0.0060, ml, w2 - mr), y = V.scale(125, 150, h2 - mb, mt);
      [125, 130, 135, 140, 145, 150].forEach((v) => {
        L(svg2, ml, y(v), w2 - mr, y(v), C.rule, 1, null, { class: "grid", opacity: 0.6 });
        T(svg2, ml - 6, y(v) + 4, v, { size: 11, anchor: "end", cls: "muted mono" });
      });
      [0.002, 0.004, 0.006].forEach((v) => T(svg2, x(v), h2 - mb + 17, v.toFixed(3), { size: 11, anchor: v === 0.006 ? "end" : "middle", cls: "muted mono" }));
      T(svg2, w2 - mr, h2 - mb + 34, "KL to the original model", { size: 11.5, anchor: "end", cls: "muted" });
      // production line
      const prodLine = L(svg2, ml, y(CL.prod), w2 - mr, y(CL.prod), C.fg3, 1, "5 4");
      const introR = [() => fadeIn(prodLine, 0, 700)];
      T(svg2, w2 - mr, y(CL.prod) - 6, `production ${CL.prod}`, { size: 11.5, anchor: "end", cls: "muted" });
      // bracket for the KL 0.0051 group
      const g51 = CL.variants.filter((v) => v.kl > 0.004);
      const bx = x(0.005056) - 16;
      const yTop = y(Math.max(...g51.map((v) => v.solved))), yBot = y(Math.min(...g51.map((v) => v.solved)));
      V.svg("path", { d: `M${bx + 5},${yTop} H${bx} V${yBot} H${bx + 5}`, stroke: C.fg3, "stroke-width": 1, fill: "none" }, svg2);
      T(svg2, bx - 6, (yTop + yBot) / 2 - 2, "same KL,", { size: 11.5, anchor: "end" });
      T(svg2, bx - 6, (yTop + yBot) / 2 + 13, "15 apart", { size: 11.5, anchor: "end" });
      CL.variants.forEach((v, j) => {
        const dot = V.svg("circle", { cx: x(v.kl), cy: y(v.solved), r: 5, fill: C.base, stroke: C.bg, "stroke-width": 2 }, svg2);
        introR.push(() => fadeIn(dot, 150 + j * 110));
        const hit = V.svg("circle", { cx: x(v.kl), cy: y(v.solved), r: 12, fill: "transparent" }, svg2);
        V.hover(hit, `<b>Another deployment</b><br><span class="k">KL</span> <span class="mono">${v.kl.toFixed(4)}</span> · solved <span class="mono">${v.solved}/200</span><br><span class="k">These deployments also differ in tool-call format and context handling; the root cause was never fully pinned down</span>`);
        if (v.kl < 0.004) T(svg2, x(v.kl) + 9, y(v.solved) + 4, v.solved, { size: 11, cls: "muted mono" });
      });
      const ox = x(D.headline.kl), oy = y(CL.ours);
      const oDot = V.svg("circle", { cx: ox, cy: oy, r: 6.5, fill: C.ours, stroke: C.bg, "stroke-width": 2 }, svg2);
      const oLab = T(svg2, ox + 10, oy + 4, `ours ${CL.ours}`, { size: 12, weight: 600 });
      introR.push(() => fadeIn(oDot, 800, 700), () => fadeIn(oLab, 900, 700));
      entrance(svg2, st, "inLoop", introR);
      const ohit = V.svg("circle", { cx: ox, cy: oy, r: 13, fill: "transparent" }, svg2);
      V.hover(ohit, `<b>Ours</b><br>solved <span class="mono">${CL.ours}/200</span>, production <span class="mono">${CL.prod}/200</span><br>difference <span class="mono">${CL.diff}</span> percentage points [<span class="mono">${CL.ci[0]}, +${CL.ci[1]}</span>], p = <span class="mono">${CL.p}</span>`);
      // legend
      V.svg("circle", { cx: 5, cy: 31, r: 4.5, fill: C.base }, svg2); T(svg2, 14, 35, "other deployments", { size: 11.5, cls: "muted" });
      V.svg("circle", { cx: 130, cy: 31, r: 4.5, fill: C.ours }, svg2); T(svg2, 139, 35, "ours", { size: 11.5, cls: "muted" });
    }
  });

  /* ================= Figure 14: fig-walls ================= */
  V.register("fig-walls", (body, st) => {
    const C = V.color, W = widthOf(body);
    const cw = cols(W, [1, 1, 1], 760);
    const g = grid(body, cw);
    const Wl = D.walls;
    const colW = (i) => cw[i] || cw[0];

    /* 1. fewer bytes */
    {
      const w = colW(0), h = 344;
      const svg = V.canvas(g, w, h, "Where reading less ends");
      T(svg, 0, 15, "Read less: smaller fails the gate", { size: 13, weight: 600 });
      const ml = 38, mr = 10, mt = 40, plotB = 168;
      const x = V.scale(15.2, 19.0, ml, w - mr), y = V.scale(0, 0.018, plotB, mt);
      [0, 0.006, 0.012, 0.018].forEach((v) => {
        L(svg, ml, y(v), w - mr, y(v), C.rule, 1, null, { class: "grid", opacity: v === 0 ? 1 : 0.6 });
        T(svg, ml - 5, y(v) + 4, v === 0 ? "0" : v.toFixed(3), { size: 10.5, anchor: "end", cls: "muted mono" });
      });
      [16, 17, 18, 19].forEach((v) => T(svg, x(v), plotB + 15, `${v}`, { size: 10.5, anchor: "middle", cls: "muted mono" }));
      T(svg, w - mr, plotB + 30, "decode weights (GB)", { size: 11, anchor: "end", cls: "muted" });
      T(svg, ml, 31, "KL", { size: 11, cls: "muted" });
      const gate = D.shortLong.longGate;
      L(svg, ml, y(gate), w - mr, y(gate), C.fg3, 1, "4 3");
      T(svg, ml + 4, y(gate) + 14, "gate 0.0085", { size: 11, cls: "muted" });
      SIZE_SWEEP.forEach((p) => {
        const pass = p.kl <= gate;
        V.svg("circle", { cx: x(p.gb), cy: y(p.kl), r: 4.5, fill: pass ? C.good : C.bad, stroke: C.bg, "stroke-width": 1.5 }, svg);
        const hit = V.svg("circle", { cx: x(p.gb), cy: y(p.kl), r: 11, fill: "transparent" }, svg);
        V.hover(hit, `<b>${p.gb} GB</b>${p.note ? " (" + p.note + ")" : ""}<br><span class="k">KL</span> <span class="mono">${p.kl.toFixed(4)}</span> · ${pass ? "passes the gate" : "fails the gate"}` +
          (p.speed ? `<br><span class="k">single-session speed vs 18.76 GB</span> <span class="mono">${p.speed.toFixed(3)}×</span>` : ""));
      });
      T(svg, x(18.76), y(0.007241) + 18, "deployed", { size: 11, anchor: "middle", cls: "muted" });
      // legend
      V.svg("circle", { cx: ml + 4, cy: plotB + 46, r: 4, fill: C.good }, svg); T(svg, ml + 12, plotB + 50, "passes", { size: 11, cls: "muted" });
      V.svg("circle", { cx: ml + 66, cy: plotB + 46, r: 4, fill: C.bad }, svg); T(svg, ml + 74, plotB + 50, "fails", { size: 11, cls: "muted" });
      T(svg, ml, plotB + 66, `Smaller is only ${Wl.weights.speed[0]}–${Wl.weights.speed[1]}× as fast`, { size: 11, cls: "muted" });
      // kernel bars
      const ky = plotB + 92;
      T(svg, 0, ky, "One mixer group at 16 rows (µs)", { size: 11.5, cls: "muted" });
      const ks = [["4-bit", Wl.weights.w4us], ["8-bit", Wl.weights.w8us], ["6-bit", Wl.weights.w6us]];
      const kx = V.scale(0, 420, 46, w - 40);
      ks.forEach(([k, v], i) => {
        const yy = ky + 10 + i * 20;
        T(svg, 0, yy + 10, k, { size: 11.5 });
        V.hbar(svg, kx(0), yy, kx(v) - kx(0), 12, i === 2 ? C.fg3 : C.base, 3);
        T(svg, kx(v) + 5, yy + 10, v, { size: 11, cls: "mono" });
        const hit = V.svg("rect", { x: 0, y: yy - 3, width: w, height: 18, fill: "transparent" }, svg);
        V.hover(hit, `<b>${k}</b> projections at 16 rows (one group: 3 linear-attention layers + 1 attention layer)<br><span class="mono">${v} µs</span>${i === 2 ? "<br>6-bit is slower than 8-bit" : ""}`);
      });
      T(svg, 0, h - 6, "6-bit is even slower than 8-bit", { size: 11.5 });
    }

    /* 2. more tokens per pass */
    {
      const w = colW(1), h = 344;
      const svg = V.canvas(g, w, h, "Where confirming more ends");
      T(svg, 0, 15, "Confirm more: better drafts barely help", { size: 13, weight: 600 });
      T(svg, 0, 32, "Relative to the current system (1.0 = unchanged)", { size: 11.5, cls: "muted" });
      const x = V.scale(0.80, 1.10, 6, w - 12);
      const rows = [
        { k: "Refine the draft a second time", s: "overall speed", lo: Wl.draft.twoPass[0], hi: Wl.draft.twoPass[1], lab: `${Wl.draft.twoPass[0]}–${Wl.draft.twoPass[1]}×` },
        { k: "Free future target states", s: "tokens per step, 16 wide", lo: 1, hi: 1 + Wl.draft.freeFuture[0] / 100, lab: `+${Wl.draft.freeFuture[0]}%` },
        { k: "Free future target states", s: "tokens per step, 32 wide", lo: 1, hi: 1 + Wl.draft.freeFuture[1] / 100, lab: `+${Wl.draft.freeFuture[1]}%` }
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
        V.hover(hit, `<b>${r.k}</b> (${r.s})<br><span class="mono">${r.lab}</span>` + (i === 0 ? "<br>Refining flattens the distribution and the tree gets shallower" : "<br>Even with the future handed over for free, this is all it adds"));
      });
      const yb = top + rows.length * rowH - 16;
      L(svg, x(1), top - 14, x(1), yb, C.fg3, 1, "3 3");
      [0.8, 0.9, 1.0].forEach((v) => T(svg, x(v), yb + 14, `${v.toFixed(2)}`, { size: 10.5, anchor: "middle", cls: "muted mono" }));
      T(svg, 0, h - 26, "The draft only sees a bounded window,", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 6, "so the speculation tree can grow no deeper", { size: 11.5, cls: "muted" });
    }

    /* 3. KV reads */
    {
      const w = colW(2), h = 344;
      const svg = V.canvas(g, w, h, "Where reading less KV ends");
      T(svg, 0, 15, "Read KV: no skipping, no compression", { size: 13, weight: 600 });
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
      V.hover(kvHit, `<b>96 queries share every page</b><br>16 candidates × 6 query heads; the bottleneck is compute, not reads (see Figure 10)`);
      T(svg, 0, gy0 + 8 * step + 14, "96 queries share every page", { size: 12 });
      // oracle mini bar
      const o = D.kvpage.oracle;
      const x = V.scale(0, 100, 4, w - 10), yb = 196;
      V.svg("rect", { x: x(o.need[0]), y: yb - 14, width: x(o.need[1]) - x(o.need[0]), height: 28, fill: C.hl }, svg);
      V.svg("rect", { x: x(o.avg[0]), y: yb - 6, width: x(o.avg[1]) - x(o.avg[0]), height: 12, rx: 3, fill: C.kv }, svg);
      L(svg, x(0), yb + 18, x(100), yb + 18, C.rule, 1);
      [0, 50, 100].forEach((v) => T(svg, x(v), yb + 31, `${v}%`, { size: 10.5, anchor: v === 0 ? "start" : v === 100 ? "end" : "middle", cls: "muted mono" }));
      T(svg, x(o.avg[0]), yb - 12, `skip ≤ ${Math.round(o.avg[1])}%`, { size: 11.5 });
      T(svg, x(o.need[1]), yb - 20, `needed ${o.need[0]}–${o.need[1]}%`, { size: 11.5, anchor: "end" });
      const oh = V.svg("rect", { x: 0, y: yb - 34, width: w, height: 70, fill: "transparent" }, svg);
      V.hover(oh, `<b>Ideal oracle</b>: skips at most <span class="mono">${o.avg[0]}–${o.avg[1]}%</span> of pages on average, <span class="mono">${o.best}%</span> in the best pass<br>A meaningful speedup needs <span class="mono">${o.need[0]}–${o.need[1]}%</span>`);
      T(svg, 0, h - 46, "FP8 KV: bytes −27%, instructions +63%", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 26, "and old KV cannot be dropped (Finding 3)", { size: 11.5, cls: "muted" });
      T(svg, 0, h - 6, "(see Figures 9 and 10)", { size: 11.5, cls: "muted" });
    }

    /* bottom strip: request-level bounds */
    const tiles = V.el("div", { class: "fc-tiles" }, body);
    const A = Wl.amdahl;
    [
      ["Zero time to first token", `${A.zeroTTFT}×`, "estimate", "Keeping our decode speed and removing all time before each turn's first token still gives only 6.85× over production (estimated on development pairs)"],
      ["Decoding after the first token 10× faster", `${A.decode10x}×`, "estimate", "Keeping the time before the first token and making decoding after it 10× faster still gives only 6.92× over production (estimated on development pairs)"],
      ["Reading weights only, nothing else", `${Wl.weights.weightsOnly}`, "tok/s ceiling", "20.1 GB of weights per step takes ≈ 13.2 ms; at 4.5 tokens per step, and without attention, recurrence or prefill, the ceiling is about 342 tok/s"]
    ].forEach(([k, v, t, tip]) => {
      const el = V.el("div", { class: "fc-tile", tabindex: "0" }, tiles, `<div class="k">${k}</div><div class="v">${v}<span class="t">${t}</span></div>`);
      V.hover(el, tip);
    });
  });
})();
