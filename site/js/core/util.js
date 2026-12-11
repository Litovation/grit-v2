import * as THREE from 'three';

// Deterministic RNG so the film and the site look identical every run.
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const map = (v, a, b, c = 0, d = 1) => c + ((v - a) / (b - a)) * (d - c);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Linear-space colour uniform from a brand hex.
export const col = (hex) => new THREE.Color(hex);

// Camera rig: centripetal Catmull-Rom paths for position and target, sampled by progress.
export class CameraRig {
  constructor(keys) {
    // keys: [{ t, pos:[x,y,z], tgt:[x,y,z] }]
    this.times = keys.map((k) => k.t);
    this.pos = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
    this.tgt = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.tgt)), false, 'centripetal');
    this._p = new THREE.Vector3();
    this._t = new THREE.Vector3();
  }
  // Piecewise mapping so that each key lands at its own progress value, with ease inside each span.
  u(p) {
    const ts = this.times, n = ts.length - 1;
    p = clamp(p, ts[0], ts[n]);
    let i = 0;
    while (i < n - 1 && p > ts[i + 1]) i++;
    const local = (p - ts[i]) / (ts[i + 1] - ts[i] || 1);
    const e = local * local * (3 - 2 * local) * 0.65 + local * 0.35;
    return (i + e) / n;
  }
  apply(camera, p) {
    const u = this.u(p);
    this.pos.getPoint(u, this._p);
    this.tgt.getPoint(u, this._t);
    camera.position.copy(this._p);
    camera.lookAt(this._t);
  }
}

// Soft round sprite texture for points.
export function dotTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  return t;
}
