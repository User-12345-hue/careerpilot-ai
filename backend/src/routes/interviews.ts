import crypto from 'node:crypto';
import { Router, Response } from 'express';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { aiClient } from '../services/aiClient.ts';
import { interviewAnswerSchema, interviewCreateSchema } from '../validators/schemas.ts';

export const interviewsRouter = Router();

interviewsRouter.use(requireAuth, requireRole('candidate'));

interface QuestionTemplate {
  category: 'Technical' | 'HR & Behavioral' | 'System Design';
  difficulty: string;
  questionText: string;
  expectedConcepts: string[];
  sampleGuidance: string;
}

function buildInterviewQuestions(
  roleTitle: string,
  level: string,
  category: string,
  count: number,
  candidateSkills: string[],
): QuestionTemplate[] {
  const topSkill = candidateSkills[0] || 'your primary backend/frontend language';
  const secondSkill = candidateSkills[1] || 'SQL / relational databases';

  const bank: QuestionTemplate[] = [
    {
      category: 'Technical',
      difficulty: level,
      questionText: `In ${roleTitle}, how would you design input validation, authentication, and authorization for a multi-role REST API using ${topSkill}?`,
      expectedConcepts: ['authentication', 'JWT', 'role', 'validation', 'middleware'],
      sampleGuidance:
        'Explain separating authentication (verifying identity via signed tokens) from authorization (enforcing RBAC ownership checks server-side) alongside schema validation.',
    },
    {
      category: 'Technical',
      difficulty: level,
      questionText: `When working with ${secondSkill} in production, how do you diagnose slow queries and ensure data integrity during multi-step mutations?`,
      expectedConcepts: ['index', 'transaction', 'rollback', 'query', 'constraint'],
      sampleGuidance:
        'Cover query execution plans, composite indexes, foreign key constraints, and wrapping multi-step updates inside atomic transactions.',
    },
    {
      category: 'System Design',
      difficulty: level,
      questionText: `How would you architect a scalable resume-to-job matching pipeline for ${roleTitle} so user searches stay responsive under load?`,
      expectedConcepts: ['cache', 'Redis', 'embedding', 'pagination', 'queue'],
      sampleGuidance:
        'Discuss precomputing vector/TF-IDF representations asynchronously, caching ranked match results with TTL invalidation, and paginating API responses.',
    },
    {
      category: 'HR & Behavioral',
      difficulty: level,
      questionText: `Tell me about a challenging engineering bug or technical disagreement you resolved while building a project relevant to ${roleTitle}.`,
      expectedConcepts: ['situation', 'action', 'result', 'testing', 'trade-off'],
      sampleGuidance:
        'Use the STAR structure: state the context clearly, describe the diagnostic steps and trade-offs you evaluated, and share measurable outcomes.',
    },
    {
      category: 'Technical',
      difficulty: level,
      questionText: `How do you structure automated tests (unit, integration, and end-to-end) to prevent regressions before deploying a ${roleTitle} release?`,
      expectedConcepts: ['unit', 'integration', 'CI/CD', 'mock', 'regression'],
      sampleGuidance:
        'Describe the testing pyramid: fast unit tests for pure logic, API integration tests against isolated databases, and critical-path end-to-end tests in CI.',
    },
    {
      category: 'HR & Behavioral',
      difficulty: level,
      questionText: `How do you prioritize learning an unfamiliar technology quickly when a ${roleTitle} project deadline is tight?`,
      expectedConcepts: ['documentation', 'prototype', 'feedback', 'milestone', 'prioritize'],
      sampleGuidance:
        'Explain reading official specs, building a minimal vertical slice, verifying edge cases early, and communicating realistic milestones.',
    },
  ];

  const filtered =
    category === 'Mixed' ? bank : bank.filter((q) => q.category.toLowerCase() === category.toLowerCase());
  const pool = filtered.length >= count ? filtered : [...filtered, ...bank.filter((q) => !filtered.includes(q))];
  return pool.slice(0, count);
}

interviewsRouter.post('/', (req: AuthRequest, res: Response) => {
  const parsed = interviewCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid interview config' });
  }

  const db = getDb();
  const profile = db
    .prepare('SELECT skills_json FROM candidate_profiles WHERE user_id = ?')
    .get(req.user!.id) as { skills_json: string } | undefined;
  const skills: string[] = JSON.parse(profile?.skills_json || '[]');

  const d = parsed.data;
  const questions = buildInterviewQuestions(d.roleTitle, d.experienceLevel, d.category, d.questionCount, skills);
  const sessionId = crypto.randomUUID();

  const savedQuestions: any[] = [];
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO interview_sessions (id, user_id, role_title, experience_level, category)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(sessionId, req.user!.id, d.roleTitle, d.experienceLevel, d.category);

    const insQ = db.prepare(
      `INSERT INTO interview_questions (id, session_id, order_index, category, difficulty, question_text, expected_concepts, sample_guidance)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    questions.forEach((q, idx) => {
      const qId = crypto.randomUUID();
      insQ.run(
        qId,
        sessionId,
        idx + 1,
        q.category,
        q.difficulty,
        q.questionText,
        JSON.stringify(q.expectedConcepts),
        q.sampleGuidance,
      );
      savedQuestions.push({
        id: qId,
        orderIndex: idx + 1,
        category: q.category,
        difficulty: q.difficulty,
        questionText: q.questionText,
        sampleGuidance: q.sampleGuidance,
      });
    });
  });

  return res.status(201).json({
    session: {
      id: sessionId,
      roleTitle: d.roleTitle,
      experienceLevel: d.experienceLevel,
      category: d.category,
    },
    questions: savedQuestions,
    disclaimer: 'Practice interview guidance only — scores do not represent an employer hiring decision.',
  });
});

interviewsRouter.post('/:id/answers', async (req: AuthRequest, res: Response) => {
  const parsed = interviewAnswerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Answer text is required' });
  }

  const db = getDb();
  const session = db
    .prepare('SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user!.id) as any;
  if (!session) return res.status(404).json({ error: 'Interview session not found' });

  const question = db
    .prepare('SELECT * FROM interview_questions WHERE id = ? AND session_id = ?')
    .get(parsed.data.questionId, session.id) as any;
  if (!question) return res.status(404).json({ error: 'Interview question not found' });

  try {
    const evaluation = await aiClient.evaluateInterview({
      question_text: question.question_text,
      category: question.category,
      expected_concepts: JSON.parse(question.expected_concepts || '[]'),
      answer_text: parsed.data.answerText,
    });

    const answerId = crypto.randomUUID();
    withTransaction(db, () => {
      db.prepare(
        `INSERT INTO interview_answers (id, session_id, question_id, answer_text, evaluation_json, overall_score)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(answerId, session.id, question.id, parsed.data.answerText, JSON.stringify(evaluation), evaluation.overall_score);

      const avgRow = db
        .prepare('SELECT AVG(overall_score) as avg_score FROM interview_answers WHERE session_id = ?')
        .get(session.id) as { avg_score: number };

      db.prepare('UPDATE interview_sessions SET overall_score = ? WHERE id = ?').run(
        Math.round((avgRow.avg_score || 0) * 10) / 10,
        session.id,
      );
    });

    return res.status(201).json({ answerId, evaluation });
  } catch (err: any) {
    return res.status(503).json({ error: err.message || 'Interview evaluator unavailable' });
  }
});

interviewsRouter.get('/history', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const sessions = db
    .prepare('SELECT * FROM interview_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user!.id) as any[];

  const qStmt = db.prepare('SELECT * FROM interview_questions WHERE session_id = ? ORDER BY order_index ASC');
  const aStmt = db.prepare('SELECT * FROM interview_answers WHERE session_id = ? ORDER BY created_at ASC');

  const history = sessions.map((s) => {
    const questions = (qStmt.all(s.id) as any[]).map((q) => ({
      id: q.id,
      orderIndex: q.order_index,
      category: q.category,
      difficulty: q.difficulty,
      questionText: q.question_text,
      sampleGuidance: q.sample_guidance,
    }));
    const answers = (aStmt.all(s.id) as any[]).map((a) => ({
      id: a.id,
      questionId: a.question_id,
      answerText: a.answer_text,
      overallScore: a.overall_score,
      evaluation: JSON.parse(a.evaluation_json),
      createdAt: a.created_at,
    }));
    return {
      id: s.id,
      roleTitle: s.role_title,
      experienceLevel: s.experience_level,
      category: s.category,
      overallScore: s.overall_score,
      createdAt: s.created_at,
      questions,
      answers,
    };
  });

  return res.json({ history });
});
