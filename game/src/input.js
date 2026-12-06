// Keyboard and mouse, read as the game wants them: a thrust direction in world axes, a
// brake flag, one-shot actions (confirm, pause, mute, restart) and clicks with their place.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_AUTO = 16;

const THRUST_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let pendingActions = 0;
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    if (THRUST_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    held.add(event.code);
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') pendingActions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') pendingActions |= ACTION_PAUSE;
    if (event.code === 'KeyM') pendingActions |= ACTION_MUTE;
    if (event.code === 'KeyR') pendingActions |= ACTION_RESTART;
    if (event.code === 'KeyG') pendingActions |= ACTION_AUTO;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    });
    pendingActions |= ACTION_CONFIRM;
  });

  return {
    /** The thrust direction the held keys name: each axis -1, 0 or 1. */
    thrust() {
      let tx = 0;
      let ty = 0;
      for (const code of held) {
        const dir = THRUST_KEYS[code];
        if (dir) {
          tx += dir[0];
          ty += dir[1];
        }
      }
      return { tx: Math.max(-1, Math.min(1, tx)), ty: Math.max(-1, Math.min(1, ty)) };
    },
    /** Braking is its own key so a pilot can kill drift without thrusting backwards. */
    braking() {
      return held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyB');
    },
    /** One-shot actions since the last call; reading them clears them. */
    takeActions() {
      const actions = pendingActions;
      pendingActions = 0;
      return actions;
    },
    /** Clicks since the last call, in canvas pixels; reading them clears them. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
