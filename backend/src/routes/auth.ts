import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import argon2 from 'argon2';
import { env } from '../config/env.ts';
import { getDb, withTransaction } from '../db/database.ts';
import {
  AuthRequest,
  requireAuth,
  signAccessToken,
  UserRole,
  verifyCookieMutationOrigin,
} from '../middleware/auth.ts';
import { recordAuditLog } from '../services/audit.ts';
import {
  adminBootstrapSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/schemas.ts';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'cp_refresh';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function setRefreshCookie(res: Response, rawToken: string) {
  const maxAgeSeconds = env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60;
  const cookieParts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    'Path=/api/v1/auth',
    `Max-Age=${maxAgeSeconds}`,
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

function clearRefreshCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/api/v1/auth; Max-Age=0`,
  );
}

function issueRefreshToken(userId: string, familyId?: string): { raw: string; id: string; familyId: string } {
  const db = getDb();
  const raw = crypto.randomBytes(48).toString('hex');
  const id = crypto.randomUUID();
  const fam = familyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, family_id, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(id, userId, hashToken(raw), fam, expiresAt);

  return { raw, id, familyId: fam };
}

authRouter.get('/admin-bootstrap-status', (_req: Request, res: Response) => {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  res.json({ adminExists: Boolean(existing) });
});

authRouter.post('/admin-bootstrap', async (req: Request, res: Response) => {
  const parsed = adminBootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
  }

  const db = getDb();
  const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (existingAdmin) {
    return res.status(403).json({ error: 'Administrator account has already been claimed.' });
  }

  const email = parsed.data.email.toLowerCase();
  const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existingEmail) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = await argon2.hash(parsed.data.password, { type: argon2.argon2id });
  const userId = crypto.randomUUID();

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, status, email_verified)
       VALUES (?, ?, ?, ?, 'admin', 'active', 1)`,
    ).run(userId, email, passwordHash, parsed.data.fullName);

    recordAuditLog(db, {
      actorId: userId,
      action: 'ADMIN_BOOTSTRAPPED',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
    });
  });

  const user = { id: userId, email, role: 'admin' as UserRole, fullName: parsed.data.fullName };
  const accessToken = signAccessToken(user);
  const refresh = issueRefreshToken(userId);
  setRefreshCookie(res, refresh.raw);

  return res.status(201).json({ accessToken, user });
});

authRouter.post('/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Validation failed' });
  }

  const { email, password, fullName, role, companyName, jobTitle } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const db = getDb();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email is already registered.' });
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const userId = crypto.randomUUID();
  const verificationToken = crypto.randomBytes(24).toString('hex');

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, status, email_verified, verification_token)
       VALUES (?, ?, ?, ?, ?, 'active', 0, ?)`,
    ).run(userId, normalizedEmail, passwordHash, fullName, role, verificationToken);

    if (role === 'candidate') {
      db.prepare(
        `INSERT INTO candidate_profiles (id, user_id, headline, skills_json)
         VALUES (?, ?, ?, '[]')`,
      ).run(crypto.randomUUID(), userId, 'Computer Science & Engineering Candidate');
    } else if (role === 'recruiter') {
      const companyId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO companies (id, name, industry, location)
         VALUES (?, ?, 'Technology', 'Remote / Global')`,
      ).run(companyId, companyName || `${fullName} Talent Group`);

      db.prepare(
        `INSERT INTO recruiter_profiles (id, user_id, company_id, job_title, verified)
         VALUES (?, ?, ?, ?, 1)`,
      ).run(crypto.randomUUID(), userId, companyId, jobTitle || 'Technical Recruiter');
    }

    db.prepare(
      `INSERT INTO notifications (id, user_id, title, message)
       VALUES (?, ?, 'Welcome to CareerPilot AI', 'Complete your profile or verify your email to unlock full workflows.')`,
    ).run(crypto.randomUUID(), userId);

    recordAuditLog(db, {
      actorId: userId,
      action: 'USER_REGISTERED',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      meta: { role },
    });
  });

  const user = { id: userId, email: normalizedEmail, role: role as UserRole, fullName };
  const accessToken = signAccessToken(user);
  const refresh = issueRefreshToken(userId);
  setRefreshCookie(res, refresh.raw);

  return res.status(201).json({
    accessToken,
    user: { ...user, emailVerified: false },
    verificationTokenPreview: env.NODE_ENV !== 'production' ? verificationToken : undefined,
  });
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email and password are required.' });
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const db = getDb();

  const userRow = db
    .prepare(
      `SELECT id, email, password_hash, full_name, role, status, email_verified, failed_login_attempts, locked_until
       FROM users WHERE email = ?`,
    )
    .get(normalizedEmail) as
    | {
        id: string;
        email: string;
        password_hash: string;
        full_name: string;
        role: UserRole;
        status: string;
        email_verified: number;
        failed_login_attempts: number;
        locked_until: string | null;
      }
    | undefined;

  if (!userRow) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (userRow.status === 'suspended') {
    return res.status(403).json({ error: 'Account has been suspended by an administrator.' });
  }

  if (userRow.locked_until && new Date(userRow.locked_until).getTime() > Date.now()) {
    return res.status(429).json({
      error: 'Account temporarily locked due to repeated failed login attempts. Try again later.',
    });
  }

  const valid = await argon2.verify(userRow.password_hash, parsed.data.password);
  if (!valid) {
    const attempts = userRow.failed_login_attempts + 1;
    const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    db.prepare(
      `UPDATE users SET failed_login_attempts = ?, locked_until = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(attempts, lockedUntil, userRow.id);

    recordAuditLog(db, {
      actorId: userRow.id,
      action: 'LOGIN_FAILED',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
      meta: { attempts },
    });

    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  db.prepare(
    `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`,
  ).run(userRow.id);

  recordAuditLog(db, {
    actorId: userRow.id,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: userRow.id,
    ipAddress: req.ip,
  });

  const user = {
    id: userRow.id,
    email: userRow.email,
    role: userRow.role,
    fullName: userRow.full_name,
  };
  const accessToken = signAccessToken(user);
  const refresh = issueRefreshToken(userRow.id);
  setRefreshCookie(res, refresh.raw);

  return res.json({
    accessToken,
    user: { ...user, emailVerified: Boolean(userRow.email_verified) },
  });
});

authRouter.post('/refresh', verifyCookieMutationOrigin, (req: Request, res: Response) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] || '';

  if (!rawToken) {
    return res.status(401).json({ error: 'Refresh token missing' });
  }

  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT rt.id, rt.user_id, rt.family_id, rt.expires_at, rt.revoked_at,
              u.email, u.full_name, u.role, u.status, u.email_verified
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?`,
    )
    .get(tokenHash) as
    | {
        id: string;
        user_id: string;
        family_id: string;
        expires_at: string;
        revoked_at: string | null;
        email: string;
        full_name: string;
        role: UserRole;
        status: string;
        email_verified: number;
      }
    | undefined;

  if (!row) {
    clearRefreshCookie(res);
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  // Reuse detection: if token was already revoked, revoke whole family
  if (row.revoked_at) {
    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE family_id = ?`).run(row.family_id);
    clearRefreshCookie(res);
    return res.status(401).json({ error: 'Refresh token reuse detected. Session revoked.' });
  }

  if (new Date(row.expires_at).getTime() <= Date.now() || row.status === 'suspended') {
    clearRefreshCookie(res);
    return res.status(401).json({ error: 'Refresh token expired or account suspended' });
  }

  const nextToken = issueRefreshToken(row.user_id, row.family_id);
  db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now'), replaced_by = ? WHERE id = ?`).run(
    nextToken.id,
    row.id,
  );

  const user = {
    id: row.user_id,
    email: row.email,
    role: row.role,
    fullName: row.full_name,
  };
  const accessToken = signAccessToken(user);
  setRefreshCookie(res, nextToken.raw);

  return res.json({
    accessToken,
    user: { ...user, emailVerified: Boolean(row.email_verified) },
  });
});

authRouter.post('/logout', verifyCookieMutationOrigin, (req: Request, res: Response) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (rawToken) {
    const db = getDb();
    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE token_hash = ?`).run(
      hashToken(rawToken),
    );
  }
  clearRefreshCookie(res);
  return res.json({ ok: true });
});

authRouter.post('/verify-email', (req: Request, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    return res.status(400).json({ error: 'Verification token is required' });
  }
  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE verification_token = ?').get(token) as
    | { id: string }
    | undefined;
  if (!user) {
    return res.status(400).json({ error: 'Invalid or expired verification token' });
  }
  db.prepare(
    `UPDATE users SET email_verified = 1, verification_token = NULL, updated_at = datetime('now') WHERE id = ?`,
  ).run(user.id);
  recordAuditLog(db, {
    actorId: user.id,
    action: 'EMAIL_VERIFIED',
    entityType: 'user',
    entityId: user.id,
    ipAddress: req.ip,
  });
  return res.json({ ok: true, message: 'Email verified successfully.' });
});

authRouter.post('/forgot-password', (req: Request, res: Response) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  const db = getDb();
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email.toLowerCase()) as
    | { id: string }
    | undefined;

  let previewToken: string | undefined;
  if (user) {
    const rawReset = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare(
      `UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(hashToken(rawReset), expiresAt, user.id);

    recordAuditLog(db, {
      actorId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: user.id,
      ipAddress: req.ip,
    });
    if (env.NODE_ENV !== 'production') {
      previewToken = rawReset;
    }
  }

  return res.json({
    ok: true,
    message: 'If an account matches that email, password reset instructions have been issued.',
    resetTokenPreview: previewToken,
  });
});

authRouter.post('/reset-password', async (req: Request, res: Response) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
  }

  const db = getDb();
  const tokenHash = hashToken(parsed.data.token);
  const user = db
    .prepare('SELECT id, reset_token_expires_at FROM users WHERE reset_token_hash = ?')
    .get(tokenHash) as { id: string; reset_token_expires_at: string | null } | undefined;

  if (!user || !user.reset_token_expires_at || new Date(user.reset_token_expires_at).getTime() <= Date.now()) {
    return res.status(400).json({ error: 'Reset token is invalid or has expired' });
  }

  const newHash = await argon2.hash(parsed.data.newPassword, { type: argon2.argon2id });
  withTransaction(db, () => {
    db.prepare(
      `UPDATE users
       SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL,
           failed_login_attempts = 0, locked_until = NULL, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(newHash, user.id);

    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?`).run(user.id);
    recordAuditLog(db, {
      actorId: user.id,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'user',
      entityId: user.id,
      ipAddress: req.ip,
    });
  });

  clearRefreshCookie(res);
  return res.json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, email, full_name, role, status, email_verified, created_at
       FROM users WHERE id = ?`,
    )
    .get(req.user!.id) as any;
  return res.json({
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at,
  });
});
