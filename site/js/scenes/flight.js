import * as THREE from 'three';
import { NOISE } from '../core/glsl.js';
import { CameraRig, col, rng, smooth } from '../core/util.js';
import { createCloudDeck } from './clouds.js';
import { BRAND } from '../brand.js';

// Scene 3: "150 seats". 150 arrows, cut from the arrow in the GRIT logo, scatter as a swarm
// and then lock into one big arrow over a bright cloud sea, aimed at the red sun.
export const SEATS = 150;

export function createFlight() {
  const R = rng(37);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 3000);
  const C = { dark: col(BRAND.dark), cream: col(BRAND.cream), red: col(BRAND.red), yellow: col(BRAND.yellow), purple: col(BRAND.purple), blue: col(BRAND.blue) };
  const time = { value: 0 };
  const sunDir = new THREE.Vector3(0, 0.1, -1).normalize();

  // ---------- bright sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: { value: sunDir }, uCream: { value: C.cream }, uRed: { value: C.red }, uYellow: { value: C.yellow }, uBlue: { value: C.blue } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun, uCream, uRed, uYellow, uBlue; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD); float h = d.y; float s = max(dot(d, uSun), 0.);
        vec3 hor = mix(uCream, uYellow, .35 + pow(s, 4.) * .4);
        vec3 top = mix(uCream * .92, uBlue * .35 + uCream * .55, .35);
        vec3 c = mix(hor, top, smoothstep(0., .5, h));
        float disc = smoothstep(.9975, .998, s);
        c += uYellow * pow(s, 30.) * .25;
        c = mix(c, uRed, disc);
        c = mix(c, uCream * .9, smoothstep(0., -.1, h));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);

  // ---------- cloud sea below ----------
  const deck = createCloudDeck({
    y: -7, layers: 3, gap: 0.6,
    lit: C.cream.clone(), shade: C.purple.clone().lerp(C.cream, 0.55).lerp(C.blue, 0.12),
    under: C.cream.clone(), fogCol: C.cream.clone().lerp(C.yellow, 0.25), sunDir,
    scale: 0.04, cover: 0.42, fogNear: 30, fogFar: 380,
  });
  scene.add(deck.group);

  // ---------- the arrows ----------
  const s = new THREE.Shape();
  s.moveTo(0.62, 0); s.lineTo(-0.42, 0.46); s.lineTo(-0.18, 0); s.lineTo(-0.42, -0.46); s.closePath();
  const ag = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false });
  ag.translate(0, 0, -0.035);
  ag.rotateX(-Math.PI / 2); // lie flat, nose along +X
  ag.rotateY(Math.PI / 2); // nose along -Z (toward the sun)
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const arrows = new THREE.InstancedMesh(ag, mat, SEATS);
  arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  arrows.frustumCulled = false;
  // brand colour usage: dark majority, then red, yellow, purple, blue
  const palette = [[C.dark, 0.40], [C.red, 0.24], [C.yellow, 0.2], [C.purple, 0.1], [C.blue, 0.06]];
  for (let i = 0; i < SEATS; i++) {
    let r = R(), c = palette[0][0];
    for (const [pc, w] of palette) { if (r < w) { c = pc; break; } r -= w; }
    arrows.setColorAt(i, c);
  }
  scene.add(arrows);
  scene.add(new THREE.HemisphereLight(0xfffef7, 0xd8c7e6, 2.2));
  const dl = new THREE.DirectionalLight(0xffffff, 1.4);
  dl.position.set(0.3, 1, 0.4);
  scene.add(dl);

  // formation slots: a filled arrowhead (the GRIT arrow) pointing at the sun, 150 arrows
  const slots = [];
  const tip = new THREE.Vector3(0, 0, -11);
  let row = 0;
  while (slots.length < SEATS) {
    const count = row === 0 ? 1 : 2 + row; // widening rows
    const z = tip.z + row * 1.15;
    const half = row * 0.95;
    for (let k = 0; k < count && slots.length < SEATS; k++) {
      const x = count === 1 ? 0 : -half + (2 * half * k) / (count - 1);
      // hollow out the centre behind the head to echo the arrow notch
      slots.push(new THREE.Vector3(x + (R() - 0.5) * 0.15, Math.sin(x * 0.4) * 0.25 + (R() - 0.5) * 0.2, z + Math.abs(x) * 0.18));
    }
    row++;
  }
  const seeds = Array.from({ length: SEATS }, () => [R() * 100, R() * 100, R() * 100, 0.6 + R() * 0.8]);
  const dummy = new THREE.Object3D();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), fwd = new THREE.Vector3();

  // smooth pseudo-random swarm motion (sum of sines: cheap and deterministic)
  function swarm(i, t, out) {
    const [a, b, c, sp] = seeds[i];
    const tt = t * 0.35 * sp;
    out.set(
      Math.sin(tt + a) * 9 + Math.sin(tt * 1.7 + b) * 3,
      Math.sin(tt * 0.8 + c) * 2.6 + Math.cos(tt * 1.3 + a) * 1.2,
      Math.cos(tt * 0.9 + b) * 7 + Math.sin(tt * 1.4 + c) * 3 - 2
    );
    return out;
  }

  const rig = new CameraRig([
    { t: 0.0, pos: [17, 3.5, 14], tgt: [0, 0, -1] },
    { t: 0.3, pos: [10, 8, 20], tgt: [0, 0, -3] },
    { t: 0.62, pos: [2.5, 9, 18], tgt: [0, 0, -6] },
    { t: 0.85, pos: [0, 12, 20], tgt: [0, -1, -8] },
    { t: 1.0, pos: [0, 30, 12], tgt: [0, -2, -10] },
  ]);

  const state = { p: 0, form: 0, wash: new THREE.Vector4(0, 0, 0, 0) };
  function setProgress(p) {
    state.p = p;
    state.form = smooth(0.12, 0.62, p);
    rig.apply(camera, p);
  }
  function update(t) {
    time.value = t;
    deck.uniforms.uTime.value = t;
    deck.uniforms.uDrift.value.set(0, -t * 0.25); // clouds stream backward: we are flying forward
    sky.position.copy(camera.position);
    const F = state.form;
    for (let i = 0; i < SEATS; i++) {
      // stagger: the arrows near the tip lock in first
      const k = smooth(i / SEATS * 0.5, 0.5 + i / SEATS * 0.5, F);
      swarm(i, t, tmp);
      swarm(i, t + 0.05, tmp2);
      fwd.subVectors(tmp2, tmp).normalize();
      const slot = slots[i];
      const bob = Math.sin(t * 1.3 + seeds[i][0]) * 0.12;
      tmp.lerp(tmp2.set(slot.x, slot.y + bob, slot.z), k);
      fwd.lerp(tmp2.set(0, 0, -1), k).normalize();
      dummy.position.copy(tmp);
      dummy.lookAt(tmp2.copy(tmp).sub(fwd)); // object -Z faces forward
      dummy.rotateZ(Math.sin(t * 0.9 + seeds[i][1]) * 0.25 * (1 - k) + Math.sin(t * 0.7 + i) * 0.05);
      const sc = 0.62 + 0.1 * Math.sin(seeds[i][2]);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      arrows.setMatrixAt(i, dummy.matrix);
    }
    arrows.instanceMatrix.needsUpdate = true;
  }
  function resize(w, h) {
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 58 : 40;
    camera.updateProjectionMatrix();
  }
  return { name: 'flight', scene, camera, setProgress, update, resize, state, vignette: 0.32, light: true };
}
