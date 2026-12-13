// Tidebound Lanterns — entry point: canvas setup, mouse/keyboard command
// flow (select hero → move → attack/special/heal → end turn), campaign
// progression through 3 battles with an upgrade pick between them.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H, CLASSES, UPGRADES } from './config.js';
import {
  newCampaign, startBattle, heroes, enemies, unitAt, reachableTiles, inRange,
  heroAttack, heroSpecial, runEnemyPhase, planIntents, key,
} from './rules.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';
import { wakeAudio, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
let ui;
if (params.has('shot')) {
  const staged = stageShot(params.get('shot'));
  ui = { ...staged, buttons: [], undo: null, specialArmed: false };
} else {
  const camp = newCampaign((Math.random() * 1e9) | 0);
  ui = { camp, state: startBattle(camp), phase: 'title', hover: null, buttons: [], undo: null, specialArmed: false };
}

function announce(s) { status.textContent = s; }
function selected() { return ui.state.units.find((u) => u.id === ui.state.selectedId && u.alive) || null; }

function afterAction() {
  planIntents(ui.state);
  const sel = selected();
  if (ui.state.over === 'won') return battleWon();
  if (ui.state.over === 'lost') { ui.phase = 'defeat'; sfx.lose(); announce('Defeat. The lanterns go out.'); return; }
  if (sel && sel.moved && sel.acted) {
    const next = heroes(ui.state).find((h) => !(h.moved && h.acted));
    ui.state.selectedId = next ? next.id : null;
  }
}

function battleWon() {
  sfx.win();
  if (ui.camp.battleIndex >= 2) { ui.phase = 'victory'; announce('Victory. The shore is lit.'); return; }
  // Offer three distinct upgrades, rotating by battle so runs differ.
  const start = ui.camp.battleIndex * 2;
  ui.upgradeChoices = [0, 1, 2].map((i) => UPGRADES[(start + i) % UPGRADES.length]);
  ui.phase = 'upgrade';
  announce('Battle won. Choose an upgrade.');
}

function pickUpgrade(up) {
  if (up.id === 'hull') ui.camp.mods.hp += 3;
  if (up.id === 'boots') ui.camp.mods.move += 1;
  if (up.id === 'oil') ui.camp.mods.dmg += 1;
  if (up.id === 'focus') ui.camp.mods.energy += 1;
  ui.camp.battleIndex += 1;
  ui.state = startBattle(ui.camp);
  ui.phase = 'play'; ui.undo = null; ui.specialArmed = false;
  ui.state.selectedId = heroes(ui.state)[0].id;
  announce(ui.state.battle.name);
}

function endTurn() {
  if (ui.phase !== 'play') return;
  const tideBefore = ui.state.tide;
  runEnemyPhase(ui.state);
  ui.undo = null; ui.specialArmed = false;
  if (ui.state.tide !== tideBefore) sfx.tide();
  if (ui.state.over === 'won') return battleWon();
  if (ui.state.over === 'lost') { ui.phase = 'defeat'; sfx.lose(); return; }
  const first = heroes(ui.state)[0];
  ui.state.selectedId = first ? first.id : null;
  announce('Round ' + ui.state.round + '. Your move.');
}

function restart() {
  const camp = newCampaign((Math.random() * 1e9) | 0);
  ui = { camp, state: startBattle(camp), phase: 'play', hover: null, buttons: [], undo: null, specialArmed: false };
  ui.state.selectedId = heroes(ui.state)[0].id;
}

function boardTile(ev) {
  const r = canvas.getBoundingClientRect();
  const px = (ev.clientX - r.left) * (VIEW_W / r.width);
  const py = (ev.clientY - r.top) * (VIEW_H / r.height);
  const x = Math.floor((px - BOARD_X) / TILE), y = Math.floor((py - BOARD_Y) / TILE);
  return { px, py, x, y, onBoard: x >= 0 && y >= 0 && x < COLS && y < ROWS };
}
const inRect = (px, py, b) => b && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;

function clickButton(id) {
  const sel = selected();
  if (id === 'endturn') return endTurn();
  if (!sel) return;
  if (id === 'wait') { sel.moved = true; sel.acted = true; ui.undo = null; afterAction(); }
  if (id === 'undo' && ui.undo) {
    sel.x = ui.undo.x; sel.y = ui.undo.y; sel.moved = false; ui.undo = null;
    planIntents(ui.state); sfx.select();
  }
  if (id === 'special') {
    if (sel.cls === 'skirmisher' || sel.cls === 'tidecaller') {
      const r = heroSpecial(ui.state, sel, null);
      if (r.kind !== 'denied') { sfx.special(); ui.undo = null; afterAction(); }
    } else {
      ui.specialArmed = !ui.specialArmed;
      announce(ui.specialArmed ? 'Choose a target for ' + CLASSES[sel.cls].special + '.' : 'Special cancelled.');
      sfx.select();
    }
  }
}

canvas.addEventListener('pointermove', (ev) => {
  const t = boardTile(ev);
  ui.hover = t.onBoard ? { x: t.x, y: t.y } : null;
});

canvas.addEventListener('pointerdown', (ev) => {
  wakeAudio();
  const t = boardTile(ev);
  if (ui.phase === 'title' || ui.phase === 'victory' || ui.phase === 'defeat') {
    if (inRect(t.px, t.py, ui.titleButton)) {
      if (ui.phase === 'title') { ui.phase = 'play'; ui.state.selectedId = heroes(ui.state)[0].id; }
      else restart();
      sfx.select();
    }
    return;
  }
  if (ui.phase === 'upgrade') {
    const up = (ui.upgradeButtons || []).find((b) => inRect(t.px, t.py, b));
    if (up) { pickUpgrade(up); sfx.heal(); }
    return;
  }
  if (ui.phase !== 'play') return;
  const btn = (ui.buttons || []).find((b) => inRect(t.px, t.py, b));
  if (btn) return clickButton(btn.id);
  if (!t.onBoard) return;
  const clicked = unitAt(ui.state, t.x, t.y);
  const sel = selected();
  // Attack / heal / special target?
  if (sel && clicked && clicked.id !== sel.id && !sel.acted) {
    if (ui.specialArmed && clicked.side === 'enemy' && inRange(sel, clicked)) {
      const r = heroSpecial(ui.state, sel, clicked);
      ui.specialArmed = false; ui.undo = null;
      if (r.kind !== 'denied') { sfx.special(); afterAction(); }
      return;
    }
    if (clicked.side === 'enemy' && inRange(sel, clicked)) {
      const r = heroAttack(ui.state, sel, clicked);
      ui.undo = null;
      if (r.kind === 'hit') sfx.hit(); else if (r.kind === 'miss') sfx.miss();
      afterAction();
      return;
    }
    if (clicked.side === 'hero' && sel.cls === 'tidecaller' && clicked.hp < clicked.maxHp &&
        Math.abs(clicked.x - sel.x) + Math.abs(clicked.y - sel.y) <= 2) {
      heroAttack(ui.state, sel, clicked);
      ui.undo = null; sfx.heal(); afterAction();
      return;
    }
  }
  // Select a hero?
  if (clicked && clicked.side === 'hero') {
    ui.state.selectedId = clicked.id; ui.specialArmed = false; sfx.select();
    announce(clicked.name + ' selected.');
    return;
  }
  // Move the selected hero?
  if (sel && !sel.moved && !clicked) {
    const reach = reachableTiles(ui.state, sel);
    if (reach.has(key(t.x, t.y))) {
      ui.undo = { x: sel.x, y: sel.y };
      sel.x = t.x; sel.y = t.y; sel.moved = true;
      sfx.move(); planIntents(ui.state);
      if (sel.acted) afterAction();
      return;
    }
  }
});

window.addEventListener('keydown', (ev) => {
  wakeAudio();
  const k = ev.key.toLowerCase();
  if (ui.phase === 'title' && (k === 'enter' || k === ' ')) {
    ui.phase = 'play'; ui.state.selectedId = heroes(ui.state)[0].id; return;
  }
  if ((ui.phase === 'victory' || ui.phase === 'defeat') && (k === 'enter' || k === 'r')) return restart();
  if (ui.phase === 'upgrade' && ['1', '2', '3'].includes(k)) return pickUpgrade(ui.upgradeChoices[Number(k) - 1]);
  if (ui.phase !== 'play') return;
  if (['1', '2', '3', '4'].includes(k)) {
    const h = heroes(ui.state)[Number(k) - 1];
    if (h) { ui.state.selectedId = h.id; ui.specialArmed = false; sfx.select(); }
  }
  if (k === ' ' || k === 'enter') { ev.preventDefault(); endTurn(); }
  if (k === 'u') clickButton('undo');
  if (k === 'r') restart();
  if (k === 'tab') {
    ev.preventDefault();
    const hs = heroes(ui.state).filter((h) => !(h.moved && h.acted));
    if (hs.length) {
      const i = hs.findIndex((h) => h.id === ui.state.selectedId);
      ui.state.selectedId = hs[(i + 1) % hs.length].id;
    }
  }
});

function frame(t) {
  for (const u of ui.state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.03);
  drawGame(ctx, ui, t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
