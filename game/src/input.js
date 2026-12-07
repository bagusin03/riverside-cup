// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (pass,
// start, pause) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. The mouse aims passes and shots: a click
// passes toward the click point, and the cursor position aims a charged shot.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PASS = new Set(['KeyJ', 'KeyX']);
const SHOOT = new Set(['KeyK']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

/** `toLogical` converts client pixels to the game's logical coordinates. */
export function createInput(target, toLogical) {
  const keys = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootReleased = false;
  let mouseX = 640; let mouseY = 364;
  let mouseDown = false;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code) || RIGHT.has(event.code) || UP.has(event.code) || DOWN.has(event.code)) {
      keys.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SHOOT.has(event.code)) {
      shootHeld = true;
    } else if (SPRINT.has(event.code)) {
      keys.add(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (SHOOT.has(event.code)) {
      if (shootHeld) shootReleased = true;
      shootHeld = false;
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    shootHeld = false;
  });
  target.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouseX = p.x; mouseY = p.y;
  });
  target.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouseX = p.x; mouseY = p.y;
    mouseDown = true;
    actions |= ACTION_CONFIRM;
    if (event.button === 0) actions |= ACTION_PASS;
  });
  window.addEventListener('pointerup', () => { mouseDown = false; });

  function direction() {
    const left = [...LEFT].some((c) => keys.has(c));
    const right = [...RIGHT].some((c) => keys.has(c));
    const up = [...UP].some((c) => keys.has(c));
    const down = [...DOWN].some((c) => keys.has(c));
    return { dx: (right ? 1 : 0) - (left ? 1 : 0), dy: (down ? 1 : 0) - (up ? 1 : 0) };
  }

  return {
    direction,
    sprint() { return [...SPRINT].some((c) => keys.has(c)); },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True while the shoot key is held; takeShootReleased() reports a release once. */
    shootHeld() { return shootHeld; },
    takeShootReleased() {
      const r = shootReleased;
      shootReleased = false;
      return r;
    },
    aim() { return { x: mouseX, y: mouseY }; },
  };
}
