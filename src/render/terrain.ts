import * as THREE from 'three';
import { heightAt } from '../levels';
import { col, FIELD_GLSL, NOISE_GLSL, patch } from './glsl';
import type { Field } from './field';

/** The whole mountain: fine grid over the playable ridge, stretching out towards the valley. */
export function createTerrain(field: Field): THREE.Mesh {
  const axis = (a: number, b: number, inner0: number, inner1: number, fine: number) => {
    const out: number[] = [];
    let v = inner0;
    while (v < inner1) { out.push(v); v += fine; }
    let step = fine;
    while (v < b) { out.push(v); step = Math.min(step * 1.12, 5); v += step; }
    out.push(b);
    v = inner0; step = fine;
    while (v > a) { step = Math.min(step * 1.12, 5); v -= step; out.unshift(Math.max(v, a)); }
    return out;
  };
  const xs = axis(-150, 150, -46, 46, 0.8), zs = axis(-220, 130, -126, 40, 0.8);
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++, o += 3) {
    pos[o] = xs[i]; pos[o + 1] = heightAt(xs[i], zs[j]); pos[o + 2] = zs[j];
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0, o = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    index[o++] = a; index[o++] = c; index[o++] = b; index[o++] = b; index[o++] = c; index[o++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  patch(mat, 'terrain', field.uniforms, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FIELD_GLSL}${NOISE_GLSL}varying vec3 vW; varying vec3 vN;`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec2 p = vW.xz;
        vec4 f = fieldAt(p);
        float n1 = fbm2(p * 0.11), n2 = fbm2(p * 0.55 + 9.0), n3 = vnoise(p * 3.1);
        float slope = 1.0 - normalize(vN).y;
        // Ragged growth front instead of a soft blur.
        float g = smoothstep(0.0, 0.32, f.g - (n2 * 0.55 + n3 * 0.13) * (1.0 - f.g) * 0.95);

        vec3 dirt = mix(${col(0x5a4c40)}, ${col(0x85735e)}, n1 * 0.6 + n2 * 0.4);
        dirt = mix(dirt, ${col(0x34302e)}, smoothstep(0.56, 0.74, fbm2(p * 0.23 + 31.0)) * 0.75);
        dirt = mix(dirt, ${col(0x6f7360)}, smoothstep(0.6, 0.8, fbm2(p * 0.4 + 77.0)) * 0.4);
        dirt *= 0.88 + n3 * 0.22;
        // Pebbles, scraps and damp grain so bare ground holds up in close view.
        float grit = vnoise(p * 9.0), fine = vnoise(p * 23.0);
        dirt *= 0.84 + 0.2 * fine + 0.14 * grit;
        vec2 pc = floor(p * 3.4), pf = fract(p * 3.4) - 0.5 - (vec2(h21(pc + 3.0), h21(pc + 8.0)) - 0.5) * 0.6;
        float peb = smoothstep(0.17, 0.11, length(pf * vec2(1.0, 1.3)) + (1.0 - h21(pc + 21.0)) * 0.12) * step(0.62, h21(pc + 14.0));
        dirt = mix(dirt, mix(${col(0x9b8f7d)}, ${col(0x5f574d)}, h21(pc)), peb * 0.6);

        float up = smoothstep(4.0, 40.0, vW.y);
        vec3 grassA = mix(${col(0x4f8a33)}, ${col(0x5d8c4a)}, up);
        vec3 grassB = mix(${col(0x9cc24a)}, ${col(0xa9b865)}, up);
        vec3 grass = mix(grassA, grassB, smoothstep(0.25, 0.75, n1 * 0.65 + n2 * 0.35));
        grass = mix(grass, ${col(0xc8c463)}, smoothstep(0.62, 0.82, fbm2(p * 0.17 + 51.0)) * 0.45);
        grass *= 0.92 + n3 * 0.14;

        vec3 rock = mix(${col(0x77706a)}, ${col(0xa89f90)}, n2);
        rock *= 0.82 + 0.3 * smoothstep(0.3, 0.7, vnoise(vec2(vW.y * 1.6, (p.x + p.y) * 0.15)));
        float isRock = smoothstep(0.26, 0.42, slope + (n2 - 0.5) * 0.16);
        // Valley shore turns to sand.
        float shore = smoothstep(-6.6, -8.3, vW.y + (n2 - 0.5) * 1.0);
        vec3 ground = mix(dirt, grass, g);
        ground = mix(ground, mix(rock * ${col(0xc4b3a4)}, rock, g), isRock);
        ground = mix(ground, mix(${col(0x5f574a)}, ${col(0xdcc99a)}, g), shore);
        // Contact shade where trash piles up around the spot.
        ground *= 1.0 - 0.45 * smoothstep(0.02, 0.22, f.r) * (1.0 - g);
        diffuseColor.rgb = ground;
      `);
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
