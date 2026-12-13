// The three battles of the lantern campaign. Each map is 10x8 terrain
// characters (see config.js); hero and enemy placements are [class, x, y].
// Design intent: battle 1 teaches the tide on open sand, battle 2 splits the
// crew across a deep channel that only the Harpooner can cover, battle 3 is a
// lantern-stone last stand where high tide drowns the whole low shore.

export const BATTLES = [
  {
    name: 'Battle 1 — The Low Shore',
    brief: 'Brine husks crawl from the shallows. Hold the lantern stones; mind the flooding low sand.',
    objective: 'Defeat every brine creature.',
    rows: [
      '..f....f..',
      '.L..,~~,..',
      '....,~~,h.',
      '.h..,~~,..',
      '....,~~,f.',
      '.f..,~~,..',
      '..L.,~~,h.',
      '....,~~...',
    ],
    heroes: [['warden', 1, 3], ['harpooner', 0, 2], ['tidecaller', 1, 5], ['skirmisher', 2, 4]],
    enemies: [['husk', 7, 2], ['husk', 8, 4], ['spitter', 9, 3], ['husk', 7, 6], ['eel', 6, 0]],
  },
  {
    name: 'Battle 2 — The Split Channel',
    brief: 'A deep channel cuts the reef in two. The brine swims it freely; your crew must use the sandbar.',
    objective: 'Defeat every brine creature. The sandbar floods at high tide.',
    rows: [
      '..f.ww..f.',
      '.L..ww..h.',
      '....ww,~~.',
      '.h.,,,,.f.',
      '....ww,~~.',
      '.f..ww....',
      '..L.ww..h.',
      '....ww..f.',
    ],
    heroes: [['warden', 1, 3], ['harpooner', 0, 4], ['tidecaller', 1, 5], ['skirmisher', 2, 2]],
    enemies: [['husk', 8, 2], ['spitter', 9, 1], ['brute', 8, 5], ['eel', 5, 0], ['eel', 4, 7], ['husk', 7, 6]],
  },
  {
    name: 'Battle 3 — Lanterns at High Tide',
    brief: 'The last lanterns burn on the stones. At high tide only the dunes and stones stay dry.',
    objective: 'Defeat the Reef Brute and its pack before the water takes the shore.',
    rows: [
      ',,f....f,,',
      ',L..,~~,L,',
      ',,..#~~..h',
      '.h..#~~,f,',
      ',f..#~~..,',
      ',,..#~~.h,',
      ',L..,~~,L,',
      ',,f....f,,',
    ],
    heroes: [['warden', 2, 3], ['harpooner', 1, 2], ['tidecaller', 2, 5], ['skirmisher', 3, 4]],
    enemies: [['brute', 8, 3], ['spitter', 9, 2], ['spitter', 9, 5], ['husk', 7, 1], ['husk', 7, 6], ['eel', 6, 4], ['eel', 6, 0]],
  },
];
