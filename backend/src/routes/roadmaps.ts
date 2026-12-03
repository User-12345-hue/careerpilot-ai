import { Router, Response } from 'express';
import { getDb } from '../db/database.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { z } from 'zod';

export const roadmapsRouter = Router();

roadmapsRouter.use(requireAuth, requireRole('candidate'));

const itemPatchSchema = z.object({
  status: z.enum(['not_started', 'in_progress', 'completed']).optional(),
  progressPercent: z.number().int().min(0).max(100).optional(),
});

roadmapsRouter.get('/', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const roadmaps = db
    .prepare('SELECT * FROM learning_roadmaps WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id) as any[];

  const itemStmt = db.prepare(
    'SELECT * FROM learning_roadmap_items WHERE roadmap_id = ? ORDER BY order_index ASC',
  );

  const formatted = roadmaps.map((rm) => {
    const items = (itemStmt.all(rm.id) as any[]).map((it) => ({
      id: it.id,
      orderIndex: it.order_index,
      skillName: it.skill_name,
      priority: it.priority,
      learningObjective: it.learning_objective,
      suggestedTopics: JSON.parse(it.topics_json || '[]'),
      practiceTask: it.practice_task,
      status: it.status,
      progressPercent: it.progress_percent,
    }));
    const avgProgress = items.length
      ? Math.round(items.reduce((acc, i) => acc + i.progressPercent, 0) / items.length)
      : 0;
    return {
      id: rm.id,
      title: rm.title,
      targetRole: rm.target_role,
      createdAt: rm.created_at,
      overallProgressPercent: avgProgress,
      items,
    };
  });

  return res.json({ roadmaps: formatted });
});

roadmapsRouter.patch('/items/:itemId', (req: AuthRequest, res: Response) => {
  const parsed = itemPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid roadmap progress update' });
  }

  const db = getDb();
  const item = db
    .prepare(
      `SELECT lri.*, lr.user_id
       FROM learning_roadmap_items lri
       JOIN learning_roadmaps lr ON lr.id = lri.roadmap_id
       WHERE lri.id = ?`,
    )
    .get(req.params.itemId) as any;

  if (!item) return res.status(404).json({ error: 'Roadmap item not found' });
  if (item.user_id !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });

  let status = parsed.data.status ?? item.status;
  let progress = parsed.data.progressPercent ?? item.progress_percent;
  if (parsed.data.status === 'completed' && parsed.data.progressPercent === undefined) {
    progress = 100;
  } else if (parsed.data.progressPercent === 100) {
    status = 'completed';
  } else if (parsed.data.progressPercent !== undefined && parsed.data.progressPercent > 0 && status === 'not_started') {
    status = 'in_progress';
  }

  db.prepare(
    `UPDATE learning_roadmap_items
     SET status = ?, progress_percent = ?, updated_at = datetime('now')
     WHERE id = ?`,
  ).run(status, progress, item.id);

  return res.json({ ok: true, status, progressPercent: progress });
});

roadmapsRouter.delete('/:id', (req: AuthRequest, res: Response) => {
  const db = getDb();
  const rm = db.prepare('SELECT id, user_id FROM learning_roadmaps WHERE id = ?').get(req.params.id) as any;
  if (!rm) return res.status(404).json({ error: 'Roadmap not found' });
  if (rm.user_id !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  db.prepare('DELETE FROM learning_roadmaps WHERE id = ?').run(rm.id);
  return res.json({ ok: true });
});
