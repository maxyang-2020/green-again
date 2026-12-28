import * as THREE from 'three';
import { mulberry } from '../levels/noise';
import { LITTER, litterColor, litterGeometries, pickLitter } from './litter';

export const HEAP_TILE = 6;
const SIZE = 2048, TALL = 1.1;

/**
 * Photographs a real pile of the litter models from above into a seamless tile:
 * colour (gamma 2, with occlusion baked) and normal.xz + height + gloss.
 */
export function bakeHeap(renderer: THREE.WebGLRenderer): { color: THREE.Texture; relief: THREE.Texture } {
  const scene = new THREE.Scene(), rand = mulberry(812), T = HEAP_TILE;
  const make = (linear = true) => new THREE.WebGLRenderTarget(SIZE, SIZE, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: linear ? 8 : 1 });
  const mats: THREE.Matrix4[][] = LITTER.map(() => []), cols: THREE.Color[][] = LITTER.map(() => []);
  const o = new THREE.Object3D();
  for (let i = 0; i < 2600; i++) {
    // Big pieces at the bottom, small stuff on top and in the gaps.
    const late = i / 2600, small = [7, 8, 16, 17, 4];
    const k = late > 0.35 && rand() < 0.72 ? small[Math.floor(rand() * small.length)] : pickLitter(rand());
    const s = (LITTER[k].shadow ? 0.55 : 0.75) * (0.7 + rand() * 0.5), x = rand() * T, z = rand() * T, y = late * 0.42 - 0.1 + rand() * 0.12;
    o.rotation.set((rand() - 0.5) * 1.6, rand() * 6.28, (rand() - 0.5) * 1.6); o.scale.setScalar(s);
    const c = litterColor(k, rand());
    for (const dx of [-T, 0, T]) for (const dz of [-T, 0, T]) {
      if (x + dx < -1.1 || x + dx > T + 1.1 || z + dz < -1.1 || z + dz > T + 1.1) continue;
      o.position.set(x + dx, y, z + dz); o.updateMatrix(); mats[k].push(o.matrix.clone()); cols[k].push(c);
    }
  }
  const pass = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uPass: pass },
    vertexShader: 'attribute vec3 color; attribute vec3 aMat; varying vec3 vC, vN, vM; varying float vH; void main() { vC = color * instanceColor; vM = aMat; vN = normalize(mat3(instanceMatrix) * normal); vec4 w = instanceMatrix * vec4(position, 1.0); vH = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uPass; varying vec3 vC, vN, vM; varying float vH; void main() { vec3 n = normalize(vN); if (n.y < 0.0) n = -n; float h = clamp(vH / ${TALL.toFixed(2)}, 0.0, 1.0);
      gl_FragColor = uPass < 0.5 ? vec4(sqrt(vC), 1.0) : vec4(n.xz * 0.5 + 0.5, h, 1.0 - vM.x); }`,
  });
  mats.forEach((list, k) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(litterGeometries()[k], mat, list.length);
    list.forEach((q, i) => { m.setMatrixAt(i, q); m.setColorAt(i, cols[k][i]); });
    m.frustumCulled = false; scene.add(m);
  });
  const cam = new THREE.OrthographicCamera(-T / 2, T / 2, T / 2, -T / 2, 0.1, 20);
  // Screen up is -Z, so v runs opposite to z; the surface shader flips it back.
  cam.up.set(0, 0, -1); cam.position.set(T / 2, 10, T / 2); cam.lookAt(T / 2, 0, T / 2); cam.updateMatrixWorld();

  const raw = make(false), relief = make(), color = make(), old = renderer.getRenderTarget(), clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const shot = (target: THREE.WebGLRenderTarget, s: THREE.Scene, c: THREE.Camera, bg: number, a: number) => { renderer.setRenderTarget(target); renderer.setClearColor(bg, a); renderer.clear(); renderer.render(s, c); };
  pass.value = 0; shot(raw, scene, cam, 0x4a4038, 1);
  pass.value = 1; shot(relief, scene, cam, 0x000000, 0);

  // Occlusion: how much of the neighbourhood stands taller than this point.
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, uniforms: { a: { value: raw.texture }, b: { value: relief.texture } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 u; uniform sampler2D a, b; void main() { float h = texture2D(b, u).b, o = 0.0;
      for (int i = 0; i < 40; i++) { float f = float(i), r = 0.0018 + 0.028 * sqrt(f / 40.0); vec2 d = vec2(cos(f * 2.39996), sin(f * 2.39996)) * r; o += smoothstep(0.01, 0.2, texture2D(b, u + d).b - h); }
      float ao = 1.0 - o / 40.0; ao *= ao; gl_FragColor = vec4(texture2D(a, u).rgb * sqrt(mix(0.12, 1.0, ao) * mix(0.55, 1.08, smoothstep(0.02, 0.4, h))), 1.0); }`,
  }));
  quad.frustumCulled = false;
  const flat = new THREE.Scene(); flat.add(quad);
  shot(color, flat, cam, 0x000000, 1);
  renderer.setRenderTarget(old); renderer.setClearColor(clear, alpha); renderer.toneMapping = tone;
  raw.dispose(); mat.dispose(); scene.children.forEach((c) => (c as THREE.InstancedMesh).dispose());
  return { color: color.texture, relief: relief.texture };
}
