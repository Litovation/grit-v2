import * as THREE from 'three';
import { createPipeline } from '../js/core/pipeline.js';
import { createJapan } from '../js/scenes/japan.js';
import { createFuji } from '../js/scenes/fuji.js';
import { createFlight } from '../js/scenes/flight.js';
import { clamp } from '../js/core/util.js';
import { BRAND, gritLogoSVG, NIAT_SHIELD_SVG, GRIT_WORDMARK_SVG } from '../js/brand.js';

// GRIT intro film. Everything is a pure function of t (seconds), so frames can be captured one by one.
export const DURATION = 41;
const W = 1920, H = 1080;

// ---- timeline (seconds) ----
const T = {
  win: [4.35, 5.7],          // airplane window opens from the red sun onto the sky
  japan: [4.35, 16.9],       // scene 1 progress 0..1
  sunT: [16.9, 18.1],        // red sun transition to Fuji
  fuji: [16.9, 25.8],
  wipeT: [25.8, 26.7],       // arrow wipe to the flight
  flight: [25.8, 34.6],
  toCream: [34.2, 35.0],
  end: [34.8, 41],
};

// ---- easing ----
const E = {
  out3: (t) => 1 - (1 - t) ** 3,
  in3: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  expo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  expoIn: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
};
const seg = (t, a, b, e = E.out3) => e(clamp((t - a) / (b - a)));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---- DOM setup ----
const shield = (cls = '') => NIAT_SHIELD_SVG.replaceAll('rgb(0, 0, 0)', 'currentColor').replace('<svg', `<svg class="${cls}"`);
const word = () => GRIT_WORDMARK_SVG.replaceAll('rgb(0, 0, 0)', 'currentColor');
const lockup = (el) => { el.innerHTML = `<span class="shield">${shield()}</span><span class="slash">/</span><span class="word">${word()}</span>`; };
lockup($('#lockup'));
lockup($('#end-lockup'));
$('#presents-shield').innerHTML = shield();
$('#logo').insertAdjacentHTML('afterbegin', gritLogoSVG(BRAND.cream));
$('#end-logo').innerHTML = gritLogoSVG(BRAND.red);

// ---- WebGL ----
const canvas = $('#gl');
const pipe = createPipeline({ canvas, preserve: true, trail: false, dpr: 1 });
pipe.setSize(W, H);
pipe.finalMat.uniforms.uGrain.value = 0.055;
pipe.finalMat.uniforms.uAberr.value = 0.55;
const japan = createJapan(), fuji = createFuji(), flight = createFlight();
[japan, fuji, flight].forEach((s) => s.resize(W, H));
const zeroWash = new THREE.Vector4(0, 0, 0, 0);

// city labels over the map
const labelLayer = $('#labels');
const LAB = { Tokyo: [0, 0], 'Mt Fuji': [0, 34], Nagoya: [1, -30], Osaka: [1, 10], Fukuoka: [1, 0], Sapporo: [0, 0] };
const labels = japan.hud.map((c, i) => {
  const el = document.createElement('div');
  const [left, dy] = LAB[c.name] || [0, 0];
  c.left = left; c.dy = dy;
  el.className = 'lab' + (c.name === 'Tokyo' ? ' main' : '') + (left ? ' left' : '');
  el.innerHTML = `<span class="tick"></span><span>${c.name}</span>${c.jp ? `<span class="jp">${c.jp}</span>` : ''}`;
  labelLayer.appendChild(el);
  return { el, c, i };
});
const v3 = new THREE.Vector3();

// ---- animation helpers ----
function lines(root, tIn, tOut, stagger = 0.09, dur = 0.95) {
  $$('.ln', root).forEach((ln, i) => {
    const a = seg(tNow, tIn + i * stagger, tIn + i * stagger + dur, E.expo);
    const b = tOut == null ? 0 : seg(tNow, tOut + i * stagger * 0.5, tOut + i * stagger * 0.5 + 0.55, E.in3);
    ln.style.transform = `translateY(${((1 - a) * 160 - b * 120).toFixed(2)}%)`;
  });
}
function show(el, tIn, tOut, { dIn = 0.7, dOut = 0.45, dy = 24 } = {}) {
  const a = seg(tNow, tIn, tIn + dIn, E.expo), b = tOut == null ? 0 : seg(tNow, tOut, tOut + dOut, E.in3);
  el.style.opacity = (a * (1 - b)).toFixed(3);
  el.style.transform = `translateY(${((1 - a) * dy - b * dy * 0.6).toFixed(2)}px)`;
  return a * (1 - b);
}
function cards(els, tIn, tOut, stagger = 0.18) {
  els.forEach((el, i) => {
    const a = seg(tNow, tIn + i * stagger, tIn + i * stagger + 0.8, E.expo);
    const b = seg(tNow, tOut + i * 0.06, tOut + i * 0.06 + 0.45, E.in3);
    el.style.opacity = (Math.min(1, a * 1.6) * (1 - b)).toFixed(3);
    el.style.transform = `translateY(${((1 - a) * 80 + b * 40).toFixed(1)}px) rotate(${((1 - a) * -3).toFixed(2)}deg)`;
  });
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// rounded-rect path (airplane window)
function rrect(cx, cy, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  const x = cx - w / 2, y = cy - h / 2;
  return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
}

let tNow = 0;
const prog = (t, [a, b]) => clamp((t - a) / (b - a));

function renderFrame(t) {
  tNow = t;

  // ---------- WebGL scenes ----------
  const pj = prog(t, T.japan), pf = prog(t, T.fuji), pl = prog(t, T.flight);
  let frame;
  const ps = prog(t, T.sunT), pw = prog(t, T.wipeT);
  if (t < T.sunT[0]) {
    japan.setProgress(pj); japan.update(t);
    frame = { a: japan, p: 0, vignette: japan.vignette, wash: japan.state.wash };
  } else if (t < T.sunT[1]) {
    japan.setProgress(pj); japan.update(t); fuji.setProgress(pf); fuji.update(t);
    frame = { a: japan, b: fuji, p: E.inOut(ps), kind: 0, vignette: THREE.MathUtils.lerp(japan.vignette, fuji.vignette, ps), wash: zeroWash };
  } else if (t < T.wipeT[0]) {
    fuji.setProgress(pf); fuji.update(t);
    frame = { a: fuji, p: 0, vignette: fuji.vignette, wash: zeroWash };
  } else if (t < T.wipeT[1]) {
    fuji.setProgress(pf); fuji.update(t); flight.setProgress(pl); flight.update(t);
    frame = { a: fuji, b: flight, p: E.inOut(pw), kind: 1, vignette: THREE.MathUtils.lerp(fuji.vignette, flight.vignette, pw), wash: zeroWash };
  } else {
    flight.setProgress(pl); flight.update(t);
    frame = { a: flight, p: 0, vignette: flight.vignette, wash: zeroWash };
  }
  frame.time = t;
  frame.fade = seg(t, T.toCream[0], T.toCream[1], E.inOut);
  frame.fadeCol = BRAND.cream;
  const sceneVisible = t > T.win[0] - 0.05 && t < T.end[0] + 0.4;
  if (sceneVisible) pipe.render(frame);

  // ---------- intro: NIAT presents → red sun → GRIT logo ----------
  const intro = $('#intro');
  intro.style.display = t < T.win[0] ? '' : 'none';
  if (t < T.win[0]) {
    show($('#presents'), 0.25, 1.45, { dIn: 0.9, dOut: 0.4, dy: 14 });
    const sunIn = seg(t, 1.45, 2.5, E.expo);
    const sunOut = seg(t, 3.75, T.win[0], E.expoIn);
    $('#sun').style.transform = `scale(${(sunIn * (1 + 0.04 * (t - 1.45)) + sunOut * 4.2).toFixed(4)})`;
    // logo: diagonal wipe in along the arrow angle with a yellow sweep
    const lp = seg(t, 1.85, 2.75, E.inOut);
    const logo = $('#logo');
    const x = -30 + lp * 160; // percent
    logo.querySelector('svg').style.clipPath = `polygon(0 0, ${x + 12}% 0, ${x}% 100%, 0 100%)`;
    const sw = logo.querySelector('.sweep');
    sw.style.left = `${x + 4}%`;
    sw.style.opacity = lp > 0 && lp < 1 ? '1' : '0';
    const lo = seg(t, 3.65, 4.25, E.expoIn);
    logo.style.transform = `scale(${(1.06 - 0.06 * seg(t, 1.85, 3.6) + lo * 0.5).toFixed(4)})`;
    logo.style.opacity = (1 - lo).toFixed(3);
    lines($('#intro-year'), 2.35, 3.55);
    lines($('#intro-sub'), 2.6, 3.6, 0.14);
  }

  // ---------- airplane window iris ----------
  const win = $('#win');
  const wp = prog(t, T.win);
  win.style.display = t >= T.win[0] && wp < 1 ? '' : 'none';
  if (win.style.display === '') {
    const e = E.expo(wp) * 0.6 + E.inOut(wp) * 0.4;
    const w = 40 + e * 3000, h = w * 1.32, r = w * 0.44;
    $('#win-fill').setAttribute('d', `M-10,-10H1930V1090H-10Z ${rrect(960, 540, w, h, r)}`);
    $('#win-rim').setAttribute('d', rrect(960, 540, w + 10, h + 10, r + 5));
    $('#win-rim').setAttribute('stroke-width', (6 + e * 40).toFixed(1));
    $('#win-fill').setAttribute('fill', BRAND.red);
  }

  // ---------- frame ----------
  const fr = $('#frame');
  const frameA = seg(t, 5.2, 6.0) * (1 - seg(t, 33.9, 34.4));
  fr.style.opacity = frameA.toFixed(3);
  const light = t > T.wipeT[0] + (T.wipeT[1] - T.wipeT[0]) * 0.55;
  fr.style.color = light ? BRAND.dark : BRAND.cream;
  $('#frame-chip').className = light ? 'g-chip' : 'g-chip ghost';
  const chs = [prog(t, [T.japan[0], T.sunT[0]]), prog(t, [T.sunT[0], T.wipeT[0]]), prog(t, [T.wipeT[0], T.toCream[0]])];
  const active = t < T.sunT[0] ? 0 : t < T.wipeT[0] ? 1 : 2;
  $$('#frame .ch').forEach((el, i) => {
    el.classList.toggle('on', i === active);
    el.querySelector('i').style.width = `${(chs[i] * 100).toFixed(2)}%`;
  });
  let tele = '';
  if (active === 0) {
    const ft = Math.max(0, 38000 * (1 - seg(pj, 0.02, 0.98, E.inOut)));
    tele = `ALT ${fmt(ft)} FT<br>35.68° N · 139.69° E`;
  } else if (active === 1) tele = `ELEV ${fmt(fuji.state.altitude)} M<br>35.36° N · 138.73° E`;
  else tele = `SEATS ${fmt(Math.round(flight.state.form * 150))} / 150<br>DEPARTURE · JUNE 2027`;
  $('#tele').innerHTML = tele;

  // ---------- Japan copy ----------
  const bn = $('#b-next');
  bn.style.opacity = t > 5.3 && t < 9.3 ? '1' : '0';
  lines(bn, 5.75, 8.55, 0.12);
  bn.querySelector('.g-chip').style.opacity = (seg(t, 5.45, 6.0) * (1 - seg(t, 8.4, 8.8))).toFixed(3);

  show($('#b-info'), 10.9, 13.9, { dy: 60 });
  $('#b-info').style.transform += ` rotate(${((1 - seg(t, 10.9, 11.7, E.expo)) * 2.5).toFixed(2)}deg)`;

  const bs = $('#b-seats');
  bs.style.opacity = t > 13.9 && t < 17.2 ? '1' : '0';
  lines(bs, 14.05, 16.55, 0.14);

  // city labels
  const labOn = t > 10.6 && t < 17.0;
  labels.forEach(({ el, c, i }) => {
    if (!labOn) { el.style.opacity = '0'; return; }
    v3.copy(c.world).project(japan.camera);
    const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
    const a = seg(t, 10.8 + i * 0.16, 11.4 + i * 0.16) * (1 - seg(t, 16.3, 16.8)) * (v3.z < 1 ? 1 : 0);
    const edge = clamp(Math.min(x - 60, W - 60 - x, y - 120, H - 150 - y) / 120);
    el.style.opacity = (a * edge).toFixed(3);
    el.style.transform = `translate(${c.left ? `calc(${x.toFixed(1)}px - 100%)` : `${x.toFixed(1)}px`}, ${(y - 9 + c.dy).toFixed(1)}px)`;
  });

  // ---------- 根性 on the red sun ----------
  const bk = $('#b-konjo');
  bk.style.opacity = t > 16.9 && t < 18.9 ? '1' : '0';
  lines(bk, 17.05, 18.25, 0.16, 0.8);

  // ---------- Fuji ----------
  const bc = $('#b-climb');
  bc.style.opacity = t > 18.2 && t < 22 ? '1' : '0';
  lines(bc, 18.4, 21.3, 0.12);
  bc.querySelector('.g-chip').style.opacity = (seg(t, 18.3, 18.8) * (1 - seg(t, 21.3, 21.6))).toFixed(3);
  show($('#b-alt'), 18.5, 25.55, { dy: 30 });
  $('#alt-v').textContent = fmt(fuji.state.altitude);
  $('#alt-m').style.width = `${(fuji.state.altitude / 3776 * 100).toFixed(2)}%`;
  cards($$('#b-stats .g-card'), 21.7, 25.45, 0.32);

  // ---------- Flight ----------
  const bb = $('#b-board');
  show(bb, 26.8, 33.7, { dy: 30 });
  lines(bb, 27.6, 33.6);
  $('#seat-v').textContent = fmt(Math.round(flight.state.form * 150));
  show($('#b-freeze'), 30.2, 33.7, { dy: -20 });
  cards($$('#b-gates .g-card'), 29.7, 33.6, 0.28);

  // ---------- end card ----------
  const end = $('#end');
  end.style.opacity = seg(t, T.end[0], T.end[0] + 0.2).toFixed(3);
  end.style.display = t >= T.end[0] ? '' : 'none';
  if (t >= T.end[0]) {
    const lp = seg(t, 35.0, 35.9, E.inOut);
    const x = -30 + lp * 160;
    const svg = $('#end-logo svg');
    svg.style.clipPath = `polygon(0 0, ${x + 12}% 0, ${x}% 100%, 0 100%)`;
    $('#end-logo').style.transform = `scale(${(1.08 - 0.08 * seg(t, 35, 37.5)).toFixed(4)})`;
    lines($('#end-line'), 35.7, null, 0.16);
    show($('#end-foot'), 36.6, null, { dy: 20 });
  }
}

window.FILM = { duration: DURATION, fps: 30, width: W, height: H };
window.renderFrame = (t) => { renderFrame(t); return pipe.renderer.getContext().finish?.() ?? true; };

// preview mode: play in real time, ?t=12 to hold a frame, scaled to fit the window
const qs = new URLSearchParams(location.search);
if (!qs.has('capture')) {
  const fit = () => { const s = Math.min(innerWidth / W, innerHeight / H); $('#stage').style.transform = `scale(${s})`; document.body.style.width = `${W * s}px`; document.body.style.height = `${H * s}px`; };
  document.body.classList.add('fit'); fit(); addEventListener('resize', fit);
  const hold = qs.has('t') ? parseFloat(qs.get('t')) : null;
  const t0 = performance.now();
  const loop = () => { renderFrame(hold ?? ((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(loop); };
  document.fonts.ready.then(loop);
}
window.FILM_READY = document.fonts.ready.then(() => true);
