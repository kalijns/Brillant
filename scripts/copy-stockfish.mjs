// Copie le build "lite single-thread" de Stockfish (JS + WASM) dans public/stockfish
// pour qu'il soit servi tel quel et chargé comme Web Worker.
import { existsSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const src = join('node_modules', 'stockfish', 'bin');
const dest = join('public', 'stockfish');

if (!existsSync(src)) {
  console.warn('[copy-stockfish] paquet "stockfish" absent, copie ignorée.');
  process.exit(0);
}

const files = readdirSync(src).filter((f) => /lite-single.*\.(js|wasm)$/.test(f));
if (files.length === 0) {
  console.warn('[copy-stockfish] aucun build lite-single trouvé dans', src);
  process.exit(0);
}

mkdirSync(dest, { recursive: true });
for (const f of files) {
  // Nom stable, indépendant de la version du paquet.
  const target = f.endsWith('.wasm') ? 'stockfish.wasm' : 'stockfish.js';
  copyFileSync(join(src, f), join(dest, target));
  console.log(`[copy-stockfish] ${f} -> ${join(dest, target)}`);
}
