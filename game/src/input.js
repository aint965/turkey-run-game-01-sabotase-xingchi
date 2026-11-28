// Sabotase Dapur — input: named actions by intent, never raw key reads in
// gameplay code. Edge reads for discrete actions; a 0.15 s buffer in GAME
// time so a press a little early still fires (and freezes during pause or
// hit-stop). Keyboard and touch route through the same actions.

export const ACTION_MOVE = 'move';
export const ACTION_SPRINT = 'sprint';
export const ACTION_INTERACT = 'interact';
export const ACTION_CROUCH = 'crouch';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';
export const ACTION_CONFIRM = 'confirm';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: ACTION_SPRINT, ShiftRight: ACTION_SPRINT,
  KeyE: ACTION_INTERACT,
  KeyC: ACTION_CROUCH, ControlLeft: ACTION_CROUCH,
  KeyP: ACTION_PAUSE, Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
  Enter: ACTION_CONFIRM, Space: ACTION_CONFIRM,
};

export function createInput() {
  const held = new Set();
  const edge = new Set();
  const buffer = new Map(); // action -> game time of its latest press
  let clock = 0;
  let touchMove = { x: 0, z: 0, active: false };

  function onKey(e, down) {
    const a = KEYMAP[e.code];
    if (!a) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (down) {
      if (!held.has(a)) {
        edge.add(a);
        buffer.set(a, clock);
      }
      held.add(a);
    } else {
      held.delete(a);
    }
  }
  const kd = (e) => onKey(e, true);
  const ku = (e) => onKey(e, false);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);

  return {
    update(dt) {
      clock += dt;
    },
    // Movement vector: keyboard keys or the touch joystick.
    axis() {
      let x = 0, z = 0;
      if (held.has('left')) x -= 1;
      if (held.has('right')) x += 1;
      if (held.has('up')) z -= 1;
      if (held.has('down')) z += 1;
      if (touchMove.active) { x += touchMove.x; z += touchMove.z; }
      const len = Math.hypot(x, z);
      if (len > 1) { x /= len; z /= len; }
      return { x, z, active: len > 0.05 };
    },
    sprinting() { return held.has(ACTION_SPRINT) || touchMove.sprint; },
    interacting() { return held.has(ACTION_INTERACT) || touchMove.interact; },
    crouching() { return held.has(ACTION_CROUCH) || touchMove.crouch; },
    takeEdge(action) {
      if (edge.has(action)) { edge.delete(action); return true; }
      return false;
    },
    // A press buffered within the last 0.15 s of game time; consumed once.
    consumeBuffered(action, windowS = 0.15) {
      const t = buffer.get(action);
      if (t === undefined || clock - t > windowS) return false;
      buffer.delete(action);
      return true;
    },
    clear() {
      edge.clear();
      buffer.clear();
      touchMove = { x: 0, z: 0, active: false };
    },
    setTouchMove(x, z, active) {
      touchMove.x = x; touchMove.z = z; touchMove.active = active;
    },
    setTouchButton(name, down) {
      touchMove[name] = down;
      if (down) {
        edge.add(name);
        buffer.set(name, clock);
      }
    },
    get clock() { return clock; },
  };
}
