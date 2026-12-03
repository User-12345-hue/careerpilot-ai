# CareerPilot AI — Intelligent Career Development and Job Recommendation Platform

CareerPilot AI is a full-stack B.Tech Computer Science Engineering platform combining a React 19 TypeScript frontend, a Node.js/Express REST API backend, a normalized relational database, and a dedicated Python 3.11 AI/ML microservice.

## Core Features
- **Role-Based Workspaces**: Dedicated, server-authorized portals for **Candidates**, **Recruiters**, and **Administrators**.
- **Security & Auth**: Argon2id password hashing, short-lived JWT access tokens (held in memory), rotating HttpOnly/SameSite refresh tokens with reuse-family revocation, rate limiting, account lockout, and audit logging.
- **Resume Parsing & Analysis**: Secure PDF/DOCX/TXT upload with magic-byte validation, version history, structured field extraction, explicit candidate skill approval, and a transparent 100-point rubric score.
- **AI Job Matching Engine**: Python microservice computing configurable weighted matching (`40%` semantic similarity, `35%` skill overlap, `15%` experience fit, `10%` education fit) with matched/missing skill explanations and limitations.
- **Skill-Gap & Learning Roadmaps**: Role comparison reports with trackable learning modules and completion progress.
- **Application Tracker & Recruiter Pipeline**: Multi-stage tracking (`saved`, `applied`, `assessment`, `interview`, `offered`, `rejected`, `withdrawn`) with timestamped status history.
- **Interview Prep & Gemini Career Coach**: Rubric-scored mock interviews and context-grounded career coaching via server-side `@google/genai`.
- **Analytics & Power BI Exports**: Recharts dashboards and anonymized CSV exports.

## Architecture
```
[ React 19 + Vite + Tailwind CSS ]  <--HTTPS/JSON-->  [ Express.js + TypeScript API (/api/v1) ]
                                                             |                    |
                                                             v                    v
                                              [ SQLite / PostgreSQL ]   [ Python 3.11 AI Service (:8001) ]
                                                                                  |
                                                                        [ Gemini Server Adapter ]
```

## Quick Start (Local Development)
1. Copy `.env.example` to `.env` and set required secrets (`GEMINI_API_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`).
2. Install Node dependencies:
   ```bash
   npm install
   ```
3. Start the unified full-stack server (Express API + Python AI service + Vite SPA on port 3000):
   ```bash
   npm run dev
   ```
4. For Docker Compose production stack (PostgreSQL 16 + Redis 7 + FastAPI + Node + Nginx):
   ```bash
   docker compose up --build -d
   ```

## Test Commands
- Node & React tests: `npm test`
- Python AI & Evaluation tests: `npm run test:python`
- Type-check: `npm run lint`
- Production build: `npm run build`

## Documentation Index
- `docs/architecture.md`
- `docs/database_schema.md`
- `docs/api_documentation.md`
- `docs/ai_matching_methodology.md`
- `docs/security.md`
- `docs/deployment.md`
- `docs/testing.md`

## Known Limitations
- In environments without PyTorch/Sentence-Transformers weights installed, the Python AI service automatically falls back to TF-IDF n-gram cosine similarity while preserving the exact API contract.
- Seeded vacancies are explicitly marked as Demo Listings when no external job API key is configured.
