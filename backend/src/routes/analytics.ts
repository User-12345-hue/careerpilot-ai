import { Router, Response } from 'express';
import { getDb } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get('/candidate', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const userId = req.user!.id;

  const applicationsByStatus = db
    .prepare(
      `SELECT status, COUNT(*) as count
       FROM applications WHERE user_id = ?
       GROUP BY status`,
    )
    .all(userId);

  const monthlyApplications = db
    .prepare(
      `SELECT strftime('%Y-%m', applied_at) as month, COUNT(*) as count
       FROM applications WHERE user_id = ? AND status != 'saved'
       GROUP BY month ORDER BY month ASC`,
    )
    .all(userId);

  const matchDistribution = db
    .prepare(
      `SELECT j.title as jobTitle, jm.match_score as matchScore
       FROM job_matches jm
       JOIN jobs j ON j.id = jm.job_id
       WHERE jm.user_id = ?
       ORDER BY jm.match_score DESC
       LIMIT 8`,
    )
    .all(userId);

  const interviewProgress = db
    .prepare(
      `SELECT role_title as roleTitle, category, overall_score as score, substr(created_at, 1, 10) as date
       FROM interview_sessions
       WHERE user_id = ? AND overall_score IS NOT NULL
       ORDER BY created_at ASC`,
    )
    .all(userId);

  const profile = db
    .prepare('SELECT skills_json FROM candidate_profiles WHERE user_id = ?')
    .get(userId) as { skills_json: string } | undefined;
  const candidateSkills = new Set(
    (JSON.parse(profile?.skills_json || '[]') as string[]).map((s) => s.toLowerCase()),
  );

  const marketSkills = db
    .prepare(
      `SELECT js.skill_name as skill, COUNT(*) as demand
       FROM job_skills js
       JOIN jobs j ON j.id = js.job_id
       WHERE j.status = 'published' AND js.is_required = 1
       GROUP BY js.skill_name
       ORDER BY demand DESC
       LIMIT 10`,
    )
    .all() as Array<{ skill: string; demand: number }>;

  const skillCoverage = marketSkills.map((ms) => ({
    skill: ms.skill,
    marketDemand: ms.demand,
    covered: candidateSkills.has(ms.skill.toLowerCase()) ? 1 : 0,
  }));

  return res.json({
    applicationsByStatus,
    monthlyApplications,
    matchDistribution,
    interviewProgress,
    skillCoverage,
  });
});

analyticsRouter.get('/recruiter', requireRole('recruiter'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rec = db
    .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
    .get(req.user!.id) as { id: string } | undefined;
  if (!rec) return res.status(404).json({ error: 'Recruiter profile missing' });

  const applicantsPerJob = db
    .prepare(
      `SELECT j.title as jobTitle,
              COUNT(CASE WHEN a.status != 'saved' THEN 1 END) as applicants,
              COUNT(CASE WHEN a.status IN ('interview', 'offered') THEN 1 END) as shortlisted
       FROM jobs j
       LEFT JOIN applications a ON a.job_id = j.id
       WHERE j.recruiter_id = ?
       GROUP BY j.id`,
    )
    .all(rec.id);

  const recruitmentFunnel = db
    .prepare(
      `SELECT a.status, COUNT(*) as count
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       WHERE j.recruiter_id = ?
       GROUP BY a.status`,
    )
    .all(rec.id);

  return res.json({
    applicantsPerJob,
    recruitmentFunnel,
  });
});

analyticsRouter.get('/platform', requireRole('admin'), (_req: AuthRequest, res: Response) => {
  const db = getDb();

  const userGrowth = db
    .prepare(
      `SELECT substr(created_at, 1, 7) as month, role, COUNT(*) as count
       FROM users
       GROUP BY month, role
       ORDER BY month ASC`,
    )
    .all();

  const categoryDistribution = db
    .prepare(
      `SELECT category, COUNT(*) as count
       FROM jobs WHERE status = 'published'
       GROUP BY category`,
    )
    .all();

  const workModeDistribution = db
    .prepare(
      `SELECT work_mode as workMode, COUNT(*) as count
       FROM jobs WHERE status = 'published'
       GROUP BY work_mode`,
    )
    .all();

  const inDemandSkills = db
    .prepare(
      `SELECT skill_name as skill, COUNT(*) as count
       FROM job_skills WHERE is_required = 1
       GROUP BY skill_name
       ORDER BY count DESC
       LIMIT 10`,
    )
    .all();

  const monthlyActivity = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, COUNT(*) as events
       FROM audit_logs
       GROUP BY day
       ORDER BY day DESC
       LIMIT 14`,
    )
    .all()
    .reverse();

  return res.json({
    userGrowth,
    categoryDistribution,
    workModeDistribution,
    inDemandSkills,
    monthlyActivity,
  });
});

function escapeCsv(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

analyticsRouter.get('/export', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const role = req.user!.role;

  let rows: Array<Record<string, unknown>> = [];
  let filename = 'careerpilot_export.csv';

  if (role === 'candidate') {
    filename = 'candidate_applications_export.csv';
    rows = db
      .prepare(
        `SELECT j.title as job_title, c.name as company, j.work_mode, j.location,
                a.status, a.applied_at, COALESCE(jm.match_score, '') as match_score
         FROM applications a
         JOIN jobs j ON j.id = a.job_id
         JOIN companies c ON c.id = j.company_id
         LEFT JOIN job_matches jm ON jm.job_id = a.job_id AND jm.user_id = a.user_id
         WHERE a.user_id = ?
         ORDER BY a.applied_at DESC`,
      )
      .all(req.user!.id) as Array<Record<string, unknown>>;
  } else if (role === 'recruiter') {
    filename = 'recruiter_pipeline_aggregated_export.csv';
    const rec = db
      .prepare('SELECT id FROM recruiter_profiles WHERE user_id = ?')
      .get(req.user!.id) as { id: string } | undefined;
    rows = rec
      ? (db
          .prepare(
            `SELECT j.title as job_title, j.category, j.work_mode, j.status as job_status,
                    COUNT(CASE WHEN a.status != 'saved' THEN 1 END) as total_applicants,
                    COUNT(CASE WHEN a.status = 'interview' THEN 1 END) as interview_stage,
                    COUNT(CASE WHEN a.status = 'offered' THEN 1 END) as offered_stage
             FROM jobs j
             LEFT JOIN applications a ON a.job_id = j.id
             WHERE j.recruiter_id = ?
             GROUP BY j.id`,
          )
          .all(rec.id) as Array<Record<string, unknown>>)
      : [];
  } else {
    // Admin export: strictly aggregated non-PII datasets suitable for Power BI
    filename = 'platform_powerbi_aggregated_export.csv';
    rows = db
      .prepare(
        `SELECT j.category, j.work_mode, j.employment_type, j.is_demo,
                COUNT(DISTINCT j.id) as published_jobs,
                COUNT(DISTINCT a.id) as total_applications,
                ROUND(AVG(jm.match_score), 1) as avg_match_score
         FROM jobs j
         LEFT JOIN applications a ON a.job_id = j.id AND a.status != 'saved'
         LEFT JOIN job_matches jm ON jm.job_id = j.id
         GROUP BY j.category, j.work_mode, j.employment_type, j.is_demo`,
      )
      .all() as Array<Record<string, unknown>>;
  }

  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['message'];
  const csvLines = [
    headers.join(','),
    ...(rows.length > 0
      ? rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(','))
      : ['"No authorized records available yet"']),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(csvLines.join('\n'));
});
