import { defineConfig } from 'eslint/config';
import next from 'eslint-config-next';

export default defineConfig([
  {
    ignores: [
      '.next/**',
      '.next-dev/**',
      'dist/**',
      '.vinext/**',
      '.wrangler/**',
      'public/maplibre-gl-worker.mjs',
      'components/ui/map.tsx',
    ],
  },
  {
    extends: [...next],
  },
]);
