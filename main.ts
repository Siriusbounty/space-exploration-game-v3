// Driftline Survey — the hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/: plain files a desktop browser opens
// offline. This program copies game/ and screenshots/ into the output directory and
// writes dossier.json there with the kit's vendored buildDossier, byte for byte the
// dossier the scorer rebuilds and compares. Run it locally the same way the grader
// does, with MAKEFUN_OUTPUT_DIR standing in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps mirror the scorer's own (see the kit's RULES.txt, "The gate"): the dossier
// text is capped, screenshots are at most 4 files of at most 256 KiB, and game/ holds
// at most 993 entries and 48 MiB with no path over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // A refusal here is a refusal at the gate: say what was refused and fail the run, so
  // a local run shows the problem before the entry is ever submitted.
  console.error(`main.ts: dossier refused: ${err.message}`);
  process.exitCode = 1;
}
