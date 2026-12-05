/* Shared helpers for the post's figures: element builders, theme colors, tooltip, controls, mounting.
   A figure registers with V.register(id, build). build(body, state) draws into the figure's .fig-body; it is called
   again (body emptied, same state object) when the theme or the width changes, so keep UI state in `state`. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const V = {};
  const builders = {};
  const states = {};

  V.css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  V.color = {
    get ours() { return V.css("--c-ours"); }, get gdn() { return V.css("--c-gdn"); }, get kv() { return V.css("--c-kv"); },
    get draft() { return V.css("--c-draft"); }, get base() { return V.css("--c-base"); }, get bad() { return V.css("--c-bad"); },
    get good() { return V.css("--c-good"); }, get fg() { return V.css("--fg"); }, get fg1() { return V.css("--fg1"); },
    get fg3() { return V.css("--fg3"); }, get fg5() { return V.css("--fg5"); }, get bg() { return V.css("--bg"); },
    get bg2() { return V.css("--bg2"); }, get rule() { return V.css("--rule"); }, get hl() { return V.css("--hl"); }
  };

  V.svg = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  V.text = (parent, x, y, str, attrs = {}) => { const t = V.svg("text", { x, y, ...attrs }, parent); t.textContent = str; return t; };
  V.el = (tag, attrs = {}, parent, html) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v; else if (k === "style") e.style.cssText = v; else e.setAttribute(k, v);
    }
    if (html !== undefined) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  /* an SVG with a fixed viewBox width that scales to the container */
  V.canvas = (parent, w, h, label) => V.svg("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": label || "" }, parent);
  V.fmt = (x, d = 2) => Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  V.int = (x) => Math.round(x).toLocaleString("en-US");
  V.pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
  V.lerp = (a, b, t) => a + (b - a) * t;
  V.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  V.scale = (d0, d1, r0, r1) => (x) => r0 + (x - d0) / (d1 - d0) * (r1 - r0);
  V.reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* run cb once when el first scrolls into view (entrance animations); immediately if reduced motion or no IO */
  V.onVisible = (el, cb, threshold = 0.25) => {
    if (V.reduced() || !("IntersectionObserver" in window)) { cb(); return; }
    const io = new IntersectionObserver((en) => { if (en.some((e) => e.isIntersecting)) { io.disconnect(); cb(); } }, { threshold });
    io.observe(el);
  };
  /* tween a number from a to b over ms with ease-out, calling step(value, t) each frame */
  V.tween = (a, b, ms, step, done) => {
    if (V.reduced()) { step(b, 1); done && done(); return; }
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / ms)), e = 1 - Math.pow(1 - t, 3);
      step(a + (b - a) * e, t);
      if (t < 1) requestAnimationFrame(tick); else done && done();
    };
    requestAnimationFrame(tick);
  };

  /* rounded-top bar (4px data end), anchored on the baseline */
  V.bar = (parent, x, y, w, h, fill, r = 4, attrs = {}) => {
    if (h <= 0 || w <= 0) return V.svg("rect", { x, y, width: Math.max(w, 0), height: Math.max(h, 0), fill, ...attrs }, parent);
    r = Math.min(r, w / 2, h);
    const d = `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
    return V.svg("path", { d, fill, ...attrs }, parent);
  };
  /* horizontal bar with a rounded right end, anchored on the left */
  V.hbar = (parent, x, y, w, h, fill, r = 4, attrs = {}) => {
    if (w <= 0) return V.svg("rect", { x, y, width: 0, height: h, fill, ...attrs }, parent);
    r = Math.min(r, h / 2, w);
    const d = `M${x},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} H${x} Z`;
    return V.svg("path", { d, fill, ...attrs }, parent);
  };

  /* tooltip */
  let tipEl;
  V.tip = {
    show(evt, html) {
      if (!tipEl) { tipEl = V.el("div", { class: "v-tip", role: "tooltip" }, document.body); }
      tipEl.innerHTML = html; tipEl.classList.add("on");
      const pad = 14, r = tipEl.getBoundingClientRect();
      let x = (evt.clientX ?? 0) + pad, y = (evt.clientY ?? 0) + pad;
      if (x + r.width > window.innerWidth - 8) x = (evt.clientX ?? 0) - r.width - pad;
      if (y + r.height > window.innerHeight - 8) y = (evt.clientY ?? 0) - r.height - pad;
      tipEl.style.left = `${x}px`; tipEl.style.top = `${y}px`;
    },
    hide() { if (tipEl) tipEl.classList.remove("on"); }
  };
  /* attach hover + focus tooltip to an element (hit target can be bigger than the mark) */
  V.hover = (node, html, onEnter, onLeave) => {
    node.style.cursor = "default";
    node.addEventListener("pointermove", (e) => { V.tip.show(e, typeof html === "function" ? html() : html); });
    node.addEventListener("pointerenter", (e) => { onEnter && onEnter(e); });
    node.addEventListener("pointerleave", () => { V.tip.hide(); onLeave && onLeave(); });
    return node;
  };

  /* controls */
  V.controls = (parent) => V.el("div", { class: "controls" }, parent);
  V.segmented = (parent, options, value, onChange, label) => {
    const wrap = V.el("span", { class: "seg", role: "group", "aria-label": label || "" }, parent);
    const btns = options.map(([key, text]) => {
      const b = V.el("button", { type: "button", "aria-pressed": String(key === value) }, wrap, text);
      b.addEventListener("click", () => {
        btns.forEach((x) => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); onChange(key);
      });
      return b;
    });
    return wrap;
  };
  V.slider = (parent, { label, min, max, step, value, format, onInput }) => {
    const wrap = V.el("label", { class: "slider" }, parent);
    if (label) V.el("span", {}, wrap, label);
    const input = V.el("input", { type: "range", min, max, step, value }, wrap);
    const out = V.el("span", { class: "val" }, wrap, format ? format(+value) : value);
    input.addEventListener("input", () => { out.textContent = format ? format(+input.value) : input.value; onInput(+input.value); });
    return input;
  };

  /* mounting */
  V.register = (id, build) => { builders[id] = build; };
  function mount(id) {
    const fig = document.getElementById(id);
    if (!fig || !builders[id]) return;
    const body = fig.querySelector(".fig-body");
    if (!body) return;
    states[id] = states[id] || {};
    body.innerHTML = "";
    try { builders[id](body, states[id]); } catch (err) { console.error(id, err); body.textContent = "(figure failed to load)"; }
  }
  function mountAll() { Object.keys(builders).forEach(mount); }
  V.remount = mount;

  /* theme toggle */
  function applyTheme(t) {
    if (t) document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme");
    mountAll(); window.dispatchEvent(new Event("v-theme"));
  }
  try { const t = localStorage.getItem("genai-theme"); if (t) document.documentElement.setAttribute("data-theme", t); } catch (e) {}

  /* table of contents from article h2 */
  function buildToc() {
    const toc = document.querySelector(".toc ol");
    if (!toc) return;
    const heads = [...document.querySelectorAll("article h2[id]")];
    const items = heads.map((h) => {
      const li = V.el("li", {}, toc); V.el("a", { href: `#${h.id}` }, li, h.dataset.toc || h.textContent); return li;
    });
    let ticking = false;
    const update = () => {
      ticking = false;
      const line = window.innerHeight * 0.3;
      let i = -1;
      heads.forEach((h, j) => { if (h.getBoundingClientRect().top <= line) i = j; });
      items.forEach((li, j) => li.classList.toggle("active", j === i));
    };
    window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  document.addEventListener("DOMContentLoaded", () => {
    buildToc();
    mountAll();
    const tbtn = document.querySelector(".theme-toggle");
    if (tbtn) tbtn.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") ||
        (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = cur === "dark" ? "light" : "dark";
      try { localStorage.setItem("genai-theme", next); } catch (e) {}
      applyTheme(next);
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(document.documentElement.getAttribute("data-theme")));
    let lastW = window.innerWidth, timer;
    window.addEventListener("resize", () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (Math.abs(window.innerWidth - lastW) > 40) { lastW = window.innerWidth; mountAll(); } }, 200);
    });
  });

  window.V = V;
})();
