import * as THREE from 'three';
import { streamHalf, streamX, STREAM_BOTTOM, STREAM_TOP, VALLEY_Y, waterY } from '../levels';
import { col, FIELD_GLSL, NOISE_GLSL } from './glsl';
import type { Field } from './field';

const FRAG = /* glsl */ `
${FIELD_GLSL}${NOISE_GLSL}
uniform vec3 uSun; uniform vec3 uFogColor; uniform float uFogDensity;
varying vec3 vW; varying vec2 vUv2; varying float vSteep; varying float vWave; varying float vWide;
void main() {
  float g = LAKE > 0 ? smoothstep(0.05, 0.9, uTotal) : fieldAt(vW.xz).g;
  vec2 q = LAKE > 0 ? vW.xz * 0.35 + vec2(uTime * 0.12, uTime * 0.07) : vec2(vWide * 0.95, (vUv2.y + uTime) * 0.5);
  float a = fbm2(q), b = fbm2(q * 1.9 + vec2(4.0, -uTime * 0.2));
  vec3 sick = mix(${col(0x3d3a26)}, ${col(0x6b6236)}, a);
  sick = mix(sick, ${col(0x8a7a8c)}, smoothstep(0.58, 0.72, b) * 0.35);
  vec3 deep = LAKE > 0 ? ${col(0x1c6f93)} : ${col(0x2388a0)};
  vec3 clear = mix(deep, ${col(0x7fd8d2)}, smoothstep(0.3, 0.75, a * 0.6 + b * 0.4));
  vec3 c = mix(sick, clear, g);
  vec3 n = normalize(vec3((a - 0.5) * 0.9, 1.0, (b - 0.5) * 0.9));
  vec3 v = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(v, vec3(0, 1, 0)), 0.0), 3.0);
  c = mix(c, mix(${col(0x9a9484)}, ${col(0xbfe3f2)}, g), fres * 0.45);
  float spark = pow(max(dot(reflect(-v, n), uSun), 0.0), 70.0);
  c += spark * vec3(1.6, 1.45, 1.1) * mix(0.15, 1.0, g);
  // A wandering waterline instead of the straight sides of the mesh: shallow and clear at the bank, deep in the middle.
  float edge = LAKE > 0 ? 0.0 : abs(vUv2.x) + (vnoise(vW.xz * 0.9) - 0.5) * 0.26 + (vnoise(vW.xz * 2.7 + 5.0) - 0.5) * 0.1;
  if (LAKE == 0) c = mix(c, mix(c, ${col(0xa8e6d6)}, 0.55), smoothstep(0.45, 0.9, edge) * g);
  g = max(g, smoothstep(0.02, 0.3, vWave)); c = mix(c, clear, smoothstep(0.02, 0.3, vWave) * 0.8);
  float foam = smoothstep(LAKE > 0 ? 0.7 : 0.73, 0.88, b + vSteep * 0.42 + vWave * 0.55 + smoothstep(0.7, 0.95, edge) * 0.2);
  if (LAKE == 0) foam = max(foam, smoothstep(0.07, 0.0, abs(edge - 0.86 - (a - 0.5) * 0.12)) * 0.6);
  c = mix(c, mix(${col(0x8d8562)}, vec3(0.93, 0.98, 1.0), g), foam * (LAKE > 0 ? 0.1 : 0.7));
  float alpha = mix(0.96, LAKE > 0 ? 0.9 : 0.78, g);
  if (LAKE == 0) alpha *= smoothstep(0.97, 0.87, edge);
  float fog = 1.0 - exp(-pow(distance(cameraPosition, vW) * uFogDensity, 2.0));
  gl_FragColor = vec4(mix(c, uFogColor, fog), alpha);
}`;
const VERT = /* glsl */ `
attribute float aSteep; attribute float aWide; varying float vWide; uniform vec4 uDams; uniform vec2 uFlood; varying float vWave; varying vec3 vW; varying vec2 vUv2; varying float vSteep;
void main() { vUv2 = uv; vSteep = aSteep; vWide = aWide; vec4 w = modelMatrix * vec4(position, 1.0); vWave = 0.0;
  if (LAKE == 0) {
    // Behind a dam the water backs up, below it only a trickle is left.
    for (int i = 0; i < 2; i++) { vec2 d = i == 0 ? uDams.xy : uDams.zw; float behind = d.x - w.z;
      w.y += d.y * (0.32 * smoothstep(-0.4, 0.6, behind) * smoothstep(10.0, 3.0, behind) - 0.16 * smoothstep(0.4, -1.0, behind) * smoothstep(-34.0, -22.0, behind)); }
    float back = uFlood.x - w.z;
    vWave = uFlood.y * smoothstep(-0.9, 0.5, back) * exp(-max(back, 0.0) * 0.16);
    w.y += vWave * (1.25 + 0.3 * sin(w.x * 2.3 + uTime * 13.0) + 0.15 * sin(w.z * 3.1 - uTime * 17.0));
  }
  vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

/** Shared with `Friends`: dam positions with how closed they are, and the running wave. */
export const FLOW = { uDams: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlood: { value: new THREE.Vector2(0, 0) } };

export function createWater(field: Field, sky: Record<string, THREE.IUniform>): THREE.Group {
  const group = new THREE.Group();
  const make = (geo: THREE.BufferGeometry, lake: boolean) => {
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: `#define LAKE ${lake ? 1 : 0}\nuniform float uTime;\n${VERT}`, fragmentShader: `#define LAKE ${lake ? 1 : 0}\n${FRAG}`, transparent: true, depthWrite: false,
      uniforms: { ...field.uniforms, ...FLOW, uSun: sky.uSun, uFogColor: sky.uFogColor, uFogDensity: sky.uFogDensity },
    }));
    mesh.renderOrder = lake ? 1 : 2;
    group.add(mesh);
  };

  const pos: number[] = [], uv: number[] = [], steep: number[] = [], wide: number[] = [], idx: number[] = [];
  // `run` is how long the water needs to get here. Ripples follow it, so they stretch where the stream is fast and never bunch up over time.
  const across = 8, step = 0.35;
  let row = 0, run = 0, prev = waterY(STREAM_TOP);
  for (let z = STREAM_TOP; z < STREAM_BOTTOM; z += step, row++) {
    // Never flow uphill.
    const y = Math.max(VALLEY_Y + 0.55, Math.min(prev, (waterY(z - 1) + waterY(z) + waterY(z + 1)) / 3));
    const fall = (prev - y) / step, rush = Math.min(1, Math.max(0, fall * 1.6 - 0.15));
    run += Math.hypot(step, prev - y) / (1.1 + rush * 2.6);
    prev = y;
    const cx = streamX(z), dx = streamX(z + 0.5) - streamX(z - 0.5), l = Math.hypot(dx, 1);
    const w = streamHalf(z) * 1.75 * Math.min(1, (z - STREAM_TOP) / 4 + 0.2);
    for (let i = 0; i <= across; i++) {
      const t = (i / across) * 2 - 1;
      pos.push(cx + (t * w) / l, y, z - (t * w * dx) / l);
      uv.push(t, -run); steep.push(rush); wide.push(t * w);
      if (row && i < across) { const a = row * (across + 1) + i, b = a - across - 1; idx.push(b, a, b + 1, b + 1, a, a + 1); }
    }
  }
  const stream = new THREE.BufferGeometry();
  stream.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  stream.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  stream.setAttribute('aSteep', new THREE.Float32BufferAttribute(steep, 1));
  stream.setAttribute('aWide', new THREE.Float32BufferAttribute(wide, 1));
  stream.setIndex(idx);
  make(stream, false);

  const lake = new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, VALLEY_Y + 0.5, 0);
  lake.setAttribute('aSteep', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
  lake.setAttribute('aWide', lake.attributes.aSteep);
  make(lake, true);
  return group;
}
