import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { WebSocketServer } from 'ws';
import { config } from './config';
import fsRoutes from './routes/fs';
import buildRoutes from './routes/builds';
import keystoreRoutes from './routes/keystores';
import expoTokenRoutes from './routes/expoTokens';
import { buildHub } from './ws/hub';
import * as db from './store/db';
import { readLogFile } from './build/manager';
import { refuseReason } from './util/requestGuard';
import type { BuildWsMessage } from './types';

async function main() {
  const app = Fastify({ logger: true, bodyLimit: 1024 * 1024 });

  // Refuse foreign Hosts (DNS rebinding) and foreign browser Origins before any route runs.
  app.addHook('onRequest', async (request, reply) => {
    const reason = refuseReason(request.raw);
    if (reason) return reply.code(403).send({ error: reason });
  });

  await app.register(cors, { origin: config.corsOrigins.includes('*') ? true : config.corsOrigins });
  await app.register(multipart, {
    limits: { fileSize: 64 * 1024 * 1024 }, // keystores are tiny; 64MB is generous headroom
  });

  app.get('/api/health', async () => ({ ok: true }));

  await app.register(fsRoutes);
  await app.register(buildRoutes);
  await app.register(keystoreRoutes);
  await app.register(expoTokenRoutes);

  await app.ready();

  // Live build dashboard socket: GET /ws/builds/:id. Handled as a raw `ws` upgrade on
  // Fastify's underlying HTTP server rather than a plugin, so we have direct control
  // over per-build subscriber routing (see ws/hub.ts).
  // Clients never send us data, so cap incoming frames tiny (default is 100 MiB).
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  app.server.on('upgrade', (request, socket, head) => {
    // A socket error (reset, bad frame) must never become an uncaught exception.
    socket.on('error', () => socket.destroy());
    if (refuseReason(request)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    let pathname: string;
    try {
      pathname = new URL(request.url ?? '', 'http://internal').pathname;
    } catch {
      // e.g. a request target of "//" makes URL() throw; just drop the connection.
      socket.destroy();
      return;
    }
    const match = pathname.match(/^\/ws\/builds\/([^/]+)$/);
    if (!match) {
      socket.destroy();
      return;
    }
    const buildId = match[1];
    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.on('error', () => ws.terminate());
      const build = db.getBuild(buildId);
      if (!build) {
        ws.close(4404, 'Build not found');
        return;
      }
      const snapshot: BuildWsMessage = {
        type: 'snapshot',
        build,
        phases: db.listPhases(buildId),
        log: readLogFile(buildId),
        stats: db.listStatSamples(buildId),
      };
      ws.send(JSON.stringify(snapshot));
      buildHub.subscribe(buildId, ws);
    });
  });

  // A crash leaves builds stuck as queued/starting/running, which would block those
  // projects forever (activeBuildForAppPath). Anything still active at startup is stale.
  const stale = db.failStaleBuilds();
  if (stale > 0) app.log.warn(`Marked ${stale} interrupted build(s) from a previous run as failed`);

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`expo-builder-local orchestrator listening on ${config.host}:${config.port}`);
  app.log.info(`Allowed browse roots: ${config.allowedRoots.join(', ')}`);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
