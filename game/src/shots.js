// The screenshot scenes behind ?shot=start|encounter|return|end. Each one
// plays the real rules forward from a fresh world, steered by an autopilot
// that walks the pass with the world's own pathfinding, reads the stone,
// takes the gear and fights what bars the way — so the frame is what a real
// run looks like, and the same seed always gives the same frame.
import { FOES } from './config.js';
import { isOpenFloor, regionAt } from './gen.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const MAX_TURNS = 4000;

/** The nearest living foe to the adventurer, or null when none lives. */
function nearestFoe(world) {
  const p = world.state.player;
  let best = null;
  let bestDist = Infinity;
  for (const foe of world.pass.foes) {
    if (foe.hp <= 0) continue;
    const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = foe;
    }
  }
  return best;
}

/** A walkable tile inside a region, found by a fixed scan (never water or rock). */
function roomFloorTile(world, region) {
  const { grid } = world.pass;
  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < grid[0].length; x += 1) {
      if (regionAt(x, y) === region && isOpenFloor(grid[y][x])) return { x, y };
    }
  }
  return null;
}

/**
 * One autopilot turn toward (tx, ty): drink when hurt and carrying a tonic,
 * strike a foe on the next step, else walk the path. Returns 'ok' when a
 * turn was taken, 'stuck' when the goal cannot be reached, 'over' when the
 * run ended. With `careful` false the autopilot is reckless: it never
 * drinks (the death scene). A healthy adventurer clears a foe at its
 * shoulder before walking on; a hurt one keeps moving for the door.
 */
function stepToward(world, tx, ty, careful = true) {
  const { state } = world;
  if (state.phase !== 'playing') return 'over';
  if (careful && state.player.hp <= 10 && state.gear.tonics > 0) {
    world.step({ kind: 'drink' });
    return state.phase === 'playing' ? 'ok' : 'over';
  }
  const foe = nearestFoe(world);
  if (careful && foe && state.player.hp > 10) {
    // A foe at your shoulder is cleared before walking on, so a chaser
    // at your heels does not keep biting while you climb.
    const dist = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
    if (dist === 1) {
      const dx = Math.sign(foe.x - state.player.x);
      const dy = Math.sign(foe.y - state.player.y);
      if (Math.abs(foe.x - state.player.x) >= Math.abs(foe.y - state.player.y)) {
        world.step({ dx, dy: 0 });
      } else {
        world.step({ dx: 0, dy });
      }
      return state.phase === 'playing' ? 'ok' : 'over';
    }
  }
  const path = world.findPath(tx, ty);
  if (!path) {
    // No way through: strike a foe that bars the way, if one is at hand;
    // otherwise the goal is unreachable — say so, do not wander after it.
    if (foe && Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y) === 1) {
      const dx = Math.sign(foe.x - state.player.x);
      const dy = Math.sign(foe.y - state.player.y);
      if (Math.abs(foe.x - state.player.x) >= Math.abs(foe.y - state.player.y)) {
        world.step({ dx, dy: 0 });
      } else {
        world.step({ dx: 0, dy });
      }
      return state.phase === 'playing' ? 'ok' : 'over';
    }
    return 'stuck';
  }
  if (path.length === 0) return 'ok';
  world.step(path[0]);
  return state.phase === 'playing' ? 'ok' : 'over';
}

/**
 * Walk the autopilot to (tx, ty) — or to a tile beside it, for a stone or a
 * shrine you stand next to, never on. With `exact` the goal is the tile
 * itself (an item or a relic you step on to take). Returns false when no
 * neighbour can be reached at all, so a blocked goal ends the drive
 * instead of wandering.
 */
function driveTo(world, tx, ty, limit = 600, careful = true, exact = false) {
  const goals = exact
    ? [{ x: tx, y: ty }]
    : [
      { x: tx, y: ty },
      { x: tx, y: ty - 1 },
      { x: tx, y: ty + 1 },
      { x: tx - 1, y: ty },
      { x: tx + 1, y: ty },
    ];
  for (const goal of goals) {
    if (world.state.player.x === goal.x && world.state.player.y === goal.y) return true;
    if (!world.findPath(goal.x, goal.y)) continue;
    for (let i = 0; i < limit && world.state.phase === 'playing'; i += 1) {
      if (world.state.player.x === goal.x && world.state.player.y === goal.y) return true;
      const r = stepToward(world, goal.x, goal.y, careful);
      if (r === 'over') return false;
      if (r === 'stuck') break; // this neighbour is barred: try the next one
    }
    if (world.state.player.x === goal.x && world.state.player.y === goal.y) return true;
  }
  return false;
}

/**
 * Play the whole quest through: read the stone, take the gear on the way,
 * finish the quest, and walk home — the same route a careful player takes.
 * Returns true when the quest is done and the adventurer is on the way back.
 */
export function playQuest(world) {
  const { pass } = world;
  // The carved stone first: the true clue names the quest's region.
  if (pass.stone) {
    driveTo(world, pass.stone.x, pass.stone.y);
    if (world.state.phase === 'playing') world.step({ kind: 'interact' });
  }
  // The gear, nearest first (the rope before the Chasm), with the tonics
  // on the way — an autopilot that never heals dies early. Gear is stepped
  // on to take it, so each drive aims at the tile itself.
  const gear = [...pass.items]
    .filter((item) => !(item.kind === 'tonic' && regionAt(item.x, item.y) > 5))
    .sort((a, b) => regionAt(a.x, a.y) - regionAt(b.x, b.y));
  for (const item of gear) {
    if (world.state.phase !== 'playing') return false;
    if (world.state.gear[item.kind]) continue;
    driveTo(world, item.x, item.y, 600, true, true);
  }
  // The quest itself.
  if (pass.questKey === 'beast') {
    for (let i = 0; i < 600 && world.state.phase === 'playing' && !world.state.questDone; i += 1) {
      const beast = world.pass.foes.find((f) => f.type === 'beast' && f.hp > 0);
      if (!beast) return false;
      if (stepToward(world, beast.x, beast.y) === 'over') return false;
    }
  } else if (pass.questKey === 'curse') {
    driveTo(world, pass.shrine.x, pass.shrine.y);
    if (world.state.phase === 'playing') world.step({ kind: 'interact' });
  } else if (pass.relic) {
    driveTo(world, pass.relic.x, pass.relic.y, 600, true, true);
  }
  return world.state.questDone;
}

/**
 * Set `world` to the named scene (start, encounter, return or end; any other
 * name is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  world.startGame();
  if (name === 'encounter') {
    // Read the stone, take the tonic and the torch, then close with the
    // nearest wolf and strike it once: the moment of the tactical choice —
    // a wounded wolf at your shoulder, a tonic in your pack.
    const { pass } = world;
    if (pass.stone) {
      driveTo(world, pass.stone.x, pass.stone.y);
      if (world.state.phase === 'playing') world.step({ kind: 'interact' });
    }
    const tonic = pass.items.find((it) => it.kind === 'tonic');
    if (tonic) driveTo(world, tonic.x, tonic.y, 600, true, true);
    const torch = pass.items.find((it) => it.kind === 'torch');
    if (torch) driveTo(world, torch.x, torch.y, 600, true, true);
    for (let i = 0; i < 800 && world.state.phase === 'playing'; i += 1) {
      const foe = nearestFoe(world);
      if (!foe) break;
      const dist = Math.abs(foe.x - world.state.player.x) + Math.abs(foe.y - world.state.player.y);
      if (dist === 1) {
        // Struck once already: the choice is live, stop here.
        if (foe.hp < FOES[foe.type].hp) break;
        const dx = Math.sign(foe.x - world.state.player.x);
        const dy = Math.sign(foe.y - world.state.player.y);
        if (Math.abs(foe.x - world.state.player.x) >= Math.abs(foe.y - world.state.player.y)) {
          world.step({ dx, dy: 0 });
        } else {
          world.step({ dx: 0, dy });
        }
        continue;
      }
      if (stepToward(world, foe.x, foe.y) !== 'ok') break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    // Play the quest through, then walk home and stop in the Frozen Tarn
    // (region 5): the changed pass is on screen — rubble, fresh wolves,
    // and the storm the mountain raised behind you.
    if (!playQuest(world)) return { screen: SCREEN_PLAY };
    const spot = roomFloorTile(world, 5);
    if (!spot) return { screen: SCREEN_PLAY };
    for (let i = 0; i < 1500 && world.state.phase === 'playing'; i += 1) {
      if (world.playerRegion() === 5) break;
      if (stepToward(world, spot.x, spot.y) !== 'ok') break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A hurried run: seek every foe, never drink, never mind the cold.
    // Death ends the run, and the run reports its outcome.
    for (let i = 0; i < MAX_TURNS && world.state.phase === 'playing'; i += 1) {
      const foe = nearestFoe(world);
      if (foe) {
        if (stepToward(world, foe.x, foe.y, false) !== 'ok') break;
        continue;
      }
      // Nothing left to fight: stand in the Frozen Tarn and let the cold finish it.
      const spot = roomFloorTile(world, 5);
      if (!spot) break;
      if (world.playerRegion() !== 5) {
        if (stepToward(world, spot.x, spot.y, false) !== 'ok') break;
      } else {
        world.step({ kind: 'wait' });
      }
    }
    return { screen: world.state.phase === 'playing' ? SCREEN_PLAY : SCREEN_OVER };
  }
  return { screen: SCREEN_TITLE };
}
