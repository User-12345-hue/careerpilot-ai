import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';
import { z } from 'zod';

export const recruiterRouter = Router();

recruiterRouter.use(requireAuth, requireRole('recruiter'));

const companyUpdateSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  industry: z.string().trim().max(100).optional(),
  website: z.string().trim().url().or(z.literal('')).optional(),
  location: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  size: z.string().trim().max(50).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

recruiterRouter.get('/company', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT rp.id as recruiter_id, rp.job_title, rp.verified,
              c.id as company_id, c.name, c.industry, c.website, c.location, c.description, c.size
       FROM recruiter_profiles rp
       JOIN companies c ON c.id = rp.company_id
       WHERE rp.user_id = ?`,
    )
    .get(req.user!.id);
  if (!row) return res.status(404).json({ error: 'Recruiter profile not found' });
  return res.json({ profile: row });
});

recruiterRouter.patch('/company', (req: AuthRequest, res: Response) => {
  const parsed = companyUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation failed' });
  }
  const db = getDb();
  const rec = db
    .prepare('SELECT id, company_id FROM recruiter_profiles WHERE user_id = ?')
    .get(req.user!.id) as { id: string; company_id: string } | undefined;
  if (!rec) return res.status(404).json({ error: 'Recruiter profile not found' });

  const d = parsed.data;
  withTransaction(db, () => {
    db.prepare(
      `UPDATE companies
       SET name = ?, industry = ?, website = ?, location = ?, description = ?, size = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      d.companyName,
      d.industry ?? null,
      d.website ?? null,
      d.location ?? null,
      d.description ?? null,
      d.size ?? null,
      rec.company_id,
    );
    if (d.jobTitle !== undefined) {
      db.prepare(`UPDATE recruiter_profiles SET job_title = ?, updated_at = datetime('now') WHERE id = ?`).run(
        d.jobTitle,
        rec.id,
      );
    }
    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'COMPANY_PROFILE_UPDATED',
      entityType: 'company',
      entityId: rec.company_id,
      ipAddress: req.ip,
    });
  });

  return res.json({ ok: true });
});

recruiterRouter.get('/dashboard', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rec = db
    .prepare('SELECT id, company_id FROM recruiter_profiles WHERE user_id = ?')
    .get(req.user!.id) as { id: string; company_id: string } | undefined;
  if (!rec) return res.status(404).json({ error: 'Recruiter profile not found' });

  const jobs = db
    .prepare(
      `SELECT j.*,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status != 'saved') as applicant_count,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status IN ('interview', 'offered')) as shortlisted_count
       FROM jobs j
       WHERE j.recruiter_id = ?
       ORDER BY j.created_at DESC`,
    )
    .all(rec.id) as any[];

  const totalJobs = jobs.length;
  const activeJobs = jobs.filter((j) => j.status === 'published').length;
  const totalApplicants = jobs.reduce((acc, j) => acc + (j.applicant_count || 0), 0);
  const shortlisted = jobs.reduce((acc, j) => acc + (j.shortlisted_count || 0), 0);

  const funnel = db
    .prepare(
      `SELECT a.status, COUNT(*) as count
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE j.recruiter_id = ?
       GROUP BY a.status`,
    )
    .all(rec.id);

  return res.json({
    metrics: {
      totalJobs,
      activeJobs,
      totalApplicants,
      shortlisted,
    },
    jobs,
    funnel,
  });
});

recruiterRouter.get('/jobs/:id/applicants', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rec = db
    .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
    .get(req.user!.id) as { id: string } | undefined;
  if (!rec) return res.status(403).json({ error: 'Forbidden' });

  const job = db.prepare('SELECT id, title, recruiter_id FROM jobs WHERE id = ?').get(req.params.id) as any;
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.recruiter_id !== rec.id) {
    return res.status(403).json({ error: 'Forbidden: you can only view applicants for your own jobs' });
  }

  const statusFilter = String(req.query.status || '').toLowerCase();
  const where = ["a.job_id = ?", "a.status != 'saved'"];
  const params: any[] = [job.id];
  if (statusFilter && statusFilter !== 'all') {
    where.push('a.status = ?');
    params.push(statusFilter);
  }

  const applicants = db
    .prepare(
      `SELECT a.id as application_id, a.status, a.notes, a.applied_at, a.resume_id,
              u.id as candidate_id, u.full_name, u.email,
              cp.headline, cp.location, cp.education, cp.experience_years, cp.skills_json,
              jm.match_score, jm.matching_json, jm.missing_json
       FROM applications a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
       LEFT JOIN job_matches jm ON jm.job_id = a.job_id AND jm.user_id = a.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY COALESCE(jm.match_score, 0) DESC, a.applied_at DESC`,
    )
    .all(...params)
    .map((r: any) => ({
      ...r,
      skills: JSON.parse(r.skills_json || '[]'),
      matchingSkills: r.matching_json ? JSON.parse(r.matching_json) : [],
      missingSkills: r.missing_json ? JSON.parse(r.missing_json) : [],
    }));

  return res.json({ jobTitle: job.title, applicants });
});

recruiterRouter.get('/candidates/search', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const skill = String(req.query.skill || '').trim().toLowerCase();
  const minExp = Number(req.query.minExperience || 0);

  const where = ["u.role = 'candidate'", "u.status = 'active'", 'COALESCE(cp.experience_years, 0) >= ?'];
  const params: any[] = [minExp];

  if (q) {
    where.push('(LOWER(u.full_name) LIKE ? OR LOWER(COALESCE(cp.headline, \'\')) LIKE ? OR LOWER(COALESCE(cp.location, \'\')) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (skill) {
    where.push("LOWER(COALESCE(cp.skills_json, '[]')) LIKE ?");
    params.push(`%${skill}%`);
  }

  // Only return public talent directory fields (no private resume files or personal phone unless applied)
  const candidates = db
    .prepare(
      `SELECT u.id, u.full_name, cp.headline, cp.location, cp.education, cp.experience_years, cp.skills_json, cp.target_role
       FROM users u
       JOIN candidate_profiles cp ON cp.user_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY cp.experience_years DESC
       LIMIT 30`,
    )
    .all(...params)
    .map((c: any) => ({
      id: c.id,
      fullName: c.full_name,
      headline: c.headline,
      location: c.location,
      education: c.education,
      experienceYears: c.experience_years,
      targetRole: c.target_role,
      skills: JSON.parse(c.skills_json || '[]'),
    }));

  return res.json({ candidates });
});
