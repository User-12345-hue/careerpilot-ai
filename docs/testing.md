# Testing Guide

## Test Suites
1. **Backend API & Security Integration Tests (Vitest + Supertest)**:
   - Command: `npm test`
   - Covers registration, Argon2id storage, admin bootstrap lock, RBAC escalation blocks, refresh token rotation & reuse detection, invalid PDF signature rejection, cross-recruiter isolation, duplicate application prevention, and non-PII admin CSV exports.
2. **Frontend Component & Validation Tests (Vitest + React Testing Library)**:
   - Included in `npm test` (`src/tests/ui.test.tsx`).
3. **Python AI Microservice & Evaluation Benchmark Tests**:
   - Command: `npm run test:python` (or `pytest ai-service/app/tests`)
   - Covers DOCX extraction, rubric analysis, matching ranking, skill-gap roadmaps, and F1/NDCG@4 benchmark assertions.
4. **Playwright End-to-End Spec**:
   - File: `e2e/careerpilot.spec.ts`
   - Command: `npx playwright test e2e/careerpilot.spec.ts`
