// Tidebound Lanterns — turn-based tactics on a flooding reef (Node 22,
// standard library only). The game is this directory's game/ folder: plain
// static files a desktop browser loads offline (game/index.html plus its ES
// modules, no library, no network request). Four lantern-keepers fight the
// brine across three battles while the tide floods low sand into shallows
// and deep water on a fixed cycle; enemy intent is telegraphed, every attack
// forecasts damage and hit chance with reasons, and heroes shove, reel and
// surge foes into drowning water. This program hands the game in: it copies
// game/ and screenshots/ beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse (screenshot count/size, game file
// count/bytes/path length beside /output's own entry cap).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Tidebound Lanterns: game, screenshots and dossier.json written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: ' + err.message);
  process.exitCode = 1;
}

// A short receipt for local runs (the grader ignores stdout): what was handed
// in, so a missing screenshot or an empty game folder is obvious at a glance.
import { readdirSync, statSync } from 'node:fs';
function receipt(dir: string, label: string): void {
  try {
    const names = readdirSync(dir).sort();
    const bytes = names.reduce((sum, n) => sum + statSync(join(dir, n)).size, 0);
    console.log(label + ': ' + names.length + ' entries, ' + bytes + ' bytes (' + names.join(', ') + ')');
  } catch {
    console.log(label + ': unreadable');
  }
}
receipt(join(out, 'screenshots'), 'screenshots');
receipt(join(out, 'game', 'src'), 'game/src');
