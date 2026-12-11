import * as THREE from 'three';
import { createPipeline } from './core/pipeline.js';
import { createJapan } from './scenes/japan.js';
import { createFuji } from './scenes/fuji.js';
import { createFlight } from './scenes/flight.js';
import { clamp } from './core/util.js';
import { BRAND } from './brand.js';

// The shared story: three scenes and the two transitions between them, on one timeline in
// "story seconds". The film plays it in real time; the site scrubs it with the scroll.
export const T = {
  win: [4.35, 5.7],      // airplane window opens from the red sun onto the sky
  japan: [4.35, 16.9],   // descent over Japan
  sunT: [16.9, 18.1],    // red sun transition
  fuji: [16.9, 25.8],    // the climb
  wipeT: [25.8, 26.7],   // GRIT arrow wipe
  flight: [25.8, 34.6],  // 150 seats
  toCream: [34.2, 35.0],
  end: [34.8, 41],
};

export const ease = {
  out3: (t) => 1 - (1 - t) ** 3,
  in3: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  expo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  expoIn: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
};
export const seg = (t, a, b, e = ease.out3) => e(clamp((t - a) / (b - a)));
export const prog = (t, [a, b]) => clamp((t - a) / (b - a));

export function createStory({ canvas, preserve = false, trail = true, dpr }) {
  const pipe = createPipeline({ canvas, preserve, trail, dpr });
  const japan = createJapan(), fuji = createFuji(), flight = createFlight();
  const scenes = [japan, fuji, flight];
  const zeroWash = new THREE.Vector4(0, 0, 0, 0);

  function resize(w, h) {
    pipe.setSize(w, h);
    scenes.forEach((s) => s.resize(w, h));
  }

  // t: story time (drives progress). clock: wall time (drives drift, twinkle, embers).
  function frameAt(t, clock = t) {
    const pj = prog(t, T.japan), pf = prog(t, T.fuji), pl = prog(t, T.flight);
    const ps = prog(t, T.sunT), pw = prog(t, T.wipeT);
    const lerp = THREE.MathUtils.lerp;
    let f;
    if (t < T.sunT[0]) {
      japan.setProgress(pj); japan.update(clock);
      f = { a: japan, p: 0, vignette: japan.vignette, wash: japan.state.wash, active: 0 };
    } else if (t < T.sunT[1]) {
      japan.setProgress(pj); japan.update(clock); fuji.setProgress(pf); fuji.update(clock);
      f = { a: japan, b: fuji, p: ease.inOut(ps), kind: 0, vignette: lerp(japan.vignette, fuji.vignette, ps), wash: zeroWash, active: 1 };
    } else if (t < T.wipeT[0]) {
      fuji.setProgress(pf); fuji.update(clock);
      f = { a: fuji, p: 0, vignette: fuji.vignette, wash: zeroWash, active: 1 };
    } else if (t < T.wipeT[1]) {
      fuji.setProgress(pf); fuji.update(clock); flight.setProgress(pl); flight.update(clock);
      f = { a: fuji, b: flight, p: ease.inOut(pw), kind: 1, vignette: lerp(fuji.vignette, flight.vignette, pw), wash: zeroWash, active: 2 };
    } else {
      flight.setProgress(pl); flight.update(clock);
      f = { a: flight, p: 0, vignette: flight.vignette, wash: zeroWash, active: 2 };
    }
    f.time = clock;
    f.fade = seg(t, T.toCream[0], T.toCream[1], ease.inOut);
    f.fadeCol = BRAND.cream;
    // the flight scene is bright: overlays switch to dark ink once the wipe has passed its middle
    f.light = t > T.wipeT[0] + (T.wipeT[1] - T.wipeT[0]) * 0.55;
    return f;
  }

  function render(t, clock = t) {
    const f = frameAt(t, clock);
    pipe.render(f);
    return f;
  }

  return { pipe, japan, fuji, flight, scenes, resize, frameAt, render };
}
