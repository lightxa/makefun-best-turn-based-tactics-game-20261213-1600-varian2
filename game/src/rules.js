// Tidebound Lanterns — the rules engine. Pure state transitions, no drawing:
// movement flood-fill with terrain costs, damage forecasts that explain
// themselves, hero specials, enemy intent planning and execution, the tide,
// and campaign progression. Deterministic: one seeded RNG drives hit rolls.

import { COLS, ROWS, CLASSES, HERO_NAMES, effectiveTerrain, tideForRound } from './config.js';
import { BATTLES } from './maps.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
export function makeUnit(cls, x, y, mods) {
  const c = CLASSES[cls];
  const hero = c.side === 'hero';
  return {
    id: nextId++, cls, side: c.side, x, y,
    name: hero ? HERO_NAMES[cls] + ' the ' + c.name : c.name,
    maxHp: c.hp + (hero ? mods.hp : 0), hp: c.hp + (hero ? mods.hp : 0),
    move: c.move + (hero ? mods.move : 0), dmg: c.dmg + (hero ? mods.dmg : 0),
    range: c.range, energy: hero ? mods.energy : 0,
    moved: false, acted: false, alive: true, intent: null, flash: 0,
  };
}

export function newCampaign(seed) {
  return {
    seed, battleIndex: 0, mods: { hp: 0, move: 0, dmg: 0, energy: 0 },
    phase: 'title', // title | play | enemy | upgrade | victory | defeat
    log: [], kills: 0, roundsPlayed: 0,
  };
}

export function startBattle(camp) {
  const battle = BATTLES[camp.battleIndex];
  const rng = makeRng(camp.seed + camp.battleIndex * 7919);
  const units = [
    ...battle.heroes.map(([cls, x, y]) => makeUnit(cls, x, y, camp.mods)),
    ...battle.enemies.map(([cls, x, y]) => makeUnit(cls, x, y, camp.mods)),
  ];
  const state = {
    camp, battle, units, round: 1, tide: tideForRound(1), rng,
    selectedId: null, log: [battle.brief], over: null,
  };
  planIntents(state);
  return state;
}

export const heroes = (s) => s.units.filter((u) => u.alive && u.side === 'hero');
export const enemies = (s) => s.units.filter((u) => u.alive && u.side === 'enemy');
export const unitAt = (s, x, y) => s.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const tileChar = (s, x, y) => s.battle.rows[y][x];
export const tileAt = (s, x, y) => effectiveTerrain(tileChar(s, x, y), s.tide);

// Movement points a unit spends entering a tile right now. Swimmers treat
// water as cheap and sand as dear; walkers wade shallows at double cost and
// cannot enter deep water at all.
export function enterCost(state, unit, x, y) {
  const t = tileAt(state, x, y);
  if (t.solid) return Infinity;
  const swim = CLASSES[unit.cls].swim;
  if (t.deep) return swim ? 1 : Infinity;
  if (t.flooded === 1) return swim ? 1 : 2;
  if (swim && unit.cls === 'eel') return 1;
  return t.cost;
}

export function movePoints(state, unit) {
  let pts = unit.move;
  if (unit.cls === 'eel' && tileAt(state, unit.x, unit.y).flooded > 0) pts += 2;
  return pts;
}

// Dijkstra flood-fill: every tile the unit can end on, with its cheapest cost
// and the path taken (for the dotted preview line).
export function reachableTiles(state, unit) {
  const budget = movePoints(state, unit);
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0, path: [] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.id !== unit.id) continue;
      const step = enterCost(state, unit, nx, ny);
      if (!isFinite(step)) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  best.delete(key(unit.x, unit.y));
  return best;
}

export function inRange(unit, target) {
  const d = dist(unit, target);
  return d >= unit.range[0] && d <= unit.range[1];
}

// The forecast every attack shows before it is committed: damage, hit chance,
// and the named reasons (cover, high ground, wading) behind both numbers.
export function forecast(state, attacker, defender) {
  const reasons = [];
  let dmg = attacker.dmg;
  let hit = 90;
  const dTile = tileAt(state, defender.x, defender.y);
  const aTile = tileAt(state, attacker.x, attacker.y);
  if (attacker.range[1] > 1 && dTile.cover > 0) { hit -= dTile.cover; reasons.push(defender.name + ' in ' + dTile.name.toLowerCase() + ' cover −' + dTile.cover + '%'); }
  if (aTile.high && attacker.range[1] > 1) { hit += 10; dmg += 1; reasons.push('dune crest: +10% hit, +1 dmg'); }
  if (dTile.flooded === 1 && !CLASSES[defender.cls].swim) { hit += 10; reasons.push('defender wading: +10% hit'); }
  if (aTile.flooded === 1 && !CLASSES[attacker.cls].swim) { hit -= 15; reasons.push('attacker wading: −15% hit'); }
  if (dist(attacker, defender) === 1 && dTile.cover > 0) reasons.push('cover does not stop melee');
  hit = Math.max(35, Math.min(100, hit));
  return { dmg, hit, lethal: dmg >= defender.hp, reasons };
}

function log(state, text) { state.log.unshift(text); state.log = state.log.slice(0, 7); }

export function applyDamage(state, target, amount, source) {
  target.hp -= amount;
  target.flash = 1;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    target.hp = 0;
    log(state, target.name + ' is ' + (target.side === 'hero' ? 'down! The lantern gutters.' : 'dissolved back into brine.'));
    if (target.side === 'enemy') state.camp.kills += 1;
  }
  checkEnd(state);
}

export function checkEnd(state) {
  if (state.over) return;
  if (enemies(state).length === 0) state.over = 'won';
  else if (heroes(state).length === 0) state.over = 'lost';
}

// A hero attack (or the Tidecaller's heal). Returns a result the UI narrates.
export function heroAttack(state, attacker, target) {
  if (attacker.cls === 'tidecaller' && target.side === 'hero') {
    const healed = Math.min(4, target.maxHp - target.hp);
    target.hp += healed;
    attacker.acted = true;
    log(state, attacker.name + ' mends ' + target.name + ' for ' + healed + ' HP.');
    return { kind: 'heal', healed };
  }
  const f = forecast(state, attacker, target);
  const roll = Math.floor(state.rng() * 100);
  attacker.acted = true;
  if (roll < f.hit) {
    applyDamage(state, target, f.dmg, attacker);
    attacker.energy = Math.min(3, attacker.energy + 1);
    log(state, attacker.name + ' hits ' + target.name + ' for ' + f.dmg + ' (rolled ' + roll + ' vs ' + f.hit + '%).');
    return { kind: 'hit', dmg: f.dmg, roll, forecast: f };
  }
  log(state, attacker.name + ' misses ' + target.name + ' — rolled ' + roll + ' vs ' + f.hit + '%' +
    (f.reasons.length ? ' (' + f.reasons.join('; ') + ')' : '') + '.');
  return { kind: 'miss', roll, forecast: f };
}

// Push a unit one tile away from (fromX, fromY). Deep water drowns walkers.
export function shove(state, unit, fromX, fromY, tiles) {
  let moved = 0;
  for (let i = 0; i < tiles; i++) {
    const dx = Math.sign(unit.x - fromX), dy = Math.sign(unit.y - fromY);
    const nx = unit.x + (Math.abs(unit.x - fromX) >= Math.abs(unit.y - fromY) ? dx : 0);
    const ny = unit.y + (Math.abs(unit.x - fromX) >= Math.abs(unit.y - fromY) ? 0 : dy);
    if (!inBounds(nx, ny) || unitAt(state, nx, ny)) break;
    const t = tileAt(state, nx, ny);
    if (t.solid) break;
    unit.x = nx; unit.y = ny; moved += 1;
    if (t.deep && !CLASSES[unit.cls].swim) {
      log(state, unit.name + ' is shoved into deep water and takes 4 drowning damage!');
      applyDamage(state, unit, 4, null);
      break;
    }
  }
  return moved;
}

// Hero specials. Each costs energy and the hero's action; Second Wind instead
// refunds movement so the Skirmisher can strike and slip away.
export function heroSpecial(state, hero, target) {
  const cost = CLASSES[hero.cls].specialCost;
  if (hero.energy < cost || hero.acted) return { kind: 'denied' };
  hero.energy -= cost;
  if (hero.cls === 'skirmisher') {
    hero.moved = false;
    log(state, hero.name + ' catches a Second Wind — move again!');
    return { kind: 'wind' };
  }
  hero.acted = true;
  if (hero.cls === 'warden') {
    applyDamage(state, target, 3, hero);
    if (target.alive) shove(state, target, hero.x, hero.y, 1);
    log(state, hero.name + ' Shield Slams ' + target.name + ' for 3 and shoves it back.');
    return { kind: 'slam' };
  }
  if (hero.cls === 'harpooner') {
    applyDamage(state, target, 2, hero);
    if (target.alive) {
      // Drag toward the harpooner, stopping adjacent or when blocked.
      for (let i = 0; i < 2 && dist(hero, target) > 1; i++) {
        const before = { x: target.x, y: target.y };
        const nx = target.x + Math.sign(hero.x - target.x);
        const ny = target.y + Math.sign(hero.y - target.y);
        const tryX = Math.abs(hero.x - target.x) >= Math.abs(hero.y - target.y);
        const cand = tryX ? { x: nx, y: target.y } : { x: target.x, y: ny };
        if (!inBounds(cand.x, cand.y) || unitAt(state, cand.x, cand.y) || tileAt(state, cand.x, cand.y).solid) break;
        target.x = cand.x; target.y = cand.y;
        const t = tileAt(state, target.x, target.y);
        if (t.deep && !CLASSES[target.cls].swim) { applyDamage(state, target, 4, null); break; }
        if (target.x === before.x && target.y === before.y) break;
      }
    }
    log(state, hero.name + ' reels ' + target.name + ' in with the harpoon for 2.');
    return { kind: 'reel' };
  }
  if (hero.cls === 'tidecaller') {
    let pushed = 0;
    for (const e of enemies(state).filter((u) => dist(u, hero) === 1)) {
      applyDamage(state, e, 2, hero);
      if (e.alive && shove(state, e, hero.x, hero.y, 2) > 0) pushed += 1;
    }
    log(state, hero.name + ' calls a Surge — brine is hurled back (' + pushed + ' pushed).');
    return { kind: 'surge' };
  }
  return { kind: 'denied' };
}

// Enemy intent: each creature telegraphs whom it will strike and for how
// much, so the player phase is a puzzle with known stakes. Re-planned after
// every hero action because positions (and the tide) change the answer.
export function planIntents(state) {
  for (const e of enemies(state)) {
    const hs = heroes(state);
    if (!hs.length) { e.intent = null; continue; }
    const reach = reachableTiles(state, e);
    let best = null;
    for (const h of hs) {
      // Can it hit this hero after moving? Score by damage, then weakness.
      let canHit = inRange(e, h);
      if (!canHit) {
        for (const node of reach.values()) {
          const d = Math.abs(node.x - h.x) + Math.abs(node.y - h.y);
          if (d >= e.range[0] && d <= e.range[1]) { canHit = true; break; }
        }
      }
      const score = (canHit ? 100 : 0) + e.dmg * 4 - h.hp - dist(e, h) * 3 + (h.cls === 'tidecaller' ? 2 : 0);
      if (!best || score > best.score) best = { targetId: h.id, dmg: e.dmg, canHit, score };
    }
    e.intent = best;
  }
}

// One enemy activation: move toward its intent target (preferring a tile it
// can strike from, preferring water for swimmers), then attack if in range.
export function enemyActivate(state, e) {
  if (!e.alive || state.over) return;
  const hs = heroes(state);
  if (!hs.length) return;
  let target = hs.find((h) => h.id === (e.intent && e.intent.targetId)) || hs[0];
  if (!inRange(e, target)) {
    const reach = reachableTiles(state, e);
    let bestNode = null, bestScore = -Infinity;
    for (const node of reach.values()) {
      const d = Math.abs(node.x - target.x) + Math.abs(node.y - target.y);
      const strikes = d >= e.range[0] && d <= e.range[1];
      const wet = tileAt(state, node.x, node.y).flooded > 0 ? 2 : 0;
      const score = (strikes ? 50 : 0) - d * 3 + wet - node.cost * 0.1;
      if (score > bestScore) { bestScore = score; bestNode = node; }
    }
    if (bestNode) { e.x = bestNode.x; e.y = bestNode.y; }
  }
  if (!inRange(e, target)) {
    const alt = hs.filter((h) => inRange(e, h)).sort((a, b) => a.hp - b.hp)[0];
    if (alt) target = alt;
  }
  if (inRange(e, target)) {
    const f = forecast(state, e, target);
    const roll = Math.floor(state.rng() * 100);
    if (roll < f.hit) {
      log(state, e.name + ' hits ' + target.name + ' for ' + f.dmg + '.');
      applyDamage(state, target, f.dmg, e);
    } else {
      log(state, e.name + ' misses ' + target.name + ' — rolled ' + roll + ' vs ' + f.hit + '%' +
        (f.reasons.length ? ' (' + f.reasons.join('; ') + ')' : '') + '.');
    }
  } else {
    log(state, e.name + ' advances through the ' + tileAt(state, e.x, e.y).name.toLowerCase() + '.');
  }
}

// End of player phase: enemies act in order, then the tide turns. Walkers
// caught standing in newly deep water take drowning damage — the tide is a
// weapon for whoever planned around it.
export function runEnemyPhase(state) {
  for (const e of enemies(state)) {
    enemyActivate(state, e);
    if (state.over) return;
  }
  state.round += 1;
  state.camp.roundsPlayed += 1;
  const oldTide = state.tide;
  state.tide = tideForRound(state.round);
  if (state.tide !== oldTide) {
    log(state, '— Round ' + state.round + ': tide ' + (state.tide > oldTide ? 'rises' : 'falls') + '. —');
  } else {
    log(state, '— Round ' + state.round + ' —');
  }
  for (const u of state.units.filter((x) => x.alive)) {
    const t = tileAt(state, u.x, u.y);
    if (t.deep && !CLASSES[u.cls].swim) {
      log(state, u.name + ' is caught in deep water as the tide turns: 4 drowning damage!');
      applyDamage(state, u, 4, null);
      if (state.over) return;
    }
  }
  for (const h of heroes(state)) { h.moved = false; h.acted = false; }
  planIntents(state);
}
