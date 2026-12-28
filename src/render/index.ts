import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GameEvent, GameView, LevelData, Stage } from '../contracts';
import { heightAt } from '../levels';
import { clamp, lerp, smooth } from '../levels/noise';
import { Excavator } from './excavator';
import { Field } from './field';
import { Flora } from './flora';
import { portraits } from './finds';
import { Friends } from './friends';
import { Life } from './life';
import { Museum } from './museum';
import { Particles } from './particles';
import { Props } from './props';
import { INTAKE, setStationReflections } from './station';
import { Sky } from './sky';
import { createTerrain } from './terrain';
import { Spirit } from './spirit';
import { Trash } from './trash';
import { createWater } from './water';
import { Wildlife } from './wildlife';

/** Tone mapping, colour grade and sRGB output in a single pass. */
const GRADE = {
  uniforms: { toneMappingExposure: { value: 1 }, tDiffuse: { value: null }, uSick: { value: 1 }, uTexel: { value: new THREE.Vector2(1, 1) }, uSharp: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `#include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse; uniform float uSick, uSharp; uniform vec2 uTexel; varying vec2 vUv;
    vec3 shown(vec2 uv) { return sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tDiffuse, uv).rgb), 1.0)).rgb; }
    void main() { vec3 c = shown(vUv);
      // Sharpen, limited to the local range so edges do not grow halos.
      if (uSharp > 0.0) {
        vec3 n = shown(vUv + vec2(0.0, uTexel.y)), s = shown(vUv - vec2(0.0, uTexel.y)), e = shown(vUv + vec2(uTexel.x, 0.0)), w = shown(vUv - vec2(uTexel.x, 0.0));
        vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
        c = clamp(c + (c * 4.0 - n - s - e - w) * uSharp, lo - 0.02, hi + 0.02);
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, mix(1.14, 0.88, uSick));
      c *= mix(vec3(1.0), vec3(1.04, 0.99, 0.9), uSick);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * mix(0.35, 0.6, uSick);
      gl_FragColor = vec4(c, 1.0); }`,
};

/** Seconds the camera takes down the mountain. The words in the interface follow the same time. */
export const TOUR = 17;

const DUST = new THREE.Color(0x9a8468), SOOT = new THREE.Color(0x5b5650), GOLD = new THREE.Color(0xffd257), LEAF = [0x9ccc4f, 0xffd76a, 0xff9fc0, 0xffffff].map((c) => new THREE.Color(c));

export function createStage(canvas: HTMLCanvasElement, level: LevelData): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.5, 1500);

  scene.userData.camera = camera;
  const field = new Field(level), sky = new Sky(scene), trash = new Trash(field, renderer), flora = new Flora(field);
  const props = new Props(field), machine = new Excavator(), fx = new Particles(), life = new Life(field), friends = new Friends(field, fx), museum = new Museum(level), spirit = new Spirit(level, fx);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflections = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  machine.setReflections(reflections); setStationReflections(reflections); life.setReflections(reflections);
  pmrem.dispose();
  const wildlife = new Wildlife((x, z) => level.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1) || level.stations.some((s) => Math.hypot(x - s.x, z - s.z) < 6));
  scene.add(sky.group, createTerrain(field), createWater(field, sky.uniforms), trash.group, flora.group, props.group, machine.root, wildlife.group, life.group, friends.group, museum.group, spirit.group, fx.group);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.6, 0.9);
  const fullBloom = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => fullBloom(w / 2, h / 2);
  const grade = new ShaderPass(GRADE);
  grade.material.toneMapped = false;
  renderer.shadowMap.autoUpdate = false;
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(grade);

  let quality: 'low' | 'high' = 'high';
  let zoom = 1, zoomTo = 1, shake = 0, reveal = 0, blend = 0, orbit = 0, exhaustTimer = 0, dustTimer = 0, clock = 0;
  let gaze = 0, ride = 0, rideLeft = 0, riding: 'flood' | 'herd' | 'spirit' | null = null, gloom = 0, phone = false, tall = 1, resScale = 1, ceiling = 1.01, slowSum = 0, slowN = 0, steady = 0, before = 0, rest = 0, odd = false;
  /** Seconds into the flight down the mountain after the bell, or below 0. */
  let tour = -1, duel = 0, memory: string | null = null;
  let last: Readonly<GameView> | null = null;
  const S = level.spirit, up = (x: number, z: number, y: number) => new THREE.Vector3(x, heightAt(x, z) + y, z);
  // From the bell backwards down the slope, so the green mountain grows in the picture.
  const eyes = S && new THREE.CatmullRomCurve3([up(S.x + 5, S.z + 19, 5), up(S.x + 2, S.z + 25, 8), up(6, -72, 13), up(-9, -44, 14), up(4, -12, 16), up(0, 22, 20), new THREE.Vector3(0, 35, 102)]);
  const gazes = S && new THREE.CatmullRomCurve3([up(S.x + 3, S.z, 3.6), up(S.x + 3, S.z, 3.6), up(3, -98, 2), up(2, -72, 0), up(3, -42, 0), up(0, -16, 0), new THREE.Vector3(0, 11, -40)]);
  const look = new THREE.Vector3(level.spawn.x, heightAt(level.spawn.x, level.spawn.z), level.spawn.z);
  const chase = new THREE.Vector3(), chaseAt = new THREE.Vector3(), wide = new THREE.Vector3(), wideAt = new THREE.Vector3(), tmp = new THREE.Vector3();
  const rideAt = new THREE.Vector3(), riderLook = new THREE.Vector3(), seen = new THREE.Vector3(), hopper = new THREE.Vector3(), mouth = new THREE.Vector3();

  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo = clamp(zoomTo * Math.exp(e.deltaY * 0.001), 0.6, 1.9); }, { passive: false });

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    // Start within a pixel budget so 4K screens do not open on a slideshow.
    // Phones have few CSS pixels but very dense screens, so they get a higher ratio.
    phone = w * h < 6e5 && devicePixelRatio >= 2;
    const budget = Math.sqrt((quality === 'high' ? 2.6e6 : phone ? 2e6 : 1.3e6) / (w * h));
    const ratio = Math.min(devicePixelRatio, phone ? 2.5 : 1.75, budget) * resScale;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    // The further below native resolution, the more the final pass sharpens.
    grade.uniforms.uTexel.value.set(1 / (w * ratio), 1 / (h * ratio));
    grade.uniforms.uSharp.value = lerp(0.06, 0.2, clamp((devicePixelRatio / ratio - 1) / 0.8, 0, 1));
    camera.aspect = w / h;
    // Upright phones see little sideways, so widen the lens and step back.
    camera.fov = w < h ? 46 : 36; tall = w < h ? 1.22 : 1; camera.updateProjectionMatrix();
    fx.scale.value = (h * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  resize();

  /**
   * Trades resolution for frame rate. Some browsers cap at 30 frames a second, where fewer
   * pixels buy nothing, so a drop that does not speed things up is undone.
   */
  function adapt(dt: number) {
    if (scene.userData.fixedRes) return;
    if (dt > 0.09 || clock < 4) return; // tab switch, or shaders still compiling
    // Sharpness comes first in high quality; low quality may go much further down.
    const floor = quality === 'high' ? 0.8 : phone ? 0.75 : 0.5, slow = quality === 'high' || phone ? 0.024 : 0.0205;
    slowSum += dt; slowN++;
    if (slowN < 45) return;
    const avg = slowSum / slowN; slowSum = slowN = 0;
    if (before) {
      if (avg > before * 0.9) { resScale = ceiling; rest = 25; resize(); }
      before = 0;
    } else if (rest > 0) rest--;
    else if (avg > slow && resScale > floor) { before = avg; ceiling = resScale; resScale = floor; steady = 0; resize(); }
    else if (avg < 0.0175 && ++steady > 10 && resScale * 1.1 < ceiling) { resScale = Math.min(1, resScale * 1.1); steady = 0; resize(); }
  }

  /** Has to run right after drawing, while the picture is still there. */
  function snapshot(): string {
    const small = document.createElement('canvas'), w = canvas.width, h = canvas.height, cut = Math.min(w, h * 1.4); small.width = 420; small.height = 300;
    small.getContext('2d')!.drawImage(canvas, (w - cut) / 2, (h - cut / 1.4) / 2, cut, cut / 1.4, 0, 0, 420, 300);
    return small.toDataURL('image/jpeg', 0.82);
  }

  function onEvent(e: GameEvent) {
    const v = last;
    switch (e.type) {
      case 'dig': {
        field.invalidate();
        const y = heightAt(e.x, e.z) + field.depthAt(e.x, e.z), n = clamp(Math.round(5 + e.amount * 1.3), 6, 34);
        tmp.set(e.x, y, e.z);
        fx.burst(tmp, Math.round(n * 0.45), 3.4 + Math.min(3, e.amount * 0.12));
        fx.puff(e.x, y, e.z, { n: 9 + Math.round(n * 0.3), spread: 1.1, up: 1.1, out: 2.2, size: 1.5, life: 1.1, color: DUST, alpha: 0.34 });
        const from = machine.tip.clone();
        fx.stream(from, () => machine.hopperTop.getWorldPosition(hopper), n, 0.9, 0.85, 2.6);
        shake = Math.min(0.5, 0.12 + e.amount * 0.014);
        break;
      }
      case 'magnet': fx.puff(e.x, heightAt(e.x, e.z) + 0.8, e.z, { n: 5, spread: 0.9, up: 3.4, out: 1, size: 0.42, life: 0.8, color: GOLD, alpha: 1, kind: 2 }); break;
      case 'unload': {
        const s = level.stations[e.station];
        mouth.set(s.x + INTAKE.x, heightAt(s.x, s.z) + INTAKE.y, s.z + INTAKE.z);
        const goal = mouth.clone();
        fx.stream(machine.hopperTop.getWorldPosition(new THREE.Vector3()), () => goal, clamp(Math.round(e.amount * 1.4), 12, 70), 0.8, 0.95, 2.4, 0.95);
        fx.puff(goal.x, goal.y + 0.3, goal.z, { n: 16, spread: 0.7, up: 3.6, out: 1.6, size: 0.5, life: 1.3, color: GOLD, alpha: 1, kind: 2, grav: 2 });
        break;
      }
      case 'upgrade': if (v) fx.puff(v.vehicle.x, v.vehicle.y + 0.6, v.vehicle.z, { n: 50, spread: 1.9, up: 4.2, out: 1.6, size: 0.55, life: 1.2, color: GOLD, alpha: 1, kind: 2 }); break;
      case 'treasure': props.found(e.treasure.id); fx.puff(e.treasure.x, heightAt(e.treasure.x, e.treasure.z) + 1, e.treasure.z, { n: 40, spread: 0.8, up: 4, out: 3, size: 0.6, life: 1.4, color: GOLD, alpha: 1, kind: 2, grav: 1 }); break;
      case 'zoneUnlocked': field.invalidate(); break;
      case 'zoneRestored': {
        if (v) field.wave(e.zone, v.vehicle.x, v.vehicle.z);
        reveal = 5.5;
        const st = level.stations[e.zone];
        for (let i = 0; i < 16; i++) { const x = st.x + Math.random() * 40 - 8, z = st.z + Math.random() * 26 - 13; fx.puff(x, heightAt(x, z) + 1, z, { n: 14, spread: 4, up: 3.2, out: 2, size: 0.34, life: 5, color: LEAF[i % 4], alpha: 1, kind: 1, grav: 0.55 }); }
        break;
      }
      case 'bark': life.bark(); break;
      case 'squeak': friends.squeak(); break;
      case 'friendJoined': if (v) fx.puff(v.vehicle.x, v.vehicle.y + 2, v.vehicle.z, { n: 30, spread: 2.2, up: 3.4, out: 2, size: 0.3, life: 2, color: LEAF[e.who === 'otter' ? 3 : e.who === 'monkey' ? 1 : 2], alpha: 1, kind: 1, grav: 0.8 }); break;
      case 'damBroken': {
        riding = 'flood'; rideLeft = 5.2; shake = 0.5;
        const y = heightAt(e.x, e.z) + 1;
        fx.burst(tmp.set(e.x, y, e.z), 34, 7);
        fx.puff(e.x, y, e.z, { n: 40, spread: 2.4, up: 5, out: 4, size: 1.6, life: 1.2, color: LEAF[3], alpha: 0.5, grav: 4 });
        break;
      }
      case 'throw': {
        field.invalidate();
        fx.stream(new THREE.Vector3(e.x, heightAt(e.x, e.z) + 2.2, e.z), () => machine.hopperTop.getWorldPosition(hopper), clamp(Math.round(e.amount * 0.7), 2, 7), 0.4, 0.75, 2.8);
        if (e.money) fx.puff(e.x, heightAt(e.x, e.z) + 2, e.z, { n: 18, spread: 0.5, up: 3.6, out: 2, size: 0.5, life: 1, color: GOLD, alpha: 1, kind: 2, grav: 2 });
        break;
      }
      case 'floodEnd': field.invalidate(); break;
      case 'honey': fx.puff(e.x, heightAt(e.x, e.z) + 2.4, e.z, { n: 16, spread: 0.8, up: 2.6, out: 1.6, size: 0.42, life: 1, color: GOLD, alpha: 1, kind: 2, grav: 2 }); break;
      case 'corridorOpen':
        friends.cross(e.zone, e.path);
        if (!rideLeft && e.money) { riding = 'herd'; rideLeft = 4.6; }
        break;
      case 'dogJoined': if (v) fx.puff(v.vehicle.x + 4, heightAt(v.vehicle.x + 4, v.vehicle.z + 8) + 1, v.vehicle.z + 8, { n: 24, spread: 1.4, up: 3, out: 1.6, size: 0.3, life: 1.8, color: LEAF[2], alpha: 1, kind: 1, grav: 0.8 }); break;
      case 'catch': fx.puff(e.x, life.ground(e.x, e.z) + 0.7, e.z, { n: 9 + Math.min(12, e.combo), spread: 0.6, up: 3.6, out: 2, size: 0.45, life: 0.8, color: GOLD, alpha: 1, kind: 2, grav: 2 }); break;
      case 'spiritStir': shake = 0.35; break;
      case 'spiritWake': riding = 'spirit'; rideLeft = 3.8; shake = 0.5; break;
      case 'spiritThrow': spirit.threw(); break;
      case 'spiritLand': spirit.land(e.x, e.z, e.hit); shake = Math.max(shake, e.hit ? 0.55 : 0.14); break;
      case 'spiritHit': spirit.peel(e.layer, e.piece); shake = Math.max(shake, 0.25); break;
      case 'spiritLayer': spirit.burst('layer'); shake = 0.6; break;
      case 'spiritFree': spirit.burst('free'); riding = 'spirit'; rideLeft = 7; break;
      case 'bell': spirit.ring(); spirit.burst('bell'); shake = 0.2; if (e.first) tour = 0; break;
      case 'bump': shake = Math.max(shake, 0.16); break;
      case 'reset': field.invalidate(true); fx.clear(); reveal = shake = 0; rideLeft = ride = 0; tour = -1; spirit.reset(); if (v) { props.reset(v); museum.reset(); friends.reset(v); look.set(v.vehicle.x, v.vehicle.y, v.vehicle.z); } break;
    }
  }

  function render(view: Readonly<GameView>, dt: number) {
    const first = !last; last = view;
    dt = Math.min(dt, 0.1); clock += dt; adapt(dt);
    if (first) { props.reset(view); museum.reset(); friends.reset(view); field.invalidate(true); }
    const v = view.vehicle, active = view.phase === 'playing' || view.phase === 'title' || view.phase === 'finished';
    const step = active ? dt : 0;
    field.uniforms.uTime.value += dt;
    field.uniforms.uCar.value.set(v.x, v.y, v.z);
    field.update(view, dt);
    trash.update();
    const groundY = heightAt(view.dig.x, view.dig.z) + field.depthAt(view.dig.x, view.dig.z);
    machine.update(view, groundY, step);
    props.update(view, groundY, step);
    wildlife.update(view, step);
    life.update(view, step);
    museum.update(view, step);
    friends.update(view, machine.perch, step);
    spirit.update(view, step);
    if (view.flood) field.invalidate();
    const total = field.uniforms.uTotal.value;

    // Trickles: exhaust while working, dust behind the tracks on bare ground.
    const moving = Math.abs(v.speed) + Math.abs(v.turnRate) * 0.8, busy = view.dig.phase !== 'idle';
    if ((exhaustTimer -= step) < 0 && step) {
      exhaustTimer = busy || moving > 0.5 ? 0.09 : 0.3;
      machine.exhaust.getWorldPosition(tmp);
      fx.puff(tmp.x, tmp.y - 0.1, tmp.z, { n: 1, spread: 0.03, up: 1.5, out: 0.2, size: 0.42, life: 1.0, color: SOOT, alpha: busy ? 0.4 : 0.2 });
    }
    if ((dustTimer -= step) < 0 && moving > 0.6 && step) {
      dustTimer = 0.07;
      const green = field.growthAt(v.x, v.z);
      for (const s of [-1, 1]) fx.puff(v.x + Math.cos(v.yaw) * s * 1.1 + Math.sin(v.yaw) * 1.4, v.y + 0.1, v.z - Math.sin(v.yaw) * s * 1.1 + Math.cos(v.yaw) * 1.4, green > 0.6
        ? { n: 1, spread: 0.3, up: 1.6, out: 0.8, size: 0.16, life: 0.8, color: LEAF[0], alpha: 1, kind: 1, grav: 3 }
        : { n: 1, spread: 0.3, up: 0.6, out: 0.5, size: 1.1, life: 1.0, color: DUST, alpha: 0.2 });
    }
    fx.update(step);

    // Camera. The world is always seen from the south, so uphill is always up on screen.
    const cinematic = view.phase === 'title' || view.phase === 'finished';
    blend += ((cinematic ? 1 : 0) - blend) * (first ? 1 : 1 - Math.exp(-dt * 1.7));
    if (cinematic && blend < 0.02) orbit = 0;
    orbit += dt * 0.045;
    reveal = Math.max(0, reveal - dt);
    // Steps back during the fight, so the red rings are in the picture in time.
    const mode = view.spirit.mode; duel += ((mode === 'throw' || mode === 'tired' || mode === 'hurt' || (mode === 'calm' && !view.spirit.rung) ? smooth(30, 20, Math.hypot(v.x - view.spirit.x, v.z - view.spirit.z)) : 0) - duel) * (1 - Math.exp(-dt * 2));
    zoom += (zoomTo * (1 + 0.5 * duel) * (1 + 0.75 * smooth(0, 1.2, reveal) * smooth(5.5, 4.4, reveal)) - zoom) * (1 - Math.exp(-dt * 3));
    const ahead = 2.4 + clamp(v.speed, 0, 8) * 0.35, yaw = v.yaw + v.swing * 0.5;
    chaseAt.set(v.x - Math.sin(yaw) * ahead, v.y + 0.9, v.z - Math.cos(yaw) * ahead - 1.2);
    if (duel > 0.01) { chaseAt.x = lerp(chaseAt.x, (v.x + view.spirit.x) / 2, duel * 0.75); chaseAt.z = lerp(chaseAt.z, (v.z + view.spirit.z) / 2 - 3.5, duel * 0.8); chaseAt.y += 1.2 * duel; }
    look.lerp(chaseAt, first ? 1 : 1 - Math.exp(-dt * 3.4));
    chase.set(look.x, look.y + 17.5 * zoom * tall, look.z + 19 * zoom * tall);
    // In the museum the camera comes down to look at the piece in front.
    gaze += ((view.exhibit !== null ? 1 : 0) - gaze) * (1 - Math.exp(-dt * 2.2));
    const show = view.exhibit === null ? undefined : level.museum?.plinths.find((p) => p.id === view.exhibit);
    if (show) seen.lerp(tmp.set(show.x, heightAt(show.x, show.z) + 1.1, show.z - 0.8), gaze < 0.05 ? 1 : 1 - Math.exp(-dt * 4));
    if (gaze > 0.002) { look.lerp(seen, gaze * 0.85); chase.lerp(tmp.set(look.x, look.y + 7 * zoom * tall, look.z + 14.5 * zoom * tall), gaze); }
    // Follows the wave or the deer for a few seconds, then comes back to the machine.
    rideLeft = Math.max(0, rideLeft - step);
    const guest = riding === 'flood' ? view.flood && tmp.set(view.flood.x, heightAt(view.flood.x, view.flood.z) + 0.6, view.flood.z) : riding === 'spirit' ? spirit.centre(tmp) : friends.leader;
    if (!guest) rideLeft = 0;
    if (guest && rideLeft) rideAt.lerp(guest, ride < 0.02 ? 1 : 1 - Math.exp(-dt * 6));
    ride += ((rideLeft > 0 ? 1 : 0) - ride) * (1 - Math.exp(-dt * 3.2));
    if (ride > 0.002) {
      const s = smooth(0, 1, ride);
      riderLook.lerpVectors(look, rideAt, s); if (riding === 'spirit') tmp.set(rideAt.x + 1.5, rideAt.y + 5.5 * tall, rideAt.z + 21 * tall); else if (riding === 'herd') tmp.set(rideAt.x, rideAt.y + 9 * tall, rideAt.z + 12.5 * tall); else tmp.set(rideAt.x, rideAt.y + 17 * tall, rideAt.z + 21 * tall); chase.lerp(tmp, s);
    } else riderLook.copy(look);
    const sway = Math.sin(orbit) * 0.32;
    wideAt.set(0, 11, -40); wide.set(Math.sin(sway) * 138, 35 + Math.sin(orbit * 0.7) * 4, -40 + Math.cos(sway) * 142);
    let e = smooth(0, 1, blend);
    camera.position.lerpVectors(chase, wide, e);
    tmp.lerpVectors(riderLook, wideAt, e);
    const flying = tour >= 0 && view.phase === 'finished' && eyes && gazes;
    if (flying) {
      tour += dt;
      const k = smooth(2.2, TOUR, tour) * 0.9 + clamp(tour / TOUR, 0, 1) * 0.1, near = smooth(0, 1.6, tour) * (1 - smooth(TOUR - 1.5, TOUR + 1.5, tour));
      eyes.getPoint(k, seen); camera.position.lerp(seen, near || 0); gazes.getPoint(k, seen); tmp.lerp(seen, near || 0);
      // Shadows stay sharp around whatever the camera looks at.
      if (tour > TOUR + 1.5) tour = -1; else { e = smooth(0.35, 0.95, k); riderLook.copy(tmp); }
    } else tour = -1;
    shake *= Math.exp(-dt * 8);
    camera.position.x += Math.sin(clock * 71) * shake * 0.5; camera.position.y += Math.sin(clock * 93) * shake * 0.5;
    const floor = heightAt(camera.position.x, camera.position.z) + 2.5;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(tmp);
    wildlife.clearView(camera.position);
    trash.cull(camera, v.x, v.z, 31 * tall);
    sky.focus(lerp(riderLook.x, 0, e), lerp(riderLook.y, 14, e), lerp(riderLook.z - 5, -40, e), e > 0.35 ? 100 : zoom > 1.3 ? 48 : 34);
    sky.update(total, dt, camera, lerp(1, 0.42, e));
    grade.uniforms.uSick.value = 1 - total;
    renderer.toneMappingExposure = grade.uniforms.toneMappingExposure.value = lerp(1.45, 1.18, total) * (1 - gloom * 0.2);
    gloom += ((view.happening?.kind === 'rain' ? 1 : 0) - gloom) * Math.min(1, dt * 1.2);
    // The shadow map refreshes every other frame; nothing moves fast enough to show it.
    odd = !odd; renderer.shadowMap.needsUpdate = odd || first;
    // Light quality skips the glow but keeps the colour grade, so both settings share one look.
    bloom.enabled = quality === 'high'; composer.render(dt);
    if (!memory && view.phase === 'title' && clock > 1.5 && blend > 0.99) memory = snapshot();
  }

  const api: Stage & { parts: unknown } = {
    parts: { field, renderer, scene, composer, bloom, grade, sky, trash, flora, props, machine, wildlife, fx, life, museum, friends, spirit },
    before: () => memory, skip() { if (tour >= 0) tour = Math.max(tour, TOUR - 1.5); }, render, onEvent, resize, portraits: () => portraits(level.treasures),
    setQuality(q) {
      quality = q; flora.setQuality(q);
      resScale = 1; ceiling = 1.01; before = rest = 0;
      resize();
    },
    project(x, y, z) {
      tmp.set(x, y, z).project(camera);
      return { x: (tmp.x * 0.5 + 0.5) * canvas.clientWidth, y: (0.5 - tmp.y * 0.5) * canvas.clientHeight, visible: tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 };
    },
  };
  return api;
}
