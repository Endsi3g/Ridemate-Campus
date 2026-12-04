import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const src = resolve(root, 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs');
const dest = resolve(root, 'public/maplibre-gl-worker.mjs');

if (existsSync(src)) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  console.log('[ridemate] Copied maplibre-gl-worker.mjs to public/');
} else {
  console.warn('[ridemate] maplibre-gl-worker.mjs not found in node_modules; skipping copy.');
}
