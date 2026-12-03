# REST API Documentation (`/api/v1`)

Live OpenAPI 3.0.3 JSON specification is served at `GET /api/v1/docs/openapi.json`.

## Endpoint Groups
- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `GET /auth/me`, `GET /auth/admin-bootstrap-status`, `POST /auth/admin-bootstrap`
- **Candidates**: `GET /candidates/me`, `PATCH /candidates/me`, `GET /candidates/dashboard`
- **Resumes**: `POST /resumes`, `GET /resumes`, `GET /resumes/:id`, `POST /resumes/:id/analyze`, `POST /resumes/:id/approve-skills`, `DELETE /resumes/:id`
- **Jobs**: `GET /jobs`, `GET /jobs/:id`, `POST /jobs`, `PATCH /jobs/:id`, `DELETE /jobs/:id`, `POST /jobs/:id/save`, `DELETE /jobs/:id/save`, `GET /jobs/external/feed`
- **Matching & Skill Gaps**: `POST /matching/analyze`, `GET /matching/recommendations`, `GET /matching/:jobId`, `POST /matching/skill-gap`, `GET /matching/skill-gap/reports`
- **Applications**: `POST /applications`, `GET /applications`, `PATCH /applications/:id`, `GET /applications/:id/history`
- **Roadmaps**: `GET /roadmaps`, `PATCH /roadmaps/items/:itemId`, `DELETE /roadmaps/:id`
- **Interviews & Assistant**: `POST /interviews`, `POST /interviews/:id/answers`, `GET /interviews/history`, `POST /assistant/chat`, `GET /assistant/history`
- **Recruiter & Admin**: `GET /recruiter/dashboard`, `GET /recruiter/jobs/:id/applicants`, `GET /recruiter/candidates/search`, `GET /recruiter/company`, `PATCH /recruiter/company`, `GET /admin/dashboard`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `GET /admin/jobs`, `PATCH /admin/jobs/:id/moderate`, `GET /admin/audit-logs`, `GET /admin/settings`, `PATCH /admin/settings`, `GET /admin/ai-evaluation`
- **Analytics**: `GET /analytics/candidate`, `GET /analytics/recruiter`, `GET /analytics/platform`, `GET /analytics/export`
