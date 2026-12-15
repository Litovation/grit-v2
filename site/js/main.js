import * as THREE from 'three';
import { createStory, T, seg, prog, ease } from './story.js';
import { BRAND, gritLogoSVG, NIAT_SHIELD_SVG, GRIT_WORDMARK_SVG } from './brand.js';
import { clamp } from './core/util.js';

const { gsap } = window;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------- brand marks ----------------
const shield = () => NIAT_SHIELD_SVG.replaceAll('rgb(0, 0, 0)', 'currentColor');
const word = () => GRIT_WORDMARK_SVG.replaceAll('rgb(0, 0, 0)', 'currentColor');
const lockup = (el) => { el.innerHTML = `<span class="shield">${shield()}</span><span class="slash">/</span><span class="word">${word()}</span>`; };
['#nav-lockup', '#foot-lockup', '#ld-lockup'].forEach((s) => lockup($(s)));
$('#ld-logo').insertAdjacentHTML('afterbegin', gritLogoSVG(BRAND.cream));
$('#fin-logo').innerHTML = gritLogoSVG(BRAND.red);

// Hall of Fame (from grit.niatindia.com)
const HOF = ['Team Webaura', 'Rockerz', 'Versa', 'Edicot', 'Gutha Sonika Chowdary · GSoC 2026', 'Vedant Sachin Malode · LFX', 'Aashita Hingankar', 'Chaurasiya Yuvraj Aashish', 'Dadi Lalithendra', 'Harshawardhan Lokare', 'Katika Ganesh', 'Mohan Prasath P', 'Team SlothBrains · ICPC'];
const mqItems = ['✈ GRIT 2026–27 · Hall of Fame', '28 tickets won so far', ...HOF];
$('#mq').innerHTML = [...mqItems, ...mqItems].map((n) => `<span><i></i>${n}</span>`).join('');

// seats already claimed out of 150 (the figure on the current site; connect to the finale tickets feed before launch)
const SEATS_CLAIMED = 28;
$$('[data-claimed]').forEach((n) => { n.textContent = SEATS_CLAIMED; });
$$('[data-open]').forEach((n) => { n.textContent = 150 - SEATS_CLAIMED; });

// leaderboard freeze countdown (days)
const freezeAt = new Date('2027-02-28T23:59:59+05:30');
const days = Math.max(0, Math.ceil((freezeAt - Date.now()) / 864e5));
$('#cd').textContent = days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'}`;

// ---------------- WebGL story ----------------
const canvas = $('#gl');
const story = createStory({ canvas, dpr: Math.min(window.devicePixelRatio || 1, 1.5) });
const { pipe, japan, fuji, flight } = story;
let W = innerWidth, H = innerHeight;
story.resize(W, H);
addEventListener('resize', () => { W = innerWidth; H = innerHeight; story.resize(W, H); });
addEventListener('pointermove', (e) => pipe.onPointer(e.clientX / W, 1 - e.clientY / H), { passive: true });

// city labels
const LAB = { Tokyo: [0, 0], 'Mt Fuji': [0, 26], Nagoya: [1, -22], Osaka: [1, 8], Fukuoka: [1, 0], Sapporo: [0, 0] };
const labels = japan.hud.map((c, i) => {
  const el = document.createElement('div');
  const [left, dy] = LAB[c.name] || [0, 0];
  el.className = 'lab' + (c.name === 'Tokyo' ? ' main' : '') + (left ? ' left' : '');
  el.innerHTML = `<span class="tick"></span><span>${c.name}</span>${c.jp ? `<span class="jp">${c.jp}</span>` : ''}`;
  $('#labels').appendChild(el);
  return { el, c, i, left, dy };
});
const v3 = new THREE.Vector3();

// overlays: each is on while story time is inside its window
const overlays = $$('.ov').map((el) => { const [a, b] = el.dataset.t.split(',').map(Number); return { el, a, b }; });
const chs = $$('#rail .ch');

// ---------------- scroll → story time ----------------
const T0 = 4.6, T1 = 35.0;
const storyEl = $('#story'), finale = $('#finale');
function targetT() {
  const r = storyEl.getBoundingClientRect();
  const p = clamp(-r.top / Math.max(1, r.height - H));
  return T0 + p * (T1 - T0);
}

let lenis = null;
let tCur = T.win[0], loading = true;
let last = performance.now();

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const clock = now / 1000;
  if (!loading) tCur += (targetT() - tCur) * (1 - Math.exp(-dt * (reduced ? 30 : 5.5)));
  const t = tCur;

  // skip WebGL once the cream finale covers the screen
  const covered = finale.getBoundingClientRect().top <= 0;
  let f;
  if (!covered) f = story.render(t, clock);
  else f = story.frameAt(t, clock);

  document.body.classList.toggle('light', (!!f.light && t < T1 - 0.3) || finale.getBoundingClientRect().top < 70);
  if (!loading) overlays.forEach((o) => o.el.classList.toggle('on', t >= o.a && t < o.b));

  // labels
  const labOn = t > 10.6 && t < 16.9;
  labels.forEach(({ el, c, i, left, dy }) => {
    if (!labOn || loading) { el.style.opacity = '0'; return; }
    v3.copy(c.world).project(japan.camera);
    const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
    const a = seg(t, 10.8 + i * 0.16, 11.4 + i * 0.16) * (1 - seg(t, 16.3, 16.8)) * (v3.z < 1 ? 1 : 0);
    const edge = clamp(Math.min(x - 40, W - 40 - x, y - 90, H - 110 - y) / 90);
    el.style.opacity = (a * edge).toFixed(3);
    el.style.transform = `translate(${left ? `calc(${x.toFixed(1)}px - 100%)` : `${x.toFixed(1)}px`}, ${(y - 7 + dy).toFixed(1)}px)`;
  });

  // counters
  $('#alt-v').textContent = fmt(fuji.state.altitude);
  $('#alt-m').style.width = `${(fuji.state.altitude / 3776 * 100).toFixed(2)}%`;
  $('#seat-v').textContent = fmt(Math.round(flight.state.form * 150));

  // rail + telemetry
  const cp = [prog(t, [T0, T.sunT[0]]), prog(t, [T.sunT[0], T.wipeT[0]]), prog(t, [T.wipeT[0], T.toCream[0]])];
  chs.forEach((el, i) => { el.classList.toggle('on', i === f.active); el.querySelector('i').style.width = `${(cp[i] * 100).toFixed(1)}%`; });
  let tele;
  if (f.active === 0) tele = `ALT ${fmt(Math.max(0, 38000 * (1 - seg(prog(t, T.japan), 0.02, 0.98, ease.inOut))))} FT<br>35.68° N · 139.69° E`;
  else if (f.active === 1) tele = `ELEV ${fmt(fuji.state.altitude)} M<br>35.36° N · 138.73° E`;
  else tele = `SEATS ${fmt(Math.round(flight.state.form * 150))} / 150<br>DEPARTURE · JUNE 2027`;
  $('#tele').innerHTML = tele;
  $('#rail').style.opacity = loading ? '0' : String(1 - seg(t, 34.0, 34.6));
}

// ---------------- loader: text, then the logo on the red sun, then the window opens ----------------
history.scrollRestoration = 'manual';
scrollTo(0, 0);

function rrect(cx, cy, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  const x = cx - w / 2, y = cy - h / 2;
  return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
}
function iris(p) {
  const e = ease.expo(p) * 0.6 + ease.inOut(p) * 0.4;
  const big = Math.hypot(W, H) * 1.6;
  const w = 30 + e * big, h = w * 1.32, r = w * 0.44;
  $('#iris').setAttribute('viewBox', `0 0 ${W} ${H}`);
  $('#iris-fill').setAttribute('d', `M-10,-10H${W + 10}V${H + 10}H-10Z ${rrect(W / 2, H / 2, w, h, r)}`);
  $('#iris-rim').setAttribute('d', rrect(W / 2, H / 2, w + 8, h + 8, r + 4));
  $('#iris-rim').setAttribute('stroke-width', (5 + e * 36).toFixed(1));
}

function finishLoading() {
  loading = false;
  $('#loader').style.display = 'none';
  $('#iris').style.display = 'none';
  document.body.classList.remove('is-loading');
  lenis?.start();
}

function buildLoader() {
  const tl = gsap.timeline({ onComplete: finishLoading });
  const lines = $$('.ld-lines .ln');
  const svg = $('#ld-logo svg'), sweep = $('#ld-logo .sweep');
  const wipe = { x: -30 };
  const setWipe = () => {
    svg.style.clipPath = `polygon(0 0, ${wipe.x + 12}% 0, ${wipe.x}% 100%, 0 100%)`;
    sweep.style.left = `${wipe.x + 2}%`;
  };
  tl.fromTo(lines, { y: 0, yPercent: 160 }, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: 0.62 }, 0.15)
    .to(lines.slice(0, 2), { opacity: 0.35, duration: 0.4, stagger: 0.62 }, 0.8)
    .to('#ld-pct', { textContent: 100, duration: 2.4, snap: { textContent: 1 }, ease: 'power1.inOut' }, 0)
    .to(lines, { yPercent: -120, duration: 0.55, ease: 'power3.in', stagger: 0.05 }, 2.55)
    .to('.ld-meta', { opacity: 0, duration: 0.4 }, 2.6)
    .to('#ld-sun', { scale: 1, duration: 1.1, ease: 'expo.out' }, 3.05)
    .set(sweep, { opacity: 1 }, 3.25)
    .to(wipe, { x: 130, duration: 0.9, ease: 'power3.inOut', onUpdate: setWipe }, 3.25)
    .set(sweep, { opacity: 0 }, 4.15)
    .fromTo('#ld-logo', { scale: 1.06 }, { scale: 1, duration: 2, ease: 'power2.out' }, 3.25)
    .fromTo('.ld-sub .ln', { y: 0, yPercent: 160 }, { yPercent: 0, duration: 0.9, ease: 'expo.out' }, 3.8)
    .to(['#ld-logo', '.ld-sub'], { opacity: 0, scale: 1.3, duration: 0.5, ease: 'power3.in' }, 4.9)
    .to('#ld-sun', { scale: 5.5, duration: 0.6, ease: 'expo.in' }, 4.85)
    .add(() => { $('#loader').style.display = 'none'; $('#iris').style.display = 'block'; iris(0); }, 5.45)
    .to({ p: 0 }, { p: 1, duration: 1.4, ease: 'none', onUpdate() { iris(this.targets()[0].p); } }, 5.45)
    .to({ v: 0 }, { v: 1, duration: 1.4, ease: 'power2.out', onUpdate() { tCur = T.win[0] + (T0 - T.win[0]) * this.targets()[0].v; } }, 5.45)
    .add(() => overlays.find((o) => o.el.id === 'o-hero').el.classList.add('on'), 5.9);
  $('#ld-skip').addEventListener('click', () => tl.progress(1));
  return tl;
}

async function boot() {
  if (window.Lenis && !reduced) {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
    lenis.stop();
  }
  // phone menu
  const nav = $('#nav'), menu = $('#menu');
  const setMenu = (o) => { nav.classList.toggle('open', o); menu.setAttribute('aria-expanded', String(o)); menu.textContent = o ? 'Close' : 'Menu'; };
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  $$('#nav-links a').forEach((a) => a.addEventListener('click', () => setMenu(false)));

  // in-page links (nav, buttons) glide to their section
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(el, { offset: -100, duration: 1.6 });
    else el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }));
  const tick = (time) => { lenis?.raf(time * 1000); frame(performance.now()); };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  // warm up: compile every scene's shaders before the reveal so nothing hitches mid-scroll
  await document.fonts.ready;
  for (const s of story.scenes) pipe.renderer.compile(s.scene, s.camera);
  const tl = buildLoader();
  if (reduced) tl.progress(1);
}
boot();
