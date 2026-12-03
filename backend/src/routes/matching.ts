import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { aiClient } from '../services/aiClient.ts';
import { cache } from '../services/cache.ts';
import { matchingAnalyzeSchema } from '../validators/schemas.ts';

export const matchingRouter = Router();

matchingRouter.use(requireAuth, requireRole('candidate'));

function loadCandidateContext(db: ReturnType<typeof getDb>, userId: string) {
  const profile = db.prepare('SELECT * FROM candidate_profiles WHERE user_id = ?').get(userId) as any;
  const activeResume = db
    .prepare('SELECT * FROM resumes WHERE user_id = ? AND is_active = 1 ORDER BY version DESC LIMIT 1')
    .get(userId) as any;

  const profileSkills: string[] = JSON.parse(profile?.skills_json || '[]');
  const resumeSkills = activeResume
    ? (
        db
          .prepare('SELECT skill_name FROM resume_skills WHERE resume_id = ? AND approved = 1')
          .all(activeResume.id) as Array<{ skill_name: string }>
      ).map((r) => r.skill_name)
    : [];

  const combinedSkills = Array.from(new Set([...profileSkills, ...resumeSkills]));

  return {
    profile,
    activeResume,
    candidateInput: {
      headline: profile?.headline || '',
      skills: combinedSkills,
      education: profile?.education || '',
      experience_years: profile?.experience_years || 0,
      resume_text: activeResume?.extracted_text || `${profile?.headline || ''} ${profile?.bio || ''} ${combinedSkills.join(' ')}`,
    },
  };
}

matchingRouter.post('/analyze', async (req: AuthRequest, res: Response) => {
  const parsed = matchingAnalyzeSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid weights' });
  }

  const db = getDb();
  const matchingEnabledRow = db
    .prepare("SELECT value_json FROM platform_settings WHERE key = 'ai_matching_enabled'")
    .get() as { value_json: string } | undefined;
  if (matchingEnabledRow && JSON.parse(matchingEnabledRow.value_json) === false) {
    return res.status(503).json({ error: 'AI job matching has been paused by platform administrators.' });
  }

  const defaultWeightsRow = db
    .prepare("SELECT value_json FROM platform_settings WHERE key = 'matching_weights'")
    .get() as { value_json: string } | undefined;
  const weights = parsed.data.weights || (defaultWeightsRow ? JSON.parse(defaultWeightsRow.value_json) : undefined);

  const userId = req.user!.id;
  const { activeResume, candidateInput } = loadCandidateContext(db, userId);

  const jobs = parsed.data.jobId
    ? db.prepare("SELECT * FROM jobs WHERE id = ? AND status = 'published'").all(parsed.data.jobId)
    : db.prepare("SELECT * FROM jobs WHERE status = 'published'").all();

  if (jobs.length === 0) {
    return res.json({ matches: [], message: 'No published jobs available to match.' });
  }

  const skillStmt = db.prepare('SELECT skill_name, is_required FROM job_skills WHERE job_id = ?');
  const jobInputs = jobs.map((j: any) => {
    const jSkills = skillStmt.all(j.id) as Array<{ skill_name: string; is_required: number }>;
    return {
      id: j.id,
      title: j.title,
      description: j.description,
      required_skills: jSkills.filter((s) => s.is_required === 1).map((s) => s.skill_name),
      preferred_skills: jSkills.filter((s) => s.is_required === 0).map((s) => s.skill_name),
      min_experience_years: j.experience_min_years,
      education_requirement: j.education_requirement || '',
    };
  });

  try {
    const aiResult = await aiClient.matchJobs({
      candidate: candidateInput,
      jobs: jobInputs,
      weights,
    });

    withTransaction(db, () => {
      const upsert = db.prepare(
        `INSERT INTO job_matches (
           id, user_id, job_id, resume_id, match_score, components_json,
           matching_json, missing_json, explanation, model_version
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, job_id) DO UPDATE SET
           resume_id = excluded.resume_id,
           match_score = excluded.match_score,
           components_json = excluded.components_json,
           matching_json = excluded.matching_json,
           missing_json = excluded.missing_json,
           explanation = excluded.explanation,
           model_version = excluded.model_version,
           updated_at = datetime('now')`,
      );

      for (const m of aiResult.matches) {
        upsert.run(
          crypto.randomUUID(),
          userId,
          m.job_id,
          activeResume?.id || null,
          m.match_score,
          JSON.stringify(m.components),
          JSON.stringify(m.matching_skills),
          JSON.stringify(m.missing_required_skills),
          m.explanation,
          m.model_version,
        );
      }
    });

    cache.delPrefix(`matches:${userId}`);
    return res.json({ matches: aiResult.matches, modelVersion: aiResult.model_version });
  } catch (err: any) {
    return res.status(503).json({ error: err.message || 'AI matching engine unavailable' });
  }
});

matchingRouter.get('/recommendations', (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10)));
  const minScore = Number(req.query.minScore || 0);
  const workMode = String(req.query.workMode || '').toLowerCase();
  const sort = String(req.query.sort || 'score_desc');

  const cacheKey = `matches:${userId}:${page}:${limit}:${minScore}:${workMode}:${sort}`;
  const cached = cache.get<any>(cacheKey);
  if (cached) return res.json(cached);

  const db = getDb();
  const where: string[] = ["jm.user_id = ?", "j.status = 'published'", 'jm.match_score >= ?'];
  const params: any[] = [userId, minScore];
  if (workMode && ['remote', 'hybrid', 'onsite'].includes(workMode)) {
    where.push('j.work_mode = ?');
    params.push(workMode);
  }
  const orderBy = sort === 'newest' ? 'j.created_at DESC' : 'jm.match_score DESC';
  const offset = (page - 1) * limit;

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM job_matches jm
       JOIN jobs j ON j.id = jm.job_id
       WHERE ${where.join(' AND ')}`,
    )
    .get(...params) as { cnt: number };

  const rows = db
    .prepare(
      `SELECT jm.*, j.title, j.location, j.work_mode, j.employment_type, j.salary_min, j.salary_max,
              j.is_demo, j.source_name, c.name as company_name
       FROM job_matches jm
       JOIN jobs j ON j.id = jm.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset)
    .map((r: any) => ({
      jobId: r.job_id,
      title: r.title,
      companyName: r.company_name,
      location: r.location,
      workMode: r.work_mode,
      employmentType: r.employment_type,
      salaryMin: r.salary_min,
      salaryMax: r.salary_max,
      isDemo: Boolean(r.is_demo),
      sourceName: r.source_name,
      matchScore: r.match_score,
      components: JSON.parse(r.components_json),
      matchingSkills: JSON.parse(r.matching_json),
      missingRequiredSkills: JSON.parse(r.missing_json),
      explanation: r.explanation,
      modelVersion: r.model_version,
      updatedAt: r.updated_at,
    }));

  const payload = {
    recommendations: rows,
    pagination: {
      page,
      limit,
      total: totalRow.cnt,
      totalPages: Math.max(1, Math.ceil(totalRow.cnt / limit)),
    },
  };
  cache.set(cacheKey, payload, 60);
  return res.json(payload);
});

matchingRouter.post('/skill-gap', async (req: AuthRequest, res: Response) => {
  const db = getDb();
  const userId = req.user!.id;
  const { candidateInput } = loadCandidateContext(db, userId);

  let targetRole = String(req.body?.targetRole || '').trim() || 'Target Software Role';
  let requiredSkills: string[] = Array.isArray(req.body?.requiredSkills)
    ? req.body.requiredSkills.map(String)
    : [];
  let preferredSkills: string[] = Array.isArray(req.body?.preferredSkills)
    ? req.body.preferredSkills.map(String)
    : [];
  const jobId = typeof req.body?.jobId === 'string' ? req.body.jobId : null;

  if (jobId) {
    const job = db.prepare('SELECT title FROM jobs WHERE id = ?').get(jobId) as { title: string } | undefined;
    if (!job) return res.status(404).json({ error: 'Target job not found' });
    targetRole = job.title;
    const jSkills = db
      .prepare('SELECT skill_name, is_required FROM job_skills WHERE job_id = ?')
      .all(jobId) as Array<{ skill_name: string; is_required: number }>;
    requiredSkills = jSkills.filter((s) => s.is_required === 1).map((s) => s.skill_name);
    preferredSkills = jSkills.filter((s) => s.is_required === 0).map((s) => s.skill_name);
  }

  if (requiredSkills.length === 0) {
    return res.status(400).json({ error: 'Select a target job or provide required skills to analyze.' });
  }

  try {
    const report = await aiClient.skillGap({
      candidate_skills: candidateInput.skills,
      required_skills: requiredSkills,
      preferred_skills: preferredSkills,
      target_role: targetRole,
    });

    const reportId = crypto.randomUUID();
    let roadmapId: string | null = null;

    withTransaction(db, () => {
      db.prepare(
        `INSERT INTO skill_gap_reports (id, user_id, job_id, target_role, readiness_pct, report_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(reportId, userId, jobId, targetRole, report.readiness_percent, JSON.stringify(report));

      if (req.body?.createRoadmap !== false && Array.isArray(report.roadmap_items) && report.roadmap_items.length > 0) {
        roadmapId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO learning_roadmaps (id, user_id, title, target_role)
           VALUES (?, ?, ?, ?)`,
        ).run(roadmapId, userId, `${targetRole} Upskilling Plan`, targetRole);

        const insItem = db.prepare(
          `INSERT INTO learning_roadmap_items (
             id, roadmap_id, order_index, skill_name, priority, learning_objective,
             topics_json, practice_task, status, progress_percent
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'not_started', 0)`,
        );
        for (const item of report.roadmap_items) {
          insItem.run(
            crypto.randomUUID(),
            roadmapId,
            item.order_index,
            item.skill_name,
            item.priority,
            item.learning_objective,
            JSON.stringify(item.suggested_topics),
            item.practice_task,
          );
        }
      }
    });

    return res.json({ reportId, roadmapId, report });
  } catch (err: any) {
    return res.status(503).json({ error: err.message || 'Skill gap analysis failed' });
  }
});

matchingRouter.get('/skill-gap/reports', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM skill_gap_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(req.user!.id)
    .map((r: any) => ({
      id: r.id,
      jobId: r.job_id,
      targetRole: r.target_role,
      readinessPercent: r.readiness_pct,
      report: JSON.parse(r.report_json),
      createdAt: r.created_at,
    }));
  return res.json({ reports: rows });
});

matchingRouter.get('/:jobId', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT jm.*, j.title, c.name as company_name
       FROM job_matches jm
       JOIN jobs j ON j.id = jm.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE jm.user_id = ? AND jm.job_id = ?`,
    )
    .get(req.user!.id, req.params.jobId) as any;

  if (!row) {
    return res.status(404).json({ error: 'Match record not found. Run matching analysis first.' });
  }

  return res.json({
    jobId: row.job_id,
    title: row.title,
    companyName: row.company_name,
    matchScore: row.match_score,
    components: JSON.parse(row.components_json),
    matchingSkills: JSON.parse(row.matching_json),
    missingRequiredSkills: JSON.parse(row.missing_json),
    explanation: row.explanation,
    modelVersion: row.model_version,
  });
});
