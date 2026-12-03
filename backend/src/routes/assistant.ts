import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.ts';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { assistantChatSchema } from '../validators/schemas.ts';

export const assistantRouter = Router();

const assistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Career assistant rate limit reached. Please wait a minute before sending another message.' },
});

assistantRouter.use(requireAuth, requireRole('candidate'));

function getCandidateContextSummary(db: ReturnType<typeof getDb>, userId: string): string {
  const user = db.prepare('SELECT full_name FROM users WHERE id = ?').get(userId) as { full_name: string } | undefined;
  const profile = db.prepare('SELECT * FROM candidate_profiles WHERE user_id = ?').get(userId) as any;
  const activeResume = db
    .prepare('SELECT original_name, overall_score, analysis_json FROM resumes WHERE user_id = ? AND is_active = 1 LIMIT 1')
    .get(userId) as any;

  const topMatches = db
    .prepare(
      `SELECT j.title, c.name as company, jm.match_score, jm.missing_json
       FROM job_matches jm
       JOIN jobs j ON j.id = jm.job_id
       JOIN companies c ON c.id = j.company_id
       WHERE jm.user_id = ? ORDER BY jm.match_score DESC LIMIT 3`,
    )
    .all(userId) as any[];

  const applications = db
    .prepare(
      `SELECT j.title, a.status
       FROM applications a JOIN jobs j ON j.id = a.job_id
       WHERE a.user_id = ? ORDER BY a.updated_at DESC LIMIT 5`,
    )
    .all(userId) as any[];

  const skills = JSON.parse(profile?.skills_json || '[]');
  const analysis = activeResume?.analysis_json ? JSON.parse(activeResume.analysis_json) : null;

  return JSON.stringify({
    candidateName: user?.full_name || 'Candidate',
    headline: profile?.headline || null,
    targetRole: profile?.target_role || null,
    education: profile?.education || null,
    experienceYears: profile?.experience_years ?? 0,
    verifiedSkills: skills,
    activeResume: activeResume
      ? {
          fileName: activeResume.original_name,
          rubricScore: activeResume.overall_score,
          missingSections: analysis?.missing_sections || [],
          suggestedImprovements: analysis?.suggested_improvements || [],
        }
      : null,
    topJobMatches: topMatches.map((m) => ({
      title: m.title,
      company: m.company,
      matchScore: m.match_score,
      missingRequiredSkills: JSON.parse(m.missing_json || '[]'),
    })),
    recentApplications: applications,
  });
}

assistantRouter.get('/history', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const sessions = db
    .prepare('SELECT id, title, created_at, updated_at FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 10')
    .all(req.user!.id) as any[];

  const msgStmt = db.prepare(
    'SELECT id, role, content, provider, created_at FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC',
  );

  return res.json({
    sessions: sessions.map((s) => ({
      ...s,
      messages: msgStmt.all(s.id),
    })),
  });
});

assistantRouter.post('/chat', assistantLimiter, async (req: AuthRequest, res: Response) => {
  const parsed = assistantChatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Message is required' });
  }

  const db = getDb();
  const enabledRow = db
    .prepare("SELECT value_json FROM platform_settings WHERE key = 'ai_assistant_enabled'")
    .get() as { value_json: string } | undefined;
  if (enabledRow && JSON.parse(enabledRow.value_json) === false) {
    return res.status(503).json({
      error: 'The AI Career Assistant is currently disabled by platform administrators. All other CareerPilot tools remain active.',
    });
  }

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return res.status(503).json({
      error:
        'Gemini AI provider key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to enable conversational coaching. Resume parsing, job matching, and skill-gap roadmaps remain available.',
    });
  }

  const userId = req.user!.id;
  let sessionId = parsed.data.sessionId;
  if (sessionId) {
    const own = db.prepare('SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?').get(sessionId, userId);
    if (!own) return res.status(404).json({ error: 'Chat session not found' });
  } else {
    sessionId = crypto.randomUUID();
    const title = parsed.data.message.slice(0, 60);
    db.prepare('INSERT INTO chat_sessions (id, user_id, title) VALUES (?, ?, ?)').run(sessionId, userId, title);
  }

  const priorMessages = db
    .prepare('SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC LIMIT 10')
    .all(sessionId) as Array<{ role: string; content: string }>;

  const contextJson = getCandidateContextSummary(db, userId);
  const systemInstruction = [
    'You are CareerPilot AI Career Coach, an honest, practical engineering and career mentor.',
    'Ground your guidance strictly in the authorized candidate platform context provided below.',
    'NEVER invent candidate qualifications, experience, certifications, live job openings, or salary guarantees.',
    'Keep responses concise (under 250 words), actionable, and structured with clear bullet points when helpful.',
    `AUTHORIZED_CANDIDATE_CONTEXT: ${contextJson}`,
  ].join('\n');

  const conversationContents = [
    ...priorMessages.map((m) => `${m.role === 'user' ? 'Candidate' : 'Assistant'}: ${m.content}`),
    `Candidate: ${parsed.data.message}`,
  ].join('\n\n');

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: conversationContents,
      config: {
        systemInstruction,
      },
    });

    const replyText = (response.text || '').trim();
    if (!replyText) {
      return res.status(502).json({ error: 'AI provider returned an empty response. Please try again.' });
    }

    withTransaction(db, () => {
      db.prepare('INSERT INTO chat_messages (id, session_id, role, content, provider) VALUES (?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        sessionId,
        'user',
        parsed.data.message,
        'user',
      );
      db.prepare('INSERT INTO chat_messages (id, session_id, role, content, provider) VALUES (?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        sessionId,
        'assistant',
        replyText,
        env.GEMINI_MODEL,
      );
      db.prepare("UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?").run(sessionId);
    });

    return res.json({
      sessionId,
      reply: replyText,
      provider: env.GEMINI_MODEL,
    });
  } catch (err: any) {
    const msg = String(err?.message || 'AI provider error');
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      return res.status(503).json({
        error: 'Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return res.status(429).json({
        error: 'Gemini API quota temporarily exhausted. Please retry shortly or check quota in Settings > Secrets.',
      });
    }
    return res.status(503).json({ error: `AI assistant error: ${msg}` });
  }
});
