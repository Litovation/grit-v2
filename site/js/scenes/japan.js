import * as THREE from 'three';
import { NOISE } from '../core/glsl.js';
import { CameraRig, col, rng, smooth, clamp } from '../core/util.js';
import { DOTS, COAST, project } from '../japan-data.js';
import { createCloudDeck } from './clouds.js';
import { BRAND } from '../brand.js';

// Scene 1: from above the clouds at dusk, down through the deck, onto a night map of Japan.
export const CLOUD_Y = 24;
export const CITIES = [
  { name: 'Tokyo', jp: '東京', lat: 35.68, lon: 139.69, pop: 37, label: true },
  { name: 'Osaka', lat: 34.69, lon: 135.5, pop: 17, label: true },
  { name: 'Nagoya', lat: 35.18, lon: 136.91, pop: 9, label: true },
  { name: 'Fukuoka', lat: 33.59, lon: 130.4, pop: 5.5, label: true },
  { name: 'Sapporo', lat: 43.06, lon: 141.35, pop: 2.6, label: true },
  { name: 'Sendai', lat: 38.27, lon: 140.87, pop: 2.2, label: false },
  { name: 'Hiroshima', lat: 34.39, lon: 132.46, pop: 2, label: false },
  { name: 'Kyoto', lat: 35.01, lon: 135.77, pop: 2.5, label: false },
  { name: 'Yokohama', lat: 35.44, lon: 139.64, pop: 4, label: false },
  { name: 'Kobe', lat: 34.69, lon: 135.2, pop: 3, label: false },
  { name: 'Kitakyushu', lat: 33.88, lon: 130.88, pop: 1.4, label: false },
  { name: 'Niigata', lat: 37.92, lon: 139.04, pop: 1, label: false },
  { name: 'Shizuoka', lat: 34.98, lon: 138.38, pop: 1, label: false },
  { name: 'Okayama', lat: 34.66, lon: 133.92, pop: 1.2, label: false },
  { name: 'Kumamoto', lat: 32.8, lon: 130.71, pop: 1.1, label: false },
  { name: 'Saitama', lat: 35.86, lon: 139.65, pop: 3, label: false },
];

export function createJapan() {
  const R = rng(11);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 3000);
  const sunDir = new THREE.Vector3(0.32, 0.05, -1).normalize();

  const C = {
    dark: col(BRAND.dark), cream: col(BRAND.cream), red: col(BRAND.red), yellow: col(BRAND.yellow),
    purple: col(BRAND.purple), blue: col(BRAND.blue),
  };
  const time = { value: 0 };

  // ---------- sky dome ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1500, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uSun: { value: sunDir }, uTop: { value: C.dark }, uRed: { value: C.red }, uYellow: { value: C.yellow }, uPurple: { value: C.purple }, uTime: time },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uTop, uRed, uYellow, uPurple; uniform float uTime; varying vec3 vD;
        ${NOISE}
        void main(){
          vec3 d = normalize(vD);
          float h = d.y;
          float s = max(dot(d, uSun), 0.);
          vec3 top = uTop * .55;
          vec3 mid = mix(uPurple * .22, uTop, .35);
          vec3 hor = mix(uRed * .55, uYellow * .9, pow(s, 10.));
          hor = mix(mid, hor, pow(s, 1.6) * .85 + .15);
          vec3 c = mix(hor, mid, smoothstep(0., .16, h));
          c = mix(c, top, smoothstep(.12, .6, h));
          // sun disc: flat brand red, like the hinomaru
          float disc = smoothstep(.99935, .9995, s);
          c += uYellow * pow(s, 60.) * .35 + uRed * pow(s, 12.) * .25;
          c = mix(c, uRed, disc);
          // stars
          vec2 g = floor(vec2(atan(d.z, d.x) * 300., h * 300.));
          float st = step(.9965, hash12(g)) * smoothstep(.15, .5, h) * (.6 + .4 * sin(uTime * 2. + hash12(g + 3.) * 40.));
          c += vec3(st) * .6;
          c = mix(c, uTop * .35, smoothstep(0., -.08, h));
          gl_FragColor = vec4(c, 1.);
        }`,
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // ---------- ocean with lat/long grid ----------
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(3000, 3000),
    new THREE.ShaderMaterial({
      uniforms: { uDark: { value: C.dark }, uCream: { value: C.cream }, uRed: { value: C.red }, uReveal: { value: 0 }, uTime: time },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uDark, uCream, uRed; uniform float uReveal, uTime; varying vec3 vW;
        float line(float v, float w){ float f = abs(fract(v) - .5); float fw = fwidth(v); return smoothstep(.5 - w - fw, .5 - w + fw, f); }
        void main(){
          vec2 p = vW.xz;
          float r = length(p - vec2(.5, -1.5));
          vec3 c = uDark * .42;
          float g = max(line(p.x * .5 + .5, .005), line(p.y * .5 + .5, .005));
          float gm = max(line(p.x * .1 + .5, .002), line(p.y * .1 + .5, .002));
          float dist = length(vW - cameraPosition);
          float fade = (1. - smoothstep(8., 90., dist)) * (1. - smoothstep(0., 30., r));
          c += uCream * (g * .05 + gm * .08) * fade * uReveal;
          // scan ring
          float rk = (r - uReveal * 26.) * 1.6; float ring = exp(-min(rk * rk, 30.)) * (1. - uReveal) * step(uReveal, .999) * step(.001, uReveal);
          c += uRed * ring * .35;
          c = mix(c, uDark * .3, smoothstep(60., 400., dist));
          gl_FragColor = vec4(c, 1.);
        }`,
      extensions: { derivatives: true },
    })
  );
  ocean.rotation.x = -Math.PI / 2;
  scene.add(ocean);

  // ---------- land dots ----------
  const N = DOTS.length / 3;
  const tk = project(139.69, 35.68);
  const pos = new Float32Array(N * 3), light = new Float32Array(N), rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = DOTS[i * 3];
    pos[i * 3 + 1] = 0.02;
    pos[i * 3 + 2] = DOTS[i * 3 + 1];
    light[i] = DOTS[i * 3 + 2];
    rnd[i] = R();
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dg.setAttribute('aLight', new THREE.BufferAttribute(light, 1));
  dg.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  const dotsU = {
    uTime: time, uReveal: { value: 0 }, uOrigin: { value: new THREE.Vector2(tk[0], tk[1]) }, uScale: { value: 600 },
    uCream: { value: C.cream }, uYellow: { value: C.yellow }, uRed: { value: C.red }, uBoost: { value: 1 },
  };
  const dots = new THREE.Points(dg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: dotsU,
    vertexShader: /* glsl */ `
      attribute float aLight, aRnd; uniform float uTime, uReveal, uScale; uniform vec2 uOrigin;
      varying float vL, vA, vF;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        float d = length(position.xz - uOrigin);
        float front = uReveal * 26.;
        float vis = smoothstep(front, front - 1.5, d);
        float fk = (d - front) * 1.4; float flash = exp(-fk * fk) * step(uReveal, .999);
        vL = aLight; vF = flash;
        vA = vis * (.55 + .45 * sin(uTime * (1.5 + aRnd * 3.) + aRnd * 60.) * step(.55, aLight));
        float size = (.018 + aLight * .05 + flash * .06);
        gl_PointSize = size * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCream, uYellow, uRed; uniform float uBoost; varying float vL, vA, vF;
      void main(){
        float r = length(gl_PointCoord - .5) * 2.;
        float a = smoothstep(1., .2, r);
        vec3 c = mix(uCream * .22, mix(uYellow, uCream, .45) * 1.3, smoothstep(.15, .9, vL));
        c = mix(c, uRed * 2., vF);
        gl_FragColor = vec4(c * a * (vA + vF) * uBoost, 1.);
      }`,
  }));
  dots.renderOrder = 1;
  scene.add(dots);

  // ---------- coastline ----------
  const cpos = new Float32Array((COAST.length / 2) * 3);
  for (let i = 0, j = 0; i < COAST.length; i += 2, j += 3) { cpos[j] = COAST[i]; cpos[j + 1] = 0.015; cpos[j + 2] = COAST[i + 1]; }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.BufferAttribute(cpos, 3));
  const coastU = { uReveal: dotsU.uReveal, uOrigin: dotsU.uOrigin, uCream: { value: C.cream }, uOpacity: { value: 0.32 } };
  const coast = new THREE.LineSegments(cg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: coastU,
    vertexShader: `uniform float uReveal; uniform vec2 uOrigin; varying float vV; void main(){ float d = length(position.xz - uOrigin); vV = smoothstep(uReveal*26., uReveal*26. - 2., d); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uCream; uniform float uOpacity; varying float vV; void main(){ gl_FragColor = vec4(uCream * uOpacity * vV, 1.); }`,
  }));
  scene.add(coast);

  // ---------- light columns over major cities (data towers) ----------
  const colU = { uGrow: { value: 0 }, uTime: time, uYellow: { value: C.yellow }, uRed: { value: C.red }, uCream: { value: C.cream } };
  const colMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: colU,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uGrow, uTime; uniform vec3 uYellow, uRed, uCream; varying vec2 vUv;
      void main(){
        float x = abs(vUv.x - .5) * 2.;
        float core = smoothstep(1., 0., x);
        float h = vUv.y;
        float a = core * smoothstep(1., .0, h) * (.6 + .4 * core);
        vec3 c = mix(uRed * 1.6, mix(uYellow, uCream, .3) * 1.4, smoothstep(0., .5, h)) ;
        gl_FragColor = vec4(c * a * uGrow, 1.);
      }`,
  });
  const columns = new THREE.Group();
  CITIES.forEach((c) => {
    const [x, z] = project(c.lon, c.lat);
    const h = 0.55 + Math.sqrt(c.pop) * 0.55;
    const w = 0.05 + Math.sqrt(c.pop) * 0.012;
    for (let k = 0; k < 2; k++) {
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(0, h / 2, 0);
      const m = new THREE.Mesh(g, colMat);
      m.position.set(x, 0, z);
      m.rotation.y = k * Math.PI / 2 + 0.4;
      m.scale.y = 1;
      columns.add(m);
    }
  });
  scene.add(columns);

  // ---------- Tokyo marker rings ----------
  const ringU = { uTime: time, uRed: { value: C.red }, uShow: { value: 0 } };
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: ringU,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uShow; uniform vec3 uRed; varying vec2 vUv;
      void main(){
        float r = length(vUv - .5) * 2.;
        float a = 0.;
        for (int i = 0; i < 3; i++) { float rr = fract(uTime * .35 + float(i) / 3.); a += smoothstep(.03, 0., abs(r - rr)) * (1. - rr); }
        a += smoothstep(.06, .03, r);
        a += smoothstep(.012, 0., abs(r - .22)) * .8;
        gl_FragColor = vec4(uRed * 2.2 * a * uShow, 1.);
      }`,
  }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(tk[0], 0.03, tk[1]);
  scene.add(ring);

  // ---------- cloud deck ----------
  const deck = createCloudDeck({
    y: CLOUD_Y, layers: 5, gap: 0.8,
    lit: col('#ffd9b0').lerp(C.yellow, 0.25), shade: col(BRAND.purple).multiplyScalar(0.55).lerp(C.red, 0.18),
    under: C.dark.clone().multiplyScalar(0.8), fogCol: C.red.clone().multiplyScalar(0.45).lerp(C.purple, 0.25), sunDir,
    scale: 0.045, cover: 0.5, fogNear: 30, fogFar: 520,
  });
  scene.add(deck.group);

  // ---------- camera path ----------
  const rig = new CameraRig([
    { t: 0.0, pos: [3.5, 33, 44], tgt: [0, 31.5, -60] },
    { t: 0.18, pos: [3.0, 32, 34], tgt: [1.5, 20, -22] },
    { t: 0.34, pos: [2.2, 28.5, 19], tgt: [1.0, 2, -1] },
    { t: 0.46, pos: [1.6, 23, 14], tgt: [0.6, 0, -1.2] },
    { t: 0.6, pos: [0.8, 21.5, 11.5], tgt: [0.4, 0, -1.6] },
    { t: 0.78, pos: [1.6, 11, 9.5], tgt: [1.0, 0, -0.2] },
    { t: 0.9, pos: [3.4, 4.6, 6.4], tgt: [1.7, 0, 1.1] },
    { t: 1.0, pos: [3.6, 2.3, 4.0], tgt: [1.6, 0.35, 0.95] },
  ]);

  const hud = CITIES.filter((c) => c.label).map((c) => {
    const [x, z] = project(c.lon, c.lat);
    return { ...c, world: new THREE.Vector3(x, 0.05, z) };
  });
  hud.push({ name: 'Mt Fuji', jp: '富士山', lat: 35.36, lon: 138.73, world: new THREE.Vector3(...((p) => [p[0], 0.05, p[1]])(project(138.73, 35.36))) });

  const state = { p: 0, wash: new THREE.Vector4(0, 0, 0, 0) };
  const washCol = col('#f3d6c4');

  function setProgress(p) {
    state.p = p;
    rig.apply(camera, p);
    // reveal the map once below the deck
    dotsU.uReveal.value = smooth(0.44, 0.74, p);
    colU.uGrow.value = smooth(0.8, 0.96, p);
    ringU.uShow.value = smooth(0.82, 0.92, p);
    // cloud whiteout when inside the deck
    const y = camera.position.y;
    const inside = smooth(deck.bottom - 2.2, deck.bottom + 0.2, y) * (1 - smooth(deck.top + 0.4, deck.top + 3.5, y));
    state.wash.set(washCol.r, washCol.g, washCol.b, inside * 0.82);
    const above = y > deck.bottom + 0.3;
    deck.group.children.forEach((m, i, arr) => { m.renderOrder = 2 + (above ? i : arr.length - i); });
    columns.children.forEach((m) => { m.scale.y = 0.001 + colU.uGrow.value; });
  }

  function update(t) {
    time.value = t;
    deck.uniforms.uTime.value = t;
    sky.position.copy(camera.position);
  }

  function resize(w, h) {
    camera.aspect = w / h;
    // portrait screens need a wider view to fit the whole archipelago
    camera.fov = w / h < 1 ? 66 : 40;
    // and the picture sits higher, so the map clears the card at the bottom of the screen
    if (w / h < 1) camera.setViewOffset(w, h, 0, h * 0.14, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    dotsU.uScale.value = h * 0.9;
  }

  return { name: 'japan', scene, camera, setProgress, update, resize, hud, state, vignette: 0.55 };
}
