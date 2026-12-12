// After `astro build`: print what the build left out because the team still has to supply it
// (MASTER_PROMPT Part M), and add .nojekyll so GitHub Pages serves the _astro/ folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(ROOT, 'dist');
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

const file = path.join(ROOT, '.astro', 'omitted-todos.jsonl');
const seen = new Map();
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const { what, where } = JSON.parse(line);
      if (!seen.has(what)) seen.set(what, new Set());
      if (where) seen.get(what).add(where);
    } catch { /* skip a broken line */ }
  }
  fs.rmSync(file);
}
if (seen.size) {
  console.log(`\n[postbuild] ${seen.size} item(s) left out until the team supplies them:`);
  for (const [what, where] of seen) console.log(`  - ${what}${where.size ? `  (${[...where].join(', ')})` : ''}`);
} else {
  console.log('[postbuild] nothing left out');
}
