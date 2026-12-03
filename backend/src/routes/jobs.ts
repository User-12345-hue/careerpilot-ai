import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, optionalAuth, requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';
import { cache } from '../services/cache.ts';
import { fetchAuthorizedExternalJobs } from '../services/externalJobsAdapter.ts';
import { jobCreateSchema } from '../validators/schemas.ts';

export const jobsRouter = Router();

function attachSkills(db: ReturnType<typeof getDb>, jobs: any[]) {
  const skillStmt = db.prepare('SELECT skill_name, is_required FROM job_skills WHERE job_id = ?');
  return jobs.map((job) => {
    const skills = skillStmt.all(job.id) as Array<{ skill_name: string; is_required: number }>;
    return {
      ...job,
      isDemo: Boolean(job.is_demo),
      requiredSkills: skills.filter((s) => s.is_required === 1).map((s) => s.skill_name),
      preferredSkills: skills.filter((s) => s.is_required === 0).map((s) => s.skill_name),
    };
  });
}

jobsRouter.get('/', optionalAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const skill = String(req.query.skill || '').trim().toLowerCase();
  const location = String(req.query.location || '').trim().toLowerCase();
  const workMode = String(req.query.workMode || '').trim().toLowerCase();
  const employmentType = String(req.query.employmentType || '').trim().toLowerCase();
  const minSalary = req.query.minSalary ? Number(req.query.minSalary) : null;
  const maxExp = req.query.maxExperience !== undefined && req.query.maxExperience !== '' ? Number(req.query.maxExperience) : null;
  const sort = String(req.query.sort || 'newest');
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
  const offset = (page - 1) * limit;

  const where: string[] = ["j.status = 'published'"];
  const params: any[] = [];

  if (q) {
    where.push('(LOWER(j.title) LIKE ? OR LOWER(j.description) LIKE ? OR LOWER(c.name) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (location) {
    where.push('LOWER(j.location) LIKE ?');
    params.push(`%${location}%`);
  }
  if (workMode && ['remote', 'hybrid', 'onsite'].includes(workMode)) {
    where.push('j.work_mode = ?');
    params.push(workMode);
  }
  if (employmentType && ['full_time', 'part_time', 'internship', 'contract'].includes(employmentType)) {
    where.push('j.employment_type = ?');
    params.push(employmentType);
  }
  if (minSalary !== null && !Number.isNaN(minSalary)) {
    where.push('(j.salary_max >= ? OR j.salary_min >= ?)');
    params.push(minSalary, minSalary);
  }
  if (maxExp !== null && !Number.isNaN(maxExp)) {
    where.push('j.experience_min_years <= ?');
    params.push(maxExp);
  }
  if (skill) {
    where.push(
      'EXISTS (SELECT 1 FROM job_skills js WHERE js.job_id = j.id AND LOWER(js.skill_name) LIKE ?)',
    );
    params.push(`%${skill}%`);
  }

  let orderBy = 'j.created_at DESC';
  if (sort === 'salary_desc') orderBy = 'COALESCE(j.salary_max, 0) DESC, j.created_at DESC';
  if (sort === 'experience_asc') orderBy = 'j.experience_min_years ASC, j.created_at DESC';

  const whereClause = where.join(' AND ');
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE ${whereClause}`,
    )
    .get(...params) as { cnt: number };

  const rows = db
    .prepare(
      `SELECT j.*, c.name as company_name, c.industry as company_industry, c.location as company_location
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);

  let jobs = attachSkills(db, rows);

  if (req.user) {
    const savedSet = new Set(
      (
        db.prepare('SELECT job_id FROM saved_jobs WHERE user_id = ?').all(req.user.id) as Array<{ job_id: string }>
      ).map((r) => r.job_id),
    );
    const appliedSet = new Set(
      (
        db
          .prepare("SELECT job_id FROM applications WHERE user_id = ? AND status != 'saved'")
          .all(req.user.id) as Array<{ job_id: string }>
      ).map((r) => r.job_id),
    );
    jobs = jobs.map((j) => ({
      ...j,
      isSaved: savedSet.has(j.id),
      hasApplied: appliedSet.has(j.id),
    }));
  }

  return res.json({
    jobs,
    pagination: {
      page,
      limit,
      total: totalRow.cnt,
      totalPages: Math.max(1, Math.ceil(totalRow.cnt / limit)),
    },
  });
});

jobsRouter.get('/external/feed', optionalAuth, async (req: AuthRequest, res: Response) => {
  const q = String(req.query.q || 'software engineer').trim();
  const result = await fetchAuthorizedExternalJobs(q);
  return res.json(result);
});

jobsRouter.get('/saved/list', requireAuth, requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT j.*, c.name as company_name, sj.created_at as saved_at
       FROM saved_jobs sj
       JOIN jobs j ON j.id = sj.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE sj.user_id = ?
       ORDER BY sj.created_at DESC`,
    )
    .all(req.user!.id);
  return res.json({ jobs: attachSkills(db, rows) });
});

jobsRouter.get('/:id', optionalAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT j.*, c.name as company_name, c.industry as company_industry, c.description as company_description, c.website as company_website
       FROM jobs j
       JOIN companies c ON c.id = j.company_id
       WHERE j.id = ?`,
    )
    .get(req.params.id) as any;

  if (!row) {
    return res.status(404).json({ error: 'Job listing not found' });
  }

  const [job] = attachSkills(db, [row]);
  let isSaved = false;
  let application = null;
  let match = null;

  if (req.user) {
    isSaved = Boolean(
      db.prepare('SELECT id FROM saved_jobs WHERE user_id = ? AND job_id = ?').get(req.user.id, job.id),
    );
    application =
      db.prepare('SELECT id, status, applied_at, notes FROM applications WHERE user_id = ? AND job_id = ?').get(req.user.id, job.id) ||
      null;
    const m = db
      .prepare('SELECT * FROM job_matches WHERE user_id = ? AND job_id = ?')
      .get(req.user.id, job.id) as any;
    if (m) {
      match = {
        matchScore: m.match_score,
        components: JSON.parse(m.components_json),
        matchingSkills: JSON.parse(m.matching_json),
        missingSkills: JSON.parse(m.missing_json),
        explanation: m.explanation,
        modelVersion: m.model_version,
      };
    }
  }

  return res.json({ job: { ...job, isSaved, application, match } });
});

jobsRouter.post('/:id/save', requireAuth, requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const job = db.prepare('SELECT id FROM jobs WHERE id = ?').get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  db.prepare('INSERT OR IGNORE INTO saved_jobs (id, user_id, job_id) VALUES (?, ?, ?)').run(
    crypto.randomUUID(),
    req.user!.id,
    req.params.id,
  );
  return res.json({ ok: true, saved: true });
});

jobsRouter.delete('/:id/save', requireAuth, requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?').run(req.user!.id, req.params.id);
  return res.json({ ok: true, saved: false });
});

jobsRouter.post('/', requireAuth, requireRole('recruiter', 'admin'), (req: AuthRequest, res: Response) => {
  const parsed = jobCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation failed' });
  }

  const db = getDb();
  let recruiterId: string | null = null;
  let companyId: string;

  if (req.user!.role === 'recruiter') {
    const rec = db
      .prepare('SELECT id, company_id FROM recruiter_profiles WHERE user_id = ?')
      .get(req.user!.id) as { id: string; company_id: string } | undefined;
    if (!rec) {
      return res.status(400).json({ error: 'Recruiter profile missing' });
    }
    recruiterId = rec.id;
    companyId = rec.company_id;
  } else {
    const firstCo = db.prepare('SELECT id FROM companies LIMIT 1').get() as { id: string } | undefined;
    if (!firstCo) {
      companyId = crypto.randomUUID();
      db.prepare("INSERT INTO companies (id, name) VALUES (?, 'CareerPilot Verified Employer')").run(companyId);
    } else {
      companyId = firstCo.id;
    }
  }

  const d = parsed.data;
  const jobId = crypto.randomUUID();

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO jobs (
         id, recruiter_id, company_id, title, description, experience_min_years,
         education_requirement, salary_min, salary_max, currency, location, work_mode,
         employment_type, category, deadline, status, is_demo, source_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'Verified Employer Posting')`,
    ).run(
      jobId,
      recruiterId,
      companyId,
      d.title,
      d.description,
      d.experienceMinYears,
      d.educationRequirement || null,
      d.salaryMin ?? null,
      d.salaryMax ?? null,
      d.currency,
      d.location,
      d.workMode,
      d.employmentType,
      d.category,
      d.deadline || null,
      d.status,
    );

    const insSkill = db.prepare(
      'INSERT OR IGNORE INTO job_skills (id, job_id, skill_name, is_required) VALUES (?, ?, ?, ?)',
    );
    for (const sk of d.requiredSkills) insSkill.run(crypto.randomUUID(), jobId, sk, 1);
    for (const sk of d.preferredSkills) insSkill.run(crypto.randomUUID(), jobId, sk, 0);

    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'JOB_CREATED',
      entityType: 'job',
      entityId: jobId,
      ipAddress: req.ip,
      meta: { title: d.title, status: d.status },
    });
  });

  cache.delPrefix('matches:');
  return res.status(201).json({ id: jobId });
});

jobsRouter.patch('/:id', requireAuth, requireRole('recruiter', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.id) as any;
  if (!job) return res.status(404).json({ error: 'Job not found' });

  if (req.user!.role === 'recruiter') {
    const rec = db
      .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
      .get(req.user!.id) as { id: string } | undefined;
    if (!rec || job.recruiter_id !== rec.id) {
      return res.status(403).json({ error: 'Forbidden: you may only update your own job listings' });
    }
  }

  const parsed = jobCreateSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation failed' });
  }
  const d = parsed.data;

  withTransaction(db, () => {
    db.prepare(
      `UPDATE jobs
       SET title = ?, description = ?, experience_min_years = ?, education_requirement = ?,
           salary_min = ?, salary_max = ?, location = ?, work_mode = ?, employment_type = ?,
           category = ?, deadline = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      d.title ?? job.title,
      d.description ?? job.description,
      d.experienceMinYears ?? job.experience_min_years,
      d.educationRequirement ?? job.education_requirement,
      d.salaryMin ?? job.salary_min,
      d.salaryMax ?? job.salary_max,
      d.location ?? job.location,
      d.workMode ?? job.work_mode,
      d.employmentType ?? job.employment_type,
      d.category ?? job.category,
      d.deadline ?? job.deadline,
      d.status ?? job.status,
      job.id,
    );

    if (d.requiredSkills || d.preferredSkills) {
      db.prepare('DELETE FROM job_skills WHERE job_id = ?').run(job.id);
      const insSkill = db.prepare(
        'INSERT OR IGNORE INTO job_skills (id, job_id, skill_name, is_required) VALUES (?, ?, ?, ?)',
      );
      for (const sk of d.requiredSkills || []) insSkill.run(crypto.randomUUID(), job.id, sk, 1);
      for (const sk of d.preferredSkills || []) insSkill.run(crypto.randomUUID(), job.id, sk, 0);
    }

    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'JOB_UPDATED',
      entityType: 'job',
      entityId: job.id,
      ipAddress: req.ip,
    });
  });

  cache.delPrefix('matches:');
  return res.json({ ok: true });
});

jobsRouter.delete('/:id', requireAuth, requireRole('recruiter', 'admin'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.id) as any;
  if (!job) return res.status(404).json({ error: 'Job not found' });

  if (req.user!.role === 'recruiter') {
    const rec = db
      .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
      .get(req.user!.id) as { id: string } | undefined;
    if (!rec || job.recruiter_id !== rec.id) {
      return res.status(403).json({ error: 'Forbidden: you may only delete your own job listings' });
    }
  }

  db.prepare('DELETE FROM jobs WHERE id = ?').run(job.id);
  recordAuditLog(db, {
    actorId: req.user!.id,
    action: 'JOB_DELETED',
    entityType: 'job',
    entityId: job.id,
    ipAddress: req.ip,
  });
  cache.delPrefix('matches:');
  return res.json({ ok: true });
});
