# Database Schema

The relational schema is defined in `backend/prisma/schema.prisma` (PostgreSQL) and mirrored in `backend/src/db/database.ts` (SQLite with `PRAGMA foreign_keys = ON` and versioned `schema_migrations`).

## Core Normalized Tables (24 Tables)
- **Identity & RBAC**: `users`, `refresh_tokens`, `audit_logs`, `notifications`, `platform_settings`
- **Profiles**: `candidate_profiles`, `companies`, `recruiter_profiles`
- **Resumes**: `resumes`, `resume_skills`
- **Jobs & Matching**: `jobs`, `job_skills`, `saved_jobs`, `job_matches`
- **Applications**: `applications`, `application_status_history`
- **Upskilling & Coaching**: `skill_gap_reports`, `learning_roadmaps`, `learning_roadmap_items`, `interview_sessions`, `interview_questions`, `interview_answers`, `chat_sessions`, `chat_messages`

Multi-step mutations (such as registration + profile creation, resume upload + skill insertion, and application submission + status history) execute inside atomic database transactions.
