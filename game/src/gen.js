// The seeded mountain pass: nine connected regions, the quest, the clue, the
// gear and the foes, all from one seed. Nothing here draws or reads input: it
// builds the grid and the lists the world then plays on.
import { COLD_REGION, DARK_REGION, CHASM_REGION, FOES, GEAR, QUEST_REGIONS, QUESTS, REGIONS, ROOM, TILE } from './config.js';
import { pick, roll, shuffle } from './random.js';

/** The room's rectangle on the grid, for region `id` (1 to 9). */
export function roomRect(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  const x0 = ROOM.border + col * (ROOM.w + ROOM.gap);
  const y0 = ROOM.border + row * (ROOM.h + ROOM.gap);
  return { x0, y0, x1: x0 + ROOM.w - 1, y1: y0 + ROOM.h - 1 };
}

/** Which region a grid cell belongs to (door tiles count as the room above/left). */
export function regionAt(x, y) {
  const col = x <= ROOM.border + ROOM.w - 1 ? 0 : x <= ROOM.border + ROOM.w + ROOM.gap + ROOM.w - 1 ? 1 : 2;
  const row = y <= ROOM.border + ROOM.h - 1 ? 0 : y <= ROOM.border + ROOM.h + ROOM.gap + ROOM.h - 1 ? 1 : 2;
  return row * 3 + col + 1;
}

/** Whether a tile blocks walking (the chasm opens only to a rope-carrier). */
export function blocksWalking(tile, hasRope) {
  if (tile === TILE.wall || tile === TILE.tree || tile === TILE.peak || tile === TILE.water) return true;
  if (tile === TILE.stone || tile === TILE.shrine || tile === TILE.rubble) return true;
  if (tile === TILE.chasm) return !hasRope;
  return false;
}

/** Whether a tile is open floor a foe or an item can stand on. */
export function isOpenFloor(tile) {
  return tile === TILE.floor || tile === TILE.grass || tile === TILE.snow;
}

function makeGrid(cols, rows, fill) {
  const grid = [];
  for (let y = 0; y < rows; y += 1) grid.push(new Array(cols).fill(fill));
  return grid;
}

function tileAt(grid, x, y) {
  if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) return TILE.wall;
  return grid[y][x];
}

/**
 * Generate the pass for `seed`. Returns the grid, the rooms and doors, the
 * quest (exactly one), the true clue, the gear and foes, and the spots the
 * return journey changes. The same seed always builds the same pass.
 */
export function generatePass(seed, random) {
  const cols = ROOM.border * 2 + ROOM.w * 3 + ROOM.gap * 2;
  const rows = ROOM.border * 2 + ROOM.h * 3 + ROOM.gap * 2;
  const grid = makeGrid(cols, rows, TILE.wall);
  const doors = [];

  // Carve the nine rooms, each in its theme's floor.
  for (const region of REGIONS) {
    const { x0, y0, x1, y1 } = roomRect(region.id);
    const floor = region.theme === 'snow' ? TILE.snow : region.theme === 'meadow' ? TILE.grass : TILE.floor;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (floor === TILE.grass) grid[y][x] = random() < 0.3 ? TILE.grass : TILE.floor;
        else grid[y][x] = floor;
      }
    }
  }

  // Cut one door through each wall between neighbouring rooms (right and down).
  for (const region of REGIONS) {
    const { x0, y0, x1, y1 } = roomRect(region.id);
    const col = (region.id - 1) % 3;
    const row = Math.floor((region.id - 1) / 3);
    if (col < 2) {
      const dy = y0 + roll(random, ROOM.h);
      grid[dy][x1 + 1] = TILE.door;
      grid[dy][x1 + 2] = TILE.door;
      doors.push({ x: x1 + 1, y: dy, from: region.id, to: region.id + 1 });
      doors.push({ x: x1 + 2, y: dy, from: region.id, to: region.id + 1 });
    }
    if (row < 2) {
      const dx = x0 + roll(random, ROOM.w);
      grid[y1 + 1][dx] = TILE.door;
      grid[y1 + 2][dx] = TILE.door;
      doors.push({ x: dx, y: y1 + 1, from: region.id, to: region.id + 3 });
      doors.push({ x: dx, y: y1 + 2, from: region.id, to: region.id + 3 });
    }
  }

  // A free interior tile of a region: open floor, unoccupied, off the doors.
  const taken = new Set();
  const key = (x, y) => `${x},${y}`;
  // Nothing may stand in a doorway's mouth: a tree or a stone beside a door
  // would seal the room it leads to. Reserve every tile next to a door.
  for (const door of doors) {
    for (const dir of [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }]) {
      taken.add(key(door.x + dir.dx, door.y + dir.dy));
    }
  }
  function freeTile(regionId) {
    const { x0, y0, x1, y1 } = roomRect(regionId);
    for (let tries = 0; tries < 200; tries += 1) {
      const x = x0 + roll(random, ROOM.w);
      const y = y0 + roll(random, ROOM.h);
      if (!isOpenFloor(grid[y][x]) || taken.has(key(x, y))) continue;
      taken.add(key(x, y));
      return { x, y };
    }
    return null;
  }
  function placeTile(regionId, glyph) {
    const spot = freeTile(regionId);
    if (spot) grid[spot.y][spot.x] = glyph;
    return spot;
  }

  // Theme the rooms: trees, peaks, pillars, the tarn, the chasm band.
  const forestTrees = 6 + roll(random, 4);
  for (let i = 0; i < forestTrees; i += 1) placeTile(2, TILE.tree);
  for (let i = 0; i < 2 + roll(random, 3); i += 1) placeTile(3, TILE.tree);
  for (let i = 0; i < 3 + roll(random, 3); i += 1) placeTile(9, TILE.peak);
  for (let i = 0; i < 2 + roll(random, 2); i += 1) placeTile(4, TILE.wall);
  for (let i = 0; i < 2 + roll(random, 2); i += 1) placeTile(7, TILE.wall);
  for (let i = 0; i < 2 + roll(random, 2); i += 1) placeTile(8, TILE.wall);

  // The Frozen Tarn's pool of meltwater (blocks walking, as water does).
  const tarn = roomRect(COLD_REGION);
  const tarnX = tarn.x0 + 2 + roll(random, 5);
  const tarnY = tarn.y0 + 1 + roll(random, 2);
  for (let y = tarnY; y <= tarnY + 1; y += 1) {
    for (let x = tarnX; x <= tarnX + 2; x += 1) {
      if (tileAt(grid, x, y) === TILE.snow) grid[y][x] = TILE.water;
    }
  }

  // The Chasm's band across the room: only a rope-carrier crosses it.
  const chasm = roomRect(CHASM_REGION);
  const bandY = chasm.y0 + 3;
  for (let x = chasm.x0; x <= chasm.x1; x += 1) grid[bandY][x] = TILE.chasm;

  // The carved stone (the true clue's giver) in the Pinewood, and the shrine.
  const stone = placeTile(2, TILE.stone);
  const shrineRoom = roomRect(8);
  const shrine = { x: shrineRoom.x0 + Math.floor(ROOM.w / 2), y: shrineRoom.y0 + Math.floor(ROOM.h / 2) };
  grid[shrine.y][shrine.x] = TILE.shrine;

  // The quest: exactly one per seed. The curse is broken at the shrine (region 8);
  // the relic and the beast wait in a deep region the seed picks.
  const questKey = pick(random, ['relic', 'curse', 'beast']);
  const quest = QUESTS[questKey];
  const targetRegion = questKey === 'curse' ? 8 : pick(random, QUEST_REGIONS);
  const target = REGIONS[targetRegion - 1];
  const clue = `The ${quest.noun} waits in ${target.name} — region ${targetRegion}.`;
  const clueHint = 'Seek the carved stone in the Pinewood (region 2).';

  // The objective: a relic to lift, a shrine to wake, a beast to drive out.
  let relic = null;
  let beastSpot = null;
  if (questKey === 'relic') {
    relic = placeTile(targetRegion, TILE.relic);
  }

  // Gear: found in the pass, each one gating a danger further up.
  const gearSpots = [
    { kind: 'torch', region: 2 },
    { kind: 'cloak', region: 3 },
    { kind: 'rope', region: 4 },
    { kind: 'sword', region: 5 },
    { kind: 'shield', region: 6 },
    { kind: 'tonic', region: 1 },
    { kind: 'tonic', region: 3 },
    { kind: 'tonic', region: 5 },
    { kind: 'tonic', region: 9 },
    { kind: 'tonic', region: 9 },
  ];
  const items = [];
  for (const spot of gearSpots) {
    const at = freeTile(spot.region);
    if (!at) continue;
    grid[at.y][at.x] = GEAR[spot.kind].glyph;
    items.push({ x: at.x, y: at.y, kind: spot.kind });
  }

  // Foes: seeded per region, plus the quest's guardian in the target region.
  const foePlan = [
    { type: 'wolf', region: 2, n: 2 },
    { type: 'goat', region: 3, n: 2 },
    { type: 'wolf', region: 3, n: 1 },
    { type: 'goat', region: 4, n: 1 },
    { type: 'bandit', region: 4, n: 1 },
    { type: 'wolf', region: 5, n: 2 },
    { type: 'bandit', region: 6, n: 2 },
    { type: 'wraith', region: 7, n: 2 },
    { type: 'warden', region: 8, n: 1 },
    { type: 'goat', region: 9, n: 1 },
  ];
  const foes = [];
  for (const plan of foePlan) {
    for (let i = 0; i < plan.n; i += 1) {
      const at = freeTile(plan.region);
      if (!at) continue;
      const def = FOES[plan.type];
      foes.push({ type: plan.type, x: at.x, y: at.y, hp: def.hp, maxHp: def.hp, region: plan.region });
    }
  }
  if (questKey === 'beast') {
    beastSpot = freeTile(targetRegion);
    if (beastSpot) {
      foes.push({ type: 'beast', x: beastSpot.x, y: beastSpot.y, hp: FOES.beast.hp, maxHp: FOES.beast.hp, region: targetRegion });
    }
  } else {
    // A warden guards the relic and the shrine alike.
    const at = freeTile(targetRegion);
    if (at) foes.push({ type: 'warden', x: at.x, y: at.y, hp: FOES.warden.hp, maxHp: FOES.warden.hp, region: targetRegion });
  }

  // Where the return journey changes the pass: rubble falls in Goat Hollow and
  // the Chasm, and fresh wolves move into the Pinewood and the Sunken Steps.
  // Spots are picked now (seeded) so the change is fixed, never random at run time.
  const rubbleSpots = [];
  for (const regionId of [3, 6]) {
    const { x0, y0, x1, y1 } = roomRect(regionId);
    const candidates = [];
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (isOpenFloor(grid[y][x]) && !taken.has(key(x, y))) candidates.push({ x, y });
      }
    }
    for (const spot of shuffle(random, candidates).slice(0, 3)) rubbleSpots.push(spot);
  }
  const wolfSpots = [];
  for (const regionId of [2, 4]) {
    const at = freeTile(regionId);
    if (at) wolfSpots.push(at);
  }

  const start = roomRect(1);
  const playerStart = { x: start.x0 + Math.floor(ROOM.w / 2), y: start.y0 + Math.floor(ROOM.h / 2) };

  return {
    seed, grid, doors, items, foes, quest, questKey, targetRegion, clue, clueHint,
    stone, shrine, relic, beastSpot, rubbleSpots, wolfSpots, playerStart, cols, rows,
  };
}
