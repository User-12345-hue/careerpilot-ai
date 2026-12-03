import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';
import { applicationCreateSchema, applicationUpdateSchema } from '../validators/schemas.ts';

export const applicationsRouter = Router();

applicationsRouter.use(requireAuth);

applicationsRouter.post('/', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const parsed = applicationCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid application data' });
  }

  const db = getDb();
  const userId = req.user!.id;
  const { jobId, resumeId, notes, status } = parsed.data;

  const job = db.prepare("SELECT id, title, status FROM jobs WHERE id = ?").get(jobId) as any;
  if (!job) {
    return res.status(404).json({ error: 'Job listing not found' });
  }
  if (job.status !== 'published') {
    return res.status(400).json({ error: 'This job listing is no longer accepting applications.' });
  }

  let verifiedResumeId: string | null = null;
  if (resumeId) {
    const ownResume = db
      .prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
      .get(resumeId, userId) as { id: string } | undefined;
    if (!ownResume) {
      return res.status(403).json({ error: 'Forbidden: invalid resume reference' });
    }
    verifiedResumeId = ownResume.id;
  } else {
    const activeResume = db
      .prepare('SELECT id FROM resumes WHERE user_id = ? AND is_active = 1 LIMIT 1')
      .get(userId) as { id: string } | undefined;
    verifiedResumeId = activeResume?.id || null;
  }

  const existing = db
    .prepare('SELECT id, status FROM applications WHERE user_id = ? AND job_id = ?')
    .get(userId, jobId) as { id: string; status: string } | undefined;

  if (existing && existing.status !== 'saved') {
    return res.status(409).json({ error: 'You have already applied to this job listing.' });
  }

  const appId = existing?.id || crypto.randomUUID();

  withTransaction(db, () => {
    if (existing) {
      db.prepare(
        `UPDATE applications
         SET status = ?, resume_id = COALESCE(?, resume_id), notes = COALESCE(?, notes),
             applied_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`,
      ).run(status, verifiedResumeId, notes ?? null, existing.id);

      db.prepare(
        `INSERT INTO application_status_history (id, application_id, from_status, to_status, changed_by, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(crypto.randomUUID(), existing.id, existing.status, status, req.user!.fullName, notes || 'Submitted application');
    } else {
      db.prepare(
        `INSERT INTO applications (id, user_id, job_id, resume_id, status, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(appId, userId, jobId, verifiedResumeId, status, notes || null);

      db.prepare(
        `INSERT INTO application_status_history (id, application_id, from_status, to_status, changed_by, note)
         VALUES (?, ?, NULL, ?, ?, ?)`,
      ).run(crypto.randomUUID(), appId, status, req.user!.fullName, notes || 'Application created');
    }

    recordAuditLog(db, {
      actorId: userId,
      action: 'APPLICATION_SUBMITTED',
      entityType: 'application',
      entityId: appId,
      ipAddress: req.ip,
      meta: { jobId, status },
    });
  });

  return res.status(201).json({ id: appId, status });
});

applicationsRouter.get('/', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const status = String(req.query.status || '').trim().toLowerCase();
  const q = String(req.query.q || '').trim().toLowerCase();

  const where = ['a.user_id = ?'];
  const params: any[] = [req.user!.id];

  if (status && status !== 'all') {
    where.push('a.status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(LOWER(j.title) LIKE ? OR LOWER(c.name) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const rows = db
    .prepare(
      `SELECT a.*, j.title as job_title, j.location, j.work_mode, j.employment_type, j.is_demo,
              c.name as company_name, jm.match_score
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = j.company_id
       LEFT JOIN job_matches jm ON jm.job_id = a.job_id AND jm.user_id = a.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY a.updated_at DESC`,
    )
    .all(...params);

  return res.json({ applications: rows });
});

applicationsRouter.patch('/:id', (req: AuthRequest, res: Response) => {
  const parsed = applicationUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation failed' });
  }

  const db = getDb();
  const appRow = db
    .prepare(
      `SELECT a.*, j.recruiter_id, j.title as job_title
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE a.id = ?`,
    )
    .get(req.params.id) as any;

  if (!appRow) {
    return res.status(404).json({ error: 'Application not found' });
  }

  const nextStatus = parsed.data.status;
  const notes = parsed.data.notes;

  if (req.user!.role === 'candidate') {
    if (appRow.user_id !== req.user!.id) {
      return res.status(403).json({ error: 'Forbidden: you do not own this application' });
    }
    // Candidates can only update notes, move saved->applied, or withdraw
    if (nextStatus && !['saved', 'applied', 'withdrawn'].includes(nextStatus)) {
      return res.status(403).json({
        error: 'Candidates can only submit saved applications or withdraw. Recruiters manage interview stages.',
      });
    }
  } else if (req.user!.role === 'recruiter') {
    const rec = db
      .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
      .get(req.user!.id) as { id: string } | undefined;
    if (!rec || appRow.recruiter_id !== rec.id) {
      return res.status(403).json({ error: 'Forbidden: you are not authorized for this job listing' });
    }
  }

  withTransaction(db, () => {
    db.prepare(
      `UPDATE applications
       SET status = COALESCE(?, status), notes = COALESCE(?, notes), updated_at = datetime('now')
       WHERE id = ?`,
    ).run(nextStatus ?? null, notes ?? null, appRow.id);

    if (nextStatus && nextStatus !== appRow.status) {
      db.prepare(
        `INSERT INTO application_status_history (id, application_id, from_status, to_status, changed_by, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        crypto.randomUUID(),
        appRow.id,
        appRow.status,
        nextStatus,
        req.user!.fullName,
        notes || `Status changed to ${nextStatus}`,
      );

      if (req.user!.role !== 'candidate') {
        db.prepare(
          `INSERT INTO notifications (id, user_id, title, message)
           VALUES (?, ?, ?, ?)`,
        ).run(
          crypto.randomUUID(),
          appRow.user_id,
          `Application Update: ${appRow.job_title}`,
          `Your application status moved from ${appRow.status} to ${nextStatus}.`,
        );
      }
    }

    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'APPLICATION_UPDATED',
      entityType: 'application',
      entityId: appRow.id,
      ipAddress: req.ip,
      meta: { from: appRow.status, to: nextStatus || appRow.status },
    });
  });

  return res.json({ ok: true });
});

applicationsRouter.get('/:id/history', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const appRow = db
    .prepare(
      `SELECT a.user_id, j.recruiter_id
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE a.id = ?`,
    )
    .get(req.params.id) as any;

  if (!appRow) return res.status(404).json({ error: 'Application not found' });

  if (req.user!.role === 'candidate' && appRow.user_id !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.user!.role === 'recruiter') {
    const rec = db
      .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
      .get(req.user!.id) as { id: string } | undefined;
    if (!rec || appRow.recruiter_id !== rec.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  }

  const history = db
    .prepare(
      `SELECT id, from_status, to_status, changed_by, note, created_at
       FROM application_status_history
       WHERE application_id = ?
       ORDER BY created_at DESC`,
    )
    .all(req.params.id);

  return res.json({ history });
});
