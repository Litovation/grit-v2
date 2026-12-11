import * as THREE from 'three';
import { FULLSCREEN_VERT } from './glsl.js';
import { col } from './util.js';
import { BRAND } from '../brand.js';

// Render pipeline: each scene renders into its own target, a transition shader blends two
// scenes, and a final pass adds the pointer trail distortion, chromatic aberration, a cloud
// wash, gamma, a brand-dark vignette and film grain.
export function createPipeline({ canvas, preserve = false, trail = true, dpr = Math.min(window.devicePixelRatio || 1, 1.5) }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: preserve, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass does gamma itself
  renderer.autoClear = true;

  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rtA = new THREE.WebGLRenderTarget(4, 4, rtOpts);
  const rtB = new THREE.WebGLRenderTarget(4, 4, rtOpts);
  const rtMix = new THREE.WebGLRenderTarget(4, 4, { ...rtOpts, depthBuffer: false });

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(quadGeo);
  const quadScene = new THREE.Scene();
  quad.frustumCulled = false;
  quadScene.add(quad);

  const brand = { dark: col(BRAND.dark), red: col(BRAND.red), yellow: col(BRAND.yellow), cream: col(BRAND.cream) };

  // ---- transitions ----
  const transitionMat = new THREE.ShaderMaterial({
    uniforms: {
      tFrom: { value: null }, tTo: { value: null }, uP: { value: 0 }, uKind: { value: 0 }, uAspect: { value: 1 },
      uRed: { value: brand.red }, uYellow: { value: brand.yellow }, uDark: { value: brand.dark }, uCream: { value: brand.cream },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tFrom, tTo; uniform float uP, uKind, uAspect; uniform vec3 uRed, uYellow, uDark, uCream;
      varying vec2 vUv;
      void main(){
        vec2 uv = vUv;
        vec3 a = texture2D(tFrom, uv).rgb;
        if (uKind < .5) {
          // 0: the red sun opens. A brand-red disc grows from the centre and carries the next scene inside it.
          vec2 q = (uv - .5) * vec2(max(uAspect, 1.), max(1. / uAspect, 1.));
          float d = length(q);
          float maxR = length(vec2(max(uAspect, 1.), max(1. / uAspect, 1.)) * .5) + .25;
          float p = uP;
          float rSun = maxR * smoothstep(0., .62, p);
          float rIn = maxR * smoothstep(.28, 1., p);
          // zoom the old scene slightly toward the centre as the sun swallows it
          vec3 from = texture2D(tFrom, .5 + (uv - .5) * (1. - .08 * p)).rgb;
          vec3 to = texture2D(tTo, .5 + (uv - .5) * (1.12 - .12 * p)).rgb;
          float aa = .004;
          float inSun = smoothstep(rSun + aa, rSun - aa, d);
          float inNew = smoothstep(rIn + aa, rIn - aa, d);
          vec3 c = mix(from, uRed, inSun);
          c = mix(c, to, inNew);
          // thin yellow edge on the expanding disc
          c = mix(c, uYellow, smoothstep(.006, 0., abs(d - rSun)) * (1. - inNew) * step(.001, p) * step(p, .999));
          gl_FragColor = vec4(c, 1.);
        } else {
          // 1: the GRIT arrow wipe. A tilted edge sweeps up at the logo's arrow angle with a yellow band.
          float ang = -.42;
          vec2 q = uv - .5; q.x *= uAspect;
          vec2 r = vec2(q.x * cos(ang) - q.y * sin(ang), q.x * sin(ang) + q.y * cos(ang));
          float span = .5 * (abs(uAspect * cos(ang)) + abs(sin(ang))) + .3;
          float edge = mix(-span, span, uP);
          float x = r.y + r.x * .0;
          vec3 from = texture2D(tFrom, uv + vec2(0., -.05 * uP)).rgb;
          vec3 to = texture2D(tTo, uv + vec2(0., .05 * (1. - uP))).rgb;
          float band = .07;
          float s = x - edge;
          vec3 c = s > 0. ? from : to;
          c = mix(c, uYellow, step(-band, s) * step(s, 0.) * step(.001, uP) * step(uP, .999));
          c = mix(c, uDark, step(-band - .012, s) * step(s, -band) * step(.001, uP) * step(uP, .999));
          gl_FragColor = vec4(c, 1.);
        }
      }`,
  });

  // ---- pointer trail (decaying velocity splats) ----
  const trailOpts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  let trailRead = new THREE.WebGLRenderTarget(128, 128, trailOpts);
  let trailWrite = new THREE.WebGLRenderTarget(128, 128, trailOpts);
  const trailMat = new THREE.ShaderMaterial({
    uniforms: { tPrev: { value: null }, uPos: { value: new THREE.Vector2(-1, -1) }, uVel: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tPrev; uniform vec2 uPos, uVel; uniform float uAspect; varying vec2 vUv;
      void main(){
        vec2 prev = texture2D(tPrev, vUv - texture2D(tPrev, vUv).xy * .004).xy * .955;
        vec2 d = vUv - uPos; d.x *= uAspect;
        float g = exp(-dot(d, d) / .0028);
        gl_FragColor = vec4(prev + uVel * g, 0., 1.);
      }`,
  });

  // ---- final pass ----
  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null }, tTrail: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.5 },
      uWash: { value: new THREE.Vector4() }, uGrain: { value: 0.09 }, uDark: { value: new THREE.Color(BRAND.dark) }, uAspect: { value: 1 },
      uAberr: { value: 1 }, uFade: { value: 0 }, uFadeCol: { value: new THREE.Color(BRAND.dark) },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene, tTrail; uniform float uTime, uVignette, uGrain, uAspect, uAberr, uFade;
      uniform vec4 uWash; uniform vec3 uDark, uFadeCol; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 vel = texture2D(tTrail, vUv).xy;
        float vl = min(length(vel), 1.);
        vec2 uv = vUv - vel * .035;
        vec2 d = uv - .5;
        float r2 = dot(d, d);
        // chromatic aberration grows toward the edges
        float k = (.006 + vl * .01) * uAberr;
        vec3 c;
        c.r = texture2D(tScene, .5 + d * (1. + k * r2 * 4.)).r;
        c.g = texture2D(tScene, uv).g;
        c.b = texture2D(tScene, .5 + d * (1. - k * r2 * 4.)).b;
        c = mix(c, uWash.rgb, clamp(uWash.a, 0., 1.));
        c = pow(max(c, 0.), vec3(1. / 2.2));
        c += vl * .04;
        vec2 vq = (vUv - .5) * vec2(uAspect, 1.) / max(uAspect, 1.);
        float vig = smoothstep(.95, .25, length(vq) * 1.25);
        c = mix(pow(uDark, vec3(1./2.2)), c, mix(1., vig, uVignette));
        float g = h(vUv * 1000. + fract(uTime) * 100.) - .5;
        c += g * uGrain;
        c = mix(c, pow(uFadeCol, vec3(1./2.2)), uFade);
        gl_FragColor = vec4(c, 1.);
      }`,
  });

  let W = 4, H = 4;
  const pointer = { x: -1, y: -1, px: -1, py: -1, vx: 0, vy: 0, active: false };

  function setSize(w, h) {
    W = w; H = h;
    renderer.setSize(w, h, false);
    const pr = renderer.getPixelRatio();
    [rtA, rtB, rtMix].forEach((rt) => rt.setSize(Math.round(w * pr), Math.round(h * pr)));
    transitionMat.uniforms.uAspect.value = w / h;
    trailMat.uniforms.uAspect.value = w / h;
    finalMat.uniforms.uAspect.value = w / h;
  }

  function blit(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  // start every buffer from zero so no garbage (NaN) can leak into the trail feedback loop
  [trailRead, trailWrite].forEach((rt) => { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); });
  renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1);
  const noTrail = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); noTrail.needsUpdate = true;

  function updateTrail() {
    if (!trail) return;
    const u = trailMat.uniforms;
    u.tPrev.value = trailRead.texture;
    if (pointer.active) {
      u.uPos.value.set(pointer.x, pointer.y);
      u.uVel.value.set(pointer.vx, pointer.vy);
    } else u.uVel.value.set(0, 0);
    pointer.vx *= 0.5; pointer.vy *= 0.5;
    blit(trailMat, trailWrite);
    [trailRead, trailWrite] = [trailWrite, trailRead];
  }

  function renderScene(s, rt) {
    renderer.setRenderTarget(rt);
    renderer.render(s.scene, s.camera);
  }

  // frame: { a, b, p, kind, time, vignette, wash, fade }
  function render(frame) {
    updateTrail();
    let src;
    if (frame.b && frame.p > 0 && frame.p < 1) {
      renderScene(frame.a, rtA);
      renderScene(frame.b, rtB);
      const u = transitionMat.uniforms;
      u.tFrom.value = rtA.texture; u.tTo.value = rtB.texture; u.uP.value = frame.p; u.uKind.value = frame.kind;
      blit(transitionMat, rtMix);
      src = rtMix.texture;
    } else {
      const s = frame.b && frame.p >= 1 ? frame.b : frame.a;
      renderScene(s, rtA);
      src = rtA.texture;
    }
    const f = finalMat.uniforms;
    f.tScene.value = src;
    f.tTrail.value = trail ? trailRead.texture : noTrail;
    f.uTime.value = frame.time;
    f.uVignette.value = frame.vignette;
    f.uWash.value.copy(frame.wash);
    f.uFade.value = frame.fade || 0;
    if (frame.fadeCol) f.uFadeCol.value.set(frame.fadeCol);
    blit(finalMat, null);
  }

  function onPointer(x, y) {
    // x, y in 0..1, y up
    if (pointer.px >= 0) {
      pointer.vx = (x - pointer.px) * 14;
      pointer.vy = (y - pointer.py) * 14;
    }
    pointer.px = x; pointer.py = y; pointer.x = x; pointer.y = y; pointer.active = true;
  }

  return { renderer, setSize, render, onPointer, finalMat, debug: { rtA, trailRead: () => trailRead }, get size() { return { W, H }; } };
}
