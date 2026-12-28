import * as THREE from 'three';

/** sRGB hex to a linear GLSL vec3 literal. */
export function col(hex: number): string {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
}

export const FIELD_GLSL = /* glsl */ `
uniform sampler2D uField;
uniform vec4 uFieldBox;
uniform float uTime;
uniform vec3 uCar;
uniform float uTotal;
vec4 fieldAt(vec2 p) { return texture2D(uField, (p - uFieldBox.xy) * uFieldBox.zw); }
`;

export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm2(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 7.3) * 0.3 + vnoise(p * 4.3 + 1.7) * 0.15; }
`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

/** Injects code into a built-in material. `key` must be unique per variant. */
export function patch(material: THREE.Material, key: string, uniforms: Record<string, THREE.IUniform>, edit: (s: Shader) => void) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    edit(shader as unknown as Shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
