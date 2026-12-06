/* Real-robot video players and the task switcher (from the real-robot experiment package). */
(function initRealRobotVideos() {
  const VIDEO_BASE = 'assets/video/';
  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    return Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
  }

  function bindPlayer(shell) {
    const stage  = shell.querySelector('.rv-stage');
    const video  = shell.querySelector('video');
    const btnTog = shell.querySelector('[data-rv-toggle]');
    const btnRep = shell.querySelector('[data-rv-replay]');
    const scrub  = shell.querySelector('[data-rv-scrub]');
    const fill   = shell.querySelector('[data-rv-fill]');
    const timeEl = shell.querySelector('[data-rv-time]');

    function syncUI() {
      const paused = video.paused;
      stage.classList.toggle('is-paused', paused);
      btnTog.textContent = paused ? 'Play' : 'Pause';
      const dur = video.duration || 0;
      fill.style.width = (dur > 0 ? (video.currentTime / dur) * 100 : 0).toFixed(2) + '%';
      timeEl.textContent = fmt(video.currentTime) + ' / ' + fmt(dur);
    }

    function togglePlay() {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    }

    stage.addEventListener('click', togglePlay);
    btnTog.addEventListener('click', togglePlay);
    btnRep.addEventListener('click', () => { video.currentTime = 0; video.play().catch(() => {}); });
    scrub.addEventListener('click', (e) => {
      const r = scrub.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      if (video.duration) video.currentTime = p * video.duration;
      syncUI();
    });
    ['play', 'pause', 'timeupdate', 'loadedmetadata', 'ended'].forEach(ev =>
      video.addEventListener(ev, syncUI)
    );

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach(ent => {
          if (ent.isIntersecting && ent.intersectionRatio >= 0.45) video.play().catch(() => {});
          else if (!ent.isIntersecting) video.pause();
        });
      }, { threshold: [0, 0.45] });
      io.observe(shell);
    }
    syncUI();
  }

  document.querySelectorAll('[data-rv-player]').forEach(bindPlayer);

  const REAL_TASKS = {
    box: {
      src: VIDEO_BASE + '02_real_box_carry.mp4',
      poster: VIDEO_BASE + '02_real_box_carry_poster.jpg',
      fail: 'Production · fail (86.8 s)',
      pass: 'Ours · pass (22.5 s · 3.86×)',
      caption: '<strong>Box carry (same room, same camera).</strong> Production freezes for 31 s before grasping, stutters across the room, and stalls while kneeling under load — triggering a real left-shoulder high-temperature alarm at 81 s and dropping the box at 84 s. Our system finishes smoothly in 22.5 s (3.86× faster).'
    },
    cola: {
      src: VIDEO_BASE + '03_real_cola_bin.mp4',
      poster: VIDEO_BASE + '03_real_cola_bin_poster.jpg',
      fail: 'Production · fail (dropped air)',
      pass: 'Ours · pass (29.3 s · closed-loop)',
      caption: '<strong>Cola bottle to trash bin.</strong> Production bumps the bottle flat on the table, stalls over the table, closes an empty gripper, and opens its empty hand over the bin while the bottle stays on the table. Our faster control loop aligns cleanly and drops the bottle into the bin in 29.3 s.'
    },
    cart: {
      src: VIDEO_BASE + '04_real_push_cart.mp4',
      poster: VIDEO_BASE + '04_real_push_cart_poster.jpg',
      fail: 'Production · fail (stalled 48 s)',
      pass: 'Ours · pass (15.3 s · 3.46×)',
      caption: '<strong>Push utility cart.</strong> Production waits 17 s before approaching, then locks its hands on the cart handle for 31 s before aborting without moving the cart. Our system approaches, grips, and pushes the cart forward smoothly in 15.3 s (3.46× faster).'
    },
    wipe: {
      src: VIDEO_BASE + '01_wait_teaser_wipe.mp4',
      poster: VIDEO_BASE + '01_wait_teaser_wipe_poster.jpg',
      fail: 'Production · stalled (44.9 s)',
      pass: 'Ours · pass (17.4 s · 2.58×)',
      caption: '<strong>Wipe table.</strong> Production stands completely motionless for 25 s before nudging the cloth once and dropping it. Our system starts immediately and performs a continuous two-pass wipe in 17.4 s (2.58× faster).'
    }
  };

  const mainVideo = document.getElementById('rvMainVideo');
  const outcomes  = document.getElementById('rvOutcomes');
  const caption   = document.getElementById('rvCaption');
  if (!mainVideo) return;
  const capLabel = caption && caption.querySelector('b') ? caption.querySelector('b').outerHTML : '';

  document.querySelectorAll('#fig-real-showcase .seg button').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = REAL_TASKS[btn.dataset.task];
      if (!t) return;
      document.querySelectorAll('#fig-real-showcase .seg button').forEach(b => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      mainVideo.pause();
      mainVideo.poster = t.poster;
      mainVideo.src = t.src;
      mainVideo.load();
      mainVideo.play().catch(() => {});
      outcomes.innerHTML =
        `<span class="pill fail">${t.fail}</span>` +
        `<span class="pill pass">${t.pass}</span>`;
      caption.innerHTML = capLabel + t.caption;
    });
  });
})();
