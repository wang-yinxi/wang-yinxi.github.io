// Atmospheric starfield for the dark Architecture chapter.
export function mountSparkles(canvas, anchor) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, dpr = 1, raf = 0, visible = false;
  const stars = Array.from({ length: 72 }, (_, i) => ({
    x: (Math.sin(i * 12.9898) * 43758.5453) % 1,
    y: (Math.sin(i * 78.233) * 19341.231) % 1,
    r: 0.8 + (i % 5) * 0.42,
    phase: i * 1.13,
    speed: 0.45 + (i % 7) * 0.14,
    hue: i % 3 === 0 ? [156, 194, 255] : i % 3 === 1 ? [210, 178, 255] : [252, 211, 148],
  })).map(s => ({ ...s, x: Math.abs(s.x), y: Math.abs(s.y) }));

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const t = now * 0.001;
    const focusY = anchor ? Math.min(h * 0.22, 260) : h * 0.2;
    for (const s of stars) {
      const x = s.x * w;
      const y = s.y * h;
      const dist = Math.hypot((x - w * 0.5) / (w * 0.55), (y - focusY) / (h * 0.45));
      const falloff = Math.max(0.18, 1 - dist * 0.55);
      const tw = reduced ? 0.65 : 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * s.speed + s.phase), 2);
      const a = tw * falloff * 0.72;
      ctx.fillStyle = `rgba(${s.hue[0]},${s.hue[1]},${s.hue[2]},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 2.0 && tw > 0.78) {
        const arm = s.r * 3.8 * tw;
        ctx.strokeStyle = `rgba(${s.hue[0]},${s.hue[1]},${s.hue[2]},${(a * 0.45).toFixed(3)})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
        ctx.stroke();
      }
    }
    if (!reduced && visible) raf = requestAnimationFrame(draw);
  }

  resize();
  addEventListener('resize', resize, { passive: true });
  new IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? false;
    if (visible) {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(raf);
    }
  }, { threshold: 0.02 }).observe(canvas.parentElement);
}
