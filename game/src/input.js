// Keyboard and pointer input. Held keys give a move direction (one step per
// keypress: a roguelike moves one turn at a time, so a held key repeats at the
// key's own rate and each repeat is one turn); one-shot presses (confirm,
// pause, use, drink, wait, restart, new seed) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_USE = 4;
export const ACTION_DRINK = 8;
export const ACTION_WAIT = 16;
export const ACTION_RESTART = 32;
export const ACTION_NEW_SEED = 64;

const MOVES = {
  ArrowUp: { dx: 0, dy: -1 },
  KeyW: { dx: 0, dy: -1 },
  KeyK: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyS: { dx: 0, dy: 1 },
  KeyJ: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  KeyA: { dx: -1, dy: 0 },
  KeyH: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
  KeyL: { dx: 1, dy: 0 },
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const USE = new Set(['KeyE']);
const DRINK = new Set(['KeyQ']);
const WAIT = new Set(['Period']);
const RESTART = new Set(['KeyR']);
const NEW_SEED = new Set(['KeyN']);

export function createInput(target) {
  let actions = 0;
  const queuedMoves = [];

  window.addEventListener('keydown', (event) => {
    const move = MOVES[event.code];
    if (move) {
      queuedMoves.push(move);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (USE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_USE;
    } else if (DRINK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DRINK;
    } else if (WAIT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_WAIT;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (NEW_SEED.has(event.code)) {
      if (!event.repeat) actions |= ACTION_NEW_SEED;
    } else return;
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: drop the queue on blur.
  window.addEventListener('blur', () => {
    queuedMoves.length = 0;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The next queued move, or null when none is waiting. */
    takeMove() {
      return queuedMoves.shift() ?? null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
