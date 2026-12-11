// Boot and the one loop: input is read every frame, and each queued move or
// action is one keyboard turn. The game moves between four screens: title,
// play, paused and game over. A new seed is a new mountain; the same seed is
// the same pass, the same quest and the same foes.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import {
  ACTION_CONFIRM, ACTION_DRINK, ACTION_NEW_SEED, ACTION_PAUSE, ACTION_RESTART, ACTION_USE, ACTION_WAIT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Repaint on every animation frame, and on resize too: a window resize
  // after load resets the canvas, and only a later frame restores the
  // scene — a headless screenshot must not catch the gap.
  function paint() {
    renderer.draw(world, scene.screen, 0);
    requestAnimationFrame(paint);
  }
  window.addEventListener('resize', () => renderer.draw(world, scene.screen, 0));
  paint();
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.startGame();
    screen = SCREEN_PLAY;
    announce(`Playing. Seed ${world.state.seed}. ${world.questText()}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const report = world.outcomeReport();
    if (world.state.phase === 'won' && world.state.turns > best) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(report.outcome);
  }

  function restart(sameSeed) {
    const nextSeed = sameSeed ? world.state.seed : Math.floor(Math.random() * 4294967296);
    world.reset(nextSeed);
    startGame();
    announce(`A new mountain. Seed ${nextSeed}.`);
  }

  function frame() {
    requestAnimationFrame(frame);
    const move = input.takeMove();
    const actions = input.takeActions();

    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) restart(false);
      else if (actions & ACTION_RESTART) restart(true);
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        restart(true);
      } else if (actions & ACTION_NEW_SEED) {
        restart(false);
      } else if (actions & ACTION_USE) {
        world.step({ kind: 'interact' });
      } else if (actions & ACTION_DRINK) {
        world.step({ kind: 'drink' });
      } else if (actions & ACTION_WAIT) {
        world.step({ kind: 'wait' });
      } else if (move) {
        world.step(move);
      }
      if (world.state.phase === 'won' || world.state.phase === 'dead') endGame();
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the mountain move unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
