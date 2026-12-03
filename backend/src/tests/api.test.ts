import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { getDb, setTestDb } from '../db/database.ts';
import { seedDatabase } from '../db/seed.ts';
import { createBackendApp } from '../app.ts';

process.env.NODE_ENV = 'test';

let app: ReturnType<typeof createBackendApp>;
let db: ReturnType<typeof getDb>;

beforeAll(async () => {
  db = getDb(':memory:');
  setTestDb(db);
  await seedDatabase(db);
  app = createBackendApp();
});

describe('CareerPilot AI Backend API & Security Integration Suite', () => {
  let candAToken = '';
  let candBToken = '';
  let recAToken = '';
  let recBToken = '';
  let adminToken = '';
  let jobAId = '';

  it('registers candidates & recruiters with Argon2id hashing and protects admin bootstrap', async () => {
    const regA = await request(app).post('/api/v1/auth/register').send({
      email: 'cand.a@example.com',
      password: 'Password123',
      fullName: 'Candidate Alpha',
      role: 'candidate',
    });
    expect(regA.status).toBe(201);
    expect(regA.body.accessToken).toBeTruthy();
    candAToken = regA.body.accessToken;

    const userRow = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('cand.a@example.com') as {
      password_hash: string;
    };
    expect(userRow.password_hash).toContain('$argon2id$');
    expect(userRow.password_hash).not.toContain('Password123');

    const regB = await request(app).post('/api/v1/auth/register').send({
      email: 'cand.b@example.com',
      password: 'Password123',
      fullName: 'Candidate Beta',
      role: 'candidate',
    });
    expect(regB.status).toBe(201);
    candBToken = regB.body.accessToken;

    const recA = await request(app).post('/api/v1/auth/register').send({
      email: 'rec.a@example.com',
      password: 'Password123',
      fullName: 'Recruiter Alpha',
      role: 'recruiter',
      companyName: 'Alpha Systems',
    });
    expect(recA.status).toBe(201);
    recAToken = recA.body.accessToken;

    const recB = await request(app).post('/api/v1/auth/register').send({
      email: 'rec.b@example.com',
      password: 'Password123',
      fullName: 'Recruiter Beta',
      role: 'recruiter',
      companyName: 'Beta Corp',
    });
    expect(recB.status).toBe(201);
    recBToken = recB.body.accessToken;

    const adminClaim = await request(app).post('/api/v1/auth/admin-bootstrap').send({
      email: 'admin@example.com',
      fullName: 'Root Admin',
      password: 'AdminPassword123',
    });
    expect(adminClaim.status).toBe(201);
    adminToken = adminClaim.body.accessToken;

    // Second admin bootstrap attempt must fail
    const secondClaim = await request(app).post('/api/v1/auth/admin-bootstrap').send({
      email: 'attacker@example.com',
      fullName: 'Attacker',
      password: 'AdminPassword123',
    });
    expect(secondClaim.status).toBe(403);
  });

  it('blocks unauthorized requests and prevents role escalation', async () => {
    const noAuth = await request(app).get('/api/v1/candidates/dashboard');
    expect(noAuth.status).toBe(401);

    const candToAdmin = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${candAToken}`);
    expect(candToAdmin.status).toBe(403);

    const candToRecruiter = await request(app)
      .get('/api/v1/recruiter/dashboard')
      .set('Authorization', `Bearer ${candAToken}`);
    expect(candToRecruiter.status).toBe(403);
  });

  it('rotates refresh tokens and revokes token family on reuse', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'cand.a@example.com',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    const setCookieHeader = loginRes.headers['set-cookie']?.[0] || '';
    const match = setCookieHeader.match(/cp_refresh=([^;]+)/);
    expect(match).toBeTruthy();
    const initialRefresh = decodeURIComponent(match![1]);

    const rot1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Requested-With', 'CareerPilotSPA')
      .set('Cookie', `cp_refresh=${encodeURIComponent(initialRefresh)}`)
      .send();
    expect(rot1.status).toBe(200);
    expect(rot1.body.accessToken).toBeTruthy();
    expect(rot1.headers['set-cookie']?.[0]).toContain('cp_refresh=');

    // Reuse of initialRefresh should fail and revoke the family
    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Requested-With', 'CareerPilotSPA')
      .set('Cookie', `cp_refresh=${encodeURIComponent(initialRefresh)}`)
      .send();
    expect(reuse.status).toBe(401);
  });

  it('rejects invalid file signatures on resume upload', async () => {
    const fakePdf = Buffer.from('NOT_A_REAL_PDF_HEADER');
    const res = await request(app)
      .post('/api/v1/resumes')
      .set('Authorization', `Bearer ${candAToken}`)
      .attach('file', fakePdf, { filename: 'malicious.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid PDF');
  });

  it('enforces recruiter job ownership, duplicate application prevention, and cross-recruiter isolation', async () => {
    const jobRes = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${recAToken}`)
      .send({
        title: 'Platform Security Engineer',
        description: 'Build secure APIs, audit pipelines, and automated verification checks for enterprise apps.',
        experienceMinYears: 1,
        location: 'Remote',
        workMode: 'remote',
        employmentType: 'full_time',
        requiredSkills: ['TypeScript', 'Node.js', 'PostgreSQL'],
        preferredSkills: ['Docker'],
      });
    expect(jobRes.status).toBe(201);
    jobAId = jobRes.body.id;

    // Candidate A applies
    const app1 = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${candAToken}`)
      .send({ jobId: jobAId, notes: 'Interested in security engineering.' });
    expect(app1.status).toBe(201);

    // Duplicate application blocked
    const appDup = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${candAToken}`)
      .send({ jobId: jobAId });
    expect(appDup.status).toBe(409);

    // Recruiter B cannot view Recruiter A's applicants
    const crossRec = await request(app)
      .get(`/api/v1/recruiter/jobs/${jobAId}/applicants`)
      .set('Authorization', `Bearer ${recBToken}`);
    expect(crossRec.status).toBe(403);

    // Recruiter A CAN view and shortlist
    const ownRec = await request(app)
      .get(`/api/v1/recruiter/jobs/${jobAId}/applicants`)
      .set('Authorization', `Bearer ${recAToken}`);
    expect(ownRec.status).toBe(200);
    expect(ownRec.body.applicants.length).toBe(1);

    // Candidate B cannot mutate Candidate A's application
    const crossAppPatch = await request(app)
      .patch(`/api/v1/applications/${app1.body.id}`)
      .set('Authorization', `Bearer ${candBToken}`)
      .send({ status: 'withdrawn' });
    expect(crossAppPatch.status).toBe(403);
  });

  it('exports non-PII aggregated CSV for admin and tracks audit logs', async () => {
    const exportRes = await request(app)
      .get('/api/v1/analytics/export')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('category,work_mode');
    expect(exportRes.text).not.toContain('cand.a@example.com');

    const logsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.logs.length).toBeGreaterThan(0);
  });
});
