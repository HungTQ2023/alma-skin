/* =========================================================
   ALMA SKIN – Clip 15s + scroll page, built with GSAP 3.15
   - Clip: one master gsap.timeline (labels per scene), seekable frame-exact
   - Text: SplitText · ornament: DrawSVGPlugin
   - Page: ScrollTrigger (batch, scrub, pin + containerAnimation), gsap.matchMedia
   ========================================================= */
gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin);

const DURATION = 15;
const STARTS = [0, 3, 5.5, 8, 10.5, 13];
const CHAPTER_NAMES = ['Mở đầu', 'Chăm sóc da', 'Công nghệ cao', 'Tiêm thẩm mỹ', 'Bác sĩ', 'Đặt lịch'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => gsap.utils.toArray(sel, root);

const params = new URLSearchParams(location.search);
const RENDER = params.has('render');           // frame-by-frame MP4 export
const FRAME = params.get('t');                 // ?t=7 → open paused at 7s
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (RENDER) document.documentElement.classList.add('render');

const player = $('#player');
const stage = $('#stage');
const scenes = $$('.scene', stage);
const playBtn = $('#play');
const bigPlay = $('.big-play', stage);
const loopBtn = $('#loop');
const fullBtn = $('#full');
const timeLabel = $('#time');
const chaptersEl = $('#chapters');

let clip;              // master timeline
let looping = true;
let started = false;   // first play restarts from 0 (the page opens on a poster frame)
let chapters = [];
let has3D = false;     // three.js gold monogram ready (see src/logo3d.js)
const logo3d = window.AlmaLogo3D;

/* =========================================================
   GOLD / MINT DUST – a pure function of clip time, so seeking
   and the MP4 export always show the same particles
   ========================================================= */
const dust = (() => {
  const canvas = $('.dust', stage);
  const ctx = canvas.getContext('2d');
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = Array.from({ length: 70 }, () => ({
    x: rand(), y: rand(), r: 0.6 + rand() * 2.2,
    vy: 0.03 + rand() * 0.07, vx: -0.012 + rand() * 0.024,
    a: 0.25 + rand() * 0.6, ph: rand() * Math.PI * 2, mint: rand() < 0.3,
  }));
  const wrapY = gsap.utils.wrap(-0.05, 1.05);
  const wrapX = gsap.utils.wrap(0, 1);
  let w = 0, h = 0, last = 0;
  const dpr = Math.min(2, devicePixelRatio || 1);

  function draw(t) {
    last = t;
    ctx.clearRect(0, 0, w, h);
    const count = w < 500 ? 35 : 70;
    const k = Math.max(0.6, w / 1180);
    for (let i = 0; i < count; i++) {
      const p = parts[i];
      const x = wrapX(p.x + p.vx * t) * w;
      const y = wrapY(p.y - p.vy * t) * h;
      const alpha = p.a * (0.55 + 0.45 * Math.sin(p.ph + t * 3));
      const rad = p.r * 4 * k;
      const [c1, c2] = p.mint ? ['221,238,204', '0,149,161'] : ['255,236,170', '212,175,55'];
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${c1},${alpha})`);
      g.addColorStop(0.4, `rgba(${c2},${alpha * 0.5})`);
      g.addColorStop(1, `rgba(${c2},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
  }
  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(last);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return { draw };
})();

/* =========================================================
   CLIP TIMELINE
   ========================================================= */
// words inside <em> keep the gold gradient after splitting
function markGold(root, words) {
  words.forEach(w => { if (w.closest('em')) w.classList.add('gold-text'); });
  root.querySelectorAll('em').forEach(em => em.classList.add('is-split'));
}

const wordsIn = { autoAlpha: 0, yPercent: 80, rotationX: -70, transformPerspective: 600, transformOrigin: '50% 100%', stagger: 0.08 };

function addTransition(tl, scene, fx, at) {
  const ease = 'power2.inOut';
  const sweepX = $('.sweep-x', stage);
  const sweepY = $('.sweep-y', stage);
  const ring = $('.iris-ring', stage);

  if (fx === 'iris') {
    tl.fromTo(scene, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)', duration: 1.1, ease }, at)
      .set(ring, { autoAlpha: 1 }, at)
      .fromTo(ring, { scale: 0 }, { scale: 1, duration: 1.1, ease, immediateRender: false }, at)
      .to(ring, { autoAlpha: 0, duration: 0.35, ease: 'none' }, at + 0.8);
  } else if (fx === 'wipe' || fx === 'wipe-r') {
    const ltr = fx === 'wipe';
    tl.fromTo(scene,
        { clipPath: ltr ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease }, at)
      .set(sweepX, { autoAlpha: 1 }, at)
      .fromTo(sweepX, { xPercent: ltr ? -100 : 0 }, { xPercent: ltr ? 0 : -100, duration: 0.9, ease, immediateRender: false }, at)
      .set(sweepX, { autoAlpha: 0 }, at + 0.9);
  } else if (fx === 'rise') {
    tl.fromTo(scene, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease }, at)
      .set(sweepY, { autoAlpha: 1 }, at)
      .fromTo(sweepY, { yPercent: 0 }, { yPercent: -100, duration: 1, ease, immediateRender: false }, at)
      .set(sweepY, { autoAlpha: 0 }, at + 1);
  }
}

function serviceScene(dir) {
  return (tl, scene, at) => {
    const q = s => scene.querySelectorAll(s);
    tl.from(q('.num'), { autoAlpha: 0, yPercent: 40, scale: 1.3, duration: 1 }, at + 0.4)
      .from(q('.kicker'), { autoAlpha: 0, x: 30 * dir }, at + 0.55)
      .from(q('.title .word'), wordsIn, at + 0.65)
      .from(q('.rule'), { scaleX: 0, duration: 0.8 }, at + 0.95);
    // a scene has either a bullet list or chips
    const items = q('.items li');
    const chips = q('.chips li');
    if (items.length) tl.from(items, { autoAlpha: 0, x: -30, stagger: 0.13, duration: 0.7 }, at + 1.1);
    if (chips.length) tl.from(chips, { autoAlpha: 0, scale: 0.6, y: 20, stagger: 0.1, duration: 0.6, ease: 'back.out(2)' }, at + 1.05);
  };
}

const SCENE_BUILDERS = {
  's-intro': (tl, scene, at) => {
    const q = s => scene.querySelectorAll(s);
    tl.fromTo(q('.ring-a'), { drawSVG: '0%' }, { drawSVG: '100%', duration: 2.2, ease: 'power2.inOut' }, at + 0.2)
      .from(q('.ring-b, .gems'), { autoAlpha: 0, duration: 1 }, at + 0.3)
      .fromTo(q('.ornament'), { rotation: -30 }, { rotation: 15, duration: 3.6, ease: 'none' }, at)
      // the 3D A spins on its own axis; the 2D fallback rotates in the plane
      .from(q('.monogram'), { autoAlpha: 0, scale: 0.3, rotation: has3D ? 0 : -120, duration: 1, ease: 'back.out(1.6)' }, at + 0.35)
      .from(q('.kicker'), { autoAlpha: 0, y: 20 }, at + 0.7)
      .from(q('.brand-title .char'), { autoAlpha: 0, yPercent: 60, rotationX: -90, transformPerspective: 500, filter: 'blur(8px)', stagger: 0.07, duration: 0.8 }, at + 0.85)
      .from(q('.script .word'), { autoAlpha: 0, y: 16, filter: 'blur(6px)', stagger: 0.06, duration: 0.7 }, at + 1.5);
  },
  's-care': serviceScene(-1),
  's-tech': serviceScene(1),
  's-inject': serviceScene(-1),
  's-stats': (tl, scene, at) => {
    const q = s => scene.querySelectorAll(s);
    tl.from(q('.kicker'), { autoAlpha: 0, y: 20 }, at + 0.5)
      .from(q('.title .word'), wordsIn, at + 0.6)
      .from(q('.stats > div'), { autoAlpha: 0, y: 40, stagger: 0.18 }, at + 0.9);
    q('.stats b').forEach((b, n) => {
      const target = Number(b.dataset.count);
      const pad = Number(b.dataset.pad || 0);
      const prefix = b.dataset.prefix || '';
      const counter = { v: 0 };
      tl.to(counter, {
        v: target, duration: 1.2, ease: 'power2.out',
        onUpdate: () => { b.textContent = prefix + String(Math.round(counter.v)).padStart(pad, '0'); },
      }, at + 1 + n * 0.18);
    });
  },
  's-cta': (tl, scene, at) => {
    const q = s => scene.querySelectorAll(s);
    tl.from(q('.script .word'), { autoAlpha: 0, y: 16, filter: 'blur(6px)', stagger: 0.05, duration: 0.7 }, at + 0.35)
      .from(q('.title .word'), wordsIn, at + 0.6)
      .from(q('.hotline'), { autoAlpha: 0, y: 20 }, at + 0.95)
      .from(q('.address'), { autoAlpha: 0, y: 20 }, at + 1.1);
  },
};

function buildClip() {
  // split text once fonts are ready (SplitText measures glyphs)
  $$('.title', stage).forEach(el => {
    if (el.classList.contains('brand-title')) {
      SplitText.create(el, { type: 'chars', charsClass: 'char' });
    } else {
      const split = SplitText.create(el, { type: 'words', wordsClass: 'word' });
      markGold(el, split.words);
    }
  });
  $$('.script', stage).forEach(el => SplitText.create(el, { type: 'words', wordsClass: 'word' }));

  const tl = gsap.timeline({
    paused: true,
    repeat: looping ? -1 : 0,
    defaults: { duration: 0.9, ease: 'power3.out' },
    onUpdate: onClipUpdate,
    onComplete: () => { tl.pause(); updateButtons(); },
  });

  // ambient: gold shine travelling across all gold text inside the stage
  tl.fromTo(stage, { '--shine': '0%' }, { '--shine': '-500%', duration: DURATION, ease: 'none' }, 0);

  scenes.forEach((scene, i) => {
    const at = STARTS[i];
    const end = STARTS[i + 1] ?? DURATION;
    tl.addLabel(`scene${i}`, at);

    if (i === 0) gsap.set(scene, { visibility: 'visible' });
    else tl.set(scene, { visibility: 'visible' }, at);
    if (i >= 2) tl.set(scenes[i - 2], { visibility: 'hidden' }, at); // fully covered by now

    addTransition(tl, scene, scene.dataset.fx, at);

    // slow Ken Burns on the photo, running through the next transition
    tl.fromTo($('.photo', scene),
      { scale: 1.16, xPercent: scene.dataset.fx === 'wipe-r' ? -2 : 2 },
      { scale: 1.03, xPercent: 0, duration: Math.min(DURATION, end + 1) - at, ease: 'none' }, at);

    SCENE_BUILDERS[scene.classList[1]](tl, scene, at);

    // text leaves just before the next scene sweeps in
    if (i < scenes.length - 1) {
      tl.to($('.copy', scene), { autoAlpha: 0, y: -24, duration: 0.45, ease: 'power2.in' }, end - 0.2);
    }
  });

  tl.set({}, {}, DURATION); // lock the timeline length to exactly 15s
  return tl;
}

/* =========================================================
   PLAYER UI
   ========================================================= */
function buildChapters() {
  chapters = scenes.map((_, i) => {
    const end = STARTS[i + 1] ?? DURATION;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter';
    btn.style.setProperty('--len', end - STARTS[i]);
    btn.setAttribute('aria-label', `Chương ${i + 1}: ${CHAPTER_NAMES[i]}`);
    btn.innerHTML = `<i></i><span>${CHAPTER_NAMES[i]}</span>`;
    btn.addEventListener('click', e => { e.stopPropagation(); seek(STARTS[i] + 0.001, true); });
    chaptersEl.append(btn);
    return btn;
  });
}

const isPlaying = () => clip && !clip.paused() && clip.progress() < 1;

function onClipUpdate() {
  const t = clip.time();
  dust.draw(t);
  if (has3D) logo3d.render(t);
  chapters.forEach((btn, i) => {
    const end = STARTS[i + 1] ?? DURATION;
    const f = gsap.utils.clamp(0, 1, (t - STARTS[i]) / (end - STARTS[i]));
    btn.firstChild.style.transform = `scaleX(${f})`;
    btn.classList.toggle('cur', t >= STARTS[i] && t < end);
  });
  timeLabel.textContent = `00:${String(Math.min(DURATION, Math.floor(t))).padStart(2, '0')} / 00:${DURATION}`;
}

function updateButtons() {
  const ended = !looping && clip.progress() === 1;
  const playing = isPlaying();
  playBtn.textContent = playing ? '❚❚' : ended ? '↻' : '▶';
  playBtn.setAttribute('aria-label', playing ? 'Tạm dừng' : ended ? 'Phát lại' : 'Phát clip');
  bigPlay.textContent = ended ? '↻' : '▶';
  player.classList.toggle('playing', playing);
}

function play() {
  if (!started || clip.progress() === 1) clip.restart();
  else clip.play();
  started = true;
  updateButtons();
}
function pause() { clip.pause(); updateButtons(); }
function seek(t, keepPlaying) {
  started = true;
  clip.time(gsap.utils.clamp(0, DURATION, t), false); // false → run callbacks (counters, dust, UI)
  if (keepPlaying) clip.play();
  updateButtons();
}

function setupControls() {
  playBtn.addEventListener('click', () => (isPlaying() ? pause() : play()));
  bigPlay.addEventListener('click', e => { e.stopPropagation(); play(); });
  stage.addEventListener('click', () => (isPlaying() ? pause() : play()));
  loopBtn.addEventListener('click', () => {
    looping = !looping;
    clip.repeat(looping ? -1 : 0);
    loopBtn.setAttribute('aria-pressed', String(looping));
  });
  fullBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.requestFullscreen?.();
  });
  document.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, button, a')) return;
    const r = stage.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    if (e.code === 'Space' || e.key === 'k') { e.preventDefault(); isPlaying() ? pause() : play(); }
    else if (e.key === 'ArrowRight') seek(clip.time() + 1, isPlaying());
    else if (e.key === 'ArrowLeft') seek(clip.time() - 1, isPlaying());
    else if (e.key === 'f') fullBtn.click();
  });

  // pause when the clip scrolls out of view, resume when it comes back
  let autoPaused = false;
  ScrollTrigger.create({
    trigger: stage, start: 'top 75%', end: 'bottom 25%',
    onToggle: self => {
      if (!self.isActive && isPlaying()) { pause(); autoPaused = true; }
      else if (self.isActive && autoPaused) { autoPaused = false; clip.play(); updateButtons(); }
    },
  });
}

/* =========================================================
   HOVER DEPTH – the element tilts toward the pointer, its layers slide
   by different amounts (a "peel apart" parallax) and a glare follows.
   Driven through CSS variables plus the independent `rotate` and
   `translate` properties, so GSAP's own transform tweens stay untouched.
   Returns a cleanup function (used by gsap.matchMedia on revert).
   ========================================================= */
function depthHover(root, { tilt = 0, layers = {}, onMove } = {}) {
  if (!root) return () => {};
  root.classList.add('depth');
  const glare = document.createElement('i');
  glare.className = 'glare';
  glare.setAttribute('aria-hidden', 'true');
  root.append(glare);

  const layered = [];
  Object.entries(layers).forEach(([sel, depth]) => {
    root.querySelectorAll(sel).forEach(el => {
      el.dataset.depth = '';
      el.style.setProperty('--d', depth);
      layered.push(el);
    });
  });

  const st = { mx: 0, my: 0, h: 0 };
  const apply = () => {
    root.style.setProperty('--mx', st.mx.toFixed(4));
    root.style.setProperty('--my', st.my.toFixed(4));
    root.style.setProperty('--h', st.h.toFixed(3));
    const mag = Math.hypot(st.mx, st.my);
    // one axis-angle rotation = tilt toward the pointer (perspective comes from the parent)
    root.style.rotate = tilt && mag > 1e-3 ? `${-st.my} ${st.mx} 0 ${(tilt * Math.min(1, mag)).toFixed(3)}deg` : '';
    onMove?.(st.mx, st.my);
  };
  const quick = key => gsap.quickTo(st, key, { duration: 0.7, ease: 'power3', onUpdate: apply });
  const mx = quick('mx'), my = quick('my'), h = quick('h');

  const move = e => {
    const r = root.getBoundingClientRect();
    mx(gsap.utils.clamp(-1, 1, ((e.clientX - r.left) / r.width) * 2 - 1));
    my(gsap.utils.clamp(-1, 1, ((e.clientY - r.top) / r.height) * 2 - 1));
    h(1);
  };
  const leave = () => { mx(0); my(0); h(0); };
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerleave', leave);

  return () => {
    root.removeEventListener('pointermove', move);
    root.removeEventListener('pointerleave', leave);
    gsap.killTweensOf(st);
    glare.remove();
    root.classList.remove('depth');
    ['--mx', '--my', '--h', 'rotate'].forEach(p => root.style.removeProperty(p));
    layered.forEach(el => { delete el.dataset.depth; el.style.removeProperty('--d'); });
    if (root === stage && has3D) logo3d.point(0, 0);
  };
}

/* =========================================================
   SCROLL PAGE (ScrollTrigger), created top-to-bottom
   ========================================================= */
function setupScroll() {
  const mm = gsap.matchMedia();
  mm.add({
    motion: '(prefers-reduced-motion: no-preference)',
    hover: '(hover: hover)',
  }, ctx => {
    const { motion, hover } = ctx.conditions;
    const cleanups = [];

    /* global: progress bar, nav background */
    gsap.to('.scroll-progress span', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
    ScrollTrigger.create({ start: 40, end: 'max', toggleClass: { targets: '.nav', className: 'solid' } });

    const navLink = id => {
      const link = $(`.nav nav a[href="${id}"]`);
      ScrollTrigger.create({ trigger: id, start: 'top 45%', end: 'bottom 45%', onToggle: self => link.classList.toggle('active', self.isActive) });
    };
    const headings = scope => $$('[data-split-words]', $(scope)).forEach(h => {
      const split = SplitText.create(h, { type: 'words', wordsClass: 'word' });
      markGold(h, split.words);
      gsap.from(split.words, { ...wordsIn, stagger: 0.07, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: h, start: 'top 85%', toggleActions: 'play none none reverse' } });
    });
    const reveal = scope => {
      const els = $$('[data-reveal]', $(scope));
      if (!els.length) return;
      gsap.set(els, { autoAlpha: 0, y: 50 });
      ScrollTrigger.batch(els, {
        start: 'top 88%', once: true,
        onEnter: batch => gsap.to(batch, { autoAlpha: 1, y: 0, stagger: 0.12, duration: 1, ease: 'power3.out', overwrite: true }),
      });
    };
    const parallax = (target, trigger, amount) => gsap.fromTo(target, { yPercent: -amount }, {
      yPercent: amount, ease: 'none', scrollTrigger: { trigger, start: 'top bottom', end: 'bottom top', scrub: true } });

    /* hero */
    if (motion) {
      gsap.from(['.hero-head .eyebrow', '.hero-head h1', '.controls'], { autoAlpha: 0, y: 30, stagger: 0.15, duration: 1, ease: 'power3.out', delay: 0.1 });
      gsap.fromTo('.scroll-cue i', { scaleY: 0 }, { scaleY: 1, transformOrigin: 'top', duration: 1, ease: 'sine.inOut', repeat: -1, yoyo: true });
      gsap.to('.player', { scale: 0.94, yPercent: -4, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    }

    /* about */
    navLink('#about');
    if (motion) { headings('#about'); reveal('#about'); parallax('.parallax', '.about-img', 8); }

    /* services */
    navLink('#services');
    if (motion) { headings('#services'); reveal('#services'); }

    /* treatments: pin + fake horizontal scroll (ease "none" is required) */
    const track = $('.hscroll-track');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const htl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '.hscroll', pin: true, start: 'top top', end: () => '+=' + dist(), scrub: motion ? 1 : true, invalidateOnRefresh: true },
    });
    htl.to(track, { x: () => -dist() }, 0).to('.hbar span', { scaleX: 1 }, 0);
    if (motion) {
      $$('.panel').forEach((panel, i) => {
        const content = panel.querySelectorAll('.num, h3, p');
        const st = i === 0
          ? { trigger: panel, start: 'top 80%', toggleActions: 'play none none reverse' }
          : { trigger: panel, containerAnimation: htl, start: 'left 75%', toggleActions: 'play none none reverse' };
        gsap.from(content, { autoAlpha: 0, y: 40, stagger: 0.12, duration: 0.8, ease: 'power3.out', scrollTrigger: st });
        gsap.fromTo($('.panel-bg', panel), { xPercent: -5 }, { xPercent: 5, ease: 'none',
          scrollTrigger: { trigger: panel, containerAnimation: htl, start: 'left right', end: 'right left', scrub: true } });
      });
    }

    /* marquee: endless loop that speeds up with scroll velocity */
    const loop = gsap.to('.marquee-track', { xPercent: -50, ease: 'none', duration: 30, repeat: -1, paused: !motion });
    if (motion) {
      let settle;
      ScrollTrigger.create({
        trigger: '.marquee', start: 'top bottom', end: 'bottom top',
        onToggle: self => (self.isActive ? loop.play() : loop.pause()),
        onUpdate: self => {
          settle?.kill();
          loop.timeScale(1 + Math.min(5, Math.abs(self.getVelocity()) / 300));
          settle = gsap.to(loop, { timeScale: 1, duration: 1.2, ease: 'power2.out' });
        },
      });
    }

    /* process: line draws with scroll, steps light up as it passes */
    navLink('#process');
    if (motion) { headings('#process'); reveal('#process'); }
    const steps = $$('.step');
    gsap.to('.steps-line span', {
      scaleX: 1, ease: 'none',
      scrollTrigger: {
        trigger: '.steps', start: 'top 70%', end: 'bottom 55%', scrub: motion ? 0.5 : true,
        onUpdate: self => steps.forEach((s, i) => s.classList.toggle('lit', self.progress >= i / (steps.length - 1) - 0.02)),
      },
    });
    if (motion) {
      gsap.from(steps, { autoAlpha: 0, y: 50, stagger: 0.18, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: '.steps', start: 'top 80%', toggleActions: 'play none none reverse' } });
    }

    /* doctors */
    navLink('#doctors');
    if (motion) {
      headings('#doctors'); reveal('#doctors');
      const docs = $$('.doc');
      gsap.set(docs, { autoAlpha: 0, y: 60, rotationX: -20, transformPerspective: 800 });
      ScrollTrigger.batch(docs, {
        start: 'top 88%', once: true,
        onEnter: batch => gsap.to(batch, { autoAlpha: 1, y: 0, rotationX: 0, stagger: 0.1, duration: 0.9, ease: 'power3.out', overwrite: true }),
      });
      gsap.from('.doc.lead .seal', { scale: 0.4, rotation: -90, duration: 1.2, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.doc.lead', start: 'top 80%' } });
    }

    /* contact */
    navLink('#contact');
    if (motion) {
      reveal('#contact');
      parallax('.contact-bg', '.contact', 10);
      gsap.from('.contact .crest', { rotation: -180, scale: 0.3, duration: 1.2, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.contact-box', start: 'top 80%' } });
    }

    /* hover: 3D tilt + layers peeling apart at different depths + glare */
    if (motion && hover) {
      cleanups.push(depthHover(stage, {
        tilt: 5,
        layers: { '.photo': -16, '.ornament': 10, '.copy': 20, '.copy .title, .copy .stats': 10, '.copy .num': -8, '.dust': 30 },
        onMove: (mx, my) => has3D && logo3d.point(mx, my),
      }));
      $$('.card').forEach(card => cleanups.push(depthHover(card, {
        tilt: 11, layers: { '.card-img': -14, '.card-body': 16, '.card-body h3': 8, '.num': -6 },
      })));
      $$('.panel').forEach(panel => cleanups.push(depthHover(panel, {
        layers: { '.panel-bg': -22, '.num': 8, 'h3': 18, 'p': 26 },
      })));
      $$('.doc').forEach(doc => cleanups.push(depthHover(doc, {
        tilt: 9, layers: { '.seal': 22, 'small': 8, 'b': 14, 'p': 10 },
      })));
      cleanups.push(depthHover($('.contact-box'), { tilt: 4, layers: { '.crest': 24 } }));
    }

    return () => cleanups.forEach(fn => fn());
  });
}

/* =========================================================
   INIT – wait for fonts (SplitText) and the first photo
   ========================================================= */
const timeout = ms => new Promise(r => setTimeout(r, ms));
const firstPhoto = (() => {
  // computed style resolves var(--img), also when the photo is an inlined data: URI
  const m = getComputedStyle($('.photo', scenes[0])).backgroundImage.match(/url\("?([^")]+)"?\)/);
  if (m) m[0] = m[1];
  const img = new Image();
  if (m) img.src = m[0];
  return img.decode().catch(() => {});
})();

const monogram = $('.s-intro .monogram', stage);
const logoReady = logo3d
  ? logo3d.init(monogram).then(ok => {
      has3D = ok;
      monogram.classList.toggle('has-3d', ok);
    })
  : Promise.resolve();

Promise.all([
  Promise.race([document.fonts.ready, timeout(2500)]),
  Promise.race([logoReady, timeout(4000)]),
]).then(() => {
  clip = buildClip();
  buildChapters();

  if (RENDER) {
    player.classList.add('still');
    window.__renderFrame = t => { clip.time(t, false); dust.draw(t); if (has3D) logo3d.render(t); };
    clip.time(0, false);
    return;
  }

  setupControls();
  setupScroll();

  if (FRAME !== null) {
    player.classList.add('still');
    seek(Number(FRAME) || 0, false);
  } else {
    clip.time(2.8, false);        // poster frame until playback starts
    updateButtons();
    if (!reduceMotion) {
      Promise.race([firstPhoto, timeout(2500)]).then(() => {
        const r = stage.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) play();
      });
    }
  }
  ScrollTrigger.refresh();
});
