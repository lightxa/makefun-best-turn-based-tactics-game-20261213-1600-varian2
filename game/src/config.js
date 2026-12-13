// Tidebound Lanterns — shared constants: board geometry, terrain, unit classes.
// The signature rule: the tide rises and falls on a fixed cycle, flooding low
// tiles into shallows, then deep water. Dry heroes wade slowly and lose cover;
// brine creatures swim. Every plan is a plan about where the water will be.

export const COLS = 10;
export const ROWS = 8;
export const TILE = 72;
export const BOARD_X = 24;
export const BOARD_Y = 84;
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Terrain keyed by map character. elev 0 floods first, elev 2 never floods.
// cover: hit-chance penalty for a defender standing here (ranged) / armour.
// cost: movement points to enter for a walking unit; Infinity = impassable.
export const TERRAIN = {
  ',': { name: 'Low sand', elev: 0, cost: 1, cover: 0, color: '#d9c08a' },
  '.': { name: 'Sand', elev: 1, cost: 1, cover: 0, color: '#e6cf9c' },
  'f': { name: 'Kelp thicket', elev: 1, cost: 2, cover: 25, color: '#7fae6d' },
  'h': { name: 'Dune crest', elev: 2, cost: 1, cover: 10, color: '#f0dcab', high: true },
  '#': { name: 'Reef rock', elev: 2, cost: Infinity, cover: 0, color: '#8d8577', solid: true },
  '~': { name: 'Shallows', elev: 0, cost: 2, cover: 0, color: '#7fc4c9', wet: true },
  'w': { name: 'Deep channel', elev: -1, cost: Infinity, cover: 0, color: '#2e7d99', wet: true, deep: true },
  'L': { name: 'Lantern stone', elev: 2, cost: 1, cover: 15, color: '#e8d9a8', lantern: true },
};

// Tide level by round (1-based): 0 ebb, 1 rising, 2 high, 1 falling, repeat.
export const TIDE_CYCLE = [0, 1, 2, 1];
export const TIDE_NAMES = ['Ebb — low sand dry', 'Rising — low sand floods', 'HIGH TIDE — shallows turn deep', 'Falling — water retreats'];
export function tideForRound(round) { return TIDE_CYCLE[(round - 1) % TIDE_CYCLE.length]; }

// Effective terrain of a tile under a tide level. Returns a fresh descriptor
// so rules and rendering always agree on what a tile currently is.
export function effectiveTerrain(ch, tide) {
  const base = TERRAIN[ch];
  if (base.solid || base.lantern || base.elev >= 2) return { ...base, flooded: 0 };
  if (ch === 'w') return { ...base, flooded: 2 };
  if (ch === '~') {
    if (tide >= 2) return { ...TERRAIN.w, name: 'Deep (flooded shallows)', flooded: 2 };
    return { ...base, flooded: 1 };
  }
  if (base.elev === 0 && tide >= 1) {
    if (tide >= 2) return { ...TERRAIN.w, name: 'Deep (drowned low sand)', flooded: 2 };
    return { ...TERRAIN['~'], name: 'Shallows (flooded low sand)', flooded: 1 };
  }
  // Ordinary sand and kelp (elev 1) stay dry even at high tide: the flood
  // takes the low shore and the shallows, which is threat enough.
  return { ...base, flooded: 0 };
}

// Unit classes. Heroes first, then the brine. range is [min, max] Manhattan.
// special: name + energy cost; energy is earned by landing hits and kills.
export const CLASSES = {
  warden:    { name: 'Warden', side: 'hero', hp: 18, move: 3, dmg: 5, range: [1, 1], glyph: 'W',
               color: '#2f6fb2', trim: '#ffd166', special: 'Shield Slam', specialCost: 2,
               blurb: 'Melee wall. Slam shoves a foe 1 tile — into deep water, it drowns for 4.' },
  harpooner: { name: 'Harpooner', side: 'hero', hp: 13, move: 3, dmg: 4, range: [2, 3], glyph: 'H',
               color: '#1d9e8f', trim: '#e8f6f3', special: 'Reel In', specialCost: 2,
               blurb: 'Range 2–3. Reel In drags a foe 2 tiles toward her, off cover or into the tide.' },
  tidecaller:{ name: 'Tidecaller', side: 'hero', hp: 12, move: 3, dmg: 3, range: [1, 2], glyph: 'T',
               color: '#7b5ea7', trim: '#ffe9a8', special: 'Surge', specialCost: 3,
               blurb: 'Range 1–2, heals allies for 4 instead of attacking. Surge pushes every adjacent foe.' },
  skirmisher:{ name: 'Skirmisher', side: 'hero', hp: 14, move: 5, dmg: 4, range: [1, 1], glyph: 'S',
               color: '#e07a3f', trim: '#fff3e0', special: 'Second Wind', specialCost: 2,
               blurb: 'Fastest feet on the reef. Second Wind grants a whole extra move after striking.' },
  husk:      { name: 'Brine Husk', side: 'enemy', hp: 9, move: 3, dmg: 2, range: [1, 1], glyph: 'h',
               color: '#4a5d23', trim: '#cfe08a', swim: true, blurb: 'Shambles and swims. Weak alone, rude in a pack.' },
  spitter:   { name: 'Spitter', side: 'enemy', hp: 8, move: 3, dmg: 2, range: [2, 3], glyph: 'p',
               color: '#6d8f3a', trim: '#f2ffd0', swim: true, blurb: 'Spits brine from range 2–3. Kelp cover blunts it.' },
  brute:     { name: 'Reef Brute', side: 'enemy', hp: 20, move: 2, dmg: 5, range: [1, 1], glyph: 'B',
               color: '#556b2f', trim: '#ffb3a0', swim: true, blurb: 'Slow, huge, hits like a falling mast. Push it, kite it, drown it.' },
  eel:       { name: 'Glass Eel', side: 'enemy', hp: 7, move: 4, dmg: 2, range: [1, 1], glyph: 'e',
               color: '#3a7ca5', trim: '#d8f4ff', swim: true, blurb: 'Moves 6 in water, 4 on sand. Never trust a quiet channel.' },
};

export const HERO_ORDER = ['warden', 'harpooner', 'tidecaller', 'skirmisher'];
export const HERO_NAMES = { warden: 'Bram', harpooner: 'Sella', tidecaller: 'Maren', skirmisher: 'Pip' };

// Between-battle upgrades: pick one of three, applied to the whole lantern crew.
export const UPGRADES = [
  { id: 'hull', name: 'Reinforced Coats', text: '+3 max HP for every hero, healed now.' },
  { id: 'boots', name: 'Reef Boots', text: '+1 movement for every hero.' },
  { id: 'oil', name: 'Bright Lantern Oil', text: '+1 damage on every hero attack.' },
  { id: 'focus', name: 'Shared Focus', text: 'Heroes start each battle with +1 energy.' },
];
