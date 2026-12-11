// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. The ASCII map is drawn glyph by glyph in a
// monospace font; the side panel names the seed, the region, the quest, the
// clue and the gear, so every required element is readable in a screenshot.
import { DARK_REGION, DARK_SIGHT, FIELD, FONT, GRID, PALETTE, PANEL, REGIONS, TILE, TITLE_FONT } from './config.js';
import { regionAt } from './gen.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MAP_FONT = `20px ${FONT}`;
const PANEL_FONT = `15px ${FONT}`;
const PANEL_BOLD = `bold 15px ${FONT}`;
const PANEL_SMALL = `13px ${FONT}`;
const HEADER_FONT = `bold 24px ${TITLE_FONT}`;
const BIG_FONT = `bold 44px ${TITLE_FONT}`;
const MID_FONT = `bold 22px ${TITLE_FONT}`;

/** The colour a map glyph is drawn in. */
function glyphColor(ch, isItem) {
  switch (ch) {
    case TILE.wall: return '#4a5261';
    case TILE.floor: return '#8a8f98';
    case TILE.grass: return '#5d7d4a';
    case TILE.tree: return '#6fa05c';
    case TILE.snow: return '#c8d4e0';
    case TILE.water: return '#5b8fc9';
    case TILE.peak: return '#b9c0cc';
    case TILE.stair: return '#c9a35c';
    case TILE.chasm: return '#a05a4a';
    case TILE.door: return '#c9a35c';
    case TILE.shrine: return '#e8b34b';
    case TILE.relic: return '#ffd94d';
    case TILE.stone: return '#6fd3c9';
    case TILE.rubble: return '#8a6a4a';
    case '!': return '#e86a5a';
    case '/': return '#6fd3c9';
    case ']': return '#b48ce0';
    case '(': return '#c9a35c';
    case 'i': return '#e8913a';
    default: return '#8a8f98';
  }
}

/** The colour a foe glyph is drawn in. */
function foeColor(type) {
  switch (type) {
    case 'wolf': return '#c9c9c9';
    case 'goat': return '#c9a35c';
    case 'bandit': return '#b48ce0';
    case 'wraith': return '#6fd3c9';
    case 'beast': return '#e84a3a';
    case 'warden': return '#9aa0ad';
    default: return '#e8e4d8';
  }
}

/** The mountain on the title screen, drawn in plain ASCII. */
const MOUNTAIN = [
  '                /\\',
  '               /  \\        /\\',
  '              /    \\      /  \\      /\\',
  '             /      \\    /    \\    /  \\',
  '            /        \\  /      \\  /    \\',
  '           /    ^     \\/   ^    \\/  ^   \\',
  '          /  ^     ^        ^          ^  \\',
  '         /__________________________________\\',
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, font, color, align = 'left', baseline = 'alphabetic') {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  /** Wrap `value` to lines of at most `maxChars` characters, on word breaks. */
  function wrap(value, maxChars) {
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + (line ? ' ' : '') + word).length > maxChars && line) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /** Whether a map cell is visible: the Dark Deep hides what the torch cannot reach. */
  function visible(world, x, y) {
    const { player } = world.state;
    if (regionAt(player.x, player.y) !== DARK_REGION || world.state.gear.torch) return true;
    return Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) <= DARK_SIGHT;
  }

  function drawMap(world) {
    const { grid } = world.pass;
    const { player } = world.state;
    context.font = MAP_FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let y = 0; y < GRID.rows; y += 1) {
      for (let x = 0; x < GRID.cols; x += 1) {
        const cx = GRID.originX + x * GRID.cellW + GRID.cellW / 2;
        const cy = GRID.originY + y * GRID.cellH + GRID.cellH / 2;
        if (!visible(world, x, y)) {
          context.fillStyle = '#10131a';
          context.fillText('·', cx, cy);
          continue;
        }
        const ch = grid[y][x];
        context.fillStyle = glyphColor(ch);
        context.fillText(ch, cx, cy);
      }
    }
    // Foes, where the dark lets you see them.
    for (const foe of world.pass.foes) {
      if (foe.hp <= 0 || !visible(world, foe.x, foe.y)) continue;
      const cx = GRID.originX + foe.x * GRID.cellW + GRID.cellW / 2;
      const cy = GRID.originY + foe.y * GRID.cellH + GRID.cellH / 2;
      context.fillStyle = foeColor(foe.type);
      context.fillText(foe.type === 'beast' ? 'B' : foe.type === 'warden' ? 'G' : foe.type === 'wraith' ? 'W' : foe.type === 'bandit' ? 'b' : foe.type === 'goat' ? 'g' : 'w', cx, cy);
    }
    // The adventurer, on a bright patch of ground.
    const px = GRID.originX + player.x * GRID.cellW;
    const py = GRID.originY + player.y * GRID.cellH;
    context.fillStyle = '#2a2f1e';
    context.fillRect(px, py, GRID.cellW, GRID.cellH);
    context.fillStyle = '#ffe9a8';
    context.fillText(TILE.player, px + GRID.cellW / 2, py + GRID.cellH / 2);
  }

  function drawHeader(world) {
    text('WHEN THE MOUNTAIN CALLS', 24, 38, HEADER_FONT, PALETTE.text);
    text(`seed ${world.state.seed}  ·  turn ${world.state.turns}`, FIELD.width - 24, 34, PANEL_FONT, PALETTE.muted, 'right');
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(24, 52, FIELD.width - 48, 1);
  }

  function drawFooter() {
    text('Original ASCII roguelike · Art: original ASCII — no external assets · Built for make.fun', FIELD.width / 2, 700, PANEL_SMALL, PALETTE.dim, 'center');
  }

  /** One panel section: a small-caps heading and its wrapped lines. */
  function section(x, y, heading, lines) {
    text(heading, x, y, PANEL_BOLD, PALETTE.gold);
    let cy = y + 21;
    for (const line of lines) {
      text(line, x, cy, PANEL_FONT, PALETTE.text);
      cy += 19;
    }
    return cy + 6;
  }

  function drawPanel(world) {
    const { state } = world;
    const x = PANEL.x;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, PANEL.y, w, PANEL.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, PANEL.y + 0.5, w - 1, PANEL.height - 1);
    const inner = x + 16;
    const maxChars = 34;
    let y = PANEL.y + 26;

    const region = world.playerRegion();
    y = section(inner, y, `REGION ${region}/9 — ${REGIONS[region - 1].name.toUpperCase()}`, []);
    y = section(inner, y, 'QUEST', wrap(world.questText(), maxChars));
    y = section(inner, y, state.stoneRead ? 'CLUE — TRUE' : 'CLUE', wrap(world.clueText(), maxChars));
    y = section(inner, y, 'GEAR', wrap(world.gearList().join(' · '), maxChars));

    const hp = state.player.hp;
    const maxHp = state.player.maxHp;
    const bar = '█'.repeat(hp) + '░'.repeat(Math.max(0, maxHp - hp));
    y = section(inner, y, 'HEALTH', [`${hp}/${maxHp}  ${bar}`, `Turns ${state.turns} · Foes slain ${state.kills}`]);

    if (state.storm) {
      y = section(inner, y, 'THE PASS HAS CHANGED', wrap('A storm howls over the pass. Rockfall blocks the old way.', maxChars));
    } else if (region === DARK_REGION && !state.gear.torch) {
      y = section(inner, y, 'DARK', wrap('You cannot see far here. A torch would help.', maxChars));
    } else if (region === 5 && !state.gear.cloak) {
      y = section(inner, y, 'COLD', wrap('The cold bites without a Warm Cloak.', maxChars));
    }

    text('LOG', inner, y, PANEL_BOLD, PALETTE.gold);
    let ly = y + 21;
    const logLines = [];
    for (const line of state.log.slice(-4)) logLines.push(...wrap(line, maxChars));
    for (const part of logLines.slice(0, 6)) {
      text(part, inner, ly, PANEL_FONT, PALETTE.muted);
      ly += 19;
    }
    const cy = PANEL.y + PANEL.height - 44;
    text('Move Arrows / WASD / HJKL · E use · Q drink', inner, cy, PANEL_SMALL, PALETTE.dim);
    text('. wait · R restart · N new seed', inner, cy + 17, PANEL_SMALL, PALETTE.dim);
  }

  function drawTitle(world) {
    const { state } = world;
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    let y = 120;
    context.font = `20px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (const line of MOUNTAIN) {
      context.fillStyle = '#5c6470';
      context.fillText(line, FIELD.width / 2, y);
      y += 22;
    }
    text('WHEN THE MOUNTAIN CALLS', FIELD.width / 2, 330, BIG_FONT, PALETTE.text, 'center');
    text('an ASCII roguelike · nine regions · one quest · one keyboard turn at a time', FIELD.width / 2, 372, PANEL_FONT, PALETTE.muted, 'center');
    text(`Seed ${state.seed} — ${world.questText()}`, FIELD.width / 2, 420, PANEL_FONT, PALETTE.gold, 'center');
    let cy = 448;
    for (const line of wrap(world.clueText(), 72)) {
      text(line, FIELD.width / 2, cy, PANEL_FONT, PALETTE.text, 'center');
      cy += 21;
    }
    text('Press Enter to climb', FIELD.width / 2, 500, MID_FONT, PALETTE.cyan, 'center');
    text('Arrows / WASD move · E use · Q drink a tonic · . wait · R restart', FIELD.width / 2, 540, PANEL_FONT, PALETTE.muted, 'center');
    text('Original ASCII roguelike · Art: original ASCII — no external assets · Built for make.fun', FIELD.width / 2, 700, PANEL_SMALL, PALETTE.dim, 'center');
  }

  function drawOver(world) {
    const report = world.outcomeReport();
    const won = world.state.phase === 'won';
    context.fillStyle = 'rgba(13, 15, 20, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const pw = 720;
    const px = (FIELD.width - pw) / 2;
    const ph = 430;
    const py = (FIELD.height - ph) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(px, py, pw, ph);
    context.strokeStyle = won ? PALETTE.gold : PALETTE.red;
    context.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
    text(won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN CLAIMS YOU', FIELD.width / 2, py + 58, MID_FONT, won ? PALETTE.gold : PALETTE.red, 'center');
    let y = py + 108;
    for (const line of wrap(report.outcome, 66)) {
      text(line, FIELD.width / 2, y, PANEL_FONT, PALETTE.text, 'center');
      y += 21;
    }
    y += 12;
    const rows = [
      `Quest: ${report.quest}`,
      `Turns: ${report.turns} · Foes slain: ${report.kills}`,
      `Regions visited: ${report.regions.join(', ')} of 9`,
      `Gear carried: ${report.gear.join(' · ')}`,
      `Seed: ${report.seed}`,
    ];
    for (const row of rows) {
      text(row, FIELD.width / 2, y, PANEL_FONT, PALETTE.muted, 'center');
      y += 24;
    }
    text('Press Enter for a new mountain · R to climb this seed again', FIELD.width / 2, py + ph - 44, PANEL_FONT, PALETTE.cyan, 'center');
  }

  /** Paint one frame: the field, the panel, then the screen's overlay. */
  function draw(world, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    drawHeader(world);
    drawMap(world);
    drawPanel(world);
    drawFooter();
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(13, 15, 20, 0.72)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      text('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10, BIG_FONT, PALETTE.text, 'center');
      text('Press P to keep climbing', FIELD.width / 2, FIELD.height / 2 + 36, PANEL_FONT, PALETTE.cyan, 'center');
    } else if (screen === SCREEN_OVER) {
      drawOver(world);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
