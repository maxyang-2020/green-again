import * as THREE from 'three';
import { NO_ZONE, type GameView, type LevelData } from '../contracts';
import { clamp, smooth } from '../levels/noise';

/**
 * Presentation-side state per grid cell, eased towards the simulation.
 * Texture channels: R trash depth / 3.5, G regrowth, B zone unlocked, A unused.
 */
export class Field {
  readonly shown: Float32Array;
  readonly growth: Float32Array;
  readonly texture: THREE.DataTexture;
  /** Cells whose shown depth moved this frame. */
  readonly moved: number[] = [];
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly initial: Float32Array;
  private readonly initialBlur: Float32Array;
  private readonly target: Float32Array;
  private readonly delay: Float32Array;
  private readonly bytes: Uint8Array;
  private readonly tmp: Float32Array;
  private readonly blurred: Float32Array;
  private live: Float32Array;
  private dirty = true;
  private snap = true;
  private readonly active = new Set<number>();
  private readonly zoneRow: Float32Array;
  /** For ground that never had trash: the closest cell that did. It turns green together with that one. */
  private readonly source: Int32Array;

  constructor(readonly level: LevelData) {
    const n = level.cols * level.rows;
    this.initial = level.trash.slice();
    this.live = level.trash;
    this.shown = level.trash.slice();
    this.growth = new Float32Array(n);
    this.target = new Float32Array(n);
    this.delay = new Float32Array(n);
    this.tmp = new Float32Array(n);
    this.blurred = new Float32Array(n);
    this.initialBlur = new Float32Array(n);
    this.blur(this.initial, this.initialBlur);
    this.bytes = new Uint8Array(n * 4);
    this.texture = new THREE.DataTexture(this.bytes, level.cols, level.rows, THREE.RGBAFormat);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    // For cells outside every zone, follow the zone that covers the middle of the same row.
    this.zoneRow = new Float32Array(level.rows);
    let last = 0;
    for (let j = level.rows - 1; j >= 0; j--) {
      const z = level.zoneOf[j * level.cols + (level.cols >> 1)];
      if (z !== NO_ZONE) last = z;
      this.zoneRow[j] = last;
    }
    this.source = new Int32Array(n).fill(-1);
    const queue: number[] = [];
    for (let k = 0; k < n; k++) if (this.initial[k] > 0) { this.source[k] = k; queue.push(k); }
    for (let q = 0; q < queue.length; q++) {
      const k = queue[q], i = k % level.cols;
      for (const m of [i ? k - 1 : -1, i < level.cols - 1 ? k + 1 : -1, k - level.cols, k + level.cols]) {
        if (m < 0 || m >= n || this.source[m] >= 0) continue;
        this.source[m] = this.source[k]; queue.push(m);
      }
    }
    this.uniforms = {
      uField: { value: this.texture },
      uFieldBox: { value: new THREE.Vector4(level.originX, level.originZ, 1 / (level.cols * level.cell), 1 / (level.rows * level.cell)) },
      uTime: { value: 0 },
      uCar: { value: new THREE.Vector3() },
      uTotal: { value: 0 },
    };
  }

  invalidate(snap = false) { this.dirty = true; if (snap) this.snap = true; }

  /** Starts a ring of regrowth at (x, z) that sweeps across a zone. */
  wave(zone: number, x: number, z: number) {
    const { cols, originX, originZ, cell, zoneOf } = this.level;
    for (let k = 0; k < zoneOf.length; k++) {
      if (zoneOf[k] !== zone) continue;
      const dx = originX + (k % cols + 0.5) * cell - x, dz = originZ + (Math.floor(k / cols) + 0.5) * cell - z;
      this.delay[k] = Math.hypot(dx, dz) / 14;
    }
    this.dirty = true;
  }

  growthAt(x: number, z: number): number {
    const { cols, rows, originX, originZ, cell } = this.level;
    const i = clamp(Math.floor((x - originX) / cell), 0, cols - 1), j = clamp(Math.floor((z - originZ) / cell), 0, rows - 1);
    return this.growth[j * cols + i];
  }

  depthAt(x: number, z: number): number {
    const { cols, rows, originX, originZ, cell } = this.level;
    const fx = clamp((x - originX) / cell - 0.5, 0, cols - 1.001), fz = clamp((z - originZ) / cell - 0.5, 0, rows - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i, d = this.shown;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + cols] * (1 - u) + d[k + cols + 1] * u) * v;
  }

  update(view: Readonly<GameView>, dt: number) {
    if (view.trash !== this.live) { this.live = view.trash; this.dirty = this.snap = true; }
    this.moved.length = 0;
    const n = this.shown.length;
    if (this.dirty) { this.dirty = false; this.retarget(view); }
    if (this.snap) {
      this.snap = false;
      this.uniforms.uTotal.value = view.totalProgress;
      this.shown.set(this.live);
      this.growth.set(this.target);
      this.delay.fill(0);
      this.active.clear();
      for (let k = 0; k < n; k++) this.moved.push(k);
    } else {
      const ease = 1 - Math.exp(-dt * 11);
      for (const k of this.active) {
        const diff = this.live[k] - this.shown[k];
        if (Math.abs(diff) < 0.004) { this.shown[k] = this.live[k]; this.active.delete(k); }
        else this.shown[k] += diff * ease;
        this.moved.push(k);
      }
      for (let k = 0; k < n; k++) {
        if (this.delay[k] > 0) { this.delay[k] -= dt; continue; }
        const d = this.target[k] - this.growth[k];
        if (d > 0) this.growth[k] += Math.min(d, dt * 0.42);
        else if (d < 0) this.growth[k] += Math.max(d, -dt);
      }
    }
    const b = this.bytes, zoneOf = this.level.zoneOf;
    for (let k = 0, o = 0; k < n; k++, o += 4) {
      b[o] = Math.min(255, this.shown[k] * 72.8);
      b[o + 1] = this.growth[k] * 255;
      b[o + 2] = zoneOf[k] === NO_ZONE || view.zones[zoneOf[k]].unlocked ? 255 : 0;
      b[o + 3] = 255;
    }
    this.texture.needsUpdate = true;
    this.uniforms.uTotal.value += (view.totalProgress - this.uniforms.uTotal.value) * Math.min(1, dt * 1.5);
  }

  private retarget(view: Readonly<GameView>) {
    const { cols, zoneOf } = this.level;
    this.blur(this.live, this.blurred);
    for (let k = 0; k < this.target.length; k++) {
      if (Math.abs(this.live[k] - this.shown[k]) > 0.001) this.active.add(k);
      const zone = zoneOf[k];
      const p = view.zones[zone === NO_ZONE ? this.zoneRow[Math.floor(k / cols)] : zone];
      if (p.restored) { this.target[k] = 1; continue; }
      const from = this.source[k], base = this.initialBlur[from];
      this.target[k] = smooth(0.5, 0.95, 1 - this.blurred[from] / Math.max(0.01, base));
      if (zone === NO_ZONE) this.target[k] = Math.max(this.target[k] * 0.9, smooth(0.15, 1, p.progress) * 0.8);
    }
    // Soften the seams between neighbouring sources, then keep covered ground bare.
    this.blur(this.target, this.blurred);
    for (let k = 0; k < this.target.length; k++) {
      if (this.initial[k] > 0) this.target[k] *= 1 - smooth(0.05, 0.3, this.live[k]);
      else if (this.target[k] < 1) this.target[k] = this.blurred[k];
    }
  }

  /** Two-pass box blur, radius 3 cells. */
  private blur(src: Float32Array, dst: Float32Array) {
    const { cols, rows } = this.level, R = 3, w = 1 / (2 * R + 1), t = this.tmp;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let s = 0;
      for (let d = -R; d <= R; d++) s += src[j * cols + clamp(i + d, 0, cols - 1)];
      t[j * cols + i] = s * w;
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let s = 0;
      for (let d = -R; d <= R; d++) s += t[clamp(j + d, 0, rows - 1) * cols + i];
      dst[j * cols + i] = s * w;
    }
  }
}
