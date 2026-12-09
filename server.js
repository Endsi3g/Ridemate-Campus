/**
 * PlanetHoster N0C (Phusion Passenger) & Node.js Standalone Entrypoint
 *
 * In PlanetHoster N0C -> Langages -> Node.js:
 *   - Node.js version: 20 or 22
 *   - Application startup file (Fichier de démarrage): server.js
 *
 * Build steps on N0C / VPS before starting:
 *   npm install --legacy-peer-deps
 *   npm run build
 *   cp -r public .next/standalone/public
 *   mkdir -p .next/standalone/.next && cp -r .next/static .next/standalone/.next/static
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env.production or .env if present on PlanetHoster N0C
for (const envFile of ['.env.production', '.env.local', '.env']) {
  const fullPath = path.join(__dirname, envFile);
  if (fs.existsSync(fullPath)) {
    dotenv.config({ path: fullPath, override: false });
  }
}

process.env.NODE_ENV = process.env.NODE_ENV || 'production';
process.env.HOSTNAME = process.env.HOSTNAME || '0.0.0.0';
process.env.PORT = process.env.PORT || '3000';

const standaloneServer = path.join(__dirname, '.next', 'standalone', 'server.js');
if (!fs.existsSync(standaloneServer)) {
  console.error(
    '[ridemate] Missing .next/standalone/server.js. Run `npm run build` first.'
  );
  process.exit(1);
}

await import(new URL(`file://${standaloneServer.replace(/\\/g, '/')}`).href);
