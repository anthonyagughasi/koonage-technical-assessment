import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env';
import { getDb, closeDb } from './server/db/database';
import { seedDatabase } from './server/db/seed';
import { createApp } from './server/app';
import { errorHandler } from './server/middleware/errorHandler';

async function bootstrap() {
  // Initialize SQLite database, run migrations, and optionally seed demo records
  const db = getDb();
  if (env.seedDemoData) {
    seedDatabase(db);
  }

  const app = createApp();

  if (!env.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use(errorHandler);

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(
      `Koonage ServiceDesk server running on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
