/* =========================================================
   ALMA SKIN – Mùa lễ hội: Giáng Sinh & chào đón 2027 (GSAP)
   - top address bar height → --tb
   - string lights under the nav
   - snow over the whole page (wind follows pointer + scroll speed)
   - festive section: spiral light tree (DrawSVG), baubles, 2026→2027
     odometer, countdown to 01/01/2027 00:00 (GMT+7), fireworks
   - greeting card overlay (the tap that opens it is what lets the
     browser start the music) + music toggle
   Not active in ?render (MP4 export); no greeting in ?t= still frames.
   ========================================================= */
(() => {
  const params = new URLSearchParams(location.search);
  if (params.has('render')) return;
  const STILL = params.has('t');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  };
  const COLORS = { gold: '#ffd97a', gold2: '#d4af37', mint: '#ddeecc', teal: '#2bd3df', ruby: '#ff5a6e', white: '#ffffff' };
  const BULB_COLORS = ['#ffd97a', '#ff5a6e', '#2bd3df', '#ddeecc'];
  const debounce = (fn, ms = 150) => { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; };

  /* ---------- top bar: its height (1 or 2 lines) pushes the nav down ---------- */
  const topbar = $('.topbar');
  if (topbar) {
    const refresh = debounce(() => window.ScrollTrigger && ScrollTrigger.refresh(), 300);
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--tb', topbar.offsetHeight + 'px');
      refresh();
    }).observe(topbar);
  }

  /* ---------- string lights hanging under the nav ---------- */
  const nav = $('.nav');
  let twinkle;
  function buildLights() {
    $('.lights', nav)?.remove();
    twinkle?.kill();
    const w = nav.clientWidth;
    const span = w < 640 ? 90 : 140, sag = w < 640 ? 12 : 16;
    const n = Math.max(2, Math.round(w / span));
    const s = w / n;
    const svg = svgEl('svg', { class: 'lights', viewBox: `0 0 ${w} 30`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    svg.style.height = '30px';
    let d = 'M0 2';
    const bulbs = [];
    for (let i = 0; i < n; i++) {
      const x0 = i * s;
      d += ` Q${x0 + s / 2} ${2 + sag * 2} ${x0 + s} 2`;
      [0.25, 0.5, 0.75].forEach(t => {               // points on the quadratic curve
        const x = x0 + s * t;
        const y = 2 + 2 * (1 - t) * t * sag * 2;
        bulbs.push([x, y]);
      });
    }
    svg.append(svgEl('path', { d }));
    const ellipses = bulbs.map(([x, y], i) => {
      const color = BULB_COLORS[i % BULB_COLORS.length];
      const g = svgEl('g', { class: 'bulb', transform: `translate(${x} ${y})`, color });
      g.append(svgEl('rect', { x: -2, y: 0, width: 4, height: 3, rx: 1 }));
      const e = svgEl('ellipse', { cx: 0, cy: 8, rx: 3, ry: 5, fill: color });
      g.append(e);
      svg.append(g);
      return e;
    });
    nav.append(svg);
    if (!reduce) {
      twinkle = gsap.to(ellipses, {
        opacity: 0.25, duration: () => gsap.utils.random(0.5, 1.4), ease: 'sine.inOut',
        stagger: { each: 0.06, from: 'random', repeat: -1, yoyo: true },   // each bulb loops on its own
      });
    }
  }
  if (nav) {
    buildLights();
    addEventListener('resize', debounce(buildLights, 200));
  }

  /* ---------- snow ---------- */
  const snow = (() => {
    const canvas = $('canvas.snow');
    if (!canvas || reduce) { canvas?.remove(); return null; }
    const ctx = canvas.getContext('2d');
    const sprite = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 32; draw(c.getContext('2d')); return c; };
    const flakeImg = sprite(c => {
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(240,250,245,.75)'); g.addColorStop(1, 'rgba(221,238,204,0)');
      c.fillStyle = g; c.fillRect(0, 0, 32, 32);
    });
    const glitterImg = sprite(c => {
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,241,184,1)'); g.addColorStop(0.25, 'rgba(212,175,55,.6)'); g.addColorStop(1, 'rgba(212,175,55,0)');
      c.fillStyle = g; c.fillRect(0, 0, 32, 32);
      c.fillStyle = 'rgba(255,248,220,.95)';
      c.fillRect(15, 2, 2, 28); c.fillRect(2, 15, 28, 2);   // 4-point sparkle
    });
    let w = 0, h = 0, flakes = [];
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const make = (anyY) => {
      const z = Math.random();                     // depth: 0 far … 1 near
      return {
        x: Math.random() * w, y: anyY ? Math.random() * h : -10,
        r: 1 + z * 3.2, vy: 0.35 + z * 1.1, z,
        ph: Math.random() * 6.28, sway: 0.3 + Math.random() * 0.8,
        gold: Math.random() < 0.12, a: 0.45 + z * 0.5,
      };
    };
    function resize() {
      w = innerWidth; h = innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.round(Math.min(w < 640 ? 70 : 170, (w * h) / 8500));
      while (flakes.length < target) flakes.push(make(true));
      flakes.length = target;
    }
    resize();
    addEventListener('resize', debounce(resize, 150));

    let wind = 0, pointerWind = 0, lastY = scrollY, scrollPush = 0, t = 0;
    addEventListener('pointermove', e => { pointerWind = (e.clientX / w - 0.5) * 1.6; }, { passive: true });
    gsap.ticker.add((time, delta) => {
      if (document.hidden) return;
      const k = Math.min(delta, 50) / 16.67;
      t += delta / 1000;
      const dy = scrollY - lastY; lastY = scrollY;
      scrollPush = scrollPush * 0.9 + gsap.utils.clamp(-30, 30, dy) * 0.1;
      wind += ((0.35 * Math.sin(t * 0.25) + pointerWind) - wind) * 0.02;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += (f.vy - scrollPush * 0.35 * f.z) * k;
        f.x += (wind * (0.4 + f.z) + Math.sin(t * f.sway + f.ph) * 0.35) * k;
        if (f.y > h + 10) Object.assign(f, make(false));
        if (f.y < -20) f.y = h + 5;
        if (f.x > w + 10) f.x = -10; else if (f.x < -10) f.x = w + 10;
        const size = f.r * (f.gold ? 3.4 : 2.6);
        ctx.globalAlpha = f.gold ? f.a * (0.45 + 0.55 * Math.abs(Math.sin(t * 2.2 + f.ph))) : f.a;
        ctx.drawImage(f.gold ? glitterImg : flakeImg, f.x - size / 2, f.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    });
    return canvas;
  })();

  /* ---------- fireworks (festive section) ---------- */
  const section = $('#celebrate');
  const fireworks = (() => {
    const canvas = $('canvas.fireworks', section || document);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    let w = 0, h = 0, parts = [], rockets = [], running = false;
    const palettes = [
      [COLORS.gold, COLORS.gold2, COLORS.white], [COLORS.teal, COLORS.mint, COLORS.white],
      [COLORS.ruby, COLORS.gold], [COLORS.mint, COLORS.gold], [COLORS.gold, COLORS.teal],
    ];
    function resize() {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

    function burst(x, y, big = false) {
      const pal = gsap.utils.random(palettes);
      const count = (w < 640 ? 46 : 72) * (big ? 1.4 : 1);
      const speed = (w < 640 ? 3.2 : 4.4) * (big ? 1.25 : 1);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.12;
        const v = speed * (0.55 + Math.random() * 0.45);
        parts.push({ x, y, px: x, py: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
          life: 1, decay: 0.008 + Math.random() * 0.01, color: gsap.utils.random(pal), r: 1.1 + Math.random() * 1.3,
          sparkle: Math.random() < 0.35 });
      }
      start();
    }
    function launch(x = gsap.utils.random(w * 0.12, w * 0.88), big = false) {
      const ty = gsap.utils.random(h * 0.12, h * 0.45);
      rockets.push({ x, y: h + 5, ty, vy: -(Math.sqrt(2 * 0.12 * (h - ty)) + 0.6), big });
      start();
    }
    function frame(time, delta) {
      const k = Math.min(delta, 50) / 16.67;
      // fade previous frame → trails, keeping the canvas transparent
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      rockets = rockets.filter(r => {
        const py = r.y;
        r.y += r.vy * k; r.vy += 0.12 * k;
        ctx.strokeStyle = 'rgba(255,233,170,.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(r.x, py + 6); ctx.lineTo(r.x, r.y); ctx.stroke();
        if (r.vy >= -0.4 || r.y <= r.ty) { burst(r.x, r.y, r.big); return false; }
        return true;
      });
      parts = parts.filter(p => {
        p.px = p.x; p.py = p.y;
        p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.045 * k;
        p.x += p.vx * k; p.y += p.vy * k;
        p.life -= p.decay * k;
        if (p.life <= 0) return false;
        const a = p.sparkle ? p.life * (0.4 + 0.6 * Math.random()) : p.life;
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.r;
        ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
      if (!parts.length && !rockets.length) stop();
    }
    function start() { if (!running) { running = true; gsap.ticker.add(frame); } }
    function stop() { running = false; gsap.ticker.remove(frame); ctx.clearRect(0, 0, w, h); }
    function show(n = 4, gap = 0.35) {
      for (let i = 0; i < n; i++) gsap.delayedCall(i * gap, () => launch(undefined, i === n - 1));
    }
    return { burst, launch, show, size: () => ({ w, h }) };
  })();

  /* ---------- festive section: tree, baubles, year, countdown ---------- */
  function buildTree(host) {
    const W = 300, H = 400, cx = 150;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
    const defs = svgEl('defs');
    defs.innerHTML = `
      <linearGradient id="treeGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff1b8"/><stop offset=".45" stop-color="#d4af37"/><stop offset="1" stop-color="#b8892b"/>
      </linearGradient>
      <radialGradient id="starHalo"><stop offset="0" stop-color="rgba(255,241,184,.75)"/><stop offset="1" stop-color="rgba(212,175,55,0)"/></radialGradient>
      <radialGradient id="baseGlow"><stop offset="0" stop-color="rgba(212,175,55,.45)"/><stop offset="1" stop-color="rgba(0,149,161,0)"/></radialGradient>`;
    svg.append(defs);
    svg.append(svgEl('ellipse', { class: 'base', cx, cy: 365, rx: 130, ry: 22 }));

    const top = 52, bottom = 350, turns = 5.5, steps = 320;
    const spiralPath = phase => {
      let d = '';
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = top + t * (bottom - top);
        const r = 6 + t * 112;
        const a = t * turns * Math.PI * 2 + phase;
        d += `${i ? 'L' : 'M'}${(cx + r * Math.sin(a)).toFixed(1)} ${(y + r * 0.12 * Math.cos(a)).toFixed(1)}`;
      }
      return d;
    };
    const spirals = [svgEl('path', { class: 'spiral teal', d: spiralPath(Math.PI) }), svgEl('path', { class: 'spiral gold', d: spiralPath(0) })];
    svg.append(...spirals);

    // lights sit on the gold spiral; the ones at the back are dimmer and smaller
    const lights = [];
    const count = 46;
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const y = top + t * (bottom - top);
      const r = 6 + t * 112;
      const a = t * turns * Math.PI * 2;
      const front = Math.cos(a) > 0;
      const color = BULB_COLORS[i % BULB_COLORS.length];
      const c = svgEl('circle', {
        class: 'light', cx: (cx + r * Math.sin(a)).toFixed(1), cy: (y + r * 0.12 * Math.cos(a)).toFixed(1),
        r: front ? 3.2 : 2, fill: color, color, opacity: front ? 1 : 0.55,
      });
      lights.push(c);
    }
    svg.append(...lights);

    const star = svgEl('path', { class: 'star', d: starPath(cx, 34, 17, 7) });
    const halo = svgEl('circle', { class: 'halo', cx, cy: 34, r: 42 });
    svg.append(halo, star);
    host.append(svg);
    return { spirals, lights, star, halo };
  }
  function starPath(x, y, R, r) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? r : R;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      d += `${i ? 'L' : 'M'}${(x + rad * Math.cos(a)).toFixed(2)} ${(y + rad * Math.sin(a)).toFixed(2)}`;
    }
    return d + 'Z';
  }

  function buildBaubles(host) {
    const small = innerWidth < 820;
    const specs = small
      ? [[5, 60, 18, 'gold'], [88, 100, 20, 'ruby'], [94, 40, 14, 'teal']]
      : [[4, 90, 22, 'gold'], [11, 40, 15, 'teal'], [83, 130, 28, 'crest'], [91, 60, 18, 'ruby'], [97, 110, 16, 'mint']];
    const fills = {
      gold: ['#fff1b8', '#d4af37', '#7a5512'], teal: ['#9ff3f8', '#0095a1', '#02474d'],
      ruby: ['#ffb0ba', '#b3263a', '#4d0d17'], mint: ['#ffffff', '#ddeecc', '#7d9a6a'], crest: ['#fff1b8', '#d4af37', '#7a5512'],
    };
    return specs.map(([left, len, r, kind], i) => {
      const [c1, c2, c3] = fills[kind];
      const el = document.createElement('div');
      el.className = 'bauble';
      el.style.left = left + '%';
      const W = r * 2 + 8, H = len + r * 2 + 10;
      el.innerHTML = `
        <svg width="${W}" height="${H}" viewBox="${-W / 2} 0 ${W} ${H}">
          <defs><radialGradient id="bg${i}" cx=".35" cy=".3" r=".8">
            <stop offset="0" stop-color="${c1}"/><stop offset=".5" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/></radialGradient></defs>
          <line class="string" x1="0" y1="0" x2="0" y2="${len}"/>
          <rect x="-4" y="${len}" width="8" height="6" rx="1.5" fill="#b8892b"/>
          <circle cx="0" cy="${len + 6 + r}" r="${r}" fill="url(#bg${i})"/>
          <ellipse cx="${-r * 0.35}" cy="${len + 6 + r * 0.6}" rx="${r * 0.22}" ry="${r * 0.12}" fill="rgba(255,255,255,.55)" transform="rotate(-30 ${-r * 0.35} ${len + 6 + r * 0.6})"/>
          ${kind === 'crest' ? `<text x="0" y="${len + 6 + r + r * 0.36}" text-anchor="middle" font-family="Playfair Display, serif" font-weight="700" font-size="${r}" fill="#041112">A</text>` : ''}
        </svg>`;
      host.append(el);
      return el;
    });
  }

  function setupCountdown() {
    const box = $('.countdown', section);
    if (!box) return;
    const target = Date.UTC(2026, 11, 31, 17, 0, 0);   // 01/01/2027 00:00 at GMT+7
    const out = Object.fromEntries($$('[data-cd]', box).map(b => [b.dataset.cd, b]));
    let celebrated = false;
    const tick = () => {
      const left = target - Date.now();
      if (left <= 0) {
        box.classList.add('done');
        $('.cd-label', box).textContent = 'Chúc mừng năm mới 2027!';
        gsap.set($('.year .roll-in', section), { yPercent: -50 });
        if (!celebrated && fireworks && !reduce) { celebrated = true; fireworks.show(8, 0.3); }
        return;
      }
      const s = Math.floor(left / 1000);
      const vals = { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
      Object.entries(vals).forEach(([k, v]) => { out[k].textContent = String(v).padStart(2, '0'); });
    };
    tick();
    setInterval(tick, 1000);
  }

  function setupSection() {
    if (!section) return;
    const tree = buildTree($('.xmas-tree', section));
    const baubles = buildBaubles($('.baubles', section));
    const roll = $('.year .roll-in', section);
    setupCountdown();

    // tap anywhere in the section (not on a link/button) → a burst there
    section.addEventListener('pointerdown', e => {
      if (!fireworks || e.target.closest('a, button')) return;
      const r = section.getBoundingClientRect();
      fireworks.burst(e.clientX - r.left, e.clientY - r.top, false);
    });
    $('[data-fire]', section)?.addEventListener('click', () => fireworks?.show(6, 0.28));

    if (reduce) {
      gsap.set(roll, { yPercent: -50 });
      return;
    }
    // swinging baubles
    baubles.forEach((b, i) => {
      gsap.set(b, { rotation: i % 2 ? 7 : -7 });
      gsap.to(b, { rotation: i % 2 ? -7 : 7, duration: gsap.utils.random(2.2, 3.4), ease: 'sine.inOut', repeat: -1, yoyo: true });
    });
    tree.lights.forEach(l => gsap.set(l, { autoAlpha: 0 }));
    gsap.set(tree.star, { scale: 0, rotation: -180 });
    gsap.set(tree.halo, { scale: 0 });

    const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });
    tl.from(baubles, { y: -260, duration: 1.4, ease: 'bounce.out', stagger: 0.12 }, 0)
      .fromTo(tree.spirals, { drawSVG: '0%' }, { drawSVG: '100%', duration: 2.4, ease: 'power2.inOut', stagger: 0.25 }, 0.1)
      .to(tree.lights, { autoAlpha: (i, el) => Number(el.getAttribute('opacity')) || 1, duration: 0.3, stagger: 0.04 }, 0.5)
      .to(tree.star, { scale: 1, rotation: 0, duration: 1.1, ease: 'back.out(2)' }, 2.2)
      .to(tree.halo, { scale: 1, duration: 1 }, 2.3)
      .from($$('.xmas-copy > *', section), { autoAlpha: 0, y: 40, stagger: 0.12, duration: 0.9 }, 0.2)
      .to(roll, { yPercent: -50, duration: 1.1, ease: 'back.out(1.8)' }, 1.6)
      .add(() => fireworks?.show(3, 0.4), 2.4)
      .add(() => {
        // endless: lights twinkle, star breathes and turns slowly
        gsap.to(tree.lights, { opacity: 0.3, duration: () => gsap.utils.random(0.5, 1.3), ease: 'sine.inOut',
          stagger: { each: 0.05, from: 'random', repeat: -1, yoyo: true } });
        gsap.to(tree.halo, { scale: 1.25, opacity: 0.6, duration: 1.6, ease: 'sine.inOut', repeat: -1, yoyo: true });
        gsap.to(tree.star, { rotation: 360, duration: 24, ease: 'none', repeat: -1 });
      });

    let idle;
    ScrollTrigger.create({
      trigger: section, start: 'top 70%', end: 'bottom 20%',
      onEnter: () => tl.play(),
      onToggle: self => {
        // a gentle firework every few seconds while the section is on screen
        idle?.kill();
        if (self.isActive) {
          const loop = () => { fireworks?.launch(); idle = gsap.delayedCall(gsap.utils.random(2.2, 3.6), loop); };
          idle = gsap.delayedCall(3.5, loop);
        }
      },
    });
  }

  /* ---------- music ---------- */
  const audio = $('#xmas-music');
  const musicBtn = $('.music-toggle');
  let wantMusic = false;
  const vol = { v: 0 };
  const setVol = () => { audio.volume = gsap.utils.clamp(0, 1, vol.v); };
  function markButton(on) {
    musicBtn.classList.toggle('on', on);
    musicBtn.setAttribute('aria-pressed', String(on));
    musicBtn.setAttribute('aria-label', on ? 'Tắt nhạc Giáng Sinh' : 'Bật nhạc Giáng Sinh');
  }
  function musicOn() {
    wantMusic = true;
    vol.v = 0; setVol();
    const p = audio.play();
    markButton(true);
    gsap.to(vol, { v: 0.8, duration: 2.5, ease: 'power1.out', onUpdate: setVol, overwrite: true });
    p?.catch(() => { wantMusic = false; markButton(false); });
  }
  function musicOff() {
    wantMusic = false;
    markButton(false);
    gsap.to(vol, { v: 0, duration: 0.6, onUpdate: setVol, overwrite: true, onComplete: () => audio.pause() });
  }
  if (audio && musicBtn) {
    musicBtn.addEventListener('click', () => (wantMusic && !audio.paused ? musicOff() : musicOn()));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) audio.pause();
      else if (wantMusic) audio.play().catch(() => {});
    });
  }

  /* ---------- greeting card ---------- */
  const greeting = $('.greeting');
  function setupGreeting() {
    if (!greeting || STILL) return;
    let seen = false;
    try { seen = sessionStorage.getItem('alma-xmas-2027') === '1'; } catch (e) {}
    if (seen) return;
    greeting.hidden = false;
    document.documentElement.classList.add('greeting-open');
    if (snow) snow.style.zIndex = 90;               // snow falls over the card too
    const card = $('.g-card', greeting);
    gsap.from(card, { autoAlpha: 0, y: 40, scale: 0.94, duration: 1, ease: 'power3.out', delay: 0.15 });
    gsap.from($$('.g-card > *', greeting), { autoAlpha: 0, y: 18, stagger: 0.1, duration: 0.8, ease: 'power3.out', delay: 0.35 });
    $('.g-open', greeting).focus({ preventScroll: true });

    const close = withMusic => {
      try { sessionStorage.setItem('alma-xmas-2027', '1'); } catch (e) {}
      if (withMusic) musicOn();
      gsap.timeline({
        onComplete: () => {
          greeting.hidden = true;
          document.documentElement.classList.remove('greeting-open');
          if (snow) snow.style.zIndex = '';
          // restart the 15s clip from the top now that the visitor is looking at it
          if (typeof clip !== 'undefined' && clip && typeof seek === 'function') seek(0, true);
        },
      })
        .to(card, { scale: 1.06, autoAlpha: 0, duration: 0.6, ease: 'power2.in' })
        .to(greeting, { autoAlpha: 0, duration: 0.5 }, '-=0.2');
    };
    $('.g-open', greeting).addEventListener('click', () => close(true));
    $('.g-skip', greeting).addEventListener('click', () => close(false));
    greeting.addEventListener('keydown', e => { if (e.key === 'Escape') close(false); });
  }

  setupSection();
  setupGreeting();
})();
