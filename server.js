/**
 * PlanetHoster N0C (Phusion Passenger) Node.js Startup File (`server.js`)
 * Configure in N0C -> Langages -> Node.js -> Fichier de démarrage : `server.js`
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, parse } from 'node:url';
import dotenv from 'dotenv';
import next from 'next';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

for (const envFile of ['.env.production', '.env.local', '.env']) {
  const fullPath = path.join(__dirname, envFile);
  if (fs.existsSync(fullPath)) {
    dotenv.config({ path: fullPath, override: false });
  }
}

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || '0.0.0.0';
const parsedPort = Number(process.env.PORT || 3000);
const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      const parsedUrl = parse(req.url || '/', true);
      handle(req, res, parsedUrl);
    });

    server.listen(port, hostname, () => {
      console.log(
        `[ridemate] Next.js N0C server listening on http://${hostname}:${port} (env=${process.env.NODE_ENV || 'development'})`
      );
    });
  })
  .catch((err) => {
    console.error('[ridemate] Failed to start Next.js server:', err);
    process.exit(1);
  });
