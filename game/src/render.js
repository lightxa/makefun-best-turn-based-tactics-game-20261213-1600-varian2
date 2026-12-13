// Tidebound Lanterns — canvas rendering. Readable first: terrain colours say
// what a tile does, move range is a translucent wash that never hides units,
// enemy intent is a red tag with target and damage, and the right rail holds
// turn order, the selected hero, the forecast and the battle log.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H, CLASSES, TIDE_NAMES } from './config.js';
import { tileAt, heroes, enemies, forecast, inRange, reachableTiles, key } from './rules.js';

export const tileCenter = (x, y) => ({ px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 });

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color, lh = 17) {
  ctx.font = '500 ' + size + 'px system-ui, sans-serif';
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', '500'); line = w; yy += lh;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', '500');
  return yy + lh;
}

function drawTerrain(ctx, state, t) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const tile = tileAt(state, x, y);
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    ctx.fillStyle = tile.color;
    ctx.fillRect(px, py, TILE, TILE);
    // checker shading so the grid reads at thumbnail size
    if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(px, py, TILE, TILE); }
    ctx.strokeStyle = 'rgba(60,50,30,0.25)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    const cx = px + TILE / 2, cy = py + TILE / 2;
    if (tile.flooded > 0) { // animated wavelets
      ctx.strokeStyle = tile.deep ? 'rgba(220,245,255,0.55)' : 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = py + 20 + i * 26 + Math.sin(t / 500 + x + i) * 2;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) ctx.lineTo(px + 10 + s * 13, wy + Math.sin(s * 1.6 + t / 300) * 3);
        ctx.stroke();
      }
    }
    if (tile.name.startsWith('Kelp')) {
      ctx.strokeStyle = '#3f7a3a'; ctx.lineWidth = 3;
      for (const ox of [-16, 0, 16]) {
        ctx.beginPath(); ctx.moveTo(cx + ox, py + TILE - 10);
        ctx.quadraticCurveTo(cx + ox + 6, cy, cx + ox - 4, py + 14); ctx.stroke();
      }
      text(ctx, 'cover', px + TILE - 4, py + 10, 10, 'rgba(30,70,30,0.8)', 'right', '700');
    }
    if (tile.solid) {
      ctx.fillStyle = '#6f675a';
      ctx.beginPath(); ctx.moveTo(px + 8, py + TILE - 8); ctx.lineTo(cx - 6, py + 16);
      ctx.lineTo(cx + 18, py + 26); ctx.lineTo(px + TILE - 8, py + TILE - 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.moveTo(cx - 6, py + 16); ctx.lineTo(cx + 6, py + 30); ctx.lineTo(cx - 14, py + 34); ctx.closePath(); ctx.fill();
    }
    if (tile.high) {
      ctx.strokeStyle = 'rgba(150,110,40,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy + 14, 20, Math.PI, 0); ctx.stroke();
      text(ctx, 'HIGH', cx, py + 11, 10, 'rgba(120,85,20,0.9)', 'center', '800');
    }
    if (tile.lantern) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
      glow.addColorStop(0, 'rgba(255,205,90,0.75)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = glow; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#5a4632'; ctx.fillRect(cx - 3, cy - 4, 6, 20);
      ctx.fillStyle = '#ffcf5c'; rr(ctx, cx - 8, cy - 20, 16, 18, 4); ctx.fill();
      ctx.strokeStyle = '#8a6a2a'; ctx.stroke();
    }
    if (tile.flooded === 1 && !tile.wet) text(ctx, 'flooded', cx, py + TILE - 9, 10, 'rgba(10,70,90,0.85)', 'center', '700');
  }
}

// Distinct silhouettes per class: shield, harpoon, staff+orb, twin daggers;
// husk blob, spitter sac, brute bulk, eel ribbon.
function drawUnit(ctx, state, u, t) {
  const c = CLASSES[u.cls];
  const { px, py } = tileCenter(u.x, u.y);
  const bob = Math.sin(t / 420 + u.id * 1.7) * 1.6;
  const done = u.side === 'hero' && u.moved && u.acted;
  ctx.save();
  ctx.globalAlpha = done ? 0.55 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(px, py + 24, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  // body disc with class trim ring
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(px, py + bob, 21, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = c.trim; ctx.stroke();
  ctx.fillStyle = '#fff8ec';
  ctx.beginPath(); ctx.arc(px, py - 6 + bob, 9, 0, Math.PI * 2); ctx.fill(); // head
  ctx.strokeStyle = c.trim; ctx.fillStyle = c.trim; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  const by = py + bob;
  if (u.cls === 'warden') { // tower shield
    ctx.fillStyle = '#ffd166'; rr(ctx, px + 10, by - 12, 15, 30, 5); ctx.fill();
    ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 2; ctx.stroke();
  } else if (u.cls === 'harpooner') { // long harpoon diagonal
    ctx.beginPath(); ctx.moveTo(px - 16, by + 16); ctx.lineTo(px + 20, by - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 20, by - 20); ctx.lineTo(px + 11, by - 19); ctx.lineTo(px + 19, by - 11); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'tidecaller') { // staff with glowing orb
    ctx.beginPath(); ctx.moveTo(px + 15, by + 18); ctx.lineTo(px + 15, by - 14); ctx.stroke();
    const g = ctx.createRadialGradient(px + 15, by - 19, 1, px + 15, by - 19, 11);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(1, 'rgba(255,210,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px + 15, by - 19, 11, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'skirmisher') { // twin daggers
    ctx.beginPath(); ctx.moveTo(px - 14, by + 8); ctx.lineTo(px - 24, by - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 14, by + 8); ctx.lineTo(px + 24, by - 6); ctx.stroke();
  } else if (u.cls === 'brute') { // horns + bulk
    ctx.beginPath(); ctx.arc(px, by, 25, 0, Math.PI * 2); ctx.fillStyle = c.color; ctx.fill();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px - 12, by - 18); ctx.quadraticCurveTo(px - 26, by - 26, px - 24, by - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 12, by - 18); ctx.quadraticCurveTo(px + 26, by - 26, px + 24, by - 8); ctx.stroke();
  } else if (u.cls === 'spitter') { // throat sac
    ctx.fillStyle = '#b8d96a'; ctx.beginPath(); ctx.arc(px, by + 10, 11, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'eel') { // ribbon tail
    ctx.strokeStyle = c.trim; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(px - 8, by + 12);
    ctx.quadraticCurveTo(px - 26, by + 20 + Math.sin(t / 200 + u.id) * 4, px - 30, by + 4); ctx.stroke();
  } else { // husk: dripping fringe
    ctx.strokeStyle = c.trim; ctx.lineWidth = 2.4;
    for (const ox of [-14, -5, 5, 14]) { ctx.beginPath(); ctx.moveTo(px + ox, by + 16); ctx.lineTo(px + ox, by + 24); ctx.stroke(); }
  }
  // eyes: heroes calm dots, brine angry slits
  ctx.fillStyle = '#20303a';
  if (u.side === 'hero') { ctx.beginPath(); ctx.arc(px - 3.4, py - 7 + bob, 1.7, 0, 7); ctx.arc(px + 3.4, py - 7 + bob, 1.7, 0, 7); ctx.fill(); }
  else { ctx.fillRect(px - 6, py - 8 + bob, 4.4, 2.2); ctx.fillRect(px + 2, py - 8 + bob, 4.4, 2.2); }
  if (u.flash > 0) { ctx.fillStyle = 'rgba(255,60,40,' + (u.flash * 0.45) + ')'; ctx.beginPath(); ctx.arc(px, by, 23, 0, 7); ctx.fill(); }
  ctx.restore();
  // HP bar + number
  const w = 46;
  ctx.fillStyle = 'rgba(10,20,26,0.75)'; rr(ctx, px - w / 2, py + 27, w, 9, 4); ctx.fill();
  ctx.fillStyle = u.side === 'hero' ? '#57c785' : '#e05a4e';
  rr(ctx, px - w / 2 + 1, py + 28, (w - 2) * Math.max(0, u.hp / u.maxHp), 7, 3); ctx.fill();
  text(ctx, u.hp + '/' + u.maxHp, px, py + 31.5, 9.5, '#ffffff', 'center', '800');
  if (u.side === 'hero') { // energy pips
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < u.energy ? '#ffd166' : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(px - 12 + i * 12, py - 30, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,10,0.8)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
}

function drawIntent(ctx, state, u) {
  if (!u.intent) return;
  const target = state.units.find((x) => x.id === u.intent.targetId);
  if (!target || !target.alive) return;
  const { px, py } = tileCenter(u.x, u.y);
  const tp = tileCenter(target.x, target.y);
  ctx.save();
  ctx.strokeStyle = u.intent.canHit ? 'rgba(220,50,40,0.5)' : 'rgba(220,50,40,0.22)';
  ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
  ctx.beginPath(); ctx.moveTo(px, py - 34); ctx.lineTo(tp.px, tp.py - 34); ctx.stroke();
  ctx.setLineDash([]);
  const label = '⚔ ' + target.name.split(' ')[0] + ' −' + u.intent.dmg + (u.intent.canHit ? '' : ' (closing)');
  ctx.font = '800 12px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 14;
  const tagX = Math.max(BOARD_X + w / 2, Math.min(BOARD_X + COLS * TILE - w / 2, px));
  const tagY = Math.max(BOARD_Y + 2, py - 52);
  ctx.fillStyle = 'rgba(120,18,14,0.92)'; rr(ctx, tagX - w / 2, tagY, w, 19, 9); ctx.fill();
  text(ctx, label, tagX, tagY + 10, 12, '#ffe9e4', 'center', '800');
  ctx.restore();
}

export function drawGame(ctx, ui, t) {
  const { state } = ui;
  ctx.fillStyle = '#0e2a38'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#123a4d'); grad.addColorStop(1, '#0a1f2b');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // header
  text(ctx, '🌊 TIDEBOUND LANTERNS', 24, 30, 27, '#ffe9a8', 'left', '900');
  text(ctx, state.battle.name + '   ·   Round ' + state.round + '   ·   ' + enemies(state).length + ' brine left', 24, 58, 16, '#cfe8ef', 'left', '600');
  // tide meter
  const tx = 560;
  text(ctx, 'TIDE', tx, 26, 12, '#9fd4e0', 'left', '800');
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i <= state.tide ? '#3fa7c4' : 'rgba(255,255,255,0.18)';
    rr(ctx, tx + 44 + i * 30, 18, 24, 14, 4); ctx.fill();
  }
  text(ctx, TIDE_NAMES[state.tide], tx, 52, 14, state.tide === 2 ? '#ffb3a0' : '#cfe8ef', 'left', '700');

  drawTerrain(ctx, state, t);

  const sel = state.units.find((u) => u.id === state.selectedId && u.alive);
  // move-range wash + attackable rings
  if (sel && sel.side === 'hero' && ui.phase === 'play') {
    if (!sel.moved) {
      const reach = reachableTiles(state, sel);
      for (const node of reach.values()) {
        const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
        ctx.fillStyle = 'rgba(40,130,255,0.45)'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(190,230,255,0.95)'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      }
      if (ui.hover && reach.has(key(ui.hover.x, ui.hover.y))) {
        const node = reach.get(key(ui.hover.x, ui.hover.y));
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
        ctx.beginPath();
        const c0 = tileCenter(sel.x, sel.y); ctx.moveTo(c0.px, c0.py);
        for (const p of node.path) { const c = tileCenter(p.x, p.y); ctx.lineTo(c.px, c.py); }
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (!sel.acted) {
      for (const e of enemies(state)) {
        if (inRange(sel, e) || (sel.cls === 'tidecaller')) {
          const { px, py } = tileCenter(e.x, e.y);
          ctx.strokeStyle = inRange(sel, e) ? '#ff5a4e' : 'rgba(255,90,78,0.35)';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(px, py, 30 + Math.sin(t / 240) * 2, 0, 7); ctx.stroke();
        }
      }
    }
    const { px, py } = tileCenter(sel.x, sel.y);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5;
    rr(ctx, px - TILE / 2 + 3, py - TILE / 2 + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
  }
  if (ui.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    rr(ctx, BOARD_X + ui.hover.x * TILE + 1, BOARD_Y + ui.hover.y * TILE + 1, TILE - 2, TILE - 2, 6); ctx.stroke();
  }
  for (const u of state.units.filter((x) => x.alive)) drawUnit(ctx, state, u, t);
  for (const e of enemies(state)) drawIntent(ctx, state, e);

  drawRail(ctx, ui, sel);
  if (ui.phase === 'title') drawTitle(ctx, ui, t);
  if (ui.phase === 'upgrade') drawUpgrade(ctx, ui);
  if (ui.phase === 'victory' || ui.phase === 'defeat') drawEnd(ctx, ui);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,38,52,0.94)'; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(159,212,224,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawRail(ctx, ui, sel) {
  const { state } = ui;
  const x = BOARD_X + COLS * TILE + 18, w = VIEW_W - x - 18;
  panel(ctx, x, BOARD_Y, w, ROWS * TILE);
  let y = BOARD_Y + 22;
  text(ctx, 'TURN ORDER', x + 14, y, 13, '#9fd4e0', 'left', '800'); y += 22;
  for (const h of heroes(state)) {
    const done = h.moved && h.acted;
    ctx.fillStyle = CLASSES[h.cls].color; ctx.beginPath(); ctx.arc(x + 24, y, 9, 0, 7); ctx.fill();
    text(ctx, CLASSES[h.cls].glyph, x + 24, y + 0.5, 11, '#fff', 'center', '900');
    text(ctx, h.name + '  ' + h.hp + 'hp', x + 40, y, 14, done ? '#7d99a5' : '#eaf6f9', 'left', '700');
    text(ctx, done ? 'done' : (!h.moved && !h.acted ? 'move + act' : !h.moved ? 'move left' : 'act left'),
      x + w - 12, y, 12, done ? '#7d99a5' : '#ffd166', 'right', '700');
    y += 24;
  }
  text(ctx, 'then the brine acts — intents shown in red', x + 14, y, 12, '#e8a49c', 'left', '600'); y += 26;
  ctx.strokeStyle = 'rgba(159,212,224,0.25)'; ctx.beginPath(); ctx.moveTo(x + 12, y); ctx.lineTo(x + w - 12, y); ctx.stroke(); y += 20;

  if (sel) {
    const c = CLASSES[sel.cls];
    text(ctx, sel.name.toUpperCase(), x + 14, y, 17, '#ffe9a8', 'left', '900'); y += 22;
    text(ctx, 'HP ' + sel.hp + '/' + sel.maxHp + ' · Move ' + sel.move + ' · Dmg ' + sel.dmg +
      ' · Range ' + sel.range[0] + (sel.range[1] > sel.range[0] ? '–' + sel.range[1] : '') +
      ' · Energy ' + sel.energy + '/3', x + 14, y, 13.5, '#eaf6f9', 'left', '600'); y += 8;
    y = wrap(ctx, c.blurb, x + 14, y + 10, w - 28, 13, '#b9d6de', 17) + 4;
    // forecast for hovered enemy
    const hoverUnit = ui.hover && state.units.find((u) => u.alive && u.x === ui.hover.x && u.y === ui.hover.y);
    if (hoverUnit && hoverUnit.side === 'enemy' && !sel.acted && inRange(sel, hoverUnit)) {
      const f = forecast(state, sel, hoverUnit);
      ctx.fillStyle = 'rgba(120,18,14,0.55)'; rr(ctx, x + 10, y, w - 20, 58, 9); ctx.fill();
      text(ctx, 'FORECAST vs ' + hoverUnit.name, x + 18, y + 15, 13, '#ffd9d2', 'left', '800');
      text(ctx, f.dmg + ' dmg · ' + f.hit + '% hit' + (f.lethal ? ' · LETHAL ☠' : ' · leaves ' + (hoverUnit.hp - f.dmg) + 'hp'),
        x + 18, y + 35, 15, '#ffffff', 'left', '800');
      if (f.reasons.length) text(ctx, f.reasons.join('; '), x + 18, y + 51, 11.5, '#f0c9c2', 'left', '600');
      y += 66;
    } else if (hoverUnit) {
      const tile = tileAt(state, hoverUnit.x, hoverUnit.y);
      text(ctx, hoverUnit.name + ' · ' + hoverUnit.hp + 'hp · on ' + tile.name.toLowerCase(), x + 14, y + 10, 13, '#eaf6f9', 'left', '600');
      y += 30;
    } else if (ui.hover) {
      const tile = tileAt(state, ui.hover.x, ui.hover.y);
      text(ctx, tile.name + (tile.cover ? ' · cover −' + tile.cover + '% vs ranged' : '') +
        (tile.flooded === 1 ? ' · wading costs 2' : tile.deep ? ' · walkers cannot enter' : ''),
        x + 14, y + 10, 13, '#b9d6de', 'left', '600');
      y += 30;
    }
    // action buttons (rects shared with input via ui.buttons)
    ui.buttons = [];
    const bw = (w - 36) / 2;
    const canSpecial = sel.energy >= c.specialCost && !sel.acted || (sel.cls === 'skirmisher' && sel.energy >= c.specialCost && sel.moved);
    const btns = [
      { id: 'special', label: '✦ ' + c.special + ' (' + c.specialCost + '⚡)', enabled: canSpecial },
      { id: 'wait', label: 'Wait / Done', enabled: true },
      { id: 'undo', label: '↩ Undo move', enabled: !!ui.undo },
      { id: 'endturn', label: 'End Turn ▶', enabled: ui.phase === 'play' },
    ];
    btns.forEach((b, i) => {
      const bx = x + 12 + (i % 2) * (bw + 12), by = y + Math.floor(i / 2) * 46;
      ctx.fillStyle = b.id === 'endturn' ? '#b23a2e' : b.enabled ? '#1d5a74' : 'rgba(255,255,255,0.08)';
      rr(ctx, bx, by, bw, 38, 9); ctx.fill();
      text(ctx, b.label, bx + bw / 2, by + 19, 14, b.enabled || b.id === 'endturn' ? '#ffffff' : '#7d99a5', 'center', '800');
      ui.buttons.push({ ...b, x: bx, y: by, w: bw, h: 38 });
    });
    y += 100;
  } else {
    text(ctx, 'Click a hero to command them.', x + 14, y + 6, 14, '#eaf6f9', 'left', '600'); y += 34;
    ui.buttons = [{ id: 'endturn', x: x + 12, y, w: w - 24, h: 40, enabled: ui.phase === 'play' }];
    ctx.fillStyle = '#b23a2e'; rr(ctx, x + 12, y, w - 24, 40, 9); ctx.fill();
    text(ctx, 'End Turn ▶', x + w / 2, y + 20, 15, '#fff', 'center', '800');
    y += 52;
  }
  ctx.strokeStyle = 'rgba(159,212,224,0.25)'; ctx.beginPath(); ctx.moveTo(x + 12, y); ctx.lineTo(x + w - 12, y); ctx.stroke(); y += 18;
  text(ctx, 'BATTLE LOG', x + 14, y, 12, '#9fd4e0', 'left', '800'); y += 18;
  for (const line of state.log.slice(0, 6)) {
    y = wrap(ctx, '· ' + line, x + 14, y, w - 28, 12.5, '#cfe0e6', 16) + 2;
    if (y > BOARD_Y + ROWS * TILE - 44) break;
  }
  text(ctx, 'Click hero → blue tile moves · red ring attacks', x + 14, BOARD_Y + ROWS * TILE - 26, 11.5, '#8fb6c2', 'left', '600');
  text(ctx, 'Keys: 1–4 select · Space end turn · U undo · R restart', x + 14, BOARD_Y + ROWS * TILE - 10, 11.5, '#8fb6c2', 'left', '600');
}

function overlay(ctx) {
  ctx.fillStyle = 'rgba(6,22,32,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
function drawTitle(ctx, ui, t) {
  overlay(ctx);
  const cx = VIEW_W / 2;
  text(ctx, '🌊', cx, 150 + Math.sin(t / 500) * 4, 54, '#fff', 'center');
  text(ctx, 'TIDEBOUND LANTERNS', cx, 215, 58, '#ffe9a8', 'center', '900');
  text(ctx, 'Turn-based tactics where the tide is a weapon', cx, 256, 21, '#cfe8ef', 'center', '600');
  const lines = [
    'Command 4 lantern-keepers against the brine across 3 battles.',
    'The tide floods low sand every round: shallows slow your crew,',
    'deep water drowns walkers — but the brine swims. Shove, reel and',
    'surge enemies into the water, or be caught by it yourself.',
    'Enemy intent is always shown. Every attack forecasts its damage',
    'and hit chance, with the reasons. No surprises, only plans.',
  ];
  lines.forEach((l, i) => text(ctx, l, cx, 312 + i * 27, 17.5, '#eaf6f9', 'center', '500'));
  ctx.fillStyle = '#b23a2e'; rr(ctx, cx - 150, 500, 300, 56, 12); ctx.fill();
  text(ctx, '▶  LIGHT THE LANTERNS', cx, 528, 20, '#fff', 'center', '900');
  ui.titleButton = { x: cx - 150, y: 500, w: 300, h: 56 };
  text(ctx, 'Mouse + keyboard · Enter to start · a full campaign takes ~10 minutes', cx, 592, 14, '#9fd4e0', 'center', '600');
}
function drawUpgrade(ctx, ui) {
  overlay(ctx);
  const cx = VIEW_W / 2;
  text(ctx, '🏮 BATTLE WON', cx, 190, 44, '#ffe9a8', 'center', '900');
  text(ctx, 'The lanterns hold. Choose one gift for the crew before the next shore:', cx, 232, 18, '#eaf6f9', 'center', '600');
  ui.upgradeButtons = ui.upgradeChoices.map((up, i) => {
    const bx = cx - 450 + i * 310, by = 300;
    ctx.fillStyle = 'rgba(20,60,80,0.97)'; rr(ctx, bx, by, 280, 170, 14); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, String(i + 1), bx + 140, by + 34, 26, '#ffd166', 'center', '900');
    text(ctx, up.name, bx + 140, by + 76, 19, '#ffffff', 'center', '800');
    wrap(ctx, up.text, bx + 24, by + 112, 232, 15, '#cfe8ef', 20);
    return { ...up, x: bx, y: by, w: 280, h: 170 };
  });
}
function drawEnd(ctx, ui) {
  overlay(ctx);
  const cx = VIEW_W / 2, won = ui.phase === 'victory';
  text(ctx, won ? '🏮 THE SHORE IS LIT' : '🌑 THE LANTERNS GO OUT', cx, 250, 48, won ? '#ffe9a8' : '#e8a49c', 'center', '900');
  text(ctx, won ? 'Every brine creature dissolved. The tide keeps its own counsel, and the crew keeps the light.'
                : 'The brine takes the shore this time. The tide, at least, is predictable — plan around it.',
    cx, 305, 18, '#eaf6f9', 'center', '600');
  text(ctx, 'Battles reached: ' + (ui.state.camp.battleIndex + 1) + ' of 3 · Rounds played: ' + ui.state.camp.roundsPlayed +
    ' · Brine dissolved: ' + ui.state.camp.kills, cx, 350, 16, '#cfe8ef', 'center', '600');
  ctx.fillStyle = '#b23a2e'; rr(ctx, cx - 150, 410, 300, 56, 12); ctx.fill();
  text(ctx, '↻  PLAY AGAIN', cx, 438, 20, '#fff', 'center', '900');
  ui.titleButton = { x: cx - 150, y: 410, w: 300, h: 56 };
}
