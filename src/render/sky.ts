import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, mulberry } from '../levels/noise';
import { NOISE_GLSL } from './glsl';
import { lumpy, tint } from './trash';

/** Sky, sun, clouds and far ranges. Everything clears up as `total` goes from 0 to 1. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  readonly fog = new THREE.FogExp2(0xffffff, 0.01);
  readonly uniforms = {
    uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(-0.55, 0.68, 0.42).normalize() },
    uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.01 }, uSmog: { value: 1 }, uTime: { value: 0 },
  };
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudSpots: { x: number; y: number; z: number; s: number; v: number }[] = [];
  private readonly rangeMat: THREE.MeshBasicMaterial[] = [];

  constructor(scene: THREE.Scene) {
    scene.fog = this.fog;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `${NOISE_GLSL} varying vec3 vD; uniform vec3 uTop, uLow, uSunCol, uSun; uniform float uSmog, uTime;
        void main() {
          vec3 d = normalize(vD); float h = max(d.y, 0.0);
          vec3 c = mix(uLow, uTop, pow(smoothstep(0.0, 0.62, h), 0.7));
          float s = max(dot(d, uSun), 0.0);
          c += uSunCol * (pow(s, 900.0) * 5.0 + pow(s, 24.0) * 0.3 + pow(s, 5.0) * 0.14);
          float band = fbm2(vec2(atan(d.x, d.z) * 3.0 + uTime * 0.01, d.y * 9.0));
          c = mix(c, uLow * 0.82, smoothstep(0.42, 0.75, band) * smoothstep(0.5, 0.02, h) * uSmog * 0.6);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    dome.renderOrder = -10; dome.frustumCulled = false;
    this.group.add(dome);

    // Three hazy ranges at the horizon.
    for (let r = 0; r < 3; r++) {
      const R = 300 + r * 90, seg = 220, pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const h = 6 + r * 13 + fbm(Math.cos(a) * 5 + r * 20, Math.sin(a) * 5 + 30, 5) * (44 + r * 26);
        pos.push(Math.cos(a) * R, -40, Math.sin(a) * R, Math.cos(a) * R, h - 16, Math.sin(a) * R);
        if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
      this.rangeMat.push(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = -9 - r * 0.1; mesh.frustumCulled = false;
      this.group.add(mesh);
    }

    const puff = (x: number, y: number, z: number, r: number, s: number) => tint(lumpy(new THREE.IcosahedronGeometry(r, 2), 0.1, s).scale(1.25, 0.62, 1).translate(x, y, z), 0xc9d6e2, 0xffffff);
    const geo = mergeGeometries([puff(0, 0, 0, 3.4, 1), puff(3.6, -0.3, 0.4, 2.5, 2), puff(-3.8, -0.2, -0.3, 2.7, 3), puff(1.2, 1.3, -0.5, 2.3, 4), puff(-6.4, -0.6, 0.2, 1.6, 5), puff(6.2, -0.7, 0, 1.5, 6)]);
    const rand = mulberry(9);
    const COUNT = 26;
    this.clouds = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0, emissive: 0x9fb4c6, emissiveIntensity: 0.35, fog: false }), COUNT);
    this.clouds.frustumCulled = false;
    for (let i = 0; i < COUNT; i++) {
      // Keep the camera corridor above the ridge free.
      const side = i % 2 ? 1 : -1;
      this.cloudSpots.push({ x: side * (75 + rand() * 140), y: 20 + rand() * 42, z: -230 + rand() * 260, s: 1.3 + rand() * 2.2, v: 0.4 + rand() * 0.5 });
    }
    this.group.add(this.clouds);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.group.add(this.sun, this.sun.target, this.hemi);
  }

  /** Aims the shadow box at a point, snapped to texels so shadows do not crawl. */
  focus(x: number, y: number, z: number, half: number) {
    const cam = this.sun.shadow.camera;
    if (cam.right !== half) {
      cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = 260;
      cam.updateProjectionMatrix();
    }
    const step = (half * 2) / this.sun.shadow.mapSize.x * 8;
    const sx = Math.round(x / step) * step, sy = Math.round(y / step) * step, sz = Math.round(z / step) * step;
    this.sun.target.position.set(sx, sy, sz);
    this.sun.position.copy(this.uniforms.uSun.value).multiplyScalar(120).add(this.sun.target.position);
  }

  update(total: number, dt: number, camera: THREE.Camera, far: number) {
    const t = Math.min(1, Math.max(0, total)), u = this.uniforms;
    const mix = (c: THREE.Color, a: number, b: number) => c.set(a).lerp(TMP.set(b), t);
    mix(u.uTop.value, 0x8f8878, 0x1f7ddb);
    mix(u.uLow.value, 0xc9b592, 0xb5e0f7);
    mix(u.uSunCol.value, 0xd9a45c, 0xfff0c8);
    mix(u.uFogColor.value, 0xb7a68a, 0xb9def2);
    this.fog.color.copy(u.uFogColor.value);
    this.fog.density = u.uFogDensity.value = (0.0072 + (0.0026 - 0.0072) * t) * far;
    u.uSmog.value = 1 - t;
    u.uTime.value += dt;
    mix(this.sun.color, 0xffd9a6, 0xfff1d6);
    this.sun.intensity = 2.5 + t * 0.9;
    mix(this.hemi.color, 0xcfc4b2, 0xbfe0ff);
    mix(this.hemi.groundColor, 0x6d5c4a, 0x7f9a55);
    this.hemi.intensity = 1.25 + t * 0.2;
    this.rangeMat.forEach((m, r) => m.color.copy(u.uFogColor.value).lerp(TMP.set([0x5f93a0, 0x6fa3c4, 0x86b9de][r]).lerp(TMP2.set([0x7d705d, 0x8f8069, 0xa09077][r]), 1 - t), 0.62 - r * 0.13));
    const mat = this.clouds.material as THREE.MeshLambertMaterial;
    mat.opacity = 0.1 + t * 0.86;
    this.group.children[0].position.copy(camera.position);
    const m = MAT;
    this.cloudSpots.forEach((c, i) => {
      c.x += c.v * dt; if (c.x > 230) c.x = -230;
      const lane = Math.min(1, Math.max(0, (Math.abs(c.x) - 45) / 20));
      m.makeScale(c.s * lane, c.s * lane, c.s * lane).setPosition(c.x, c.y, c.z);
      this.clouds.setMatrixAt(i, m);
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }
}
const TMP = new THREE.Color(), TMP2 = new THREE.Color(), MAT = new THREE.Matrix4();
