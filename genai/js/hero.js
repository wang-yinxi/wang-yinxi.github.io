/* Hero: a field of digits, one column per layer. They start as flickering weights and settle into the bit width
   (4 / 6 / 8) that the trajectory derivative assigns to that layer's mixer (top band) and MLP (bottom band). */
(function () {
  const ROWS = 7, GAP_ROWS = 1.4;
  let state = { map: "layer_17_2", prev: null, t0: 0, seeds: null, raf: 0 };

  function setup() {
    const wrap = document.querySelector(".hero");
    if (!wrap) return;
    const cv = wrap.querySelector("canvas");
    const ctx = cv.getContext("2d");
    const D = window.D, V = window.V;
    const L = D.arch.layers;
    if (!state.seeds) {
      state.seeds = [];
      for (let i = 0; i < L; i++) for (let r = 0; r < ROWS * 2; r++) state.seeds.push(Math.random());
    }

    function geom() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = cv.clientWidth, h = cv.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const left = w < 700 ? 8 : 70, right = 8, top = 16, bottom = 40;
      const cw = (w - left - right) / L;
      const ch = (h - top - bottom) / (ROWS * 2 + GAP_ROWS);
      return { w, h, left, top, cw, ch };
    }

    function bitsAt(mapKey, layer, band) { return D.derivative.maps[mapKey][layer][band]; }

    function draw(now) {
      const g = geom();
      const C = V.color;
      ctx.clearRect(0, 0, g.w, g.h);
      const dur = V.reduced() ? 0 : 2600;
      const p = dur ? Math.min(1, (now - state.t0) / dur) : 1;
      const fontPx = Math.max(8, Math.min(14, g.cw * 0.78, g.ch * 0.78));
      ctx.font = `${fontPx}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (let i = 0; i < L; i++) {
        const isAttn = i % D.arch.fullEvery === D.arch.fullEvery - 1;
        const x = g.left + (i + 0.5) * g.cw;
        // faint column tint: attention layers violet, recurrent layers amber
        ctx.globalAlpha = isAttn ? 0.10 : 0.05;
        ctx.fillStyle = isAttn ? C.kv : C.gdn;
        ctx.fillRect(g.left + i * g.cw + 0.5, g.top - 6, g.cw - 1, g.ch * (ROWS * 2 + GAP_ROWS) + 12);
        ctx.globalAlpha = 1;
        for (let band = 0; band < 2; band++) {
          const target = bitsAt(state.map, i, band);
          const before = state.prev ? bitsAt(state.prev, i, band) : null;
          for (let r = 0; r < ROWS; r++) {
            const k = (i * ROWS * 2) + band * ROWS + r;
            const s = state.seeds[k];
            // settle front sweeps left to right with noise
            const thr = 0.15 + 0.6 * (i / L) + 0.25 * s;
            const settled = p >= thr || (before !== null && before === target && p > 0.05);
            const y = g.top + (band * (ROWS + GAP_ROWS) + r + 0.5) * g.ch;
            let ch, color;
            if (settled) {
              ch = String(target);
              color = target === 8 ? C.fg : target === 6 ? C.fg3 : C.fg5;
              if (before !== null && before !== target && p < 1) {
                ctx.fillStyle = C.hl; ctx.fillRect(x - g.cw / 2 + 1, y - g.ch / 2 + 1, g.cw - 2, g.ch - 2);
              }
            } else {
              const flick = Math.floor((s * 97 + now / 90 + r * 13 + i * 7)) % 10;
              ch = String(flick); color = C.fg5;
              ctx.globalAlpha = 0.55;
            }
            ctx.fillStyle = color; ctx.fillText(ch, x, y); ctx.globalAlpha = 1;
          }
        }
      }
      // labels
      ctx.font = `12px Inter, "Noto Sans SC", sans-serif`; ctx.textAlign = "right"; ctx.fillStyle = C.fg3;
      if (g.left > 20) {
        ctx.fillText("mixer", g.left - 10, g.top + ROWS * g.ch / 2);
        ctx.fillText("MLP", g.left - 10, g.top + (ROWS + GAP_ROWS + ROWS / 2) * g.ch);
      }
      ctx.textAlign = "center";
      const yb = g.top + (ROWS * 2 + GAP_ROWS) * g.ch + 22;
      [0, 16, 32, 48].forEach((i) => ctx.fillText(String(i), g.left + (i + 0.5) * g.cw, yb));
      ctx.textAlign = "right"; ctx.fillText(g.w < 700 ? "deep" : "layer   shallow → deep", g.w - 8, yb);
      if (p < 1) state.raf = requestAnimationFrame(draw); else state.prev = null;
    }

    function start(newMap) {
      cancelAnimationFrame(state.raf);
      if (newMap && newMap !== state.map) { state.prev = state.map; state.map = newMap; }
      state.t0 = performance.now();
      state.raf = requestAnimationFrame(draw);
    }

    cv.onpointermove = (e) => {
      const g = geom(); draw(performance.now() + 1e9);
      const rect = cv.getBoundingClientRect();
      const i = Math.floor((e.clientX - rect.left - g.left) / g.cw);
      if (i < 0 || i >= L) { V.tip.hide(); return; }
      const isAttn = i % D.arch.fullEvery === D.arch.fullEvery - 1;
      const [mx, mlp] = D.derivative.maps[state.map][i];
      V.tip.show(e, `<b>Layer ${i}</b> · ${isAttn ? "full attention" : "linear attention (GDN)"}<br><span class="k">mixer</span> <span class="mono">${mx}</span>-bit · <span class="k">MLP</span> <span class="mono">${mlp}</span>-bit`);
    };
    cv.onpointerleave = () => V.tip.hide();

    const ctr = wrap.querySelector(".hero-controls");
    if (ctr && !ctr.dataset.built) {
      ctr.dataset.built = "1";
      const keyOf = () => state.map;
      V.segmented(ctr, [["grouped", "4-layer groups"], ["layer", "per layer"]], keyOf().startsWith("layer") ? "layer" : "grouped",
        (k) => start(`${k}_${keyOf().endsWith("18_76") ? "18_76" : "17_2"}`), "Allocation granularity");
      V.segmented(ctr, [["17_2", "17.2 GB"], ["18_76", "18.76 GB"]], keyOf().endsWith("18_76") ? "18_76" : "17_2",
        (b) => start(`${keyOf().startsWith("layer") ? "layer" : "grouped"}_${b}`), "Budget");
    }
    window.addEventListener("v-theme", () => start());
    let lw = window.innerWidth;
    window.addEventListener("resize", () => { if (Math.abs(window.innerWidth - lw) > 30) { lw = window.innerWidth; start(); } });
    // start when visible
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { start(); io.disconnect(); } });
    io.observe(cv);
  }
  document.addEventListener("DOMContentLoaded", setup);
})();
