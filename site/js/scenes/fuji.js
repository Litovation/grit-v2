import * as THREE from 'three';
import { NOISE } from '../core/glsl.js';
import { CameraRig, col, rng, smooth, clamp } from '../core/util.js';
import { BRAND } from '../brand.js';

// Scene 2: "The climb". A topographic Mt Fuji at dawn with a flat red sun behind it.
// Contour lines below the climber's altitude light up, so progress reads as height gained.
export const FUJI_H = 10; // world units for 3,776 m

function makeNoise(seed) {
  const R = rng(seed);
  const P = new Uint8Array(512);
  const p = [...Array(256).keys()].sort(() => R() - 0.5);
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const h = (x, y) => P[(P[x & 255] + y) & 511] / 255;
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, oct = 5) => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * n(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; } return s; };
}

export function fujiHeight(x, z, noise) {
  const r = Math.hypot(x, z);
  const Rb = 30;
  const t = Math.max(0, 1 - r / Rb);
  let h = FUJI_H * Math.pow(t, 1.85);
  // flatten the summit and cut the crater
  const top = FUJI_H * Math.pow(1 - 1.5 / Rb, 1.85);
  if (h > top) h = top + (h - top) * 0.15;
  h -= 0.55 * Math.exp(-Math.pow(r / 0.9, 2));
  // erosion gullies running down the flanks
  const a = Math.atan2(z, x);
  const gully = noise(a * 7 + 20, r * 0.35, 3) - 0.5;
  h += gully * 0.9 * smooth(1.6, 7, r) * t;
  // foothills and ranges around the base
  const hills = noise(x * 0.06 + 3, z * 0.06 + 7, 5);
  h += Math.pow(hills, 2.2) * 6.5 * smooth(Rb * 0.45, Rb * 1.4, r);
  h += (noise(x * 0.4, z * 0.4, 3) - 0.5) * 0.25;
  return h;
}

export function createFuji() {
  const R = rng(23);
  const noise = makeNoise(5);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 3000);
  const C = { dark: col(BRAND.dark), cream: col(BRAND.cream), red: col(BRAND.red), yellow: col(BRAND.yellow), purple: col(BRAND.purple), blue: col(BRAND.blue) };
  const time = { value: 0 };
  const sunPos = new THREE.Vector3(0, 13, -260);
  const sunDir = sunPos.clone().normalize();

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: { value: sunDir }, uTop: { value: C.dark }, uRed: { value: C.red }, uYellow: { value: C.yellow }, uPurple: { value: C.purple }, uDawn: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun, uTop, uRed, uYellow, uPurple; uniform float uDawn; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float h = d.y; float s = max(dot(d, uSun), 0.);
        vec3 hor = mix(uRed * .6, uYellow * .95, pow(s, 6.) * .8 + .1);
        vec3 mid = mix(uPurple * .35, uRed * .35, .35);
        vec3 c = mix(hor, mid, smoothstep(-.02, .14, h));
        c = mix(c, uTop * .6, smoothstep(.1, .55, h));
        c *= mix(.75, 1.15, uDawn);
        c += uYellow * pow(s, 18.) * .25 * (.6 + .4 * uDawn);
        c = mix(c, uTop * .5, smoothstep(0., -.1, h));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);

  // ---------- the sun: a flat brand-red disc ----------
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uRed: { value: C.red }, uYellow: { value: C.yellow } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uRed, uYellow; varying vec2 vUv; void main(){ float r = length(vUv-.5)*2.; float disc = smoothstep(.5, .49, r); float halo = smoothstep(1., .5, r) * .35; vec3 c = uRed * 1.1 * disc + mix(uRed, uYellow, .4) * halo * (1.-disc); gl_FragColor = vec4(c, max(disc, halo)); }`,
  }));
  sun.position.copy(sunPos);
  sun.renderOrder = -5;
  scene.add(sun);

  // ---------- terrain ----------
  const SIZE = 150, SEG = 300;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, fujiHeight(x, z, noise));
  }
  geo.computeVertexNormals();
  const terrU = {
    uTime: time, uAlt: { value: 0 }, uSun: { value: sunDir },
    uDark: { value: C.dark }, uCream: { value: C.cream }, uRed: { value: C.red }, uYellow: { value: C.yellow }, uPurple: { value: C.purple },
    uFog: { value: C.red.clone().multiplyScalar(0.35).lerp(C.purple, 0.3) },
  };
  const terrain = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: terrU, extensions: { derivatives: true },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAlt; uniform vec3 uSun, uDark, uCream, uRed, uYellow, uPurple, uFog;
      varying vec3 vW; varying vec3 vN;
      ${NOISE}
      float iso(float v, float w){ float f = abs(fract(v) - .5); float fw = fwidth(v) * 1.2; return smoothstep(.5 - w - fw, .5 - w + fw, f); }
      void main(){
        vec3 n = normalize(vN);
        float h = vW.y;
        float rim = pow(clamp(1. - abs(dot(n, normalize(cameraPosition - vW))), 0., 1.), 3.);
        float lam = clamp(dot(n, normalize(vec3(uSun.x, .35, uSun.z))) * .5 + .5, 0., 1.);
        vec3 base = uDark * (.55 + .5 * lam) + uRed * .06 * lam;
        // snow cap with broken edge
        float snowLine = 7.2 + (fbm(vW.xz * .35) - .5) * 1.6 - n.y * .6;
        float snow = smoothstep(snowLine, snowLine + .25, h) * smoothstep(.35, .7, n.y);
        base = mix(base, mix(uCream * .55, uCream * .9, lam), snow);
        // topographic contours
        float c1 = iso(h / .32, .018);
        float c5 = iso(h / 1.6, .03);
        float climbed = smoothstep(uAlt + .05, uAlt - .05, h);
        vec3 lineCol = mix(uCream * .45, mix(uYellow, uRed, .35) * 1.6, climbed);
        vec3 c = base + lineCol * (c1 * .35 + c5 * .7) * (1. - snow * .6);
        // the climber's altitude band
        float bh = (h - uAlt) * 9.; c += uRed * 1.8 * exp(-bh * bh) * (1. - smoothstep(0., 30., length(vW.xz)));
        c += mix(uRed, uYellow, .5) * rim * .25;
        float dist = length(vW - cameraPosition);
        c = mix(c, uFog, smoothstep(25., 140., dist) * .85);
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  scene.add(terrain);

  // ---------- low mist sheets ----------
  const mistU = { uTime: time, uCol: { value: C.cream.clone().lerp(C.red, 0.25) } };
  [1.2, 2.4, 3.8].forEach((y, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...mistU, uK: { value: i } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `uniform float uTime, uK; uniform vec3 uCol; varying vec3 vW; ${NOISE}
        void main(){ float n = fbm(vW.xz * .06 + vec2(uTime * .02 + uK * 3., uK)); float a = smoothstep(.45, .8, n) * .22 * smoothstep(200., 40., length(vW.xz)); gl_FragColor = vec4(uCol, a); }`,
    }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.renderOrder = 3 + i;
    scene.add(m);
  });

  // ---------- rising embers ("grit") ----------
  const EN = 900;
  const ep = new Float32Array(EN * 3), er = new Float32Array(EN);
  for (let i = 0; i < EN; i++) { ep[i * 3] = (R() - 0.5) * 60; ep[i * 3 + 1] = R() * 16; ep[i * 3 + 2] = (R() - 0.5) * 60; er[i] = R(); }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  eg.setAttribute('aR', new THREE.BufferAttribute(er, 1));
  const embersU = { uTime: time, uScale: { value: 600 }, uRed: { value: C.red }, uYellow: { value: C.yellow } };
  const embers = new THREE.Points(eg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: embersU,
    vertexShader: /* glsl */ `attribute float aR; uniform float uTime, uScale; varying float vA, vR;
      void main(){ vec3 p = position; p.y = mod(p.y + uTime * (.25 + aR * .5), 16.); p.x += sin(uTime * .4 + aR * 30.) * .6;
        vec4 mv = modelViewMatrix * vec4(p, 1.); vA = smoothstep(0., 2., p.y) * smoothstep(16., 12., p.y); vR = aR;
        gl_PointSize = (.03 + aR * .05) * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uRed, uYellow; varying float vA, vR; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = smoothstep(1., 0., r); gl_FragColor = vec4(mix(uRed, uYellow, vR) * 1.6 * a * vA, 1.); }`,
  }));
  scene.add(embers);

  // ---------- camera path: from the plain, up the flank, over the rim to face the sun ----------
  const rig = new CameraRig([
    { t: 0.0, pos: [0, 1.6, 52], tgt: [0, 6.5, 0] },
    { t: 0.22, pos: [-9, 2.8, 32], tgt: [0, 7, 0] },
    { t: 0.45, pos: [-8.5, 5.2, 17], tgt: [0, 8.5, 0] },
    { t: 0.68, pos: [-4.8, 7.8, 8.5], tgt: [0, 9.6, 0] },
    { t: 0.86, pos: [-1.6, 10.6, 3.4], tgt: [0, 10, -8] },
    { t: 1.0, pos: [0, 12.2, 1.2], tgt: [0, 9.4, -40] },
  ]);

  const state = { p: 0, altitude: 0, wash: new THREE.Vector4(0, 0, 0, 0) };
  function setProgress(pr) {
    state.p = pr;
    rig.apply(camera, pr);
    // the climber's altitude: follows camera height, but never runs ahead of the mountain
    terrU.uAlt.value = smooth(0.05, 0.92, pr) * FUJI_H * 0.96 - 0.2;
    state.altitude = Math.round(smooth(0.05, 0.92, pr) * 3776);
    sky.material.uniforms.uDawn.value = smooth(0.2, 1, pr);
  }
  function update(t) {
    time.value = t;
    sky.position.copy(camera.position);
    sun.lookAt(camera.position);
  }
  function resize(w, h) {
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 55 : 38;
    camera.updateProjectionMatrix();
    embersU.uScale.value = h * 0.9;
  }
  return { name: 'fuji', scene, camera, setProgress, update, resize, state, vignette: 0.6 };
}
