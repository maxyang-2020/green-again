import type { DriveInput } from '../contracts';

const controls = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'KeyQ', 'KeyE', 'Space', 'KeyF',
]);

export function createInput(target: Window): { read(): DriveInput; dispose(): void } {
  const held = new Set<string>();
  let digPressed = false;
  let unloadPressed = false;

  function clear() {
    held.clear();
    digPressed = false;
    unloadPressed = false;
  }

  function isEditing(event: KeyboardEvent) {
    return Boolean((event.target as Element | null)?.closest?.(
      // Buttons on the title, pause and ending screens keep their native Space key.
      'input, textarea, select, .screen button, [contenteditable]:not([contenteditable="false"])',
    ));
  }

  function keydown(event: KeyboardEvent) {
    if (!controls.has(event.code) || event.altKey || event.ctrlKey || event.metaKey || isEditing(event)) return;
    event.preventDefault();
    if (event.repeat && !held.has(event.code)) return;
    if (!held.has(event.code)) {
      if (event.code === 'Space') digPressed = true;
      if (event.code === 'KeyF') unloadPressed = true;
    }
    held.add(event.code);
  }

  function keyup(event: KeyboardEvent) {
    if (held.delete(event.code) || (event.code === 'Space' && !isEditing(event))) {
      event.preventDefault();
    }
  }

  function visibilityChanged() {
    if (target.document.hidden) clear();
  }

  const has = (...codes: string[]) => Number(codes.some(code => held.has(code)));
  target.addEventListener('keydown', keydown, true);
  target.addEventListener('keyup', keyup, true);
  target.addEventListener('blur', clear);
  target.document.addEventListener('visibilitychange', visibilityChanged);

  return {
    read() {
      const input = {
        drive: has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'),
        turn: has('KeyA', 'ArrowLeft') - has('KeyD', 'ArrowRight'),
        swing: has('KeyQ') - has('KeyE'),
        dig: digPressed || held.has('Space'),
        unload: unloadPressed || held.has('KeyF'),
      };
      digPressed = false;
      unloadPressed = false;
      return input;
    },
    dispose() {
      target.removeEventListener('keydown', keydown, true);
      target.removeEventListener('keyup', keyup, true);
      target.removeEventListener('blur', clear);
      target.document.removeEventListener('visibilitychange', visibilityChanged);
      clear();
    },
  };
}
