import { Redis } from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';
import { env } from './config/env.js';
import { createApp } from './app.js';

async function bootstrap() {
  const instance = createApp();

  await instance.storage.init();
  await instance.authService.ensureSuperadminSeeded();
  console.log(`[Server] Storage initialized in "${env.STORAGE_MODE}" mode.`);

  if (env.STORAGE_MODE === 'database' && env.REDIS_URL) {
    let pubClient: Redis | undefined;
    let subClient: Redis | undefined;
    try {
      pubClient = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 2 });
      subClient = pubClient.duplicate({ lazyConnect: true, maxRetriesPerRequest: 2 });
      pubClient.on('error', (err) => {
        console.warn('[Server] Redis pub client error:', err.message);
      });
      subClient.on('error', (err) => {
        console.warn('[Server] Redis sub client error:', err.message);
      });
      await Promise.all([pubClient.connect(), subClient.connect()]);
      instance.io.adapter(createAdapter(pubClient, subClient));
      console.log('[Server] Redis Socket.IO adapter attached.');
    } catch (err) {
      pubClient?.disconnect();
      subClient?.disconnect();
      console.warn('[Server] Redis unavailable, running single-node Socket.IO adapter:', err);
    }
  } else {
    console.log('[Server] Running with built-in single-node Socket.IO adapter.');
  }

  instance.httpServer.listen(env.PORT, () => {
    console.log(`[Server] BARF-PANI server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down gracefully...');
    instance.io.close();
    instance.httpServer.close();
    await instance.storage.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
  process.on('uncaughtException', (err) => {
    console.error('[Server] Uncaught exception (kept alive):', err.message);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[Server] Unhandled rejection:', reason);
  });
}

void bootstrap();
