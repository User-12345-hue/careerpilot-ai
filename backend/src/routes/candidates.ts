import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { cache } from '../services/cache.ts';
import { candidateProfileUpdateSchema } from '../validators/schemas.ts';

export const candidatesRouter = Router();

candidatesRouter.use(requireAuth, requireRole('candidate'));

function computeProfileCompletion(user: any, profile: any, hasResume: boolean): number {
  const skills = JSON.parse(profile?.skills_json || '[]') as string[];
  const checks = [
    Boolean(user?.full_name),
    Boolean(profile?.headline),
    Boolean(profile?.bio),
    Boolean(profile?.location),
    Boolean(profile?.education),
    skills.length >= 3,
    Boolean(profile?.target_role),
    Boolean(profile?.github_url || profile?.linkedin_url),
    hasResume,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

candidatesRouter.get('/me', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, email, full_name, email_verified, created_at FROM users WHERE id = ?')
    .get(req.user!.id) as any;
  const profile = db
    .prepare('SELECT * FROM candidate_profiles WHERE user_id = ?')
    .get(req.user!.id) as any;
  const activeResume = db
    .prepare('SELECT id FROM resumes WHERE user_id = ? AND is_active = 1 LIMIT 1')
    .get(req.user!.id);

  const skills = JSON.parse(profile?.skills_json || '[]');
  const completionPercent = computeProfileCompletion(user, profile, Boolean(activeResume));

  return res.json({
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    emailVerified: Boolean(user.email_verified),
    headline: profile?.headline || '',
    bio: profile?.bio || '',
    location: profile?.location || '',
    phone: profile?.phone || '',
    education: profile?.education || '',
    experienceYears: profile?.experience_years ?? 0,
    skills,
    targetRole: profile?.target_role || '',
    githubUrl: profile?.github_url || '',
    linkedinUrl: profile?.linkedin_url || '',
    portfolioUrl: profile?.portfolio_url || '',
    completionPercent,
  });
});

candidatesRouter.patch('/me', (req: AuthRequest, res: Response) => {
  const parsed = candidateProfileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation failed' });
  }

  const db = getDb();
  const data = parsed.data;
  const existing = db.prepare('SELECT * FROM candidate_profiles WHERE user_id = ?').get(req.user!.id) as any;

  withTransaction(db, () => {
    if (data.fullName) {
      db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
        data.fullName,
        req.user!.id,
      );
    }

    const nextSkills = data.skills !== undefined ? JSON.stringify(data.skills) : existing?.skills_json || '[]';
    db.prepare(
      `UPDATE candidate_profiles
       SET headline = ?, bio = ?, location = ?, phone = ?, education = ?,
           experience_years = ?, skills_json = ?, target_role = ?,
           github_url = ?, linkedin_url = ?, portfolio_url = ?,
           updated_at = datetime('now')
       WHERE user_id = ?`,
    ).run(
      data.headline ?? existing?.headline ?? null,
      data.bio ?? existing?.bio ?? null,
      data.location ?? existing?.location ?? null,
      data.phone ?? existing?.phone ?? null,
      data.education ?? existing?.education ?? null,
      data.experienceYears ?? existing?.experience_years ?? 0,
      nextSkills,
      data.targetRole ?? existing?.target_role ?? null,
      data.githubUrl ?? existing?.github_url ?? null,
      data.linkedinUrl ?? existing?.linkedin_url ?? null,
      data.portfolioUrl ?? existing?.portfolio_url ?? null,
      req.user!.id,
    );
  });

  cache.delPrefix(`matches:${req.user!.id}`);
  return res.json({ ok: true });
});

candidatesRouter.get('/dashboard', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const userId = req.user!.id;

  const user = db.prepare('SELECT id, full_name, email FROM users WHERE id = ?').get(userId) as any;
  const profile = db.prepare('SELECT * FROM candidate_profiles WHERE user_id = ?').get(userId) as any;
  const activeResume = db
    .prepare(
      `SELECT id, original_name, version, overall_score, created_at
       FROM resumes WHERE user_id = ? AND is_active = 1 ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId) as any;

  const totalApplications = (
    db.prepare("SELECT COUNT(*) as cnt FROM applications WHERE user_id = ? AND status != 'saved'").get(userId) as {
      cnt: number;
    }
  ).cnt;

  const interviewApplications = (
    db.prepare("SELECT COUNT(*) as cnt FROM applications WHERE user_id = ? AND status = 'interview'").get(userId) as {
      cnt: number;
    }
  ).cnt;

  const mockInterviewCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM interview_sessions WHERE user_id = ?').get(userId) as { cnt: number }
  ).cnt;

  const savedJobsCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM saved_jobs WHERE user_id = ?').get(userId) as { cnt: number }
  ).cnt;

  const statusBreakdown = db
    .prepare(
      `SELECT status, COUNT(*) as count
       FROM applications WHERE user_id = ?
       GROUP BY status`,
    )
    .all(userId) as Array<{ status: string; count: number }>;

  const recommendedJobs = db
    .prepare(
      `SELECT jm.job_id, jm.match_score, jm.matching_json, jm.missing_json, jm.explanation,
              j.title, j.location, j.work_mode, j.employment_type, j.is_demo, j.salary_min, j.salary_max,
              c.name as company_name
       FROM job_matches jm
       JOIN jobs j ON j.id = jm.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE jm.user_id = ? AND j.status = 'published'
       ORDER BY jm.match_score DESC
       LIMIT 5`,
    )
    .all(userId)
    .map((r: any) => ({
      ...r,
      matchingSkills: JSON.parse(r.matching_json || '[]'),
      missingSkills: JSON.parse(r.missing_json || '[]'),
    }));

  const roadmapStats = db
    .prepare(
      `SELECT COUNT(lri.id) as total_items,
              COALESCE(AVG(lri.progress_percent), 0) as avg_progress,
              SUM(CASE WHEN lri.status = 'completed' THEN 1 ELSE 0 END) as completed_items
       FROM learning_roadmaps lr
       JOIN learning_roadmap_items lri ON lri.roadmap_id = lr.id
       WHERE lr.user_id = ?`,
    )
    .get(userId) as { total_items: number; avg_progress: number; completed_items: number };

  const recentActivities = db
    .prepare(
      `SELECT action, entity_type, created_at
       FROM audit_logs WHERE actor_id = ?
       ORDER BY created_at DESC LIMIT 6`,
    )
    .all(userId);

  const marketTopSkills = db
    .prepare(
      `SELECT js.skill_name as skill, COUNT(*) as demand_count
       FROM job_skills js
       JOIN jobs j ON j.id = js.job_id
       WHERE j.status = 'published' AND js.is_required = 1
       GROUP BY js.skill_name
       ORDER BY demand_count DESC
       LIMIT 6`,
    )
    .all();

  const completionPercent = computeProfileCompletion(user, profile, Boolean(activeResume));

  return res.json({
    welcomeName: user.full_name,
    profileCompletionPercent: completionPercent,
    resumeStatus: activeResume
      ? {
          uploaded: true,
          id: activeResume.id,
          fileName: activeResume.original_name,
          version: activeResume.version,
          analysisScore: activeResume.overall_score,
          updatedAt: activeResume.created_at,
        }
      : { uploaded: false },
    metrics: {
      totalApplications,
      interviewCount: interviewApplications + mockInterviewCount,
      savedJobs: savedJobsCount,
      skillProgressPercent: Math.round(roadmapStats?.avg_progress || 0),
      roadmapItemsTotal: roadmapStats?.total_items || 0,
      roadmapItemsCompleted: roadmapStats?.completed_items || 0,
    },
    applicationStatusChart: statusBreakdown,
    recommendedJobs,
    recentActivities,
    marketInsights: marketTopSkills,
  });
});
