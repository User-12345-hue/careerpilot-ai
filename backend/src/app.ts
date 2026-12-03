import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.ts';
import { getDb } from './db/database.ts';
import { aiClient } from './services/aiClient.ts';
import { authRouter } from './routes/auth.ts';
import { candidatesRouter } from './routes/candidates.ts';
import { resumesRouter } from './routes/resumes.ts';
import { jobsRouter } from './routes/jobs.ts';
import { matchingRouter } from './routes/matching.ts';
import { applicationsRouter } from './routes/applications.ts';
import { recruiterRouter } from './routes/recruiter.ts';
import { roadmapsRouter } from './routes/roadmaps.ts';
import { interviewsRouter } from './routes/interviews.ts';
import { assistantRouter } from './routes/assistant.ts';
import { analyticsRouter } from './routes/analytics.ts';
import { adminRouter } from './routes/admin.ts';

export function createBackendApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // Vite dev & React SPA handle inline script modules cleanly
      crossOriginEmbedderPolicy: false,
      frameguard: false, // Allow AI Studio preview iframe embedding
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (!env.CORS_ORIGIN || origin === env.CORS_ORIGIN || origin.includes('localhost') || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(new Error('Origin not permitted by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1/auth/login', authLimiter);
  app.use('/api/v1/auth/register', authLimiter);

  app.get('/api/v1/health', async (_req, res) => {
    const db = getDb();
    const dbOk = Boolean(db.prepare('SELECT 1 as ok').get());
    let aiStatus = 'unavailable';
    try {
      const h = await aiClient.health();
      aiStatus = h.status;
    } catch {
      aiStatus = 'unavailable';
    }
    res.json({
      status: 'ok',
      service: 'careerpilot-backend',
      database: dbOk ? 'connected' : 'error',
      aiService: aiStatus,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/docs/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'CareerPilot AI REST API',
        version: '1.0.0',
        description: 'Versioned REST API for CareerPilot AI Intelligent Career Development & Job Matching Platform.',
      },
      servers: [{ url: '/api/v1' }],
      paths: {
        '/health': { get: { summary: 'Service and dependency health check' } },
        '/auth/register': { post: { summary: 'Register candidate or recruiter account' } },
        '/auth/login': { post: { summary: 'Authenticate and receive JWT access token + HttpOnly refresh cookie' } },
        '/auth/refresh': { post: { summary: 'Rotate refresh token and mint new access token' } },
        '/auth/logout': { post: { summary: 'Revoke refresh token and clear session cookie' } },
        '/auth/me': { get: { summary: 'Get authenticated user profile' } },
        '/candidates/me': { get: { summary: 'Get candidate profile' }, patch: { summary: 'Update candidate profile' } },
        '/candidates/dashboard': { get: { summary: 'Candidate analytics & activity summary' } },
        '/resumes': { post: { summary: 'Upload and parse PDF/DOCX resume' }, get: { summary: 'List resume versions' } },
        '/resumes/{id}/analyze': { post: { summary: 'Run rubric resume analysis and keyword matching' } },
        '/jobs': { get: { summary: 'Search and filter job listings' }, post: { summary: 'Create job listing (Recruiter/Admin)' } },
        '/matching/analyze': { post: { summary: 'Run Python AI semantic matching across published jobs' } },
        '/matching/recommendations': { get: { summary: 'Paginated AI job recommendations' } },
        '/matching/skill-gap': { post: { summary: 'Generate skill-gap report & learning roadmap' } },
        '/applications': { post: { summary: 'Submit job application' }, get: { summary: 'List candidate applications' } },
        '/interviews': { post: { summary: 'Create mock interview session' } },
        '/assistant/chat': { post: { summary: 'Server-side Gemini career coaching chat' } },
        '/analytics/export': { get: { summary: 'Export authorized dataset as CSV for Power BI' } },
      },
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/candidates', candidatesRouter);
  app.use('/api/v1/resumes', resumesRouter);
  app.use('/api/v1/jobs', jobsRouter);
  app.use('/api/v1/matching', matchingRouter);
  app.use('/api/v1/applications', applicationsRouter);
  app.use('/api/v1/recruiter', recruiterRouter);
  app.use('/api/v1/roadmaps', roadmapsRouter);
  app.use('/api/v1/interviews', interviewsRouter);
  app.use('/api/v1/assistant', assistantRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err?.status || 500).json({
      error: env.NODE_ENV === 'production' ? 'Internal server error' : err?.message || 'Internal server error',
    });
  });

  return app;
}
