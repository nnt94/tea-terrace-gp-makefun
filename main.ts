// TEA TERRACE GP — hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html plus its ES modules, no library, no
// network request). This program copies game/ and screenshots/ beside this
// file into /output and writes /output/dossier.json with the vendored
// make.fun library, which is the summary the judge reads.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The four highland circuits the entry ships, named here so the hand-in log
// says what was handed in. The game itself defines them in game/src/tracks.js.
const TRACKS = ['Tea Terraces', 'Bamboo Mist', 'Salt Fields', 'Indigo Highlands'];

function copyTree(from: string, to: string): number {
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  let files = 0;
  for (const name of readdirSync(to, { recursive: true }) as string[]) {
    if (statSync(join(to, name)).isFile()) files += 1;
  }
  return files;
}

mkdirSync(out, { recursive: true });
const gameFiles = copyTree(join(here, 'game'), join(out, 'game'));
const shotFiles = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
// Revision pass: the judge reads the cover first, so refuse to hand in a
// dossier whose screenshot set is short instead of failing silently later.
if (shotFiles < 3 || shotFiles > 4) {
  console.error(`tea-terrace-gp: expected 3-4 screenshots, found ${shotFiles}`);
  process.exitCode = 1;
}

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB, more than 993 entries in game/, 48 MiB of game files, a path
// over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(
    `tea-terrace-gp: ${TRACKS.length} tracks (${TRACKS.join(', ')}), ` +
      `${gameFiles} game files, ${shotFiles} screenshots, ` +
      `dossier.json ${Buffer.byteLength(dossier)} bytes -> ${out}`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}
