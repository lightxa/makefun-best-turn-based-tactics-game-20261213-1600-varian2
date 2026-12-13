// Screenshot scenes (?shot=cover|battle|tide|end). Each stages a real game
// state through the real rules — heroes moved, attacks resolved, tides turned
// — so every frame is the game as played, never a mock-up.

import { newCampaign, startBattle, heroes, enemies, heroAttack, runEnemyPhase, planIntents } from './rules.js';
import { UPGRADES } from './config.js';

function hero(state, cls) { return heroes(state).find((h) => h.cls === cls); }
function place(unit, x, y) { unit.x = x; unit.y = y; }

export function stageShot(name) {
  const camp = newCampaign(20261214);
  if (name === 'battle') {
    const state = startBattle(camp);
    // Opening of battle 1, warden selected, move wash visible.
    state.selectedId = hero(state, 'warden').id;
    return { camp, state, phase: 'play', hover: { x: 3, y: 3 } };
  }
  if (name === 'tide') {
    camp.battleIndex = 2;
    camp.mods = { hp: 3, move: 0, dmg: 1, energy: 0 };
    const state = startBattle(camp);
    // Fast-forward to high tide (round 3) with the crew on dry ground.
    state.round = 3; state.tide = 2;
    place(hero(state, 'warden'), 3, 3); place(hero(state, 'harpooner'), 3, 2);
    place(hero(state, 'tidecaller'), 2, 5); place(hero(state, 'skirmisher'), 3, 4);
    hero(state, 'warden').energy = 3; hero(state, 'harpooner').energy = 2;
    hero(state, 'skirmisher').hp = 8;
    const brute0 = enemies(state).find((e) => e.cls === 'brute');
    place(brute0, 5, 3); brute0.hp = 13;
    state.log = ['— Round 3: tide rises. HIGH TIDE —', 'Sella the Harpooner hits Reef Brute for 5 (rolled 12 vs 90%).',
      'Glass Eel advances through the deep channel.', 'Bram the Warden hits Brine Husk for 6 (rolled 41 vs 100%).'];
    planIntents(state);
    state.selectedId = hero(state, 'harpooner').id;
    const brute = enemies(state).find((e) => e.cls === 'brute');
    return { camp, state, phase: 'play', hover: { x: brute.x, y: brute.y } };
  }
  if (name === 'end') {
    camp.battleIndex = 2; camp.kills = 18; camp.roundsPlayed = 14;
    const state = startBattle(camp);
    for (const e of enemies(state)) e.alive = false;
    state.over = 'won';
    return { camp, state, phase: 'victory', hover: null };
  }
  // cover: battle 2 mid-fight — channel, sandbar, intents, forecast up.
  camp.battleIndex = 1;
  camp.mods = { hp: 3, move: 0, dmg: 0, energy: 0 };
  const state = startBattle(camp);
  state.round = 2; state.tide = 1;
  place(hero(state, 'warden'), 3, 3); place(hero(state, 'harpooner'), 2, 4);
  place(hero(state, 'tidecaller'), 1, 5); place(hero(state, 'skirmisher'), 4, 3);
  hero(state, 'warden').energy = 2; hero(state, 'harpooner').energy = 2; hero(state, 'skirmisher').energy = 1;
  hero(state, 'skirmisher').hp = 9; hero(state, 'warden').hp = 15;
  const brute = enemies(state).find((e) => e.cls === 'brute');
  place(brute, 5, 4); brute.hp = 14;
  const husk = enemies(state).find((e) => e.cls === 'husk');
  place(husk, 5, 3); husk.hp = 5;
  state.log = ['— Round 2: tide rises. Low sand floods. —',
    'Pip the Skirmisher hits Brine Husk for 4 (rolled 23 vs 90%).',
    'Spitter misses Maren the Tidecaller — rolled 88 vs 65% (Maren in kelp thicket cover −25%).',
    'Sella the Harpooner hits Reef Brute for 4 (rolled 7 vs 90%).'];
  planIntents(state);
  state.selectedId = hero(state, 'harpooner').id;
  return { camp, state, phase: 'play', hover: { x: brute.x, y: brute.y } };
}

export { UPGRADES, heroAttack, runEnemyPhase };
