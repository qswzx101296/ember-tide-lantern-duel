// Ember & Tide: Lantern Duel — an original two-hero card battler for make.fun.
// You and a rival lantern-keeper trade turns on a festival table: spend lantern
// energy to play Ember, Tide, Leaf and Star cards, summon minions (some Swift,
// some Guard), cast spells, and attack with ready minions until one hero's
// 30 life is gone. Deterministic seeded decks, a sensible AI opponent,
// Canvas 2D vector art and WebAudio-synthesized sound — no external assets.
//
// This entry point copies game/ and screenshots/ beside it into the output
// directory (MAKEFUN_OUTPUT_DIR, else /output) and writes dossier.json there
// via the vendored make.fun game library. Node 22 standard library only.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Preflight: fail with a plain message (not a stack trace) when the entry
// beside this file is incomplete, before anything is copied anywhere.
for (const required of ['game/index.html', 'game/src/main.js', 'screenshots']) {
  if (!existsSync(join(here, required))) {
    console.error(`missing ${required} beside main.ts — the entry is incomplete`);
    process.exit(1);
  }
}
const screenshotCount = readdirSync(join(here, 'screenshots'))
  .filter((name) => /\.(?:png|jpe?g)$/i.test(name)).length;
if (screenshotCount < 3 || screenshotCount > 4) {
  console.error(`screenshots/ holds ${screenshotCount} images — an entry needs 3 or 4`);
  process.exit(1);
}

try {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(
    `Ember & Tide entry copied to ${out} ` +
    `(game/ + ${screenshotCount} screenshots); ` +
    `dossier.json written (${dossier.length} bytes)`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}
