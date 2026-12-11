// When the Mountain Calls — every tuning number, name and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The pass is one ASCII grid
// of 42 columns by 27 rows: nine rooms in a 3x3 layout, each 12 wide by 7 high,
// separated by 2-wide rock walls with a single seeded door each.

export const FIELD = { width: 1280, height: 720 };

// The ASCII grid: 42 columns, 27 rows, drawn at 20x22 px a cell.
export const GRID = { cols: 42, rows: 27, cellW: 20, cellH: 22, originX: 24, originY: 64 };
// The side panel: seed, region, quest, clue, gear, health and the log.
export const PANEL = { x: 884, y: 64, width: 372, height: 594 };

// Rooms: 3 columns by 3 rows of 12x7 rooms, 2-wide walls between them, 1-wide border.
export const ROOM = { w: 12, h: 7, gap: 2, border: 1 };
export const REGION_COUNT = 9;

// The nine regions, in order, with the theme each one is drawn with.
export const REGIONS = [
  { id: 1, name: 'Trailhead', theme: 'meadow' },
  { id: 2, name: 'Pinewood', theme: 'forest' },
  { id: 3, name: 'Goat Hollow', theme: 'meadow' },
  { id: 4, name: 'Sunken Steps', theme: 'ruin' },
  { id: 5, name: 'Frozen Tarn', theme: 'snow' },
  { id: 6, name: 'The Chasm', theme: 'chasm' },
  { id: 7, name: 'Dark Deep', theme: 'dark' },
  { id: 8, name: 'Shrine of the Call', theme: 'shrine' },
  { id: 9, name: 'The Summit', theme: 'peak' },
];

// The three quests a seed can set. Exactly one is chosen per seed.
export const QUESTS = {
  relic: { key: 'relic', verb: 'Recover the relic', noun: 'the Sunken Relic', target: 'relic' },
  curse: { key: 'curse', verb: 'Break the curse', noun: 'the shrine', target: 'shrine' },
  beast: { key: 'beast', verb: 'Drive out the beast', noun: 'the beast', target: 'beast' },
};

// Where the quest can live: deep in the pass, never at the trailhead.
export const QUEST_REGIONS = [6, 7, 8, 9];

// Gear found in the pass. Each one gates a danger further up the mountain.
export const GEAR = {
  torch: { name: 'Torch', glyph: 'i', blurb: 'light for the Dark Deep' },
  cloak: { name: 'Warm Cloak', glyph: ']', blurb: 'warmth for the Frozen Tarn' },
  rope: { name: 'Rope', glyph: '(', blurb: 'a way across the Chasm' },
  sword: { name: 'Frostbrand Sword', glyph: '/', blurb: '+2 attack' },
  shield: { name: 'Stone Shield', glyph: '[', blurb: '+1 defence' },
  tonic: { name: 'Mountain Tonic', glyph: '!', blurb: 'drink to heal 8 (Q)' },
};

// The adventurer.
export const PLAYER = { hp: 24, attack: 4, defence: 0 };

// Foes: hit points, attack, how far they notice you, and how they move.
// Tuned so a careful climber wins: one foe at a time costs little, a pack costs much.
export const FOES = {
  wolf: { name: 'grey wolf', glyph: 'w', hp: 6, attack: 2, notice: 5, kind: 'chaser' },
  goat: { name: 'mountain goat', glyph: 'g', hp: 8, attack: 2, notice: 4, kind: 'charger' },
  bandit: { name: 'pass bandit', glyph: 'b', hp: 8, attack: 2, notice: 4, kind: 'guard' },
  wraith: { name: 'cold wraith', glyph: 'W', hp: 7, attack: 2, notice: 4, kind: 'chaser' },
  beast: { name: 'the Beast of the Call', glyph: 'B', hp: 20, attack: 3, notice: 6, kind: 'chaser' },
  warden: { name: 'stone warden', glyph: 'G', hp: 12, attack: 2, notice: 4, kind: 'guard' },
};

// The mountain's dangers: cold bites without a cloak, the dark hides foes without a torch.
export const COLD_REGION = 5;
export const COLD_TURNS = 2; // one wound every 2 turns in the cold, without the cloak
export const DARK_REGION = 7;
export const DARK_SIGHT = 3; // tiles of sight in the dark, without a torch
export const CHASM_REGION = 6;

// Map glyphs.
export const TILE = {
  wall: '#', floor: '.', grass: ',', tree: 'T', snow: '*', water: '~',
  peak: '^', stair: '=', chasm: '+', door: 'D', shrine: 'O', relic: '%',
  stone: 'S', rubble: 'x', player: '@',
};

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#171a21',
  panelEdge: '#2c3340',
  text: '#e8e4d8',
  muted: '#9aa0ad',
  dim: '#5c6470',
  gold: '#e8b34b',
  green: '#7fb069',
  red: '#d95f4b',
  blue: '#6fa8d8',
  cyan: '#6fd3c9',
  purple: '#b48ce0',
  white: '#f2f0e8',
};

export const FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
export const TITLE_FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';

// Where the best run is kept between visits (this browser only).
export const BEST_KEY = 'mountain-calls.best';
