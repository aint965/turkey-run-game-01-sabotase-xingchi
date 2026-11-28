// Sabotase Dapur — the entrypoint for turkey-run-game-01 (Node 22, stdlib
// only). It copies this repo's game/ and screenshots/ beside it into the
// output directory and writes /output/dossier.json, the summary the judge
// reads, using the vendored make.fun library.
//
// The game itself is a Three.js top-down 3/4 kitchen-sabotage stealth game:
// one dense kitchen, three missions that all gate the win (padamkan oven,
// sembunyikan pisau ukir, bebaskan 2 kalkun di kandang), and Bram the farmer
// hunting the turkey with a patrol / suspicious / chase / search FSM. Corn
// is score-only. Screenshots are staged from the real game via ?shot= hooks.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Empty the output directory file-by-file. Never remove the directory
// itself: on the grader it is a mount point.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files, in all, or a path under game/ over 1000 bytes).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log(`Sabotase Dapur packaged into ${out}`);
