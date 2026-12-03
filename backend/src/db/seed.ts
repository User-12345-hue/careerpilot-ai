import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import argon2 from 'argon2';
import { env } from '../config/env.ts';
import { withTransaction } from './database.ts';
import { logger } from '../utils/logger.ts';

export async function seedDatabase(db: DatabaseSync) {
  // 1. Platform Settings (always ensure defaults exist)
  const defaultSettings: Array<[string, unknown]> = [
    ['ai_matching_enabled', true],
    ['ai_assistant_enabled', true],
    ['resume_max_size_mb', 5],
    [
      'matching_weights',
      {
        semantic_similarity: 0.4,
        required_skill_overlap: 0.35,
        experience_compatibility: 0.15,
        education_compatibility: 0.1,
      },
    ],
  ];

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO platform_settings (key, value_json) VALUES (?, ?)',
  );
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, JSON.stringify(v));
  }

  // 2. Optional Admin bootstrap from environment variable ONLY (no hardcoded password in source)
  if (env.ADMIN_BOOTSTRAP_PASSWORD && env.ADMIN_BOOTSTRAP_PASSWORD.length >= 8) {
    const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    if (!existingAdmin) {
      const hash = await argon2.hash(env.ADMIN_BOOTSTRAP_PASSWORD, { type: argon2.argon2id });
      db.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, role, status, email_verified)
         VALUES (?, ?, ?, ?, 'admin', 'active', 1)`,
      ).run(crypto.randomUUID(), env.ADMIN_BOOTSTRAP_EMAIL.toLowerCase(), hash, 'Platform Administrator');
      logger.info('Bootstrapped administrator account from environment configuration');
    }
  }

  // 3. Seed Demo Companies & Demo Job Listings (strictly labelled is_demo = 1)
  const existingJobs = db.prepare('SELECT COUNT(*) as cnt FROM jobs').get() as { cnt: number };
  if (existingJobs.cnt > 0) return;

  const demoCompanies = [
    {
      id: 'demo-co-1',
      name: 'Northstar Cloud Systems (Demo)',
      industry: 'Cloud Infrastructure',
      website: 'https://example.org/northstar-demo',
      location: 'Bengaluru, India',
      description: 'Sample cloud platform engineering organization for CareerPilot AI job matching demonstration.',
      size: '200-500',
    },
    {
      id: 'demo-co-2',
      name: 'Vanguard Analytics Lab (Demo)',
      industry: 'Applied AI & Data',
      website: 'https://example.org/vanguard-demo',
      location: 'Hyderabad, India',
      description: 'Sample applied machine learning and analytics team used for seeded demo vacancies.',
      size: '50-200',
    },
    {
      id: 'demo-co-3',
      name: 'Meridian FinTech Core (Demo)',
      industry: 'Financial Technology',
      website: 'https://example.org/meridian-demo',
      location: 'Pune, India',
      description: 'Sample financial systems company demonstrating full-stack and security-oriented roles.',
      size: '500-1000',
    },
    {
      id: 'demo-co-4',
      name: 'Helios Robotics Studio (Demo)',
      industry: 'Automation & IoT',
      website: 'https://example.org/helios-demo',
      location: 'Remote',
      description: 'Sample telemetry and developer tooling organization for seeded graduate roles.',
      size: '50-100',
    },
  ];

  const demoJobs = [
    {
      id: 'demo-job-1',
      company_id: 'demo-co-1',
      title: 'Graduate Full-Stack Software Engineer',
      description:
        'Build accessible React and TypeScript customer consoles backed by Node.js, Express, and PostgreSQL REST APIs. Collaborate on CI/CD pipelines, containerized deployments with Docker, and automated Vitest integration testing.',
      experience_min_years: 0,
      education_requirement: "Bachelor's in Computer Science or Engineering",
      salary_min: 75000,
      salary_max: 95000,
      currency: 'USD',
      location: 'Bengaluru, India',
      work_mode: 'hybrid',
      employment_type: 'full_time',
      category: 'Full-Stack Engineering',
      deadline: '2027-03-31',
      source_name: 'Demo Seed Catalog',
      source_url: 'https://example.org/demo-jobs/fullstack-engineer',
      required_skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'REST APIs'],
      preferred_skills: ['Docker', 'Tailwind CSS', 'CI/CD', 'Vitest'],
    },
    {
      id: 'demo-job-2',
      company_id: 'demo-co-2',
      title: 'Junior Machine Learning & NLP Engineer',
      description:
        'Design semantic search, document parsing, and ranking pipelines in Python using FastAPI, Scikit-learn, PyTorch, and Sentence Transformers. Measure Precision@K, Recall@K, and F1 on curated datasets.',
      experience_min_years: 0,
      education_requirement: "Bachelor's or Master's in Computer Science / Data Science",
      salary_min: 82000,
      salary_max: 110000,
      currency: 'USD',
      location: 'Hyderabad, India',
      work_mode: 'hybrid',
      employment_type: 'full_time',
      category: 'Machine Learning & AI',
      deadline: '2027-04-15',
      source_name: 'Demo Seed Catalog',
      source_url: 'https://example.org/demo-jobs/ml-nlp-engineer',
      required_skills: ['Python', 'Machine Learning', 'NLP', 'FastAPI', 'Scikit-learn'],
      preferred_skills: ['PyTorch', 'Sentence Transformers', 'Pandas', 'Docker'],
    },
    {
      id: 'demo-job-3',
      company_id: 'demo-co-3',
      title: 'Backend Platform Engineer (Node.js & Redis)',
      description:
        'Architect secure multi-tenant REST APIs with Express.js, Prisma ORM, PostgreSQL transactions, Redis rate-limiting, and JWT authentication. Enforce OWASP best practices and structured audit logging.',
      experience_min_years: 1,
      education_requirement: "Bachelor's in Computer Science",
      salary_min: 85000,
      salary_max: 115000,
      currency: 'USD',
      location: 'Pune, India',
      work_mode: 'onsite',
      employment_type: 'full_time',
      category: 'Backend Engineering',
      deadline: '2027-04-30',
      source_name: 'Demo Seed Catalog',
      source_url: 'https://example.org/demo-jobs/backend-platform',
      required_skills: ['Node.js', 'Express.js', 'PostgreSQL', 'Redis', 'Cybersecurity'],
      preferred_skills: ['TypeScript', 'Prisma', 'Docker', 'System Design'],
    },
    {
      id: 'demo-job-4',
      company_id: 'demo-co-2',
      title: 'Data Analytics & BI Engineer',
      description:
        'Transform relational product telemetry into clean SQL models, Python Pandas notebooks, and executive Power BI dashboards. Partner with product leads to evaluate cohort conversion funnels.',
      experience_min_years: 0,
      education_requirement: "Bachelor's in Computer Science, Statistics, or Mathematics",
      salary_min: 68000,
      salary_max: 88000,
      currency: 'USD',
      location: 'Remote',
      work_mode: 'remote',
      employment_type: 'full_time',
      category: 'Data & Analytics',
      deadline: '2027-05-15',
      source_name: 'Demo Seed Catalog',
      source_url: 'https://example.org/demo-jobs/data-bi-engineer',
      required_skills: ['SQL', 'Python', 'Pandas', 'Data Analysis', 'Power BI'],
      preferred_skills: ['PostgreSQL', 'Tableau', 'NumPy'],
    },
    {
      id: 'demo-job-5',
      company_id: 'demo-co-1',
      title: 'Cloud & DevOps Engineering Intern',
      description:
        'Automate container builds with Docker, configure Kubernetes staging namespaces, maintain GitHub Actions CI/CD workflows, and instrument Linux server health monitoring.',
      experience_min_years: 0,
      education_requirement: 'Pursuing B.Tech / B.E. in Computer Science',
      salary_min: 28000,
      salary_max: 42000,
      currency: 'USD',
      location: 'Remote',
      work_mode: 'remote',
      employment_type: 'internship',
      category: 'Cloud & DevOps',
      deadline: '2027-02-28',
      source_name: 'Demo Seed Catalog',
      source_url: 'https://example.org/demo-jobs/devops-intern',
      required_skills: ['Docker', 'Linux', 'Git', 'CI/CD'],
      preferred_skills: ['Kubernetes', 'AWS', 'Python'],
    },
    {
      id: 'demo-job-6',
      company_id: 'demo-co-4',
      title: 'Frontend UI Engineer (React & Visualization)',
      description:
        'Craft responsive data-heavy React 19 interfaces with TypeScript, Tailwind CSS, Recharts, and Playwright end-to-end test suites focused on WCAG AA accessibility.',
      experience_min_years: 1,
      education_requirement: "Bachelor's degree or equivalent practical portfolio",
      salary_min: 78000,
      salary_max: 102000,
      currency: 'USD',
      location: 'Remote',
      work_mode: 'remote',
      employment_type: 'full_time',
      category: 'Frontend Engineering',
      deadline: '2027-05-01',
      source_name: 'Demo Seed Catalog',
      source_url: 'https://example.org/demo-jobs/frontend-ui-engineer',
      required_skills: ['React', 'TypeScript', 'Tailwind CSS', 'HTML/CSS', 'REST APIs'],
      preferred_skills: ['Playwright', 'Vitest', 'Next.js'],
    },
  ];

  withTransaction(db, () => {
    const insertCo = db.prepare(
      `INSERT INTO companies (id, name, industry, website, location, description, size)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of demoCompanies) {
      insertCo.run(c.id, c.name, c.industry, c.website, c.location, c.description, c.size);
    }

    const insertJob = db.prepare(
      `INSERT INTO jobs (
         id, recruiter_id, company_id, title, description, experience_min_years,
         education_requirement, salary_min, salary_max, currency, location, work_mode,
         employment_type, category, deadline, status, is_demo, source_name, source_url
       ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, ?)`,
    );
    const insertSkill = db.prepare(
      `INSERT INTO job_skills (id, job_id, skill_name, is_required) VALUES (?, ?, ?, ?)`,
    );

    for (const j of demoJobs) {
      insertJob.run(
        j.id,
        j.company_id,
        j.title,
        j.description,
        j.experience_min_years,
        j.education_requirement,
        j.salary_min,
        j.salary_max,
        j.currency,
        j.location,
        j.work_mode,
        j.employment_type,
        j.category,
        j.deadline,
        j.source_name,
        j.source_url,
      );
      for (const s of j.required_skills) {
        insertSkill.run(crypto.randomUUID(), j.id, s, 1);
      }
      for (const s of j.preferred_skills) {
        insertSkill.run(crypto.randomUUID(), j.id, s, 0);
      }
    }
  });

  logger.info('Seeded initial platform settings and labelled demo job catalog');
}
