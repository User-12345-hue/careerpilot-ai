# System Architecture

CareerPilot AI follows a three-tier monorepo architecture:

1. **Frontend SPA (`/src`)**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, and Recharts. Access tokens are stored strictly in memory; session persistence uses HttpOnly refresh cookies.
2. **Backend API (`/backend/src` + `/server.ts`)**: Node.js + Express.js + TypeScript handling authentication, RBAC authorization, file upload confinement, database transactions, caching, and orchestration with both the Python AI microservice and the server-side Gemini API adapter.
3. **Python AI Microservice (`/ai-service`)**: Python 3.11 service (FastAPI + Sentence Transformers in Docker/full environments, with a pure Python 3.11 stdlib HTTP + TF-IDF n-gram fallback in restricted environments) handling PDF/DOCX extraction, rubric resume analysis, weighted job matching, skill-gap roadmaps, interview answer evaluation, and reproducible model evaluation benchmarks.
