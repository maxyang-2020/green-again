/**
 * 開啟 ?debug 後可用 window.__tm.teleport(x, z, yaw?) 和
 * window.__tm.clearZone(zoneIndex)。這兩個指令不會立即寫存檔。
 */
import { createAudio } from './audio';
import { createGame } from './game';
import { createInput } from './input';
import { createTouch } from './input/touch';
import { createLevel } from './levels';
import { createStage } from './render';
import { createStorage } from './storage';
import { createUI } from './ui';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const root = document.querySelector<HTMLElement>('#ui');
if (!canvas || !root) throw new Error('缺少遊戲場景或介面容器');

const level = createLevel();
const game = createGame(level, createStorage());
const stage = createStage(canvas, level);
const audio = createAudio();
const unlockAudio = () => audio.unlock();
function setAudioVolume(event: Event) {
  const detail = (event as CustomEvent<{ sfx: number; music: number }>).detail;
  if (typeof detail?.sfx === 'number' && typeof detail.music === 'number') {
    audio.setVolume(detail.sfx, detail.music);
  }
}

window.addEventListener('keydown', unlockAudio, true);
window.addEventListener('click', unlockAudio, true);
window.addEventListener('touchend', unlockAudio, true);
window.addEventListener('tm:volume', setAudioVolume);
const ui = createUI(root, level, game, stage);
const input = createInput(window);
const touch = createTouch(root, canvas);

const unsubscribe = game.on(event => {
  audio.onEvent(event);
  stage.onEvent(event);
  ui.onEvent(event);
});

if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __tm: { game, stage, level, ...game.debug } });
}

const resize = () => stage.resize();
window.addEventListener('resize', resize);
resize();

let lastTime = performance.now();
let frame = requestAnimationFrame(update);
function update(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  game.update(dt, touch.read(game.view, input.read()));
  audio.update(game.view, dt);
  stage.render(game.view, dt);
  ui.update(game.view, dt);
  frame = requestAnimationFrame(update);
}

import.meta.hot?.dispose(() => {
  cancelAnimationFrame(frame);
  input.dispose();
  touch.dispose();
  audio.dispose();
  window.removeEventListener('keydown', unlockAudio, true);
  window.removeEventListener('click', unlockAudio, true);
  window.removeEventListener('touchend', unlockAudio, true);
  window.removeEventListener('tm:volume', setAudioVolume);
  unsubscribe();
  window.removeEventListener('resize', resize);
  Reflect.deleteProperty(window, '__tm');
});
