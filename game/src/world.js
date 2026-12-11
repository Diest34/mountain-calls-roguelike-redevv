// The game's rules and state, with no drawing and no browser in it: the pass,
// the adventurer, the foes, the gear, the quest and the changed return. step()
// advances one keyboard turn and returns what happened as bit flags, so the
// caller can react without the world knowing about screens or sound.
import { COLD_REGION, COLD_TURNS, DARK_REGION, FOES, GEAR, PLAYER, REGIONS, TILE } from './config.js';
import { generatePass, regionAt, blocksWalking } from './gen.js';
import { createRandom } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_QUEST = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_COLD = 64;
export const EVENT_CHANGE = 128;

/** The four move directions, in the order the autopilot tries them. */
export const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
];

function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * Create the run for `seed`: the pass is generated, the adventurer stands at
 * the Trailhead, and exactly one quest is set. The same seed always builds
 * the same run.
 */
export function createWorld(seed) {
  const random = createRandom(seed);
  const pass = generatePass(seed, random);

  const state = {
    seed,
    phase: 'title', // title | playing | won | dead
    player: { x: pass.playerStart.x, y: pass.playerStart.y, hp: PLAYER.hp, maxHp: PLAYER.hp },
    gear: { torch: false, cloak: false, rope: false, sword: false, shield: false, tonics: 0 },
    questDone: false,
    changed: false,
    stoneRead: false,
    turns: 0,
    kills: 0,
    regionsVisited: new Set([1]),
    log: [],
    deathCause: '',
    coldCounter: 0,
    storm: false,
    prompted: false, // a foe at your shoulder has already been announced
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 8) state.log.shift();
  }

  function tileAt(x, y) {
    return pass.grid[y][x];
  }

  function foeAt(x, y) {
    for (const foe of pass.foes) if (foe.hp > 0 && foe.x === x && foe.y === y) return foe;
    return null;
  }

  function playerRegion() {
    return regionAt(state.player.x, state.player.y);
  }

  function attackValue() {
    return PLAYER.attack + (state.gear.sword ? 2 : 0);
  }

  function defenceValue() {
    return PLAYER.defence + (state.gear.shield ? 1 : 0);
  }

  function regionName(id) {
    return REGIONS[id - 1].name;
  }

  /** The quest's one-line text for the panel. */
  function questText() {
    return `${pass.quest.verb} — ${pass.quest.noun} in ${regionName(pass.targetRegion)} (region ${pass.targetRegion})`;
  }

  /** The clue's text for the panel: a hint until the carved stone is read. */
  function clueText() {
    return state.stoneRead ? pass.clue : pass.clueHint;
  }

  /** The gear the adventurer carries, for the panel. */
  function gearList() {
    const out = [];
    if (state.gear.torch) out.push('Torch');
    if (state.gear.cloak) out.push('Warm Cloak');
    if (state.gear.rope) out.push('Rope');
    if (state.gear.sword) out.push('Frostbrand Sword');
    if (state.gear.shield) out.push('Stone Shield');
    if (state.gear.tonics > 0) out.push(`Tonic x${state.gear.tonics}`);
    return out.length > 0 ? out : ['nothing yet'];
  }

  /** The run's end report: the outcome, and what the run amounted to. */
  function outcomeReport() {
    const visited = [...state.regionsVisited].sort((a, b) => a - b);
    return {
      outcome: state.phase === 'won'
        ? `You return to the Trailhead. ${pass.quest.verb} — done. The mountain lets you go.`
        : `You died: ${state.deathCause}.`,
      quest: state.questDone ? `${pass.quest.verb} — done` : `${pass.quest.verb} — unfinished`,
      turns: state.turns,
      kills: state.kills,
      regions: visited,
      gear: gearList(),
      seed: state.seed,
    };
  }

  function die(cause) {
    state.deathCause = cause;
    state.phase = 'dead';
    log(`You died: ${cause}.`);
  }

  function hurtPlayer(amount, cause) {
    state.player.hp -= amount;
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      die(cause);
    }
  }

  /** The pass changes on the way back: rubble falls, fresh wolves move in, a storm rises. */
  function changePass() {
    if (state.changed) return;
    state.changed = true;
    state.storm = true;
    for (const spot of pass.rubbleSpots) {
      // Rubble never falls on the adventurer or a living foe.
      if (spot.x === state.player.x && spot.y === state.player.y) continue;
      if (pass.foes.some((f) => f.hp > 0 && f.x === spot.x && f.y === spot.y)) continue;
      pass.grid[spot.y][spot.x] = TILE.rubble;
    }
    for (const spot of pass.wolfSpots) {
      pass.foes.push({ type: 'wolf', x: spot.x, y: spot.y, hp: FOES.wolf.hp, maxHp: FOES.wolf.hp, region: regionAt(spot.x, spot.y) });
    }
    log('The mountain stirs! Rockfall blocks the old way — the pass has changed.');
  }

  function completeQuest() {
    state.questDone = true;
    log(`Quest done: ${pass.quest.verb}. Now get back to the Trailhead (region 1).`);
    changePass();
  }

  function pickUp(item) {
    const def = GEAR[item.kind];
    if (item.kind === 'tonic') {
      state.gear.tonics += 1;
      log(`You take a Mountain Tonic. (${state.gear.tonics} carried)`);
    } else {
      state.gear[item.kind] = true;
      log(`You take the ${def.name} — ${def.blurb}.`);
    }
    pass.grid[item.y][item.x] = TILE.floor;
    pass.items.splice(pass.items.indexOf(item), 1);
  }

  function attackFoe(foe) {
    const damage = attackValue();
    foe.hp -= damage;
    log(`You strike the ${FOES[foe.type].name} for ${damage}.`);
    if (foe.hp <= 0) {
      foe.hp = 0;
      state.kills += 1;
      if (foe.type === 'beast' && pass.questKey === 'beast') {
        log('The Beast of the Call falls. The pass is quiet.');
        completeQuest();
        return EVENT_KILL | EVENT_QUEST;
      }
      log(`You slay the ${FOES[foe.type].name}.`);
      return EVENT_KILL;
    }
    return 0;
  }

  /** One foe's turn: attack when adjacent, else close in on the adventurer. */
  function foeTurn(foe) {
    if (foe.hp <= 0 || state.phase !== 'playing') return 0;
    const p = state.player;
    const dist = manhattan(foe.x, foe.y, p.x, p.y);
    if (dist === 1) {
      const damage = Math.max(1, FOES[foe.type].attack - defenceValue());
      const foeName = FOES[foe.type].name;
      hurtPlayer(damage, foeName.startsWith('the ') ? `slain by ${foeName}` : `slain by a ${foeName}`);
      log(`The ${FOES[foe.type].name} hits you for ${damage}.`);
      return EVENT_HIT;
    }
    const def = FOES[foe.type];
    if (dist > def.notice) return 0;
    // A foe will not leave its own region: the wolves keep to the Pinewood,
    // the bandits to the Chasm. A doorway is a way out of a fight.
    const steps = def.kind === 'charger' && (foe.x === p.x || foe.y === p.y) && dist <= 4 ? 2 : 1;
    for (let s = 0; s < steps; s += 1) {
      const dx = Math.sign(p.x - foe.x);
      const dy = Math.sign(p.y - foe.y);
      const options = Math.abs(p.x - foe.x) >= Math.abs(p.y - foe.y)
        ? [{ dx, dy: 0 }, { dx: 0, dy }]
        : [{ dx: 0, dy }, { dx, dy: 0 }];
      let moved = false;
      for (const step of options) {
        const nx = foe.x + step.dx;
        const ny = foe.y + step.dy;
        if (step.dx === 0 && step.dy === 0) continue;
        if (regionAt(nx, ny) !== foe.region) continue;
        if (blocksWalking(tileAt(nx, ny), false) || foeAt(nx, ny)) continue;
        if (nx === p.x && ny === p.y) continue;
        foe.x = nx;
        foe.y = ny;
        moved = true;
        break;
      }
      if (!moved) break;
      if (manhattan(foe.x, foe.y, p.x, p.y) === 1) break;
    }
    return 0;
  }

  function endTurn() {
    state.turns += 1;
    // The cold bites in the Frozen Tarn without the cloak.
    if (playerRegion() === COLD_REGION && !state.gear.cloak) {
      state.coldCounter += 1;
      if (state.coldCounter >= COLD_TURNS) {
        state.coldCounter = 0;
        hurtPlayer(1, 'frozen in the Frozen Tarn');
        if (state.phase === 'dead') return EVENT_COLD | EVENT_OVER;
        log('The cold bites you. (-1 HP)');
      }
    }
    for (const foe of pass.foes) {
      if (state.phase !== 'playing') break;
      foeTurn(foe);
    }
    if (state.phase !== 'playing') return EVENT_OVER;
    // A foe at your shoulder is a choice: strike, drink, or give ground.
    // Announced once per adjacency, not every turn, so the log stays readable.
    let adjacent = false;
    for (const foe of pass.foes) {
      if (foe.hp > 0 && manhattan(foe.x, foe.y, state.player.x, state.player.y) === 1) {
        adjacent = true;
        break;
      }
    }
    if (adjacent && !state.prompted) {
      state.prompted = true;
      const foe = pass.foes.find((f) => f.hp > 0 && manhattan(f.x, f.y, state.player.x, state.player.y) === 1);
      log(`A ${FOES[foe.type].name} bars the pass — attack (bump), drink a tonic (Q), or give ground.`);
    } else if (!adjacent) {
      state.prompted = false;
    }
    return 0;
  }

  /**
   * One keyboard turn. `action` is {dx,dy} to move, or {kind} for
   * 'wait' | 'drink' | 'interact'. Returns what happened as bit flags.
   */
  function step(action) {
    if (state.phase !== 'playing') return 0;
    let events = 0;
    const p = state.player;

    if (action.kind === 'wait') {
      log('You wait, listening to the mountain.');
    } else if (action.kind === 'drink') {
      if (state.gear.tonics <= 0) log('You carry no tonic.');
      else if (p.hp >= p.maxHp) log('You are already hale.');
      else {
        state.gear.tonics -= 1;
        p.hp = Math.min(p.maxHp, p.hp + 8);
        log(`You drink a tonic. (+8 HP, ${p.hp}/${p.maxHp})`);
        events |= EVENT_PICKUP;
      }
    } else if (action.kind === 'interact') {
      let used = false;
      for (const dir of [...DIRS, { dx: 0, dy: 0 }]) {
        const x = p.x + dir.dx;
        const y = p.y + dir.dy;
        if (tileAt(x, y) === TILE.stone && !state.stoneRead) {
          state.stoneRead = true;
          log(`The carved stone reads: ${pass.clue}`);
          used = true;
          break;
        }
        if (tileAt(x, y) === TILE.shrine && pass.questKey === 'curse' && !state.questDone) {
          log('You speak the breaking words. The curse lifts like smoke.');
          completeQuest();
          events |= EVENT_QUEST;
          used = true;
          break;
        }
      }
      if (!used) log('Nothing here answers you.');
    } else {
      const nx = p.x + action.dx;
      const ny = p.y + action.dy;
      const foe = foeAt(nx, ny);
      if (foe) {
        events |= attackFoe(foe);
      } else if (blocksWalking(tileAt(nx, ny), state.gear.rope)) {
        if (tileAt(nx, ny) === TILE.chasm) log('The chasm is too wide — you need a rope.');
        else if (tileAt(nx, ny) === TILE.water) log('The tarn is too deep to wade.');
      } else {
        p.x = nx;
        p.y = ny;
        state.regionsVisited.add(playerRegion());
        const item = pass.items.find((it) => it.x === nx && it.y === ny);
        if (item) {
          pickUp(item);
          events |= EVENT_PICKUP;
        }
        if (tileAt(nx, ny) === TILE.relic && pass.questKey === 'relic' && !state.questDone) {
          log('You lift the Sunken Relic. It is warm as a coal.');
          pass.grid[ny][nx] = TILE.floor;
          completeQuest();
          events |= EVENT_QUEST;
        }
      }
    }

    if (state.phase === 'playing') events |= endTurn();
    if (state.phase === 'playing' && state.questDone && playerRegion() === 1) {
      state.phase = 'won';
      log('You are home. The mountain lets you go.');
      events |= EVENT_WIN | EVENT_OVER;
    }
    if (state.phase === 'dead') events |= EVENT_OVER;
    return events;
  }

  /**
   * A path from the adventurer to (tx, ty) as a list of steps, or null when
   * none exists. First it goes around the foes where it can; only when no
   * clear way exists does it go through one (a doorway), and the caller
   * attacks when the next step holds a foe. A foe in the way is also worth
   * striking when the detour around it is long, so a moving blocker cannot
   * stall the climb by stepping into each new route. The chasm is crossed
   * only with a rope. Plain breadth-first search, so a step costs almost
   * nothing.
   */
  function findPath(tx, ty) {
    const clear = bfs(tx, ty, true);
    const direct = bfs(tx, ty, false);
    if (!clear) return direct;
    if (!direct) return clear;
    if (direct.length + 2 <= clear.length) return direct;
    return clear;
  }

  function bfs(tx, ty, avoidFoes) {
    const start = { x: state.player.x, y: state.player.y };
    if (start.x === tx && start.y === ty) return [];
    const key = (x, y) => `${x},${y}`;
    const prev = new Map([[key(start.x, start.y), null]]);
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {
      const cur = queue[head];
      for (const dir of DIRS) {
        const nx = cur.x + dir.dx;
        const ny = cur.y + dir.dy;
        if (nx < 0 || ny < 0 || nx >= pass.cols || ny >= pass.rows) continue;
        if (blocksWalking(tileAt(nx, ny), state.gear.rope)) continue;
        if (avoidFoes && foeAt(nx, ny)) continue;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        prev.set(k, cur);
        if (nx === tx && ny === ty) {
          const steps = [];
          let node = { x: nx, y: ny };
          while (!(node.x === start.x && node.y === start.y)) {
            const from = prev.get(key(node.x, node.y));
            steps.unshift({ dx: node.x - from.x, dy: node.y - from.y });
            node = from;
          }
          return steps;
        }
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  function startGame() {
    state.phase = 'playing';
    log(`Seed ${seed}. ${pass.quest.verb} — ${pass.quest.noun}.`);
    log(pass.clueHint);
    log('Arrows / WASD / HJKL move. E use. Q drink. . wait. R restart.');
  }

  function reset(newSeed) {
    const fresh = createWorld(newSeed ?? seed);
    Object.assign(state, fresh.state);
    // The pass is rebuilt, not shared: the grid and lists come fresh.
    Object.assign(pass, fresh.pass);
  }

  log(`Seed ${seed}. ${pass.quest.verb} — ${pass.quest.noun}.`);
  return {
    state, pass, step, startGame, reset, findPath,
    tileAt, foeAt, playerRegion, questText, clueText, gearList, outcomeReport,
    regionName, attackValue, defenceValue,
  };
}
