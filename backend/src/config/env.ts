import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const runtimeAccessFallback = crypto.randomBytes(32).toString('hex');
const runtimeRefreshFallback = crypto.randomBytes(32).toString('hex');

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 3000),
  APP_URL: process.env.APP_URL || 'http://localhost:3000',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || runtimeAccessFallback,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || runtimeRefreshFallback,
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_DAYS: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  SQLITE_DB_PATH: path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || './data/careerpilot.sqlite'),
  UPLOAD_DIR: path.resolve(process.cwd(), process.env.UPLOAD_DIR || './storage/resumes'),
  MAX_RESUME_SIZE_BYTES: Number(process.env.MAX_RESUME_SIZE_MB || 5) * 1024 * 1024,
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8001',
  AI_SERVICE_PORT: Number(process.env.AI_SERVICE_PORT || 8001),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
  EXTERNAL_JOBS_API_KEY: process.env.EXTERNAL_JOBS_API_KEY || '',
  EXTERNAL_JOBS_API_URL: process.env.EXTERNAL_JOBS_API_URL || '',
  ADMIN_BOOTSTRAP_EMAIL: process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@careerpilot.ai',
  ADMIN_BOOTSTRAP_PASSWORD: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
};
