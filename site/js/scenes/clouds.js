import * as THREE from 'three';
import { NOISE } from '../core/glsl.js';

// A stack of thin noise sheets that reads as a sea of clouds from above and a ceiling from below.
export function createCloudDeck({ y = 24, size = 900, layers = 4, gap = 0.8, lit, shade, under, fogCol, sunDir, scale = 0.045, cover = 0.5, fogNear = 60, fogFar = 360 }) {
  const group = new THREE.Group();
  const uniforms = {
    uTime: { value: 0 },
    uLit: { value: lit },
    uShade: { value: shade },
    uUnder: { value: under },
    uFog: { value: fogCol },
    uSun: { value: sunDir },
    uScale: { value: scale },
    uCover: { value: cover },
    uDrift: { value: new THREE.Vector2(0, 0) },
    uFogNear: { value: fogNear },
    uFogFar: { value: fogFar },
    uOpacity: { value: 1 },
  };
  for (let i = 0; i < layers; i++) {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { ...uniforms, uLayer: { value: i / Math.max(1, layers - 1) } },
      vertexShader: /* glsl */ `
        varying vec3 vW;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLayer, uScale, uCover, uFogNear, uFogFar, uOpacity;
        uniform vec3 uLit, uShade, uUnder, uFog, uSun;
        uniform vec2 uDrift;
        varying vec3 vW;
        ${NOISE}
        // domain-warped fbm gives billowy, cauliflower shapes instead of streaks
        float dens(vec2 p){ vec2 q = vec2(fbm3(p * .45 + 1.7), fbm3(p * .45 + 9.2)); return fbm(p + q * 1.6); }
        void main(){
          vec2 p = vW.xz * uScale + uDrift + vec2(uTime * .012, uTime * .004) + uLayer * 3.1;
          float n = dens(p);
          // the lowest sheet is a solid carpet, the upper ones are sparse towers
          float th = mix(uCover - .22, uCover + .1, uLayer);
          float d = smoothstep(th, th + .2, n);
          if (d < .01) discard;
          // relief: compare with a sample shifted toward the sun
          vec2 sd = normalize(uSun.xz + 1e-4);
          float ns = dens(p + sd * .09);
          float lightAmt = clamp(.5 + (n - ns) * 7., 0., 1.);
          float body = smoothstep(th, th + .45, n);              // thicker in the middle of a puff
          vec3 c;
          bool fromBelow = cameraPosition.y < vW.y;
          if (fromBelow) c = uUnder * (.55 + .45 * (1. - body));
          else {
            c = mix(uShade, uLit, lightAmt * (.45 + .55 * uLayer) + .15 * uLayer);
            c += uLit * (1. - body) * .35 * lightAmt;            // bright, thin edges (silver lining)
          }
          float dist = length(vW - cameraPosition);
          float fog = smoothstep(uFogNear, uFogFar, dist);
          c = mix(c, uFog, fog);
          float a = d * mix(1., .85, uLayer) * uOpacity;
          a *= 1. - smoothstep(uFogFar * .9, uFogFar * 1.3, dist);
          gl_FragColor = vec4(c, a);
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y + i * gap;
    mesh.renderOrder = 2 + i;
    group.add(mesh);
  }
  return { group, uniforms, top: y + (layers - 1) * gap, bottom: y };
}
