# Deployment & Operations

## Docker Compose Production Stack
1. Configure `.env` from `.env.example` with strong `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `POSTGRES_PASSWORD`, and optional `GEMINI_API_KEY`.
2. Run `docker compose up --build -d`.
3. Run PostgreSQL Prisma migrations inside the backend container: `npx prisma migrate deploy`.
4. Place an HTTPS reverse proxy (Nginx/Caddy/Cloud Load Balancer) in front of port 80/3000 with TLS certificates.

## Backups
- PostgreSQL: `pg_dump -Fc -U careerpilot careerpilot_db > backup_$(date +%F).dump`
- Local SQLite dev file: `sqlite3 data/careerpilot.sqlite ".backup 'backup.sqlite'"`
- Resume object storage: back up `storage/resumes/` or configured S3 bucket.
