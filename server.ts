import { spawn, ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { env } from './backend/src/config/env.ts';
import { getDb } from './backend/src/db/database.ts';
import { seedDatabase } from './backend/src/db/seed.ts';
import { createBackendApp } from './backend/src/app.ts';
import { logger } from './backend/src/utils/logger.ts';

let pythonProc: ChildProcess | null = null;

function startPythonAIService() {
  const scriptPath = path.resolve(process.cwd(), 'ai-service', 'app', 'main.py');
  if (!fs.existsSync(scriptPath)) {
    logger.warn('Python AI script not found', { scriptPath });
    return;
  }
  pythonProc = spawn('python3', [scriptPath], {
    env: {
      ...process.env,
      AI_SERVICE_HOST: '127.0.0.1',
      AI_SERVICE_PORT: String(env.AI_SERVICE_PORT),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  pythonProc.stdout?.on('data', (chunk) => {
    logger.info('Python AI Service', { output: chunk.toString().trim() });
  });
  pythonProc.stderr?.on('data', (chunk) => {
    logger.warn('Python AI Service stderr', { output: chunk.toString().trim() });
  });
  pythonProc.on('exit', (code) => {
    logger.warn('Python AI Service exited', { code });
  });
}

async function bootstrap() {
  // Initialize SQLite relational schema + seed demo listings
  const db = getDb();
  await seedDatabase(db);

  // Start Python AI microservice unless running external Docker AI container
  if (!process.env.EXTERNAL_AI_SERVICE) {
    startPythonAIService();
  }

  const app = createBackendApp();

  if (env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    logger.info(`CareerPilot AI server listening on http://0.0.0.0:${env.PORT}`);
  });

  const shutdown = () => {
    if (pythonProc && !pythonProc.killed) {
      pythonProc.kill('SIGTERM');
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.error('Failed to start CareerPilot AI server', { error: err?.message });
  process.exit(1);
});
