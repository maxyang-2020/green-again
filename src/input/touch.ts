import type { DriveInput, GameView } from '../contracts';
import { onLang, t } from '../i18n';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const RADIUS = 56;

/**
 * Turns a stick push into tank controls. The camera always looks north, so pushing
 * towards a side of the screen means "go there". A light push only turns the machine,
 * which aims the bucket without driving into the heap.
 */
export function steer(x: number, y: number, yaw: number): { drive: number; turn: number } {
  const push = Math.min(1, Math.hypot(x, y));
  if (push < 0.18) return { drive: 0, turn: 0 };
  const off = Math.atan2(-x, -y) - yaw, error = Math.atan2(Math.sin(off), Math.cos(off));
  return { turn: clamp(error * 2.2, -1, 1), drive: push > 0.45 ? push * Math.max(0, Math.cos(error)) ** 2 : 0 };
}

/** Touch layer: drag anywhere to drive, two fingers to zoom, buttons to dig and unload. */
export function createTouch(root: HTMLElement, canvas: HTMLCanvasElement) {
  const layer = document.createElement('div');
  layer.className = 'touch-layer';
  layer.innerHTML = `<div class="stick-pad"></div><div class="stick"><i></i></div>
    <button class="t-unload"></button><button class="t-dig"></button>`;
  root.prepend(layer);
  const pad = layer.querySelector<HTMLElement>('.stick-pad')!, stick = layer.querySelector<HTMLElement>('.stick')!, knob = stick.firstElementChild as HTMLElement;
  const fingers = new Map<number, { x: number; y: number }>();
  let driver = -1, ox = 0, oy = 0, sx = 0, sy = 0, spread = 0, digHeld = false, digTap = false, unloadTap = false;

  const release = () => { driver = -1; sx = sy = 0; stick.classList.remove('on'); };
  function clear() { fingers.clear(); release(); spread = 0; digHeld = digTap = unloadTap = false; dig.classList.remove('down'); }
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault(); pad.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { release(); spread = gap(); return; }
    if (fingers.size > 2) return;
    driver = e.pointerId; ox = e.clientX; oy = e.clientY;
    stick.style.left = `${ox}px`; stick.style.top = `${oy}px`; knob.style.transform = ''; stick.classList.add('on');
  });
  pad.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    f.x = e.clientX; f.y = e.clientY;
    if (fingers.size === 2 && spread) {
      const now = gap();
      if (now > 10) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: Math.log(spread / now) * 1000, cancelable: true })); spread = now; }
    } else if (e.pointerId === driver) {
      const dx = e.clientX - ox, dy = e.clientY - oy, l = Math.hypot(dx, dy), k = l > RADIUS ? RADIUS / l : 1;
      sx = (dx * k) / RADIUS; sy = (dy * k) / RADIUS; knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    }
  });
  const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); if (fingers.size < 2) spread = 0; if (e.pointerId === driver) release(); };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pad.addEventListener(type, lift);

  const dig = layer.querySelector<HTMLButtonElement>('.t-dig')!, unload = layer.querySelector<HTMLButtonElement>('.t-unload')!;
  dig.addEventListener('pointerdown', (e) => { e.preventDefault(); dig.setPointerCapture(e.pointerId); digHeld = digTap = true; dig.classList.add('down'); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) dig.addEventListener(type, () => { digHeld = false; dig.classList.remove('down'); });
  unload.addEventListener('pointerdown', (e) => { e.preventDefault(); unloadTap = true; });
  const label = () => { dig.textContent = t('dig'); unload.textContent = t('unload'); };
  label(); onLang(label);
  layer.addEventListener('contextmenu', (e) => e.preventDefault());

  // Follow what the player really uses: laptops with touch screens still get keyboard hints.
  const setTouch = (on: boolean) => { if (root.classList.contains('touch') !== on) { root.classList.toggle('touch', on); clear(); } };
  const pointer = (e: PointerEvent) => { if (e.pointerType === 'touch') setTouch(true); };
  const key = (e: KeyboardEvent) => { if (/^(Key[WASDQEFU]|Arrow|Space)/.test(e.code)) setTouch(false); };
  const hidden = () => { if (document.hidden) clear(); };
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) root.classList.add('touch');
  window.addEventListener('pointerdown', pointer, true); window.addEventListener('keydown', key, true); window.addEventListener('blur', clear); document.addEventListener('visibilitychange', hidden);

  let live = false;
  return {
    /** Adds touch to the keyboard input of this frame. */
    read(view: Readonly<GameView>, keys: DriveInput): DriveInput {
      const on = view.phase === 'playing' && root.classList.contains('touch') && !root.classList.contains('shopping');
      if (on !== live) { live = on; layer.classList.toggle('on', on); layer.inert = !on; clear(); }
      if (!on) return keys;
      unload.classList.toggle('on', view.nearStation !== null && view.cargo > 0.5);
      const s = steer(sx, sy, view.vehicle.yaw), moving = driver >= 0 && Math.hypot(sx, sy) >= 0.18;
      const out = {
        drive: keys.drive || s.drive, turn: keys.turn || s.turn,
        // The bucket follows the stick, so bring the cab back in line with the tracks.
        swing: keys.swing || (moving ? clamp(-view.vehicle.swing * 2, -1, 1) : 0),
        dig: keys.dig || digHeld || digTap, unload: keys.unload || unloadTap,
      };
      digTap = unloadTap = false;
      return out;
    },
    dispose() { window.removeEventListener('pointerdown', pointer, true); window.removeEventListener('keydown', key, true); window.removeEventListener('blur', clear); document.removeEventListener('visibilitychange', hidden); layer.remove(); },
  };
}
