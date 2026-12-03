import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env.ts';
import { getDb, withTransaction } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { aiClient } from '../services/aiClient.ts';
import { recordAuditLog } from '../services/audit.ts';
import { cache } from '../services/cache.ts';

export const resumesRouter = Router();

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_RESUME_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || ['.pdf', '.docx', '.txt'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, DOCX, or TXT resume files are allowed.'));
    }
  },
});

function validateMagicBytes(buffer: Buffer, originalName: string): 'pdf' | 'docx' | 'txt' {
  const ext = path.extname(originalName).toLowerCase();
  if (ext === '.pdf' || buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new Error('Invalid PDF file signature.');
    }
    return 'pdf';
  }
  if (ext === '.docx') {
    // ZIP/OOXML magic header PK\x03\x04
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
      throw new Error('Invalid DOCX file signature.');
    }
    return 'docx';
  }
  if (ext === '.txt') {
    return 'txt';
  }
  throw new Error('Unsupported resume file format.');
}

function getConfinedStoragePath(userId: string, resumeId: string, ext: string): string {
  const baseDir = path.resolve(env.UPLOAD_DIR);
  const userDir = path.resolve(baseDir, userId);
  fs.mkdirSync(userDir, { recursive: true });
  const safeExt = ext.replace(/[^a-z0-9.]/gi, '');
  const resolved = path.resolve(userDir, `${resumeId}${safeExt}`);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Unsafe storage path blocked.');
  }
  return resolved;
}

resumesRouter.use(requireAuth);

resumesRouter.post('/', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  upload.single('file')(req, res, async (uploadErr: any) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'File upload failed' });
    }

    const db = getDb();
    const userId = req.user!.id;

    try {
      let originalName = 'pasted-resume.txt';
      let mimeType = 'text/plain';
      let fileSizeBytes = 0;
      let storedPath = '';
      let aiPayload: { raw_text?: string; file_base64?: string; file_type?: string; filename?: string };

      const resumeId = crypto.randomUUID();

      if (req.file) {
        const kind = validateMagicBytes(req.file.buffer, req.file.originalname);
        originalName = path.basename(req.file.originalname).slice(0, 120);
        mimeType =
          kind === 'pdf'
            ? 'application/pdf'
            : kind === 'docx'
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : 'text/plain';
        fileSizeBytes = req.file.size;
        storedPath = getConfinedStoragePath(userId, resumeId, `.${kind}`);
        fs.writeFileSync(storedPath, req.file.buffer);

        if (kind === 'txt') {
          aiPayload = { raw_text: req.file.buffer.toString('utf-8'), filename: originalName };
        } else {
          aiPayload = {
            file_base64: req.file.buffer.toString('base64'),
            file_type: mimeType,
            filename: originalName,
          };
        }
      } else if (typeof req.body?.rawText === 'string' && req.body.rawText.trim().length >= 30) {
        const rawText = req.body.rawText.trim();
        fileSizeBytes = Buffer.byteLength(rawText, 'utf-8');
        storedPath = getConfinedStoragePath(userId, resumeId, '.txt');
        fs.writeFileSync(storedPath, rawText, 'utf-8');
        aiPayload = { raw_text: rawText, filename: originalName };
      } else {
        return res.status(400).json({
          error: 'Upload a PDF/DOCX file or provide at least 30 characters of resume text.',
        });
      }

      const parsedResponse = await aiClient.parseResume(aiPayload);
      const parsed = parsedResponse.parsed;
      const analysisResponse = await aiClient.analyzeResume({ parsed });
      const analysis = analysisResponse.analysis;

      const latestVersionRow = db
        .prepare('SELECT COALESCE(MAX(version), 0) as max_ver FROM resumes WHERE user_id = ?')
        .get(userId) as { max_ver: number };
      const nextVersion = latestVersionRow.max_ver + 1;

      withTransaction(db, () => {
        db.prepare(`UPDATE resumes SET is_active = 0 WHERE user_id = ?`).run(userId);
        db.prepare(
          `INSERT INTO resumes (
             id, user_id, version, original_name, stored_path, mime_type, file_size_bytes,
             extracted_text, parsed_json, analysis_json, overall_score, is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        ).run(
          resumeId,
          userId,
          nextVersion,
          originalName,
          storedPath,
          mimeType,
          fileSizeBytes,
          parsed.raw_text || '',
          JSON.stringify(parsed),
          JSON.stringify(analysis),
          analysis.overall_score,
        );

        const insertSkill = db.prepare(
          `INSERT OR IGNORE INTO resume_skills (id, resume_id, skill_name, category, approved)
           VALUES (?, ?, ?, ?, 0)`,
        );
        for (const sk of parsed.technical_skills || []) {
          insertSkill.run(crypto.randomUUID(), resumeId, sk, 'technical');
        }
        for (const sk of parsed.soft_skills || []) {
          insertSkill.run(crypto.randomUUID(), resumeId, sk, 'soft');
        }

        recordAuditLog(db, {
          actorId: userId,
          action: 'RESUME_UPLOADED',
          entityType: 'resume',
          entityId: resumeId,
          ipAddress: req.ip,
          meta: { version: nextVersion, mimeType },
        });
      });

      cache.delPrefix(`matches:${userId}`);
      return res.status(201).json({
        id: resumeId,
        version: nextVersion,
        originalName,
        mimeType,
        fileSizeBytes,
        parsed,
        analysis,
        requiresSkillApproval: true,
      });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || 'Resume parsing failed' });
    }
  });
});

resumesRouter.get('/', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, version, original_name, mime_type, file_size_bytes, overall_score, is_active, created_at
       FROM resumes WHERE user_id = ? ORDER BY version DESC`,
    )
    .all(req.user!.id);
  return res.json({ resumes: rows });
});

resumesRouter.get('/:id', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ?').get(req.params.id) as any;
  if (!resume) {
    return res.status(404).json({ error: 'Resume not found' });
  }

  // Ownership check: candidate owns it, or recruiter has an application referencing this candidate & their job, or admin
  if (req.user!.role === 'candidate' && resume.user_id !== req.user!.id) {
    return res.status(403).json({ error: 'Forbidden: you do not own this resume' });
  }
  if (req.user!.role === 'recruiter') {
    const authorized = db
      .prepare(
        `SELECT a.id FROM applications a
         JOIN jobs j ON j.id = a.job_id
         JOIN recruiter_profiles rp ON rp.id = j.recruiter_id
         WHERE rp.user_id = ? AND a.user_id = ? LIMIT 1`,
      )
      .get(req.user!.id, resume.user_id);
    if (!authorized) {
      return res.status(403).json({ error: 'Forbidden: candidate has not applied to your job listings' });
    }
  }

  const skills = db
    .prepare('SELECT skill_name, category, approved FROM resume_skills WHERE resume_id = ?')
    .all(resume.id);

  return res.json({
    id: resume.id,
    version: resume.version,
    originalName: resume.original_name,
    mimeType: resume.mime_type,
    fileSizeBytes: resume.file_size_bytes,
    isActive: Boolean(resume.is_active),
    overallScore: resume.overall_score,
    parsed: JSON.parse(resume.parsed_json || '{}'),
    analysis: resume.analysis_json ? JSON.parse(resume.analysis_json) : null,
    skills,
    createdAt: resume.created_at,
  });
});

resumesRouter.post('/:id/analyze', requireRole('candidate'), async (req: AuthRequest, res: Response) => {
  const db = getDb();
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as any;
  if (!resume) {
    return res.status(404).json({ error: 'Resume not found' });
  }

  let targetKeywords: string[] | undefined;
  if (typeof req.body?.jobId === 'string' && req.body.jobId) {
    const jobSkills = db
      .prepare('SELECT skill_name FROM job_skills WHERE job_id = ?')
      .all(req.body.jobId) as Array<{ skill_name: string }>;
    targetKeywords = jobSkills.map((s) => s.skill_name);
  } else if (Array.isArray(req.body?.targetKeywords)) {
    targetKeywords = req.body.targetKeywords.map(String);
  }

  try {
    const parsed = JSON.parse(resume.parsed_json || '{}');
    const result = await aiClient.analyzeResume({ parsed, target_keywords: targetKeywords });

    db.prepare(
      `UPDATE resumes SET analysis_json = ?, overall_score = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(JSON.stringify(result.analysis), result.analysis.overall_score, resume.id);

    return res.json({ analysis: result.analysis, modelVersion: result.model_version });
  } catch (err: any) {
    return res.status(503).json({ error: err.message || 'Resume analysis failed' });
  }
});

resumesRouter.post('/:id/approve-skills', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as any;
  if (!resume) {
    return res.status(404).json({ error: 'Resume not found' });
  }

  const approvedSkills: string[] = Array.isArray(req.body?.skills)
    ? req.body.skills.map((s: unknown) => String(s).trim()).filter(Boolean)
    : [];

  withTransaction(db, () => {
    db.prepare('UPDATE resume_skills SET approved = 0 WHERE resume_id = ?').run(resume.id);
    const markApproved = db.prepare('UPDATE resume_skills SET approved = 1 WHERE resume_id = ? AND skill_name = ?');
    for (const sk of approvedSkills) {
      markApproved.run(resume.id, sk);
    }

    const profile = db
      .prepare('SELECT skills_json FROM candidate_profiles WHERE user_id = ?')
      .get(req.user!.id) as { skills_json: string } | undefined;
    const existing = JSON.parse(profile?.skills_json || '[]') as string[];
    const merged = Array.from(new Set([...existing, ...approvedSkills]));

    db.prepare(`UPDATE candidate_profiles SET skills_json = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
      JSON.stringify(merged),
      req.user!.id,
    );
  });

  cache.delPrefix(`matches:${req.user!.id}`);
  return res.json({ ok: true, approvedCount: approvedSkills.length });
});

resumesRouter.delete('/:id', requireRole('candidate'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  const resume = db.prepare('SELECT * FROM resumes WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as any;
  if (!resume) {
    return res.status(404).json({ error: 'Resume not found' });
  }

  const baseDir = path.resolve(env.UPLOAD_DIR);
  const resolved = path.resolve(resume.stored_path);
  if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }

  withTransaction(db, () => {
    db.prepare('DELETE FROM resumes WHERE id = ?').run(resume.id);
    if (resume.is_active) {
      const nextLatest = db
        .prepare('SELECT id FROM resumes WHERE user_id = ? ORDER BY version DESC LIMIT 1')
        .get(req.user!.id) as { id: string } | undefined;
      if (nextLatest) {
        db.prepare('UPDATE resumes SET is_active = 1 WHERE id = ?').run(nextLatest.id);
      }
    }
    recordAuditLog(db, {
      actorId: req.user!.id,
      action: 'RESUME_DELETED',
      entityType: 'resume',
      entityId: resume.id,
      ipAddress: req.ip,
    });
  });

  cache.delPrefix(`matches:${req.user!.id}`);
  return res.json({ ok: true });
});
