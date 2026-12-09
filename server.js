import http from 'node:http';
import { parse } from 'node:url';
import dotenv from 'dotenv';
import next from 'next';

dotenv.config({ path: '.env.local' });
dotenv.config();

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
