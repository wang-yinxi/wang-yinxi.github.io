/* Figures A: fig-episode, fig-arch, fig-latency, fig-spec, fig-progress.
   Numbers come from window.D (js/data.js) unless a constant below says otherwise. */
(function () {
  const V = window.V, D = window.D;

  /* Vision tower depth: model config (Qwen3.8-27B-PEAR, vision_config.depth = 27). */
  const VISION_LAYERS = 27;

  /* scoped styles */
  const css = `
  #fig-episode .fa-btn, #fig-latency .fa-btn { border: 1px solid var(--rule); background: transparent; color: var(--fg1);
    font: 13px var(--font-sans); padding: 4px 13px; border-radius: 999px; cursor: pointer; }
  #fig-episode .fa-btn:hover, #fig-latency .fa-btn:hover { border-color: var(--fg3); color: var(--fg); }
  #fig-episode .fa-btn:disabled { opacity: .4; cursor: default; }
  #fig-episode .fa-btn:focus-visible, #fig-latency .fa-btn:focus-visible { outline: 2px solid var(--c-ours); outline-offset: 2px; }
  #fig-arch .fa-detail { font: 13.5px/1.65 var(--font-sans); color: var(--fg1); min-height: 4.9em; margin: 6px 0 4px;
    padding: 10px 14px; border-left: 2px solid var(--rule); }
  #fig-arch .fa-detail b { color: var(--fg); font-weight: 600; }
  #fig-arch .fa-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
  #fig-arch .fa-card { background: var(--bg2); border-radius: 10px; padding: 14px 16px 12px; font: 13px/1.6 var(--font-sans);
    color: var(--fg1); }
  #fig-arch .fa-card .t { display: flex; align-items: center; gap: 8px; color: var(--fg); font-weight: 500; font-size: 13.5px; }
  #fig-arch .fa-card .sw { width: 10px; height: 10px; border-radius: 2px; flex: none; }
  #fig-arch .fa-card .big { font-family: var(--font-mono); font-size: 24px; color: var(--fg); letter-spacing: -.02em;
    margin: 6px 0 2px; }
  #fig-arch .fa-card .slider { margin-top: 6px; }
  #fig-arch .fa-card .slider input[type=range] { width: 100%; min-width: 0; }
  #fig-arch .fa-card .slider { display: flex; width: 100%; }
  #fig-arch .fa-card .slider .val { min-width: 4.2em; text-align: right; }
  #fig-arch .fa-card .slider > span:first-child { white-space: nowrap; flex: none; }
  #fig-latency svg .halo { paint-order: stroke; stroke: var(--bg); stroke-width: 4px; stroke-linejoin: round; }
  #fig-latency .fa-read { font: 14px/1.6 var(--font-sans); color: var(--fg1); margin: 4px 0 8px; }
  #fig-latency .fa-read .big { font-family: var(--font-mono); font-size: 26px; color: var(--fg); letter-spacing: -.02em; }
  #fig-latency .fa-read .mono { font-family: var(--font-mono); font-size: 13px; }
  #fig-latency .fa-presets { display: inline-flex; gap: 8px; flex-wrap: wrap; }
  @media (max-width: 600px) { #fig-arch .fa-cards { grid-template-columns: 1fr; } }
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const widthOf = (body, desktop) => {
    const w = body.clientWidth || desktop;
    return w >= desktop ? desktop : Math.max(320, Math.round(w));
  };
  const swatch = (g, x, y, color, size = 9) => V.svg("rect", { x, y: y - size + 1, width: size, height: size, rx: 2, fill: color }, g);
  const arrowDefs = (svg, id, color) => {
    const defs = V.svg("defs", {}, svg);
    const m = V.svg("marker", { id, viewBox: "0 0 10 10", refX: 8.5, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
    V.svg("path", { d: "M0,1 L9,5 L0,9", fill: "none", stroke: color, "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" }, m);
    return `url(#${id})`;
  };
  let uid = 0;
  const nid = (p) => `${p}-${++uid}`;
  /* entrance animations: one master tween (linear t) drives staggered items, each eased out */
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const local = (T, start, dur) => ease((T - start) / dur);

  /* ---------------------------------------------------------------- fig-episode */
  V.register("fig-episode", (body, state) => {
    const C = V.color;
    const MAXT = 35, AUTO_T = 5;
    const intro = !state.played;          // first build: the strip starts empty and plays itself
    if (state.t === undefined) state.t = intro ? 0 : AUTO_T;
    const W = widthOf(body, 660), narrow = W < 520;

    const ctr = V.controls(body);
    const next = V.el("button", { type: "button", class: "fa-btn" }, ctr, "Next turn →");
    const reset = V.el("button", { type: "button", class: "fa-btn" }, ctr, "Reset");
    const turnLbl = V.el("span", { class: "readout" }, ctr, "");

    const H = narrow ? 330 : 300;
    const svg = V.canvas(body, W, H, "One turn of a ReAct agent, and how the context grows over turns");
    const mk = arrowDefs(svg, nid("fa-arr"), C.fg3);

    // loop nodes
    const loopG = V.svg("g", {}, svg);
    const nodes = [["Reason", narrow ? "Long thinking" : "Think at length", C.ours], ["Act", narrow ? "Robot code" : "Write robot code", C.draft], ["Observe", narrow ? "Frames + state" : "Camera frames + state", C.kv]];
    const nw = narrow ? (W - 2 * 8 - 2 * 26) / 3 : 150, nh = 52, ny = 14;
    const gapX = narrow ? 26 : (W - 3 * nw) / 2 - 20;
    const x0 = narrow ? 8 : 20;
    nodes.forEach(([t, sub, col], i) => {
      const x = x0 + i * (nw + gapX);
      V.svg("rect", { x, y: ny, width: nw, height: nh, rx: 10, fill: C.bg2 }, loopG);
      swatch(loopG, x + 12, ny + 23, col, 9);
      V.text(loopG, x + 27, ny + 23, t, { "font-size": 14, "font-weight": 600 });
      V.text(loopG, x + 12, ny + 41, sub, { "font-size": narrow ? 10.5 : 12, class: "muted" });
      if (i < 2) {
        V.svg("line", { x1: x + nw + 5, y1: ny + nh / 2, x2: x + nw + gapX - 6, y2: ny + nh / 2, stroke: C.fg3, "stroke-width": 1.3, "marker-end": mk }, loopG);
      }
    });
    // loop-back
    const xa = x0 + nw / 2, xc = x0 + 2 * (nw + gapX) + nw / 2, yb = ny + nh + 22;
    V.svg("path", { d: `M${xc},${ny + nh + 4} C${xc},${yb} ${xc - 30},${yb} ${xc - 50},${yb} L${xa + 50},${yb} C${xa + 30},${yb} ${xa},${yb} ${xa},${ny + nh + 6}`,
      fill: "none", stroke: C.fg3, "stroke-width": 1.3, "marker-end": mk }, loopG);
    V.text(loopG, (xa + xc) / 2, yb + 16, narrow ? "30–40 turns; every output stays in the history" : "Repeat for 30–40 turns; every output stays in the history", { "font-size": 12, class: "muted", "text-anchor": "middle" });

    // context strip
    const sy = narrow ? 150 : 142;
    V.text(svg, 0, sy - 12, "Context (schematic)", { "font-size": 13, "font-weight": 600 });
    const sx0 = 0, sw = W - 2, sh = 22;
    V.svg("rect", { x: sx0, y: sy, width: sw, height: sh, rx: 4, fill: "none", stroke: C.rule, "stroke-dasharray": "3 3" }, svg);
    const per = sw / MAXT;           // width of one turn at the fixed scale
    const units = { obs: 1.1, reason: 5.2, act: 0.45 }; // schematic proportions
    const usum = units.obs + units.reason + units.act;
    const stripG = V.svg("g", {}, svg);
    const legendY = sy + sh + 24;
    [["Reasoning", C.ours], ["Actions", C.draft], ["Observations", C.kv]].forEach(([t, c], i) => {
      const lx = i * 92;
      swatch(svg, lx, legendY, c); V.text(svg, lx + 14, legendY, t, { "font-size": 12, class: "muted" });
    });
    const histLbl = narrow ? V.text(svg, 0, legendY + 20, "", { "font-size": 12, class: "muted" }) : V.text(svg, W - 2, legendY, "", { "font-size": 12, class: "muted", "text-anchor": "end" });

    // time bar for one task
    const ty = legendY + (narrow ? 66 : 44);
    V.text(svg, 0, ty - 12, `Time for one task (median ${D.episode.medianMin} min)`, { "font-size": 13, "font-weight": 600 });
    const tw = W - 2, th = 16, share = D.episode.modelShare;
    const wGen = tw * share - 1, wRob = tw * (1 - share) - 1;
    const genBar = V.svg("rect", { x: 0, y: ty, width: wGen, height: th, rx: 3, fill: C.ours }, svg);
    const robBar = V.svg("rect", { x: wGen + 2, y: ty, width: Math.max(wRob, 2), height: th, rx: 2, fill: C.base }, svg);
    V.hover(genBar, `<b>Model generating</b><br><span class="mono">${V.pct(share, 1)}</span> of the time<br><span class="k">about ${V.fmt(D.episode.medianMin * share, 1)} min of a 10-min median task</span>`);
    V.hover(robBar, `<b>Robot execution and simulation</b><br><span class="mono">${V.pct(1 - share, 1)}</span> of the time`);
    V.text(svg, 0, ty + th + 18, `Model generating ${V.pct(share, 1)}`, { "font-size": 12.5 });
    V.text(svg, tw, ty + th + 18, `${narrow ? "Robot + sim" : "Robot execution and simulation"} ${V.pct(1 - share, 1)}`, { "font-size": 12.5, "text-anchor": "end", class: "muted" });
    svg.setAttribute("viewBox", `0 0 ${W} ${ty + th + 28}`);

    // tf: turns drawn, possibly fractional while a turn is being played (its segments fill left to right)
    function drawStrip(tf = state.t) {
      stripG.innerHTML = "";
      const nT = Math.ceil(tf - 1e-9);
      for (let k = 0; k < nT; k++) {
        let x = sx0 + k * per + 0.75;
        const inner = per - 1.5;
        let left = inner * Math.min(1, tf - k);
        const segs = [["obs", "Observation", C.kv], ["reason", "Reasoning", C.ours], ["act", "Action", C.draft]];
        segs.forEach(([key, name, col]) => {
          const w = Math.min(Math.max(inner * units[key] / usum, 1.4), left);
          if (w <= 0) return;
          const r = V.svg("rect", { x, y: sy + 1, width: w, height: sh - 2, fill: col, "fill-opacity": k === nT - 1 ? 1 : 0.82 }, stripG);
          V.hover(r, `<b>Turn ${k + 1} · ${name}</b><br><span class="k">proportions are schematic</span>`);
          x += w; left -= w;
        });
      }
      if (tf > 0) {
        const lx = sx0 + tf * per;
        V.svg("line", { x1: lx, y1: sy - 4, x2: lx, y2: sy + sh + 4, stroke: C.fg, "stroke-width": 1.2 }, stripG);
      }
      turnLbl.textContent = `Turn ${state.t}`;
      histLbl.textContent = state.t >= 30 ? "In a real task the history is past 200k tokens by now" : `History of ${state.t} turn${state.t === 1 ? "" : "s"} (full bar = ${MAXT} turns)`;
      next.disabled = state.t >= MAXT;
    }
    let auto = intro;                    // a click on either button takes over from the auto-play
    next.addEventListener("click", () => { auto = false; state.t = Math.min(MAXT, state.t + 1); drawStrip(); });
    reset.addEventListener("click", () => { auto = false; state.t = 1; drawStrip(); });
    drawStrip();
    if (intro) V.onVisible(svg, () => {
      state.played = true;
      if (!auto) return;
      if (V.reduced()) { state.t = AUTO_T; drawStrip(); return; }
      const play = (k) => {
        if (!auto || k >= AUTO_T) return;
        state.t = k + 1;
        V.tween(k, k + 1, 620, (v) => { if (auto) drawStrip(v); }, () => { if (auto) { drawStrip(); setTimeout(() => play(k + 1), 140); } });
      };
      setTimeout(() => play(0), 200);
    }, 0.4);
  });

  /* ---------------------------------------------------------------- fig-arch */
  V.register("fig-arch", (body, state) => {
    const C = V.color, A = D.arch;
    const W = widthOf(body, 960), narrow = W < 700;
    if (state.ctx === undefined) state.ctx = 200000;
    if (state.layer === undefined) state.layer = null;

    const H = narrow ? 190 : 150;
    const intro = !state.played;
    const svg = V.canvas(body, W, H, "The 64 layers of Qwen3.8-27B and what sits at either end");
    const mk = arrowDefs(svg, nid("fa-arr"), C.fg3);
    const isAttn = (i) => i % A.fullEvery === A.fullEvery - 1;

    let bx0, bx1, by, bh;
    if (!narrow) {
      // input
      V.svg("rect", { x: 0, y: 40, width: 66, height: 52, rx: 8, fill: C.bg2 }, svg);
      V.text(svg, 33, 62, "Camera", { "font-size": 12.5, "text-anchor": "middle" });
      V.text(svg, 33, 78, "frames", { "font-size": 12.5, "text-anchor": "middle" });
      V.svg("line", { x1: 70, y1: 66, x2: 86, y2: 66, stroke: C.fg3, "stroke-width": 1.3, "marker-end": mk }, svg);
      V.svg("rect", { x: 90, y: 40, width: 96, height: 52, rx: 8, fill: C.bg2 }, svg);
      V.text(svg, 138, 62, "Vision encoder", { "font-size": 12, "text-anchor": "middle" });
      V.text(svg, 138, 78, `${VISION_LAYERS} layers`, { "font-size": 11.5, "text-anchor": "middle", class: "muted" });
      V.svg("line", { x1: 190, y1: 66, x2: 206, y2: 66, stroke: C.fg3, "stroke-width": 1.3, "marker-end": mk }, svg);
      bx0 = 212; bx1 = 790; by = 22; bh = 88;
      V.svg("line", { x1: bx1 + 6, y1: 66, x2: bx1 + 24, y2: 66, stroke: C.fg3, "stroke-width": 1.3, "marker-end": mk }, svg);
      V.svg("rect", { x: bx1 + 28, y: 40, width: W - bx1 - 28, height: 52, rx: 8, fill: C.bg2 }, svg);
      V.text(svg, (bx1 + 28 + W) / 2, 62, `Output head ${A.headGB} GB`, { "font-size": 12.5, "text-anchor": "middle" });
      V.text(svg, (bx1 + 28 + W) / 2, 78, `${V.int(A.vocab)} words`, { "font-size": 11.5, "text-anchor": "middle", class: "muted" });
    } else {
      V.text(svg, 0, 14, `Camera frames → vision encoder (${VISION_LAYERS} layers) →`, { "font-size": 12, class: "muted" });
      bx0 = 0; bx1 = W; by = 28; bh = 96;
      V.text(svg, W, by + bh + 34, `→ output head (${A.headGB} GB, ${V.int(A.vocab)} words)`, { "font-size": 12, class: "muted", "text-anchor": "end" });
    }
    const step = (bx1 - bx0) / A.layers, bw = Math.max(step - 2, 2);
    const barG = V.svg("g", {}, svg);
    const bars = [];
    for (let i = 0; i < A.layers; i++) {
      const x = bx0 + i * step + 1;
      const col = isAttn(i) ? C.kv : C.gdn;
      const r = V.svg("rect", { x, y: intro ? by + bh : by, width: bw, height: intro ? 0 : bh, rx: Math.min(2, bw / 2), fill: col, "fill-opacity": 0.9 }, barG);
      bars.push(r);
      const hit = V.svg("rect", { x: x - 1, y: by - 6, width: step, height: bh + 12, fill: "transparent" }, barG);
      hit.addEventListener("pointerenter", () => { state.layer = i; paint(); });
      hit.addEventListener("pointerleave", () => { state.layer = null; paint(); });
      hit.addEventListener("click", () => { state.layer = i; paint(); });
    }
    if (intro) V.onVisible(svg, () => {
      state.played = true;
      const STAG = 11, DUR = 640, D = STAG * (A.layers - 1) + DUR;
      V.tween(0, 1, D, (_, t) => {
        bars.forEach((r, i) => {
          const h = bh * local(t * D, i * STAG, DUR);
          r.setAttribute("y", String(by + bh - h)); r.setAttribute("height", String(h));
        });
      });
    });
    // axis ticks + legend
    const ly = by + bh + (narrow ? 50 : 20);
    [0, 16, 32, 48, 63].forEach((i) => V.text(svg, bx0 + (i + 0.5) * step, by + bh + 14, String(i), { "font-size": 11, class: "faint", "text-anchor": "middle" }));
    if (!narrow) V.text(svg, bx0 - 6, by + bh + 14, "layer", { "font-size": 11, class: "faint", "text-anchor": "end" });
    const lg = V.svg("g", {}, svg);
    swatch(lg, bx0, ly + 12, C.gdn); V.text(lg, bx0 + 14, ly + 12, "Linear attention (Gated DeltaNet), 48 layers", { "font-size": 12, class: "muted" });
    const l2 = narrow ? 0 : 300;
    swatch(lg, bx0 + l2, ly + (narrow ? 30 : 12), C.kv); V.text(lg, bx0 + l2 + 14, ly + (narrow ? 30 : 12), "Full attention: layers 3, 7, …, 63 (16 layers)", { "font-size": 12, class: "muted" });
    svg.setAttribute("viewBox", `0 0 ${W} ${ly + (narrow ? 38 : 20)}`);

    const detail = V.el("div", { class: "fa-detail", "aria-live": "polite" }, body);
    function paint() {
      bars.forEach((r, i) => {
        r.setAttribute("fill-opacity", state.layer === null ? 0.9 : (i === state.layer ? 1 : 0.35));
      });
      const i = state.layer;
      if (i === null) {
        detail.innerHTML = `Hover a layer to see what state it carries at inference time. Every layer also has an MLP (${V.int(A.hidden)} → ${V.int(A.mlp)} → ${V.int(A.hidden)}).`;
      } else if (isAttn(i)) {
        detail.innerHTML = `<b>Layer ${i} · full attention</b><br>Carries: the KV of every past token at this layer, kept verbatim until the task ends. ${A.qHeads} query heads share ${A.kvHeads} KV heads of ${A.headDim} dimensions each; across the 16 layers that is <b>${A.kvBytesPerToken / 1024} KB</b> per token, growing linearly with the context.`;
      } else {
        detail.innerHTML = `<b>Layer ${i} · linear attention (Gated DeltaNet)</b><br>Carries: a fixed-size "memory" (a recurrent state plus a short convolution state), rewritten in full at every token. Across the 48 layers it totals <b>${A.gdnStateMB} MB</b>, whatever the context length.`;
      }
    }
    paint();

    // state cards
    const cards = V.el("div", { class: "fa-cards" }, body);
    const c1 = V.el("div", { class: "fa-card" }, cards);
    V.el("div", { class: "t" }, c1, `<span class="sw" style="background:${C.gdn}"></span>Memory (recurrent state)`);
    V.el("div", { class: "big" }, c1, `${A.gdnStateMB} MB`);
    V.el("div", {}, c1, "Total over 48 layers, fixed in size; rewritten at every token and carried on to the next.");

    const c2 = V.el("div", { class: "fa-card" }, cards);
    V.el("div", { class: "t" }, c2, `<span class="sw" style="background:${C.kv}"></span>Attention KV`);
    const kvBig = V.el("div", { class: "big" }, c2, "");
    const kvTxt = V.el("div", {}, c2, "");
    const kvBarW = 100;
    const kvSvg = V.svg("svg", { viewBox: `0 0 ${kvBarW} 6`, preserveAspectRatio: "none", style: "width:100%;height:6px;display:block;margin:6px 0 2px" }, c2);
    V.svg("rect", { x: 0, y: 0, width: kvBarW, height: 6, rx: 3, fill: C.rule }, kvSvg);
    const kvFill = V.svg("rect", { x: 0, y: 0, width: 0, height: 6, rx: 3, fill: C.kv }, kvSvg);
    const fmtK = (v) => v >= 1000 ? `${Math.round(v / 1000)}k` : String(v);
    const updKV = () => {
      const gb = A.kvBytesPerToken * state.ctx / 1e9;
      kvBig.textContent = `${V.fmt(gb, 1)} GB`;
      kvTxt.textContent = `At a context of ${V.int(state.ctx)} tokens; ${A.kvBytesPerToken / 1024} KB per token, kept until the task ends.`;
      kvFill.setAttribute("width", String(kvBarW * state.ctx / A.maxContext));
    };
    V.slider(c2, { label: "Context", min: 0, max: A.maxContext, step: 2048, value: state.ctx, format: fmtK,
      onInput: (v) => { state.ctx = v; updKV(); } });
    updKV();

    const c3 = V.el("div", { class: "fa-card" }, cards);
    V.el("div", { class: "t" }, c3, `<span class="sw" style="background:${C.draft}"></span>Draft window`);
    V.el("div", { class: "big" }, c3, `${V.int(A.draft.window)} tokens`);
    V.el("div", {}, c3, `The ${A.draft.layers}-layer draft model sees only the latest ${V.int(A.draft.window)} tokens and guesses ${A.draft.block} at once; whatever slides out of the window is dropped.`);
  });

  /* ---------------------------------------------------------------- fig-latency */
  V.register("fig-latency", (body, state) => {
    const C = V.color, L = D.latency, P = L.production, BW = L.bandwidthTBs;
    const W = widthOf(body, 960), narrow = W < 700;
    const ours = L.presets.find((p) => p.key === "ours");
    const intro = !state.played;
    if (state.gb === undefined) { state.gb = ours.gb; state.tok = ours.tokens; state.oh = ours.overheadMs; }

    // top: stacked bar of the production step
    const top = V.canvas(body, W, narrow ? 104 : 86, "Where one production decode step spends its time");
    V.text(top, 0, 14, `${narrow ? "Production step" : "One production decode step"}: ${P.stepMs} ms, ${P.tokens} tokens confirmed`, { "font-size": 13, "font-weight": 600 });
    const segs = [["Read weights", P.weightMs, C.base, `Each step reads ${P.readGB} GB of weights (MTP draft block included, output head read 4 times) at the measured ${BW} TB/s`],
                  ["Read KV", P.kvMs, C.kv, "One KV read, estimated at the real context length"],
                  ["Other", P.otherMs, C.fg5, "Measured step time minus the two above: sampling, scheduling, drafting and so on"]];
    const bx = 0, bw = W - 2, by = 30, bh = 18;
    const barClip = nid("fa-clip");
    const barClipR = V.svg("rect", { x: bx, y: by - 2, width: intro ? 0 : bw + 2, height: bh + 4 }, V.svg("clipPath", { id: barClip }, V.svg("defs", {}, top)));
    const barG = V.svg("g", { "clip-path": `url(#${barClip})` }, top);
    let x = bx;
    segs.forEach(([name, ms, col, note], i) => {
      const w = bw * ms / P.stepMs - (i < segs.length - 1 ? 2 : 0);
      const r = V.svg("rect", { x, y: by, width: Math.max(w, 1.5), height: bh, rx: 3, fill: col }, barG);
      V.hover(r, `<b>${name}</b> <span class="mono">${ms} ms</span> (${V.pct(ms / P.stepMs, 0)})<br><span class="k">${note}</span>`);
      x += w + 2;
    });
    V.text(top, 0, by + bh + 18, `Read weights ${P.weightMs} ms (${V.pct(P.weightMs / P.stepMs, 0)})`, { "font-size": 12.5 });
    const kvx = bw * P.weightMs / P.stepMs;
    if (narrow) {
      V.text(top, bw, by + bh + 18, `KV ${P.kvMs} · other ${P.otherMs} ms`, { "font-size": 12, class: "muted", "text-anchor": "end" });
    } else {
      V.text(top, kvx + 4, by + bh + 34, `Read KV ${P.kvMs} ms`, { "font-size": 12, class: "muted" });
      V.svg("line", { x1: kvx + 2, y1: by + bh + 2, x2: kvx + 2, y2: by + bh + 24, stroke: C.rule }, top);
      V.text(top, bw, by + bh + 18, `Other ${P.otherMs} ms`, { "font-size": 12, class: "muted", "text-anchor": "end" });
    }

    // controls + readout
    const ctr = V.controls(body);
    ctr.style.marginTop = "18px";
    const fmtTok = (v) => `${(+v).toFixed(2)} ${narrow ? "tok" : "tokens"}`;
    const sGB = V.slider(ctr, { label: narrow ? "Bytes/step" : "Read per step", min: 5, max: 70, step: 0.1, value: state.gb, format: (v) => `${v.toFixed(1)} GB`, onInput: (v) => { state.gb = v; draw(); } });
    const sTok = V.slider(ctr, { label: narrow ? "Tokens/step" : "Confirmed per step", min: 1, max: 8, step: 0.01, value: state.tok, format: fmtTok, onInput: (v) => { state.tok = v; draw(); } });
    const sOh = V.slider(ctr, { label: narrow ? "Overhead" : "Other overhead", min: 0, max: 15, step: 0.1, value: state.oh, format: (v) => `${v.toFixed(1)} ms`, onInput: (v) => { state.oh = v; draw(); } });
    const setSlider = (inp, v, f) => { inp.value = v; inp.nextElementSibling.textContent = f(v); };
    const read = V.el("div", { class: "fa-read" }, body);
    const pres = V.el("div", { class: "fa-presets" }, read);

    const speed = (gb, tok, oh) => tok / (gb / BW + oh) * 1000;

    // plane
    const PH = narrow ? 300 : 330;
    const svg = V.canvas(body, W, PH, "Bytes read per step against tokens confirmed per step, with constant-speed curves");
    const m = narrow ? { l: 34, r: 12, t: 14, b: 40 } : { l: 52, r: 120, t: 28, b: 44 };
    const xs = V.scale(0, 70, m.l, W - m.r), ys = V.scale(1, 8, PH - m.b, m.t);
    const clipId = nid("fa-clip");
    const cp = V.svg("clipPath", { id: clipId }, V.svg("defs", {}, svg));
    V.svg("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: PH - m.t - m.b }, cp);
    for (let g = 0; g <= 70; g += 10) {
      V.svg("line", { x1: xs(g), y1: m.t, x2: xs(g), y2: PH - m.b, class: "grid" }, svg);
      V.text(svg, xs(g), PH - m.b + 16, String(g), { "font-size": 11, class: "muted", "text-anchor": "middle" });
    }
    for (let t = 1; t <= 8; t++) {
      V.svg("line", { x1: m.l, y1: ys(t), x2: W - m.r, y2: ys(t), class: "grid" }, svg);
      V.text(svg, m.l - 8, ys(t) + 4, String(t), { "font-size": 11, class: "muted", "text-anchor": "end" });
    }
    V.svg("line", { x1: m.l, y1: PH - m.b, x2: W - m.r, y2: PH - m.b, class: "axis" }, svg);
    V.text(svg, (m.l + W - m.r) / 2, PH - 6, "Bytes read per step (GB)", { "font-size": 12, class: "muted", "text-anchor": "middle" });
    const yl = V.text(svg, 12, (m.t + PH - m.b) / 2, "Tokens confirmed per step", { "font-size": 12, class: "muted", "text-anchor": "middle" });
    yl.setAttribute("transform", `rotate(-90 12 ${(m.t + PH - m.b) / 2})`);
    if (narrow) yl.setAttribute("x", "10");

    // the iso-speed curves sit inside a reveal clip that sweeps left to right on first view
    const revId = nid("fa-clip");
    const revR = V.svg("rect", { x: 0, y: 0, width: intro ? m.l : W, height: PH }, V.svg("clipPath", { id: revId }, V.svg("defs", {}, svg)));
    const isoG = V.svg("g", { "clip-path": `url(#${clipId})` }, V.svg("g", { "clip-path": `url(#${revId})` }, svg));
    const isoLbl = V.svg("g", { opacity: intro ? 0 : 1 }, svg);
    const preG = V.svg("g", {}, svg);
    const ptG = V.svg("g", {}, svg);
    V.text(svg, W - m.r, m.t + PH - m.b - m.t - 6, "Decode only, prefill excluded", { "font-size": 11.5, class: "faint", "text-anchor": "end" });

    // presets
    const preLabel = { prod: ["Production", narrow ? -8 : 8, 16, narrow ? "end" : "start"], dflash: [narrow ? "Block diffusion (BF16)" : "Official block diffusion (BF16)", -8, -10, "end"], ours: ["Ours", 10, -10, "start"] };
    L.presets.forEach((p) => {
      const cx = xs(p.gb), cy = ys(p.tokens);
      const col = p.key === "ours" ? C.ours : p.key === "prod" ? C.base : C.fg3;
      const g = V.svg("g", { style: "cursor:pointer" }, preG);
      V.svg("circle", { cx, cy, r: 5.5, fill: col, stroke: C.bg, "stroke-width": 2 }, g);
      const [lab, dx, dy, anchor] = preLabel[p.key];
      V.text(g, cx + dx, cy + dy, lab, { "font-size": 12, "text-anchor": anchor, class: "halo" });
      V.svg("circle", { cx, cy, r: 14, fill: "transparent" }, g);
      V.hover(g, `<b>${p.name}</b><br>Reads <span class="mono">${p.gb} GB</span> per step · confirms <span class="mono">${p.tokens}</span> tokens<br>Other overhead <span class="mono">${p.overheadMs} ms</span> → decode <span class="mono">${V.fmt(speed(p.gb, p.tokens, p.overheadMs), 0)} tok/s</span><br><span class="k">Click to set the sliders to this point</span>`);
      g.addEventListener("click", () => {
        state.gb = p.gb; state.tok = p.tokens; state.oh = p.overheadMs;
        setSlider(sGB, p.gb, (v) => `${(+v).toFixed(1)} GB`); setSlider(sTok, p.tokens, fmtTok);
        setSlider(sOh, p.overheadMs, (v) => `${(+v).toFixed(1)} ms`); draw();
      });
      const b = V.el("button", { type: "button", class: "fa-btn" }, pres, p.name);
      b.addEventListener("click", () => g.dispatchEvent(new Event("click")));
    });

    function draw() {
      isoG.innerHTML = ""; isoLbl.innerHTML = ""; ptG.innerHTML = "";
      [50, 100, 150, 200, 250, 300].forEach((S) => {
        const pts = [];
        for (let g = 0; g <= 70.01; g += 0.5) {
          const t = S * (g / BW + state.oh) / 1000;
          pts.push([g, t]);
        }
        const inr = pts.filter(([, t]) => t >= 0.9 && t <= 8.1);
        if (inr.length < 2) return;
        V.svg("path", { d: inr.map(([g, t], i) => `${i ? "L" : "M"}${xs(g).toFixed(1)},${ys(t).toFixed(1)}`).join(""),
          fill: "none", stroke: C.fg5, "stroke-width": 1, "stroke-dasharray": "4 4" }, isoG);
        // label where the curve leaves the plot
        const tEnd = S * (70 / BW + state.oh) / 1000;
        let lx, ly, anchor = "start";
        if (tEnd <= 8) { lx = xs(70) + 6; ly = ys(tEnd) + 4; }
        else { const g8 = (8 * 1000 / S - state.oh) * BW; if (g8 < 0) return; lx = xs(g8); ly = m.t - 8; anchor = "middle"; if (narrow) return; }
        if (narrow && anchor === "start") {
          lx = xs(70) - 2; anchor = "end"; ly -= 8;
          // keep the label clear of the preset dots
          while (L.presets.some((p) => xs(p.gb) > lx - 56 && xs(p.gb) < lx + 6 && Math.abs(ys(p.tokens) - (ly - 4)) < 11)) ly -= 12;
        }
        V.text(isoLbl, lx, ly, `${S} tok/s`, { "font-size": 11, class: "faint", "text-anchor": anchor });
      });
      const cx = xs(state.gb), cy = ys(state.tok);
      V.svg("line", { x1: cx, y1: cy, x2: cx, y2: PH - m.b, stroke: C.fg3, "stroke-dasharray": "2 3" }, ptG);
      V.svg("line", { x1: m.l, y1: cy, x2: cx, y2: cy, stroke: C.fg3, "stroke-dasharray": "2 3" }, ptG);
      V.svg("circle", { cx, cy, r: 8, fill: "none", stroke: C.fg, "stroke-width": 2 }, ptG);
      V.svg("circle", { cx, cy, r: 2.5, fill: C.fg }, ptG);
      const s = speed(state.gb, state.tok, state.oh);
      const stepMs = state.gb / BW + state.oh;
      readLine.innerHTML = `Decode speed ≈ <span class="big">${V.fmt(s, 0)}</span> tok/s &nbsp;=&nbsp; <span class="mono">${state.tok.toFixed(2)}</span> tokens ÷ (<span class="mono">${state.gb.toFixed(1)} GB</span> ÷ ${BW} TB/s + <span class="mono">${state.oh.toFixed(1)} ms</span>) = ${state.tok.toFixed(2)} tokens ÷ <span class="mono">${stepMs.toFixed(1)} ms</span>`;
    }
    const readLine = V.el("div", {}, read);
    read.insertBefore(readLine, pres);
    pres.style.marginTop = "6px";

    // drag the point on the plane
    let drag = false;
    const toData = (e) => {
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const gb = V.clamp(V.scale(m.l, W - m.r, 0, 70)(p.x), 5, 70), tok = V.clamp(V.scale(PH - m.b, m.t, 1, 8)(p.y), 1, 8);
      return [gb, tok];
    };
    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest && e.target.closest("g[style]")) return; // presets handle their own clicks
      drag = true; svg.setPointerCapture(e.pointerId);
      [state.gb, state.tok] = toData(e);
      setSlider(sGB, state.gb, (v) => `${(+v).toFixed(1)} GB`); setSlider(sTok, state.tok, fmtTok); draw();
    });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      [state.gb, state.tok] = toData(e);
      setSlider(sGB, state.gb, (v) => `${(+v).toFixed(1)} GB`); setSlider(sTok, state.tok, fmtTok); draw();
    });
    svg.addEventListener("pointerup", () => { drag = false; });
    svg.style.touchAction = "none";
    draw();
    if (intro) {
      V.onVisible(top, () => {
        state.played = true;
        V.tween(0, bw + 2, 820, (v) => barClipR.setAttribute("width", String(v)));
      });
      V.onVisible(svg, () => {
        state.played = true;
        const D = 1250;
        V.tween(0, 1, D, (_, t) => {
          revR.setAttribute("width", String(m.l + (W - m.l) * local(t * D, 0, 900)));
          isoLbl.setAttribute("opacity", String(local(t * D, 750, 500)));
        });
      }, 0.35);
    }
  });

  /* ---------------------------------------------------------------- fig-spec */
  V.register("fig-spec", (body, state) => {
    const C = V.color, S = D.steps;
    const W = widthOf(body, 960), narrow = W < 700;
    if (!state.view) state.view = "ours";
    const ctr = V.controls(body);
    V.segmented(ctr, [["mtp", "生产部署（MTP，3 个草稿）"], ["ours", "我们（16 个候选的树）"]], state.view, (k) => { state.view = k; drawLeft(); }, "投机方式");

    const LW = narrow ? W : 520, RW = narrow ? W : W - 520 - 40;
    const LH = 272;
    const RH = narrow ? 230 : 250;
    const H = narrow ? LH + RH + 20 : Math.max(LH, RH);
    const svg = V.canvas(body, W, H, "一步解码的账");
    const left = V.svg("g", {}, svg);
    const right = V.svg("g", { transform: narrow ? `translate(0 ${LH + 20})` : `translate(${LW + 40} 0)` }, svg);
    const mk = arrowDefs(svg, nid("fa-arr"), C.fg3);

    function node(g, x, y, kind, r = 9) {
      const fill = kind === "root" ? C.fg : kind === "acc" ? C.ours : C.bg;
      const stroke = kind === "root" ? C.fg : kind === "acc" ? C.ours : C.fg5;
      return V.svg("circle", { cx: x, cy: y, r, fill, stroke, "stroke-width": 1.5 }, g);
    }
    function drawLeft() {
      left.innerHTML = "";
      const top = 28;
      if (state.view === "mtp") {
        V.text(left, 0, 14, "生产部署：一步验证一条 3 个草稿的链", { "font-size": 13, "font-weight": 600 });
        const surv = D.latency.mtpSurvival;
        const gap = Math.min(110, (LW - 60) / 3.4), y = top + 80;
        const xs = [24, 24 + gap, 24 + 2 * gap, 24 + 3 * gap];
        for (let i = 0; i < 3; i++) {
          V.svg("line", { x1: xs[i] + 11, y1: y, x2: xs[i + 1] - 12, y2: y, stroke: C.fg5, "stroke-width": 1.4, "marker-end": mk }, left);
          const lab = V.text(left, (xs[i] + xs[i + 1]) / 2, y - 14, `${Math.round(surv[i] * 100)}%`, { "font-size": 12.5, "text-anchor": "middle", class: "mono" });
          V.hover(lab, `<b>第 ${i + 1} 个草稿</b><br>被接受的概率 <span class="mono">${V.pct(surv[i], 1)}</span>`);
        }
        node(left, xs[0], y, "root", 10);
        V.text(left, xs[0], y + 28, "当前", { "font-size": 12, "text-anchor": "middle", class: "muted" });
        for (let i = 1; i <= 3; i++) {
          const c = node(left, xs[i], y, "draft");
          V.hover(c, `<b>草稿 ${i}</b><br>被接受的概率 <span class="mono">${V.pct(surv[i - 1], 1)}</span>`);
          V.text(left, xs[i], y + 28, `草稿 ${i}`, { "font-size": 12, "text-anchor": "middle", class: "muted" });
        }
        V.text(left, 0, y + 70, `平均每步确认 ${S.production.tokens.toFixed(2)} 个 token（含目标模型自己采样的 1 个）。`, { "font-size": 12.5 });
        V.text(left, 0, y + 90, `就算 3 个草稿全被接受，也只能快 ${D.latency.mtpCap} 倍。`, { "font-size": 12.5, class: "muted" });
      } else {
        V.text(left, 0, 14, "我们：读一次权重，验证一棵 16 个候选的树", { "font-size": 13, "font-weight": 600 });
        // schematic topology: 16 candidates over 5 depths; accepted path a0-b0-c0-d0
        const T = {
          a: [["a0", "r", 1], ["a1", "r", 0], ["a2", "r", 0], ["a3", "r", 0]],
          b: [["b0", "a0", 1], ["b1", "a0", 0], ["b2", "a1", 0], ["b3", "a1", 0], ["b4", "a2", 0]],
          c: [["c0", "b0", 1], ["c1", "b0", 0], ["c2", "b1", 0], ["c3", "b2", 0]],
          d: [["d0", "c0", 1], ["d1", "c2", 0]],
          e: [["e0", "d0", 0]]
        };
        const dx = Math.min(96, (LW - 40) / 5.2), y0 = top + 12, ySpan = 168;
        const pos = { r: [16, y0 + ySpan / 2] };
        ["a", "b", "c", "d", "e"].forEach((lvl, k) => {
          const arr = T[lvl], n = arr.length;
          arr.forEach(([id], j) => { pos[id] = [16 + (k + 1) * dx, y0 + (n === 1 ? ySpan / 2 - 30 : (j + 0.5) * ySpan / n)]; });
        });
        // accepted path goes through the first node of each depth: keep it near the middle-top
        const edges = []; ["a", "b", "c", "d", "e"].forEach((lvl) => T[lvl].forEach(([id, p, acc]) => edges.push([p, id, acc])));
        edges.forEach(([p, id, acc]) => {
          const [x1, y1] = pos[p], [x2, y2] = pos[id];
          V.svg("line", { x1, y1, x2, y2, stroke: acc ? C.ours : C.fg5, "stroke-width": acc ? 2.2 : 1, "stroke-opacity": acc ? 1 : 0.7 }, left);
        });
        node(left, pos.r[0], pos.r[1], "root", 9);
        Object.keys(pos).filter((k) => k !== "r").forEach((id) => {
          const acc = edges.find((e) => e[1] === id)[2];
          const c = node(left, pos[id][0], pos[id][1], acc ? "acc" : "cand", 7.5);
          V.hover(c, acc ? "<b>被接受</b><br>目标模型的采样落在这个候选上" : "<b>候选</b><br>这一步没被接受");
        });
        V.text(left, pos.r[0] - 6, pos.r[1] + 26, "当前", { "font-size": 12, class: "muted" });
        const ly = y0 + ySpan + 30;
        V.svg("circle", { cx: 6, cy: ly - 4, r: 5, fill: C.ours }, left);
        V.text(left, 16, ly, "被接受的路径", { "font-size": 12, class: "muted" });
        V.svg("circle", { cx: 120, cy: ly - 4, r: 5, fill: C.bg, stroke: C.fg5, "stroke-width": 1.5 }, left);
        V.text(left, 130, ly, "候选（示意：树形和路径为示意）", { "font-size": 12, class: "muted" });
        V.text(left, 0, ly + 22, `平均每步确认 ${S.ours.tokens.toFixed(2)} 个 token（含目标模型自己采样的 1 个）。`, { "font-size": 12.5 });
      }
    }
    drawLeft();

    // right: three paired rows
    V.text(right, 0, 14, "一步的账", { "font-size": 13, "font-weight": 600 });
    const rows = [["每步读权重", S.production.gb, S.ours.gb, "GB", "越少越好", 1], ["每步耗时", S.production.ms, S.ours.ms, "ms", "越少越好", 1],
                  ["每步确认", S.production.tokens, S.ours.tokens, "个 token", "越多越好", 2]];
    const lw = 76, bwMax = RW - lw - (narrow ? 100 : 88), rh = narrow ? 64 : 70;
    rows.forEach(([name, pv0, ov0, unit, hint, dp], i) => {
      const pv = pv0.toFixed(dp), ov = ov0.toFixed(dp);
      const y = 36 + i * rh;
      V.text(right, 0, y + 14, name, { "font-size": 12.5 });
      V.text(right, 0, y + 30, hint, { "font-size": 11, class: "faint" });
      const mx = Math.max(pv0, ov0) * 1.05;
      const pw = bwMax * pv0 / mx, ow = bwMax * ov0 / mx;
      const rp = V.hbar(right, lw, y + 2, pw, 14, C.base, 4);
      const ro = V.hbar(right, lw, y + 20, ow, 14, C.ours, 4);
      V.text(right, lw + pw + 6, y + 13, `${pv} ${unit}`, { "font-size": 12, class: "mono" });
      V.text(right, lw + ow + 6, y + 31, `${ov} ${unit}`, { "font-size": 12, class: "mono" });
      V.hover(rp, `<b>生产部署 · ${name}</b><br><span class="mono">${pv} ${unit}</span>`);
      V.hover(ro, `<b>我们 · ${name}</b><br><span class="mono">${ov} ${unit}</span>`);
    });
    const lgY = 36 + 3 * rh + 4;
    swatch(right, lw, lgY, C.base); V.text(right, lw + 14, lgY, "生产部署", { "font-size": 12, class: "muted" });
    swatch(right, lw + 84, lgY, C.ours); V.text(right, lw + 98, lgY, "我们", { "font-size": 12, class: "muted" });
  });

  /* ---------------------------------------------------------------- fig-progress */
  V.register("fig-progress", (body, state) => {
    const C = V.color, P = D.progress, base = P[0].tok;
    const W = widthOf(body, 960), narrow = W < 700;
    // what each step added
    const added = [
      "Baseline: vLLM, BF16 weights, MTP speculation (3 drafts)",
      "6/8-bit weights plus tree speculation: fewer bytes per step and more tokens per read",
      "FP8 prefill weights made from the original weights",
      "Compact output head and a draft retrained where verification restarts",
      "Depth-asymmetric precision (shallow layers at 4 bits, deep layers kept higher) plus lifetime-based memory and a host tier"
    ];
    const intro = !state.played;
    const max = 200;
    let m, rowH, svgH;
    if (narrow) { m = { l: 0, r: 104, t: 8 }; rowH = 58; } else { m = { l: 384, r: 170, t: 8 }; rowH = 48; }
    svgH = m.t + P.length * rowH + 40;
    const svg = V.canvas(body, W, svgH, "Single-stream speed, step by step");
    const xs = V.scale(0, max, m.l, W - m.r);
    const gy0 = m.t, gy1 = m.t + P.length * rowH;
    for (let v = 0; v <= max; v += 50) {
      V.svg("line", { x1: xs(v), y1: gy0, x2: xs(v), y2: gy1, class: "grid" }, svg);
      V.text(svg, xs(v), gy1 + 16, String(v), { "font-size": 11, class: "muted", "text-anchor": "middle" });
    }
    V.text(svg, (xs(0) + xs(max)) / 2, gy1 + 34, "Single-stream speed (tok/s)", { "font-size": 12, class: "muted", "text-anchor": "middle" });
    V.svg("line", { x1: xs(0), y1: gy0, x2: xs(0), y2: gy1, class: "axis" }, svg);
    const defs = V.svg("defs", {}, svg);
    const rows = [];
    P.forEach((p, i) => {
      const y = m.t + i * rowH;
      const by = narrow ? y + 24 : y + (rowH - 18) / 2, bh = 18;
      if (narrow) V.text(svg, 0, y + 16, p.name, { "font-size": 12 });
      else V.text(svg, m.l - 12, by + 13, p.name, { "font-size": 12.5, "text-anchor": "end" });
      const col = i === 0 ? C.base : C.ours;
      const op = i === 0 ? 1 : [0, 0.5, 0.65, 0.8, 1][i];
      const cid = nid("fa-clip");
      const clipR = V.svg("rect", { x: xs(0) - 1, y: by - 1, width: intro ? 0 : xs(p.tok) - xs(0) + 2, height: bh + 2 }, V.svg("clipPath", { id: cid }, defs));
      const r = V.hbar(V.svg("g", { "clip-path": `url(#${cid})` }, svg), xs(0), by, xs(p.tok) - xs(0), bh, col, 4, { "fill-opacity": op });
      const after = V.svg("g", { opacity: intro ? 0 : 1 }, svg);   // whiskers and value label fade in once the bar is out
      let endX = xs(p.tok);
      if (p.ci) {
        const a = xs(p.ci[0] * base), b = xs(p.ci[1] * base), cy = by + bh / 2;
        V.svg("line", { x1: a, y1: cy, x2: b, y2: cy, stroke: C.fg, "stroke-width": 1.2 }, after);
        V.svg("line", { x1: a, y1: cy - 5, x2: a, y2: cy + 5, stroke: C.fg, "stroke-width": 1.2 }, after);
        V.svg("line", { x1: b, y1: cy - 5, x2: b, y2: cy + 5, stroke: C.fg, "stroke-width": 1.2 }, after);
        endX = Math.max(endX, b);
      }
      const lbl = narrow ? `${V.fmt(p.tok, 1)} · ${V.fmt(p.gain, 2)}×` : `${V.fmt(p.tok, 1)} tok/s · ${V.fmt(p.gain, 2)}×`;
      V.text(after, endX + 8, by + 13, lbl, { "font-size": 12, class: "mono", "font-weight": i === P.length - 1 ? 600 : 400 });
      rows.push([clipR, xs(p.tok) - xs(0) + 2, after]);
      const hit = V.svg("rect", { x: 0, y, width: W, height: rowH, fill: "transparent" }, svg);
      V.hover(hit, `<b>${p.name}</b><br><span class="mono">${V.fmt(p.tok, 2)} tok/s</span> · vs. production <span class="mono">${V.fmt(p.gain, 4)}×</span>${p.ci ? `<br><span class="k">95% CI</span> <span class="mono">${p.ci[0].toFixed(2)}–${p.ci[1].toFixed(2)}×</span>` : ""}<br><span class="k">${added[i]}</span>`,
        () => r.setAttribute("stroke", C.fg), () => r.removeAttribute("stroke"));
    });
    if (intro) V.onVisible(svg, () => {
      state.played = true;
      const STAG = 150, DUR = 720, FADE = 320, D = STAG * (rows.length - 1) + DUR + FADE;
      V.tween(0, 1, D, (_, t) => {
        const T = t * D;
        rows.forEach(([clipR, full, after], i) => {
          clipR.setAttribute("width", String(full * local(T, i * STAG, DUR)));
          after.setAttribute("opacity", String(local(T, i * STAG + DUR - 120, FADE)));
        });
      });
    }, 0.35);
  });
})();
