# Security Controls

- **Password Hashing**: Argon2id (`argon2` Node library).
- **Sessions & Refresh Tokens**: Short-lived JWT access tokens kept strictly in React memory; rotating refresh tokens stored as SHA-256 hashes in `refresh_tokens` and transmitted via `HttpOnly; Secure; SameSite=None; Partitioned` cookies with reuse-family revocation.
- **Authorization**: Server-side `requireAuth`, `requireRole`, and strict resource ownership checks on resumes, applications, recruiter job applicants, and roadmaps.
- **Upload Hardening**: 5 MB limit, extension + MIME + magic-byte validation (`%PDF-`, `PK\x03\x04`), and `path.resolve` confinement inside `UPLOAD_DIR`.
- **Abuse & Header Hardening**: `helmet`, strict CORS allowlist, `express-rate-limit` on auth and AI endpoints, 5-attempt login account lockout, Zod input validation, parameterized SQL queries, and `audit_logs`.
