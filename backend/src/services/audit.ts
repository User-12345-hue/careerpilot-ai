import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export function recordAuditLog(
  db: DatabaseSync,
  params: {
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    ipAddress?: string | null;
    meta?: Record<string, unknown>;
  },
) {
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, ip_address, meta_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    params.actorId ?? null,
    params.action,
    params.entityType,
    params.entityId ?? null,
    params.ipAddress ?? null,
    params.meta ? JSON.stringify(params.meta) : null,
  );
}
