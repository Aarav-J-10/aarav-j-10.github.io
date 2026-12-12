// Starts the Astro dev server from the project folder, wherever it is launched from
// (the build-time file checks read paths relative to the project root).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const port = Number(process.env.PORT) || 4321;
const { dev } = await import('astro');
await dev({ root, server: { host: '127.0.0.1', port } });
