// Contact sheet of an animal. ?who=dog|deer|rabbit|otter|monkey|cat|bear|serow
import * as THREE from 'three';
import * as A from '../src/render/animals';
type Shot = [(c: A.Critter) => void, number, number];
const who = new URLSearchParams(location.search).get('who') ?? 'dog', views = (poses: ((c: A.Critter) => void)[]): Shot[] => [[poses[0], 0.65, 0.28], [poses[1], 0.6, 0.28], [poses[2], 1.3, 0.12], [poses[0], 1.57, 0.08], [poses[1], 0, 0.1], [poses[3] ?? poses[1], 0.3, 0.9]];
const SET: Record<string, { make: () => A.Critter; far: number; mid: number; shots: Shot[] }> = {
  dog: { make: A.createDog, far: 4.6, mid: 0.7, shots: views([(c) => A.poseDog(c, 'stand', 0.4), (c) => A.poseDog(c, 'sit', 0.5), (c) => A.poseDog(c, 'run', 0.5, 1.4)]) },
  deer: { make: A.createDeer, far: 6.6, mid: 1.05, shots: views([(c) => A.poseDeer(c, 'stand', 0.4, 0), (c) => A.poseDeer(c, 'graze', 0.5, 0), (c) => A.poseDeer(c, 'run', 0.5, 1.4), (c) => A.poseDeer(c, 'walk', 0.5, 1)]) },
  rabbit: { make: A.createRabbit, far: 2.7, mid: 0.4, shots: views([(c) => A.poseRabbit(c, 'sit', 0.4, 0), (c) => A.poseRabbit(c, 'sit', 0.9, 0), (c) => A.poseRabbit(c, 'hop', 0.5, 1)]) },
  otter: { make: A.createOtter, far: 4.4, mid: 0.5, shots: views([(c) => A.poseOtter(c, 'swim', 0.4, 0), (c) => A.poseOtter(c, 'call', 0.5, 0.2), (c) => A.poseOtter(c, 'surf', 0.5, 0)]) },
  monkey: { make: A.createMonkey, far: 4, mid: 0.65, shots: views([(c) => A.poseMonkey(c, 'stand', 0.4), (c) => A.poseMonkey(c, 'sit', 0.5), (c) => A.poseMonkey(c, 'run', 0.5), (c) => A.poseMonkey(c, 'throw', 0.5, 0.3)]) },
  cat: { make: A.createLeopardCat, far: 3.6, mid: 0.5, shots: views([(c) => A.poseLeopardCat(c, 'walk', 0.4, 1), (c) => A.poseLeopardCat(c, 'rest', 0.5, 0), (c) => A.poseLeopardCat(c, 'walk', 0.5, 2.6)]) },
  bear: { make: A.createBear, far: 5.8, mid: 0.8, shots: views([(c) => A.poseBear(c, 'walk', 0.4, 1), (c) => A.poseBear(c, 'rest', 0.5, 0), (c) => A.poseBear(c, 'walk', 0.5, 2.6)]) },
  serow: { make: A.createSerow, far: 5.2, mid: 0.85, shots: views([(c) => A.poseSerow(c, 'rest', 0.4, 0), (c) => A.poseSerow(c, 'walk', 0.5, 1), (c) => A.poseSerow(c, 'walk', 0.5, 2.6)]) },
};
const S = SET[who], W = 1200, H = 800, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; document.body.append(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xbfdcc0);
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2); sun.position.set(-4, 7, -5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); scene.add(sun, new THREE.HemisphereLight(0xdcefff, 0x9aa86a, 1.7));
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8dbb55, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
const t0 = performance.now(), a = S.make(), made = performance.now() - t0; scene.add(a.root);
let tris = 0; a.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) tris += g.index!.count / 3; });
const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50), w = W / 3, h = H / 2; r.setScissorTest(true);
S.shots.forEach(([pose, yaw, up], i) => { pose(a); a.settle(9); const x = (i % 3) * w, y = i < 3 ? h : 0, d = S.far; r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); cam.position.set(Math.sin(yaw) * Math.cos(up) * d, S.mid + Math.sin(up) * d, -Math.cos(yaw) * Math.cos(up) * d); cam.lookAt(0, S.mid, 0); r.render(scene, cam); });
(window as unknown as { info: unknown }).info = { who, made: Math.round(made), tris };
