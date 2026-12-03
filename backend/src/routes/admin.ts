import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { aiClient } from '../services/aiClient.ts';
import { recordAuditLog } from '../services/audit.ts';
import { z } from 'zod';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/dashboard', async (_req: AuthRequest, res: Response) => {
  const db = getDb();

  const totalUsers = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  const activeCandidates = (
    db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'candidate' AND status = 'active'").get() as {
      cnt: number;
    }
  ).cnt;
  const recruiters = (
    db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'recruiter'").get() as { cnt: number }
  ).cnt;
  const publishedJobs = (
    db.prepare("SELECT COUNT(*) as cnt FROM jobs WHERE status = 'published'").get() as { cnt: number }
  ).cnt;
  const totalApplications = (
    db.prepare("SELECT COUNT(*) as cnt FROM applications WHERE status != 'saved'").get() as { cnt: number }
  ).cnt;

  const recentRegistrations = db
    .prepare(
      `SELECT id, full_name, email, role, status, email_verified, created_at
       FROM users ORDER BY created_at DESC LIMIT 8`,
    )
    .all();

  const recentActivity = db
    .prepare(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.created_at, u.email as actor_email
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC LIMIT 12`,
    )
    .all();

  let aiHealth: any = { status: 'unreachable' };
  try {
    aiHealth = await aiClient.health();
  } catch {
    aiHealth = { status: 'unreachable' };
  }

  return res.json({
    metrics: {
      totalUsers,
      activeCandidates,
      recruiters,
      publishedJobs,
      totalApplications,
    },
    recentRegistrations,
    recentActivity,
    aiServiceStatus: aiHealth,
  });
});

adminRouter.get('/users', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const role = String(req.query.role || '').toLowerCase();
  const q = String(req.query.q || '').trim().toLowerCase();

  const where = ['1=1'];
  const params: any[] = [];
  if (role && ['candidate', 'recruiter', 'admin'].includes(role)) {
    where.push('role = ?');
    params.push(role);
  }
  if (q) {
    where.push('(LOWER(full_name) LIKE ? OR LOWER(email) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const users = db
    .prepare(
      `SELECT id, email, full_name, role, status, email_verified, failed_login_attempts, created_at
       FROM users WHERE ${where.join(' AND ')} ORDER BY created_at DESC`,
    )
    .all(...params);

  return res.json({ users });
});

adminRouter.patch('/users/:id/status', (req: AuthRequest, res: Response) => {
  const schema = z.object({ status: z.enum(['active', 'suspended']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });
  if (req.params.id === req.user!.id) {
    return res.status(400).json({ error: 'Administrators cannot suspend their own account.' });
  }

  const db = getDb();
  const target = db.prepare('SELECT id, status FROM users WHERE id = ?').get(req.params.id) as any;
  if (!target) return res.status(404).json({ error: 'User not found' });

  withTransaction(db, () => {
    db.prepare(`UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      parsed.data.status,
      target.id,
    );
    if (parsed.data.status === 'suspended') {
      db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?`).run(target.id);
    }
    recordAuditLog(db, {
      actorId: req.user!.id,
      action: parsed.data.status === 'suspended' ? 'ADMIN_USER_SUSPENDED' : 'ADMIN_USER_REACTIVATED',
      entityType: 'user',
      entityId: target.id,
      ipAddress: req.ip,
    });
  });

  return res.json({ ok: true });
});

adminRouter.get('/jobs', (_req: AuthRequest, res: Response) => {
  const db = getDb();
  const jobs = db
    .prepare(
      `SELECT j.id, j.title, j.location, j.work_mode, j.status, j.is_demo, j.source_name, j.created_at,
              c.name as company_name
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       ORDER BY j.created_at DESC`,
    )
    .all();
  return res.json({ jobs });
});

adminRouter.patch('/jobs/:id/moderate', (req: AuthRequest, res: Response) => {
  const schema = z.object({ status: z.enum(['published', 'paused', 'closed', 'flagged']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid job status' });

  const db = getDb();
  const job = db.prepare('SELECT id FROM jobs WHERE id = ?').get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  withTransaction(db, () => {
    db.prepare(`UPDATE jobs SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      parsed.data.status,
      req.params.id,
    );
    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'ADMIN_JOB_MODERATED',
      entityType: 'job',
      entityId: req.params.id,
      ipAddress: req.ip,
      meta: { status: parsed.data.status },
    });
  });

  return res.json({ ok: true });
});

adminRouter.get('/audit-logs', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 60)));
  const logs = db
    .prepare(
      `SELECT al.*, u.email as actor_email, u.role as actor_role
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT ?`,
    )
    .all(limit);
  return res.json({ logs });
});

adminRouter.get('/settings', (_req: AuthRequest, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value_json, updated_at FROM platform_settings').all() as Array<{
    key: string;
    value_json: string;
    updated_at: string;
  }>;
  const settings: Record<string, unknown> = {};
  for (const r of rows) {
    settings[r.key] = JSON.parse(r.value_json);
  }
  return res.json({ settings });
});

adminRouter.patch('/settings', (req: AuthRequest, res: Response) => {
  const schema = z.object({
    ai_matching_enabled: z.boolean().optional(),
    ai_assistant_enabled: z.boolean().optional(),
    resume_max_size_mb: z.number().int().min(1).max(20).optional(),
    matching_weights: z
      .object({
        semantic_similarity: z.number().min(0).max(1),
        required_skill_overlap: z.number().min(0).max(1),
        experience_compatibility: z.number().min(0).max(1),
        education_compatibility: z.number().min(0).max(1),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid settings payload' });

  const db = getDb();
  withTransaction(db, () => {
    const upsert = db.prepare(
      `INSERT INTO platform_settings (key, value_json, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
    );
    for (const [key, val] of Object.entries(parsed.data)) {
      if (val !== undefined) {
        upsert.run(key, JSON.stringify(val));
      }
    }
    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'ADMIN_SETTINGS_UPDATED',
      entityType: 'platform_settings',
      ipAddress: req.ip,
      meta: parsed.data as Record<string, unknown>,
    });
  });

  return res.json({ ok: true });
});

adminRouter.get('/ai-evaluation', async (_req: AuthRequest, res: Response) => {
  try {
    const report = await aiClient.evaluateBenchmark();
    return res.json({ report });
  } catch (err: any) {
    return res.status(503).json({ error: err.message || 'AI evaluation service unavailable' });
  }
});
