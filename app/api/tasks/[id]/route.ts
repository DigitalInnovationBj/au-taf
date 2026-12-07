import { NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { db } from '@/lib/db';
import { clampLevel, getSettings, listTasks } from '@/lib/data';
import type { Intensity } from '@/lib/types';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };
const INTENSITIES: Intensity[] = ['doux', 'intensif', 'sans-pitie'];

export async function PATCH(req: Request, ctx: Ctx) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await ctx.params).id);
  const [task] = await listTasks({ id });
  if (!task) return NextResponse.json({ error: 'Tâche introuvable' }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const sql = await db();

  if (b.action === 'done') {
    await sql`UPDATE tasks SET done_at = now() WHERE id = ${id}`;
  } else if (b.action === 'reopen') {
    await sql`UPDATE tasks SET done_at = NULL WHERE id = ${id}`;
  } else if (b.action === 'postpone') {
    const s = await getSettings();
    if (task.postpones >= s.maxPostpones) {
      return NextResponse.json({ error: 'Plus aucun report possible' }, { status: 409 });
    }
    const to = new Date(b.deadline);
    if (Number.isNaN(to.getTime()) || to <= new Date()) {
      return NextResponse.json({ error: 'Nouvelle deadline invalide' }, { status: 400 });
    }
    await sql`UPDATE tasks SET deadline = ${to.toISOString()}, postpones = postpones + 1 WHERE id = ${id}`;
  } else {
    const title = String(b.title ?? task.title).trim().slice(0, 200) || task.title;
    const deadline = b.deadline ? new Date(b.deadline) : new Date(task.deadline);
    if (Number.isNaN(deadline.getTime())) return NextResponse.json({ error: 'Deadline invalide' }, { status: 400 });
    const intensity = INTENSITIES.includes(b.intensity) ? b.intensity : task.intensity;
    const clientId = 'clientId' in b ? b.clientId : task.clientId;
    await sql`UPDATE tasks SET title = ${title}, client_id = ${clientId}, importance = ${clampLevel(b.importance, task.importance)},
      priority = ${clampLevel(b.priority, task.priority)}, deadline = ${deadline.toISOString()}, intensity = ${intensity},
      notes = ${String(b.notes ?? task.notes).slice(0, 2000)},
      first_deadline = CASE WHEN postpones = 0 THEN ${deadline.toISOString()}::timestamptz ELSE first_deadline END
      WHERE id = ${id}`;
  }
  const [updated] = await listTasks({ id });
  return NextResponse.json({ task: updated });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const denied = await guard();
  if (denied) return denied;
  const id = Number((await ctx.params).id);
  const sql = await db();
  await sql`DELETE FROM tasks WHERE id = ${id}`;
  await sql`DELETE FROM sent WHERE task_id = ${id}`;
  return NextResponse.json({ ok: true });
}
