// When the Mountain Calls — the entrypoint (Node 22, standard library only).
// The game is this directory's game/ folder, plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request), and this program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. It also runs a headless self-check of the simulation
// (gen.js + world.js + the screenshot autopilot) before writing anything, so
// a broken game never ships.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';
import { createWorld } from './game/src/world.js';
import { playQuest, stageShot } from './game/src/shots.js';
import { isOpenFloor, regionAt, roomRect } from './game/src/gen.js';
import { COLD_REGION, TILE } from './game/src/config.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- Headless self-check: play the simulation without a browser. ----
// A fresh run must hold nine connected regions, exactly one quest whose true
// clue names its region, a stone in the Pinewood, gear that gates danger
// (the cold bites without a cloak, the chasm stops you without a rope),
// strikes that wound foes, a quest that completes and changes the pass on
// the way back, a win on the return home, and a death that reports its
// outcome. The same seed must always build the same pass.
function selfCheck() {
  const failures: string[] = [];
  const fail = (message: string) => failures.push(message);
  const seed = 11;

  // The same seed builds the same pass, twice over.
  const a = createWorld(seed);
  const b = createWorld(seed);
  if (JSON.stringify(a.pass.grid) !== JSON.stringify(b.pass.grid)) fail('self-check: seed 11 builds two different passes');
  if (a.pass.questKey !== b.pass.questKey || a.pass.clue !== b.pass.clue) fail('self-check: seed 11 sets two different quests');

  // Nine regions, each reachable from the Trailhead with a rope in hand.
  const w = createWorld(seed);
  w.startGame();
  w.state.gear.rope = true;
  const floorTileIn = (region: number) => {
    const { x0, y0, x1, y1 } = roomRect(region);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (isOpenFloor(w.pass.grid[y][x])) return { x, y };
      }
    }
    return null;
  };
  for (let region = 1; region <= 9; region += 1) {
    const spot = floorTileIn(region);
    if (!spot) {
      fail(`self-check: region ${region} holds no open floor`);
      continue;
    }
    if (!w.findPath(spot.x, spot.y)) fail(`self-check: region ${region} cannot be reached from the Trailhead`);
  }

  // Exactly one quest, deep in the pass, and the clue names it truly.
  if (!['relic', 'curse', 'beast'].includes(w.pass.questKey)) fail(`self-check: no single quest set (got ${w.pass.questKey})`);
  if (![6, 7, 8, 9].includes(w.pass.targetRegion)) fail(`self-check: the quest waits in region ${w.pass.targetRegion}, not deep in the pass`);
  if (!w.pass.clue.includes(`region ${w.pass.targetRegion}`)) fail(`self-check: the clue does not name region ${w.pass.targetRegion}`);
  if (!w.pass.stone || regionAt(w.pass.stone.x, w.pass.stone.y) !== 2) fail('self-check: the carved stone is not in the Pinewood (region 2)');
  if (w.pass.questKey === 'curse' && w.pass.targetRegion !== 8) fail('self-check: the curse is not broken at the shrine (region 8)');

  // The cold bites in the Frozen Tarn without a cloak, and not with one.
  const cold = createWorld(seed);
  cold.startGame();
  for (const foe of cold.pass.foes) foe.hp = 0; // a still mountain, for the cold test alone
  const tarn = roomRect(COLD_REGION);
  let coldTile = null as { x: number; y: number } | null;
  for (let y = tarn.y0; y <= tarn.y1 && !coldTile; y += 1) {
    for (let x = tarn.x0; x <= tarn.x1; x += 1) {
      if (isOpenFloor(cold.pass.grid[y][x])) { coldTile = { x, y }; break; }
    }
  }
  if (!coldTile) fail('self-check: the Frozen Tarn holds no open floor');
  else {
    cold.state.player.x = coldTile.x;
    cold.state.player.y = coldTile.y;
    const hpBefore = cold.state.player.hp;
    cold.step({ kind: 'wait' });
    cold.step({ kind: 'wait' });
    if (cold.state.player.hp !== hpBefore - 1) fail(`self-check: the cold did not bite without a cloak (HP ${hpBefore} -> ${cold.state.player.hp})`);
    cold.state.gear.cloak = true;
    const hpWarm = cold.state.player.hp;
    cold.step({ kind: 'wait' });
    cold.step({ kind: 'wait' });
    if (cold.state.player.hp !== hpWarm) fail(`self-check: the cold bit through the cloak (HP ${hpWarm} -> ${cold.state.player.hp})`);
  }

  // The chasm stops you without a rope, and lets you cross with one.
  const chasm = createWorld(seed);
  chasm.startGame();
  for (const foe of chasm.pass.foes) foe.hp = 0;
  let chasmTile = null as { x: number; y: number } | null;
  let chasmSide = null as { x: number; y: number } | null;
  for (let y = 0; y < chasm.pass.rows && !chasmTile; y += 1) {
    for (let x = 0; x < chasm.pass.cols; x += 1) {
      if (chasm.pass.grid[y][x] === TILE.chasm) {
        chasmTile = { x, y };
        for (const dir of [{ dx: 0, dy: -1 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }, { dx: 1, dy: 0 }]) {
          const nx = x + dir.dx;
          const ny = y + dir.dy;
          if (isOpenFloor(chasm.pass.grid[ny][nx])) { chasmSide = { x: nx, y: ny }; break; }
        }
        break;
      }
    }
  }
  if (!chasmTile || !chasmSide) fail('self-check: no chasm tile with an open side to test');
  else {
    chasm.state.player.x = chasmSide.x;
    chasm.state.player.y = chasmSide.y;
    const dx = Math.sign(chasmTile.x - chasmSide.x);
    const dy = Math.sign(chasmTile.y - chasmSide.y);
    chasm.step({ dx, dy });
    if (chasm.state.player.x === chasmTile.x && chasm.state.player.y === chasmTile.y) {
      fail('self-check: the chasm let you cross without a rope');
    }
    chasm.state.gear.rope = true;
    chasm.step({ dx, dy });
    if (chasm.state.player.x !== chasmTile.x || chasm.state.player.y !== chasmTile.y) {
      fail('self-check: the rope did not let you cross the chasm');
    }
  }

  // A strike wounds a foe.
  const fight = createWorld(seed);
  fight.startGame();
  const wolf = fight.pass.foes.find((f) => f.type === 'wolf' && f.hp > 0);
  if (!wolf) fail('self-check: no wolf to fight');
  else {
    fight.state.player.x = wolf.x + 1;
    fight.state.player.y = wolf.y;
    const hpBefore = wolf.hp;
    fight.step({ dx: -1, dy: 0 });
    if (wolf.hp !== hpBefore - 4) fail(`self-check: a strike left the wolf at ${wolf.hp} HP, not ${hpBefore - 4}`);
  }

  // The whole quest, played through: it completes, the pass changes, and the
  // walk home wins the run.
  const quest = createWorld(seed);
  quest.startGame();
  const questStart = Date.now();
  const done = playQuest(quest);
  if (!done || !quest.state.questDone) fail('self-check: the autopilot did not finish the quest');
  if (!quest.state.changed) fail('self-check: the pass did not change after the quest');
  if (quest.state.phase !== 'playing') fail(`self-check: the quest run ended early (${quest.state.phase})`);
  else {
    const home = quest.pass.playerStart;
    const path = quest.findPath(home.x, home.y);
    if (!path) fail('self-check: no way home after the quest');
    else {
      for (const step of path) {
        if (quest.state.phase !== 'playing') break;
        quest.step(step);
      }
      if (quest.state.phase !== 'won') fail(`self-check: the return home did not win the run (${quest.state.phase})`);
      const report = quest.outcomeReport();
      if (!report.outcome.includes('lets you go')) fail('self-check: the win report does not say the mountain lets you go');
    }
  }
  console.log(`self-check: quest playthrough took ${Date.now() - questStart} ms, ${quest.state.turns} turns`);

  // A hurried run dies, and the run reports its outcome.
  const doom = createWorld(seed);
  const doomStart = Date.now();
  const scene = stageShot('end', doom);
  if (doom.state.phase !== 'dead') fail(`self-check: the hurried run did not die (${doom.state.phase})`);
  if (scene.screen !== 'over') fail('self-check: the death scene is not the end screen');
  const report = doom.outcomeReport();
  if (!report.outcome.startsWith('You died:')) fail('self-check: the death report carries no cause');
  console.log(`self-check: death staging took ${Date.now() - doomStart} ms, ${doom.state.turns} turns`);

  if (failures.length > 0) {
    console.error(['main.ts self-check failed:', ...failures].join('\n  '));
    process.exit(1);
  }
  console.log('self-check: PASS');
}

selfCheck();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: every refusal buildDossier would make, listed at once ----
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  try {
    const entries: string[] = [];
    let bytes = 0;
    const walk = (path: string, rel: string) => {
      for (const e of readdirSync(path, { withFileTypes: true })) {
        const p = rel === '' ? e.name : `${rel}/${e.name}`;
        entries.push(p);
        if (Buffer.byteLength(p) > 1000) found.push(`dossier cap: game/${p} is a path of ${n(Buffer.byteLength(p))} bytes (max 1,000)`);
        if (e.isDirectory()) walk(join(path, e.name), p);
        else if (e.isFile()) bytes += lstatSync(join(path, e.name)).size;
        else found.push(`dossier: game/${p} is a symbolic link or special file`);
      }
    };
    walk(gameDir, '');
    if (entries.length > 993) found.push(`dossier cap: game/ has ${n(entries.length)} files and directories (max 993)`);
    if (bytes > 50331648) found.push(`dossier cap: game/'s files come to ${n(bytes)} bytes (max 50,331,648)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > 1048576) found.push(`dossier cap: game/index.html is ${n(lstatSync(index).size)} bytes (max 1,048,576)`);
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      if (lstatSync(path).size > 262144) found.push(`dossier cap: screenshots/${name} is ${n(lstatSync(path).size)} bytes (max 262,144)`);
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  } catch {
    found.push('dossier: screenshots/ cannot be read');
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
